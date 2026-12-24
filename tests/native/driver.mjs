import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function launch({ binary, origin, port, keep = false }) {
  const home = mkdtempSync(join(tmpdir(), "vael-native-"));
  const runtime = join(home, "run");
  mkdirSync(runtime, { mode: 0o700 });
  const output = join(home, "driver.log");
  const log = openSync(output, "w");
  const script = `
    printf '\\n' | gnome-keyring-daemon --unlock --components=secrets >/dev/null 2>&1
    exec WebKitWebDriver --port=${port}`;
  const child = spawn("dbus-run-session", ["--", "bash", "-c", script], {
    detached: true,
    stdio: ["ignore", log, log],
    env: {
      PATH: process.env.PATH,
      DISPLAY: process.env.DISPLAY,
      XAUTHORITY: process.env.XAUTHORITY,
      WAYLAND_DISPLAY: process.env.WAYLAND_DISPLAY,
      GDK_BACKEND: process.env.GDK_BACKEND,
      LANG: "C.UTF-8",
      HOME: home,
      XDG_RUNTIME_DIR: process.env.WAYLAND_DISPLAY ? process.env.XDG_RUNTIME_DIR : runtime,
      VAEL_DEV_ORIGIN: origin,
      TAURI_AUTOMATION: "true",
      TAURI_WEBVIEW_AUTOMATION: "true",
    },
  });
  const base = `http://127.0.0.1:${port}`;

  async function call(method, path, body) {
    const response = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(30_000),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const { value } = await response.json();
    if (value?.error) throw new Error(`${value.error}: ${value.message}`);
    return value;
  }

  const kill = () => {
    try {
      process.kill(-child.pid);
    } catch {
      return;
    }
  };

  process.once("exit", kill);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(1));

  async function connect() {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      try {
        await call("GET", "/status");
        break;
      } catch {
        await wait(150);
      }
    }
    const { sessionId } = await call("POST", "/session", {
      capabilities: {
        alwaysMatch: { "webkitgtk:browserOptions": { binary, args: [] } },
      },
    });
    return `/session/${sessionId}`;
  }

  let session;
  try {
    session = await connect();
  } catch (error) {
    kill();
    console.error(readFileSync(output, "utf8"));
    throw error;
  }

  const page = {
    home,
    wait,
    run: (script, ...args) => call("POST", `${session}/execute/sync`, { script, args }),
    async until(script, what, timeout = 10_000) {
      const end = Date.now() + timeout;
      let last;
      while (Date.now() < end) {
        try {
          last = await page.run(script);
          if (last) return last;
        } catch (error) {
          last = error.message;
        }
        await wait(80);
      }
      throw new Error(`timed out waiting for ${what} (last: ${JSON.stringify(last)})`);
    },
    click: (selector, text = "") =>
      page.until(
        `const hit = [...document.querySelectorAll(${JSON.stringify(selector)})]
           .find((node) => (node.innerText + node.ariaLabel).includes(${JSON.stringify(text)}));
         if (!hit || hit.disabled) return false;
         hit.click();
         return true;`,
        `${selector} ${text}`,
      ),
    async find(selector) {
      const element = await call("POST", `${session}/element`, {
        using: "css selector",
        value: selector,
      });
      return `${session}/element/${Object.values(element)[0]}`;
    },
    press: async (selector) => call("POST", `${await page.find(selector)}/click`, {}),
    type: async (selector, text) => call("POST", `${await page.find(selector)}/value`, { text }),
    async screenshot(file) {
      writeFileSync(file, Buffer.from(await call("GET", `${session}/screenshot`), "base64"));
    },
    logs() {
      const file = join(home, ".local/share/com.vaelmail.desktop/logs/VaelMail.log");
      return readFileSync(file, "utf8");
    },
    async stop() {
      await call("DELETE", session).catch(() => undefined);
      kill();
      await wait(300);
      if (!keep) rmSync(home, { recursive: true, force: true });
    },
  };
  return page;
}

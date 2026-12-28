import { spawn } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { launch } from "./driver.mjs";

const root = resolve(import.meta.dirname, "../..");
const binary = process.env.VAEL_BINARY ?? join(root, "target/debug/vaelmail-desktop");
const serverPort = Number(process.env.VAEL_SERVER_PORT ?? 4120);
const driverPort = Number(process.env.VAEL_DRIVER_PORT ?? 4121);
const shots = process.env.VAEL_SHOTS ?? join(root, "test-results");

const failures = [];
const rows = "document.querySelectorAll('.wm-mail-hit')";
const heading = "document.querySelector('.wm-subject-heading h1')?.innerText";
const unread =
  "Number(document.querySelector('.vx-folder[aria-label^=Inbox] .vx-folder-count')?.innerText ?? 0)";

const data = (page) => join(page.home, ".local/share/com.vaelmail.desktop");

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function serve() {
  const child = spawn(process.execPath, [join(root, "scripts/dev-server.mjs")], {
    env: { ...process.env, PORT: String(serverPort) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((done, fail) => {
    child.stdout.on("data", (data) => String(data).includes("dev server on") && done());
    child.on("exit", (code) => fail(new Error(`the dev server stopped with ${code}`)));
  });
  return child;
}

const steps = {
  async "signs in"(page) {
    await page.until("return !!document.querySelector('#account-number')", "the sign-in page");
    await page.type("#account-number", "1234567890123456");
    await page.click(".vx-signin-submit");
    await page.until(`return ${rows}.length > 5`, "the inbox");
  },
  async "shows that live mail is connected"(page) {
    await page.until(
      "return document.querySelector('.vx-connection')?.dataset.state === 'connected'",
      "a live connection",
    );
  },
  async "copies a sign-in code from the list"(page) {
    await page.press(".wm-mail-row > .wm-copy-code");
    await page.until(
      "return !!document.querySelector('.wm-copy-code[aria-label=\"Code copied\"]')",
      "the copied code",
    );
  },
  async "copies even when the web view refuses"(page) {
    await page.until(
      "return !document.querySelector('.wm-copy-code[aria-label=\"Code copied\"]')",
      "the button to reset",
    );
    await page.run(
      `navigator.clipboard.writeText = () => Promise.reject(new DOMException("no", "NotAllowedError"));`,
    );
    await page.press(".wm-mail-row > .wm-copy-code");
    await page.until(
      "return !!document.querySelector('.wm-copy-code[aria-label=\"Code copied\"]')",
      "the copied code",
    );
  },
  async "opens every message and renders it"(page) {
    const total = await page.run(`return ${rows}.length`);
    const before = await page.run(`return ${unread}`);
    for (let index = 0; index < total; index += 1) {
      const subject = await page.run(
        `const row = ${rows}[arguments[0]];
         row.click();
         return row.querySelector('.wm-mail-subject span').innerText;`,
        index,
      );
      await page.until(`return ${heading} === ${JSON.stringify(subject)}`, subject);
      await page.until(
        "const f = document.querySelector('.wm-frame iframe'); return !!f && f.offsetHeight > 20",
        `the body of ${subject}`,
      );
    }
    check((await page.run(`return ${unread}`)) < before, "opening mail did not mark it as read");
  },
  async "survives opening messages very quickly"(page) {
    for (let index = 0; index < 60; index += 1) {
      await page.run(`const r = ${rows}; r[arguments[0] % r.length].click()`, index);
      if (index % 5 === 0) await page.wait(40);
    }
    await page.until(`return !!${heading}`, "a message after quick switching");
  },
  async "archives and brings back with undo"(page) {
    const first = await page.run(
      `const row = ${rows}[0]; row.click(); return row.querySelector('.wm-mail-subject span').innerText`,
    );
    const gone = `return ![...${rows}].some((row) => row.innerText.includes(${JSON.stringify(first)}))`;
    await page.until(
      "return !document.querySelector('.vx-tool[data-command=archive]').disabled",
      "the archive button",
    );
    await page.click(".vx-tool", "Archive");
    await page.until(gone, "the message to leave the list");
    await page.click("[data-sonner-toast] [data-button]", "Undo");
    await page.until(gone.replace("return !", "return "), "the message to come back");
  },
  async "receives new mail live"(page) {
    await fetch(`http://127.0.0.1:${serverPort}/dev/arrive`, { method: "POST" });
    await page.until(
      `return [...${rows}].some((row) => row.innerText.includes('Something new just arrived'))`,
      "the new message",
    );
  },
  async "writes and sends a message"(page) {
    await page.click(".vx-compose");
    await page.until("return !!document.querySelector('.wm-editor')", "the editor", 15_000);
    await page.type(".wm-recipient-input input", "mara@example.org,");
    await page.type(".wm-compose-subject input", "Saturday");
    await page.type(".wm-editor", "See you at eight.");
    await page.click(".wm-compose-bar button", "Send");
    await page.until("return !document.querySelector('.wm-editor')", "the message to leave");
  },
  async "opens every page"(page) {
    const pages = [
      [".vx-folder", "Contacts", "Mara Ellis"],
      [".vx-folder", "All addresses", "Who writes here"],
      [".vx-folder", "Settings", "How it looks"],
      [".wm-settings-nav a", "Mail", "Name and signature"],
      [".wm-settings-nav a", "Addresses", "Your own domains"],
      [".wm-settings-nav a", "Privacy", "Pictures in messages"],
      [".wm-settings-nav a", "Sign-in", "Two-step sign-in"],
      [".wm-settings-nav a", "Storage and plan", "How much time"],
      [".wm-settings-nav a", "This computer", "Keep running in the tray"],
      [".wm-settings-nav a", "Your data", "Download your things"],
      [".vx-folder", "Inbox", "Mara Ellis"],
    ];
    for (const [selector, label, expected] of pages) {
      await page.click(selector, label);
      await page.until(
        `const view = document.querySelector('.vx-view:not([hidden])');
         if (view?.querySelector('.vx-fault')) throw new Error(view.innerText);
         return view?.innerText.includes(${JSON.stringify(expected)})`,
        `${label} with ${expected}`,
      );
    }
  },
  async "runs commands from the menu"(page) {
    await page.press(".vx-menu-title");
    await page.click(".wm-menu-item", "Settings");
    await page.until(
      "return document.querySelector('.vx-view:not([hidden])')?.innerText.includes('How it looks')",
      "the settings page",
    );
    await page.click(".vx-folder", "Inbox");
    await page.press(".vx-menu-title:nth-of-type(3)");
    await page.click(".wm-menu-item", "One line, in columns");
    await page.until(
      "return document.querySelector('.wm-mail-list')?.dataset.lines === 'one'",
      "one line per message",
    );
    await page.press(".vx-menu-title:nth-of-type(3)");
    await page.click(".wm-menu-item", "Two lines per message");
    await page.until(
      "return document.querySelector('.wm-mail-list')?.dataset.lines === 'two'",
      "two lines per message",
    );
  },
  async "pauses an address from a message"(page) {
    await page.click(".wm-mail-hit", "Your order is on its way");
    await page.click(".wm-delivered button", "Pause this address");
    await page.click(".wm-dialog button", "Pause this address");
    await page.until(
      "return document.querySelector('.wm-delivered')?.innerText.includes('(paused)')",
      "the paused address",
    );
    await page.click(".vx-folder", "All addresses");
    await page.click(".wm-address-table button", "shop.k4d2@vael.pw");
    await page.click(".wm-detail button", "Turn on again");
    await page.until(
      "return !!document.querySelector('.wm-detail')?.innerText.includes('Pause')",
      "the address to be on again",
    );
    await page.click(".vx-folder", "Inbox");
  },
  async "encrypts the mailbox and opens a sealed message"(page) {
    const cached = () => readdirSync(data(page)).some((name) => /^cache-.*\.db$/.test(name));
    for (let i = 0; i < 40 && !cached(); i += 1) await page.wait(100);
    check(cached(), "the offline copy was never written");
    await page.click(".vx-folder", "Settings");
    await page.click(".wm-settings-nav a", "Privacy");
    await page.click(
      "#setting-mailbox-encryption input[role=switch], #setting-mailbox-encryption .wm-switch",
    );
    await page.until("return !!document.querySelector('.wm-dialog [name=accountKey]')", "the form");
    await page.type(".wm-dialog [name=accountKey]", "1234567890123456");
    await page.type(".wm-dialog [name=factor]", "123456");
    await page.click(".wm-dialog button", "Show my mailbox key");
    const groups = await page.until(
      `const found = [...document.querySelectorAll('.wm-mailbox-key code')].map((group) => group.textContent.trim());
       return found.length === 8 && found`,
      "the mailbox key",
    );
    await page.click(".wm-dialog button", "I saved it");
    await page.type(".wm-dialog [name=group3]", groups[2]);
    await page.type(".wm-dialog [name=group7]", groups[6]);
    await page.click(".wm-dialog .wm-check-label input");
    await page.click(".wm-dialog button", "Turn on");
    await page.until("return !document.querySelector('.wm-dialog')", "encryption to be on", 30_000);
    for (let i = 0; i < 40 && cached(); i += 1) await page.wait(100);
    check(!cached(), "readable mail stayed on disk after encryption was turned on");

    await page.click(".vx-folder", "Inbox");
    await page.press(".vx-menu-title");
    await page.click(".wm-menu-item", "Check for mail");
    await page.click(".wm-mail-hit", "Where the spare key is");
    await page.until(
      "return document.querySelector('.wm-pgp-message')?.innerText.includes('under the blue pot')",
      "the decrypted text",
      20_000,
    );

    await page.click(".vx-lock");
    await page.until(
      `return ![...document.querySelectorAll('.vx-view:not([hidden])')]
         .some((view) => view.innerText.includes('blue pot'))`,
      "the text to go away",
    );
    await page.until(`return ${rows}[0]?.innerText.includes('Locked')`, "locked rows");
    await page.click(".wm-mail-hit", "Locked");
    await page.until("return !!document.querySelector('.wm-unlock-input input')", "the prompt");
    await page.type(".wm-unlock-input input", groups.join("-").toLowerCase());
    await page.click(".wm-unlock-panel button", "Unlock");
    await page.until(`return ${rows}[0]?.innerText.includes('Mara')`, "mail after unlocking");
  },
  async "logs no crash"(page) {
    const bad = page
      .logs()
      .split("\n")
      .filter((line) => /crash|panicked|interface error|page process/i.test(line));
    check(!bad.length, bad.join("\n"));
  },
};

mkdirSync(shots, { recursive: true });
const server = await serve();
let page;
try {
  page = await launch({ binary, origin: `http://127.0.0.1:${serverPort}`, port: driverPort });
  for (const [name, step] of Object.entries(steps)) {
    const started = Date.now();
    try {
      await step(page);
      console.log(`ok    ${name} (${Date.now() - started} ms)`);
    } catch (error) {
      failures.push(name);
      console.error(`FAIL  ${name}: ${error.message}`);
      await page.screenshot(join(shots, `${name.replace(/\W+/g, "-")}.png`)).catch(() => undefined);
    }
  }
} finally {
  await page?.stop();
  server.kill();
}
if (failures.length) process.exit(1);
console.log("all native checks passed");

import { createServer as createHttpServer } from "node:http";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { createServer as createVite } from "vite";
import { WebSocketServer } from "ws";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.PORT ?? 4010);
const verbose = process.argv.includes("--verbose");
const token = "dev-session";

const vite = await createVite({
  root,
  appType: "custom",
  logLevel: "warn",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const mock = await vite.ssrLoadModule("/src/lib/bridge/mock/index.ts");

const sockets = new Set();

function reply(response, status, value, headers = {}) {
  const body = value === undefined ? "" : JSON.stringify(value);
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(body);
}

async function read(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  if (!raw.length) return undefined;
  try {
    return JSON.parse(raw.toString("utf8"));
  } catch {
    return undefined;
  }
}

function snapshot() {
  const { value: bootstrap } = mock.mockRequest({ path: "/api/webmail/bootstrap", method: "GET" });
  const { value: inbox } = mock.mockRequest({
    path: "/api/webmail/mail?view=inbox&limit=30&sort=newest",
    method: "GET",
  });
  return { bootstrap, inbox };
}

let revision = 1;

function push(socket) {
  revision += 1;
  socket.send(
    JSON.stringify({
      version: 1,
      type: "mailbox.snapshot",
      revision,
      ...snapshot(),
      threads: [],
      queries: [],
    }),
  );
}

function session(body) {
  if (body?.action === "start") {
    if (body.accountKey.replace(/\D/g, "").startsWith("0")) {
      return [401, { code: "invalid_credentials" }];
    }
    if (body.accountKey.replace(/\D/g, "").startsWith("2")) {
      return [200, { methods: ["totp", "recovery"] }];
    }
  }
  if (body?.action === "finish" && body.factor === "000000") {
    return [401, { code: "invalid_credentials" }];
  }
  return [
    200,
    { redirectTo: "/dashboard/overview" },
    { "set-cookie": `__Host-vael-session=${token}; Path=/; Secure; HttpOnly` },
  ];
}

const server = createHttpServer(async (request, response) => {
  const path = request.url ?? "/";
  const method = request.method ?? "GET";
  if (verbose) console.log(method, path);
  if (path === "/dev/arrive" && method === "POST") {
    mock.mockArrive?.();
    for (const socket of sockets) push(socket);
    return reply(response, 200, { ok: true });
  }
  const body = await read(request);
  if (path === "/api/session" && method === "POST") return reply(response, ...session(body));
  if (path === "/api/session") return reply(response, 200, { ok: true });
  if (!(request.headers.cookie ?? "").includes(token)) {
    return reply(response, 401, { code: "unauthorized" });
  }
  const asset = mock.mockAsset?.(path);
  if (asset) {
    response.writeHead(200, { "content-type": asset.type });
    return response.end(Buffer.from(asset.base64, "base64"));
  }
  const result = mock.mockRequest({ path, method, body });
  return reply(response, result.status, result.value);
});

const realtime = new WebSocketServer({ noServer: true });
server.on("upgrade", (request, socket, head) => {
  if (!(request.headers.cookie ?? "").includes(token)) {
    socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
    return;
  }
  realtime.handleUpgrade(request, socket, head, (client) => {
    sockets.add(client);
    client.on("close", () => sockets.delete(client));
    client.on("message", (data) => {
      const frame = JSON.parse(data.toString());
      if (verbose) console.log("ws", frame.type, frame.method ?? "", frame.path ?? "");
      if (frame.type === "ping") client.send(JSON.stringify({ version: 1, type: "pong" }));
      if (frame.type === "subscribe") push(client);
      if (frame.type !== "request") return;
      const result = mock.mockRequest(frame);
      client.send(
        JSON.stringify({
          version: 1,
          type: "response",
          id: frame.id ?? randomUUID(),
          status: result.status,
          value: result.value,
        }),
      );
      if (frame.method !== "GET") push(client);
    });
    client.send(
      JSON.stringify({ version: 1, type: "ready", rpc: true, snapshots: true, ping: true }),
    );
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`VaelMail dev server on http://127.0.0.1:${port}`);
});

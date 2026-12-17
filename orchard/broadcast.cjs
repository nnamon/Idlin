// Optional read-only loopback transport for the existing local clock.
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { randomUUID } = require("node:crypto");

function viewerFiles() {
  const index = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const files = new Map();
  for (const [, name] of index.matchAll(/(?:src|href)="([\w./-]+)"/g))
    files.set("/" + name, path.join(__dirname, name));
  files.set("/dist/lock-basin.webp", path.join(__dirname, "dist/lock-basin.webp"));
  for (const file of files.values()) fs.accessSync(file, fs.constants.R_OK);
  return { index, files };
}
function viewerOrigins(extra) {
  const origins = new Set(["http://127.0.0.1:4320", "http://localhost:4320"]);
  for (const item of extra?.split(",") ?? []) {
    const value = item.trim();
    if (!value) continue;
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.origin !== value)
      throw Error("Expected a complete HTTP or HTTPS origin in IDLIN_ORIGINS");
    origins.add(value);
  }
  return origins;
}
function broadcast(owner, voyage, onError, chat) {
  const origins = viewerOrigins(process.env.IDLIN_ORIGINS);
  const hosts = new Set([...origins].map((origin) => new URL(origin).host));
  const root = voyage ? "/?voyage" : "/";
  const { index, files } = viewerFiles();
  // Keep scripts and styles from the same checkout as the startup index.
  const assets = new Map();
  for (const [url, file] of files)
    if (/\.(js|css)$/.test(url)) assets.set(url, fs.readFileSync(file));
  const view = assets.get("/view.js").toString("utf8");
  const client = fs.readFileSync(path.join(__dirname, "watch.js"), "utf8");
  const mime = { ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp" };
  let session = randomUUID();
  let arrivals = owner.arrivals();
  let labels = owner.labels;
  let current,
    serial = 0;
  const room = require("./input.cjs").openRoom(owner);
  const waiting = new Set();
  function deliver(res) {
    waiting.delete(res);
    res.writeHead(200, { "Content-Type": "application/json", "X-Frame": String(serial) });
    res.end(current);
  }
  const detach = owner.attach((snapshot) => {
    current = snapshot;
    serial++;
    const active = owner.arrivals();
    const currentLabels = owner.labels;
    if (
      active.length !== arrivals.length ||
      currentLabels?.some(([, label], i) => label !== labels[i][1])
    ) {
      labels = currentLabels;
      arrivals = active;
      session = randomUUID();
      for (const pending of waiting) {
        pending.writeHead(409);
        pending.end();
      }
      waiting.clear();
      return;
    }
    for (const pending of waiting) deliver(pending);
  }, onError);
  const server = http.createServer((req, res) => {
    const { host, origin } = req.headers;
    const url = req.url;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    function finish(code, body = "", type = "text/plain") {
      res.writeHead(code, { "Content-Type": type });
      res.end(body);
    }
    if (
      !hosts.has(host) ||
      (origin !== undefined && (!origins.has(origin) || new URL(origin).host !== host)) ||
      ["cross-site", "same-site"].includes(req.headers["sec-fetch-site"])
    )
      return finish(403);
    if (chat && url.startsWith("/chat")) return chat(req, res, finish);
    if (req.method !== "GET") return finish(405);
    if (url === "/" && voyage) {
      res.setHeader("Location", root);
      return finish(302);
    }
    if (url === root) return finish(200, index, "text/html; charset=utf-8");
    if (url === "/view.js") {
      // Keep the owner binding and viewer in a single response. A failed load
      // must never fall through to the browser's independent save.
      const initial = {
        initial: current,
        session,
        serial,
        names: owner.names,
        labels,
        arrivals,
      };
      return finish(
        200,
        "window.orchardStream=" + JSON.stringify(initial) + ";\n" + view + "\n" + client,
        "text/javascript; charset=utf-8",
      );
    }
    if (url === "/room") return finish(200, JSON.stringify(room.read()), "application/json");
    if (url === "/frame") {
      if (req.headers["x-session"] !== session) return finish(409);
      if (req.headers["x-frame"] !== String(serial)) return deliver(res);
      if (waiting.size >= 8) return finish(503);
      waiting.add(res);
      res.once("close", () => waiting.delete(res));
      return;
    }
    const file = files.get(url);
    if (!file) return finish(404);
    if (assets.has(url)) return finish(200, assets.get(url), mime[path.extname(file)]);
    res.setHeader("Content-Type", mime[path.extname(file)]);
    const stream = fs.createReadStream(file);
    stream.on("error", () => (res.headersSent ? res.destroy() : finish(404)));
    res.once("close", () => stream.destroy());
    stream.pipe(res);
  });
  server.on("error", onError);
  server.listen(4320, process.env.IDLIN_HOST || "127.0.0.1");
  return {
    server,
    close() {
      room.close();
      detach();
      server.close();
      server.closeAllConnections();
    },
  };
}
module.exports = { broadcast, viewerFiles };

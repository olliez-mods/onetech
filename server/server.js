#!/usr/bin/env node
"use strict";

// Static file server for the built site (the public/ folder), no dependencies.
// server.py does exactly the same job; run whichever you have. See SERVER.md.
//
//   node server/server.js [--port 5100] [--host 127.0.0.1] [--root path/to/public]
//
// Settings can also come from ONETECH_PORT, ONETECH_HOST and ONETECH_ROOT
// (including from .env when the dotenv package is installed).
//
// Behaviour:
//   - a file is served as is
//   - a folder is served by its index.html, with or without a trailing slash (the per-item
//     embed pages live in folders)
//   - any other path without a file extension gets the main index.html, so app routes work
//   - a missing path that looks like a file (has an extension) is a real 404
//   - GET and HEAD only (plus /api/update), byte ranges for audio, ETag/Last-Modified, no dotfiles

try { require("../loadEnv"); } catch (e) { /* dotenv is optional here */ }

const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

function option(name, envName, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i != -1 && process.argv[i + 1]) return process.argv[i + 1];
  return process.env[envName] || fallback;
}

const PORT = parseInt(option("port", "ONETECH_PORT", "5100"));
const HOST = option("host", "ONETECH_HOST", "127.0.0.1");
const ROOT = path.resolve(option("root", "ONETECH_ROOT", path.join(__dirname, "..", "public")));
let REAL_ROOT = ROOT; // ROOT with symlinks resolved, so a link inside it cannot lead outside
try { REAL_ROOT = fs.realpathSync(ROOT); } catch (e) { /* missing until the first build */ }

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".map": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
};

// Pages, data and the (unhashed) bundle are always revalidated; images and sounds can be kept a day
const REVALIDATE = new Set([".html", ".json", ".js", ".css", ".txt", ".xml", ".map", ".webmanifest"]);

function cacheControl(ext) {
  return REVALIDATE.has(ext) ? "no-cache" : "public, max-age=86400";
}

function reply(res, status, body, extra) {
  const text = Buffer.from(body);
  res.writeHead(status, Object.assign({
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": text.length,
  }, extra));
  res.end(res.req.method == "HEAD" ? undefined : text);
}

// Returns {start, end} for a satisfiable single range, "invalid" for one that cannot be met, or null for none
function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header || "");
  if (!match || (match[1] == "" && match[2] == "")) return null;
  let start, end;
  if (match[1] == "") { // last N bytes
    start = Math.max(size - parseInt(match[2]), 0);
    end = size - 1;
  } else {
    start = parseInt(match[1]);
    end = match[2] == "" ? size - 1 : Math.min(parseInt(match[2]), size - 1);
  }
  if (start >= size || start > end) return "invalid";
  return { start, end };
}

function serveFile(req, res, file, stat) {
  const ext = path.extname(file).toLowerCase();
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Last-Modified": stat.mtime.toUTCString(),
    "ETag": etag,
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl(ext),
    "X-Content-Type-Options": "nosniff",
  };

  const noneMatch = req.headers["if-none-match"];
  const since = req.headers["if-modified-since"];
  const unchanged = noneMatch
    ? noneMatch.split(",").map(s => s.trim()).includes(etag)
    : since && Math.floor(stat.mtimeMs / 1000) <= Math.floor(new Date(since).getTime() / 1000);
  if (unchanged) {
    res.writeHead(304, headers);
    return res.end();
  }

  let status = 200;
  let start = 0, end = stat.size - 1;
  const range = parseRange(req.headers["range"], stat.size);
  if (range == "invalid") {
    res.writeHead(416, { "Content-Range": `bytes */${stat.size}`, "Content-Length": 0 });
    return res.end();
  }
  if (range) {
    status = 206;
    ({ start, end } = range);
    headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
  }
  headers["Content-Length"] = stat.size == 0 ? 0 : end - start + 1;

  res.writeHead(status, headers);
  if (req.method == "HEAD" || stat.size == 0) return res.end();
  fs.createReadStream(file, { start, end })
    .on("error", () => res.destroy())
    .pipe(res);
}

// The file or index.html a request path points at, or null (also for anything outside ROOT)
function lookup(segments) {
  const full = path.join(ROOT, ...segments);
  if (full != ROOT && !full.startsWith(ROOT + path.sep)) return null;
  let stat;
  try {
    const real = fs.realpathSync(full);
    if (real != REAL_ROOT && !real.startsWith(REAL_ROOT + path.sep)) return null;
    stat = fs.statSync(full);
  } catch (e) { return null; }
  if (stat.isDirectory()) {
    const index = path.join(full, "index.html");
    try { return { file: index, stat: fs.statSync(index) }; } catch (e) { return null; }
  }
  return stat.isFile() ? { file: full, stat } : null;
}

// The page on /update: status and history written by updateJob.js, and a POST that starts it
const UPDATE_FILE = path.join(ROOT, "static", "update", "status.json");
const UPDATE_STALE_MS = 3 * 3600000;

function updateStatus() {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(UPDATE_FILE, "utf8")); } catch (e) { /* nothing has run yet */ }
  const now = Date.now();
  return {
    now,
    running: raw.state == "running" && now - raw.startedAt < UPDATE_STALE_MS,
    nextAllowedAt: raw.nextAllowedAt || 0,
    lastResult: raw.lastResult || null,
    history: raw.history || [],
  };
}

function handleUpdate(req, res) {
  let status = 200;
  const data = updateStatus();
  if (req.method == "POST") {
    req.resume();
    if (data.running || data.now < data.nextAllowedAt) {
      status = 429;
    } else {
      status = 202;
      spawn("bash", ["update", "web"], { cwd: path.join(__dirname, ".."), detached: true, stdio: "ignore" }).unref();
    }
  }
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-store" });
  res.end(req.method == "HEAD" ? undefined : body);
}

function handle(req, res) {
  if (req.url.split("?")[0] == "/api/update") {
    if (["GET", "HEAD", "POST"].includes(req.method)) return handleUpdate(req, res);
    return reply(res, 405, "Method Not Allowed", { "Allow": "GET, HEAD, POST" });
  }
  if (req.method != "GET" && req.method != "HEAD")
    return reply(res, 405, "Method Not Allowed", { "Allow": "GET, HEAD" });

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch (e) {
    return reply(res, 400, "Bad Request");
  }
  if (pathname.includes("\0") || pathname.includes("\\"))
    return reply(res, 400, "Bad Request");

  const segments = pathname.split("/").filter(Boolean);
  if (segments.includes(".."))
    return reply(res, 400, "Bad Request");
  if (segments.some(s => s.startsWith(".")))
    return reply(res, 404, "Not Found");

  const found = lookup(segments);
  if (found) return serveFile(req, res, found.file, found.stat);

  // Something that looks like a file is a real miss; anything else is an app route
  const last = segments[segments.length - 1] || "";
  if (last.includes("."))
    return reply(res, 404, "Not Found");

  const index = lookup([]);
  if (index) return serveFile(req, res, index.file, index.stat);
  reply(res, 404, "index.html not found. Run npm run build first.");
}

const server = http.createServer((req, res) => {
  res.req = req;
  try {
    handle(req, res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) reply(res, 500, "Internal Server Error");
    else res.destroy();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Serving ${ROOT} on http://${HOST}:${PORT}`);
});

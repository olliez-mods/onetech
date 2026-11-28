#!/usr/bin/env node
"use strict";

// Runs the same checks against server.js and server.py so the two stay in step.
//   node server/test.js
// Set ONETECH_TEST_PYTHON to pick the Python command (default: python on Windows, python3 elsewhere).

const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

const PYTHON = process.env.ONETECH_TEST_PYTHON || (process.platform == "win32" ? "python" : "python3");

// A small site: the app shell, an embed page folder, data, an image, a sound, and a file outside the root
function makeFixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "onetech-server-test-"));
  const root = path.join(base, "public");
  const write = (rel, content) => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  write("index.html", "<html>APP SHELL</html>");
  write("7-Foo/index.html", "<html>FOO EMBED PAGE</html>");
  write("static/a.json", '{"a":1}');
  write("static/pic.png", Buffer.from([137, 80, 78, 71, 1, 2, 3, 4]));
  write("static/embeds/7.jpg", Buffer.from([255, 216, 255, 1, 2, 3]));
  write("static/sounds/x.mp3", Buffer.from("0123456789"));
  write("empty-dir/placeholder.txt", "x");
  write(".secret", "hidden");
  fs.writeFileSync(path.join(base, "secret.txt"), "OUTSIDE ROOT");
  let symlink = false;
  try {
    fs.symlinkSync(path.join(base, "secret.txt"), path.join(root, "link.txt"));
    symlink = true;
  } catch (e) { /* creating links can need extra rights on Windows */ }
  return { base, root, symlink };
}

function request(port, method, urlPath, headers) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path: urlPath, headers }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end();
  });
}

function start(command, args, port) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args.concat(["--port", String(port), "--host", "127.0.0.1"]), { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error(`did not start: ${output}`)); }, 8000);
    child.stdout.on("data", d => {
      output += d;
      if (output.includes("Serving")) { clearTimeout(timer); resolve(child); }
    });
    child.stderr.on("data", d => { output += d; });
    child.on("error", e => { clearTimeout(timer); reject(e); });
    child.on("exit", code => { clearTimeout(timer); reject(new Error(`exited ${code}: ${output}`)); });
  });
}

async function checks(port, fixture) {
  const results = [];
  const check = async (name, fn) => {
    try {
      const problem = await fn();
      results.push({ name, ok: !problem, problem });
    } catch (e) {
      results.push({ name, ok: false, problem: e.message });
    }
  };
  const text = r => r.body.toString();
  const isShell = r => r.status == 200 && text(r).includes("APP SHELL");

  await check("/ serves the app shell as html", async () => {
    const r = await request(port, "GET", "/");
    return !isShell(r) ? `got ${r.status} ${text(r)}` : !/^text\/html/.test(r.headers["content-type"]) ? `type ${r.headers["content-type"]}` : null;
  });
  await check("embed page folder is served without a trailing slash", async () => {
    const r = await request(port, "GET", "/7-Foo");
    return r.status == 200 && text(r).includes("FOO EMBED PAGE") ? null : `got ${r.status} ${text(r)}`;
  });
  await check("embed page folder is served with a trailing slash", async () => {
    const r = await request(port, "GET", "/7-Foo/");
    return r.status == 200 && text(r).includes("FOO EMBED PAGE") ? null : `got ${r.status} ${text(r)}`;
  });
  await check("query string is ignored", async () => {
    const r = await request(port, "GET", "/7-Foo?x=1&y=2");
    return text(r).includes("FOO EMBED PAGE") ? null : `got ${r.status} ${text(r)}`;
  });
  await check("app sub-route under an embed folder gets the app shell", async () => {
    const r = await request(port, "GET", "/7-Foo/recipe");
    return isShell(r) ? null : `got ${r.status} ${text(r)}`;
  });
  await check("unknown route gets the app shell", async () => {
    const r = await request(port, "GET", "/some-unknown-route");
    return isShell(r) ? null : `got ${r.status} ${text(r)}`;
  });
  await check("folder without an index gets the app shell", async () => {
    const r = await request(port, "GET", "/empty-dir");
    return isShell(r) ? null : `got ${r.status} ${text(r)}`;
  });
  await check("json file: type, no-cache, ETag", async () => {
    const r = await request(port, "GET", "/static/a.json");
    if (r.status != 200 || text(r) != '{"a":1}') return `got ${r.status} ${text(r)}`;
    if (!/^application\/json/.test(r.headers["content-type"])) return `type ${r.headers["content-type"]}`;
    if (r.headers["cache-control"] != "no-cache") return `cache-control ${r.headers["cache-control"]}`;
    return r.headers["etag"] ? null : "no ETag";
  });
  await check("matching ETag gives 304 with no body", async () => {
    const first = await request(port, "GET", "/static/a.json");
    const r = await request(port, "GET", "/static/a.json", { "If-None-Match": first.headers["etag"] });
    return r.status == 304 && r.body.length == 0 ? null : `got ${r.status}, ${r.body.length} bytes`;
  });
  await check("stale ETag still gets the file", async () => {
    const r = await request(port, "GET", "/static/a.json", { "If-None-Match": '"nope"' });
    return r.status == 200 ? null : `got ${r.status}`;
  });
  await check("image: type and a day of caching", async () => {
    const r = await request(port, "GET", "/static/pic.png");
    if (r.status != 200 || r.body.length != 8) return `got ${r.status}, ${r.body.length} bytes`;
    if (r.headers["content-type"] != "image/png") return `type ${r.headers["content-type"]}`;
    return r.headers["cache-control"] == "public, max-age=86400" ? null : `cache-control ${r.headers["cache-control"]}`;
  });
  await check("card image is image/jpeg", async () => {
    const r = await request(port, "GET", "/static/embeds/7.jpg");
    return r.status == 200 && r.headers["content-type"] == "image/jpeg" ? null : `got ${r.status} ${r.headers["content-type"]}`;
  });
  await check("missing file is a real 404, not the app shell", async () => {
    const r = await request(port, "GET", "/static/missing.png");
    return r.status == 404 && !text(r).includes("APP SHELL") ? null : `got ${r.status} ${text(r)}`;
  });
  await check("dotfile is hidden", async () => {
    const r = await request(port, "GET", "/.secret");
    return r.status == 404 && !text(r).includes("hidden") ? null : `got ${r.status} ${text(r)}`;
  });
  for (const attack of ["/%2e%2e/secret.txt", "/..%2fsecret.txt", "/static/..%2f..%2fsecret.txt", "/static/../../secret.txt", "/..%5csecret.txt", "/%00"]) {
    await check(`path traversal blocked: ${attack}`, async () => {
      const r = await request(port, "GET", attack);
      // Any refusal is fine (the servers differ between 400 and 404); a 200 or the secret is not
      return r.status == 200 || text(r).includes("OUTSIDE ROOT") ? `got ${r.status} ${text(r)}` : null;
    });
  }
  if (fixture.symlink) {
    await check("symlink to a file outside the root is not followed", async () => {
      const r = await request(port, "GET", "/link.txt");
      return text(r).includes("OUTSIDE ROOT") ? "followed the link out of the root" : null;
    });
  }
  await check("HEAD has headers and no body", async () => {
    const r = await request(port, "HEAD", "/static/a.json");
    return r.status == 200 && r.body.length == 0 && r.headers["content-length"] == "7" ? null : `got ${r.status}, ${r.body.length} bytes, length ${r.headers["content-length"]}`;
  });
  await check("POST is 405", async () => {
    const r = await request(port, "POST", "/");
    return r.status == 405 ? null : `got ${r.status}`;
  });
  await check("full response advertises byte ranges", async () => {
    const r = await request(port, "GET", "/static/sounds/x.mp3");
    return r.status == 200 && r.headers["accept-ranges"] == "bytes" && text(r) == "0123456789" ? null : `got ${r.status} ${r.headers["accept-ranges"]}`;
  });
  await check("Range bytes=2-5 gives 206 with those bytes", async () => {
    const r = await request(port, "GET", "/static/sounds/x.mp3", { Range: "bytes=2-5" });
    if (r.status != 206 || text(r) != "2345") return `got ${r.status} ${text(r)}`;
    return r.headers["content-range"] == "bytes 2-5/10" ? null : `content-range ${r.headers["content-range"]}`;
  });
  await check("Range bytes=7- runs to the end", async () => {
    const r = await request(port, "GET", "/static/sounds/x.mp3", { Range: "bytes=7-" });
    return r.status == 206 && text(r) == "789" ? null : `got ${r.status} ${text(r)}`;
  });
  await check("Range bytes=-3 is the last three bytes", async () => {
    const r = await request(port, "GET", "/static/sounds/x.mp3", { Range: "bytes=-3" });
    return r.status == 206 && text(r) == "789" ? null : `got ${r.status} ${text(r)}`;
  });
  await check("Range past the end is 416", async () => {
    const r = await request(port, "GET", "/static/sounds/x.mp3", { Range: "bytes=50-60" });
    return r.status == 416 ? null : `got ${r.status}`;
  });
  return results;
}

async function main() {
  const fixture = makeFixture();
  const servers = [
    { name: "server.js (Node)", command: process.execPath, args: [path.join(__dirname, "server.js"), "--root", fixture.root] },
    { name: "server.py (Python)", command: PYTHON, args: [path.join(__dirname, "server.py"), "--root", fixture.root] },
  ];
  let failed = 0;
  let port = 5300 + Math.floor(Math.random() * 400);

  for (const server of servers) {
    let child;
    try {
      child = await start(server.command, server.args, ++port);
    } catch (e) {
      console.log(`\n${server.name}\n  could not start: ${e.message}`);
      failed++;
      continue;
    }
    const results = await checks(port, fixture);
    child.removeAllListeners("exit");
    child.kill();
    const bad = results.filter(r => !r.ok);
    failed += bad.length;
    console.log(`\n${server.name}: ${results.length - bad.length}/${results.length} passed`);
    for (const r of bad) console.log(`  FAIL ${r.name}: ${r.problem}`);
  }

  fs.rmSync(fixture.base, { recursive: true, force: true });
  console.log(failed ? `\n${failed} problem(s)` : "\nAll checks passed on both servers");
  process.exit(failed ? 1 : 0);
}

main();

"use strict";

// Started by the servers when someone presses the button on /update (through "./update web").
// Checks whether the game data has anything new, runs "./update data" if so, and records the
// result in <public>/static/update/status.json, which the servers hand to the page.

try { require("../loadEnv"); } catch (e) { /* dotenv is optional here */ }

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const PROJECT = path.resolve(__dirname, "..");
const ROOT = path.resolve(process.env.ONETECH_ROOT || path.join(PROJECT, "public"));
const DIR = path.join(ROOT, "static", "update");
const STATUS = path.join(DIR, "status.json");
const LOCK = path.join(DIR, "lock");
const COOLDOWN_MS = (parseInt(process.env.ONETECH_UPDATE_COOLDOWN_MIN) || 60) * 60000;
const CHECK_COOLDOWN_MS = 60000;
const STALE_MS = 3 * 3600000;
const HISTORY_LIMIT = 100;
const LISTED_OBJECTS = 20;
const DATA_DIR = process.env.ONETECH_PROCESS_GIT_PATH || path.join(PROJECT, "process", "OneLifeData7");

function git(...args) {
  const r = spawnSync("git", args, { cwd: DATA_DIR, encoding: "utf8", timeout: 60000 });
  return r.status === 0 ? r.stdout.trim() : null;
}

function readStatus() {
  try { return JSON.parse(fs.readFileSync(STATUS, "utf8")); } catch (e) { return {}; }
}

function writeStatus(status) {
  fs.writeFileSync(STATUS + ".tmp", JSON.stringify(status));
  fs.renameSync(STATUS + ".tmp", STATUS);
}

function takeLock() {
  try {
    fs.mkdirSync(LOCK);
  } catch (e) {
    if (e.code != "EEXIST") throw e;
    if (Date.now() - fs.statSync(LOCK).mtimeMs < STALE_MS) return false;
    fs.rmSync(LOCK, { recursive: true, force: true });
    fs.mkdirSync(LOCK);
  }
  return true;
}

// Whether the data repo has a newer master or a new release tag than what is processed
function upstreamHasNews() {
  if (process.env.ONETECH_PROCESS_GIT_PATH || !fs.existsSync(DATA_DIR)) return true;
  const remote = git("ls-remote", "origin", "master", "refs/tags/*");
  if (remote === null) return true;
  const remoteMaster = (remote.split("\n").find(l => l.endsWith("\trefs/heads/master")) || "").split("\t")[0];
  const remoteTags = remote.split("\n").filter(l => l.includes("refs/tags/") && !l.endsWith("^{}"))
    .map(l => l.split("refs/tags/")[1]);
  const localTags = new Set((git("tag", "-l") || "").split("\n"));
  return remoteMaster != git("rev-parse", "refs/heads/master") || remoteTags.some(t => !localTags.has(t));
}

function objectName(sha, file) {
  return (git("show", `${sha}:${file}`) || "").split("\n")[1] || file;
}

function summarize(before, after, tagsBefore) {
  const summary = { commits: 0, objectsAdded: 0, objectsChanged: 0, sprites: 0, sounds: 0, newObjects: [], newVersions: [] };
  if (!before || !after) return summary;
  summary.commits = parseInt(git("rev-list", "--count", `${before}..${after}`)) || 0;
  const changes = (git("diff", "--name-status", `${before}..${after}`) || "").split("\n").filter(Boolean)
    .map(line => line.split("\t"));
  const added = [];
  for (const [status, file] of changes) {
    if (/^objects\/\d+\.txt$/.test(file)) {
      if (status == "A") added.push(file);
      else if (status == "M") summary.objectsChanged++;
    } else if (/^sprites\/.*\.tga$/.test(file)) summary.sprites++;
    else if (/^sounds\/.*\.aiff$/.test(file)) summary.sounds++;
  }
  summary.objectsAdded = added.length;
  summary.newObjects = added.slice(0, LISTED_OBJECTS).map(file => objectName(after, file));
  const tags = (git("tag", "-l", "OneLife_v*") || "").split("\n").filter(t => t && !tagsBefore.has(t));
  summary.newVersions = tags.map(t => t.replace("OneLife_v", ""));
  summary.totalObjects = (git("ls-tree", "--name-only", after, "objects/") || "").split("\n").filter(f => f.endsWith(".txt")).length;
  return summary;
}

function main() {
  fs.mkdirSync(DIR, { recursive: true });
  if (!takeLock()) return;
  const finish = () => fs.rmSync(LOCK, { recursive: true, force: true });

  const status = readStatus();
  const now = Date.now();
  if (now < (status.nextAllowedAt || 0)) return finish();

  if (!upstreamHasNews()) {
    status.lastResult = { at: now, text: "Checked: the game data has nothing new" };
    status.nextAllowedAt = now + CHECK_COOLDOWN_MS;
    status.state = "idle";
    writeStatus(status);
    return finish();
  }

  const before = git("rev-parse", "refs/heads/master");
  const tagsBefore = new Set((git("tag", "-l") || "").split("\n"));
  status.state = "running";
  status.startedAt = now;
  status.nextAllowedAt = now + COOLDOWN_MS;
  writeStatus(status);

  const log = fs.openSync(path.join(os.tmpdir(), "onetech-update.log"), "w");
  const child = spawn("bash", ["update", "data"], { cwd: PROJECT, stdio: ["ignore", log, log] });
  child.on("exit", code => {
    const finished = Date.now();
    const done = readStatus();
    const summary = code === 0 ? summarize(before, git("rev-parse", "refs/heads/master"), tagsBefore) : null;
    const entry = { startedAt: now, finishedAt: finished, durationSec: Math.round((finished - now) / 1000), ok: code === 0 };
    if (summary) entry.summary = summary;
    else entry.error = `The update failed (exit code ${code})`;
    done.history = [entry].concat(done.history || []).slice(0, HISTORY_LIMIT);
    done.lastResult = { at: finished, text: describe(entry) };
    done.state = "idle";
    writeStatus(done);
    finish();
  });
}

function describe(entry) {
  if (!entry.ok) return entry.error;
  const s = entry.summary;
  const parts = [];
  if (s.objectsAdded) parts.push(`+${s.objectsAdded} object${s.objectsAdded == 1 ? "" : "s"}`);
  if (s.objectsChanged) parts.push(`${s.objectsChanged} changed`);
  if (s.newVersions.length) parts.push(`new version ${s.newVersions.join(", ")}`);
  return parts.length ? parts.join(", ") : "Updated, no object changes";
}

main();

#!/usr/bin/env python3
"""Static file server for the built site (the public/ folder), standard library only.

server.js does exactly the same job; run whichever you have. See SERVER.md.

    python3 server/server.py [--port 5100] [--host 127.0.0.1] [--root path/to/public]

Settings can also come from ONETECH_PORT, ONETECH_HOST and ONETECH_ROOT, or from the
.env file at the project root (ONETECH_ENV_FILE picks another).

Behaviour:
  - a file is served as is
  - a folder is served by its index.html, with or without a trailing slash (the per-item
    embed pages live in folders)
  - any other path without a file extension gets the main index.html, so app routes work
  - a missing path that looks like a file (has an extension) is a real 404
  - GET and HEAD only (plus /api/update), byte ranges for audio, ETag/Last-Modified, no dotfiles
"""

import json
import os
import re
import subprocess
import sys
import time
from email.utils import formatdate, parsedate_to_datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))


def load_env_file():
    # Same file the Node tools read. Real environment variables win over the file.
    path = os.path.join(HERE, "..", os.environ.get("ONETECH_ENV_FILE", ".env"))
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))
    except OSError:
        pass


def option(name, env_name, fallback):
    flag = f"--{name}"
    if flag in sys.argv:
        i = sys.argv.index(flag)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return os.environ.get(env_name) or fallback


load_env_file()
PORT = int(option("port", "ONETECH_PORT", "5100"))
HOST = option("host", "ONETECH_HOST", "127.0.0.1")
ROOT = os.path.realpath(option("root", "ONETECH_ROOT", os.path.join(HERE, "..", "public")))

MIME = {
    ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
    ".map": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
    ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webp": "image/webp",
    ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
    ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
}

# Pages, data and the (unhashed) bundle are always revalidated; images and sounds can be kept a day
REVALIDATE = {".html", ".json", ".js", ".css", ".txt", ".xml", ".map", ".webmanifest"}


def cache_control(ext):
    return "no-cache" if ext in REVALIDATE else "public, max-age=86400"


def parse_range(header, size):
    """(start, end) for a satisfiable single range, "invalid" for one that cannot be met, None for none."""
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", header or "")
    if not match or (match.group(1) == "" and match.group(2) == ""):
        return None
    if match.group(1) == "":  # last N bytes
        start = max(size - int(match.group(2)), 0)
        end = size - 1
    else:
        start = int(match.group(1))
        end = size - 1 if match.group(2) == "" else min(int(match.group(2)), size - 1)
    if start >= size or start > end:
        return "invalid"
    return (start, end)


def lookup(segments):
    """The file or index.html a request path points at as (path, stat), or None (also for anything outside ROOT)."""
    full = os.path.realpath(os.path.join(ROOT, *segments))
    if full != ROOT and not full.startswith(ROOT + os.sep):
        return None
    try:
        if os.path.isdir(full):
            full = os.path.join(full, "index.html")
        if os.path.isfile(full):
            return full, os.stat(full)
    except OSError:
        pass
    return None


# The page on /update: status and history written by updateJob.js, and a POST that starts it
UPDATE_FILE = os.path.join(ROOT, "static", "update", "status.json")
UPDATE_STALE_MS = 3 * 3600 * 1000


def update_status():
    raw = {}
    try:
        with open(UPDATE_FILE, encoding="utf-8") as f:
            raw = json.load(f)
    except (OSError, ValueError):
        pass  # nothing has run yet
    now = int(time.time() * 1000)
    return {
        "now": now,
        "running": raw.get("state") == "running" and now - raw.get("startedAt", 0) < UPDATE_STALE_MS,
        "nextAllowedAt": raw.get("nextAllowedAt", 0),
        "lastResult": raw.get("lastResult"),
        "history": raw.get("history", []),
    }


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "onetech"

    def log_message(self, format, *args):
        pass  # quiet; errors still reach stderr

    def reply(self, status, body, extra=None):
        data = body.encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def serve_file(self, file, stat):
        ext = os.path.splitext(file)[1].lower()
        etag = '"%x-%x"' % (stat.st_size, int(stat.st_mtime * 1000))
        headers = {
            "Content-Type": MIME.get(ext, "application/octet-stream"),
            "Last-Modified": formatdate(stat.st_mtime, usegmt=True),
            "ETag": etag,
            "Accept-Ranges": "bytes",
            "Cache-Control": cache_control(ext),
            "X-Content-Type-Options": "nosniff",
        }

        none_match = self.headers.get("If-None-Match")
        since = self.headers.get("If-Modified-Since")
        unchanged = False
        if none_match:
            unchanged = etag in [s.strip() for s in none_match.split(",")]
        elif since:
            try:
                unchanged = int(stat.st_mtime) <= int(parsedate_to_datetime(since).timestamp())
            except (TypeError, ValueError):
                pass
        if unchanged:
            self.send_response(304)
            for key, value in headers.items():
                self.send_header(key, value)
            self.end_headers()
            return

        status, start, end = 200, 0, stat.st_size - 1
        byte_range = parse_range(self.headers.get("Range"), stat.st_size)
        if byte_range == "invalid":
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{stat.st_size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if byte_range:
            status = 206
            start, end = byte_range
            headers["Content-Range"] = f"bytes {start}-{end}/{stat.st_size}"
        length = 0 if stat.st_size == 0 else end - start + 1
        headers["Content-Length"] = str(length)

        self.send_response(status)
        for key, value in headers.items():
            self.send_header(key, value)
        self.end_headers()
        if self.command == "HEAD" or length == 0:
            return
        with open(file, "rb") as f:
            f.seek(start)
            remaining = length
            while remaining > 0:
                chunk = f.read(min(65536, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)

    def handle_update(self):
        status = 200
        data = update_status()
        if self.command == "POST":
            self.close_connection = True  # a request body, if any, is not read
            if data["running"] or data["now"] < data["nextAllowedAt"]:
                status = 429
            else:
                status = 202
                subprocess.Popen(["bash", "update", "web"], cwd=os.path.join(HERE, ".."), start_new_session=True,
                                 stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def handle_request(self):
        if urlsplit(self.path).path == "/api/update":
            if self.command in ("GET", "HEAD", "POST"):
                return self.handle_update()
            return self.reply(405, "Method Not Allowed", {"Allow": "GET, HEAD, POST"})
        if self.command not in ("GET", "HEAD"):
            return self.reply(405, "Method Not Allowed", {"Allow": "GET, HEAD"})

        pathname = unquote(urlsplit(self.path).path)
        if "\0" in pathname or "\\" in pathname:
            return self.reply(400, "Bad Request")

        segments = [s for s in pathname.split("/") if s]
        if ".." in segments:
            return self.reply(400, "Bad Request")
        if any(s.startswith(".") for s in segments):
            return self.reply(404, "Not Found")

        found = lookup(segments)
        if found:
            return self.serve_file(*found)

        # Something that looks like a file is a real miss; anything else is an app route
        last = segments[-1] if segments else ""
        if "." in last:
            return self.reply(404, "Not Found")

        index = lookup([])
        if index:
            return self.serve_file(*index)
        self.reply(404, "index.html not found. Run npm run build first.")

    def do_request(self):
        try:
            self.handle_request()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:  # noqa: BLE001
            print(e, file=sys.stderr)
            try:
                self.reply(500, "Internal Server Error")
            except OSError:
                pass

    do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = do_PATCH = do_OPTIONS = do_request


class Server(ThreadingHTTPServer):
    daemon_threads = True


if __name__ == "__main__":
    server = Server((HOST, PORT), Handler)
    print(f"Serving {ROOT} on http://{HOST}:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass

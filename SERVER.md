# Server Setup for onetech

How to run a copy of onetech (this fork of the One Hour One Life crafting guide) on a Linux server. The site is a set of static files, so the server only has to serve the `public/` folder. The game data is processed and the site rebuilt with the `update` script.

## What you need

* Node.js and npm (the build uses webpack 3, so `npm run build` sets `--openssl-legacy-provider` for you)
* git
* [ImageMagick](https://www.imagemagick.org/script/index.php) (`magick`, converts sprites and ground tiles), `lame` and [SoX](http://sox.sourceforge.net) (convert sounds)
* the libraries for [node-canvas](https://github.com/Automattic/node-canvas), which composes the object sprites

On Debian or Ubuntu:

```
sudo apt-get install git imagemagick lame sox libsox-fmt-mp3 libcairo2-dev libjpeg-dev libpango1.0-dev libgif-dev build-essential g++
```

A full run can use around 11 GB of memory while it converts sprites (see [Memory](#memory)).

## Install

```
git clone https://github.com/olliez-mods/onetech.git
cd onetech
cp .env.example .env
```

Edit `.env`. At minimum set `ONETECH_SITE_URL` to the public address of the site, or the link preview pages are skipped. The other settings (food bonus, mod name, where to get the game data, server port) are explained in the file. `.env` is ignored by git, so each deployment keeps its own.

Then run the first update. It installs the dependencies, downloads the game data into `process/OneLifeData7`, converts every sprite and sound, and builds the site:

```
chmod +x update
./update
```

The first run takes a long time. Later runs are fast.

## Serving the site

The built site is plain files in `public/`. Use either of the following.

### The built-in static server

```
node server/server.js        # or: npm run serve
python3 server/server.py     # standard library only, no pip install
```

Both do the same thing, so use whichever runtime you have. They serve `public/` on `127.0.0.1:5100`. Change that with `--port`, `--host` and `--root`, or with `ONETECH_PORT`, `ONETECH_HOST` and `ONETECH_ROOT` (also read from `.env`). The host stays on localhost so that only a reverse proxy on the same machine can reach it.

* a file is served as is, a folder by its `index.html` (the embed pages), and any other path without a file extension gets the main `index.html` so app routes work
* a missing path that looks like a file (`/static/missing.png`) is a real 404
* GET and HEAD only, byte ranges for audio, ETag and Last-Modified, no dotfiles, nothing outside `public/`
* no compression and no TLS: put it behind a reverse proxy for that

`npm run test:server` runs the same checks against both servers, so a change to one should be matched in the other.

To keep it running, use a service manager. A minimal systemd unit:

```
[Unit]
Description=Onetech site
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=youruser
WorkingDirectory=/path/to/onetech
ExecStart=/usr/bin/python3 /path/to/onetech/server/server.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

The server reads files from disk on each request, so a rebuild goes live without a restart.

### nginx

Point nginx at `public/` directly (or proxy to the static server above), and add TLS with [Let's Encrypt](https://certbot.eff.org):

```
server {
  root /path/to/onetech/public;
  index index.html;

  server_name example.com edge.example.com www.example.com;

  location / {
    try_files $uri $uri/ /index.html;
  }

  location ~* \.(ico|css|js|gif|jpe?g|png|json|svg)$ {
    # try the file directly
  }

  # ...
}

server {
  listen 80 default_server;
  listen [::]:80 default_server;
  server_name _;
  return 301 https://$host$request_uri;
}
```

Gzip is worth turning on in `/etc/nginx/nginx.conf`:

```
gzip on;

gzip_vary on;
gzip_proxied any;
gzip_comp_level 6;
gzip_buffers 16 8k;
gzip_http_version 1.1;
gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;
gzip_min_length 256;
gzip_disable "MSIE [1-6].(?!.*SV1)";
```

Point the domain at the server.

### The edge site

For vanilla One Hour One Life the processor builds two data sets: `public/static` (the latest release) and `public/static-edge` (the unreleased data on the game repository's master branch). The same built site shows one or the other depending on the host name. A host that starts with `edge` (for example `edge.example.com`) shows the unreleased data, any other host shows the release. Serve both names from the same `public/` folder.

In mod mode (`ONETECH_MOD_NAME` set) there is only `public/static`.


## Updating

`./update` does everything in order:

1. `git pull --ff-only` for the site code
2. `npm ci` for the site and for `process/`
3. `node process download noembeds`: pulls the game data and processes the unreleased pass
4. `node process release`: pulls the data again, then processes the latest released version and writes the link previews
5. `npm run build`

The game data comes from `ONETECH_PROCESS_GIT_URL` or `ONETECH_PROCESS_GIT_PATH` in `.env`, and from `https://github.com/jasonrohrer/OneLifeData7.git` when neither is set.

Only what changed is redone. Each static folder remembers which data commit it was last processed against (`.data-state.json` inside it). The next run converts only the sprites, ground tiles and sounds that changed in the game data since then, and redraws only the objects that use them. Everything is redone when:

* the folder has no saved state (the first run)
* the code that draws sprites (`process/src/SpriteProcessor.js` or `Sprite.js`) changed
* you run `./update full` (or `node process download full`)

The JSON data, version history, sitemap and link previews are cheap and are always regenerated.

### Running the steps yourself

```
node process download     # pull the data, process the unreleased pass (incremental sprites and sounds)
node process download full  # the same, redoing every sprite and sound
node process release      # pull the data, process only the latest released version
node process sprites      # also convert sprites without pulling the data
node process sounds       # also convert sounds without pulling the data
node process noembeds     # skip the link preview pages and cards
npm run build
```

A plain `node process` pulls nothing and converts nothing: it only regenerates the JSON, pages and cards from the data already on disk.

### Automatic updates

To update on a schedule, run `update` from cron. `flock` stops a slow run from overlapping the next one:

```
0 * * * * flock -n /tmp/onetech-update.lock /path/to/onetech/update >> /path/to/onetech/update.log 2>&1
```

`update` pulls the data and only converts what changed, so an hour with no new game data is a cheap run.

### The update page

`/update` shows when the game data was last updated, what the last results were (`+3 objects`, new versions, how long it took) and a history of past runs, with a button that runs `./update web`. That runs `./update data`, which pulls the game data and reprocesses only what changed, with no code pull, `npm ci` or site build. The button:

* does nothing when the data repository has nothing new (the check costs one `git ls-remote`, and can be repeated after a minute)
* can start a real update once an hour (`ONETECH_UPDATE_COOLDOWN_MIN` changes that), and never while one is running
* is served by `/api/update` in both static servers: GET reads the status, POST starts a run

Status and history (the last 100 runs) are kept in `public/static/update/status.json`. A run never restarts anything, but restarting the site's service during a run would end it. Code changes still go in with a manual `./update`.

### Memory

Drawing the sprites leaks native memory in the canvas library that only a process exit gives back, so a full pass can use around 11 GB. Sprites are drawn by worker processes that each stop once they pass a memory limit and are replaced by a fresh one. `ONETECH_SPRITE_MEMORY_MB` sets that limit (default 1500, `0` draws everything in one process). An incremental run draws only the changed objects, so it uses far less.

On a small or shared server, run `./update` once by hand, outside of cron, for the first (full) run and watch the memory.


## Link Previews (Embeds)

Chat apps build link previews from the page HTML and do not run JavaScript, so `node process` writes a real page for every object, with Open Graph tags:

* `public/<id>-<Name>/index.html`: the normal `index.html` plus the preview tags
* `public/static/embeds/<id>.jpg`: a 1200x630 card with the sprite, name and stats

The nginx config and the static servers above both serve these, and browsers still load the full app from them. The tags need absolute URLs, so set `ONETECH_SITE_URL` in your `.env` file. Without it the embeds are skipped. Use `node process noembeds` to skip them on a run.

Cards are drawn with `@napi-rs/canvas`, which ships prebuilt binaries and needs no extra system libraries. The font is Bitter (the site's font, SIL Open Font License), bundled in `process/fonts`, so cards look the same on every machine.

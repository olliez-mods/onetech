# Server Setup for onetech

Here's how I setup a VPS to run onetech.info.

## Basic Setup

I first setup a $5/month droplet on [Digital Ocean](https://www.digitalocean.com) with Ubuntu 18.04 and followed these instructions.

1. [Initial Server Setup](https://www.digitalocean.com/community/tutorials/initial-server-setup-with-ubuntu-18-04)
2. [Install Nginx](https://www.digitalocean.com/community/tutorials/how-to-install-nginx-on-ubuntu-18-04)
3. [Secure Nginx with Let's Encrypt](https://www.digitalocean.com/community/tutorials/how-to-secure-nginx-with-let-s-encrypt-on-ubuntu-18-04)
4. [Setup Node.js for Production](https://www.digitalocean.com/community/tutorials/how-to-set-up-a-node-js-application-for-production-on-ubuntu-18-04)

## Site

Clone the onetech repo and build it:

```
git clone https://github.com/Kazetsukai/onetech.git
npm install
npm run build
```

Setup the server config:

```
server {
  root /path/to/onetech/public;
  index index.html;

  server_name onetech.info edge.onetech.info www.onetech.info;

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

I also enabled gzip on `/etc/nginx/nginx.conf`:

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

Make sure to setup onetech.info domain to point to the droplet.


## Link Previews (Embeds)

Chat apps build link previews from the page HTML and do not run JavaScript, so `node process` writes a real page for every object, with Open Graph tags:

* `public/<id>-<Name>/index.html`: the normal `index.html` plus the preview tags
* `public/static/embeds/<id>.jpg`: a 1200x630 card with the sprite, name and stats

The nginx config above already serves these (`try_files $uri $uri/ /index.html`), and browsers still load the full app from them. The tags need absolute URLs, so set `ONETECH_SITE_URL` in your `.env.<site>` file. Without it the embeds are skipped. Use `node process noembeds` to skip them on a run.

Cards are drawn with `@napi-rs/canvas`, which ships prebuilt binaries and needs no extra system libraries. The font is Bitter (the site's font, SIL Open Font License), bundled in `process/fonts`, so cards look the same on every machine.


## Static Servers (without nginx)

The built site is plain files, so anything that serves a folder works. The repo has two small servers that behave identically, so use whichever runtime you have:

```
node server/server.js        # or: npm run serve
python3 server/server.py     # standard library only, no pip install
```

Both serve `public/` on `127.0.0.1:5100`. Change that with `--port`, `--host` and `--root`, or with `ONETECH_PORT`, `ONETECH_HOST` and `ONETECH_ROOT` (also readable from `.env.<site>`). The host stays on localhost so that only a reverse proxy on the same machine can reach it.

* a file is served as is, a folder by its `index.html` (the embed pages), and any other path without a file extension gets the main `index.html` so app routes work
* a missing path that looks like a file (`/static/missing.png`) is a real 404
* GET and HEAD only, byte ranges for audio, ETag and Last-Modified, no dotfiles, nothing outside `public/`
* no compression: put it behind a proxy that does that if you want it

`npm run test:server` runs the same checks against both servers, so a change to one should be matched in the other.


## Process Script

Run this to install [ImageMagick](https://www.imagemagick.org/script/index.php) and Cairo for the [node-canvas](https://github.com/Automattic/node-canvas/blob/v1.x/Readme.md).

```
sudo apt-get install imagemagick libcairo2-dev libjpeg-dev libpango1.0-dev libgif-dev build-essential g++ libsox-fmt-mp3 sox
```

Then run it:

```
cd onetech
node process download
```

## Cron

Setup cron to run the update script every 5 minutes, this will watch both Git repos and update the site when they change.

```
*/5 * * * * /path/to/onetech/bin/update_onetech
```

That's it!

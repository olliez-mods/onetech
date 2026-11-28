"use strict";

// Writes link-preview (embed) data for every visible object:
//   public/static/embeds/<id>.jpg   a 1200x630 card image (JPEG: about half the size of PNG)
//   public/<id>-<Name>/index.html   the normal index.html plus og:/twitter: tags
// Crawlers (Discord, Slack, ...) don't run JavaScript, so they read these tags.
// Browsers still load the app from the same page.

const fs = require('fs');
const path = require('path');
const { createCanvas, Image, GlobalFonts } = require('@napi-rs/canvas');

const WIDTH = 1200;
const HEIGHT = 630;
const MAX_ROWS = 4;
const LAST_ROW_BASELINE = 505; // stat rows must end above the tag lines (baselines at HEIGHT - 82 and HEIGHT - 44)

const COLORS = {
  bg: '#14110d',
  panel: '#241e17',
  text: '#e6dccb',
  muted: '#9a8e7c',
  accent: '#e0a040',
};

// Bitter (the site's font, SIL OFL, see process/fonts/OFL.txt) is bundled so the cards look the
// same on every machine. If the files are missing the card falls back to an installed serif.
const FONT_DIR = path.join(__dirname, '..', 'fonts');
const FONT = 'Bitter, Georgia, "DejaVu Serif", serif';
// The Bold file gets its own family name: with both weights under "Bitter" the renderer
// picks the Bold file for everything.
const FONT_BOLD = '"Bitter Bold", Georgia, "DejaVu Serif", serif';
let fontsRegistered = false;

function registerFonts() {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const files = [['Bitter-Regular.ttf', 'Bitter'], ['Bitter-Bold.ttf', 'Bitter Bold']];
  for (const [file, family] of files) {
    const fontPath = path.join(FONT_DIR, file);
    if (fs.existsSync(fontPath))
      GlobalFonts.registerFromPath(fontPath, family);
  }
}

const CLOTHING_PARTS = { h: "Head", t: "Chest", b: "Bottom", s: "Foot", p: "Back" };
const MOVE_TYPES = ["None", "Chase", "Flee", "Random", "North", "South", "East", "West"];
const DIFFICULTY_LEVELS = [
  "Extremely Easy", "Very Easy", "Easy", "Moderately Easy", "Moderate",
  "Moderately Hard", "Hard", "Very Hard", "Extremely Hard",
];

function sizeWord(size) {
  if (size > 1) return "Large";
  if (size == 1) return "Small";
  return "Tiny";
}

function plural(count, word) {
  return `${count} ${word}${count == 1 ? "" : "s"}`;
}

function percent(fraction) {
  return `${+(fraction * 100).toFixed(2)}%`;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Mirrors the wording of the item page. Only stats that apply to the object are returned,
// most important first.
function describe(object) {
  const data = object.data;
  const bonus = parseInt(process.env.ONETECH_FOOD_BONUS) || 0;
  const stats = [];
  const add = (label, value) => stats.push({ label, value: String(value) });

  const moveTransition = object.transitionsAway.find(t => t.move > 0);
  const hasFood = data.foodValue > 0;
  const hasUses = data.numUses > 1;

  if (hasFood) {
    const food = data.foodValue + bonus;
    add("Food", hasUses ? `${food} x ${data.numUses}` : food);
  }

  if (data.alcohol)
    add("Alcohol", data.alcohol);

  // Rare, defining stats come first so they are not squeezed out by generic rows
  if (data.isFlying)
    add("Flight", "Flying");
  else if (data.isFlightLanding)
    add("Flight", "Landing strip");

  if (data.heldInHand == 2)
    add("Rideable", "Yes");

  if (data.famUseDist)
    add("Homeland radius", plural(data.famUseDist, "tile"));

  if (data.writable)
    add("Writable", "Yes");

  const part = CLOTHING_PARTS[data.clothing];
  const insulation = part ? object.insulation() : data.rValue;
  if (part && insulation > 0) {
    add(`${part} insulation`, percent(insulation));
  } else if (part) {
    add("Worn on", part);
  } else if (data.rValue > 0 && (data.floor == 1 || data.blocksWalking == 1)) {
    add("Insulation", percent(data.rValue));
  }

  if (data.heatValue > 0)
    add("Heat", data.heatValue);

  if (hasUses && !hasFood) {
    const estimate = data.useChance && data.useChance != 1
      ? `~${Math.round((data.numUses - 1) / data.useChance) + 1}`
      : data.numUses;
    add(moveTransition ? "Moves" : "Uses", estimate);
  }

  if (data.numSlots > 0)
    add("Holds", `${data.numSlots} ${sizeWord(data.slotSize).toLowerCase()} items`);

  if (moveTransition) {
    const type = MOVE_TYPES[moveTransition.move] || "Moves";
    const distance = moveTransition.desiredMoveDist;
    add("Movement", distance ? `${type}, ${plural(distance, "tile")}` : type);
  }

  if (object.isDeadly())
    add("Deadly range", plural(data.deadlyDistance, "tile"));
  else if (data.useDistance > 1)
    add("Reach", plural(data.useDistance, "tile"));

  if (data.speedMult != 1 && data.speedMult > 0)
    add("Walking speed", `${Math.round(data.speedMult * 100)}%`);

  if (data.containable == 1)
    add("Item size", sizeWord(data.containSize));

  const pickupAge = parseInt(data.minPickupAge) || 3;
  if (object.canPickup() && (pickupAge > 3 || data.maxPickupAge !== undefined))
    add("Pickup age", data.maxPickupAge !== undefined ? `${pickupAge} to ${data.maxPickupAge}` : pickupAge);

  if (data.blocksWalking == 1)
    add("Blocks walking", "Yes");

  if (object.isNatural()) {
    const level = Math.ceil(parseFloat(data.mapChance) * 15) - 1;
    add("Spawns", level == 0 ? "Very rare" : level < 3 ? "Rare" : level < 7 ? "Uncommon" : "Common");
  }

  return { stats, tags: tags(object) };
}

function tags(object) {
  const result = [];
  if (object.isNatural()) {
    result.push("Natural");
  } else if (object.depth.craftable) {
    const difficulty = object.difficulty();
    const level = difficulty ? DIFFICULTY_LEVELS[Math.min(Math.floor(difficulty * DIFFICULTY_LEVELS.length), DIFFICULTY_LEVELS.length - 1)] : null;
    const steps = plural(object.depth.value, "step");
    result.push(level ? `${level}, ${steps} deep` : `${steps} deep`);
  } else {
    result.push("Uncraftable");
  }

  if (object.version)
    result.push(`Added in v${object.version}`);
  else if (process.env.ONETECH_MOD_NAME)
    result.push(`Added in ${process.env.ONETECH_MOD_NAME}`);
  else
    result.push("Unreleased");
  return result;
}

class EmbedGenerator {
  constructor({ rootDir, staticDir }) {
    this.publicDir = path.join(rootDir, "public");
    this.staticDir = staticDir;
    this.cardDir = path.join(staticDir, "embeds");
    this.gameName = process.env.ONETECH_MOD_NAME || "One Hour One Life";
    this.siteUrl = (process.env.ONETECH_SITE_URL || "").replace(/\/+$/, "");
    registerFonts();
    this.canvas = createCanvas(WIDTH, HEIGHT);
  }

  generate(objects) {
    if (!this.siteUrl) {
      console.warn("ONETECH_SITE_URL is not set, skipping embeds");
      return;
    }
    const template = fs.readFileSync(path.join(this.publicDir, "index.html"), "utf8");
    this.clean();
    fs.mkdirSync(this.cardDir, { recursive: true });

    const visible = objects.filter(o => o.name && o.isVisible());
    let done = 0;
    for (const object of visible) {
      const hasCard = this.writeCard(object);
      this.writePage(template, object, hasCard);
      if (++done % 500 == 0)
        console.log(`  ${done}/${visible.length} embeds`);
    }
    console.log(`  ${done} embeds written`);
  }

  // Remove what an earlier run wrote: the card folder and the <id>-<Name> page folders
  clean() {
    fs.rmSync(this.cardDir, { recursive: true, force: true });
    for (const entry of fs.readdirSync(this.publicDir, { withFileTypes: true })) {
      if (entry.isDirectory() && /^\d+-/.test(entry.name))
        fs.rmSync(path.join(this.publicDir, entry.name), { recursive: true, force: true });
    }
  }

  slug(object) {
    return `${object.id}-${object.name.replace(/\W+/g, '-')}`;
  }

  baseName(object) {
    return object.name.split(" - ")[0];
  }

  subName(object) {
    return object.name.split(" - ")[1];
  }

  writePage(template, object, hasCard) {
    const { stats, tags } = describe(object);
    const slug = this.slug(object);
    const name = this.baseName(object);
    const title = this.subName(object) ? `${name} (${this.subName(object)})` : name;
    const description = stats.map(s => `${s.label}: ${s.value}`).concat(tags).join(" · ");
    const url = `${this.siteUrl}/${encodeURIComponent(slug)}`;
    const image = hasCard ? `${this.siteUrl}/static/embeds/${object.id}.jpg` : null;

    const meta = [
      `<meta name="description" content="${escapeHtml(description)}">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:site_name" content="onetech">`,
      `<meta property="og:title" content="${escapeHtml(title)} | ${escapeHtml(this.gameName)}">`,
      `<meta property="og:description" content="${escapeHtml(description)}">`,
      `<meta property="og:url" content="${escapeHtml(url)}">`,
    ];
    if (image) {
      meta.push(
        `<meta property="og:image" content="${escapeHtml(image)}">`,
        `<meta property="og:image:type" content="image/jpeg">`,
        `<meta property="og:image:width" content="${WIDTH}">`,
        `<meta property="og:image:height" content="${HEIGHT}">`,
        `<meta property="og:image:alt" content="${escapeHtml(title)}">`,
        `<meta name="twitter:card" content="summary_large_image">`
      );
    } else {
      meta.push(`<meta name="twitter:card" content="summary">`);
    }

    const html = template
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)} | onetech</title>`)
      .replace("</head>", `    ${meta.join("\n    ")}\n  </head>`);

    const dir = path.join(this.publicDir, slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), html);
  }

  // Returns false if the object has no rendered sprite to put on a card
  writeCard(object) {
    const spritePath = path.join(this.staticDir, "sprites", `obj_${object.id}.png`);
    if (!fs.existsSync(spritePath))
      return false;
    const sprite = new Image();
    sprite.src = fs.readFileSync(spritePath);

    const g = this.canvas.getContext("2d");
    g.clearRect(0, 0, WIDTH, HEIGHT);
    g.fillStyle = COLORS.bg;
    g.fillRect(0, 0, WIDTH, HEIGHT);

    this.drawSprite(g, sprite);
    this.drawText(g, object);

    fs.writeFileSync(path.join(this.cardDir, `${object.id}.jpg`), this.canvas.toBuffer("image/jpeg", 90));
    return true;
  }

  drawSprite(g, sprite) {
    const x = 60, y = 60, size = 510;
    g.fillStyle = COLORS.panel;
    g.fillRect(x, y, size, size);
    // Sprites are small; enlarge them but not so far that they turn to mush
    const scale = Math.min((size - 120) / sprite.width, (size - 120) / sprite.height, 6);
    const w = sprite.width * scale;
    const h = sprite.height * scale;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(sprite, x + (size - w) / 2, y + (size - h) / 2, w, h);
  }

  drawText(g, object) {
    const left = 640;
    const maxWidth = WIDTH - left - 60;
    const { stats, tags } = describe(object);
    g.textBaseline = "alphabetic";

    g.fillStyle = COLORS.accent;
    g.font = `bold 28px ${FONT_BOLD}`;
    g.fillText(this.truncate(g, this.gameName.toUpperCase(), maxWidth), left, 105);

    g.fillStyle = COLORS.text;
    const name = this.baseName(object);
    let size = 72;
    g.font = `bold ${size}px ${FONT_BOLD}`;
    while (g.measureText(name).width > maxWidth && size > 52) {
      size -= 4;
      g.font = `bold ${size}px ${FONT_BOLD}`;
    }
    // Names that still don't fit wrap onto a second line
    const nameLines = this.wrap(g, name, maxWidth, 2);
    let y = 195;
    nameLines.forEach((line, i) => {
      y = 195 + i * (size + 6);
      g.fillText(line, left, y);
    });

    // A two-line name leaves no room for the subname, which is usually just a dev tag
    const sub = nameLines.length == 1 ? this.subName(object) : null;
    if (sub) {
      y += 42;
      g.fillStyle = COLORS.muted;
      g.font = `italic 30px ${FONT}`;
      g.fillText(this.truncate(g, sub, maxWidth), left, y);
    }

    y += 32;
    g.fillStyle = COLORS.accent;
    g.fillRect(left, y, 90, 5);

    y += 62;
    g.font = `34px ${FONT}`;
    for (const stat of stats.slice(0, MAX_ROWS)) {
      if (y > LAST_ROW_BASELINE) break; // keep clear of the tag lines at the bottom
      g.fillStyle = COLORS.muted;
      g.fillText(stat.label, left, y);
      g.fillStyle = COLORS.text;
      g.fillText(this.truncate(g, stat.value, WIDTH - left - 290 - 60), left + 290, y);
      y += 54;
    }

    // Difficulty on one line, version and address on the next
    const host = this.siteUrl.replace(/^https?:\/\//, "");
    g.fillStyle = COLORS.muted;
    g.font = `25px ${FONT}`;
    g.fillText(this.truncate(g, tags[0], maxWidth), left, HEIGHT - 82);
    g.fillText(this.truncate(g, `${tags[1]}  ·  ${host}`, maxWidth), left, HEIGHT - 44);
  }

  // Word-wraps text into at most maxLines lines, ending the last one with an ellipsis if it overflows
  wrap(g, text, maxWidth, maxLines) {
    const words = text.split(" ");
    const lines = [];
    let line = words[0];
    for (const word of words.slice(1)) {
      const attempt = `${line} ${word}`;
      // The last allowed line keeps taking words; truncate() adds the ellipsis
      if (g.measureText(attempt).width <= maxWidth || lines.length == maxLines - 1) {
        line = attempt;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
    return lines.map(l => this.truncate(g, l, maxWidth));
  }

  truncate(g, text, maxWidth) {
    if (g.measureText(text).width <= maxWidth) return text;
    while (text.length > 1 && g.measureText(text + "…").width > maxWidth)
      text = text.slice(0, -1);
    return text + "…";
  }
}

EmbedGenerator.describe = describe;

module.exports = EmbedGenerator;

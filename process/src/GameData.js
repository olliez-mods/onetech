"use strict";

const { spawnSync } = require('child_process');

function runTool(cmd, args) {
  const result = spawnSync(cmd, args);
  if (result.error) throw new Error(`Failed to run "${cmd}" (is it installed and on PATH?): ${result.error.message}`);
  if (result.status !== 0) throw new Error(`"${cmd}" failed on ${args[0]}: ${result.stderr}`);
}
const fs = require('fs');
const crypto = require('crypto');
const _ = require('lodash');

const GameObject = require('./GameObject');
const Category = require('./Category');
const TransitionImporter = require('./TransitionImporter');
const ChangeLog = require('./ChangeLog');
const Biome = require('./Biome');
const DepthCalculator = require('./DepthCalculator');
const SpriteProcessor = require('./SpriteProcessor');
const ObjectFilters = require('./ObjectFilters');
const ObjectBadges = require('./ObjectBadges');
const SitemapGenerator = require('./SitemapGenerator');
const EmbedGenerator = require('./EmbedGenerator');

class GameData {
  constructor(processDir, dataDir, staticDir) {
    this.processDir = processDir;
    this.dataDir = dataDir;
    this.staticDir = staticDir;
    this.objects = {};
    this.categories = [];
    this.biomes = [];
  }

  download(gitURL) {
    if (fs.existsSync(this.dataDir)) {
      this.checkoutMaster();
      spawnSync("git", ["pull", "--tags"], {cwd: this.dataDir});
    } else {
      spawnSync("git", ["clone", "-c", "core.autocrlf=false", gitURL, this.dataDir]);
    }
  }

  verifyDownloaded() {
    if (!fs.existsSync(this.dataDir)) {
      throw "OneLifeData7 not found, first run `node process dev download`"
    }
  }

  checkoutVersion(version) {
    this.releasedOnly = true;
    spawnSync("git", ["checkout", version.tag()], {cwd: this.dataDir});
  }

  checkoutMaster() {
    spawnSync("git", ["checkout", "master"], {cwd: this.dataDir});
  }

  importObjects() {
    this.eachFileContent("objects", ".txt", (content, _filename) => {
      const object = new GameObject(content);
      if (object.id) {
        this.objects[object.id] = object;
      }
    });
    console.log("Object Count: " + Object.values(this.objects).length);
  }

  // Objects the server places itself, listed in the data's contentSettings
  importServerSpawns() {
    const dir = this.dataDir + "/contentSettings";
    const read = name => {
      const path = `${dir}/${name}.ini`;
      return fs.existsSync(path) ? fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n").split("\n") : [];
    };
    let count = 0;
    const mark = (id, spawn) => {
      const object = this.objects[id];
      if (!object || object.serverSpawn) return;
      object.serverSpawn = spawn;
      count++;
    };

    // "<interval> <randomize> <id> <radius>#<message>"
    for (let line of read("periodicPlacements")) {
      const [interval, randomize, id] = line.split("#")[0].trim().split(/\s+/).map(parseFloat);
      if (id > 0) mark(id, {type: "periodic", interval, randomize});
    }

    // "<x>_<y>_<id>"
    for (let line of read("specialMapPlacements")) {
      const id = parseInt(line.trim().split("_")[2]);
      if (id > 0) mark(id, {type: "map"});
    }

    console.log("Server Spawned Objects: " + count);
  }

  importCategories() {
    this.eachFileContent("categories", ".txt", (content, _filename) => {
      const category = new Category(content);
      category.addToObjects(this.objects);
      this.categories.push(category);
    });
    console.log("Category Count: " + this.categories.length);
  }

  importTransitions() {
    const importer = new TransitionImporter();
    this.eachFileContent("transitions", ".txt", (content, filename) => {
      importer.importFromFile(content, filename);
    });
    importer.splitCategories(this.categories);
    importer.mergeGenericTransitions();
    importer.mergeAttackTransitions();
    importer.addDirectionalTransitions(this.objects);
    importer.addToObjects(this.objects);
    importer.addGlobalTriggers(this.objects);
    console.log("Transition Count: " + importer.transitions.length);
  }

  importBiomes() {
    this.eachFileInDir("ground", ".tga", (_path, filename) => {
      const biome = Biome.fromFilename(filename);
      if (biome) {
        this.biomes.push(biome);
      }
    });
    this.eachFileInDir("objects", ".txt", (path, filename) => {
      if (filename.startsWith("groundHeat")) {
        const content = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");
        Biome.applyGroundHeat(this.biomes, filename, content);
      }
    });
    const objects = Object.values(this.objects).filter(o => o.isNatural());
    for (let biome of this.biomes) {
      biome.addObjects(objects);
    }
    console.log("Biome Count: " + this.biomes.length);
  }

  populateVersions() {
    this.changeLog = new ChangeLog(this.dataDir, this.objects, this.releasedOnly);
    this.changeLog.populateObjects();
  }

  calculateObjectDepth() {
    var calculator = new DepthCalculator(Object.values(this.objects));
    calculator.calculate();
  }

  generateTechTree() {
    var generator = new TechTreeGenerator();
    generator.generate(Object.values(this.objects));
  }

  exportObjects() {
    this.prepareStaticDir();
    this.saveJSON("objects.json", this.objectsData());
    for (let id in this.objects) {
      this.saveJSON(`objects/${id}.json`, this.objects[id].jsonData());
    }
  }

  exportVersions() {
    const versions = this.changeLog.versions.slice().reverse();
    for (let version of versions) {
      const path = `versions/${version.id}.json`;
      if (version.isUnreleased() || version.id > 0 && !fs.existsSync(this.staticDir + "/" + path)) {
        console.log(`  Exporting version ${version.id}...`);
        this.saveJSON(path, version.jsonData());
      }
    }
  }

  exportBiomes() {
    for (let biome of this.biomes) {
      this.saveJSON(`biomes/${biome.id}.json`, biome.jsonData());
    }
  }

  prepareStaticDir() {
    this.makeDir(this.staticDir);
    this.makeDir(this.staticDir + "/sprites");
    this.makeDir(this.staticDir + "/ground");
    this.makeDir(this.staticDir + "/objects");
    this.makeDir(this.staticDir + "/versions");
    this.makeDir(this.staticDir + "/biomes");
    this.makeDir(this.staticDir + "/sounds");
    this.makeDir(this.staticDir + "/pretty-json");
    this.makeDir(this.staticDir + "/pretty-json/objects");
    this.makeDir(this.staticDir + "/pretty-json/versions");
    this.makeDir(this.staticDir + "/pretty-json/biomes");
  }

  makeDir(path) {
    if (!fs.existsSync(path)) fs.mkdirSync(path);
  }

  saveJSON(path, data) {
    const minPath = this.staticDir + "/" + path;
    const prettyPath = this.staticDir + "/pretty-json/" + path;
    fs.writeFileSync(minPath, JSON.stringify(data));
    fs.writeFileSync(prettyPath, JSON.stringify(data, null, 2));
  }

  // The regular (not pattern) categories, which the site shows as groups of objects
  categoriesData() {
    const result = {};
    for (const category of this.categories) {
      if (category.pattern || !category.parent) continue;
      result[category.parentID] = { name: category.parent.name, members: category.objects.map(o => o.id) };
    }
    return result;
  }

  objectsData() {
    var objects = _.sortBy(this.objects, o => o.sortWeight()).filter(o => o.isVisible());
    return {
      ids: objects.map(o => o.id),
      names: objects.map(o => o.name),
      difficulties: objects.map(o => o.difficulty()),
      depths: objects.map(o => o.depth.craftable ? o.depth.value : null),
      filters: ObjectFilters.jsonData(objects),
      badges: ObjectBadges.jsonData(objects),
      categories: this.categoriesData(),
      date: new Date(),
      versions: this.changeLog.validVersions().map(v => v.id),
      biomeIds: this.biomes.map(b => b.id),
      biomeNames: this.biomes.map(b => b.name()),
      foodBonus: parseInt(process.env.ONETECH_FOOD_BONUS),
    };
  }

  // Which data files changed since the last finished run into this static folder. Null means
  // everything (first run, "full", unreadable state, or the sprite code itself changed).
  loadChanges() {
    this.changed = null;
    if (process.env.ONETECH_FULL || !fs.existsSync(this.stateFile())) return;
    try {
      const state = JSON.parse(fs.readFileSync(this.stateFile(), "utf8"));
      if (state.code !== this.codeHash()) return;
      const result = spawnSync("git", ["diff", "--name-only", state.commit, "HEAD"], {cwd: this.dataDir, encoding: "utf8"});
      if (result.status === 0) this.changed = new Set(result.stdout.split("\n").filter(Boolean));
    } catch (e) {}
  }

  saveState() {
    const head = spawnSync("git", ["rev-parse", "HEAD"], {cwd: this.dataDir, encoding: "utf8"});
    if (head.status !== 0) return;
    fs.writeFileSync(this.stateFile(), JSON.stringify({commit: head.stdout.trim(), code: this.codeHash()}));
  }

  stateFile() {
    return this.staticDir + "/.data-state.json";
  }

  codeHash() {
    const hash = crypto.createHash("md5");
    for (const file of ["SpriteProcessor.js", "Sprite.js"]) hash.update(fs.readFileSync(__dirname + "/" + file));
    return hash.digest("hex");
  }

  needsConvert(dataPath, ...outputs) {
    return !this.changed || this.changed.has(dataPath) || outputs.some(out => !fs.existsSync(out));
  }

  // Ids of the objects whose picture has to be redrawn: changed object file, changed sprite
  // used by it, or no picture yet. The sprite workers must see the same list in the same order.
  spriteObjectIds() {
    const ids = Object.keys(this.objects);
    if (!this.changed) return ids;
    return ids.filter(id => {
      const spriteChanged = sprite => this.changed.has(`sprites/${sprite.id}.tga`) || this.changed.has(`sprites/${sprite.id}.txt`);
      return this.changed.has(`objects/${id}.txt`)
        || !fs.existsSync(`${this.staticDir}/sprites/obj_${id}.png`)
        || this.objects[id].sprites.some(spriteChanged);
    });
  }

  convertSpriteImages() {
    const dir = this.dataDir + "/sprites";
    for (var filename of fs.readdirSync(dir)) {
      if (filename.endsWith(".tga")) {
        const id = filename.split('.')[0];
        const inPath = dir + "/" + filename;
        const outPath = this.staticDir + "/sprites/sprite_" + id + ".png";
        if (this.needsConvert("sprites/" + filename, outPath)) runTool("magick", [inPath, outPath]);
      }
    }
  }

  convertGroundImages() {
    const dir = this.dataDir + "/ground";
    for (var filename of fs.readdirSync(dir)) {
      if (filename.endsWith(".tga")) {
        const name = filename.split('.')[0];
        const inPath = dir + "/" + filename;
        const outPath = this.staticDir + "/ground/" + name + ".png";
        if (this.needsConvert("ground/" + filename, outPath))
          runTool("magick", [inPath, "-sigmoidal-contrast", "3,44%", "-level", "0%,108%,1.1", "-scale", "128x128", outPath]);
      }
    }
  }

  convertSounds() {
    const dir = this.dataDir + "/sounds";
    for (var filename of fs.readdirSync(dir)) {
      if (filename.endsWith(".aiff")) {
        const id = filename.split('.')[0];
        const inPath = dir + "/" + filename;
        const outPath = this.staticDir + "/sounds/" + id;
        if (this.needsConvert("sounds/" + filename, outPath + ".mp3", outPath + ".ogg")) {
          runTool("lame", ["--quiet", inPath, outPath + ".mp3"]);
          runTool("sox", [inPath, outPath + ".ogg"]);
        }
      }
    }
  }

  // Sprites are composed by workers that each stop once they have grown past a memory limit and
  // are replaced by a fresh one, because the canvas library leaks native memory that only a
  // process exit gives back (see SpriteWorker.js). ONETECH_SPRITE_MEMORY_MB sets the limit
  // (default 1500); 0 does everything in this process.
  processSprites() {
    if (!parseInt(process.env.ONETECH_SPRITE_MEMORY_MB || "1500")) {
      const processor = new SpriteProcessor(this.dataDir + "/sprites", this.staticDir + "/sprites")
      for (const id of this.spriteObjectIds()) processor.processObject(this.objects[id]);
      return;
    }

    const total = this.spriteObjectIds().length;
    let from = 0;
    while (from < total) {
      const args = [__dirname + "/SpriteWorker.js", this.dataDir, this.staticDir, from];
      const result = spawnSync(process.execPath, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 20 });
      if (result.error) throw result.error;
      // The worker prints "NEXT <index>" when it stops at its memory limit; the rest is its log
      const lines = result.stdout.split("\n");
      const nextLine = lines.find(line => line.startsWith("NEXT "));
      process.stdout.write(lines.filter(line => !line.startsWith("NEXT ")).join("\n"));
      if (result.status == 0) return;
      const resume = result.status == 75 && nextLine ? Number(nextLine.slice(5)) : 0;
      if (!resume || resume <= from)
        throw new Error(`Sprite worker failed at object ${from} (exit ${result.status})`);
      from = resume;
    }
  }

  eachFileInDir(dirName, extension, callback) {
    const dir = this.dataDir + "/" + dirName;
    for (let filename of fs.readdirSync(dir)) {
      if (filename.endsWith(extension)) {
        callback(dir + "/" + filename, filename);
      }
    }
  }

  eachFileContent(dirName, extension, callback) {
    this.eachFileInDir(dirName, extension, (path, filename) => {
      callback(fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n"), filename);
    });
  }

  generateSitemap() {
    var generator = new SitemapGenerator(this.processDir + "/../");
    generator.generate(Object.values(this.objects), this.biomes);
  }

  generateEmbeds() {
    const generator = new EmbedGenerator({
      rootDir: this.processDir + "/../",
      staticDir: this.staticDir,
    });
    generator.generate(Object.values(this.objects));
  }

  unprocessedVersion(staticDir, force) {
    const version = this.changeLog.lastReleasedVersion();
    const path = `versions/${version.id}.json`;
    if (force || !fs.existsSync(staticDir + "/" + path)) {
      return version;
    }
  }
}

module.exports = GameData;

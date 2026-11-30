"use strict";

// Composes sprites for the objects from a starting index onward, and stops early (exit code 75)
// once the process has grown past a memory limit, printing "NEXT <index>" for where to resume.
//   node SpriteWorker.js <dataDir> <staticDir> <from>
//
// GameData.processSprites runs these one after another. Drawing sprites leaks native memory in
// the canvas library (1 to 3 MB per object on average, much more for a few big objects, and
// nothing in Node can release it). Over a full run that adds up to 11 GB or more. Memory only
// comes back when a process exits, so each worker stops at the limit and a fresh one carries on.

const GameData = require('./GameData');
const SpriteProcessor = require('./SpriteProcessor');

const [dataDir, staticDir, from] = process.argv.slice(2);
const limit = parseInt(process.env.ONETECH_SPRITE_MEMORY_MB || "1500") * 1048576;

const gameData = new GameData(__dirname + "/..", dataDir, staticDir);
gameData.importObjects();
gameData.loadChanges();

const ids = gameData.spriteObjectIds(); // same list in every worker, same data folder
const processor = new SpriteProcessor(dataDir + "/sprites", staticDir + "/sprites");

let next = Number(from);
let peak = 0;
while (next < ids.length) {
  processor.processObject(gameData.objects[ids[next]]);
  next++;
  const rss = process.memoryUsage().rss;
  peak = Math.max(peak, rss);
  if (rss > limit && next < ids.length) {
    console.log(`NEXT ${next}`);
    process.exitCode = 75;
    break;
  }
}

console.log(`  sprites ${from}-${next}: ${next - Number(from)} objects, peak ${Math.round(peak / 1048576)} MB`);

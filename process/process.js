require('../loadEnv');

if (!process.env.ONETECH_FOOD_BONUS) {
  process.env.ONETECH_FOOD_BONUS = 0;
}

const MainProcessor = require('./src/MainProcessor');

const processor = new MainProcessor(__dirname);

// "full" redoes every sprite and sound; otherwise only what changed since the last run is converted
if (process.argv.includes('full')) process.env.ONETECH_FULL = '1';

const releaseOnly = process.argv.includes('release');
processor.doDownload = process.argv.includes('download');
processor.doSprites = processor.doDownload || releaseOnly || process.argv.includes('sprites');
processor.doSounds = processor.doDownload || releaseOnly || process.argv.includes('sounds');
processor.doEmbeds = !process.argv.includes('noembeds');

// "node process release" pulls the data and does only the released pass. A full pass can use around 11 GB while it
// converts sprites, so on a busy server run the unreleased pass and this one as separate commands.
let unprocessedVersion;
if (releaseOnly) {
  processor.download();
  unprocessedVersion = processor.latestReleasedVersion();
} else {
  console.log("--- Processing static-edge ---");
  unprocessedVersion = processor.process(null);
}

if (unprocessedVersion) {
  processor.doDownload = false;
  console.log(`--- Processing static for v${unprocessedVersion.id} ---`);
  processor.process(unprocessedVersion);
}

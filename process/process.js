require('../loadEnv');

if (!process.env.ONETECH_FOOD_BONUS) {
  process.env.ONETECH_FOOD_BONUS = 0;
}

const MainProcessor = require('./src/MainProcessor');

const processor = new MainProcessor(__dirname);

processor.doDownload = process.argv.includes('download');
processor.doSprites = processor.doDownload || process.argv.includes('sprites');
processor.doSounds = processor.doDownload || process.argv.includes('sounds');
processor.doEmbeds = !process.argv.includes('noembeds');

// "node process release" does only the released pass. Each pass can use around 11 GB while it
// converts sprites, so on a busy server run the unreleased pass and this one as separate commands.
let unprocessedVersion;
if (process.argv.includes('release')) {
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

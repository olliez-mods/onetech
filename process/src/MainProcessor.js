"use strict";

const GameData = require('./GameData');
const ChangeLog = require('./ChangeLog');

class MainProcessor {
  constructor(processDir) {
    this.processDir = processDir;
  }

  staticDir(edge) {
    if (edge && !process.env.ONETECH_MOD_NAME) {
      return this.processDir + "/../public/static-edge";
    }
    return this.processDir + "/../public/static";
  }

  dataDir() {
    return process.env.ONETECH_PROCESS_GIT_PATH || (this.processDir + "/OneLifeData7");
  }

  gitUrl() {
    return process.env.ONETECH_PROCESS_GIT_URL || "https://github.com/jasonrohrer/OneLifeData7.git";
  }

  // The newest release, found from the data repo's tags without processing anything
  latestReleasedVersion() {
    return new ChangeLog(this.dataDir(), {}, true).lastReleasedVersion();
  }

  download() {
    new GameData(this.processDir, this.dataDir(), this.staticDir(false)).download(this.gitUrl());
  }

  process(version) {
    const gameData = new GameData(this.processDir, this.dataDir(), this.staticDir(!version));

    if (this.doDownload) {
      console.log("Downloading data...");
      gameData.download(this.gitUrl());
    } else {
      gameData.verifyDownloaded();
    }

    if (version) {
      console.log(`Checking out v${version.id}...`);
      gameData.checkoutVersion(version);
    } else {
      gameData.checkoutMaster();
    }

    console.log("Importing objects...");
    gameData.importObjects();
    gameData.importServerSpawns();
    gameData.importCategories();
    gameData.importTransitions();
    gameData.importBiomes();

    console.log("Populating versions...");
    gameData.populateVersions();

    console.log("Calculating object depth...");
    gameData.calculateObjectDepth();

    gameData.prepareStaticDir();

    gameData.loadChanges();

    if (this.doSprites) {
      console.log("Converting sprite images...");
      gameData.convertSpriteImages();
      gameData.convertGroundImages();

      console.log("Processing sprites...");
      gameData.processSprites();
    }

    if (this.doSounds) {
      console.log("Converting sound files...");
      gameData.convertSounds();
    }

    console.log("Exporting objects...");
    gameData.exportObjects();

    console.log("Exporting versions...");
    gameData.exportVersions();

    console.log("Exporting biomes...");
    gameData.exportBiomes();

    if (this.doSprites && this.doSounds) gameData.saveState();

    if (version || process.env.ONETECH_MOD_NAME) {
      console.log("Generating sitemap...");
      gameData.generateSitemap();

      if (this.doEmbeds) {
        console.log("Generating embeds...");
        gameData.generateEmbeds();
      }
      return null;
    }

    return gameData.unprocessedVersion(this.staticDir(false), !this.doDownload);
  }
}

module.exports = MainProcessor;

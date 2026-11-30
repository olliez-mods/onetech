# onetech

> One Hour One Life Crafting Reference

View here: https://onetech.info

This site is built using the game data directly from [the game data repository](https://github.com/jasonrohrer/OneLifeData7).
It shows the relationships between items, and lets you explore how things are crafted.

Unlike the wiki, which contains "wisdom" about the game, this site contains only "knowledge".
This is a reference. For a better guide, go to the [game wiki](https://onehouronelife.gamepedia.com/One_Hour_One_Life_Wiki).


## Build Setup

The project is split into two parts:
- A node script that processes the latest data from the game data repository
- The site itself, built in VueJS


### Site

``` bash
# install dependencies
npm install

# serve with hot reload at localhost:8080
# to simulate edge subdomain visit edge.lvh.me:8080
npm run dev

# build for production with minification
npm run build
```

For detailed explanation on how things work, consult the [docs for vue-loader](http://vuejs.github.io/vue-loader).


### Processing Script

The script is under the folder `process`. It will pull the latest data from the game data repository (if provided `download` as a command line argument), and then generate JSON files for the objects. It will also composite the sprites and create PNGs for each object in the game.

To get it running, you will need to install [ImageMagick](https://www.imagemagick.org/script/index.php), [Canvas dependencies](https://github.com/Automattic/node-canvas/blob/v1.x/Readme.md#installation), and [SoX](http://sox.sourceforge.net) and then:

``` bash
cd process

# install dependencies
npm install

cd ..

# run script including downloading latest data and processing sprites.
# Only sprites and sounds that changed since the last run are converted
node process download

# the same, but redo every sprite and sound
node process download full

# pull the data and process only the latest released version
node process release

# if you want to re-process the sprites without downloading data
node process sprites

# if you want to re-process the sounds without downloading data
node process sounds

# or process without generating sprites
node process

# skip the link preview pages and cards (see SERVER.md)
node process noembeds
```


### Configuration

Settings live in a `.env` file at the project root. Copy `.env.example` to `.env` and change what you need. It is ignored by git, so every fork or deployment keeps its own. Real environment variables override the file, and `ONETECH_ENV_FILE` points at a different file. See `.env.example` for every option.

### Modded Support

If you have a modded version of `OneLifeData7`, copy `.env.example` to `.env`, set `ONETECH_MOD_NAME`, `ONETECH_MOD_URL` and either `ONETECH_PROCESS_GIT_PATH` or `ONETECH_PROCESS_GIT_URL`, then process and build:

``` bash
node process
npm run build
```

After you have run the process and build scripts, push the changes up to your own fork. If you want to use GitHub Pages, you will need to remove `static` from `.gitignore`, and then you can go to the GitHub project settings and setup GitHub Pages to use the master branch. This will make the site publicly accessible.

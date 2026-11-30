<template>
  <div class="objectInspector">
    <div class="info">
      <h2>
        {{object.baseName()}}
        <button
          type="button"
          class="pinButton"
          :class="{pinned}"
          :title="pinned ? 'Unpin' : 'Pin'"
          :aria-label="pinned ? 'Unpin' : 'Pin'"
          :aria-pressed="pinned ? 'true' : 'false'"
          v-tippy
          @click="togglePin">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" />
          </svg>
        </button>
        <button
          type="button"
          class="shareButton"
          title="Share link"
          aria-label="Share link"
          v-tippy
          @click="share">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="18" cy="5" r="2.6" />
            <circle cx="6" cy="12" r="2.6" />
            <circle cx="18" cy="19" r="2.6" />
            <path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4" />
          </svg>
        </button>
        <span class="shareNote" role="status">{{shareNote}}</span>
      </h2>
      <h3 v-if="object.subName()">{{object.subName()}}</h3>
      <ObjectImage :object="object" scaleUpTo="128" />
      <h3 v-if="!object.data">Loading...</h3>

      <div class="sounds" v-if="object.data && object.data.sounds">
        <div class="sound" v-for="sound in object.data.sounds" @click="playSound(sound)" title="Play Sound" v-tippy>
          <audio :id="'sound' + sound" @ended="finishSound(sound)">
            <source :src="soundPath(sound, 'mp3')" type="audio/mp3">
            <source :src="soundPath(sound, 'ogg')" type="audio/ogg">
          </audio>
          <img src="../assets/sound.svg" width="22" height="20" alt="Play Sound" />
        </div>
      </div>

      <ul v-if="object.data">
        <li v-if="foodWithBonus">
          Food: {{foodWithBonus}}
          <span class="details" v-if="hasFoodBonus">({{foodBase}}+{{foodBonus}} bonus)</span>
          <span class="details" v-else>(without bonus)</span>
        </li>
        <li v-if="object.data.heatValue">Heat: {{object.data.heatValue}}</li>
        <li v-if="object.clothingPart()">Clothing: {{object.clothingPart()}}</li>
        <li v-if="object.hasInsulation()">Insulation: {{object.insulationPercent()}}%</li>
        <li v-if="moveDistanceText">
          Move Distance: {{moveDistanceText}}
          <span class="helpTip" v-tippy :title="moveDistanceTip" v-if="moveDistanceTip">?</span>
        </li>
        <li v-if="moveType">Move Behavior: {{moveType}}</li>
        <li v-if="numUses">
          Number of {{useWord}}s: {{numUses}}
          <span class="helpTip" v-tippy :title="numMovesTip" v-if="numMovesTip">?</span>
        </li>
        <li v-if="totalFood">Total Food: {{totalFood}}</li>
        <li v-if="object.data.useChance">
          Chance to use:
          {{object.data.useChance*100}}%
          <span class="details">(last use is 100%)</span>
        </li>
        <li v-if="estimatedUses">Estimated {{useWord}}s: {{estimatedUses}}</li>
        <li v-if="pickupText">{{pickupText}}</li>
        <li v-if="object.data.useDistance">Use Distance: {{object.data.useDistance}} tiles</li>
        <li v-if="speedPercent">Walking Speed: {{speedPercent}}%</li>
        <li v-if="sizeText">{{sizeText}}</li>
        <li v-if="containerText">{{containerText}}</li>
        <li v-if="object.data.blocksWalking">Blocks walking</li>
        <li v-if="object.data.rideable">Rideable</li>
        <li v-if="object.data.flying">Flight: Flying</li>
        <li v-if="object.data.flightLanding">Flight: Landing strip</li>
        <li v-if="object.data.famUseDist">Homeland radius: {{object.data.famUseDist}} tiles</li>
        <li v-if="object.data.alcohol">Alcohol: {{object.data.alcohol}}</li>
        <li v-if="object.data.writable">Writable</li>
        <li v-if="object.data.deadlyDistance">Deadly</li>
        <li v-for="attribute in object.data.attributes" :key="attribute">{{attribute}}</li>
        <li v-for="category in categories" :key="category.id" class="category">
          Part of
          <span class="categoryToggle" @click="toggleCategory(category.id)">
            {{category.name}} ({{category.count}}) {{openCategories[category.id] ? "▾" : "▸"}}
          </span>
          <div class="categoryMembers" v-if="openCategories[category.id]">
            <template v-for="member in members(category.id)">
              <span v-if="member === object" class="thisItem" :key="member.id">{{member.name}} (this item)</span>
              <router-link v-else :to="member.url()" :key="member.id">{{member.name}}</router-link>
            </template>
          </div>
        </li>
        <li v-if="difficultyText">
          Difficulty: {{difficultyText}}
          <span class="helpTip" v-tippy :title="difficultyTip">?</span>
        </li>
        <li v-if="!object.data.craftable">UNCRAFTABLE</li>
        <li>
          Object ID: {{object.id}}
        </li>
        <li v-if="object.data.version">
          Added in
          <router-link :to="versionUrl">v{{object.data.version}}</router-link>
        </li>
        <li v-else-if="modName">
          Added in {{modName}}
        </li>
        <li v-else>
          <router-link to="/versions/unreleased">Unreleased</router-link>
        </li>
      </ul>
    </div>
    <div class="transitionsPanels" v-if="object.data">
      <label class="compressToggle" v-if="hasCategoryRows">
        <input type="checkbox" :checked="compressCategories" @change="setCompressCategories($event.target.checked)" />
        Compress categories
      </label>
      <div class="transitionsPanel" v-if="object.data.transitionsToward.length > 0 || object.data.mapChance || object.data.serverSpawn">
        <h3>How to get</h3>
        <div class="actions" v-if="object.data && (object.data.recipe || object.data.techTree)">
          <router-link :to="object.url('tech-tree')" v-if="object.data.techTree" title="Tech Tree" v-tippy>
            <img src="../assets/techtree.png" width="38" height="36" alt="Tech Tree" />
          </router-link>
          <router-link :to="object.url('recipe')" v-if="object.data.recipe" title="Crafting Recipe" v-tippy>
            <img src="../assets/recipe.png" width="41" height="42" alt="Crafting Recipe" />
          </router-link>
          <router-link to="/letters" v-if="isLetterOrSign" title="Letters Recipe" v-tippy>
            <img src="../assets/sign.png" width="40" height="41" alt="Letters Recipe"  />
          </router-link>
        </div>
        <div v-if="serverSpawnText" class="spawn serverSpawn">
          {{serverSpawnText}}
        </div>
        <div v-if="object.data.mapChance" class="spawn">
          <div class="spawnChance">
            Spawn Chance: {{spawnText}}
          </div>
          <div class="biomes">
            <router-link v-for="biome in biomes" :to="biome.url()" :title="biomeTitle(biome)" v-tippy class="biome" :key="biome.id">
              <BiomeImage :biome="biome" />
            </router-link>
          </div>
        </div>
        <TransitionsList
          :limit="object.data.mapChance ? '0' : '1'"
          :transitions="object.data.transitionsToward"
          :selectedObject="object" />
      </div>
      <div class="transitionsPanel" v-if="object.data.transitionsTimed.length > 0">
        <h3>Changes over time</h3>
        <TransitionsList
          limit="3"
          :transitions="object.data.transitionsTimed"
          :selectedObject="object" />
      </div>
      <div class="transitionsPanel" v-if="object.data.transitionsAway.length > 0">
        <h3>How to use</h3>
        <TransitionsList
          limit="10"
          :transitions="object.data.transitionsAway"
          :selectedObject="object" />
      </div>
    </div>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';
import Biome from '../models/Biome';
import History from '../models/History';
import Favourites from '../models/Favourites';
import Preferences from '../models/Preferences';

import ObjectImage from './ObjectImage';
import BiomeImage from './BiomeImage';
import TransitionsList from './TransitionsList';

export default {
  components: {
    ObjectImage,
    BiomeImage,
    TransitionsList,
  },
  data() {
    return {
      object: GameObject.findAndLoad(this.$route.params.id),
      shareNote: "",
      openCategories: {},
    };
  },
  created() {
    if (!this.object)
      this.$router.replace("/not-found");
    History.record(this.object);
  },
  watch: {
    '$route' (to, from) {
      this.object = GameObject.findAndLoad(this.$route.params.id);
      this.openCategories = {};
      History.record(this.object);
    }
  },
  computed: {
    categories() {
      return GameObject.categoriesOf(this.object.id);
    },
    compressCategories() {
      return Preferences.state.compressCategories;
    },
    hasCategoryRows() {
      const data = this.object.data;
      return ["transitionsToward", "transitionsAway", "transitionsTimed"].some(key => (data[key] || []).some(t => t.group));
    },
    pinned() {
      return Favourites.state.ids.includes(this.object.id);
    },
    spawnText() {
      return this.object.spawnText();
    },
    serverSpawnText() {
      const spawn = this.object.data && this.object.data.serverSpawn;
      if (!spawn) return;
      if (spawn.type == "map")
        return "Placed by the server at a fixed map location";
      const duration = seconds => {
        const units = [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
        const [name, size] = units.find(([_, size]) => seconds >= size) || units[3];
        const value = Math.round(seconds / size * 10) / 10;
        return `${value} ${name}${value == 1 ? "" : "s"}`;
      };
      if (spawn.randomize > 0) {
        const min = duration(spawn.interval - spawn.randomize).split(" ");
        const max = duration(spawn.interval + spawn.randomize).split(" ");
        const sameUnit = min[1].replace(/s$/, "") == max[1].replace(/s$/, "");
        const range = sameUnit ? `${min[0]}–${max.join(" ")}` : `${min.join(" ")} to ${max.join(" ")}`;
        return `Placed by the server every ${range}`;
      }
      return `Placed by the server every ${duration(spawn.interval)}`;
    },
    difficultyText() {
      if (!this.object.difficulty) return;
      const levels = [
        "Extremely Easy",
        "Very Easy",
        "Easy",
        "Moderately Easy",
        "Moderate",
        "Moderately Hard",
        "Hard",
        "Very Hard",
        "Extremely Hard",
      ];
      return levels[Math.floor(this.object.difficulty*levels.length)];
    },
    difficultyTip() {
      const stepWord = this.object.data.depth == 1 ? "step" : "steps";
      return `${this.object.data.depth} ${stepWord} deep`;
    },
    moveDistanceText() {
      if (!this.object.data.moveDistance) return;
      const tiles = this.object.data.moveDistance > 1 ? "tiles" : "tile";
      return this.object.data.moveDistance + " " + tiles;
    },
    moveDistanceTip() {
      if (!this.object.data.moveDistance) return;
      return "Up to +4 tiles when walking over objects";
    },
    moveType() {
      if (!this.object.data.moveType) return;
      const types = ["None", "Chase", "Flee", "Random", "North", "South", "East", "West"];
      return types[this.object.data.moveType];
    },
    numUses() {
      if (!this.object.data.numUses) return;
      return this.object.data.numUses;
    },
    estimatedUses() {
      if (!this.object.data.useChance) return;
      return Math.round((this.numUses - 1) * (1/this.object.data.useChance)) + 1;
    },
    useWord() {
      if (this.object.data.moveDistance) return "move";
      return "use";
    },
    moveTip() {
      if (!this.object.data.moveDistance) return;
      return 'See "last" transition under "Changes over time"';
    },
    numMovesTip() {
      if (!this.object.data.moveDistance) return;
      return 'See "last" transition under "Changes over time"';
    },
    sizeText() {
      if (!this.object.data.size) {
        if (!this.object.data.minPickupAge) return;
        return "Cannot be placed in container";
      }
      return `Item size: ${this.object.size()}`;
    },
    containerText() {
      if (!this.object.data.numSlots) return;
      return `Holds ${this.object.data.numSlots} ${this.object.slotSize()} items`;
    },
    pickupText() {
      if (!this.object.data.minPickupAge) return;
      if (this.object.data.maxPickupAge !== undefined)
        return `Pickup at Age: ${this.object.data.minPickupAge} to ${this.object.data.maxPickupAge}`;
      return `Pickup at Age: ${this.object.data.minPickupAge}`;
    },
    isLetterOrSign() {
      return this.object.name.includes("Letter") || this.object.name.includes("Sign");
    },
    versionUrl() {
      return "/versions/" + this.object.data.version;
    },
    modName() {
      return process.env.ONETECH_MOD_NAME;
    },
    hasFoodBonus() {
      return parseInt(GameObject.foodBonus) > 0;
    },
    foodBonus() {
      return GameObject.foodBonus;
    },
    foodBase() {
      if (!this.object.data.foodValue) return;
      return this.object.data.foodValue;
    },
    foodWithBonus() {
      if (!this.foodBase) return;
      return this.foodBase + this.foodBonus;
    },
    totalFood() {
      if (!this.foodValue || !this.numUses) return;
      return this.foodValue * this.numUses;
    },
    speedPercent() {
      if (!this.object.data.speedMult) return;
      return this.object.data.speedMult * 100;
    },
    biomes() {
      if (!this.object.data.biomes) return [];
      return this.object.data.biomes.map(biomeData => Biome.find(biomeData.id.toString()));
    },
  },
  methods: {
    setCompressCategories(value) {
      Preferences.setCompressCategories(value);
    },
    toggleCategory(id) {
      this.$set(this.openCategories, id, !this.openCategories[id]);
    },
    members(id) {
      return GameObject.categoryMembers(id);
    },
    togglePin() {
      Favourites.toggle(this.object);
    },
    share() {
      const url = window.location.href;
      const title = this.object.name;
      // Phones get the native share sheet; desktop copies the link.
      const touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      if (touch && navigator.share) {
        navigator.share({ title, url }).catch(e => {
          // Dismissing the sheet is an AbortError, nothing to report
          if (e.name !== "AbortError")
            this.copyLink(url);
        });
        return;
      }
      this.copyLink(url);
    },
    copyLink(url) {
      const done = ok => {
        this.shareNote = ok ? "Link copied" : "Could not copy link";
        clearTimeout(this.shareTimer);
        this.shareTimer = setTimeout(() => { this.shareNote = ""; }, 2000);
      };
      // Synchronous copy first: it works inside a click and never hangs on a permission prompt
      const box = document.createElement("textarea");
      box.value = url;
      box.style.position = "fixed";
      box.style.opacity = "0";
      document.body.appendChild(box);
      box.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(box);
      if (ok || !navigator.clipboard || !navigator.clipboard.writeText) {
        done(ok);
        return;
      }
      navigator.clipboard.writeText(url).then(() => done(true), () => done(false));
    },
    soundPath(id, extension) {
      return `${global.staticPath}/sounds/${id}.${extension}`;
    },
    playSound(id) {
      const sound = document.getElementById(`sound${id}`);
      if (sound.paused) {
        sound.load();
        sound.play();
        sound.parentElement.classList.add("playing");
      } else {
        sound.pause();
        sound.currentTime = 0;
        sound.parentElement.classList.remove("playing");
      }
    },
    finishSound(id) {
      const sound = document.getElementById(`sound${id}`);
      sound.parentElement.classList.remove("playing");
    },
    biomeTitle(biome) {
      const biomeData = this.object.data.biomes.find(biomeData => biomeData.id == biome.id);
      return `${biome.name} (${this.object.toPercent(biomeData.spawnChance, 2)}%)`;
    }
  },
  metaInfo() {
    return {title: this.object.name};
  }
}
</script>

<style scoped lang="scss">
  .objectInspector {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
  }

  .objectInspector .info {
    flex: 1 1 0;

    background-color: var(--panel-raised);
    margin: 10px 0;
    border-radius: var(--radius);

    padding-bottom: 30px;
  }
  .objectInspector .pinButton,
  .objectInspector .shareButton {
    background: none;
    border: none;
    padding: 4px;
    margin-left: 4px;
    vertical-align: -3px;
    cursor: pointer;
    line-height: 0;
  }
  .objectInspector .pinButton svg,
  .objectInspector .shareButton svg {
    fill: none;
    stroke: var(--muted);
    stroke-width: 1.6;
    stroke-linejoin: round;
    transition: fill 0.15s, stroke 0.15s;
  }
  .objectInspector .pinButton:hover svg,
  .objectInspector .shareButton:hover svg {
    stroke: var(--accent-hover);
  }
  .objectInspector .shareNote {
    position: absolute;
    left: 0;
    right: 0;
    top: 100%;
    text-align: center;
    font-size: 0.8rem;
    font-weight: normal;
    color: var(--muted);
    pointer-events: none;
  }
  .objectInspector .pinButton.pinned svg {
    fill: var(--accent);
    stroke: var(--accent);
  }

  .objectInspector .info > h2 {
    position: relative;
    text-align: center;
    font-weight: bolder;
    margin-bottom: 0;
  }
  .objectInspector .info > h3 {
    text-align: center;
    font-weight: lighter;
    font-style: italic;
    margin: 0;
  }
  .objectInspector .info > .imgContainer {
    width: 100%;
    height: 256px;
  }

  .objectInspector .sounds {
    display: flex;
    justify-content: center;
    margin-bottom: 8px;
  }

  .objectInspector .sound {
    margin: 0 8px;
    cursor: pointer;
    width: 38px;
    height: 38px;
    display: flex;
    justify-content: center;
    align-items: center;
    border-radius: 50%;
    border: solid 1px transparent;
    background-color: var(--tile-hover);
    &:hover {
      background-color: var(--selected);
      border: solid 1px var(--accent);
    }
    &.playing {
      background-color: var(--danger);
    }
  }

  .objectInspector .info > ul {
    padding: 0;
    margin: 0 30px;
    font-size: 1.2rem;
    list-style-type: none;
  }
  .objectInspector .info li {
    text-align: center;
    padding: 2px 0;
  }
  .objectInspector .info li .details {
    color: var(--muted);
  }
  .objectInspector .info li.category .categoryToggle {
    cursor: pointer;
    text-decoration: underline dotted;
  }
  .objectInspector .info li.category .categoryMembers {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 2px 12px;
    margin-top: 4px;
    font-size: 0.9rem;
  }
  .objectInspector .info li.category .thisItem {
    color: var(--muted);
  }
  .objectInspector .compressToggle {
    display: block;
    margin: 10px 0 0 10px;
    color: var(--text-dim);
    cursor: pointer;
  }

  .objectInspector .actions {
    display: flex;
    justify-content: center;
    padding: 10px;
    background-color: var(--panel-raised);
    border-radius: var(--radius);
    margin-top: 10px;
  }
  .objectInspector .actions a {
    display: block;
    margin: 0 10px;
    padding: 8px 10px;
    background-color: var(--tile-hover);
    border: 1px solid transparent;
    border-radius: var(--radius);
    display: flex;
    align-items: center;
  }
  .objectInspector .actions a:hover {
    border: 1px solid var(--accent);
    background-color: var(--selected);
  }
  .objectInspector .actions a img {
    display: block;
  }

  .objectInspector .info .helpTip {
    display: inline-block;
    width: 1.18rem;
    height: 1.18rem;
    font-size: 0.9rem;
    border: 1px solid var(--line-strong);
    border-radius: 0.6rem;
    background-color: var(--panel);
    vertical-align: 0.15rem;
    margin-left: 3px;
  }
  .objectInspector .info .helpTip:hover {
    background-color: var(--control);
    cursor: default;
  }

  .objectInspector .transitionsPanel {
    background-color: var(--panel);
    border-radius: var(--radius);
    padding: 10px;
    margin-top: 10px;
    margin-bottom: 10px;
    margin-left: 10px;
  }

  .objectInspector .transitionsPanel > h3 {
    font-size: 18px;
    margin: 0;
    padding: 0;
    text-align: center;
  }

  .objectInspector .spawn {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 10px;
    background-color: var(--panel-raised);
    border-radius: var(--radius);
    margin-top: 10px;
  }

  .objectInspector .serverSpawn {
    text-align: center;
  }

  .objectInspector .spawnChance {
    margin-bottom: 10px;
  }

  .objectInspector .biomes {
    display: flex;
    flex-wrap: wrap;
  }

  .objectInspector .biome {
    margin: 0 5px;
    width: 54px;
    height: 54px;
  }

  .objectInspector .biomeImage {
    border-radius: var(--radius);
    border: solid 1px transparent;
  }

  .objectInspector .biomeImage:hover {
    border: solid 1px white;
  }

  .objectInspector .playSound {
    text-decoration: underline;
    cursor: pointer;
  }

  @media only screen and (max-width: 768px) {
    .objectInspector {
      flex-direction: column;
      align-items: center;
    }

    .objectInspector .info {
      width: 100%;
    }

    .objectInspector .info > ul {
      font-size: 1.1rem;
    }

    .objectInspector .transitionsPanel {
      margin-left: 0;
    }
  }
</style>

<template>
  <div class="objectBrowser">
    <div v-if="selectedFilter" class="filterSelection">
      <router-link to="/" class="filterSelectionBack">Back</router-link>
      <div class="filterSelectionName">{{selectedFilter.name}}</div>
    </div>

    <div v-else class="filterList">
      <div class="filter" v-for="filter in filters" >
        <ObjectFilter :filter="filter" />
      </div>
    </div>

    <div v-if="showBiomes" class="biomes">
      <div class="biomesTitle">Biomes</div>
      <BiomeList />
    </div>

    <div class="objectListWrapper">
      <div class="objectListHeader">
        <div class="objectListSorter">
          <span class="sorterLabel">Sort by</span>
          <div class="pillGroup">
            <button type="button" @click="sort('recent', false)" :class="{selected: sortBy == 'recent'}">Recent</button>
            <button type="button" @click="sort('difficulty', false)" :class="{selected: sortBy == 'difficulty'}">Difficulty</button>
            <button type="button" @click="sort('depth', false)" :class="{selected: sortBy == 'depth'}">Depth</button>
            <button type="button" @click="sort('name', false)" :class="{selected: sortBy == 'name'}">Name</button>
            <button type="button" v-if="stat" @click="sort('stat', true)" :class="{selected: sortBy == 'stat'}">{{stat.name}}</button>
          </div>
        </div>
        <div class="objectListSorter">
          <span class="sorterLabel">Order</span>
          <div class="pillGroup">
            <button type="button" @click="sort(sortBy, false)" :class="{selected: !descending}">Asc</button>
            <button type="button" @click="sort(sortBy, true)" :class="{selected: descending}">Desc</button>
          </div>
        </div>
      </div>
      <div class="objectList">
        <div class="object" v-for="object in shownObjects">
          <ObjectView :object="object" />
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';
import BrowserStorage from '../models/BrowserStorage';

import ObjectFilter from './ObjectFilter';
import ObjectView from './ObjectView';
import BiomeList from './BiomeList';

const PAGE_SIZE = 24;

// How many items each list had loaded, so going back can restore the scroll position
const loadedAmounts = {};

export default {
  components: {
    ObjectFilter,
    ObjectView,
    BiomeList,
  },
  data () {
    return {
      showAmount: loadedAmounts[this.$route.fullPath] || PAGE_SIZE,
      selectedFilter: GameObject.findFilter(this.$route.params.filter),
      savedSortBy: BrowserStorage.getItem("ObjectBrowser.sortBy") || "recent",
      descending: BrowserStorage.getItem("ObjectBrowser.descending") === "true",
    }
  },
  created () {
    window.onscroll = () => this.handleScroll();
  },
  beforeDestroy () {
    window.onscroll = null;
  },
  watch: {
    "$route"(to, from) {
      this.showAmount = loadedAmounts[to.fullPath] || PAGE_SIZE;
      this.selectedFilter = GameObject.findFilter(to.params.filter);
    },
    showAmount(amount) {
      loadedAmounts[this.$route.fullPath] = amount;
    },
  },
  computed: {
    shownObjects() {
      return GameObject.objects(this.showAmount, this.selectedFilter, this.sortBy, this.descending);
    },
    stat() {
      return this.selectedFilter && GameObject.statForFilter(this.selectedFilter.key);
    },
    // A stat sort only applies on filter pages that have one
    sortBy() {
      if (this.savedSortBy == "stat" && !this.stat) return "recent";
      return this.savedSortBy;
    },
    filters() {
      return GameObject.filters;
    },
    showBiomes() {
      return this.selectedFilter && this.selectedFilter.key === "natural";
    },
  },
  methods: {
    handleScroll() {
      if (window.scrollY + window.innerHeight > document.body.clientHeight - 100) {
        if (!this.loadingMore) {
          this.loadingMore = true;
          this.showAmount += PAGE_SIZE;
        }
      } else {
        this.loadingMore = false;
      }
    },
    sort(sortBy, descending) {
      this.savedSortBy = sortBy;
      this.descending = descending;

      BrowserStorage.setItem("ObjectBrowser.sortBy", sortBy);
      BrowserStorage.setItem("ObjectBrowser.descending", descending.toString());
    }
  },
  metaInfo() {
    if (this.selectedFilter)
      return {title: this.selectedFilter.name};
    return {};
  }
}
</script>

<style lang="scss">
  .objectBrowser .filterSelection {
    background-color: var(--panel);
    border-radius: var(--radius);
    padding: 10px;
    margin: 10px 0;
    box-sizing: border-box;
    text-align: center;
    position: relative;
  }

  .objectBrowser .filterSelectionBack {
    position: absolute;
    top: 50%;
    left: 12px;
    transform: translateY(-50%);
    padding: 6px 14px;
    border: 1px solid var(--line-strong);
    border-radius: 999px;
    text-decoration: none;
    font-size: 14px;
    transition: border-color 0.15s, color 0.15s;
  }
  .objectBrowser .filterSelectionBack:hover {
    border-color: var(--accent);
  }
  .objectBrowser .filterSelectionName {
    font-family: var(--font-display);
  }

  .objectBrowser .filterSelectionName {
    font-size: 24px;
    font-weight: bold;
  }

  .objectBrowser .filterList {
    background-color: var(--panel);
    border-radius: var(--radius);
    padding: 10px;
    margin: 10px 0;
    box-sizing: border-box;
    display: flex;
    flex-wrap: wrap;
  }

  .objectBrowser .objectListWrapper {
    background-color: var(--panel);
    border-radius: var(--radius);
    width: 100%;
    padding: 10px;
    margin: 10px 0px;
    box-sizing: border-box;
  }

  .objectBrowser .objectListHeader {
    margin: 0 15px;
    padding: 0;
    font-size: 16px;
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px 24px;
  }
  .objectBrowser .objectListSorter {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .objectBrowser .sorterLabel {
    color: var(--muted);
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  .objectBrowser .pillGroup {
    display: inline-flex;
    background-color: var(--tile);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 3px;
  }
  .objectBrowser .pillGroup button {
    font: inherit;
    font-size: 14px;
    color: var(--text-dim);
    background: none;
    border: none;
    border-radius: 999px;
    padding: 6px 14px;
    cursor: pointer;
    transition: background-color 0.15s, color 0.15s;
  }
  .objectBrowser .pillGroup button:hover {
    color: var(--accent-hover);
  }
  .objectBrowser .pillGroup button.selected {
    background-color: var(--accent);
    color: var(--bg);
    font-weight: bold;
    cursor: default;
  }

  .objectBrowser .objectList {
    display: flex;
    flex-wrap: wrap;
  }

  .objectBrowser .objectView .imgContainer {
    width: 128px;
    height: 128px;
  }

  .objectBrowser .filterList > .filter {
    min-width: 200px;
    width: 33.3333%;
  }

  .objectBrowser .objectList > .object {
    min-width: 200px;
    width: 33.3333%;
  }

  .objectBrowser .biomes {
    background-color: var(--panel);
    border-radius: var(--radius);
    width: 100%;
    padding: 10px;
    margin: 10px 0px;
    box-sizing: border-box;
  }
  .objectBrowser .biomesTitle {
    font-weight: bold;
    text-align: center;
  }

  @media only screen and (max-width: 768px) {
    .objectBrowser .filterList > .filter {
      min-width: 150px;
      width: 50%;
    }
    .objectBrowser .objectList > .object {
      min-width: 150px;
      width: 50%;
    }
    .objectBrowser .objectListHeader {
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }
    .objectBrowser .pillGroup {
      flex-wrap: wrap;
      justify-content: center;
      border-radius: 18px;
    }
  }
</style>

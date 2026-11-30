<template>
  <div class="transitionsList">
    <div class="transitions">
      <template v-for="item in visibleItems">
        <TransitionView
          :key="'row' + item.key"
          :transition="item.transition"
          :selectedObject="selectedObject"
          :tiles="item.tiles"
          :badge="item.badge"
          :open="isOpen(item)"
          @toggle="toggle(item)" />
        <div class="members" :key="'members' + item.key" v-if="item.rows && isOpen(item)">
          <TransitionView
            v-for="(row, index) in memberRows(item)"
            :key="index"
            :transition="row"
            :selectedObject="selectedObject" />
          <div class="showMoreWrapper" v-if="hiddenRows(item) > 0">
            <span class="showMore" @click="showMoreRows(item)">Show {{Math.min(hiddenRows(item), 50)}} more of {{hiddenRows(item)}}...</span>
          </div>
        </div>
      </template>
    </div>
    <div v-if="canShowMore" class="showMoreWrapper">
      <span class="showMore" @click="expand">
        Show more ways...
      </span>
    </div>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';
import Preferences from '../models/Preferences';
import TransitionView from './TransitionView';

export default {
  props: ['title', 'limit', 'transitions', 'selectedObject'],
  components: {
    TransitionView
  },
  data() {
    return { opened: {}, rowLimits: {} };
  },
  computed: {
    // Rows that came from the same category rule collapse into one row with a category tile
    items() {
      const compress = Preferences.state.compressCategories;
      const groups = {};
      for (const transition of this.transitions) {
        if (transition.group) (groups[transition.group] = groups[transition.group] || []).push(transition);
      }
      const added = new Set();
      const items = [];
      this.transitions.forEach((transition, index) => {
        const rows = compress && transition.group && groups[transition.group];
        const tiles = rows && rows.length > 1 && this.tilesFor(rows);
        if (tiles) {
          if (added.has(transition.group)) return;
          added.add(transition.group);
          items.push({ key: "g" + transition.group, transition, rows, tiles });
        } else {
          items.push({ key: "t" + index, transition, badge: this.badgeFor(transition) });
        }
      });
      return items;
    },
    visibleItems() {
      return this.items.slice(0, this.limit);
    },
    canShowMore() {
      return this.limit && this.limit < this.items.length;
    }
  },
  methods: {
    // Only the slots that differ between the rows become category tiles
    tilesFor(rows) {
      const tiles = {};
      const slots = rows[0].category || {};
      for (const slot in slots) {
        const varies = new Set(rows.map(row => row[slot + "ID"])).size > 1;
        const info = varies && GameObject.categoryInfo(slots[slot]);
        if (info) tiles[slot] = info;
      }
      return Object.keys(tiles).length ? tiles : null;
    },
    badgeFor(transition) {
      if (!transition.category) return null;
      const names = Object.values(transition.category).map(id => GameObject.categoryName(id)).filter(Boolean);
      return names.length ? [...new Set(names)].join(" + ") : null;
    },
    memberRows(item) {
      return item.rows.slice(0, this.rowLimits[item.key] || 20);
    },
    hiddenRows(item) {
      return item.rows.length - (this.rowLimits[item.key] || 20);
    },
    showMoreRows(item) {
      this.$set(this.rowLimits, item.key, (this.rowLimits[item.key] || 20) + 50);
    },
    isOpen(item) {
      return !!this.opened[item.key];
    },
    toggle(item) {
      this.$set(this.opened, item.key, !this.opened[item.key]);
    },
    expand() {
      this.limit = parseInt(this.limit) + 50;
    }
  }
}
</script>

<style scoped>
  .transitionsList .transitions {
    display: flex;
    flex-direction: column;
    width: 100%;
  }

  .transitionsList .members {
    margin-left: 25px;
    padding-left: 10px;
    border-left: 2px solid var(--line);
  }

  .transitionsList .showMoreWrapper {
    text-align: center;
    margin-top: 10px;
  }
  .transitionsList .showMore {
    cursor: pointer;
  }
  .transitionsList .showMore:hover {
    text-decoration: underline;
  }
</style>

<template>
  <div v-if="rows.length" class="quickAccess">
    <div v-for="row in rows" :key="row.label" class="quickRow">
      <span class="quickLabel">{{row.label}}</span>
      <div class="quickList">
        <ObjectImage
          v-for="object in row.objects"
          :key="object.id"
          :object="object"
          :clickable="true"
          :hover="true" />
      </div>
      <button v-if="row.clear" type="button" class="quickClear" @click="row.clear">Clear</button>
    </div>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';
import History from '../models/History';
import Favourites from '../models/Favourites';
import ObjectImage from './ObjectImage';

export default {
  components: {
    ObjectImage,
  },
  computed: {
    rows() {
      const current = GameObject.find(this.$route.params.id);
      const rows = [
        {label: "Pinned", objects: Favourites.objects()},
        {label: "Recent", objects: History.objects().filter(o => o !== current), clear: () => History.clear()},
      ];
      return rows.filter(row => row.objects.length);
    },
  },
}
</script>

<style>
  .quickAccess {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 10px;
    background-color: var(--panel);
    border-radius: var(--radius);
    padding: 4px 0;
  }

  .quickRow {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 2px 12px;
  }

  .quickRow .quickLabel {
    width: 56px;
    color: var(--muted);
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 1px;
    flex-shrink: 0;
  }

  .quickRow .quickList {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    flex: 1;
    scrollbar-width: none;
  }
  .quickRow .quickList::-webkit-scrollbar {
    display: none;
  }

  .quickRow .imgContainer {
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    border-radius: 8px;
    background-color: var(--tile);
    border: 1px solid transparent;
    transition: border-color 0.15s;
  }
  .quickRow .imgContainer:hover {
    border-color: var(--accent);
  }

  .quickRow .quickClear {
    flex-shrink: 0;
    font: inherit;
    font-size: 13px;
    color: var(--muted);
    background: none;
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 4px 12px;
    cursor: pointer;
    transition: border-color 0.15s, color 0.15s;
  }
  .quickRow .quickClear:hover {
    color: var(--accent-hover);
    border-color: var(--accent);
  }
</style>

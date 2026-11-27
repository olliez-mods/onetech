<template>
  <div v-if="objects.length" class="recentlyViewed">
    <span class="recentLabel">Recent</span>
    <div class="recentList">
      <ObjectImage
        v-for="object in objects"
        :key="object.id"
        :object="object"
        :clickable="true"
        :hover="true" />
    </div>
    <button type="button" class="recentClear" @click="clear">Clear</button>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';
import History from '../models/History';
import ObjectImage from './ObjectImage';

export default {
  components: {
    ObjectImage,
  },
  computed: {
    objects() {
      const current = GameObject.find(this.$route.params.id);
      return History.objects().filter(o => o !== current);
    },
  },
  methods: {
    clear() {
      History.clear();
    },
  },
}
</script>

<style>
  .recentlyViewed {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 10px;
    padding: 6px 12px;
    background-color: var(--panel);
    border-radius: var(--radius);
  }

  .recentlyViewed .recentLabel {
    color: var(--muted);
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 1px;
    flex-shrink: 0;
  }

  .recentlyViewed .recentList {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    flex: 1;
    scrollbar-width: none;
  }
  .recentlyViewed .recentList::-webkit-scrollbar {
    display: none;
  }

  .recentlyViewed .imgContainer {
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    border-radius: 8px;
    background-color: var(--tile);
    border: 1px solid transparent;
    transition: border-color 0.15s;
  }
  .recentlyViewed .imgContainer:hover {
    border-color: var(--accent);
  }

  .recentlyViewed .recentClear {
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
  .recentlyViewed .recentClear:hover {
    color: var(--accent-hover);
    border-color: var(--accent);
  }
</style>

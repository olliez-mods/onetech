<template>
  <div class="categoryTile" :title="title" @click="$emit('toggle')">
    <span class="name">{{info.name}}</span>
    <span class="count">{{info.count}} {{open ? "▾" : "▸"}}</span>
  </div>
</template>

<script>
export default {
  props: ['info', 'open'],
  computed: {
    title() {
      return `${this.info.name}: any of ${this.info.count} items. Click to ${this.open ? "hide" : "show"} them.`;
    }
  }
}
</script>

<style scoped>
  .categoryTile {
    z-index: 1;
    position: relative;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 70px;
    height: 70px;
    padding: 4px 2px 15px;
    text-align: center;
    cursor: pointer;
    background-color: var(--control);
    border: 1px dashed var(--line-strong);
    overflow: hidden;
  }
  .categoryTile:hover {
    border-color: var(--accent);
    background-color: var(--selected);
  }
  .name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    overflow: hidden;
    max-width: 100%;
    font-size: 0.65rem;
    font-weight: bold;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }
  .count {
    position: absolute;
    right: 2px;
    bottom: 2px;
    padding: 0 4px;
    border-radius: 3px;
    font-size: 0.6rem;
    line-height: 1.3;
    color: var(--text-dim);
    background-color: var(--panel);
  }
</style>

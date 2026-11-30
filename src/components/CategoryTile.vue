<template>
  <div class="categoryTile" :title="title" @click="$emit('toggle')">
    <span class="name">{{info.name}}</span>
    <span class="count">{{info.count}} items {{open ? "▾" : "▸"}}</span>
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
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 70px;
    height: 70px;
    padding: 4px;
    text-align: center;
    line-height: 1.15;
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
    font-size: 0.8rem;
    font-weight: bold;
    word-break: break-word;
  }
  .count {
    margin-top: 2px;
    font-size: 0.7rem;
    color: var(--muted);
  }
</style>

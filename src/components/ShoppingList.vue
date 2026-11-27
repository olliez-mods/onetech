<template>
  <div class="shoppingList">
    <h4>Shopping List</h4>
    <div class="filterInstructions">right click an icon to filter the recipe</div>
    <ul class="shoppingItems">
      <li v-for="item in items" :key="item.object.id">
        <ObjectImage
          class="shoppingImage"
          :hover="true"
          :clickable="true"
          :object="item.object"
          :rightClick="rightClickObject" />
        <span class="shoppingName">{{item.object.name}}</span>
        <span class="shoppingAmount">×{{item.count}}</span>
      </li>
    </ul>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';

import ObjectImage from './ObjectImage';

export default {
  props: ['ingredients', 'rightClickObject'],
  components: {
    ObjectImage
  },
  computed: {
    // The recipe lists an ingredient id once per unit needed
    items() {
      const counts = {};
      this.ingredients.forEach(id => counts[id] = (counts[id] || 0) + 1);
      return Object.keys(counts)
        .map(id => ({object: GameObject.find(id), count: counts[id]}))
        .filter(item => item.object)
        .sort((a, b) => b.count - a.count || a.object.name.localeCompare(b.object.name));
    },
  },
}
</script>

<style scoped>
  .shoppingList {
    background-color: var(--tile);
    border-radius: var(--radius);
    margin: 10px;
    padding: 10px 16px 14px;
  }

  .shoppingList h4 {
    margin: 4px 0;
    font-size: 18px;
    text-align: center;
  }

  .filterInstructions {
    color: var(--muted);
    font-size: 13px;
    text-align: center;
    margin-bottom: 8px;
  }

  .shoppingItems {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 4px 16px;
  }

  .shoppingItems li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 3px 0;
  }

  .shoppingImage {
    flex-shrink: 0;
    width: 40px;
    height: 40px;
    border-radius: 8px;
    background-color: var(--panel-raised);
  }

  .shoppingName {
    flex: 1;
    min-width: 0;
  }

  .shoppingAmount {
    color: var(--accent);
    font-weight: bold;
    flex-shrink: 0;
  }
</style>

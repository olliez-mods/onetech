<template>
  <div class="recipe">
    <div class="recipeHeadline">
      <ObjectImage
        class="recipeHeadlineObject"
        :hover="false"
        :clickable="true"
        :object="object" />
      <div class="recipeHeadlineText">
        <h2><router-link :to="object.url()">{{object.name}}</router-link></h2>
        <h3>Crafting Recipe</h3>
      </div>
    </div>

    <h3 v-if="!object.data">Loading...</h3>
    <div v-else class="steps">
      <template v-if="object.data.recipe.ingredients">
        <ShoppingList v-if="showShoppingList" :ingredients="object.data.recipe.ingredients" :rightClickObject="filterObject" />
        <RecipeIngredients v-else :ingredients="object.data.recipe.ingredients" :rightClickObject="filterObject" />
        <div class="shoppingToggle">
          <a href="#" @click.prevent="showShoppingList = !showShoppingList">
            {{showShoppingList ? "Show ingredient icons" : "Shopping list"}}
          </a>
        </div>
      </template>

      <RecipeIngredients v-if="object.data.recipe.uncraftables" title="UNCRAFTABLE Ingredients" :ingredients="object.data.recipe.uncraftables" :rightClickObject="filterObject" />

      <div class="filterHeadline" v-if="filteredObject">
        <h4>Filter:</h4>
        <ObjectImage
          class="filteredObject"
          hover="true"
          clickable="true"
          :object="filteredObject" />
        <a href="#" @click.prevent="filterObject(null)">Clear Filter</a>
      </div>

      <RecipeStep
        v-for="(transitions, index) in object.data.recipe.steps"
        :transitions="transitions"
        :number="index+1"
        :key="index"
        :rightClickObject="filterObject"
        :filteredObject="filteredObject" />
    </div>
  </div>
</template>

<script>
import GameObject from '../models/GameObject';

import RecipeIngredients from './RecipeIngredients';
import ShoppingList from './ShoppingList';
import RecipeStep from './RecipeStep';
import ObjectImage from './ObjectImage';

export default {
  components: {
    RecipeIngredients,
    ShoppingList,
    RecipeStep,
    ObjectImage
  },
  data() {
    return {
      object: GameObject.findAndLoad(this.$route.params.id),
      filteredObject: null,
      showShoppingList: false,
    };
  },
  created() {
    if (!this.object)
      this.$router.replace("/not-found");
  },
  watch: {
    '$route' (to, from) {
      this.object = GameObject.findAndLoad(this.$route.params.id);
    }
  },
  methods: {
    filterObject(object) {
      this.filteredObject = object;
      if (object) {
        setTimeout(function() {
          var scrollingElement = (document.scrollingElement || document.body);
          scrollingElement.scrollTop = scrollingElement.scrollHeight;
        }, 100);
      }
    }
  },
  metaInfo() {
    return {title: `${this.object.name} Recipe`};
  }
}
</script>

<style lang="scss" scoped>
  .recipe {
    background-color: var(--panel);
    margin-top: 10px;
    border-radius: var(--radius);
    padding-top: 1px;
    padding-bottom: 20px;
  }

  .shoppingToggle {
    text-align: center;
    font-size: 14px;
    margin: -4px 10px 6px;
    a {
      color: var(--accent);
      text-decoration: none;
      border-bottom: 1px dotted var(--accent);
      &:hover {
        color: var(--accent-hover);
        border-bottom-style: solid;
      }
    }
  }

  .recipeHeadline {
    margin-top: 10px;
    margin-bottom: 5px;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .recipeHeadlineObject {
    margin-right: 10px;
    display: flex;
    align-items: center;
    z-index: 1;
    position: relative;
    display: block;
    width: 60px;
    height: 60px;
    background-color: var(--tile-hover);
    border: solid 1px transparent;
    border-radius: 3px;
    &:hover {
      border-color: var(--accent);
      background-color: var(--selected);
    }
  }

  .recipeHeadlineText {
    h2 {
      text-align: left;
      font-size: 20px;
      font-weight: bolder;
      margin: 0;
      a {
        color: inherit;
        text-decoration: none;
        &:hover {
          text-decoration: underline;
        }
      }
    }
    h3 {
      text-align: left;
      font-size: 16px;
      font-weight: lighter;
      font-style: italic;
      margin: 0;
    }
  }

  .recipe .steps {
    display: flex;
    flex-direction: column;
  }

  .filterHeadline {
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 5px;

    h4 {
      text-align: center;
      font-size: 16px;
      margin: 0;
    }

    .filteredObject {
      margin: 0 10px;
      display: flex;
      align-items: center;
      z-index: 1;
      position: relative;
      display: block;
      width: 50px;
      height: 50px;
      background-color: var(--tile-hover);
      border: solid 1px transparent;
      border-radius: 3px;
      &:hover {
        border-color: var(--accent);
        background-color: var(--selected);
      }
    }
  }

  .clearFilter {
    text-align: center;
  }

  @media only screen and (max-width: 768px) {
    .recipeHeadline {
      flex-direction: column;
      h2 {
        font-size: 18px;
        text-align: center;
      }
      h3 {
        font-size: 14px;
        text-align: center;
      }
    }
  }
</style>

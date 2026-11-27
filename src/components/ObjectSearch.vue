<template>
  <div class="objectSearch">
    <VueSelect label="name" :options="objects" :filter="filter" :limit="50" v-model="selectedObject" :on-change="selectObject" placeholder="Search by name or ID">
      <template slot="option" slot-scope="option">
        <ObjectImage :object="option" />
        <span class="optionName">{{option.name}}</span>
        <span v-if="tags[option.id]" class="optionRecent">{{tags[option.id]}}</span>
      </template>
    </VueSelect>
  </div>
</template>

<script>
import _ from 'lodash';

import GameObject from '../models/GameObject'
import History from '../models/History'
import Favourites from '../models/Favourites'
import searchObjects from '../models/ObjectSearchIndex'

import VueSelect from './Select';
import ObjectImage from './ObjectImage';

export default {
  components: {
    VueSelect,
    ObjectImage
  },
  data() {
    return {
      selectedObject: GameObject.find(this.$route.params.id),
    };
  },
  watch: {
    '$route' (to, from) {
      this.selectedObject = GameObject.find(this.$route.params.id);
    }
  },
  computed: {
    tags () {
      const tags = {};
      History.state.ids.forEach(id => tags[id] = "Recent");
      Favourites.state.ids.forEach(id => tags[id] = "Pinned");
      return tags;
    },
    objects () {
      const first = Favourites.objects().concat(History.objects().filter(o => !Favourites.has(o)));
      return first.concat(GameObject.byNameLength().filter(o => !this.tags[o.id]));
    }
  },
  methods: {
    filter (objects, search) {
      return searchObjects(objects, search);
    },
    selectObject (object) {
      if (object == this.selectedObject) return;
      this.$router.push(object ? object.url() : "/");
    }
  }
}
</script>

<style>
  .objectSearch {
    margin-top: 20px;
  }
  .objectSearch .v-select {
    font-family: inherit;
  }
  .objectSearch .v-select .dropdown-toggle {
    background-color: var(--panel);
    border: 2px solid var(--line-strong);
    border-radius: 999px;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .objectSearch .v-select .dropdown-toggle:hover {
    border-color: var(--accent);
  }
  .objectSearch .v-select.open .dropdown-toggle {
    border-color: var(--accent);
    border-radius: 22px 22px 0 0;
    box-shadow: 0 0 0 4px var(--accent-soft);
  }

  .objectSearch .v-select input[type="search"],
  .objectSearch .v-select input[type="search"]:focus {
    height: 44px;
    font-size: 17px;
    padding-left: 46px;
  }
  .objectSearch .v-select input[type="search"]::placeholder {
    color: var(--muted);
  }
  .objectSearch .v-select .dropdown-toggle .search-icon {
    top: 12px;
    left: 18px;
    opacity: 0.7;
  }
  .objectSearch .v-select .selected-tag {
    margin-left: 44px;
    margin-top: 8px;
  }
  .objectSearch .v-select .open-indicator {
    right: 20px;
    bottom: 10px;
  }
  .objectSearch .v-select.open .open-indicator {
    bottom: 5px;
  }
  .objectSearch .v-select .open-indicator:before {
    border-color: var(--muted);
  }
  .objectSearch .v-select .dropdown-toggle .clear {
    color: var(--muted);
    right: 44px;
    bottom: 11px;
  }

  .objectSearch .dropdown.v-select .dropdown-toggle * {
    color: var(--text);
  }

  .objectSearch .dropdown.v-select .dropdown-menu {
    border: solid var(--accent);
    background-color: var(--panel);
    border-width: 0px 2px 2px 2px;
    border-radius: 0 0 22px 22px;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.5);
    padding-bottom: 10px;
  }

  .objectSearch .dropdown.v-select .dropdown-menu li a {
    color: var(--text);
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .objectSearch .dropdown.v-select .dropdown-menu li.highlight > a {
    background-color: var(--selected);
    color: var(--accent-hover);
  }

  .objectSearch .dropdown.v-select .dropdown-menu .optionName {
    flex: 1;
  }
  .objectSearch .dropdown.v-select .dropdown-menu .optionRecent {
    color: var(--muted);
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  .objectSearch .dropdown.v-select .dropdown-menu .more-options {
    padding: 8px 20px 0;
    color: var(--muted);
    font-size: 13px;
    text-align: center;
    cursor: default;
  }

  .objectSearch .dropdown.v-select .image {
    width: 35px;
    height: 35px;
  }
</style>

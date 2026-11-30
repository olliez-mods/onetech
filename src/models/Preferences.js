import Vue from 'vue';
import BrowserStorage from './BrowserStorage';

const KEY = "Preferences.compressCategories";

const state = Vue.observable({
  compressCategories: BrowserStorage.getJSON(KEY, true) !== false,
});

export default {
  state,

  setCompressCategories(value) {
    state.compressCategories = value;
    BrowserStorage.setJSON(KEY, value);
  },
};

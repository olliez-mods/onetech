import Vue from 'vue';
import BrowserStorage from './BrowserStorage';
import GameObject from './GameObject';

const KEY = "History.objectIds";
const MAX = 20;

const state = Vue.observable({
  ids: BrowserStorage.getJSON(KEY, []).filter(id => typeof id === "string"),
});

const History = {
  state,

  record(object) {
    if (!object || object.legacy) return;
    state.ids = [object.id, ...state.ids.filter(id => id !== object.id)].slice(0, MAX);
    BrowserStorage.setJSON(KEY, state.ids);
  },

  clear() {
    state.ids = [];
    BrowserStorage.removeItem(KEY);
  },

  // Ids saved from an older data set may no longer exist
  objects() {
    return state.ids.map(id => GameObject.objectsMap[id]).filter(Boolean);
  },
};

export default History;

import Vue from 'vue';
import BrowserStorage from './BrowserStorage';
import GameObject from './GameObject';

// A newest-first list of object ids, saved to browser storage
export default function StoredObjectList(key, max) {
  const state = Vue.observable({
    ids: BrowserStorage.getJSON(key, []).filter(id => typeof id === "string"),
  });

  const save = () => BrowserStorage.setJSON(key, state.ids);

  return {
    state,

    has(object) {
      return !!object && state.ids.includes(object.id);
    },

    add(object) {
      if (!object || object.legacy) return;
      state.ids = [object.id, ...state.ids.filter(id => id !== object.id)].slice(0, max);
      save();
    },

    remove(object) {
      if (!object) return;
      state.ids = state.ids.filter(id => id !== object.id);
      save();
    },

    clear() {
      state.ids = [];
      BrowserStorage.removeItem(key);
    },

    // Ids saved from an older data set may no longer exist
    objects() {
      return state.ids.map(id => GameObject.objectsMap[id]).filter(Boolean);
    },
  };
}

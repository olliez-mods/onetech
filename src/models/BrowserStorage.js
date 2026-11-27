function availableStorage() {
  try {
    const storage = window.localStorage;
    const key = "__onetech_test__";
    storage.setItem(key, key);
    storage.removeItem(key);
    return storage;
  } catch (e) {
    return null;
  }
}

const BrowserStorage = {
  storage: availableStorage(),
  legacyStorage: {},

  setItem: function(key, value) {
    if (this.storage) {
      try {
        this.storage.setItem(key, value);
        return;
      } catch (e) {}
    }
    this.legacyStorage[key] = value;
  },

  getItem: function(key) {
    if (this.storage) {
      return this.storage.getItem(key);
    } else {
      return this.legacyStorage[key];
    }
  },

  removeItem: function(key) {
    if (this.storage) {
      this.storage.removeItem(key);
    }
    delete this.legacyStorage[key];
  },

  getJSON: function(key, fallback) {
    try {
      const value = this.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (e) {
      return fallback;
    }
  },

  setJSON: function(key, value) {
    this.setItem(key, JSON.stringify(value));
  },
};

export default BrowserStorage;

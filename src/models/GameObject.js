export default class GameObject {
  static load(callback) {
    this.fetchObjects(data => {
      this.objectsMap = {};
      for (let i in data.ids) {
        const depth = data.depths ? data.depths[i] : undefined;
        this.objectsMap[data.ids[i]] = new GameObject(data.ids[i], data.names[i], data.difficulties[i], depth);
      }
      this.ids = data.ids;
      this.filters = data.filters;
      this.badges = data.badges;
      this.date = new Date(data.date);
      this.versions = data.versions;
      this.foodBonus = data.foodBonus;
      this.setCategories(data.categories);
      this.legacyObjectsMap = {};
      callback(data);
    });
  }

  // Categories are groups of objects that transitions treat as one ("any small trash")
  static setCategories(categories) {
    this.categories = categories || {};
    this.categoryIndex = {};
    for (const id in this.categories) {
      for (const member of this.categories[id].members) {
        (this.categoryIndex[member] = this.categoryIndex[member] || []).push(id);
      }
    }
  }

  static categoryName(id) {
    const category = this.categories[id];
    return category ? category.name.replace(/^@\s*/, "") : null;
  }

  static categoryMembers(id) {
    const category = this.categories[id];
    return category ? category.members.map(member => this.objectsMap[member]).filter(Boolean) : [];
  }

  static categoryInfo(id) {
    const name = this.categoryName(id);
    return name === null ? null : { id, name, count: this.categoryMembers(id).length };
  }

  static categoriesOf(objectId) {
    return (this.categoryIndex[objectId] || []).map(id => this.categoryInfo(id));
  }

  static fetchObjects(callback) {
    fetch(`${global.staticPath}/objects.json`).
      then(data => data.json()).
      then(callback);
  }

  static sort(objects, sortBy, filter) {
    switch (sortBy) {
      case "difficulty":
        return objects.sort((a,b) => (a.difficulty || 0) - (b.difficulty || 0));
      case "depth":
        return objects.sort((a,b) => (a.isCraftable() ? a.depth : Infinity) - (b.isCraftable() ? b.depth : Infinity) || b.id - a.id);
      case "stat": {
        const key = filter && this.statForFilter(filter.key);
        if (!key) return objects.sort((a,b) => b.id - a.id);
        return objects.sort((a,b) => a.statValue(key.badge) - b.statValue(key.badge) || b.id - a.id);
      }
      case "name":
        return objects.sort((a,b) => a.name.localeCompare(b.name));
      default: // recent
        return objects.sort((a,b) => b.id - a.id);
    }
  }

  static byNameLength() {
    return Object.values(this.objectsMap).sort((a,b) => a.name.length - b.name.length);
  }

  // The badge whose value a filter's list can be sorted by
  static statForFilter(filterKey) {
    return {
      clothing: {badge: "clothing", name: "Insulation"},
      food: {badge: "food", name: "Food"},
      tools: {badge: "tool", name: "Uses"},
      containers: {badge: "container", name: "Slots"},
      heat: {badge: "heat", name: "Heat"},
    }[filterKey];
  }

  static objects(amount, filter, sortBy, descending) {
    let objects;
    if (filter) {
      objects = filter.ids.map(id => this.objectsMap[id]);
    } else if (sortBy == "difficulty") {
      objects = Object.values(this.objectsMap).filter(o => o.difficulty);
    } else {
      objects = Object.values(this.objectsMap);
    }
    let sorted = this.sort(objects, sortBy, filter);
    if (descending) {
      sorted.reverse();
      // Objects with no depth stay at the end either way
      if (sortBy == "depth") {
        sorted = sorted.filter(o => o.isCraftable()).concat(sorted.filter(o => !o.isCraftable()));
      }
    }
    return sorted.slice(0, amount);
  }

  static find(id) {
    if (!id) return;
    return this.objectsMap[id.split("-")[0]] || this.legacyObjectsMap[id.split("-")[0]];
  }

  static findByName(name) {
    if (!name) return;
    return Object.values(this.objectsMap).find(o => o.name == name);
  }

  static findAndLoad(id) {
    const object = this.find(id);
    if (!object) return;
    object.loadData();
    return object;
  }

  static findAndLoadByName(name) {
    const object = this.findByName(name);
    if (!object) return;
    object.loadData();
    return object;
  }

  static findFilter(key) {
    return this.filters.find(f => f.key == key);
  }

  static addLegacyObject(attributes) {
    if (this.legacyObjectsMap[attributes.id])
      return;
    const object = new GameObject(attributes.id, attributes.name, null);
    if (attributes.category) {
      object.category = true;
    } else {
      object.legacy = true;
    }
    this.legacyObjectsMap[object.id] = object;
  }

  constructor(id, name, difficulty, depth) {
    this.id = id;
    this.name = name;
    this.difficulty = difficulty;
    this.depth = depth;
    this.data = null;
  }

  // Unknown (undefined) for data processed before depths were exported
  isCraftable() {
    return this.depth !== null;
  }

  // Badge values like "15%", "9 x 4" (food x uses) or "~41" as a number to sort by
  statValue(badgeKey) {
    const badge = GameObject.badges[badgeKey];
    const index = badge ? badge.ids.indexOf(this.id) : -1;
    if (index == -1 || !badge.values) return -Infinity;
    const value = badge.values[index];
    if (value === null || value === undefined || value === "") return -Infinity;
    return String(value).split("x").map(part => parseFloat(part.replace(/[^0-9.]/g, "")) || 0).reduce((a, b) => a * b);
  }

  baseName() {
    return this.name.split(' - ')[0];
  }

  subName() {
    return this.name.split(' - ')[1];
  }

  badges() {
    const badges = [];
    for (let key in GameObject.badges) {
      const index = GameObject.badges[key].ids.indexOf(this.id);
      if (index != -1) {
        const values = GameObject.badges[key].values || [];
        badges.push({key: key, value: values[index]});
      }
    }
    return badges;
  }

  url(subpath) {
    if (this.legacy)
      return "/not-found";
    const path = [`${this.id}-${this.name.replace(/\W+/g, '-')}`];
    if (subpath) path.push(subpath);
    return '/' + path.map(encodeURIComponent).join("/");
  }

  clothingPart() {
    if (!this.data)
      return null;
    const parts = {'h': "Head", 't': "Chest", 'b': "Bottom", 's': "Foot", 'p': "Back"};
    return parts[this.data.clothing];
  }

  hasInsulation() {
    return this.data && !isNaN(this.data.insulation);
  }

  insulationPercent() {
    return this.toPercent(this.data.insulation, 2);
  }

  toPercent(num, places) {
    return +(num*100).toFixed(places);
  }

  loadData() {
    if (this.data || this.loading) return;
    this.loading = true;
    this.fetchData(data => {
      this.loading = false;
      this.data = data;
    });
  }

  sizeText(size) {
    if (size > 1) return "Large";
    if (size == 1) return "Small";
    return "Tiny";
  }

  slotSize() {
    return this.sizeText(this.data.slotSize).toLowerCase();
  }

  size() {
    return this.sizeText(this.data.size);
  }

  spawnText() {
    if (!this.mapChanceData()) return;
    const level = Math.ceil(parseFloat(this.mapChanceData())*15)-1;
    if (level == 0) return "Very Rare";
    if (level < 3) return "Rare";
    if (level < 7) return "Uncommon";
    return "Common";
  }

  mapChanceData() {
    return this.mapChance || this.data && this.data.mapChance;
  }

  fetchData(callback) {
    fetch(`${global.staticPath}/objects/${this.id}.json`).
      then(data => data.json()).
      then(callback);
  }
}

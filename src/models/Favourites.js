import StoredObjectList from './StoredObjectList';

const Favourites = StoredObjectList("Favourites.objectIds", 100);

Favourites.toggle = function(object) {
  if (this.has(object)) {
    this.remove(object);
  } else {
    this.add(object);
  }
};

export default Favourites;

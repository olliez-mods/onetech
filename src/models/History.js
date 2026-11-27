import StoredObjectList from './StoredObjectList';

const History = StoredObjectList("History.objectIds", 20);
History.record = History.add;

export default History;

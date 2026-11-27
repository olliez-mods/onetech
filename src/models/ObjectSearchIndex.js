// Lowercase, and treat punctuation ("-", "+", "#", "'") as spaces
function normalize(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const cache = new Map();

function searchNames(object) {
  let names = cache.get(object);
  if (!names) {
    names = {
      full: normalize(object.name),
      base: normalize(object.name.split(" - ")[0]),
    };
    names.words = names.full.split(" ");
    cache.set(object, names);
  }
  return names;
}

// Lower is better, null means no match
function score(object, query, tokens) {
  const names = searchNames(object);
  if (!tokens.every(token => names.full.includes(token))) return null;
  if (names.full == query) return 0;
  if (names.base == query) return 1;
  if (names.base.startsWith(query)) return 2;
  if (names.full.includes(query)) return 3;
  if (tokens.every(token => names.words.some(word => word.startsWith(token)))) return 4;
  return 5;
}

// Ranks matches; options keep their incoming order (pinned, recent, shortest name) within a rank
export default function searchObjects(objects, search) {
  const query = normalize(search);
  if (!query) return objects;
  const tokens = query.split(" ");

  const matches = [];
  objects.forEach((object, index) => {
    let rank = score(object, query, tokens);
    if (/^\d+$/.test(query) && object.id == query) rank = -1;
    if (rank !== null) matches.push({object, rank, index});
  });

  matches.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return matches.map(m => m.object);
}

import { clean } from "./model.js";
import { samples } from "./test/resources.js";

// Every page load gets a private copy. No cookies, storage or server writes.
export const standalone = document.documentElement.hasAttribute("data-review");
export const reviewing =
  standalone || new URLSearchParams(location.search).has("review");
let sequence = 0;
let items = [];
const reader = { name: "Reviewer", goal: 5 };
function record(input, previous) {
  const data = clean(input);
  const now = new Date().toISOString();
  return {
    ...data,
    _id: previous?._id ?? String(++sequence),
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    completedAt:
      data.status === "Finished" ? (previous?.completedAt ?? now) : null,
  };
}
function restore(rows) {
  const keys = new Set(items.map((x) => x.key));
  const additions = rows
    .map((row) => record(row))
    .filter((x) => {
      if (keys.has(x.key)) return false;
      keys.add(x.key);
      return true;
    });
  items.push(...additions);
  return { added: additions.length };
}
if (reviewing)
  restore(samples.map((x, i) => ({ ...x, favorite: i === 1 || i === 8 })));
function stats() {
  const counts = {},
    days = {},
    topics = new Map();
  const monday = new Date();
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  for (const x of items) {
    counts[x.status] = (counts[x.status] || 0) + 1;
    topics.set(x.topic, (topics.get(x.topic) || 0) + 1);
    const date = new Date(x.completedAt);
    if (date >= monday) {
      const day = date.getUTCDay() || 7;
      days[day] = (days[day] || 0) + 1;
    }
  }
  return {
    counts,
    days,
    favorites: items.filter((x) => x.favorite).length,
    topics: [...topics]
      .map(([_id, count]) => ({ _id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
  };
}
function list(params) {
  const {
    q = "",
    status,
    kind,
    favorite,
    sort,
    page = 1,
  } = Object.fromEntries(params);
  const query = q.trim().toLowerCase();
  const rows = items.filter(
    (x) =>
      (!status || x.status === status) &&
      (!kind || x.kind === kind) &&
      (!favorite || x.favorite) &&
      [x.title, x.url, x.topic, x.notes].some((s) =>
        s.toLowerCase().includes(query),
      ),
  );
  rows.sort((a, b) => {
    if (sort === "Title") return a.title.localeCompare(b.title);
    if (sort === "Oldest") return a._id - b._id;
    if (sort === "Updated")
      return b.updatedAt.localeCompare(a.updatedAt) || b._id - a._id;
    return b._id - a._id;
  });
  return { rows: rows.slice((page - 1) * 9, page * 9), total: rows.length };
}
export function reviewApi(path, method, body) {
  if (path === "me") return reader;
  if (path === "stats") return stats();
  if (path === "export") return items.map(({ key, _id, ...data }) => data);
  if (path === "import") return restore(body);
  if (path === "goal") return { goal: (reader.goal = body.goal) };
  if (path.startsWith("links?"))
    return list(new URLSearchParams(path.split("?")[1]));
  if (path !== "links" && !path.startsWith("links/"))
    throw Error("Unavailable in preview.");
  const id = path.split("/")[1],
    old = items.find((x) => x._id === id);
  if (id && !old) throw Error("Link no longer exists.");
  if (method === "DELETE") {
    items = items.filter((x) => x !== old);
    return;
  }
  const next = record({ ...old, ...body }, old);
  if (items.some((x) => x !== old && x.key === next.key))
    throw Error("That link is already saved.");
  if (old) items[items.indexOf(old)] = next;
  else items.push(next);
  return next;
}

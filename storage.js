import { clean, stages, kinds, fail } from "./model.js";
export async function setup(db) {
  const users = db.collection("users"),
    sessions = db.collection("sessions"),
    links = db.collection("resources");
  const schema = {
    bsonType: "object",
    required: [
      "owner",
      "key",
      "url",
      "title",
      "topic",
      "notes",
      "favorite",
      "status",
      "kind",
      "createdAt",
      "updatedAt",
      "completedAt",
    ],
    properties: {
      owner: { bsonType: "objectId" },
      key: { bsonType: "string" },
      title: { bsonType: "string", maxLength: 120, minLength: 1 },
      topic: { bsonType: "string", maxLength: 32, minLength: 1 },
      url: { bsonType: "string", pattern: "^https?://" },
      notes: { bsonType: "string", maxLength: 3000 },
      favorite: { bsonType: "bool" },
      status: { enum: stages },
      kind: { enum: kinds },
      createdAt: { bsonType: "date" },
      updatedAt: { bsonType: "date" },
      completedAt: { bsonType: ["date", "null"] },
      expires: { bsonType: "date" },
    },
  };
  try {
    await db.createCollection("resources", {
      validator: { $jsonSchema: schema },
    });
  } catch (e) {
    if (e.code !== 48) throw e;
  }
  await users.createIndex({ name: 1 }, { unique: true });
  await sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await links.createIndex({ owner: 1, key: 1 }, { unique: true });
  await links.createIndex({ owner: 1, createdAt: -1 });
  for (const col of [users, links])
    await col.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  return { users, sessions, links };
}
export function document(user, data, prior = {}, restore = false) {
  const now = new Date();
  function stamp(key) {
    if (!restore || !prior[key]) return now;
    const date = new Date(prior[key]);
    if (!Number.isFinite(+date) || date > now) fail("Invalid backup date.");
    return date;
  }
  return {
    ...clean(data),
    owner: user._id,
    ...(user.expires ? { expires: user.expires } : {}),
    createdAt: restore ? stamp("createdAt") : prior.createdAt || now,
    updatedAt: restore ? stamp("updatedAt") : now,
    completedAt:
      data.status === "Finished"
        ? restore
          ? stamp("completedAt")
          : prior.completedAt || now
        : null,
  };
}
export async function addMany(links, user, rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 500)
    fail("Choose between 1 and 500 links per batch.");
  const docs = rows.map((row) => document(user, row, row, true));
  const result = await links.bulkWrite(
    docs.map((doc) => ({
      updateOne: {
        filter: { owner: user._id, key: doc.key },
        update: { $setOnInsert: doc },
        upsert: true,
      },
    })),
  );
  return result.upsertedCount;
}
export async function stats(links, owner) {
  const monday = new Date();
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const [data] = await links
    .aggregate([
      { $match: { owner } },
      {
        $facet: {
          counts: [{ $sortByCount: "$status" }],
          topics: [{ $sortByCount: "$topic" }, { $limit: 4 }],
          week: [
            { $match: { completedAt: { $gte: monday } } },
            { $sortByCount: { $isoDayOfWeek: "$completedAt" } },
          ],
          favorites: [{ $match: { favorite: true } }, { $count: "count" }],
        },
      },
    ])
    .toArray();
  const map = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  return {
    counts: map(data.counts),
    topics: data.topics,
    days: map(data.week),
    favorites: data.favorites[0]?.count || 0,
  };
}

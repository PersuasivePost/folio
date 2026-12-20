import express from "express";
import { ObjectId } from "mongodb";

function validate(body) {
  if (typeof body?.title !== "string" || typeof body?.topic !== "string")
    return;
  const title = body.title.trim();
  const topic = body.topic.trim();
  if (!title || title.length > 120 || !topic || topic.length > 32) return;
  if (typeof body.url !== "string" || body.url.length > 2048) return;
  let url;
  try {
    url = new URL(body.url);
  } catch {
    return;
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    return;
  if (!["Queue", "Reading", "Finished"].includes(body.status)) return;
  return { title, topic, url: url.href, status: body.status };
}

export async function createApp(db) {
  const links = db.collection("links");
  await links.createIndex({ url: 1 }, { unique: true });
  const app = express();
  app.use(express.json({ limit: "16kb" }));
  app.get("/api/links", async (req, res) =>
    res.json(await links.find().sort({ _id: -1 }).toArray()),
  );
  app.param("id", (req, res, next, id) => {
    if (!ObjectId.isValid(id))
      return res.status(400).json({ error: "Invalid link ID." });
    req.linkSelector = { _id: new ObjectId(id) };
    next();
  });
  async function save(req, res) {
    const data = validate(req.body);
    if (!data)
      return res
        .status(400)
        .json({
          error:
            "Check title, topic, status and HTTP(S) address. Remove any embedded credentials.",
        });
    if (req.linkSelector) {
      const result = await links.replaceOne(req.linkSelector, data);
      if (!result.matchedCount) return missing(res);
      return res.json({ ...req.linkSelector, ...data });
    }
    const { insertedId } = await links.insertOne(data);
    res.status(201).json({ ...data, _id: insertedId });
  }
  function missing(res) {
    return res
      .status(404)
      .json({ error: "Link no longer exists. Refresh your library." });
  }
  app.post("/api/links", save);
  app.put("/api/links/:id", save);
  app.delete("/api/links/:id", async (req, res) => {
    if (!(await links.deleteOne(req.linkSelector)).deletedCount)
      return missing(res);
    res.sendStatus(204);
  });
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "Unknown endpoint." }),
  );
  app.use(express.static("dist"));
  app.use((err, req, res, next) => {
    if (err.code === 11000)
      return res
        .status(409)
        .json({ error: "That address is already in your library." });
    if (err.status >= 400 && err.status < 500)
      return res
        .status(err.status)
        .json({ error: "Invalid or oversized request." });
    console.error(err.name);
    res
      .status(500)
      .json({ error: "Unable to access your library. Try again." });
  });
  return app;
}

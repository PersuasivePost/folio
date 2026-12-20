import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import cookies from "cookie-parser";
import { ObjectId } from "mongodb";
import { accounts } from "./auth.js";
import { setup, stats, addMany, document } from "./storage.js";
import { fail, kinds, stages } from "./model.js";
import { samples } from "./samples.js";
const projection = { owner: 0, key: 0, expires: 0 };
export async function createApp(db) {
  const store = await setup(db);
  const { links } = store;
  const app = express();
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { "upgrade-insecure-requests": null },
      },
    }),
    cookies(),
  );
  app.use(
    "/api",
    rateLimit({
      limit: 600,
      windowMs: 60000,
      message: { error: "Please wait a minute." },
    }),
  );
  app.use("/api/import", express.json({ limit: "16mb" }));
  app.use(express.json({ limit: "16kb" }));
  accounts(app, store);
  app.get("/api/stats", async (req, res) =>
    res.json(await stats(links, req.user._id)),
  );
  app.get("/api/links", async (req, res) => {
    const { q = "", sort, status, kind, page = 1, favorite } = req.query;
    if (
      typeof q !== "string" ||
      q.length > 120 ||
      !Number.isInteger(+page) ||
      +page < 1 ||
      +page > 100000
    )
      fail("Check the page and search term.");
    const filter = { owner: req.user._id };
    if (stages.includes(status)) filter.status = status;
    if (kinds.includes(kind)) filter.kind = kind;
    if (favorite === "1") filter.favorite = true;
    if (q.trim()) {
      const pattern = new RegExp(RegExp.escape(q.trim()), "i");
      filter.$or = ["title", "url", "topic", "notes"].map((k) => ({
        [k]: pattern,
      }));
    }
    const order =
      sort === "Title"
        ? { title: 1 }
        : sort === "Oldest"
          ? { createdAt: 1 }
          : sort === "Updated"
            ? { updatedAt: -1 }
            : { createdAt: -1 };
    const total = await links.countDocuments(filter);
    const rows = await links
      .find(filter, { projection })
      .sort({ ...order, _id: -1 })
      .skip((page - 1) * 9)
      .limit(9)
      .toArray();
    res.set("X-Total", String(total)).json(rows);
  });
  app.get("/api/export", async (req, res) =>
    res.json(
      await links
        .find(
          { owner: req.user._id },
          { projection: { ...projection, _id: 0 } },
        )
        .toArray(),
    ),
  );
  app.post("/api/import", async (req, res) =>
    res.json({ added: await addMany(links, req.user, req.body) }),
  );
  app.post("/api/samples", async (req, res) =>
    res.json({ added: await addMany(links, req.user, samples) }),
  );
  app.param("id", (req, res, next, id) => {
    if (!ObjectId.isValid(id)) fail("Invalid link ID.");
    req.linkSelector = { _id: new ObjectId(id), owner: req.user._id };
    next();
  });
  async function save(req, res) {
    const old = req.linkSelector ? await links.findOne(req.linkSelector) : null;
    if (req.linkSelector && !old) fail("Link no longer exists.", 404);
    if (
      req.method === "PATCH" &&
      (!req.body ||
        !Object.keys(req.body).length ||
        Object.keys(req.body).some(
          (k) =>
            ![
              "title",
              "url",
              "topic",
              "kind",
              "notes",
              "favorite",
              "status",
            ].includes(k),
        ))
    )
      fail("Choose valid fields.");
    const data = document(
      req.user,
      req.method === "PATCH" ? { ...old, ...req.body } : req.body || {},
      old || {},
    );
    let id;
    if (old) {
      const result = await links.replaceOne(
        { ...req.linkSelector, updatedAt: old.updatedAt },
        data,
      );
      if (!result.matchedCount)
        fail("This record changed. Reload before retrying.", 409);
      id = old._id;
    } else id = (await links.insertOne(data)).insertedId;
    res
      .status(old ? 200 : 201)
      .json(
        await links.findOne({ _id: id, owner: req.user._id }, { projection }),
      );
  }
  app.post("/api/links", save);
  app.put("/api/links/:id", save);
  app.patch("/api/links/:id", save);
  app.delete("/api/links/:id", async (req, res) => {
    if (!(await links.deleteOne(req.linkSelector)).deletedCount)
      fail("Link no longer exists.", 404);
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
        .json({
          error: err.keyPattern?.name
            ? "Username taken."
            : "That link is already saved.",
        });
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    res
      .status(status)
      .json({
        error:
          err.publicMessage ||
          (status === 500
            ? "Library unavailable. Please retry."
            : "Invalid or oversized request."),
      });
  });
  return app;
}

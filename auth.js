import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import { fail } from "./model.js";
import { addMany } from "./storage.js";
import { samples } from "./samples.js";
const hash = promisify(scrypt);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const cookie = {
  httpOnly: true,
  secure: process.env.SECURE_COOKIE === "true",
  sameSite: "strict",
  path: "/",
};
const publicUser = ({ _id, name, goal, expires }) => ({
  id: _id,
  name: expires ? "Demo reader" : name,
  goal,
  demo: !!expires,
});
export function accounts(app, { users, sessions, links }) {
  app.use("/api", async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      req.method !== "HEAD" &&
      req.get("X-Folio") !== "1"
    )
      fail("Please reload Folio.", 403);
    const key = digest(req.cookies.sid || "");
    const session = await sessions.findOne({
      _id: key,
      expires: { $gt: new Date() },
    });
    if (session) req.user = await users.findOne({ _id: session.owner });
    req.sessionKey = key;
    next();
  });
  app.get("/api/me", (req, res) =>
    res.json(req.user ? publicUser(req.user) : null),
  );
  app.post(
    "/api/auth/:action",
    rateLimit({
      limit: 20,
      windowMs: 900000,
      message: { error: "Too many sign-in attempts. Try again in 15 minutes." },
    }),
    async (req, res) => {
      const action = req.params.action;
      let user;
      if (action === "demo") {
        user = {
          name: "~" + randomBytes(16).toString("hex"),
          goal: 5,
          expires: new Date(Date.now() + 86400000),
        };
        await users.insertOne(user);
        await addMany(
          links,
          user,
          samples.map((s, i) => ({ ...s, favorite: i === 1 || i === 8 })),
        );
      } else {
        if (!["login", "register"].includes(action))
          fail("Unknown action.", 404);
        const name =
            typeof req.body?.name === "string"
              ? req.body.name.trim().toLowerCase()
              : "",
          password = req.body?.password;
        if (
          !/^[a-z0-9_-]{3,32}$/.test(name) ||
          typeof password !== "string" ||
          password.length < 10 ||
          password.length > 128
        )
          fail(
            "Use 3–32 letters, digits, underscores or hyphens and a 10–128 character password.",
          );
        if (action === "register") {
          const salt = randomBytes(16).toString("hex");
          user = {
            name,
            goal: 5,
            salt,
            password: (await hash(password, salt, 64)).toString("hex"),
          };
          await users.insertOne(user);
        } else {
          user = await users.findOne({ name });
          const test = await hash(password, user?.salt || "missing-user", 64);
          if (
            !user ||
            !timingSafeEqual(test, Buffer.from(user.password, "hex"))
          )
            fail("Check your username and password.", 401);
        }
      }
      const token = randomBytes(32).toString("hex");
      const expires = user.expires || new Date(Date.now() + 604800000);
      await sessions.deleteOne({ _id: req.sessionKey });
      await sessions.insertOne({
        _id: digest(token),
        owner: user._id,
        expires,
      });
      res.cookie("sid", token, { ...cookie, expires }).json(publicUser(user));
    },
  );
  app.use("/api", (req, res, next) =>
    req.user ? next() : res.status(401).json({ error: "Sign in again." }),
  );
  app.post("/api/logout", async (req, res) => {
    await sessions.deleteOne({ _id: req.sessionKey });
    res.clearCookie("sid", cookie).sendStatus(204);
  });
  app.patch("/api/goal", async (req, res) => {
    const goal = req.body?.goal;
    if (!Number.isInteger(goal) || goal < 1 || goal > 100)
      fail("Choose a weekly goal from 1 to 100.");
    await users.updateOne({ _id: req.user._id }, { $set: { goal } });
    res.json({ goal });
  });
}

import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { fixture } from "./fixture.js";
test("library API", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const api = await account(f.app),
    path = "/api/links";
  const link = {
    title: "  React ",
    topic: "Frontend",
    status: "Queue",
    url: "https://react.dev",
  };
  await t.test("rejects invalid data without writes", async () => {
    for (const change of [
      { title: { trim: 1 } },
      { title: " " },
      { topic: "x".repeat(33) },
      { url: "javascript:alert(1)" },
      { status: "Done" },
      { url: 42 },
      { url: "https://demo:fake@example.org/" },
      { url: "https://example.org/" + "x".repeat(2048) },
      { title: "x".repeat(121) },
    ]) {
      await api
        .post(path)
        .send({ ...link, ...change })
        .expect(400);
    }
    await api.post(path).type("json").send("{").expect(400);
    await api.delete(path + "/bad").expect(400);
    assert.equal(await f.db.collection("resources").countDocuments(), 0);
  });
  await t.test("payload limit and unknown endpoints return JSON", async () => {
    await api
      .post(path)
      .send({ ...link, title: "x".repeat(17000) })
      .expect(413)
      .expect("Content-Type", /json/);
    await api.get("/api/unknown").expect(404, { error: "Unknown endpoint." });
    assert.equal(await f.db.collection("resources").countDocuments(), 0);
  });
  await t.test("canonical duplicates race safely", async () => {
    const results = await Promise.all(
      [link, { ...link, url: link.url + "/" }].map((x) =>
        api.post(path).send(x),
      ),
    );
    assert.deepEqual(results.map((x) => x.status).sort(), [201, 409]);
  });
  await t.test("read, update, delete and stale requests", async () => {
    const {
      body: [record],
    } = await api.get(path).expect(200);
    assert.equal(record.title, "React");
    const url = path + "/" + record._id;
    await api
      .put(url)
      .send({ ...link, status: "Finished" })
      .expect(200);
    assert.equal(
      (await f.db.collection("resources").findOne()).status,
      "Finished",
    );
    await api.delete(url).expect(204);
    await api.delete(url).expect(404);
    await api.put(url).send(link).expect(404);
    await api.get(path).expect(200, []);
  });
});

import { samples } from "./test/resources.js";
import { addMany } from "./storage.js";
test("import preserves edits and skips existing URLs", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  await account(f.app);
  const user = await f.db.collection("users").findOne({});
  assert.equal(await addMany(f.db.collection("resources"), user, samples), 9);
  const links = f.db.collection("resources");
  const filter = { url: samples[0].url };
  await links.updateOne(filter, {
    $set: { title: "My edit", status: "Queue" },
  });
  assert.equal(await addMany(f.db.collection("resources"), user, samples), 0);
  assert.equal(await links.countDocuments(), 9);
  const item = await links.findOne(filter);
  assert.equal(item.title, "My edit");
  assert.equal(item.status, "Queue");
});

test("conflicting edits leave both documents unchanged", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const api = await account(f.app);
  const path = "/api/links";
  const a = await api.post(path).send(samples[0]).expect(201);
  const b = await api.post(path).send(samples[1]).expect(201);
  const before = await api.get(path).expect(200);
  await api
    .put(path + "/" + b.body._id)
    .send({ ...samples[1], url: a.body.url, title: "Discard this edit" })
    .expect(409);
  const after = await api.get(path).expect(200);
  assert.deepEqual(after.body, before.body);
});

test("title and topic limits apply after trimming", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const api = await account(f.app);
  const path = "/api/links";
  const title = "a".repeat(120),
    topic = "b".repeat(32);
  const row = {
    ...samples[0],
    title: " " + title + " ",
    topic: " " + topic + " ",
  };
  const { body } = await api.post(path).send(row).expect(201);
  assert.equal(body.title, title);
  assert.equal(body.topic, topic);
  for (const extra of [{ title: title + "a" }, { topic: topic + "b" }]) {
    await api
      .post(path)
      .send({ ...row, url: samples[1].url, ...extra })
      .expect(400);
  }
  assert.equal(await f.db.collection("resources").countDocuments(), 1);
});

test("partial PUT cannot remove fields and repeat PUT succeeds", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const api = await account(f.app);
  const path = "/api/links";
  const { body } = await api.post(path).send(samples[1]).expect(201);
  const target = path + "/" + body._id;
  await api.put(target).send({ status: "Finished" }).expect(400);
  await api.get(path).expect(200, [body]);
  const updated = { ...samples[1], status: "Finished" };
  for (let i = 0; i < 2; i++) await api.put(target).send(updated).expect(200);
  const { body: rows } = await api.get(path).expect(200);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]._id, body._id);
  assert.equal(rows[0].status, "Finished");
});
async function account(app, name = "reader") {
  const api = request.agent(app).set("X-Folio", "1");
  await api
    .post("/api/auth/register")
    .send({ name, password: "test-example-123" })
    .expect(200);
  return api;
}
test("sessions, ownership, patch, logout and login", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const a = await account(f.app),
    b = await account(f.app, "second");
  await request(f.app).get("/api/links").expect(401);
  const path = "/api/links";
  const { body } = await a.post(path).send(samples[1]).expect(201);
  const target = path + "/" + body._id;
  await b.get(path).expect(200, []);
  await b.get("/api/export").expect(200, []);
  await b.delete(target).expect(404);
  await b.patch(target).send({ favorite: true }).expect(404);
  await b.post(path).send(samples[1]).expect(201);
  await a.patch(target).send({ owner: "invalid" }).expect(400);
  await a
    .patch(target)
    .send({ favorite: true, notes: "orchid", status: "Finished" })
    .expect(200);
  const { body: result } = await a
    .get(path + "?favorite=1&q=ORCHID")
    .expect(200);
  assert.equal(result[0].title, body.title);
  assert.equal((await a.get("/api/stats")).body.counts.Finished, 1);
  await a.patch("/api/goal").send({ goal: 8 }).expect(200);
  await a.post("/api/logout").expect(204);
  await a.get(path).expect(401);
  await a
    .post("/api/auth/login")
    .send({ name: "reader", password: "incorrect-pass" })
    .expect(401);
  const login = await a
    .post("/api/auth/login")
    .send({ name: "reader", password: "test-example-123" })
    .expect(200);
  assert.equal(login.body.goal, 8);
});
test("normalized links, literal search, pagination and backup", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const a = await account(f.app),
    path = "/api/links";
  await a.post("/api/samples").expect(404);
  await a.post("/api/import").send(samples).expect(200, { added: 9 });
  await a
    .post(path)
    .send({ ...samples[0], url: "https://youtu.be/aircAruvnKk?t=2" })
    .expect(409);
  await a
    .post(path)
    .send({ ...samples[1], url: samples[1].url + "?utm_source=test" })
    .expect(409);
  await a
    .post(path)
    .send({ ...samples[1], url: "https://example.org", title: "[abc]" })
    .expect(201);
  await a
    .get(path + "?page=2")
    .expect("X-Total", "10")
    .expect((r) => assert.equal(r.body.length, 1));
  await a.get(path + "?q=%5B").expect("X-Total", "1");
  const rows = (await a.get("/api/export")).body;
  const b = await account(f.app, "other");
  await b
    .post("/api/import")
    .send([...rows, {}])
    .expect(400);
  await b.get(path).expect(200, []);
  await b.post("/api/import").send(rows).expect(200, { added: 10 });
  await b.post("/api/import").send(rows).expect(200, { added: 0 });
});
test("registration starts empty and temporary sign-in is disabled", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  await request(f.app).post("/api/auth/demo").set("X-Folio", "1").expect(404);
  assert.equal(await f.db.collection("users").countDocuments(), 0);
  const a = await account(f.app);
  await a.get("/api/links").expect(200, []);
  await a.get("/api/export").expect(200, []);
});

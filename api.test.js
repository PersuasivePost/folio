import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { fixture } from "./fixture.js";
test("library API", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const api = request(f.app),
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
    assert.equal(await f.db.collection("links").countDocuments(), 0);
  });
  await t.test("payload limit and unknown endpoints return JSON", async () => {
    await api
      .post(path)
      .send({ ...link, title: "x".repeat(17000) })
      .expect(413)
      .expect("Content-Type", /json/);
    await api.get("/api/unknown").expect(404, { error: "Unknown endpoint." });
    assert.equal(await f.db.collection("links").countDocuments(), 0);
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
    assert.equal((await f.db.collection("links").findOne()).status, "Finished");
    await api.delete(url).expect(204);
    await api.delete(url).expect(404);
    await api.put(url).send(link).expect(404);
    await api.get(path).expect(200, []);
  });
});

import { seed, samples } from "./samples.js";
test("seeding preserves edits and skips existing URLs", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  assert.equal(await seed(f.db), 9);
  const links = f.db.collection("links");
  const filter = { url: samples[0].url };
  await links.updateOne(filter, {
    $set: { title: "My edit", status: "Queue" },
  });
  assert.equal(await seed(f.db), 0);
  assert.equal(await links.countDocuments(), 9);
  const item = await links.findOne(filter);
  assert.equal(item.title, "My edit");
  assert.equal(item.status, "Queue");
});

test("conflicting edits leave both documents unchanged", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const api = request(f.app);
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
  const api = request(f.app);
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
  assert.equal(await f.db.collection("links").countDocuments(), 1);
});

test("partial PUT cannot remove fields and repeat PUT succeeds", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const api = request(f.app);
  const path = "/api/links";
  const { body } = await api.post(path).send(samples[1]).expect(201);
  const target = path + "/" + body._id;
  await api.put(target).send({ status: "Finished" }).expect(400);
  await api.get(path).expect(200, [body]);
  const updated = { ...samples[1], status: "Finished" };
  for (let i = 0; i < 2; i++)
    await api
      .put(target)
      .send(updated)
      .expect(200, { ...updated, _id: body._id });
  await api.get(path).expect(200, [{ ...updated, _id: body._id }]);
});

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

import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { createApp } from "./api.js";
export async function fixture() {
  const mongo = await MongoMemoryServer.create({
    binary: { version: "8.0.12" },
  });
  const client = await MongoClient.connect(mongo.getUri());
  const db = client.db("test");
  return {
    db,
    app: await createApp(db),
    async close() {
      await client.close();
      await mongo.stop();
    },
  };
}

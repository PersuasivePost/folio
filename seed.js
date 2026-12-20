import "dotenv/config";
import { MongoClient } from "mongodb";
import { setup, addMany } from "./storage.js";
import { samples } from "./samples.js";
const client = new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/folio",
);
try {
  const { users, links } = await setup(client.db());
  const user = await users.findOne({
    name: process.argv[2]?.toLowerCase() || "",
  });
  if (!user) throw Error("Register first, then run npm run seed -- username");
  console.log("Added", await addMany(links, user, samples));
} finally {
  await client.close();
}

import { MongoClient } from "mongodb";
import { seed } from "./samples.js";
const client = new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/folio",
  { serverSelectionTimeoutMS: 5000 },
);
try {
  const count = await seed(client.db());
  console.log("Sample links added:", count);
} catch (error) {
  console.error(
    "Seeding failed. Check MongoDB connectivity and URL uniqueness.",
    error.name,
  );
  process.exitCode = 1;
} finally {
  await client.close();
}

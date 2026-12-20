import "dotenv/config";
import { MongoClient } from "mongodb";
import { createApp } from "./api.js";
const client = new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/folio",
  { serverSelectionTimeoutMS: 5000 },
);
try {
  await client.connect();
  const app = await createApp(client.db());
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, process.env.HOST || "127.0.0.1", () =>
    console.log("http://127.0.0.1:" + port),
  );
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => server.close(() => client.close()));
} catch (error) {
  console.error("Check MongoDB connection and unique URL index.", error.name);
  await client.close();
  process.exitCode = 1;
}

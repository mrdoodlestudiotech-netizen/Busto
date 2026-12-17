// Copies every collection (documents + indexes) from the OLD cluster to the NEW cluster.
// Run from the backend folder:  node migrate.mjs
// Reads OLD_URI and NEW_URI from environment variables (or backend/.env.migrate).
import "dotenv/config";
import { MongoClient } from "mongodb";

const OLD_URI = process.env.OLD_URI;
const NEW_URI = process.env.NEW_URI;
const DB_NAME = "busto";

if (!OLD_URI || !NEW_URI) {
  console.error("Set OLD_URI and NEW_URI first (see instructions).");
  process.exit(1);
}

const oldClient = new MongoClient(OLD_URI);
const newClient = new MongoClient(NEW_URI);

try {
  await oldClient.connect();
  await newClient.connect();
  const src = oldClient.db(DB_NAME);
  const dst = newClient.db(DB_NAME);

  const collections = await src.listCollections({}, { nameOnly: true }).toArray();
  console.log(`Found ${collections.length} collections in old DB.`);

  for (const { name } of collections) {
    if (name.startsWith("system.")) continue;
    const from = src.collection(name);
    const to = dst.collection(name);

    // 1. documents (in batches of 500)
    let copied = 0;
    let batch = [];
    for await (const doc of from.find({})) {
      batch.push(doc);
      if (batch.length === 500) {
        await to.insertMany(batch, { ordered: false }).catch(logDup);
        copied += batch.length;
        batch = [];
      }
    }
    if (batch.length) {
      await to.insertMany(batch, { ordered: false }).catch(logDup);
      copied += batch.length;
    }

    // 2. indexes (unique, TTL etc.)
    const indexes = (await from.indexes()).filter((i) => i.name !== "_id_");
    for (const idx of indexes) {
      const { key, v, ns, ...options } = idx;
      try {
        await to.createIndex(key, options);
      } catch (e) {
        console.warn(`  index ${idx.name} skipped: ${e.message}`);
      }
    }

    console.log(`${name}: ${copied} documents, ${indexes.length} indexes copied`);
  }

  console.log("Done.");
} catch (e) {
  console.error("Migration failed:", e.message);
  process.exitCode = 1;
} finally {
  await oldClient.close();
  await newClient.close();
}

function logDup(e) {
  // Already-existing _id values are skipped, so the script is safe to re-run.
  if (e.code !== 11000 && !e.writeErrors) throw e;
}

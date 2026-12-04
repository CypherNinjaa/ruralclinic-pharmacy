import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

const COLLECTIONS = [
  "prescriptions",
  "records",
  "inventory",
  "alerts",
  "activities",
  "users",
  "sessions",
  "push_subscriptions",
  "settings",
  "reset_requests",
];

const DEFAULT_DB_FILE =
  process.env.DB_FILE ||
  join(dirname(fileURLToPath(import.meta.url)), "data", "pharmacy.db");

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017";
const MONGO_DB = process.env.MONGO_DB || "ruralclinic_pharmacy";
const DB_DRIVER = (process.env.DB_DRIVER || "auto").toLowerCase();

let mode = "sqlite";
let sqliteDb = null;
let mongoClient = null;
let mongoDb = null;
let dbTarget = DEFAULT_DB_FILE;
let initPromise = null;

function initSqlite() {
  mkdirSync(dirname(DEFAULT_DB_FILE), { recursive: true });
  sqliteDb = new DatabaseSync(DEFAULT_DB_FILE);
  sqliteDb.exec("PRAGMA journal_mode = WAL");
  for (const name of COLLECTIONS) {
    sqliteDb.exec(
      `CREATE TABLE IF NOT EXISTS ${name} (id TEXT PRIMARY KEY, doc TEXT NOT NULL)`,
    );
  }
  mode = "sqlite";
  dbTarget = DEFAULT_DB_FILE;
}

export async function initDb() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (DB_DRIVER !== "sqlite") {
      try {
        const client = new MongoClient(MONGO_URI, {
          serverSelectionTimeoutMS: 3000,
          connectTimeoutMS: 3000,
        });
        await client.connect();
        const db = client.db(MONGO_DB);
        await db.command({ ping: 1 });

        mongoClient = client;
        mongoDb = db;
        mode = "mongodb";
        dbTarget = `${MONGO_URI}/${MONGO_DB}`;

        await Promise.all([
          db.collection("inventory").createIndex({ name: 1 }),
          db.collection("alerts").createIndex({ resolved: 1, createdAt: -1 }),
          db.collection("activities").createIndex({ createdAt: -1 }),
          db.collection("prescriptions").createIndex({ status: 1, createdAt: -1 }),
          db.collection("users").createIndex({ username: 1 }),
          db.collection("users").createIndex({ patientId: 1 }),
          db.collection("sessions").createIndex({ expiresAt: 1 }),
          db.collection("push_subscriptions").createIndex({ role: 1 }),
          db.collection("reset_requests").createIndex({ status: 1, createdAt: -1 }),
        ]);

        console.log(`Connected to MongoDB: ${dbTarget}`);
        return getDbInfo();
      } catch (err) {
        if (DB_DRIVER === "mongodb") {
          throw new Error(`MongoDB connection failed: ${err.message}`);
        }
        console.warn(
          `MongoDB unavailable (${err.message}); falling back to SQLite (${DEFAULT_DB_FILE}).`,
        );
      }
    }

    initSqlite();
    console.log(`Connected to SQLite: ${dbTarget}`);
    return getDbInfo();
  })();

  return initPromise;
}

export function getDbInfo() {
  return {
    db: mode,
    connected: Boolean(mongoDb || sqliteDb),
    target: dbTarget,
  };
}

export async function closeDb() {
  if (mongoClient) {
    await mongoClient.close().catch(() => {});
    mongoClient = null;
    mongoDb = null;
  }
  if (sqliteDb) {
    try {
      sqliteDb.close();
    } catch {
      // ignore close errors
    }
    sqliteDb = null;
  }
  initPromise = null;
}

function sqliteStatements(name) {
  const statements = {};
  const ensure = () => {
    if (!sqliteDb) throw new Error("Database not initialized.");
    if (!statements.ready) {
      statements.get = sqliteDb.prepare(`SELECT doc FROM ${name} WHERE id = ?`);
      statements.all = sqliteDb.prepare(
        `SELECT doc FROM ${name} ORDER BY rowid DESC`,
      );
      statements.put = sqliteDb.prepare(
        `INSERT INTO ${name} (id, doc) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET doc = excluded.doc`,
      );
      statements.count = sqliteDb.prepare(
        `SELECT COUNT(*) AS n FROM ${name}`,
      );
      statements.del = sqliteDb.prepare(`DELETE FROM ${name} WHERE id = ?`);
      statements.ready = true;
    }
    return statements;
  };
  return ensure;
}

function collection(name) {
  const getSqlite = sqliteStatements(name);

  return {
    async get(id) {
      await initDb();
      const key = String(id);
      if (mode === "mongodb") {
        return mongoDb.collection(name).findOne({ _id: key });
      }
      const row = getSqlite().get.get(key);
      return row ? JSON.parse(row.doc) : null;
    },

    async all() {
      await initDb();
      if (mode === "mongodb") {
        return mongoDb
          .collection(name)
          .find({})
          .sort({ createdAt: -1, _id: -1 })
          .toArray();
      }
      return getSqlite()
        .all.all()
        .map((r) => JSON.parse(r.doc));
    },

    async save(id, doc) {
      await initDb();
      const key = String(id);
      const payload = { ...doc, _id: key };
      if (mode === "mongodb") {
        await mongoDb
          .collection(name)
          .replaceOne({ _id: key }, payload, { upsert: true });
        return payload;
      }
      getSqlite().put.run(key, JSON.stringify(payload));
      return payload;
    },

    async count() {
      await initDb();
      if (mode === "mongodb") {
        return mongoDb.collection(name).countDocuments();
      }
      return getSqlite().count.get().n;
    },

    async remove(id) {
      await initDb();
      const key = String(id);
      if (mode === "mongodb") {
        const res = await mongoDb.collection(name).deleteOne({ _id: key });
        return res.deletedCount > 0;
      }
      const res = getSqlite().del.run(key);
      return res.changes > 0;
    },
  };
}

export const Prescriptions = collection("prescriptions");
export const Records = collection("records");
export const Inventory = collection("inventory");
export const Alerts = collection("alerts");
export const Activities = collection("activities");
export const Users = collection("users");
export const Sessions = collection("sessions");
export const PushSubscriptions = collection("push_subscriptions");
export const Settings = collection("settings");
export const ResetRequests = collection("reset_requests");
export const newId = () => randomUUID().replace(/-/g, "").slice(0, 24);

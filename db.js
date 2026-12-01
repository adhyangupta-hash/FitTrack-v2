// ============================================================
// db.js - The database layer of FitTrack
// ============================================================
// This file has ONE job: connect to the database, make sure the tables
// exist, and offer small, clearly named helper functions to server.js.
//
// WHICH DATABASE?
// We use the "@libsql/client" library, which speaks SQLite. It can open
// two kinds of database with exactly the same code:
//   1. On your own computer: the file fittrack.db next to this file.
//   2. On the live website: a Turso cloud database (Turso is hosted
//      SQLite). This matters because the free Render server forgets
//      every file it wrote whenever it restarts or goes to sleep - a
//      database file there would lose all accounts. Turso keeps them.
// Which one is used depends on the TURSO_DATABASE_URL setting: if it is
// set we use Turso, otherwise the local file.
//
// ASYNC
// Talking to a database on the internet takes time, so every helper
// below is "async": it returns a Promise, and server.js uses "await" to
// wait for the answer without freezing the whole server.
// ============================================================

const { createClient } = require("@libsql/client");
const path = require("path");

const LOCAL_FILE = path.join(__dirname, "fittrack.db");

const db = createClient(
  process.env.TURSO_DATABASE_URL
    ? { url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN }
    : { url: "file:" + LOCAL_FILE }
);

// Tell the user (in the Terminal) which database is in use.
function describeDatabase() {
  return process.env.TURSO_DATABASE_URL ? "Turso cloud database" : "local file fittrack.db";
}

// ------------------------------------------------------------
// CREATE THE TABLES
// ------------------------------------------------------------
// "IF NOT EXISTS" means this is safe to run on every single start:
// the first run builds the tables, later runs quietly do nothing.
//
// Table 1 - users (one row per account). Column notes for the viva:
//   id            - INTEGER PRIMARY KEY AUTOINCREMENT gives every user a
//                   unique number automatically (1, 2, 3, ...).
//   email         - marked UNIQUE, so the database itself refuses to store
//                   the same email twice - a safety net behind our own check.
//   password_hash - we store the SCRAMBLED password, never the real one.
//   plan          - "trial", "pro" or "elite" (the demo subscription).
//   trial_ends_at - the date the 7-day free trial runs out, stored as text.
//   created_at    - when the account was made.
//
// Table 2 - user_data (one row per account). Holds everything the user
// logs in the app - workouts, nutrition, goals, saved videos, settings -
// as one JSON text, so it follows them to any phone or laptop.
//   user_id    - which account it belongs to (links to users.id)
//   data       - the JSON text
//   updated_at - when it was last saved, used to spot the newest copy
// ------------------------------------------------------------
async function setupDatabase() {
  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        name          TEXT    NOT NULL,
        email         TEXT    NOT NULL UNIQUE,
        password_hash TEXT    NOT NULL,
        plan          TEXT    NOT NULL DEFAULT 'trial',
        trial_ends_at TEXT,
        created_at    TEXT    NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_data (
        user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data       TEXT    NOT NULL,
        updated_at TEXT    NOT NULL
      )`,
    ],
    "write"
  );
}

// ------------------------------------------------------------
// HELPER: turn one result row into a plain JavaScript object
// ------------------------------------------------------------
// The library gives back rows plus a separate list of column names;
// this pairs them up into { id: 1, name: "...", ... }.
function firstRow(result) {
  if (result.rows.length === 0) return undefined;
  const row = result.rows[0];
  return Object.fromEntries(result.columns.map((column, i) => [column, row[i]]));
}

// ------------------------------------------------------------
// HELPER FUNCTIONS FOR server.js
// ------------------------------------------------------------
// Every query uses "?" placeholders rather than gluing strings together.
// The "?" is filled in safely by the library, which is what protects us
// from SQL injection attacks. (Good viva point!)
// ------------------------------------------------------------

// Look up one user by their email address (undefined if there is none).
async function findUserByEmail(email) {
  return firstRow(await db.execute({ sql: "SELECT * FROM users WHERE email = ?", args: [email] }));
}

// Look up one user by their id number.
async function findUserById(id) {
  return firstRow(await db.execute({ sql: "SELECT * FROM users WHERE id = ?", args: [id] }));
}

// Insert a brand new user and return the full row we just created.
// lastInsertRowid is the id the database generated for the new row.
async function createUser({ name, email, passwordHash, plan, trialEndsAt }) {
  const result = await db.execute({
    sql: `INSERT INTO users (name, email, password_hash, plan, trial_ends_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [name, email, passwordHash, plan, trialEndsAt, new Date().toISOString()],
  });
  return findUserById(Number(result.lastInsertRowid));
}

// Count how many accounts exist (used only for the startup message).
async function countUsers() {
  return Number(firstRow(await db.execute("SELECT COUNT(*) AS total FROM users")).total);
}

// Fetch a user's saved app data: { data: "<json text>", updated_at } or undefined.
async function getUserData(userId) {
  return firstRow(await db.execute({
    sql: "SELECT data, updated_at FROM user_data WHERE user_id = ?",
    args: [userId],
  }));
}

// Save (insert or replace) a user's app data.
// "ON CONFLICT ... DO UPDATE" means: if this user already has a row,
// update it instead of failing - an "upsert".
async function saveUserData(userId, json, updatedAt) {
  await db.execute({
    sql: `INSERT INTO user_data (user_id, data, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    args: [userId, json, updatedAt],
  });
}

module.exports = {
  db,
  describeDatabase,
  setupDatabase,
  findUserByEmail,
  findUserById,
  createUser,
  countUsers,
  getUserData,
  saveUserData,
};

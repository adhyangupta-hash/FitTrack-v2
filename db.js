// ============================================================
// db.js - The database layer of FitTrack
// ============================================================
// This file has ONE job: open the SQLite database file, make sure
// the "users" table exists, and hand the connection back to server.js.
//
// We use the "better-sqlite3" library. It is SYNCHRONOUS, which means
// db.prepare(...).run(...) gives us the answer immediately instead of
// making us write callbacks or promises. For a small school project this
// keeps the code far easier to read and to explain.
// ============================================================

const Database = require("better-sqlite3");
const path = require("path");

// Build an absolute path to the database file so it is always created
// next to this file, no matter which folder we run "npm start" from.
// __dirname is a built-in Node variable meaning "the folder this file lives in".
const DB_FILE = path.join(__dirname, "fittrack.db");

// Opening the file creates it automatically if it does not exist yet.
// So the very first "npm start" produces fittrack.db by itself.
const db = new Database(DB_FILE);

// ------------------------------------------------------------
// CREATE THE TABLE
// ------------------------------------------------------------
// "IF NOT EXISTS" means this line is safe to run on every single start:
// the first run builds the table, later runs quietly do nothing.
//
// Column notes for the viva:
//   id            - INTEGER PRIMARY KEY AUTOINCREMENT gives every user a
//                   unique number automatically (1, 2, 3, ...).
//   email         - marked UNIQUE, so SQLite itself refuses to store the
//                   same email twice. This is our safety net against
//                   duplicate accounts even if the JavaScript check fails.
//   password_hash - we store the SCRAMBLED password, never the real one.
//   plan          - "trial", "pro" or "elite" (the demo subscription).
//   trial_ends_at - the date the 7-day free trial runs out, stored as text.
//   created_at    - when the account was made.
// ------------------------------------------------------------
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL,
    email         TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    plan          TEXT    NOT NULL DEFAULT 'trial',
    trial_ends_at TEXT,
    created_at    TEXT    NOT NULL
  )
`);

// ------------------------------------------------------------
// HELPER FUNCTIONS
// ------------------------------------------------------------
// Instead of writing raw SQL all over server.js, we wrap each query in a
// small, clearly named function. server.js then reads almost like English:
//   findUserByEmail("a@b.com")  instead of  db.prepare("SELECT ...").get(...)
//
// Every query below uses "?" placeholders rather than gluing strings
// together. The "?" is filled in safely by the library, which is what
// protects us from SQL injection attacks. (Good viva point!)
// ------------------------------------------------------------

// Look up one user by their email address.
// .get() returns the matching row as an object, or undefined if there is none.
function findUserByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
}

// Look up one user by their id number.
function findUserById(id) {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
}

// Insert a brand new user and return the full row we just created.
// .run() returns information about the insert, including
// lastInsertRowid - the "id" SQLite generated for this new row.
function createUser({ name, email, passwordHash, plan, trialEndsAt }) {
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, plan, trial_ends_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name, email, passwordHash, plan, trialEndsAt, new Date().toISOString());

  return findUserById(result.lastInsertRowid);
}

// Count how many accounts exist (used only for the startup message).
function countUsers() {
  return db.prepare("SELECT COUNT(*) AS total FROM users").get().total;
}

// Make these available to any file that writes: require("./db")
module.exports = {
  db,
  findUserByEmail,
  findUserById,
  createUser,
  countUsers,
};

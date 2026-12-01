// ============================================================
// server.js - The FitTrack web server
// ============================================================
// What this file does, in order:
//   1. Serves every file inside /public (the website itself).
//   2. Offers API routes so the website can sign users up, log them in,
//      ask who is logged in, log them out, save/load their app data and
//      ask the AI Coach.
//   3. Protects the private routes with a JWT check, and limits how often
//      people can try to log in, sign up or ask the coach.
//
// Run it with:  npm start      then open  http://localhost:3001
// ============================================================

// ------------------------------------------------------------
// LOAD SETTINGS FROM .env (if the file exists)
// ------------------------------------------------------------
// .env holds private settings such as the AI API key. It is never
// committed to GitHub. process.loadEnvFile() is built into Node.js
// (version 20.12 and newer) and copies each NAME=value line into
// process.env. On Render there is no .env file - the same values are
// entered in the dashboard - so a missing file is simply skipped.
try {
  process.loadEnvFile();
} catch (err) {
  // No .env file: that's fine.
}

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

// Our own database helpers from db.js
const {
  describeDatabase,
  setupDatabase,
  findUserByEmail,
  findUserById,
  createUser,
  countUsers,
  getUserData,
  saveUserData,
} = require("./db");

// The AI Coach helper (see coach.js) and the rate limiter (see rateLimit.js)
const { askCoach, getProvider } = require("./coach");
const { createLimiter, waitText } = require("./rateLimit");

const app = express();

// The port the website will be served on.
// "process.env.PORT" lets you pick a different one without editing this
// file, e.g.  PORT=4000 npm start. Render sets PORT for us automatically.
// FitTrack-v2 uses 3001 so it can run at the same time as the original
// FitTrack (which uses 3000) without the two clashing.
const PORT = process.env.PORT || 3001;

// On Render, visitors reach us through Render's own "proxy" server, so
// every request would look as if it came from Render. "trust proxy" tells
// Express to read the visitor's real address from the X-Forwarded-For
// header instead. (Render sets RENDER=true automatically.) We only do
// this on Render, because on your own computer there is no proxy and the
// header could be faked to dodge the login limits.
if (process.env.RENDER) app.set("trust proxy", 1);

// ------------------------------------------------------------
// THE JWT SECRET
// ------------------------------------------------------------
// A JWT (JSON Web Token) is a signed string that proves "this person
// already logged in". The secret is the key used to sign it. If someone
// edits a token by hand, the signature no longer matches and
// jwt.verify() throws an error, so fake tokens are rejected.
//
// The secret must stay SECRET: anyone who knows it could sign their own
// token for any account. That is why it is NOT written in this file
// (which is public on GitHub). Instead:
//   - On the live site, it comes from the JWT_SECRET setting on Render.
//   - On your own computer, a long random secret is created the first
//     time the server starts and kept in the file .jwt-secret (which is
//     in .gitignore, so it never reaches GitHub).
// ------------------------------------------------------------
function loadJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;

  if (process.env.RENDER) {
    // Refuse to run the live site without a proper secret.
    console.error("JWT_SECRET is not set. Add it under Render -> Environment, then redeploy.");
    process.exit(1);
  }

  const secretFile = path.join(__dirname, ".jwt-secret");
  try {
    return fs.readFileSync(secretFile, "utf8").trim();
  } catch (err) {
    // First run: make a new 96-character random secret and remember it,
    // so people stay logged in when the server restarts.
    const secret = crypto.randomBytes(48).toString("hex");
    fs.writeFileSync(secretFile, secret + "\n", { mode: 0o600 });
    return secret;
  }
}
const JWT_SECRET = loadJwtSecret();
const TOKEN_LIFETIME = "7d"; // the token stops working after 7 days

// ------------------------------------------------------------
// RATE LIMITS (see rateLimit.js)
// ------------------------------------------------------------
// Wrong passwords: 5 per email per 15 minutes from one address, and 30
// in total from one address (stops someone trying many emails).
const loginFailuresPerEmail = createLimiter({ max: 5, windowMs: 15 * 60 * 1000 });
const loginFailuresPerIp = createLimiter({ max: 30, windowMs: 15 * 60 * 1000 });
// New accounts: 5 per address per hour.
const signupsPerIp = createLimiter({ max: 5, windowMs: 60 * 60 * 1000 });
// AI Coach: 20 questions per account every 10 minutes.
const coachQuestions = createLimiter({ max: 20, windowMs: 10 * 60 * 1000 });

// Send a "429 Too Many Requests" reply with a friendly wait time.
function tooMany(res, seconds, what) {
  res.set("Retry-After", String(seconds));
  return res.status(429).json({ error: `Too many ${what}. Please wait ${waitText(seconds)} and try again.` });
}

// ------------------------------------------------------------
// MIDDLEWARE (code that runs before our routes)
// ------------------------------------------------------------

// Lets us read JSON that the browser sends us, as req.body.
// The limit is raised to 1 MB because a user's saved app data (every
// workout they have ever logged) can grow larger than the default 100 KB.
app.use(express.json({ limit: "1mb" }));

// Serve the front-end. Any file in /public becomes reachable by URL,
// e.g. public/css/auth.css is available at http://localhost:3001/css/auth.css
app.use(express.static(path.join(__dirname, "public")));

// ------------------------------------------------------------
// SMALL HELPERS
// ------------------------------------------------------------

// A very simple email format check: something @ something . something
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The three demo subscription plans the sign-up page offers.
const VALID_PLANS = ["trial", "pro", "elite"];

// Build the object we are happy to send back to the browser.
// Notice password_hash is deliberately NOT included - the browser must
// never see it, not even in its scrambled form.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    plan: user.plan,
    trialEndsAt: user.trial_ends_at,
    createdAt: user.created_at,
  };
}

// Create the signed token for a user. We only put the id inside it;
// everything else is looked up fresh from the database when needed.
function makeToken(user) {
  return jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: TOKEN_LIFETIME });
}

// Express 4 does not notice errors thrown inside "async" route functions,
// so a database problem would leave the browser waiting forever. Wrapping
// each async route with this passes any error on to the error handler at
// the bottom of this file, which replies with a clean 500 message.
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ------------------------------------------------------------
// AUTH MIDDLEWARE - the guard on protected routes
// ------------------------------------------------------------
// The browser sends the token in a header that looks like:
//     Authorization: Bearer eyJhbGciOi...
// We chop off the word "Bearer ", verify the signature, and if it is
// genuine we attach the user's id to req.userId and call next() to let
// the real route run. Otherwise we stop here with 401 Unauthorized.
// ------------------------------------------------------------
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "You are not logged in." });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET); // throws if fake or expired
    req.userId = payload.id;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Your session has expired. Please log in again." });
  }
}

// ============================================================
// ROUTE 0: GET /api/health  - "are you awake?"
// ============================================================
// A tiny, cheap route that just says OK. The keep-awake job on GitHub
// (see .github/workflows/keep-awake.yml) visits it every 10 minutes so the
// free Render server never falls asleep.
app.get("/api/health", (req, res) => {
  res.status(200).json({ ok: true, time: new Date().toISOString() });
});

// ============================================================
// ROUTE 1: POST /api/signup  - create a new account
// ============================================================
app.post("/api/signup", asyncRoute(async (req, res) => {
  // Limit how many accounts one address can create.
  const wait = signupsPerIp.retryAfter(req.ip);
  if (wait) return tooMany(res, wait, "new accounts from this connection");

  // Pull the four fields out of the JSON the browser sent.
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const plan = VALID_PLANS.includes(req.body.plan) ? req.body.plan : "trial";

  // --- Validation. We check on the server as well as in the browser,
  // --- because anyone can bypass the browser checks with a tool like curl.
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email and password are all required." });
  }
  if (name.length > 80) {
    return res.status(400).json({ error: "Please use a shorter name." });
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 200) {
    return res.status(400).json({ error: "That does not look like a valid email address." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters long." });
  }
  if (password.length > 72) {
    // bcrypt only looks at the first 72 characters of a password.
    return res.status(400).json({ error: "Password must be 72 characters or fewer." });
  }

  // --- Reject an email that is already registered.
  // 409 Conflict is the correct status code for "this already exists".
  if (await findUserByEmail(email)) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  // --- Hash the password.
  // bcrypt turns "mypassword123" into something like "$2a$10$N9qo8uLO...".
  // The 10 is the "salt rounds" - how much work bcrypt does. Higher is
  // slower and therefore harder for an attacker to guess passwords.
  // Hashing is ONE-WAY: there is no function to turn the hash back into
  // the password. That is exactly why we store the hash and not the password:
  // if this database leaked, the real passwords would still be safe.
  const passwordHash = await bcrypt.hash(password, 10);

  // --- Everyone gets a 7-day free trial date stamped on their account.
  const trialEnds = new Date();
  trialEnds.setDate(trialEnds.getDate() + 7);

  const user = await createUser({
    name,
    email,
    passwordHash,
    plan,
    trialEndsAt: trialEnds.toISOString(),
  });
  signupsPerIp.hit(req.ip);

  // 201 Created is the correct status for "a new thing was made".
  res.status(201).json({ token: makeToken(user), user: publicUser(user) });
}));

// ============================================================
// ROUTE 2: POST /api/login  - check an existing account
// ============================================================
app.post("/api/login", asyncRoute(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are both required." });
  }

  // --- Stop password guessing: after too many wrong passwords, refuse to
  // even check for a while. Two limits: per email (protects one account)
  // and per address (stops someone trying lots of different emails).
  const emailKey = `${req.ip}|${email}`;
  const wait = Math.max(loginFailuresPerEmail.retryAfter(emailKey), loginFailuresPerIp.retryAfter(req.ip));
  if (wait) return tooMany(res, wait, "login attempts");

  const user = await findUserByEmail(email);

  // bcrypt.compare re-hashes the password the user just typed and
  // compares it with the stored hash. It gives back true or false.
  //
  // Notice we give the SAME message whether the email was not found or the
  // password was wrong. If we said "no such email", an attacker could use
  // the login form to discover which emails are registered.
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    loginFailuresPerEmail.hit(emailKey);
    loginFailuresPerIp.hit(req.ip);
    return res.status(401).json({ error: "Incorrect email or password." });
  }

  // Correct password: forget earlier mistakes for this email.
  loginFailuresPerEmail.reset(emailKey);
  res.status(200).json({ token: makeToken(user), user: publicUser(user) });
}));

// ============================================================
// ROUTE 3: GET /api/me  - who is logged in? (PROTECTED)
// ============================================================
// requireAuth runs first. If the token is missing or fake, the request
// never reaches the function below.
app.get("/api/me", requireAuth, asyncRoute(async (req, res) => {
  const user = await findUserById(req.userId);

  // Edge case: a valid token for a user who was deleted from the database.
  if (!user) {
    return res.status(404).json({ error: "That account no longer exists." });
  }

  res.status(200).json({ user: publicUser(user) });
}));

// ============================================================
// ROUTE 4: POST /api/logout
// ============================================================
// A JWT lives in the browser, not on the server, so the server has nothing
// to delete. The real logout is the browser throwing the token away.
// This route exists so the front-end has something official to call, and
// so the logout step is visible in the network tab during a demo.
app.post("/api/logout", (req, res) => {
  res.status(200).json({ message: "Logged out. Please delete your token." });
});

// ============================================================
// ROUTE 5: GET /api/data  and  PUT /api/data  - the user's app data (PROTECTED)
// ============================================================
// Everything the user logs (workouts, nutrition, goals, saved videos,
// settings) is saved to their account, so it is the same on every phone
// and laptop they log in from.
//   GET  -> { data: {...} or null, updatedAt: "..." or null }
//   PUT  <- { data: {...} }   -> { updatedAt: "..." }
const MAX_DATA_BYTES = 900 * 1024; // a little under the 1 MB request limit

app.get("/api/data", requireAuth, asyncRoute(async (req, res) => {
  const row = await getUserData(req.userId);
  if (!row) return res.status(200).json({ data: null, updatedAt: null });
  res.status(200).json({ data: JSON.parse(row.data), updatedAt: row.updated_at });
}));

app.put("/api/data", requireAuth, asyncRoute(async (req, res) => {
  const data = req.body.data;
  // Only accept a plain object (not a list, text or number).
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return res.status(400).json({ error: "Nothing to save." });
  }
  const json = JSON.stringify(data);
  if (Buffer.byteLength(json) > MAX_DATA_BYTES) {
    return res.status(413).json({ error: "Your saved data is too large to store." });
  }
  const updatedAt = new Date().toISOString();
  await saveUserData(req.userId, json, updatedAt);
  res.status(200).json({ updatedAt });
}));

// ============================================================
// ROUTE 6: POST /api/coach  - ask the AI Coach (PROTECTED)
// ============================================================
// Only logged-in users may use it (requireAuth), so strangers cannot use
// up the AI quota. The browser sends:
//   { message, history: [{role, content}, ...], profile: {...}, activity: "..." }
// (activity is a short summary of their recent workouts and nutrition)
// and gets back:
//   { reply: "...", workout: { name, exerciseIds } or null }
app.post("/api/coach", requireAuth, asyncRoute(async (req, res) => {
  const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
  if (!message) {
    return res.status(400).json({ error: "Please type a question." });
  }
  if (message.length > 4000) {
    return res.status(400).json({ error: "Please keep questions under 4000 characters." });
  }

  // No API key set up: 503 Service Unavailable. The browser then falls
  // back to its built-in answers, so the chat still works.
  if (!getProvider()) {
    return res.status(503).json({ error: "The AI coach is not connected yet.", offline: true });
  }

  const wait = coachQuestions.retryAfter(req.userId);
  if (wait) return tooMany(res, wait, "questions in a short time");
  coachQuestions.hit(req.userId);

  try {
    const result = await askCoach({
      message,
      history: req.body.history,
      profile: req.body.profile,
      activity: req.body.activity,
    });
    res.status(200).json({ reply: result.reply, workout: result.workout });
  } catch (err) {
    // Log the real reason for us, but give the user a friendly message.
    // (Never send API error details to the browser - they can include
    // account information.)
    console.error("AI coach error:", err.message);
    res.status(502).json({ error: "The AI coach couldn't answer right now. Please try again in a moment." });
  }
}));

// ------------------------------------------------------------
// DEFAULT PAGE
// ------------------------------------------------------------
// Visiting http://localhost:3001/ should show the marketing landing page.
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "landing.html"));
});

// Any /api/... address we did not define gets a clean JSON 404 instead of
// an HTML error page, which would confuse the front-end's response.json().
app.use("/api", (req, res) => {
  res.status(404).json({ error: "No such API route." });
});

// ------------------------------------------------------------
// ERROR HANDLER (Express knows it is one because it takes 4 arguments)
// ------------------------------------------------------------
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "That request is too large." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "The request was not valid JSON." });
  }
  console.error("Server error:", err);
  res.status(500).json({ error: "Something went wrong on the server. Please try again." });
});

// ------------------------------------------------------------
// START: prepare the database, then start listening
// ------------------------------------------------------------
async function start() {
  await setupDatabase();

  const server = app.listen(PORT, async () => {
    console.log(`FitTrack-v2 (the new copy) is running at http://localhost:${PORT}`);
    console.log(`Database: ${describeDatabase()} - ${await countUsers()} accounts`);
    const provider = getProvider();
    console.log(provider
      ? `AI Coach: connected to ${{ groq: "Groq", gemini: "Gemini (Google)", claude: "Claude (Anthropic)", openai: "OpenAI" }[provider]}`
      : "AI Coach: no API key found - using built-in answers (see .env.example)");
  });

  // If the port is already being used by another program, Node throws a
  // raw crash report that is hard to read. We catch that one specific case
  // and print a short instruction instead.
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(`\nPort ${PORT} is already in use by another program.`);
      console.error(`Close that program, or start FitTrack on a free port:\n`);
      console.error(`    PORT=4000 npm start        (Git Bash / Mac / Linux)`);
      console.error(`    $env:PORT=4000; npm start  (Windows PowerShell)\n`);
      process.exit(1);
    }
    throw err;
  });
}

start().catch((err) => {
  console.error("Could not start FitTrack:", err.message);
  process.exit(1);
});

// ============================================================
// server.js - The FitTrack web server
// ============================================================
// What this file does, in order:
//   1. Serves every file inside /public (the website itself).
//   2. Offers 4 small API routes so the website can sign users up,
//      log them in, ask who is logged in, and log them out.
//   3. Protects the "who am I" route with a JWT check.
//
// Run it with:  npm start      then open  http://localhost:3000
// ============================================================

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");

// Our own database helpers from db.js
const { findUserByEmail, findUserById, createUser, countUsers } = require("./db");

const app = express();

// The port the website will be served on.
// "process.env.PORT" lets you pick a different one without editing this
// file, e.g.  PORT=4000 npm start  - handy if something else on your
// computer is already using 3000.
const PORT = process.env.PORT || 3000;

// ------------------------------------------------------------
// THE JWT SECRET
// ------------------------------------------------------------
// A JWT (JSON Web Token) is a signed string that proves "this person
// already logged in". The secret below is the key used to sign it.
// If someone edits the token by hand, the signature no longer matches
// and jwt.verify() throws an error, so fake tokens are rejected.
//
// In a real company this would be hidden in an environment variable.
// It is written here in plain sight only because this is a school project.
// ------------------------------------------------------------
const JWT_SECRET = "fittrack-school-project-secret-key";
const TOKEN_LIFETIME = "7d"; // the token stops working after 7 days

// ------------------------------------------------------------
// MIDDLEWARE (code that runs before our routes)
// ------------------------------------------------------------

// Lets us read JSON that the browser sends us, as req.body
app.use(express.json());

// Serve the front-end. Any file in /public becomes reachable by URL,
// e.g. public/css/auth.css is available at http://localhost:3000/css/auth.css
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
// ROUTE 1: POST /api/signup  - create a new account
// ============================================================
app.post("/api/signup", (req, res) => {
  // Pull the four fields out of the JSON the browser sent.
  const name = (req.body.name || "").trim();
  const email = (req.body.email || "").trim().toLowerCase();
  const password = req.body.password || "";
  const plan = VALID_PLANS.includes(req.body.plan) ? req.body.plan : "trial";

  // --- Validation. We check on the server as well as in the browser,
  // --- because anyone can bypass the browser checks with a tool like curl.
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email and password are all required." });
  }
  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: "That does not look like a valid email address." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters long." });
  }

  // --- Reject an email that is already registered.
  // 409 Conflict is the correct status code for "this already exists".
  if (findUserByEmail(email)) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  // --- Hash the password.
  // bcrypt turns "mypassword123" into something like "$2a$10$N9qo8uLO...".
  // The 10 is the "salt rounds" - how much work bcrypt does. Higher is
  // slower and therefore harder for an attacker to guess passwords.
  // Hashing is ONE-WAY: there is no function to turn the hash back into
  // the password. That is exactly why we store the hash and not the password:
  // if this database file leaked, the real passwords would still be safe.
  const passwordHash = bcrypt.hashSync(password, 10);

  // --- Everyone gets a 7-day free trial date stamped on their account.
  const trialEnds = new Date();
  trialEnds.setDate(trialEnds.getDate() + 7);

  const user = createUser({
    name,
    email,
    passwordHash,
    plan,
    trialEndsAt: trialEnds.toISOString(),
  });

  // 201 Created is the correct status for "a new thing was made".
  res.status(201).json({ token: makeToken(user), user: publicUser(user) });
});

// ============================================================
// ROUTE 2: POST /api/login  - check an existing account
// ============================================================
app.post("/api/login", (req, res) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const password = req.body.password || "";

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are both required." });
  }

  const user = findUserByEmail(email);

  // bcrypt.compareSync re-hashes the password the user just typed and
  // compares it with the stored hash. It returns true or false.
  //
  // Notice we give the SAME message whether the email was not found or the
  // password was wrong. If we said "no such email", an attacker could use
  // the login form to discover which emails are registered.
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Incorrect email or password." });
  }

  res.status(200).json({ token: makeToken(user), user: publicUser(user) });
});

// ============================================================
// ROUTE 3: GET /api/me  - who is logged in? (PROTECTED)
// ============================================================
// requireAuth runs first. If the token is missing or fake, the request
// never reaches the function below.
app.get("/api/me", requireAuth, (req, res) => {
  const user = findUserById(req.userId);

  // Edge case: a valid token for a user who was deleted from the database.
  if (!user) {
    return res.status(404).json({ error: "That account no longer exists." });
  }

  res.status(200).json({ user: publicUser(user) });
});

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

// ------------------------------------------------------------
// DEFAULT PAGE
// ------------------------------------------------------------
// Visiting http://localhost:3000/ should show the marketing landing page.
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "landing.html"));
});

// Any /api/... address we did not define gets a clean JSON 404 instead of
// an HTML error page, which would confuse the front-end's response.json().
app.use("/api", (req, res) => {
  res.status(404).json({ error: "No such API route." });
});

// ------------------------------------------------------------
// START LISTENING
// ------------------------------------------------------------
const server = app.listen(PORT, () => {
  console.log(`FitTrack is running at http://localhost:${PORT}`);
  console.log(`Accounts currently in the database: ${countUsers()}`);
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

# FitTrack

An all-in-one fitness web app: log your workouts, learn exercises from short video
demonstrations, track your food and water, watch your progress on charts, and ask
a built-in coach for suggestions.

**Live site:** https://fittrack-v2.onrender.com

The app is a marketing landing page, a real login/sign-up system backed by a small
local database, and a personal dashboard behind that login.

Built as a Class 12 computer science project. Every file is plain HTML, CSS,
JavaScript and Node — no frameworks, no build step, no bundler.

## What's new in version 2

- **Exercise videos** — every exercise plays a short, silent loop of just the movement,
  taken from a YouTube demonstration of that exact exercise.
- **AI Coach** — answers any question using a real AI model (Groq's free tier by default),
  knows your profile and recent workouts, and can load a suggested workout for you.
- **Your data follows you** — workouts, meals and settings are saved to your account,
  so they are the same on every device.
- **Install it like an app** — "Add to Home Screen" on a phone or "Install" on a computer
  (`manifest.webmanifest`, `sw.js`).
- **Security** — the login secret is no longer written in the code, wrong-password
  attempts are limited (`rateLimit.js`), and all packages are up to date (`npm audit`: 0 issues).
- **Always awake** — a GitHub Actions job (`.github/workflows/keep-awake.yml`) pings the live
  site every 5 minutes so visitors never wait for it to wake up.

### Added in version 2.1 (`public/js/features.js`)

- **First-login setup** — a short popup asks for age, height, weight, goal and activity
  level, then works out a daily calorie target (Mifflin-St Jeor equation), macros and a
  water target. No more invented profile or made-up weight history.
- **Targets from your profile** — protein comes from bodyweight and goal, fat is about a
  quarter of calories, carbs fill the rest. Shown on the Dashboard, Nutrition page and
  Profile page, and given to the AI coach.
- **Edit or delete past workouts** — click any entry in Recent History (or a workout name
  in the 7-day strip) to change its sets, name, date or length, or delete it.
- **Smarter set logging** — each exercise starts with what you did last time and shows a
  "Last time" line. Bodyweight exercises start at 0 extra kg, and the plank, treadmill and
  jump rope are logged in seconds.
- **Personal records** — finishing a workout that beats a previous best shows a trophy
  popup. Each exercise's popup in the Library shows your best set, last session and a
  progress chart.
- **Editable goals** — add, edit or remove goals for bodyweight, workouts per week, daily
  water or a target lift. Progress is worked out live from your logs.
- **Quick add foods** — about 40 common Indian and everyday foods with approximate values
  per serving, searchable, with a servings picker.
- **Honest plan label** — the sidebar shows "Free plan" or "Pro plan (demo)" with no
  countdown, because nothing is ever locked or charged.

Settings live in a `.env` file (copy `.env.example`); on Render they go under **Environment**:
`GROQ_API_KEY`, `JWT_SECRET`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`.

---

## Contents

1. [What you can do with it](#what-you-can-do-with-it)
2. [Tech stack](#tech-stack)
3. [Folder structure](#folder-structure)
4. [Setup](#setup)
5. [How the login system works](#how-the-login-system-works)
6. [Why passwords are hashed](#why-passwords-are-hashed)
7. [Where the data lives](#where-the-data-lives)
8. [About the subscription plans](#about-the-subscription-plans)
9. [Testing what was built](#testing-what-was-built)
10. [Things a marker might ask](#things-a-marker-might-ask)

---

## What you can do with it

**Landing page (`landing.html`)** — the public front door.
Full-screen hero with a looping gym video, a navbar that turns to frosted glass as
you scroll, statistics that count up when they come into view, five feature
sections, a "how it works" strip, a rotating testimonials carousel, pricing, and a
footer. All of the movement is written by hand with `IntersectionObserver` and CSS
— no animation library.

**Auth page (`auth.html`)** — log in or sign up.
Split screen with artwork on the left and the form on the right, a sliding tab
indicator, inline validation messages, a live password-strength meter, and the
three subscription cards.

**Dashboard (`dashboard.html`)** — the app itself, only reachable once logged in.

| Section | What it does |
|---|---|
| Dashboard | Calorie ring, macros, streak, water, Workout of the Day, achievement badges |
| Workout Log | Live stopwatch, sets/reps/weight entry, rest timer with an alarm |
| Library | 25 exercises with instructions, common mistakes and safety notes |
| Video Library | Grid of demonstrations with duration and difficulty pills, like and save |
| Programs | 4 ready-made routines plus a custom program builder |
| Analytics | Bodyweight line chart, training-volume bar chart, BMI calculator |
| Nutrition | Meal logging against a calorie target, macro bars, tap-to-fill water tracker |
| AI Coach | Rule-based chat that reads your profile and can load a workout for you |
| Profile | Your height, weight, goal and activity level, which drive all the targets |

### The interactive dashboard

Everything on the dashboard reads from the same saved data, so a change in one
place updates every other panel immediately.

| Block | What you can do |
|---|---|
| **Quick actions** | Add 250 ml of water, log today's weight, jump to meals, or start a session — without changing tab. The widgets below update as you click. |
| **Last 7 days** | Seven blocks, one per day, filled in if you trained. Click any day to see the workout, sets, volume, calories and water for it. |
| **Workout of the Day** | A featured routine chosen from today's date, with a one-tap start button. |
| **Achievements** | Eight badges that unlock from your real data. Locked ones stay visible so you can see what you are working towards. |
| **Streak flame** | Animates only while a streak is actually alive. |
| **Weekly report card** | Sessions, volume, water and streak each scored out of 100 and averaged into a letter grade. |
| **Personal records** | Your heaviest *completed* set per exercise, worked out automatically from your workout history. |
| **Leaderboard** | Eight invented demo members plus you. Their scores are fixed, so your position moves purely because of workouts you log. |
| **Theme toggle** | Switches between the dark and light palettes, remembered between visits. |
| **Export to CSV** | Downloads every workout, weigh-in and nutrition day as a spreadsheet. |

### The photographs

Every exercise has a real photograph. The files live in
`public/assets/exercises/` — fourteen gym photos from
[Pexels](https://pexels.com), which are free to use.

They are **downloaded into the project rather than linked to**, which matters for
two reasons: the app works with no internet connection, and a picture can never
turn into a broken-image icon during a demonstration. Each exercise carries its
own `image` field in `exercises.js`, so swapping a photo is a one-line change.
The whole set is under 1 MB, and the cards use `loading="lazy"` so the browser
only fetches a picture when it is about to be scrolled into view.

---

## Tech stack

**Front end**
- HTML5, CSS3, and JavaScript (ES6). Nothing is compiled or bundled.
- Chart.js (CDN) for the analytics charts
- Lucide Icons (CDN) for the icon set
- Google Fonts: Outfit for headings, Inter for body text

**Colour palette** — black, white and cream. Three warm tones do all the
highlighting, defined once as CSS variables at the top of each stylesheet:

| Variable | Colour | Used for |
|---|---|---|
| `--cream` | `#efe3cc` | Buttons, links, the primary accent everywhere |
| `--chalk` | `#ffffff` | Secondary highlights, second chart series |
| `--tan` | `#c9a87c` | The darkest accent — calories, streaks, third series |
| `--danger` | red | Validation errors only. That is information, not decoration, so it deliberately sits outside the palette |

Changing one line in `:root` restyles the entire application. The light theme is
the same variables with dark values, inside a `:root[data-theme="light"]` block.

**Back end**
- Node.js with Express — serves the site and the API routes
- SQLite through `@libsql/client` — the local file `fittrack.db`, or a Turso cloud database on the live site
- `bcryptjs` — scrambles passwords before they are stored
- `jsonwebtoken` — issues the token that proves someone has logged in

That is the whole dependency list: four packages.

---

## Folder structure

```
FitTrack/
├── server.js           The web server: static files + 4 API routes + the JWT guard
├── db.js               Opens fittrack.db, creates the users table, query helpers
├── fittrack.db         Created automatically the first time you run the app
├── package.json        The four dependencies and the "npm start" script
├── README.md           This file
└── public/             Everything the browser is allowed to see
    ├── landing.html    Marketing page (the home page)
    ├── auth.html       Log in / sign up / choose a plan
    ├── dashboard.html  The application, protected by the login guard
    ├── css/
    │   ├── landing.css
    │   ├── auth.css
    │   └── dashboard.css
    ├── js/
    │   ├── landing.js    Scroll animations, counters, carousel
    │   ├── auth.js       Validation, plan selection, calls to /api/signup and /api/login
    │   ├── app.js        The whole dashboard application
    │   ├── features.js   Setup, targets, records, goals, history editor, quick foods
    │   └── exercises.js  The 25-exercise database
    └── assets/
        ├── exercises/    14 real gym photographs (jpg)
        └── *.svg         Hand-drawn artwork and the favicon
```

Note that `db.js` and `server.js` sit **outside** `public/`. Only the `public`
folder is served to browsers, so the database file and the server code can never
be downloaded by a visitor.

---

## Setup

You need [Node.js](https://nodejs.org) version 18 or newer.

```bash
npm install
npm start
```

Then open **http://localhost:3001** (FitTrack-v2 uses port 3001).

The first run creates `fittrack.db` by itself; there is no database to set up by hand.

**If port 3000 is already in use** by another program, start it on a different one:

```bash
PORT=4000 npm start          # Git Bash, macOS, Linux
$env:PORT=4000; npm start    # Windows PowerShell
```

To start over with an empty user list, stop the server and delete `fittrack.db`.

---

## How the login system works

```
  Browser                             Server                       fittrack.db
     │                                   │                              │
     │  1. POST /api/signup              │                              │
     │     { name, email, password }     │                              │
     │ ─────────────────────────────────>│                              │
     │                                   │  2. check the fields         │
     │                                   │  3. reject a duplicate email │
     │                                   │  4. bcrypt.hashSync(password)│
     │                                   │ ────────── INSERT ──────────>│
     │                                   │                              │
     │  5. { token, user }               │                              │
     │ <─────────────────────────────────│                              │
     │                                   │                              │
     │  6. save the token in localStorage│                              │
     │  7. go to dashboard.html          │                              │
     │                                   │                              │
     │  8. GET /api/me                   │                              │
     │     Authorization: Bearer <token> │                              │
     │ ─────────────────────────────────>│  9. jwt.verify(token)        │
     │                                   │ ────────── SELECT ──────────>│
     │  10. { user }  → app opens        │                              │
     │ <─────────────────────────────────│                              │
```

### The four routes

| Method | Route | What it does | Sends back |
|---|---|---|---|
| POST | `/api/signup` | Validates, refuses a duplicate email, hashes the password, inserts the row | `201` + token + user |
| POST | `/api/login` | Finds the email, compares the password against the stored hash | `200` + token + user |
| GET | `/api/me` | **Protected.** Returns the logged-in user's profile | `200` + user |
| POST | `/api/logout` | Confirms the logout | `200` + message |

### Status codes it uses

| Code | Meaning | When |
|---|---|---|
| 200 | OK | Login worked, profile returned |
| 201 | Created | A new account was made |
| 400 | Bad Request | A field was missing, the email was malformed, the password was too short |
| 401 | Unauthorized | Wrong password, or a missing/expired/tampered token |
| 404 | Not Found | The account was deleted, or the API route does not exist |
| 409 | Conflict | That email is already registered |

### The token

A **JWT** (JSON Web Token) is a string with three parts separated by dots. The
last part is a signature made with a secret key that only the server knows.

The server puts only the user's `id` inside the token. Everything else is looked up
from the database each time, so nothing goes stale.

When the browser asks for something protected, it sends the token in a header:

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

The middleware in `server.js` chops off `Bearer `, runs `jwt.verify()`, and either
attaches the user's id to the request or replies `401`. **If anyone edits a single
character of the token, the signature no longer matches and it is rejected.**

### The guard on the dashboard

`dashboard.html` starts with the application hidden (`display: none`). Before
anything is drawn, `app.js` runs `checkLoginOrRedirect()`:

1. No token in localStorage → go to `auth.html` immediately.
2. There is a token → ask `GET /api/me`.
3. Server replies `200` → reveal the app and greet the user by name.
4. Server replies `401` → delete the bad token and go to `auth.html`.

Because the app is hidden until step 3 succeeds, a logged-out visitor never sees a
flash of the dashboard.

**An honest limitation worth knowing:** this guard runs in the browser, so
`dashboard.html` itself is still a public file that anyone could download. What it
protects is the *experience*, not the file. The actual private information — the
account profile behind `/api/me` — is protected on the server, where it cannot be
bypassed. For this project that split is fine, because the fitness data is stored
in the visitor's own browser anyway (see below).

---

## Why passwords are hashed

**The password you type is never stored anywhere.**

When you sign up, `bcrypt.hashSync(password, 10)` turns your password into
something like:

```
$2a$10$8MUsOoZ.GAIORm7YvJZL9.yntS./N3ITQ7hoqFtTQQpWsrcdaDV92
```

That is what goes into the database. Hashing is a **one-way** operation: there is
no function that turns the hash back into the password.

So how does logging in work? The server hashes what you just typed and checks
whether the two hashes match — `bcrypt.compareSync(password, user.password_hash)`.
It never needs the original.

**Why this matters:** if someone stole `fittrack.db`, they would get a list of
email addresses and a column of scrambled text. They still could not log in as
anybody. If passwords were stored as plain text, stealing the file would hand over
every account instantly — and because people reuse passwords, their other accounts
too.

The `10` is the **salt rounds**: how much work bcrypt does. A higher number is
slower, which barely matters for one honest login but makes brute-force guessing
enormously more expensive. Bcrypt also adds a random **salt** to each password, so
two people who chose the same password still get different hashes.

One more small detail in `/api/login`: a wrong password and an unknown email give
the **same** error message, "Incorrect email or password." If they were different,
someone could use the login form to work out which email addresses have accounts.

---

## Where the data lives

**The database — accounts and everyone's app data.**
On your own computer this is the file `fittrack.db`. On the live site it is a free
[Turso](https://turso.tech) cloud database, because the free Render server forgets
every file it wrote when it restarts or sleeps. Both speak SQLite, and `db.js` picks
one automatically: Turso if `TURSO_DATABASE_URL` is set, the local file otherwise.

```sql
CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  plan          TEXT    NOT NULL DEFAULT 'trial',
  trial_ends_at TEXT,
  created_at    TEXT    NOT NULL
);

CREATE TABLE user_data (            -- one row per account
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data       TEXT    NOT NULL,     -- workouts, meals, goals, saved videos... as JSON
  updated_at TEXT    NOT NULL
);
```

The `UNIQUE` on `email` means the database itself refuses a second account with the
same address — a safety net underneath the JavaScript check.

Every query uses `?` placeholders rather than gluing strings together, which is
what protects against **SQL injection**.

**Syncing between devices.** Every change is written to the browser's localStorage
straight away (so the app keeps working offline) and uploaded to the account about
1.5 seconds later with `PUT /api/data`. Opening the app on another phone or laptop
downloads the same data with `GET /api/data`. If a device was offline, its unsaved
changes are uploaded as soon as it reconnects.

---

## About the subscription plans

**The subscription plans are a demonstration. No payment is processed, and no
payment gateway is connected to this project.**

Picking Free, Pro or Elite writes that word into the `plan` column next to
your account. That is the entire effect. The prices shown (₹0 / ₹299 / ₹599) are
decoration for the interface — nothing is charged, no card details are ever asked
for, and no billing service is involved.

Because nothing is ever locked, the sidebar simply shows "Free plan" or "Pro plan (demo)".
(The server still stores a `trial_ends_at` date from the first version, but the app no
longer uses it.)

---

## Testing what was built

Every claim below was checked before this README was written.

**Backend — 18 API checks, all passing**

| Test | Expected | Got |
|---|---|---|
| Sign up with valid details | 201 + token | ✅ |
| Sign up with an email that already exists | 409 | ✅ |
| Same email in different capitals | 409 | ✅ |
| Password under 8 characters | 400 | ✅ |
| Malformed email | 400 | ✅ |
| Missing name | 400 | ✅ |
| Empty request body | 400 | ✅ |
| Made-up plan name | falls back to `trial` | ✅ |
| Log in with the correct password | 200 + token | ✅ |
| Log in with the wrong password | 401 | ✅ |
| Log in with an unknown email | 401, identical message | ✅ |
| Log in with an empty body | 400 | ✅ |
| `/api/me` with no token | 401 | ✅ |
| `/api/me` with a tampered token | 401 | ✅ |
| `/api/me` without the `Bearer ` prefix | 401 | ✅ |
| `/api/me` with a valid token | 200 + profile | ✅ |
| Log out | 200 | ✅ |
| Unknown `/api/...` route | 404 JSON | ✅ |

Checked directly in the database afterwards: the stored value was
`$2a$10$8MUsOoZ...`, and the plain password appeared nowhere in the file.

**Front end — 157 checks in a headless browser, all passing**

Covering: the redirect when no token is present, the redirect when the server
rejects a token, the app opening with a valid token, the personalised greeting and
plan badge, all 8 achievement badges locking and unlocking against real data, the
streak flame, the 25 video cards with generated thumbnails, like/save persistence,
the theme toggle saving and restoring, CSV quote-escaping, the download filename,
every sign-up and log-in validation rule, the password-strength meter, `?plan=`
preselecting a card and opening the Sign Up tab, the landing page in three
different browser situations, every interactive dashboard block (quick actions,
the 7-day strip, the report card, personal records and the leaderboard), the
photographs actually existing on disk, and a brand new empty account not
crashing anything.

### Six bugs this testing caught

**1. The landing page went blank below the hero.** `onScroll()` runs once at page
load and calls `applyParallax()`, which used a `const` variable declared a hundred
lines further down the file. A `const` cannot be read before its own line runs, so
this threw `ReferenceError: Cannot access 'parallaxEl' before initialization` and
killed the rest of `landing.js` — including the code that reveals every section.
The variable is now declared at the top, next to the other element lookups.

*The lesson:* the scroll progress bar and the navbar still worked, because those
lines run *before* the crash. A page that is half working can hide a fatal error.

**2. Content should never depend on JavaScript to be visible.** Even after fixing
that crash, the design was fragile: `.reveal` sections started at `opacity: 0` and
only became visible once JavaScript said so. It is now the other way round — the
sections are visible by default, and JavaScript *opts in* to hiding them by adding
a `js-reveal` class, which it only does after checking the browser supports the
animation. There is also a three-second fail-safe that reveals anything still
hidden. The page is now tested in three situations: a normal browser, a browser
with no `IntersectionObserver`, and reduced-motion mode. All three show every
section.

**3. Clicking a footer link broke the page.** The footer has eleven placeholder
links written as `href="#"`. The smooth-scroll handler passed that straight to
`document.querySelector("#")` — and `#` on its own is not a valid CSS selector, so
it threw a `DOMException`. Those links are now skipped.

**4. A badge unlocked for doing nothing.** The app seeds example bodyweight
entries on first run so the chart is not empty, which meant the "Tracking
Everything" badge (5 weigh-ins) unlocked instantly. Seeded rows now carry
`seeded: true` and the badge only counts entries you typed in yourself.

**5. Every new account began with two weigh-ins on the same date.** The loop that
creates the example weight history counted down to 0, and 0 means *today* — then
the line straight after the loop added a second entry for today as well. The loop
now stops at 1. Saving a weight also replaces every row on that date instead of
just the first one it finds.

**6. A real weigh-in could fail to count towards its badge.** If you logged your
weight on a day that already had an example row, the old code edited that row's
number in place — which kept its `seeded: true` flag, so the badge that ignores
seeded rows ignored your genuine entry too. Both weight-logging paths now replace
the row entirely rather than editing it.

**Not covered by automated tests:** how the pages actually *look*. Open them in a
real browser and check the layout at desktop and phone widths before you present.

---

## Things a marker might ask

**Why SQLite instead of MySQL?**
It is a single file with no server to install or configure. `npm install && npm start`
sets the whole thing up, which suits a project that has to run on someone else's
machine during an assessment.

**Why are the database functions `async`?**
On the live site the database is on the internet (Turso), so every query takes a
moment. `async`/`await` lets the server wait for the answer without freezing, so
other visitors are still served in the meantime.

**Why save workout data to the account instead of only localStorage?**
localStorage belongs to one browser, so a workout logged on a phone never appeared
on a laptop. Saving it to the account fixes that, while the localStorage copy is
kept as a cache so the app still works offline.

**What happens if two people sign up with the same email at the same moment?**
The JavaScript check might let both through, but the `UNIQUE` constraint on the
column means SQLite rejects the second insert. The database is the final word.

**Where is the JWT secret kept?**
Not in the code — the code is public on GitHub, and anyone who knew the secret could
make a login token for any account. On the live site it comes from the `JWT_SECRET`
setting on Render. On your own computer a long random secret is generated the first
time the server starts and kept in `.jwt-secret`, which `.gitignore` keeps off GitHub.

**What are the CSS variables for?**
Every colour in the app is defined once at the top of the stylesheet. The light
theme is the *same* variables with different values inside a
`:root[data-theme="light"]` block, so switching theme is one attribute on the
`<html>` element rather than a second stylesheet.

**Why are there so many hand-drawn SVGs in `assets/`?**
So the project has no external image dependencies. Every picture is drawn with
shapes in a text file, which means nothing can appear as a broken image, and the
app works with no internet connection apart from the CDN scripts and the hero
video.

---

## Licence

MIT. Made for learning.

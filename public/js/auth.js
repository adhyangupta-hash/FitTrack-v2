// ============================================================
// auth.js - everything the Log In / Sign Up page does
// ============================================================
// Responsibilities:
//   1. Switch between the Log In and Sign Up tabs.
//   2. Let the user pick one of the three demo subscription plans.
//   3. Check the form input in the browser and show inline errors.
//   4. Send the details to our own server and, if it says yes, store
//      the returned token and go to the dashboard.
// ============================================================

// The exact key we use in localStorage. dashboard.js reads the same one,
// so it is written here as a constant to avoid typing it wrong anywhere.
const TOKEN_KEY = "fittrack_token";
const USER_KEY = "fittrack_user";

// Which plan card is currently highlighted. "trial" is the default.
let selectedPlan = "trial";

// ------------------------------------------------------------
// GRAB THE ELEMENTS WE NEED (done once, at the top)
// ------------------------------------------------------------
const tabSlider = document.getElementById("tab-slider");
const tabLogin = document.getElementById("tab-login");
const tabSignup = document.getElementById("tab-signup");
const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const toastEl = document.getElementById("toast");

// ============================================================
// PART 1: TAB SWITCHING
// ============================================================
function showTab(which) {
  const goingToSignup = which === "signup";

  // Slide the cream pill. Adding the class moves it right by its own width.
  tabSlider.classList.toggle("to-signup", goingToSignup);

  // Only the active tab gets dark text (it sits on the cream pill).
  tabLogin.classList.toggle("is-active", !goingToSignup);
  tabSignup.classList.toggle("is-active", goingToSignup);

  // Show one form, hide the other.
  loginForm.classList.toggle("is-hidden", goingToSignup);
  signupForm.classList.toggle("is-hidden", !goingToSignup);

  // Change the heading to match.
  authTitle.textContent = goingToSignup ? "Create your account" : "Welcome back";
  authSubtitle.textContent = goingToSignup
    ? "It takes about thirty seconds. No card needed."
    : "Log in to pick up where you left off.";

  // Wipe any leftover red error text from the other form.
  clearAllErrors();
}

tabLogin.addEventListener("click", () => showTab("login"));
tabSignup.addEventListener("click", () => showTab("signup"));

// ============================================================
// PART 2: PLAN SELECTION
// ============================================================
const planCards = document.querySelectorAll(".plan-card");

planCards.forEach((card) => {
  card.addEventListener("click", () => {
    // Take the highlight off every card, then put it on the clicked one.
    planCards.forEach((c) => c.classList.remove("is-selected"));
    card.classList.add("is-selected");

    // data-plan="pro" in the HTML becomes card.dataset.plan === "pro"
    selectedPlan = card.dataset.plan;
  });
});

// ============================================================
// PART 3: SHOW / HIDE PASSWORD
// ============================================================
document.querySelectorAll(".password-toggle").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    const nowVisible = input.type === "password";

    // Flipping the input's type between "password" and "text" is all
    // that is needed to reveal or hide the characters.
    input.type = nowVisible ? "text" : "password";
    btn.textContent = nowVisible ? "Hide" : "Show";
  });
});

// ============================================================
// PART 4: VALIDATION HELPERS
// ============================================================

// The same simple email pattern the server uses: text @ text . text
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Paint one field red and write its error message underneath.
function setError(fieldId, message) {
  const input = document.getElementById(fieldId);
  const errorEl = document.getElementById(fieldId + "-error");

  errorEl.textContent = message;
  // .closest(".field") walks up to the wrapper div that holds the label,
  // the input and the error text together.
  input.closest(".field").classList.toggle("has-error", Boolean(message));
}

// Remove every red border and every error message on the page.
function clearAllErrors() {
  document.querySelectorAll(".field-error").forEach((el) => (el.textContent = ""));
  document.querySelectorAll(".field").forEach((el) => el.classList.remove("has-error"));
  showFormMessage("login-message", "");
  showFormMessage("signup-message", "");
}

// Show (or clear) the wide message box above the submit button.
function showFormMessage(id, text, kind) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.classList.remove("is-error", "is-success");
  if (text) el.classList.add(kind === "success" ? "is-success" : "is-error");
}

// ------------------------------------------------------------
// PASSWORD STRENGTH
// ------------------------------------------------------------
// We award one point for each rule the password satisfies:
//   1. at least 8 characters
//   2. contains both a small and a capital letter
//   3. contains a digit
//   4. contains a symbol, or is 12+ characters long
// The score (0-4) decides how many bars light up.
function scorePassword(password) {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score++;
  return score;
}

const STRENGTH_WORDS = ["Weak", "Weak", "Fair", "Good", "Strong"];

const signupPassword = document.getElementById("signup-password");
const strengthMeter = document.getElementById("strength-meter");
const strengthLabel = document.getElementById("strength-label");

// "input" fires on every keystroke, so the meter updates live.
signupPassword.addEventListener("input", () => {
  const value = signupPassword.value;

  // Hide the meter completely while the box is empty.
  strengthMeter.hidden = value.length === 0;
  if (!value) return;

  const score = scorePassword(value);

  // Swap the score-N class so the CSS knows how many bars to colour.
  strengthMeter.className = "strength score-" + score;
  strengthLabel.textContent = STRENGTH_WORDS[score];
});

// ============================================================
// PART 5: TALKING TO THE SERVER
// ============================================================
// One helper used by both forms. It sends JSON, reads JSON back, and
// throws an Error carrying the server's message if the status was not OK.
async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await response.json();

  // response.ok is true for status codes 200-299.
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data;
}

// Save the token + user details, then move to the dashboard.
function finishLogin(data, greeting) {
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));

  showToast(greeting);

  // A short pause so the user actually sees the success message.
  setTimeout(() => {
    window.location.href = "dashboard.html";
  }, 700);
}

// ============================================================
// PART 6: THE LOG IN FORM
// ============================================================
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();   // stop the browser reloading the page
  clearAllErrors();

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  // --- browser-side checks first, so we do not bother the server ---
  let valid = true;
  if (!email) {
    setError("login-email", "Please enter your email address.");
    valid = false;
  } else if (!EMAIL_PATTERN.test(email)) {
    setError("login-email", "That does not look like a valid email address.");
    valid = false;
  }
  if (!password) {
    setError("login-password", "Please enter your password.");
    valid = false;
  }
  if (!valid) return;

  const button = document.getElementById("login-submit");
  button.disabled = true;
  button.textContent = "Checking...";

  try {
    const data = await postJson("/api/login", { email, password });
    finishLogin(data, "Welcome back, " + data.user.name + "!");
  } catch (err) {
    // e.g. "Incorrect email or password."
    showFormMessage("login-message", err.message, "error");
    button.disabled = false;
    button.textContent = "Log In";
  }
});

// ============================================================
// PART 7: THE SIGN UP FORM
// ============================================================
signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearAllErrors();

  const name = document.getElementById("signup-name").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const password = document.getElementById("signup-password").value;
  const confirm = document.getElementById("signup-confirm").value;

  let valid = true;

  if (!name) {
    setError("signup-name", "Please enter your full name.");
    valid = false;
  } else if (name.length < 2) {
    setError("signup-name", "That name looks too short.");
    valid = false;
  }

  if (!email) {
    setError("signup-email", "Please enter your email address.");
    valid = false;
  } else if (!EMAIL_PATTERN.test(email)) {
    setError("signup-email", "That does not look like a valid email address.");
    valid = false;
  }

  if (!password) {
    setError("signup-password", "Please choose a password.");
    valid = false;
  } else if (password.length < 8) {
    setError("signup-password", "Password must be at least 8 characters long.");
    valid = false;
  }

  if (!confirm) {
    setError("signup-confirm", "Please retype your password.");
    valid = false;
  } else if (password !== confirm) {
    setError("signup-confirm", "The two passwords do not match.");
    valid = false;
  }

  if (!valid) return;

  const button = document.getElementById("signup-submit");
  button.disabled = true;
  button.textContent = "Creating your account...";

  try {
    // selectedPlan comes from whichever plan card is highlighted.
    const data = await postJson("/api/signup", { name, email, password, plan: selectedPlan });
    finishLogin(data, "Account created. Welcome to FitTrack, " + data.user.name + "!");
  } catch (err) {
    // e.g. "An account with this email already exists."
    showFormMessage("signup-message", err.message, "error");

    // If it was a duplicate-email problem, point the red border at the
    // email box too - that is the field they need to change.
    if (err.message.toLowerCase().includes("email already exists")) {
      setError("signup-email", "Try logging in instead, or use a different email.");
    }

    button.disabled = false;
    button.textContent = "Create My Account";
  }
});

// ============================================================
// PART 8: TOAST POP-UP
// ============================================================
let toastTimer = null;

function showToast(message, isError) {
  toastEl.textContent = message;
  toastEl.classList.toggle("is-error", Boolean(isError));
  toastEl.classList.add("is-visible");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 3200);
}

// ============================================================
// PART 9: PAGE START-UP
// ============================================================
(function startUp() {
  // --- Read ?plan=... out of the address bar.
  // URLSearchParams is a built-in browser helper for reading query strings.
  const params = new URLSearchParams(window.location.search);
  const planFromUrl = params.get("plan");

  if (planFromUrl) {
    const match = document.querySelector('.plan-card[data-plan="' + planFromUrl + '"]');
    if (match) {
      planCards.forEach((c) => c.classList.remove("is-selected"));
      match.classList.add("is-selected");
      selectedPlan = planFromUrl;
    }
    // Arriving with a plan in mind means they want to sign up, not log in.
    showTab("signup");
  }

  // --- If a valid token is already stored, skip the form entirely.
  const existingToken = localStorage.getItem(TOKEN_KEY);
  if (existingToken) {
    fetch("/api/me", { headers: { Authorization: "Bearer " + existingToken } })
      .then((res) => {
        if (res.ok) {
          // Still logged in - go straight through to the dashboard.
          window.location.href = "dashboard.html";
        } else {
          // The token was old or tampered with, so throw it away.
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
        }
      })
      .catch(() => {
        /* Server unreachable: just leave the login form on screen. */
      });
  }
})();

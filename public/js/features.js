// FitTrack - round 3 features
// ------------------------------------------------------------------
// Everything in this file builds on the `state` object and helpers in
// app.js (it is loaded straight after it, so both share the same page):
//
//   1. Targets worked out from the profile (calories, macros, water)
//   2. First-login setup popup
//   3. Exercise types (weighted / bodyweight / timed) and set pre-filling
//      from the last session
//   4. Personal records (finding them, celebrating them)
//   5. Per-exercise history in the Library popup
//   6. Viewing, editing and deleting past workouts
//   7. Editable goals
//   8. Quick-add common foods
// ------------------------------------------------------------------

// ==============================================
// 1. TARGETS FROM THE PROFILE
// ==============================================
const ACTIVITY_FACTORS = { Sedentary: 1.2, Light: 1.375, Moderate: 1.55, Active: 1.725 };

// Suggested daily calories, from the Mifflin-St Jeor equation (the one most
// dietitians use) multiplied by activity, then nudged for the goal.
function suggestCalorieTarget(p) {
  const weight = Number(p.weight) || 70;
  const height = Number(p.height) || 170;
  const age = Number(p.age) || 25;
  const sexAdjust = p.gender === "Female" ? -161 : p.gender === "Male" ? 5 : -78;
  const bmr = 10 * weight + 6.25 * height - 5 * age + sexAdjust;
  let calories = bmr * (ACTIVITY_FACTORS[p.activityLevel] || 1.55);
  if (p.goal === "Lose Weight") calories -= 500;     // about 0.5 kg a week
  if (p.goal === "Gain Muscle") calories += 300;     // a small, lean surplus
  const floor = p.gender === "Female" ? 1200 : 1500;  // never suggest crash diets
  return Math.round(Math.max(calories, floor) / 50) * 50;
}

// Protein from bodyweight, fats as a quarter of calories, carbs fill the rest.
const PROTEIN_PER_KG = { "Lose Weight": 2.0, "Gain Muscle": 1.8, "Improve Strength": 1.8, "Consistency": 1.4 };

function getMacroTargets(p = state.profile) {
  const calories = Number(p.calorieTarget) || suggestCalorieTarget(p);
  const weight = Number(p.weight) || 70;
  const protein = Math.round(weight * (PROTEIN_PER_KG[p.goal] || 1.6));
  const fats = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fats * 9) / 4));
  return { calories, protein, carbs, fats };
}

// Roughly 35 ml per kg, rounded to whole 250 ml cups, between 2 and 4 litres.
function suggestWaterTarget(weight) {
  const ml = (Number(weight) || 70) * 35;
  return Math.min(4000, Math.max(2000, Math.round(ml / 250) * 250));
}

function getWaterTarget() {
  return Number(state.profile.waterTarget) || 2000;
}

// ==============================================
// 2. FIRST-LOGIN SETUP
// ==============================================
// New accounts (and accounts made before this version) start with an
// invented profile. This popup asks for the real numbers once.
let setupPostponed = false;

function maybeShowSetup() {
  if (state.profile.setupDone || setupPostponed) return;
  const p = state.profile;
  document.getElementById("setup-name").value = p.nameSetByUser ? p.name : (currentUser ? currentUser.name : p.name);
  document.getElementById("setup-gender").value = p.gender || "Male";
  document.getElementById("setup-age").value = p.setupDone ? p.age : "";
  document.getElementById("setup-height").value = p.setupDone ? p.height : "";
  document.getElementById("setup-weight").value = "";
  setSelectValue("setup-goal", p.goal, "Consistency");
  setSelectValue("setup-activity", p.activityLevel, "Moderate");
  document.getElementById("setup-target-weight").value = "";
  updateSetupPreview();
  document.getElementById("setup-modal").classList.add("active");
}

// Pick an option in a <select>; an older or unknown saved value
// (e.g. "Build Muscle") falls back instead of leaving the box blank.
const GOAL_ALIASES = { "Build Muscle": "Gain Muscle", "Lose Fat": "Lose Weight", "Get Stronger": "Improve Strength" };
function setSelectValue(id, value, fallback) {
  const select = document.getElementById(id);
  const wanted = GOAL_ALIASES[value] || value;
  const exists = [...select.options].some(o => o.value === wanted);
  select.value = exists ? wanted : fallback;
}

function readSetupForm() {
  return {
    name: document.getElementById("setup-name").value.trim(),
    gender: document.getElementById("setup-gender").value,
    age: parseInt(document.getElementById("setup-age").value),
    height: parseFloat(document.getElementById("setup-height").value),
    weight: parseFloat(document.getElementById("setup-weight").value),
    goal: document.getElementById("setup-goal").value,
    activityLevel: document.getElementById("setup-activity").value,
    targetWeight: parseFloat(document.getElementById("setup-target-weight").value)
  };
}

function updateSetupPreview() {
  const f = readSetupForm();
  const box = document.getElementById("setup-preview");
  if (!f.age || !f.height || !f.weight) {
    box.textContent = "Fill in age, height and weight to see your daily targets.";
    return;
  }
  const calories = suggestCalorieTarget(f);
  const m = getMacroTargets({ ...f, calorieTarget: calories });
  box.innerHTML = `Your daily targets: <strong>${calories.toLocaleString()} kcal</strong> &middot; ` +
    `${m.protein} g protein &middot; ${m.carbs} g carbs &middot; ${m.fats} g fat &middot; ` +
    `${suggestWaterTarget(f.weight).toLocaleString()} ml water`;
}

function postponeSetup() {
  setupPostponed = true;   // ask again next time the app is opened
  document.getElementById("setup-modal").classList.remove("active");
}

function saveSetup(event) {
  event.preventDefault();
  const f = readSetupForm();
  if (!f.name || !f.age || !f.height || !f.weight) return;

  const p = state.profile;
  p.name = f.name;
  p.nameSetByUser = true;
  p.gender = f.gender;
  p.age = f.age;
  p.height = Math.round(f.height);
  p.weight = Math.round(f.weight * 10) / 10;
  p.goal = f.goal;
  p.activityLevel = f.activityLevel;
  p.calorieTarget = suggestCalorieTarget(p);
  p.waterTarget = suggestWaterTarget(p.weight);
  p.setupDone = true;

  // Throw away the invented weight history and start from the real number.
  const today = getTodayDateString();
  state.weightLogs = (state.weightLogs || []).filter(w => !w.seeded && w.date !== today);
  state.weightLogs.push({ date: today, weight: p.weight });

  // Replace the old placeholder goals (target 70 kg etc.) with ones that fit.
  if (!state.goals || state.goals.length === 0 || goalsAreOldDefaults()) {
    state.goals = buildDefaultGoals(p, f.targetWeight);
  } else if (f.targetWeight > 0 && !state.goals.some(g => g.type === "Weight")) {
    state.goals.unshift(newGoal("Weight", f.targetWeight));
  }

  saveStateToLocalStorage();
  document.getElementById("setup-modal").classList.remove("active");
  syncProfileUI();
  const tab = window.location.hash.replace("#", "") || "dashboard";
  switchTab(tab);
  showToast("All set! Your targets are ready.", "cream");
}

// The goals every account was given before this version.
function goalsAreOldDefaults() {
  const ids = (state.goals || []).map(g => g.id).sort().join(",");
  if (ids !== "goal-frequency,goal-hydration,goal-weight") return false;
  const weight = state.goals.find(g => g.id === "goal-weight");
  return Number(weight.target) === 70 && !weight.startValue;
}

function buildDefaultGoals(p, targetWeight) {
  const perWeek = { Sedentary: 3, Light: 3, Moderate: 4, Active: 5 }[p.activityLevel] || 3;
  const goals = [];
  if (targetWeight > 0) goals.push(newGoal("Weight", targetWeight));
  goals.push(newGoal("Consistency", perWeek));
  goals.push(newGoal("Hydration", p.waterTarget || 2000));
  return goals;
}

// Profile page: show the suggestion beside the calorie box.
function updateProfileSuggestion() {
  const box = document.getElementById("prof-cal-suggest");
  if (!box) return;
  const p = {
    gender: document.getElementById("prof-gender").value,
    age: parseInt(document.getElementById("prof-age").value),
    height: parseFloat(document.getElementById("prof-height").value),
    weight: parseFloat(document.getElementById("prof-weight").value),
    goal: document.getElementById("prof-goal").value,
    activityLevel: document.getElementById("prof-activity").value
  };
  if (!p.age || !p.height || !p.weight) { box.innerHTML = ""; return; }
  const suggested = suggestCalorieTarget(p);
  const typed = parseInt(document.getElementById("prof-cal-target").value) || suggested;
  const m = getMacroTargets({ ...p, calorieTarget: typed });
  box.innerHTML = `Suggested for you: <strong>${suggested.toLocaleString()} kcal</strong> ` +
    `<button type="button" class="link-btn" onclick="useSuggestedCalories(${suggested})">Use this</button><br>` +
    `Macros at ${typed.toLocaleString()} kcal: ${m.protein} g protein &middot; ${m.carbs} g carbs &middot; ${m.fats} g fat`;
}

function useSuggestedCalories(value) {
  document.getElementById("prof-cal-target").value = value;
  updateProfileSuggestion();
}

// ==============================================
// 3. EXERCISE TYPES AND PRE-FILLED SETS
// ==============================================
// Timed exercises are logged in seconds, bodyweight ones in reps (plus any
// extra weight worn), everything else in kg x reps.
const TIMED_EXERCISES = { "plank": 30, "treadmill-run": 600, "jump-rope": 60 };
const BODYWEIGHT_EXERCISES = ["push-up", "pull-up", "hanging-leg-raise", "burpee"];

function exerciseKind(id) {
  if (id in TIMED_EXERCISES) return "timed";
  if (BODYWEIGHT_EXERCISES.includes(id)) return "bodyweight";
  return "weighted";
}

// A sensible first weight when there is no history: an empty barbell,
// light dumbbells, or a light machine setting.
function starterWeight(id) {
  const ex = EXERCISES.find(e => e.id === id);
  const kit = ((ex && ex.equipment) || "").toLowerCase();
  if (kit.startsWith("barbell")) return 20;
  if (kit.includes("medicine")) return 5;
  if (kit.includes("dumbbell") && !kit.includes("machine")) return 8;
  return 15;
}

function defaultSet(id) {
  const kind = exerciseKind(id);
  if (kind === "timed") return { weight: 0, reps: 0, seconds: TIMED_EXERCISES[id], completed: false };
  if (kind === "bodyweight") return { weight: 0, reps: 10, completed: false };
  return { weight: starterWeight(id), reps: 10, completed: false };
}

function workoutTimestamp(w) {
  const t = new Date(w.endTime || w.startTime || (w.dateStr ? w.dateStr + "T12:00:00" : 0)).getTime();
  return isNaN(t) ? 0 : t;
}

function workoutsNewestFirst() {
  return [...(state.workouts || [])].sort((a, b) => workoutTimestamp(b) - workoutTimestamp(a));
}

// The completed sets from the most recent workout that included this exercise.
function lastSessionFor(id) {
  for (const w of workoutsNewestFirst()) {
    const ex = (w.exercises || []).find(e => e.id === id);
    if (!ex) continue;
    const done = (ex.sets || []).filter(s => s.completed);
    if (done.length) return { date: w.dateStr, sets: done };
  }
  return null;
}

// Sets for a new session: a copy of what you did last time, or defaults.
function suggestedSets(id, count) {
  const last = lastSessionFor(id);
  const base = last
    ? last.sets.map(s => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0, seconds: s.seconds, completed: false }))
    : [defaultSet(id)];
  const total = last ? last.sets.length : count;
  const sets = [];
  for (let i = 0; i < total; i++) {
    const copy = { ...base[Math.min(i, base.length - 1)], completed: false };
    if (copy.seconds === undefined) delete copy.seconds;
    sets.push(copy);
  }
  return sets;
}

function buildExerciseEntry(id, count) {
  const db = EXERCISES.find(e => e.id === id);
  return { id, name: db ? db.name : "Exercise", sets: suggestedSets(id, count) };
}

function formatSeconds(sec) {
  sec = Math.round(Number(sec) || 0);
  if (sec < 60) return sec + " s";
  const m = Math.floor(sec / 60), s = sec % 60;
  return s ? `${m}:${String(s).padStart(2, "0")} min` : `${m} min`;
}

function formatSet(set, kind) {
  const w = Number(set.weight) || 0, r = Number(set.reps) || 0;
  if (kind === "timed") return formatSeconds(set.seconds);
  if (kind === "bodyweight") return w > 0 ? `+${w} kg × ${r}` : `${r} reps`;
  return `${w} kg × ${r}`;
}

function prettyDate(dateStr) {
  if (!dateStr) return "";
  return new Date(dateStr + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function lastTimeHint(id) {
  const last = lastSessionFor(id);
  if (!last) return "First time logging this one. Pick a weight you can do with good form.";
  const kind = exerciseKind(id);
  return `Last time (${prettyDate(last.date)}): ` + last.sets.map(s => formatSet(s, kind)).join(" · ");
}

// Table headings and inputs for one set, depending on the exercise type.
function setTableHeadings(kind) {
  if (kind === "timed") return "<th>Set</th><th>Time (sec)</th><th></th><th>Done</th><th></th>";
  if (kind === "bodyweight") return "<th>Set</th><th>Extra kg</th><th>Reps</th><th>Done</th><th></th>";
  return "<th>Set</th><th>Weight (kg)</th><th>Reps</th><th>Done</th><th></th>";
}

function setInputsHtml(kind, set, onchange) {
  // onchange(field) returns the attribute text for that field's input.
  if (kind === "timed") {
    return `<td><input type="number" class="set-input" min="0" value="${Number(set.seconds) || 0}" placeholder="sec" ${onchange("seconds")}></td><td></td>`;
  }
  return `<td><input type="number" class="set-input" min="0" step="0.5" value="${Number(set.weight) || 0}" placeholder="kg" ${onchange("weight")}></td>` +
         `<td><input type="number" class="set-input" min="0" value="${Number(set.reps) || 0}" placeholder="reps" ${onchange("reps")}></td>`;
}

// ==============================================
// 4. PERSONAL RECORDS
// ==============================================
// "Better" means: heavier (weighted), more reps (bodyweight), longer (timed).
function setScore(set, kind) {
  if (kind === "timed") return Number(set.seconds) || 0;
  if (kind === "bodyweight") return (Number(set.weight) || 0) * 1000 + (Number(set.reps) || 0);
  return (Number(set.weight) || 0) * 1000 + (Number(set.reps) || 0);
}

// Best completed set for an exercise across a list of workouts.
function bestSetFor(id, workouts = state.workouts) {
  const kind = exerciseKind(id);
  let best = null;
  (workouts || []).forEach(w => (w.exercises || []).forEach(ex => {
    if (ex.id !== id) return;
    (ex.sets || []).forEach(set => {
      if (!set.completed) return;
      const score = setScore(set, kind);
      if (score <= 0) return;
      if (!best || score > best.score) best = { score, set, date: w.dateStr };
    });
  }));
  return best;
}

// Compare a just-finished session against everything logged before it.
// Only beating an existing record counts, so a first attempt is not a "PR".
function findNewRecords(exercises) {
  const records = [];
  (exercises || []).forEach(ex => {
    const before = bestSetFor(ex.id);
    if (!before) return;
    const kind = exerciseKind(ex.id);
    let top = null;
    (ex.sets || []).forEach(set => {
      if (set.completed && (!top || setScore(set, kind) > setScore(top, kind))) top = set;
    });
    if (top && setScore(top, kind) > before.score) {
      records.push({ id: ex.id, name: ex.name, text: formatSet(top, kind), previous: formatSet(before.set, kind) });
    }
  });
  return records;
}

function celebrateRecords(records) {
  if (!records || records.length === 0) return;
  document.getElementById("pr-modal-list").innerHTML = records.map(r =>
    `<li><strong>${escapeHtml(r.name)}</strong>: ${escapeHtml(r.text)} <span>(was ${escapeHtml(r.previous)})</span></li>`
  ).join("");
  document.getElementById("pr-modal-title").textContent =
    records.length === 1 ? "New personal record!" : `${records.length} new personal records!`;
  document.getElementById("pr-modal").classList.add("active");
}

function closePrModal() {
  document.getElementById("pr-modal").classList.remove("active");
}

// ==============================================
// 5. EXERCISE HISTORY IN THE LIBRARY POPUP
// ==============================================
let exerciseHistoryChart = null;

function exerciseSessions(id) {
  const kind = exerciseKind(id);
  return [...(state.workouts || [])]
    .sort((a, b) => workoutTimestamp(a) - workoutTimestamp(b))
    .map(w => {
      const ex = (w.exercises || []).find(e => e.id === id);
      if (!ex) return null;
      const done = (ex.sets || []).filter(s => s.completed);
      if (!done.length) return null;
      const top = done.reduce((a, b) => (setScore(b, kind) > setScore(a, kind) ? b : a));
      const value = kind === "timed" ? Number(top.seconds) || 0
        : kind === "bodyweight" ? Number(top.reps) || 0
        : Number(top.weight) || 0;
      return { date: w.dateStr, value, top, sets: done.length };
    })
    .filter(Boolean);
}

function renderExerciseHistory(id) {
  const stats = document.getElementById("modal-history-stats");
  const wrap = document.getElementById("modal-history-chart-wrap");
  if (!stats) return;
  const kind = exerciseKind(id);
  const sessions = exerciseSessions(id);
  if (exerciseHistoryChart) { exerciseHistoryChart.destroy(); exerciseHistoryChart = null; }

  if (sessions.length === 0) {
    stats.innerHTML = '<p class="empty-note">You have not logged this exercise yet. Your best set and progress chart will appear here once you do.</p>';
    wrap.style.display = "none";
    return;
  }

  const best = bestSetFor(id);
  const last = sessions[sessions.length - 1];
  stats.innerHTML =
    `<div class="ex-stat"><span>Personal best</span><strong>${formatSet(best.set, kind)}</strong><small>${prettyDate(best.date)}</small></div>` +
    `<div class="ex-stat"><span>Last session</span><strong>${formatSet(last.top, kind)}</strong><small>${prettyDate(last.date)} &middot; ${last.sets} ${last.sets === 1 ? "set" : "sets"}</small></div>` +
    `<div class="ex-stat"><span>Times logged</span><strong>${sessions.length}</strong><small>sessions</small></div>`;

  if (sessions.length < 2 || typeof Chart === "undefined") {
    wrap.style.display = sessions.length < 2 ? "none" : "block";
    if (sessions.length < 2) {
      stats.insertAdjacentHTML("beforeend", '<p class="empty-note ex-stat-note">Log it once more to see a progress chart.</p>');
    }
    return;
  }

  wrap.style.display = "block";
  const unit = kind === "timed" ? "seconds" : kind === "bodyweight" ? "reps" : "kg";
  exerciseHistoryChart = new Chart(document.getElementById("modal-history-chart"), {
    type: "line",
    data: {
      labels: sessions.map(s => prettyDate(s.date)),
      datasets: [{
        label: `Best set (${unit})`,
        data: sessions.map(s => s.value),
        borderColor: "#e8dcc4",
        backgroundColor: "rgba(232,220,196,0.12)",
        fill: true,
        tension: 0.3,
        pointRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: false, title: { display: true, text: unit } }
      }
    }
  });
}

// ==============================================
// 6. VIEW / EDIT / DELETE PAST WORKOUTS
// ==============================================
let editingWorkout = null;   // a copy, so Cancel throws changes away
let showAllHistory = false;

function workoutTotals(w) {
  let sets = 0, volume = 0;
  (w.exercises || []).forEach(ex => (ex.sets || []).forEach(s => {
    if (!s.completed) return;
    sets++;
    volume += (Number(s.weight) || 0) * (Number(s.reps) || 0);
  }));
  return { sets, volume: Math.round(volume * 10) / 10 };
}

// Older or hand-made entries can be missing fields; fill them in once.
function repairWorkoutLogs() {
  (state.workouts || []).forEach((w, i) => {
    if (!w.id) w.id = `workout-${workoutTimestamp(w) || Date.now()}-${i}`;
    if (!w.dateStr && w.startTime) w.dateStr = w.startTime.split("T")[0];
    if (!w.exercises) w.exercises = [];
    const totals = workoutTotals(w);
    w.totalSets = totals.sets;
    w.totalVolume = totals.volume;
    if (!w.duration) w.duration = 0;
    if (!w.name) w.name = "Workout";
  });
}

function toggleAllHistory() {
  showAllHistory = !showAllHistory;
  renderRecentHistoryLogs();
}

function openWorkoutHistory(id) {
  const w = (state.workouts || []).find(x => x.id === id);
  if (!w) return;
  editingWorkout = JSON.parse(JSON.stringify(w));
  renderWorkoutEditor();
  document.getElementById("workout-history-modal").classList.add("active");
}

function closeWorkoutHistory() {
  editingWorkout = null;
  document.getElementById("workout-history-modal").classList.remove("active");
}

function renderWorkoutEditor() {
  const w = editingWorkout;
  const body = document.getElementById("workout-history-body");
  const exercisesHtml = (w.exercises || []).map((ex, exIndex) => {
    const kind = exerciseKind(ex.id);
    const rows = (ex.sets || []).map((set, setIndex) => {
      const handler = field => `onchange="editWorkoutSet(${exIndex}, ${setIndex}, '${field}', this.value)"`;
      return `<tr class="set-row ${set.completed ? "completed" : ""}">
          <td class="set-num">${setIndex + 1}</td>
          ${setInputsHtml(kind, set, handler)}
          <td><div class="set-checkbox ${set.completed ? "checked" : ""}" onclick="toggleEditSet(${exIndex}, ${setIndex})"><i data-lucide="check"></i></div></td>
          <td><button type="button" class="icon-link" title="Delete set" onclick="deleteEditSet(${exIndex}, ${setIndex})"><i data-lucide="trash-2"></i></button></td>
        </tr>`;
    }).join("");
    return `<div class="log-exercise-item">
        <div class="log-exercise-header">
          <span class="log-exercise-title">${escapeHtml(ex.name)}</span>
          <button type="button" class="btn btn-secondary btn-small" onclick="deleteEditExercise(${exIndex})">Remove</button>
        </div>
        <table class="log-sets-table"><thead><tr>${setTableHeadings(kind)}</tr></thead><tbody>${rows}</tbody></table>
        <button type="button" class="btn btn-secondary btn-small" style="margin-top:0.75rem" onclick="addEditSet(${exIndex})">+ Add Set</button>
      </div>`;
  }).join("") || '<p class="empty-note">This workout has no exercises.</p>';

  const totals = workoutTotals(w);
  body.innerHTML = `
    <h3 style="margin-bottom:1rem">Workout details</h3>
    <div class="history-edit-grid">
      <div class="form-group"><label for="hist-name">Name</label>
        <input type="text" id="hist-name" maxlength="80" value="${escapeHtml(w.name || "")}"></div>
      <div class="form-group"><label for="hist-date">Date</label>
        <input type="date" id="hist-date" value="${escapeHtml(w.dateStr || "")}" max="${getTodayDateString()}"></div>
      <div class="form-group"><label for="hist-mins">Duration (min)</label>
        <input type="number" id="hist-mins" min="0" value="${Math.round((w.duration || 0) / 60)}"></div>
    </div>
    <p class="history-edit-totals" id="hist-totals">${totals.sets} completed sets &middot; ${totals.volume.toLocaleString()} kg volume</p>
    ${exercisesHtml}
    <div class="history-edit-actions">
      <button type="button" class="btn btn-danger" onclick="deleteEditedWorkout()"><i data-lucide="trash-2"></i> Delete workout</button>
      <span style="flex:1"></span>
      <button type="button" class="btn btn-secondary" onclick="closeWorkoutHistory()">Cancel</button>
      <button type="button" class="btn btn-primary" onclick="saveEditedWorkout()">Save changes</button>
    </div>`;
  lucide.createIcons();
}

// Keep the typed name/date/duration when the editor redraws.
function keepEditorFields() {
  const name = document.getElementById("hist-name");
  if (!name || !editingWorkout) return;
  editingWorkout.name = name.value;
  editingWorkout.dateStr = document.getElementById("hist-date").value || editingWorkout.dateStr;
  editingWorkout.duration = (parseInt(document.getElementById("hist-mins").value) || 0) * 60;
}

function editWorkoutSet(exIndex, setIndex, field, value) {
  const set = editingWorkout.exercises[exIndex].sets[setIndex];
  set[field] = Math.max(0, parseFloat(value) || 0);
  const totals = workoutTotals(editingWorkout);
  document.getElementById("hist-totals").innerHTML =
    `${totals.sets} completed sets &middot; ${totals.volume.toLocaleString()} kg volume`;
}

function toggleEditSet(exIndex, setIndex) {
  keepEditorFields();
  const set = editingWorkout.exercises[exIndex].sets[setIndex];
  set.completed = !set.completed;
  renderWorkoutEditor();
}

function deleteEditSet(exIndex, setIndex) {
  keepEditorFields();
  editingWorkout.exercises[exIndex].sets.splice(setIndex, 1);
  renderWorkoutEditor();
}

function addEditSet(exIndex) {
  keepEditorFields();
  const ex = editingWorkout.exercises[exIndex];
  const last = ex.sets[ex.sets.length - 1];
  ex.sets.push(last ? { ...last } : { ...defaultSet(ex.id), completed: true });
  renderWorkoutEditor();
}

function deleteEditExercise(exIndex) {
  keepEditorFields();
  editingWorkout.exercises.splice(exIndex, 1);
  renderWorkoutEditor();
}

function saveEditedWorkout() {
  keepEditorFields();
  const w = editingWorkout;
  const index = state.workouts.findIndex(x => x.id === w.id);
  if (index === -1) return closeWorkoutHistory();

  const original = state.workouts[index];
  if (w.dateStr !== original.dateStr) {
    // Moved to another day: keep the time of day, change the date.
    const time = (original.startTime || "T12:00:00.000Z").split("T")[1] || "12:00:00.000Z";
    w.startTime = `${w.dateStr}T${time}`;
  }
  if (w.startTime) {
    w.endTime = new Date(new Date(w.startTime).getTime() + (w.duration || 0) * 1000).toISOString();
  }
  w.name = (w.name || "").trim() || "Workout";
  const totals = workoutTotals(w);
  w.totalSets = totals.sets;
  w.totalVolume = totals.volume;

  state.workouts[index] = w;
  saveStateToLocalStorage();
  closeWorkoutHistory();
  refreshAfterHistoryChange();
  showToast("Workout updated.", "cream");
}

function deleteEditedWorkout() {
  if (!editingWorkout) return;
  if (!confirm(`Delete "${editingWorkout.name}"? This cannot be undone.`)) return;
  state.workouts = state.workouts.filter(x => x.id !== editingWorkout.id);
  saveStateToLocalStorage();
  closeWorkoutHistory();
  refreshAfterHistoryChange();
  showToast("Workout deleted.", "chalk");
}

function refreshAfterHistoryChange() {
  renderRecentHistoryLogs();
  const tab = window.location.hash.replace("#", "") || "dashboard";
  if (tab === "dashboard") renderDashboardView();
  if (tab === "progress") initProgressCharts();
}

// ==============================================
// 7. EDITABLE GOALS
// ==============================================
const GOAL_TYPES = {
  Weight:      { icon: "scale",    label: "Target bodyweight (kg)", step: 0.1 },
  Consistency: { icon: "calendar", label: "Workouts per week",      step: 1 },
  Hydration:   { icon: "droplet",  label: "Water per day (ml)",     step: 250 },
  Lift:        { icon: "dumbbell", label: "Target weight (kg)",     step: 0.5 }
};
let editingGoalId = null;

function latestBodyweight() {
  const logs = [...(state.weightLogs || [])].sort((a, b) => a.date.localeCompare(b.date));
  return logs.length ? Number(logs[logs.length - 1].weight) : Number(state.profile.weight);
}

function newGoal(type, target, exerciseId) {
  const goal = { id: "goal-" + Date.now() + "-" + Math.floor(Math.random() * 1000), type, target: Number(target), dateCreated: getTodayDateString() };
  if (type === "Weight") goal.startValue = latestBodyweight();
  if (type === "Lift") goal.exerciseId = exerciseId;
  goal.title = goalTitle(goal);
  return goal;
}

function goalTitle(goal) {
  const t = Number(goal.target);
  if (goal.type === "Weight") return `Reach ${t} kg bodyweight`;
  if (goal.type === "Consistency") return `Train ${t} times a week`;
  if (goal.type === "Hydration") return `Drink ${t.toLocaleString()} ml of water a day`;
  if (goal.type === "Lift") {
    const ex = EXERCISES.find(e => e.id === goal.exerciseId);
    return `${ex ? ex.name : "Lift"}: ${t} kg`;
  }
  return goal.title || "Goal";
}

// Live progress, always worked out from the logs (never stored stale).
function computeGoal(goal) {
  const target = Number(goal.target) || 0;
  let current = 0, pct = 0, detail = "";
  if (goal.type === "Weight") {
    current = latestBodyweight();
    const start = goal.startValue !== undefined ? Number(goal.startValue) : current;
    if (Math.abs(start - target) < 0.05) pct = Math.abs(current - target) <= 0.25 ? 100 : 0;
    else pct = ((start - current) / (start - target)) * 100;
    detail = `${current} kg now · started at ${start} kg`;
  } else if (goal.type === "Consistency") {
    current = getWeeklyWorkoutCount();
    pct = target ? (current / target) * 100 : 0;
    detail = `${current} of ${target} this week`;
  } else if (goal.type === "Hydration") {
    const today = state.nutrition[getTodayDateString()];
    current = today ? today.water || 0 : 0;
    pct = target ? (current / target) * 100 : 0;
    detail = `${current.toLocaleString()} of ${target.toLocaleString()} ml today`;
  } else if (goal.type === "Lift") {
    const best = bestSetFor(goal.exerciseId);
    current = best ? Number(best.set.weight) || 0 : 0;
    pct = target ? (current / target) * 100 : 0;
    detail = best ? `Best so far: ${current} kg × ${best.set.reps}` : "Not logged yet";
  } else {
    current = Number(goal.current) || 0;
    pct = target ? (current / target) * 100 : 0;
    detail = `${current} / ${target} ${goal.unit || ""}`;
  }
  pct = Math.max(0, Math.min(100, Math.round(pct)));
  return { current, pct, detail };
}

function renderGoals() {
  const box = document.getElementById("dash-goals-container");
  if (!box) return;
  const goals = state.goals || [];
  if (goals.length === 0) {
    box.innerHTML = '<p class="empty-note">No goals yet. Add one to track it here.</p>';
    return;
  }
  box.innerHTML = goals.map(goal => {
    const info = GOAL_TYPES[goal.type] || { icon: "target" };
    const g = computeGoal(goal);
    goal.current = g.current;          // kept for the coach summary
    goal.completed = g.pct >= 100;
    return `<div class="goal-card-item">
        <div class="goal-header-row">
          <div style="display:flex; align-items:center; gap:0.5rem; min-width:0">
            <i data-lucide="${info.icon}" style="width:18px; height:18px; color:var(--chalk); flex-shrink:0"></i>
            <span class="goal-title-lbl">${escapeHtml(goalTitle(goal))}</span>
            ${g.pct >= 100 ? '<span class="goal-done-tag">Done</span>' : ""}
          </div>
          <div style="display:flex; align-items:center; gap:0.5rem">
            <span class="goal-percent-lbl">${g.pct}%</span>
            <button type="button" class="icon-link" title="Edit goal" onclick="openGoalModal('${goal.id}')"><i data-lucide="pencil"></i></button>
          </div>
        </div>
        <div class="goal-progress-bar-outer"><div class="goal-progress-bar-inner" style="width:${g.pct}%"></div></div>
        <span class="goal-detail">${escapeHtml(g.detail)}</span>
      </div>`;
  }).join("");
}

function openGoalModal(goalId) {
  editingGoalId = goalId || null;
  const goal = (state.goals || []).find(g => g.id === goalId);
  const picker = document.getElementById("goal-exercise");
  if (!picker.options.length) {
    picker.innerHTML = EXERCISES.filter(e => exerciseKind(e.id) === "weighted")
      .map(e => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join("");
  }
  document.getElementById("goal-modal-title").textContent = goal ? "Edit goal" : "Add a goal";
  document.getElementById("goal-type").value = goal ? goal.type : "Weight";
  document.getElementById("goal-type").disabled = Boolean(goal);
  document.getElementById("goal-delete-btn").style.display = goal ? "inline-flex" : "none";
  if (goal && goal.exerciseId) picker.value = goal.exerciseId;
  document.getElementById("goal-target").value = goal ? goal.target : "";
  updateGoalForm(!goal);
  document.getElementById("goal-modal").classList.add("active");
}

function closeGoalModal() {
  document.getElementById("goal-modal").classList.remove("active");
}

function updateGoalForm(fillSuggestion) {
  const type = document.getElementById("goal-type").value;
  const info = GOAL_TYPES[type];
  const target = document.getElementById("goal-target");
  document.getElementById("goal-target-label").textContent = info.label;
  target.step = info.step;
  document.getElementById("goal-exercise-group").style.display = type === "Lift" ? "flex" : "none";

  let hint = "";
  if (type === "Weight") hint = `You weigh ${latestBodyweight()} kg now. Progress is measured from today's weight.`;
  if (type === "Consistency") hint = "Counted Monday to Sunday.";
  if (type === "Hydration") hint = "This also becomes the daily target on the Nutrition page.";
  if (type === "Lift") {
    const best = bestSetFor(document.getElementById("goal-exercise").value);
    hint = best ? `Your best so far is ${best.set.weight} kg × ${best.set.reps}.` : "You have not logged this exercise yet.";
  }
  document.getElementById("goal-form-hint").textContent = hint;

  if (fillSuggestion === true) {
    if (type === "Consistency") target.value = 3;
    else if (type === "Hydration") target.value = getWaterTarget();
    else target.value = "";
  }
}

function saveGoal(event) {
  event.preventDefault();
  const type = document.getElementById("goal-type").value;
  const target = parseFloat(document.getElementById("goal-target").value);
  if (!(target > 0)) return;
  const exerciseId = document.getElementById("goal-exercise").value;
  if (!state.goals) state.goals = [];

  let goal = state.goals.find(g => g.id === editingGoalId);
  // Only one bodyweight, weekly and water goal at a time: adding another
  // of those just updates the existing one.
  if (!goal && type !== "Lift") goal = state.goals.find(g => g.type === type);

  if (goal) {
    if (goal.type === "Weight" && Number(goal.target) !== target) goal.startValue = latestBodyweight();
    goal.target = target;
    if (type === "Lift") goal.exerciseId = exerciseId;
    goal.title = goalTitle(goal);
  } else {
    goal = newGoal(type, target, exerciseId);
    state.goals.push(goal);
  }
  if (type === "Hydration") state.profile.waterTarget = target;

  saveStateToLocalStorage();
  closeGoalModal();
  renderGoals();
  lucide.createIcons();
  showToast("Goal saved.", "cream");
}

function deleteGoal() {
  if (!editingGoalId) return;
  state.goals = state.goals.filter(g => g.id !== editingGoalId);
  saveStateToLocalStorage();
  closeGoalModal();
  renderGoals();
  lucide.createIcons();
  showToast("Goal removed.", "chalk");
}

// ==============================================
// 8. QUICK-ADD COMMON FOODS
// ==============================================
// Typical values for one ordinary serving. Home cooking varies a lot
// (oil, portion size), so these are approximate and labelled as such.
// [name, serving, kcal, protein g, carbs g, fat g]
const COMMON_FOODS = [
  ["Roti / chapati", "1 medium", 120, 3, 18, 4],
  ["Plain paratha", "1", 230, 5, 30, 10],
  ["Aloo paratha", "1", 300, 6, 42, 12],
  ["White rice, cooked", "1 cup", 205, 4, 45, 0],
  ["Brown rice, cooked", "1 cup", 215, 5, 45, 2],
  ["Dal, cooked", "1 katori (150 g)", 150, 9, 20, 4],
  ["Rajma curry", "1 katori (150 g)", 180, 9, 25, 5],
  ["Chole", "1 katori (150 g)", 210, 9, 28, 7],
  ["Mixed veg sabzi", "1 katori", 120, 3, 12, 7],
  ["Paneer", "100 g", 265, 18, 4, 20],
  ["Tofu", "100 g", 145, 15, 3, 9],
  ["Soya chunks, dry", "30 g", 105, 16, 10, 0],
  ["Khichdi", "1 plate (250 g)", 300, 11, 48, 7],
  ["Chicken biryani", "1 plate (300 g)", 500, 25, 60, 18],
  ["Poha", "1 plate", 250, 5, 44, 6],
  ["Upma", "1 plate", 250, 6, 38, 8],
  ["Idli", "1 piece", 60, 2, 12, 0],
  ["Plain dosa", "1", 160, 4, 27, 4],
  ["Masala dosa", "1", 350, 7, 50, 14],
  ["Sambar", "1 katori", 120, 5, 17, 4],
  ["Samosa", "1", 260, 4, 30, 14],
  ["Egg, boiled", "1 large", 78, 6, 1, 5],
  ["Omelette", "2 eggs", 190, 13, 1, 15],
  ["Chicken breast, cooked", "100 g", 165, 31, 0, 4],
  ["Chicken curry", "1 katori (150 g)", 240, 22, 6, 14],
  ["Fish, grilled", "100 g", 140, 26, 0, 4],
  ["Milk, toned", "1 glass (250 ml)", 150, 8, 12, 8],
  ["Curd / dahi", "1 katori (150 g)", 90, 5, 7, 5],
  ["Chai with milk & sugar", "1 cup", 80, 2, 11, 3],
  ["Whey protein", "1 scoop (30 g)", 120, 24, 3, 2],
  ["Oats, dry", "40 g", 150, 5, 27, 3],
  ["Bread, white", "1 slice", 75, 2, 14, 1],
  ["Bread, brown", "1 slice", 70, 3, 12, 1],
  ["Peanut butter", "1 tbsp", 95, 4, 3, 8],
  ["Peanuts, roasted", "30 g", 170, 7, 5, 14],
  ["Almonds", "10 pieces", 70, 3, 2, 6],
  ["Ghee", "1 tsp", 45, 0, 0, 5],
  ["Banana", "1 medium", 105, 1, 27, 0],
  ["Apple", "1 medium", 95, 0, 25, 0],
  ["Orange", "1 medium", 62, 1, 15, 0],
  ["Mango", "1 cup sliced", 100, 1, 25, 1],
  ["Potato, boiled", "1 medium", 130, 3, 30, 0],
  ["Sweet potato, boiled", "1 medium", 115, 2, 27, 0]
].map(([name, serving, calories, protein, carbs, fats]) => ({ name, serving, calories, protein, carbs, fats }));

function renderQuickFoods() {
  const list = document.getElementById("quick-food-list");
  if (!list) return;
  const query = (document.getElementById("quick-food-search").value || "").trim().toLowerCase();
  const matches = COMMON_FOODS
    .map((food, index) => ({ food, index }))
    .filter(({ food }) => !query || food.name.toLowerCase().includes(query));
  const shown = query ? matches : matches.slice(0, 8);
  list.innerHTML = shown.length
    ? shown.map(({ food, index }) => `
        <button type="button" class="quick-food" onclick="quickAddFood(${index})" title="Add ${escapeHtml(food.name)}">
          <span class="quick-food-name">${escapeHtml(food.name)} <small>${escapeHtml(food.serving)}</small></span>
          <span class="quick-food-macros">${food.calories} kcal &middot; P ${food.protein} &middot; C ${food.carbs} &middot; F ${food.fats}</span>
          <i data-lucide="plus"></i>
        </button>`).join("")
    : '<p class="empty-note">No match. Type the food into the form below instead.</p>';
  lucide.createIcons();
}

function quickAddFood(index) {
  const food = COMMON_FOODS[index];
  if (!food) return;
  const servings = parseFloat(document.getElementById("quick-food-servings").value) || 1;
  const round = n => Math.round(n * servings);
  addFoodToToday({
    name: `${food.name} (${servings === 1 ? "" : servings + " × "}${food.serving})`,
    calories: round(food.calories),
    protein: round(food.protein),
    carbs: round(food.carbs),
    fats: round(food.fats)
  });
}

function addFoodToToday(item) {
  const today = getTodayDateString();
  if (!state.nutrition[today]) {
    state.nutrition[today] = { calories: 0, protein: 0, carbs: 0, fats: 0, water: 0, foods: [] };
  }
  const log = state.nutrition[today];
  if (!log.foods) log.foods = [];
  log.foods.push(item);
  log.calories += item.calories;
  log.protein += item.protein;
  log.carbs += item.carbs;
  log.fats += item.fats;
  saveStateToLocalStorage();
  showToast(`Food logged: ${item.name}`, "cream");
  renderNutritionView();
}

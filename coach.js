// ============================================================
// coach.js - The AI Coach "brain"
// ============================================================
// This file connects FitTrack's AI Coach chat to a real AI model.
// Only ONE of these settings is needed (checked in this order):
//   GROQ_API_KEY        - Groq, FREE tier (sign up at console.groq.com)
//   GEMINI_API_KEY      - Google Gemini (free tier for some accounts)
//   ANTHROPIC_API_KEY   - Claude (paid)
//   OPENAI_API_KEY      - ChatGPT's models (paid)
//
// WHY THIS RUNS ON THE SERVER, NOT IN THE BROWSER
// An API key is like a password that is billed to your account. Anything
// inside /public is downloaded by every visitor, so a key placed there
// could be copied and used by anyone, at your cost. Instead the key lives
// only on the server (in the .env file locally, or in Render's
// "Environment" settings online). The browser asks OUR server, and our
// server asks the AI. The key never leaves the server.
//
// Flow:  browser --POST /api/coach--> server.js --> askCoach() --> AI
// ============================================================

const fs = require("fs");
const path = require("path");
const vm = require("vm");

// Default models. Haiku / Luna are the fast, low-cost models of each
// company, which suits a chat window. Change them without editing code
// by setting GROQ_MODEL, GEMINI_MODEL, ANTHROPIC_MODEL or
// OPENAI_MODEL in .env.
const DEFAULT_CLAUDE_MODEL = "claude-haiku-5-5";
const DEFAULT_OPENAI_MODEL = "gpt-6-luna";
const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b"; // free on Groq's Free plan

// How long we wait for the AI before giving up (milliseconds).
const AI_TIMEOUT_MS = 30000;

// ------------------------------------------------------------
// LOAD THE EXERCISE LIST
// ------------------------------------------------------------
// The 25 exercises are defined once, in public/js/exercises.js, for the
// browser. Rather than copy them here (and risk the two lists drifting
// apart), we run that file in a small sandbox with Node's "vm" module and
// read the EXERCISES array it creates. The coach then knows the exact ids
// it is allowed to suggest.
function loadExercises() {
  const file = path.join(__dirname, "public", "js", "exercises.js");
  const code = fs.readFileSync(file, "utf8");
  return vm.runInNewContext(code + "\nEXERCISES;");
}
const EXERCISES = loadExercises();
const EXERCISE_IDS = new Set(EXERCISES.map((ex) => ex.id));

// ------------------------------------------------------------
// WHICH AI IS SWITCHED ON?
// ------------------------------------------------------------
function getProvider() {
  if (process.env.GROQ_API_KEY) return "groq";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  if (process.env.OPENAI_API_KEY) return "openai";
  return null; // no key -> the browser falls back to its built-in replies
}

// ------------------------------------------------------------
// THE SYSTEM PROMPT - the coach's instructions
// ------------------------------------------------------------
// This text is sent before the conversation. It tells the AI who it is,
// who it is talking to, and how to format its answer for our chat window.
// The coach answers questions on ANY topic, with extra expertise in fitness.
function buildSystemPrompt(profile, activity) {
  const exerciseList = EXERCISES.map(
    (ex) => `${ex.id} (${ex.name}, ${ex.muscleGroup}, ${ex.equipment})`
  ).join("\n");

  return `You are the FitTrack AI Coach, a friendly, knowledgeable assistant inside the FitTrack fitness app. Your speciality is fitness, but you are a general-purpose assistant: answer ANY question the user asks, on any topic (school work, coding, general knowledge, advice, writing, maths, anything), as helpfully and accurately as you can.

About the user (from their FitTrack profile):
- Name: ${profile.name || "unknown"}
- Goal: ${profile.goal || "not set"}
- Activity level: ${profile.activityLevel || "not set"}
- Height: ${profile.height ? profile.height + " cm" : "not set"}
- Weight: ${profile.weight ? profile.weight + " kg" : "not set"}
- Daily calorie target: ${profile.calorieTarget ? profile.calorieTarget + " kcal" : "not set"}

The user's recent activity in FitTrack (from their own logs):
${activity || "No workouts or meals logged yet."}

How to answer:
- Answer every question directly, whatever the topic. Do not refuse or redirect a question just because it is not about fitness.
- Match the length to the question: a quick answer for a simple question, more detail when it is needed.
- Use plain text. You may use **bold**, and lists where each item starts with "- ". Never use tables, "#" headings or code blocks: the chat window cannot show them.
- For fitness and health questions, use the user's profile and recent activity to personalise the advice (for example, notice which muscle groups they trained recently, how consistent they have been, or how their nutrition compares to their targets). Only mention their activity when it is relevant to the question.
- Safety: for pain, injury, medical conditions, pregnancy or eating concerns, give general guidance and recommend seeing a doctor or physiotherapist. Never give extreme diets or very low calorie targets.

Exercises in the FitTrack library (id, name, muscle group, equipment):
${exerciseList}

When you recommend a workout built from these exercises, add ONE final line in exactly this format so the app can show a "Load workout" button:
WORKOUT: <short workout name> | <id>, <id>, <id>
Only use ids from the list above. Leave the line out when you are not recommending a workout.`;
}

// ------------------------------------------------------------
// CALLING CLAUDE (Anthropic Messages API)
// ------------------------------------------------------------
async function askClaude(system, messages) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_CLAUDE_MODEL,
      max_tokens: 2000,
      system,
      messages, // [{ role: "user" | "assistant", content: "..." }, ...]
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Claude API error ${response.status}: ${data.error?.message || "unknown"}`);
  }
  // The answer comes back as a list of "content blocks"; we join the text ones.
  return data.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

// ------------------------------------------------------------
// CALLING OPENAI (Responses API)
// ------------------------------------------------------------
async function askOpenAI(system, messages) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL,
      instructions: system,
      input: messages,
      max_output_tokens: 3000,
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`OpenAI API error ${response.status}: ${data.error?.message || "unknown"}`);
  }
  // The answer is inside "output": find the message items and join their text.
  return (data.output || [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content || [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text)
    .join("");
}

// ------------------------------------------------------------
// CALLING GROQ ("chat completions" format)
// ------------------------------------------------------------
// Groq accepts the request format that OpenAI made popular: a list of
// messages, with the instructions as the first "system" message. The
// function is written generally so another service using the same
// format could be added by changing only the address, key and model.
async function askChatCompletions({ url, key, model, extraHeaders, label }, system, messages) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, ...messages],
      max_tokens: 2000,
    }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  // Read the reply as text first, so that if it is not the JSON we
  // expect we can still say what came back (useful when debugging).
  const raw = await response.text();
  let data = {};
  try { data = JSON.parse(raw); } catch (err) { /* not JSON */ }
  if (!response.ok) {
    throw new Error(`${label} error ${response.status}: ${data.error?.message || data.message || raw.slice(0, 200)}`);
  }
  // Usually "content" is a string, but some models send a list of parts.
  const content = data.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map((part) => part.text || "").join("")
    : (content || "");
  if (!text.trim()) {
    throw new Error(`${label} sent an empty reply (status ${response.status}, ` +
      `type ${response.headers.get("content-type")}): ${raw.slice(0, 300)}`);
  }
  return text;
}

function askGroq(system, messages) {
  return askChatCompletions({
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
    label: "Groq",
  }, system, messages);
}

// ------------------------------------------------------------
// CALLING GEMINI (Google generateContent API)
// ------------------------------------------------------------
// Gemini calls the AI's side of the chat "model" instead of "assistant",
// and wraps each message's text in a "parts" list.
async function askGemini(system, messages) {
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        generationConfig: { maxOutputTokens: 2000 },
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    }
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Gemini API error ${response.status}: ${data.error?.message || "unknown"}`);
  }
  const parts = data.candidates?.[0]?.content?.parts || [];
  return parts.map((part) => part.text || "").join("");
}

// ------------------------------------------------------------
// PICK OUT THE "WORKOUT:" LINE
// ------------------------------------------------------------
// If the AI suggested a workout, it ends with e.g.
//   WORKOUT: Upper Body Blast | push-up, pull-up, plank
// We remove that line from the visible reply and return it separately,
// keeping only ids that really exist in our library.
function extractWorkout(text) {
  const match = text.match(/^\s*WORKOUT:\s*(.+?)\s*\|\s*(.+)\s*$/im);
  if (!match) return { reply: text.trim(), workout: null };

  const name = match[1].trim().slice(0, 60);
  const ids = match[2]
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter((id) => EXERCISE_IDS.has(id));

  const reply = text.replace(match[0], "").trim();
  return { reply, workout: ids.length ? { name, exerciseIds: ids } : null };
}

// ------------------------------------------------------------
// THE ONE FUNCTION server.js CALLS
// ------------------------------------------------------------
// history: earlier messages in this chat, oldest first
// message: what the user just typed
// profile: their FitTrack profile (goal, weight, ...)
// activity: a short text summary of their recent workouts and nutrition,
//           written by the browser (see summariseRecentActivity in app.js)
async function askCoach({ message, history, profile, activity }) {
  const provider = getProvider();
  if (!provider) {
    const err = new Error("No AI API key configured");
    err.code = "NOT_CONFIGURED";
    throw err;
  }

  // Keep only well-formed recent messages (the last 10) so a long chat
  // does not make every request slower and more expensive.
  const cleanHistory = (Array.isArray(history) ? history : [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  const messages = [...cleanHistory, { role: "user", content: message }];
  // Keep the activity summary short so a huge log cannot bloat every request.
  const activityText = typeof activity === "string" ? activity.slice(0, 2500) : "";
  const system = buildSystemPrompt(profile || {}, activityText);

  let text;
  if (provider === "groq") text = await askGroq(system, messages);
  else if (provider === "gemini") text = await askGemini(system, messages);
  else if (provider === "claude") text = await askClaude(system, messages);
  else text = await askOpenAI(system, messages);

  return { ...extractWorkout(text), provider };
}

module.exports = { askCoach, getProvider };

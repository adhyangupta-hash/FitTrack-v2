// ============================================================
// rateLimit.js - "too many tries, please wait"
// ============================================================
// A rate limiter counts how many times something happened recently and
// says "stop" once a limit is reached. FitTrack uses it to:
//   - stop password guessing (only a few wrong passwords in a row),
//   - stop one person creating hundreds of accounts,
//   - stop the AI Coach being spammed (which would use up the free quota).
//
// HOW IT WORKS
// For each "key" (for example an IP address + email) we keep a list of
// the times it was used. Times older than the window (e.g. 15 minutes)
// are thrown away. If what is left reaches the limit, the action is
// blocked until the oldest attempt falls out of the window.
//
// The lists live in the server's memory (a Map), so they reset if the
// server restarts. That is fine for a small site like this one.
// ============================================================

function createLimiter({ max, windowMs }) {
  const hits = new Map(); // key -> array of timestamps (milliseconds)

  // Only keep the timestamps that are still inside the window.
  function recent(key, now) {
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  }

  // Every 10 minutes, tidy away keys that have gone quiet so the Map
  // does not slowly fill up the server's memory.
  // (.unref() means this timer will not keep Node running on its own.)
  setInterval(() => {
    const now = Date.now();
    for (const key of hits.keys()) recent(key, now);
  }, 10 * 60 * 1000).unref();

  return {
    // Is this key currently blocked? Returns how many seconds to wait (0 = not blocked).
    retryAfter(key) {
      const now = Date.now();
      const list = recent(key, now);
      if (list.length < max) return 0;
      return Math.ceil((list[0] + windowMs - now) / 1000);
    },
    // Record one more use of this key.
    hit(key) {
      const now = Date.now();
      const list = recent(key, now);
      list.push(now);
      hits.set(key, list);
    },
    // Forget a key completely (e.g. after a successful login).
    reset(key) {
      hits.delete(key);
    },
  };
}

// Turn a number of seconds into friendly words: "45 seconds", "3 minutes".
function waitText(seconds) {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

module.exports = { createLimiter, waitText };

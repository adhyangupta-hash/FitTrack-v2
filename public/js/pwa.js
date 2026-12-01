// ============================================================
// pwa.js - lets FitTrack be installed like an app
// ============================================================
// Registers the service worker (sw.js). Once it is registered, phones
// and computers offer "Add to Home Screen" / "Install", and FitTrack then
// opens full-screen with its own icon, like a normal app.
// Service workers only run on secure sites (https://) or on localhost.
// ============================================================
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("Could not register the service worker:", err);
    });
  });
}

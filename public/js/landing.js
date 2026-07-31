// ============================================================
// landing.js - all the movement on the marketing page
// ============================================================
// Nine small, independent jobs:
//   1. Respect "reduce motion" if the visitor has asked for it
//   2. Scroll progress bar along the top
//   3. Navbar turning from see-through to frosted glass
//   4. Mobile hamburger menu
//   5. Smooth scrolling for the on-page links
//   6. Reveal-on-scroll animations (IntersectionObserver)
//   7. Counting-up statistics
//   8. Parallax on the hero
//   9. Testimonial carousel
//
// IntersectionObserver is the key idea used in jobs 6 and 7. It is a
// built-in browser tool that watches elements and tells us the moment
// they scroll into view. It is far cheaper than checking positions on
// every single scroll event.
// ============================================================

// ------------------------------------------------------------
// 1. REDUCED MOTION CHECK
// ------------------------------------------------------------
// Some people turn animation down in their operating system settings.
// window.matchMedia lets JavaScript read that same setting the CSS uses.
//
// Very old browsers have no matchMedia at all, so we check it exists
// before calling it rather than letting the whole file crash.
const prefersReducedMotion =
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ------------------------------------------------------------
// 1b. TURN THE REVEAL ANIMATION ON
// ------------------------------------------------------------
// The CSS only hides a .reveal section when <html> carries the class
// "js-reveal". We add it here, and ONLY if this browser has
// IntersectionObserver to put the sections back again.
//
// This ordering matters: the page is readable by default and JavaScript
// opts into the animation. If anything below this line throws, or the
// browser is too old, the visitor still sees a complete page instead of
// blank space where the content should be.
// Does this browser have IntersectionObserver at all? Every scroll
// animation on this page depends on it, so it is checked once here and
// the answer reused, rather than assuming it exists and crashing.
const hasObserver = "IntersectionObserver" in window;

const canAnimateReveals = hasObserver && !prefersReducedMotion;

if (canAnimateReveals) {
  document.documentElement.classList.add("js-reveal");
}

// Belt and braces: if for any reason a section has not been revealed a
// few seconds after the page loads, show everything. A visitor must
// never be left staring at an empty screen.
function revealEverything() {
  document.querySelectorAll(".reveal").forEach(function (el) {
    el.classList.add("is-visible");
  });
}
window.setTimeout(revealEverything, 3000);

// ------------------------------------------------------------
// 2. SCROLL PROGRESS BAR
// ------------------------------------------------------------
const progressBar = document.getElementById("scroll-progress");
const nav = document.getElementById("nav");

// Looked up here rather than further down the file on purpose.
// onScroll() below calls applyParallax(), which uses this variable, and
// onScroll() runs immediately at load. A `const` cannot be read before
// the line that creates it, so declaring this later would throw
// "Cannot access 'parallaxEl' before initialization" and stop the whole
// script - taking the scroll animations down with it.
const parallaxEl = document.querySelector("[data-parallax]");

function onScroll() {
  // How far down the page we are, as a fraction from 0 to 1.
  //   scrollY               = pixels scrolled so far
  //   scrollHeight          = total height of the page
  //   innerHeight           = height of the visible window
  // Subtracting innerHeight means the bar reaches 100% exactly at the
  // bottom of the page rather than being permanently short.
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const fraction = scrollable > 0 ? window.scrollY / scrollable : 0;

  progressBar.style.width = fraction * 100 + "%";

  // 3. NAVBAR: solid once we have scrolled past the top of the hero.
  nav.classList.toggle("is-solid", window.scrollY > 60);

  // 8. PARALLAX (handled here so we only listen to scroll once)
  applyParallax();
}

// { passive: true } promises the browser we will not block the scroll,
// which lets it keep scrolling smoothly while our code runs.
window.addEventListener("scroll", onScroll, { passive: true });
onScroll(); // run once at load, in case the page opens part-way down

// ------------------------------------------------------------
// 4. MOBILE MENU
// ------------------------------------------------------------
const burger = document.getElementById("nav-burger");
const navLinks = document.getElementById("nav-links");

burger.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("is-open");
  burger.classList.toggle("is-open", isOpen);
  // aria-expanded tells screen readers whether the menu is open.
  burger.setAttribute("aria-expanded", isOpen);
});

// Tapping any link inside the menu should close it again.
navLinks.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("is-open");
    burger.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
  });
});

// ------------------------------------------------------------
// 5. SMOOTH SCROLL FOR ON-PAGE LINKS
// ------------------------------------------------------------
// CSS already has scroll-behavior: smooth, but doing it in JavaScript
// too lets us offset the landing position so the fixed navbar does not
// cover the heading we just jumped to.
document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    const href = link.getAttribute("href");

    // The footer's placeholder links are written as href="#", which is a
    // perfectly normal "goes nowhere" link. But "#" on its own is NOT a
    // valid CSS selector, so passing it to querySelector throws an error
    // and would stop the rest of the page's JavaScript. Skip those.
    if (!href || href === "#") return;

    const target = document.querySelector(href);
    if (!target) return;

    event.preventDefault();

    // getBoundingClientRect().top is the distance from the top of the
    // window to the element. Adding scrollY converts it to a position
    // on the whole page; subtracting 70 leaves room for the navbar.
    const y = target.getBoundingClientRect().top + window.scrollY - 70;

    window.scrollTo({ top: y, behavior: prefersReducedMotion ? "auto" : "smooth" });
  });
});

// ------------------------------------------------------------
// 6. REVEAL ON SCROLL
// ------------------------------------------------------------
const revealItems = document.querySelectorAll(".reveal");

if (!canAnimateReveals) {
  // Either the visitor asked for less motion, or this browser has no
  // IntersectionObserver. Show everything immediately.
  revealEverything();
} else {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        // isIntersecting becomes true the moment any part of the element
        // enters the area we are watching.
        if (!entry.isIntersecting) return;

        entry.target.classList.add("is-visible");

        // Stop watching it. The animation should play once, not every
        // time the visitor scrolls back up and down.
        revealObserver.unobserve(entry.target);
      });
    },
    {
      // Start the animation slightly BEFORE the element reaches the
      // bottom edge of the screen, so it has finished by the time the
      // visitor is properly looking at it.
      threshold: 0.12,
      rootMargin: "0px 0px -60px 0px",
    }
  );

  revealItems.forEach((el) => revealObserver.observe(el));
}

// ------------------------------------------------------------
// 7. COUNTING-UP STATISTICS
// ------------------------------------------------------------
// Animate one number from 0 up to its target over 1.6 seconds.
function countUp(el) {
  const target = Number(el.dataset.count);      // data-count="25"  ->  25
  const suffix = el.dataset.suffix || "";        // data-suffix="+"  ->  "+"
  const duration = 1600;                         // milliseconds

  if (prefersReducedMotion) {
    el.textContent = target + suffix;
    return;
  }

  // requestAnimationFrame asks the browser to call our function again
  // just before the next screen repaint (about 60 times a second), which
  // is far smoother than setInterval.
  let startTime = null;

  function frame(now) {
    if (startTime === null) startTime = now;

    // progress goes from 0 to 1 across the duration.
    // Math.min stops it overshooting past 1 on a slow frame.
    const progress = Math.min((now - startTime) / duration, 1);

    // An "ease out" curve: quick at first, gently slowing at the end.
    const eased = 1 - Math.pow(1 - progress, 3);

    el.textContent = Math.round(target * eased) + suffix;

    if (progress < 1) requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

// Write a statistic's final value straight into the page, with no
// animation. Used when we cannot watch for the element scrolling in.
function showStatInstantly(el) {
  el.textContent = el.dataset.count + (el.dataset.suffix || "");
}

const statNumbers = document.querySelectorAll(".stat-num");

if (!hasObserver) {
  // Old browser: skip the animation, but the numbers must still be
  // correct. Leaving them reading "0" would be worse than no animation.
  statNumbers.forEach(showStatInstantly);
} else {
  // Only start counting when the numbers are actually on screen -
  // otherwise the animation finishes before anyone can see it.
  const statObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        countUp(entry.target);
        statObserver.unobserve(entry.target);   // count once only
      });
    },
    { threshold: 0.6 }
  );

  statNumbers.forEach((el) => statObserver.observe(el));
}

// ------------------------------------------------------------
// 7b. THE "HOW IT WORKS" CONNECTING LINE
// ------------------------------------------------------------
// The line is 0 pixels wide until the steps scroll into view, then it
// grows to full width (the growing itself is a CSS transition).
const stepsBlock = document.getElementById("steps");
const stepsLineFill = document.getElementById("steps-line-fill");

if (stepsBlock && stepsLineFill) {
  if (!hasObserver) {
    // No way to watch for it scrolling in, so just draw the finished line.
    stepsLineFill.style.width = "100%";
  } else {
    const lineObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          stepsLineFill.style.width = "100%";
          lineObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.4 }
    );
    lineObserver.observe(stepsBlock);
  }
}

// ------------------------------------------------------------
// 8. HERO PARALLAX
// ------------------------------------------------------------
// As the page scrolls down, the hero text drifts down a little more
// slowly than the background, which reads as depth.
// (parallaxEl itself is declared at the top of this file - see the note
//  there for why it cannot live down here.)
function applyParallax() {
  if (!parallaxEl || prefersReducedMotion) return;

  // Once the hero has scrolled away there is nothing to move, and
  // skipping the work keeps the rest of the page smooth.
  if (window.scrollY > window.innerHeight) return;

  const shift = window.scrollY * 0.22;          // move at 22% of scroll speed
  const fade = 1 - window.scrollY / (window.innerHeight * 0.9);

  parallaxEl.style.transform = "translateY(" + shift + "px)";
  parallaxEl.style.opacity = Math.max(fade, 0); // never go below fully clear
}

// If the visitor asked for reduced motion, stop the background video too.
const heroVideo = document.getElementById("hero-video");
if (heroVideo && prefersReducedMotion) {
  heroVideo.pause();
  heroVideo.removeAttribute("autoplay");
}

// ------------------------------------------------------------
// 9. TESTIMONIAL CAROUSEL
// ------------------------------------------------------------
const quotes = document.querySelectorAll(".quote");
const dots = document.querySelectorAll("#carousel-dots .dot");

let currentQuote = 0;
let carouselTimer = null;

function showQuote(index) {
  currentQuote = index;

  // Only the chosen card and its dot get the .is-active class.
  quotes.forEach((q, i) => q.classList.toggle("is-active", i === index));
  dots.forEach((d, i) => d.classList.toggle("is-active", i === index));
}

function nextQuote() {
  // The % (remainder) operator wraps 2 + 1 back round to 0,
  // so the carousel loops forever without any if-statement.
  showQuote((currentQuote + 1) % quotes.length);
}

function startCarousel() {
  if (prefersReducedMotion) return;   // no automatic movement
  stopCarousel();
  carouselTimer = setInterval(nextQuote, 5500);
}

function stopCarousel() {
  clearInterval(carouselTimer);
}

// Clicking a dot jumps to that review and restarts the timer, so the
// visitor gets a full 5.5 seconds to read the one they chose.
dots.forEach((dot, index) => {
  dot.addEventListener("click", () => {
    showQuote(index);
    startCarousel();
  });
});

// Pause while the pointer is resting on a card - nothing is more
// annoying than a quote sliding away mid-sentence.
const carousel = document.querySelector(".carousel");
if (carousel) {
  carousel.addEventListener("mouseenter", stopCarousel);
  carousel.addEventListener("mouseleave", startCarousel);
}

startCarousel();

// ------------------------------------------------------------
// FINISHING TOUCH
// ------------------------------------------------------------
// If someone is already logged in, quietly change the navbar buttons so
// they say "Open Dashboard" instead of asking them to log in again.
(function checkExistingLogin() {
  const token = localStorage.getItem("fittrack_token");
  if (!token) return;

  fetch("/api/me", { headers: { Authorization: "Bearer " + token } })
    .then((res) => {
      if (!res.ok) return;   // stale token: leave the buttons alone

      document.querySelectorAll('.nav-actions').forEach((box) => {
        box.innerHTML =
          '<a href="dashboard.html" class="btn btn-primary btn-sm">Open Dashboard</a>';
      });
    })
    .catch(() => {
      /* Server not running: the normal Log In buttons stay put. */
    });
})();

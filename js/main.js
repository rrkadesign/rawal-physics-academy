/* =========================================================
   Rawal Physics Academy — site script
   ========================================================= */

/* ---------- Academy contact details ----------
   whatsapp: country code + number, digits only. */
const CONFIG = {
  whatsapp: "919034375324",
  phoneDisplay: "+91 90343 75324",
  email: "rawal.bbmsap@gmail.com",
  address: "1st Floor, SCO 38, Mahavir Complex, Behind Hotel Heritage, Kurukshetra, Haryana 136118",
};

document.documentElement.classList.remove("no-js");

/* ---------- Apply contact config ---------- */
(function applyConfig() {
  const tel = document.querySelector('[data-config="phone-link"]');
  if (tel) {
    tel.textContent = CONFIG.phoneDisplay;
    tel.href = "tel:" + CONFIG.phoneDisplay.replace(/[^\d+]/g, "");
  }
  const mail = document.querySelector('[data-config="email-link"]');
  if (mail) { mail.textContent = CONFIG.email; mail.href = "mailto:" + CONFIG.email; }
  const addr = document.querySelector('[data-config="address"]');
  if (addr) addr.textContent = CONFIG.address;

  const wa = document.getElementById("wa-float");
  if (wa && CONFIG.whatsapp) {
    const text = encodeURIComponent("Hello, I'd like to know about Physics classes at Rawal Physics Academy.");
    wa.href = `https://wa.me/${CONFIG.whatsapp}?text=${text}`;
    wa.target = "_blank";
    wa.rel = "noopener";
  }
  const y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();

/* ---------- NRI batch: WhatsApp message + flash the box when linked to ---------- */
(function nri() {
  const btn = document.getElementById("nri-wa");
  if (btn && CONFIG.whatsapp) {
    const text = encodeURIComponent(
      "Hello Rawal Physics Academy, I am an NRI / international student and would like to know about the online Physics batch."
    );
    btn.href = `https://wa.me/${CONFIG.whatsapp}?text=${text}`;
    btn.target = "_blank";
    btn.rel = "noopener";
  }
  const box = document.getElementById("nri");
  if (!box) return;
  const flash = () => {
    box.classList.add("in");
    box.classList.remove("flash");
    void box.offsetWidth; // restart the animation
    box.classList.add("flash");
  };
  document.querySelectorAll('a[href="#nri"]').forEach(a =>
    a.addEventListener("click", () => setTimeout(flash, 450))
  );
  if (location.hash === "#nri") setTimeout(flash, 600);
})();

/* ---------- Header shadow + mobile nav ---------- */
const header = document.querySelector(".site-header");
const toggle = document.querySelector(".nav-toggle");
const nav = document.getElementById("site-nav");

window.addEventListener("scroll", () => {
  header.classList.toggle("scrolled", window.scrollY > 8);
}, { passive: true });

function setNav(open) {
  nav.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}
toggle.addEventListener("click", () => setNav(!nav.classList.contains("open")));
nav.querySelectorAll("a").forEach(a => a.addEventListener("click", () => setNav(false)));
document.addEventListener("keydown", e => { if (e.key === "Escape") setNav(false); });

/* ---------- Active nav link on scroll ---------- */
const navLinks = [...nav.querySelectorAll('a[href^="#"]:not(.btn)')];
const sections = [...document.querySelectorAll("main section[id]")];
if ("IntersectionObserver" in window) {
  const spy = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) {
        navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id));
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  sections.forEach(s => spy.observe(s));
}

/* ---------- Reveal on scroll ---------- */
const revealEls = document.querySelectorAll(".reveal");
// Stagger: items that sit side by side in the same grid appear one after another.
revealEls.forEach(el => {
  el.classList.add("keep-motion"); // a gentle fade stays even when the device asks for reduced motion
  const sibs = [...el.parentElement.children].filter(c => c.classList.contains("reveal"));
  const i = sibs.indexOf(el);
  if (sibs.length > 1 && i > 0) el.dataset.delay = Math.min(i, 6) * 90;
});
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target, d = +(el.dataset.delay || 0);
      if (d) {
        el.style.transitionDelay = d + "ms";
        // drop the delay afterwards so hover effects stay instant
        setTimeout(() => { el.style.transitionDelay = ""; }, d + 700);
      }
      el.classList.add("in");
      io.unobserve(el);
    });
  }, { threshold: 0.12 });
  revealEls.forEach(el => io.observe(el));
} else {
  revealEls.forEach(el => el.classList.add("in"));
}

/* ---------- Course tabs ---------- */
const tabs = [...document.querySelectorAll(".tab")];
function selectTab(tab) {
  tabs.forEach(t => {
    const on = t === tab;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute("aria-controls"));
    panel.hidden = !on;
    panel.classList.toggle("active", on);
  });
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => selectTab(t));
  t.addEventListener("keydown", e => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next); next.focus();
    }
  });
});

/* ---------- Syllabus (NCERT Physics chapters) ---------- */
const CHAPTERS = {
  11: [
    "Units and Measurements",
    "Motion in a Straight Line",
    "Motion in a Plane",
    "Laws of Motion",
    "Work, Energy and Power",
    "System of Particles and Rotational Motion",
    "Gravitation",
    "Mechanical Properties of Solids",
    "Mechanical Properties of Fluids",
    "Thermal Properties of Matter",
    "Thermodynamics",
    "Kinetic Theory",
    "Oscillations",
    "Waves",
  ],
  12: [
    "Electric Charges and Fields",
    "Electrostatic Potential and Capacitance",
    "Current Electricity",
    "Moving Charges and Magnetism",
    "Magnetism and Matter",
    "Electromagnetic Induction",
    "Alternating Current",
    "Electromagnetic Waves",
    "Ray Optics and Optical Instruments",
    "Wave Optics",
    "Dual Nature of Radiation and Matter",
    "Atoms",
    "Nuclei",
    "Semiconductor Electronics",
  ],
};
const chapterList = document.getElementById("chapters");
const segBtns = [...document.querySelectorAll(".seg-btn")];
function renderChapters(cls) {
  chapterList.innerHTML = "";
  CHAPTERS[cls].forEach((name, i) => {
    const li = document.createElement("li");
    li.textContent = name;
    li.style.animationDelay = (i * 25) + "ms";
    chapterList.appendChild(li);
  });
  segBtns.forEach(b => {
    const on = b.dataset.class === String(cls);
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
}
segBtns.forEach(b => b.addEventListener("click", () => renderChapters(b.dataset.class)));
renderChapters(11);

/* ---------- Problem of the day ---------- */
const PROBLEMS = [
  {
    topic: "Kinematics",
    q: "A ball is thrown vertically upward with a speed of 20 m/s. Find the maximum height it reaches and the total time it spends in the air.",
    sol: [
      "At the top, v = 0. Using <code>v² = u² − 2gh</code>: h = u²/2g = 400/20 = 20 m.",
      "Time to go up = u/g = 2 s, and the fall takes the same time.",
    ],
    ans: "h = 20 m, total time = 4 s",
  },
  {
    topic: "Current Electricity",
    q: "Resistors of 6 Ω and 3 Ω are connected in parallel across an ideal 12 V battery. What current does the battery supply?",
    sol: [
      "Parallel combination: R = (6 × 3)/(6 + 3) = 2 Ω.",
      "Using Ohm's law: I = V/R = 12/2.",
    ],
    ans: "I = 6 A",
  },
  {
    topic: "Momentum",
    q: "A 2 kg block moving at 3 m/s hits a 1 kg block at rest, and they stick together. Find their common speed and the kinetic energy lost.",
    sol: [
      "Momentum is conserved: 2 × 3 = (2 + 1)v, so v = 2 m/s.",
      "KE before = ½ × 2 × 3² = 9 J. KE after = ½ × 3 × 2² = 6 J.",
    ],
    ans: "v = 2 m/s, KE lost = 3 J",
  },
  {
    topic: "Modern Physics",
    q: "What is the energy of a photon of wavelength 620 nm, in electron-volts? (Use hc ≈ 1240 eV·nm.)",
    sol: [
      "<code>E = hc/λ</code> = 1240 eV·nm / 620 nm.",
    ],
    ans: "E = 2 eV",
  },
  {
    topic: "Oscillations",
    q: "A simple pendulum is 1 m long. Taking g = π² m/s², what is its time period?",
    sol: [
      "<code>T = 2π√(L/g)</code> = 2π√(1/π²) = 2π × (1/π).",
    ],
    ans: "T = 2 s",
  },
  {
    topic: "Gravitation",
    q: "A planet has the same density as Earth but twice its radius. How does its escape velocity compare with Earth's?",
    sol: [
      "v = √(2GM/R), and M = (4/3)πR³ρ, so v = R√(8πGρ/3).",
      "With ρ the same, v ∝ R. Doubling R doubles v.",
    ],
    ans: "Escape velocity is 2 times Earth's",
  },
  {
    topic: "Ray Optics",
    q: "An object is placed 30 cm in front of a convex lens of focal length 20 cm. Where is the image formed, and what is its nature?",
    sol: [
      "Lens formula <code>1/v − 1/u = 1/f</code> with u = −30 cm, f = +20 cm: 1/v = 1/20 − 1/30 = 1/60.",
      "So v = +60 cm. Magnification m = v/u = 60/(−30) = −2.",
    ],
    ans: "Image 60 cm behind the lens: real, inverted, 2× magnified",
  },
  {
    topic: "Work, Energy and Power",
    q: "A block of mass m slides from the top of a rough inclined plane of height H and inclination θ down to the bottom. The coefficient of friction is μ. Find the work done on the block by (a) gravity, (b) the normal reaction, (c) friction.",
    sol: [
      "Distance moved along the incline: s = H / sin θ.",
      "(a) The angle between mg and the displacement is (90° − θ), so W<sub>g</sub> = mg · s · cos(90° − θ) = mg (H / sin θ) sin θ = mgH.",
      "(b) The normal reaction is perpendicular to the displacement: W<sub>N</sub> = N · s · cos 90° = 0.",
      "(c) Friction f = μmg cos θ acts opposite to the motion: W<sub>f</sub> = −f · s = −μmg cos θ · (H / sin θ) = −μmgH cot θ.",
    ],
    ans: "W(gravity) = mgH, W(normal) = 0, W(friction) = −μmgH cot θ",
  },
];

const potd = {
  q: document.getElementById("potd-q"),
  topic: document.getElementById("potd-topic"),
  count: document.getElementById("potd-count"),
  sol: document.getElementById("potd-sol"),
  show: document.getElementById("potd-show"),
  idx: Math.floor(Date.now() / 86400000) % PROBLEMS.length, // changes daily
};
function renderProblem() {
  const p = PROBLEMS[potd.idx];
  potd.topic.textContent = p.topic;
  potd.count.textContent = `${potd.idx + 1} / ${PROBLEMS.length}`;
  potd.q.textContent = p.q;
  potd.sol.innerHTML = p.sol.map(s => `<p>${s}</p>`).join("") + `<p class="ans">Answer: ${p.ans}</p>`;
  potd.sol.hidden = true;
  potd.show.textContent = "Show solution";
}
potd.show.addEventListener("click", () => {
  potd.sol.hidden = !potd.sol.hidden;
  potd.show.textContent = potd.sol.hidden ? "Show solution" : "Hide solution";
});
document.getElementById("potd-prev").addEventListener("click", () => {
  potd.idx = (potd.idx - 1 + PROBLEMS.length) % PROBLEMS.length; renderProblem();
});
document.getElementById("potd-next").addEventListener("click", () => {
  potd.idx = (potd.idx + 1) % PROBLEMS.length; renderProblem();
});
renderProblem();

/* ---------- Full-size image viewer (results poster, classroom photos) ---------- */
(function lightbox() {
  const dlg = document.getElementById("lightbox");
  if (!dlg) return;
  // the full-size image is created here, so the page never ships an empty <img>
  const img = document.createElement("img");
  img.alt = "";
  dlg.appendChild(img);
  const triggers = document.querySelectorAll("[data-lightbox]");
  const canModal = dlg && typeof dlg.showModal === "function";
  triggers.forEach(t => t.addEventListener("click", () => {
    const src = t.dataset.lightbox;
    if (!canModal) { window.open(src, "_blank"); return; }
    const ratio = (Number(t.dataset.w) || 4) / (Number(t.dataset.h) || 3);
    dlg.style.width = `min(94vw, calc(88vh * ${ratio}))`;
    img.src = src;
    img.alt = t.dataset.alt || (t.querySelector("img") && t.querySelector("img").alt) || "";
    dlg.showModal();
  }));
  if (!canModal) return;
  document.getElementById("lightbox-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
})();

/* ---------- Notes: ask for other chapters on WhatsApp ---------- */
(function notesWa() {
  const a = document.getElementById("notes-wa");
  if (!a || !CONFIG.whatsapp) return;
  const text = encodeURIComponent("Hello Rawal Physics Academy, I downloaded your free study material. Can I get notes or tests for other chapters too?");
  a.href = `https://wa.me/${CONFIG.whatsapp}?text=${text}`;
  a.target = "_blank";
  a.rel = "noopener";
})();

/* ---------- Enquiry form -> WhatsApp ---------- */
const form = document.getElementById("enquiry");
const note = document.getElementById("form-note");
form.addEventListener("submit", e => {
  e.preventDefault();
  note.className = "form-note";
  let ok = true;
  form.querySelectorAll("[required]").forEach(f => {
    const bad = !f.value.trim() || (f.pattern && !new RegExp("^(?:" + f.pattern + ")$").test(f.value.trim()));
    f.classList.toggle("invalid", bad);
    if (bad) ok = false;
  });
  if (!ok) {
    note.textContent = "Please fill in your name, a valid phone number, class and target exam.";
    note.classList.add("error");
    return;
  }

  const d = Object.fromEntries(new FormData(form));
  const msg =
    `Hello Rawal Physics Academy,\n` +
    `I'd like to book a demo class.\n\n` +
    `Name: ${d.name}\nPhone: ${d.phone}\nClass: ${d.klass}\nTarget exam: ${d.exam}` +
    (d.message ? `\nMessage: ${d.message}` : "");

  if (!CONFIG.whatsapp) {
    note.textContent = "Thanks! Online enquiries open soon. Please call us on the number shown for now.";
    note.classList.add("ok");
    return;
  }
  window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  note.textContent = "Opening WhatsApp with your details. Just press send!";
  note.classList.add("ok");
  form.reset();
});
form.querySelectorAll("input, select").forEach(f =>
  f.addEventListener("input", () => f.classList.remove("invalid"))
);

/* ---------- Course cards pre-fill the target exam ---------- */
document.querySelectorAll("[data-exam]").forEach(a => a.addEventListener("click", () => {
  const sel = document.getElementById("exam-select");
  if (sel) { sel.value = a.dataset.exam; sel.classList.remove("invalid"); }
}));

/* ---------- YouTube: load the player only when a video is clicked ---------- */
document.querySelectorAll(".yt[data-yt]").forEach(btn => btn.addEventListener("click", () => {
  const id = btn.dataset.yt;
  const f = document.createElement("iframe");
  f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
  f.title = btn.getAttribute("aria-label") || "YouTube video";
  f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
  f.allowFullscreen = true;
  btn.replaceChildren(f);
  btn.disabled = true;
}));


/* ---------- Motion details: typed headline, counters, progress, tilt, parallax ---------- */
(function motion() {
  // Add ?motion=full to the address to preview every effect on a device set to reduce motion.
  const forceFull = /[?&]motion=full\b/.test(location.search);
  const reduce = !forceFull && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* Typed headline: types each phrase, pauses, deletes, moves on */
  const typed = document.getElementById("typed");
  if (typed) {
    const phrases = typed.dataset.phrases.split("|");
    let p = phrases.length - 1, n = phrases[p].length, deleting = true;
    const step = () => {
      const word = phrases[p];
      if (deleting) {
        n--;
        typed.textContent = word.slice(0, n);
        if (n <= 0) { deleting = false; p = (p + 1) % phrases.length; }
        setTimeout(step, 45);
      } else {
        n++;
        typed.textContent = phrases[p].slice(0, n);
        if (n >= phrases[p].length) { deleting = true; setTimeout(step, p === phrases.length - 1 ? 3200 : 1700); }
        else setTimeout(step, 85);
      }
    };
    setTimeout(step, 2600); // let visitors read the full headline first
  }

  /* Count-up stats (the NEET rank counts DOWN, like a rank improving) */
  const counters = document.querySelectorAll("[data-count]");
  const run = el => {
    const to = +el.dataset.count, from = +el.dataset.from, t0 = performance.now(), dur = 1700;
    const ease = t => 1 - Math.pow(1 - t, 4);
    const tick = now => {
      const t = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(from + (to - from) * ease(t));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ("IntersectionObserver" in window) {
    counters.forEach(el => { el.textContent = el.dataset.from; });
    const co = new IntersectionObserver((es, o) => es.forEach(e => {
      if (e.isIntersecting) { run(e.target); o.unobserve(e.target); }
    }), { threshold: .6 });
    counters.forEach(el => co.observe(el));
  }

  /* Reading progress bar + hero parallax (one scroll handler, throttled to frames) */
  const bar = document.getElementById("progress");
  const hero = document.querySelector(".hero");
  const layers = hero ? [
    [hero.querySelector(".hero-photo"), .14],
    [hero.querySelector(".hero-arch"), .14],
    [hero.querySelector(".hero-plinth"), .14],
    [hero.querySelector(".atom3d"), -.3],
    [hero.querySelector(".fc-1"), -.12], [hero.querySelector(".fc-2"), -.2], [hero.querySelector(".fc-3"), -.06],
    ...[...hero.querySelectorAll(".eq")].map((e, i) => [e, -.25 - i * .08]),
  ].filter(l => l[0]) : [];
  let mx = 0, my = 0, ticking = false;
  const paint = () => {
    ticking = false;
    const h = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`;
    if (reduce || !hero) return;
    const y = scrollY;
    if (y > hero.offsetHeight + 200) return;
    layers.forEach(([el, k]) => { el.style.translate = `${mx * k * 40}px ${y * k}px`; });
  };
  const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(paint); } };
  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", ask);
  if (hero && finePointer && !reduce) {
    hero.addEventListener("pointermove", e => {
      const r = hero.getBoundingClientRect();
      mx = (e.clientX - r.left) / r.width - .5;
      my = (e.clientY - r.top) / r.height - .5;
      ask();
    });
    hero.addEventListener("pointerleave", () => { mx = my = 0; ask(); });
  }
  paint();

  /* 3D tilt with a soft spotlight that follows the pointer (mouse/trackpad only) */
  if (finePointer && !reduce) {
    document.querySelectorAll("[data-tilt]").forEach(card => {
      card.addEventListener("pointermove", e => {
        const r = card.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        const rx = ((y / r.height) - .5) * -7, ry = ((x / r.width) - .5) * 9;
        card.classList.add("tilting");
        card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
        card.style.setProperty("--mx", x + "px");
        card.style.setProperty("--my", y + "px");
      });
      card.addEventListener("pointerleave", () => {
        card.classList.remove("tilting");
        card.style.transform = "";
        card.style.setProperty("--mx", "-200px");
        card.style.setProperty("--my", "-200px");
      });
    });
  }
})();

/* ---------- Testimonials: handwritten text appears word by word ---------- */
(function testimonials() {
  const stage = document.getElementById("t-stage");
  if (!stage) return;
  const cards = [...stage.querySelectorAll(".t-card")];
  const dots = document.getElementById("t-dots");
  let cur = 0, timer = null, started = false;

  cards.forEach(card => {
    const q = card.querySelector(".t-text");
    const words = q.textContent.trim().split(/\s+/);
    q.innerHTML = words.map((w, i) =>
      `<span class="w keep-motion${i === words.length - 1 ? " end" : ""}" style="--i:${i}">${w.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`
    ).join(" ");
    q.setAttribute("aria-label", words.join(" "));
    card.dataset.words = words.length;
  });
  cards.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-label", "Show testimonial " + (i + 1));
    b.addEventListener("click", () => show(i, true));
    dots.appendChild(b);
  });

  function show(i, user) {
    clearTimeout(timer);
    cur = (i + cards.length) % cards.length;
    cards.forEach((c, k) => {
      c.classList.toggle("active", k === cur);
      c.classList.remove("play", "done");
    });
    [...dots.children].forEach((d, k) => d.classList.toggle("active", k === cur));
    const card = cards[cur];
    void card.offsetWidth; // restart the word animation
    card.classList.add("play");
    const writeMs = card.dataset.words * 95 + 500;
    timer = setTimeout(() => {
      card.classList.add("done");
      timer = setTimeout(() => show(cur + 1), user ? 9000 : 6000);
    }, writeMs);
  }
  document.getElementById("t-prev").addEventListener("click", () => show(cur - 1, true));
  document.getElementById("t-next").addEventListener("click", () => show(cur + 1, true));

  // Fit the stage to the tallest card so nothing is cut off.
  function fit() {
    let h = 0;
    cards.forEach(c => { c.style.position = "relative"; h = Math.max(h, c.offsetHeight); c.style.position = ""; });
    stage.style.minHeight = h + "px";
  }
  fit(); window.addEventListener("resize", fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  // Start writing only when the section scrolls into view.
  const start = () => { if (!started) { started = true; show(0); } };
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { start(); o.disconnect(); } }, { threshold: .35 }).observe(stage);
  } else start();
})();

/* ---------- visitor count (homepage only) ----------
   Counts each browser once a day and stores nothing about the visitor. The
   database returns the total only after it reaches 500; until then it is private. */
(function () {
  const box = document.getElementById("visitors");
  if (!box || navigator.webdriver || !location.hostname.endsWith("rawalphysics.com")) return;
  const KEY = "rpa-visit", today = new Date().toDateString();
  const show = n => { if (n) { document.getElementById("visitor-count").textContent = Number(n).toLocaleString("en-IN"); box.hidden = false; } };
  let last = null;
  try { last = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage unavailable */ }
  if (last && last.day === today) return show(last.total);
  fetch("https://gacduoafufeebyamnmzv.supabase.co/rest/v1/rpc/count_visit", {
    method: "POST", body: "{}",
    headers: { apikey: "sb_publishable_Tx6UXExkX5jamakU1l4_cg_g5LhO460", "Content-Type": "application/json" },
  }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(total => {
    try { localStorage.setItem(KEY, JSON.stringify({ day: today, total })); } catch (e) { /* ignore */ }
    show(total);
  }).catch(() => { /* the page works the same without the count */ });
})();

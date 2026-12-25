/* =========================================================
   Rawal Physics Academy: online mock test engine
   Public tests: reads window.RPA_TESTS[<body data-test>] (see assets/quiz/*-data.js)
   and keeps progress in this browser's localStorage so a reload doesn't lose it.
   Student-login tests: js/student-test.js calls window.RPAQuiz(test, server). The
   answers then live in the database and arrive only after the test is submitted.
   ========================================================= */
window.RPAQuiz = function (T, server) {
  const body = document.body;
  const testId = body.dataset.test;

  // a question is a tuple (public tests) or an object that can also carry kind and section (login tests)
  const Q = T.questions.map(x => Array.isArray(x) ? { q: x[0], o: x[1], a: x[2], s: x[3], two: x[4] } : x);
  const N = Q.length;
  const LIMIT = T.minutes * 60 * 1000;
  const MARK = T.marking || { correct: 4, wrong: -1 };
  const KEY = "rpa-quiz-" + testId;
  const L = T.numbered ? "1234" : "ABCD";   // printed papers number their options (1) to (4)
  const $ = id => document.getElementById(id);
  const SECTIONS = [...new Set(Q.map(q => q.section || ""))];
  const many = SECTIONS.length > 1;
  const secOf = i => Q[i].section || "";
  const minus = n => String(n).replace("-", "\u2212");

  /* ---------- state ---------- */
  const fresh = () => ({ phase: "intro", answers: Array(N).fill(null), marked: Array(N).fill(false), cur: 0, start: null, end: null });
  function load() {
    if (server) return server.state;
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.answers) && s.answers.length === N) return s;
    } catch (e) { /* storage unavailable */ }
    return null;
  }
  function save() {
    if (server) { if (S.phase === "test" && !sending) server.save(S.answers, S); return; }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
  }
  let sending = false;
  let S = load() || fresh();

  /* ---------- static text ---------- */
  $("t-title").textContent = T.title;
  $("bar-title").textContent = T.title;
  $("t-sub").textContent = T.subtitle || "";
  $("t-count").textContent = N;
  $("t-mins").textContent = T.minutes;
  $("r-max").textContent = "/ " + N * MARK.correct;
  ["btn-pdf", "btn-pdf2"].forEach(id => { const a = $(id); if (!a) return; if (T.pdf) a.href = T.pdf; else a.remove(); });
  const yr = $("year"); if (yr) yr.textContent = new Date().getFullYear();
  // On phones the palette sits above the question, so start it collapsed.
  if (window.matchMedia && window.matchMedia("(max-width: 900px)").matches) $("palette-box").open = false;

  /* ---------- views ---------- */
  function show(phase) {
    S.phase = phase; save();
    ["intro", "test", "result"].forEach(p => { $("v-" + p).hidden = p !== phase; });
    window.scrollTo({ top: 0, behavior: "auto" });
    if (phase === "test") { renderQ(); startTimer(); }
    else stopTimer();
    if (phase === "result") renderResult();
  }

  /* ---------- timer ---------- */
  let tick = null;
  const fmt = ms => { const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, two = n => String(n).padStart(2, "0"); return (h ? h + ":" + two(m) : m) + ":" + two(t % 60); };
  function startTimer() {
    stopTimer();
    const update = () => {
      const left = LIMIT - (Date.now() - S.start);
      $("timer").textContent = fmt(left);
      $("timer").classList.toggle("low", left <= 5 * 60 * 1000);
      if (left <= 0) finish();
    };
    update();
    tick = setInterval(update, 1000);
  }
  function stopTimer() { if (tick) clearInterval(tick); tick = null; }

  /* ---------- question view ---------- */
  function renderQ() {
    const i = S.cur, item = Q[i];
    $("q-num").textContent = `Question ${i + 1} of ${N}`;
    $("q-text").innerHTML = item.q;
    $("q-flag").hidden = !S.marked[i];
    $("btn-mark").textContent = S.marked[i] ? "Unmark review" : "Mark for review";
    $("btn-prev").disabled = i === 0;
    $("btn-next").textContent = i === N - 1 ? "Save & finish" : "Save & next";
    const box = $("q-options");
    box.innerHTML = "";
    if (item.kind === "number") { numberBox(box, i); renderPalette(); return; }
    box.setAttribute("role", "radiogroup");
    item.o.forEach((txt, k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "opt";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(S.answers[i] === k));
      b.tabIndex = (S.answers[i] === k || (S.answers[i] === null && k === 0)) ? 0 : -1;
      b.innerHTML = `<span class="ol">${L[k]}</span><span>${txt}</span>`;
      b.addEventListener("click", () => choose(k));
      box.appendChild(b);
    });
    renderPalette();
  }
  /* a question whose answer is typed as a number */
  function numberBox(box, i) {
    box.removeAttribute("role");
    box.innerHTML = `<div class="num-row"><label for="q-number">Your answer (a number)</label>
      <div><input id="q-number" type="text" inputmode="decimal" maxlength="12" autocomplete="off" aria-describedby="q-number-note" />
      <button class="btn btn-sm btn-outline" id="q-sign" type="button" aria-label="Change the sign">+/\u2212</button></div>
      <p id="q-number-note" class="num-note" role="status"></p></div>`;
    const inp = $("q-number"), note = $("q-number-note");
    inp.value = S.answers[i] === null ? "" : S.answers[i];
    const read = () => {
      const v = inp.value.trim().replace("\u2212", "-");
      const ok = /^[+-]?(\d+\.?\d*|\.\d+)$/.test(v);
      note.textContent = v && !ok && !/^[+-]?\.?$/.test(v) ? "Please type digits only, for example 25 or 2.5." : "";
      S.answers[i] = ok ? Number(v) : null;
      save(); renderPalette();
    };
    inp.addEventListener("input", read);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("btn-next").click(); } });
    $("q-sign").addEventListener("click", () => {
      const v = inp.value.trim().replace("\u2212", "-");
      inp.value = v.startsWith("-") ? v.slice(1) : "-" + v.replace("+", "");
      read(); inp.focus();
    });
  }
  function choose(k) {
    if (Q[S.cur].kind === "number") return;
    S.answers[S.cur] = k; save();
    [...$("q-options").children].forEach((b, j) => {
      b.setAttribute("aria-checked", String(j === k));
      b.tabIndex = j === k ? 0 : -1;
    });
    renderPalette();
  }
  function go(i) {
    if (i < 0 || i >= N) return;
    S.cur = i; save(); renderQ();
    const card = $("q-card").getBoundingClientRect();
    if (card.top < 80 || card.top > window.innerHeight * .6) {
      window.scrollTo({ top: window.scrollY + card.top - 150, behavior: "smooth" });
    }
  }
  const lastIn = {};
  function renderPalette() {
    const pal = $("palette");
    if (!pal.children.length) {
      for (let i = 0; i < N; i++) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "pal"; b.textContent = i + 1;
        b.addEventListener("click", () => go(i));
        pal.appendChild(b);
      }
      if (many && $("sections")) $("sections").replaceChildren(...SECTIONS.map(name => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "sec-btn"; b.dataset.sec = name;
        // go back to where the student was in that subject
        b.addEventListener("click", () => go(lastIn[name] ?? Q.findIndex(q => (q.section || "") === name)));
        return b;
      }));
    }
    const now = secOf(S.cur);
    lastIn[now] = S.cur;
    if (many && $("sections")) [...$("sections").children].forEach(b => {
      const name = b.dataset.sec, all = Q.map((q, i) => i).filter(i => secOf(i) === name);
      b.textContent = `${name} ${all.filter(i => S.answers[i] !== null).length}/${all.length}`;
      if (name === now) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    });
    [...pal.children].forEach((b, i) => {
      b.classList.toggle("ans", S.answers[i] !== null);
      b.classList.toggle("mark", S.marked[i]);
      b.classList.toggle("cur", i === S.cur);
      b.hidden = many && secOf(i) !== now;
      const st = S.answers[i] !== null ? "answered" : "not answered";
      b.setAttribute("aria-label", `Question ${i + 1}, ${st}${S.marked[i] ? ", marked for review" : ""}`);
    });
    const at = pal.children[S.cur];
    if (pal.scrollHeight > pal.clientHeight) pal.scrollTop = at.offsetTop - pal.offsetTop - pal.clientHeight / 2;
    const done = S.answers.filter(a => a !== null).length;
    $("pal-count").textContent = `${done}/${N} answered`;
  }

  $("btn-prev").addEventListener("click", () => go(S.cur - 1));
  $("btn-next").addEventListener("click", () => (S.cur === N - 1 ? askSubmit() : go(S.cur + 1)));
  $("btn-clear").addEventListener("click", () => { S.answers[S.cur] = null; save(); renderQ(); });
  $("btn-mark").addEventListener("click", () => { S.marked[S.cur] = !S.marked[S.cur]; save(); renderQ(); });
  $("btn-submit").addEventListener("click", askSubmit);

  document.addEventListener("keydown", e => {
    if (S.phase !== "test" || $("confirm").open) return;
    if (e.target instanceof Element && e.target.matches("input, textarea, select")) return;
    if (document.querySelector("dialog[open]")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = "1234abcd".indexOf(e.key.toLowerCase());
    if (k >= 0) { choose(k % 4); e.preventDefault(); }
    else if (e.key === "ArrowRight") go(S.cur + 1);
    else if (e.key === "ArrowLeft") go(S.cur - 1);
  });

  /* ---------- submit ---------- */
  const dlg = $("confirm");
  function askSubmit() {
    const ans = S.answers.filter(a => a !== null).length;
    $("c-ans").textContent = ans;
    $("c-skip").textContent = N - ans;
    $("c-mark").textContent = S.marked.filter(Boolean).length;
    if (typeof dlg.showModal === "function") dlg.showModal();
    else if (window.confirm("Submit the test?")) finish();
  }
  $("c-cancel").addEventListener("click", () => dlg.close());
  $("c-ok").addEventListener("click", () => { dlg.close(); finish(); });
  async function finish() {
    if (S.phase !== "test" || sending) return;
    if (server) {
      sending = true;
      stopTimer();
      const res = await server.submit(S.answers);   // keeps retrying until it gets through
      sending = false;
      server.result = res;
      S.end = S.start + res.seconds * 1000;
    } else S.end = Math.min(Date.now(), S.start + LIMIT);
    show("result");
  }

  /* ---------- result ---------- */
  // Login tests are marked in the database. Its questions arrive only when the solutions are open.
  function takeResult() {
    const R = server.result;
    if (R.questions) {
      R.questions.forEach((q, i) => { Q[i].a = q.kind === "number" ? Number(q.answer) : q.correct; Q[i].s = q.solution; });
      S.answers = R.questions.map(q => q.picked);
    }
    return { c: R.correct, w: R.wrong, u: R.skipped, score: R.score };
  }
  function tally() {
    let c = 0, w = 0;
    S.answers.forEach((a, i) => { if (a === null) return; if (a === Q[i].a) c++; else w++; });
    return { c, w, u: N - c - w, score: c * MARK.correct + w * MARK.wrong };
  }
  let filter = "all";
  function renderResult() {
    const r = server ? takeResult() : tally(), max = N * MARK.correct;
    const pct = Math.max(0, r.score) / max;
    $("r-score").textContent = minus(r.score);
    $("r-correct").textContent = r.c;
    $("r-wrong").textContent = r.w;
    $("r-skip").textContent = r.u;
    $("r-acc").textContent = (r.c + r.w ? Math.round(100 * r.c / (r.c + r.w)) : 0) + "%";
    $("r-time").textContent = fmt((S.end ?? Date.now()) - S.start);
    const tiers = server ? [
      [0.8, "Excellent!", "Outstanding work. Keep this level up."],
      [0.6, "Good work!", "A solid score. Go through the questions you missed to make it excellent."],
      [0.4, "Keep practising", "You have the basics. Read the solutions and revise the topics you missed."],
      [-1, "Time to revise", "Read the worked solutions, revise the topics you missed, and ask your teacher about your doubts."],
    ] : [
      [0.8, "Excellent!", "Outstanding command of projectile motion. Keep this level up in full-syllabus mocks."],
      [0.6, "Good work!", "A solid score. Go through the questions you missed below to make it excellent."],
      [0.4, "Keep practising", "You have the basics. Revise the formulas for range, height and time of flight, then retake the test."],
      [-1, "Revise and retry", "Read the worked solutions below, revise the chapter, and take the test again."],
    ];
    const [, head, msg] = tiers.find(t => pct >= t[0]);
    $("r-headline").textContent = head;
    $("r-msg").textContent = msg;
    $("r-badge").textContent = `${T.title}: ${Math.round(pct * 100)}%`;
    const ring = $("ring-fg");
    ring.style.strokeDashoffset = 326.7;
    requestAnimationFrame(() => requestAnimationFrame(() => { ring.style.strokeDashoffset = 326.7 * (1 - pct); }));
    if (server) server.onResult(server.result);
    if (server && !server.result.questions) return;
    if (many && $("r-sections")) $("r-sections").replaceChildren(...SECTIONS.map(name => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "sec-btn"; b.textContent = name; b.dataset.sec = name;
      b.addEventListener("click", () => { rSec = name; renderReview(); });
      return b;
    }));
    renderReview();
  }
  let rSec = SECTIONS[0];
  function renderReview() {
    const list = $("review-list");
    list.innerHTML = "";
    if (many && $("r-sections")) [...$("r-sections").children].forEach(b => { if (b.dataset.sec === rSec) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    Q.forEach((item, i) => {
      const a = S.answers[i];
      const kind = a === null ? "skip" : a === item.a ? "correct" : "wrong";
      if (filter !== "all" && filter !== kind) return;
      if (many && $("r-sections") && secOf(i) !== rSec) return;
      const num = item.kind === "number";
      const li = document.createElement("li");
      li.className = "rv " + kind;
      const tag = { correct: "✓ Correct", wrong: "✗ Wrong", skip: "– Not attempted" }[kind];
      li.innerHTML = `
        <div class="rv-top"><span>Q ${i + 1}</span><span class="rv-tag">${tag}</span></div>
        <div class="rv-q">${item.q}</div>
        ${num ? `<p class="rv-num">${a === null ? "No answer typed" : "You typed <b>" + minus(a) + "</b>"}</p>` : `<div class="rv-opts">${item.o.map((t, k) =>
          `<div class="rv-o${k === item.a ? " is-right" : ""}${k === a ? " is-picked" : ""}">(${L[k]}) ${t}</div>`).join("")}</div>`}
        <div class="rv-sol"><b>Answer ${num ? minus(item.a) : "(" + L[item.a] + ")"}.</b> ${item.s}</div>`;
      list.appendChild(li);
    });
    if (!list.children.length) list.innerHTML = `<li class="rv"><p class="rv-q">Nothing here.</p></li>`;
  }
  document.querySelectorAll(".f-btn").forEach(b => b.addEventListener("click", () => {
    filter = b.dataset.f;
    document.querySelectorAll(".f-btn").forEach(x => x.classList.toggle("active", x === b));
    renderReview();
  }));

  if (!server) $("share-form").addEventListener("submit", e => {
    e.preventDefault();
    const r = tally(), name = $("share-name").value.trim();
    const msg =
      `Hello Rawal Physics Academy,\nI took the ${T.title} mock test on your website.\n` +
      `Score: ${r.score}/${N * MARK.correct} (${r.c} correct, ${r.w} wrong, ${r.u} unattempted)` +
      (name ? `\nName: ${name}` : "");
    window.open(`https://wa.me/${body.dataset.wa}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  });

  /* ---------- start / retake ---------- */
  if (!server) {
    $("btn-start").addEventListener("click", () => { S = fresh(); S.start = Date.now(); show("test"); });
    $("btn-retake").addEventListener("click", () => { S = fresh(); S.start = Date.now(); filter = "all"; show("test"); });
  }

  // resume where the student left off
  if (!server && S.phase === "test" && S.start && Date.now() - S.start >= LIMIT) { S.end = S.start + LIMIT; S.phase = "result"; }
  show(S.phase === "test" && !S.start ? "intro" : S.phase);
};

(function () {
  const T = (window.RPA_TESTS || {})[document.body.dataset.test];
  if (T) window.RPAQuiz(T);
})();

/* Runs one login-only test (?test=ID), shows a marked one (?attempt=ID), or lets the
   teacher try a test before students see it (?preview=ID).
   The question screens and timer are the same engine as the public quiz (js/quiz.js). */
(function () {
  const { $, el, rpc, signedIn, needLogin, when, mins, minus } = window.RPA;
  const args = new URLSearchParams(location.search);
  const testId = args.get("test"), attemptId = args.get("attempt"), previewId = args.get("preview");
  const state = msg => { $("save-state").textContent = msg; const j = $("jee-save"); if (j) j.textContent = msg; };
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const store = {   // a spare copy in this browser, in case the internet is down when the page closes
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    drop(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
  };

  function fail(msg) {
    $("v-wait").hidden = false;
    $("wait-msg").textContent = msg;
    $("wait-back").hidden = false;
  }
  const question = q => ({ q: q.body, o: q.options, a: null, s: "", kind: q.kind, section: q.section });
  const marking = t => ({ correct: t.mark_correct, wrong: t.mark_wrong });

  function facts(t) {
    $("t-title").textContent = t.title;
    $("t-sub").textContent = [t.series, t.subtitle].filter(Boolean).join(". ");
    $("t-count").textContent = t.questions;
    $("t-mins").textContent = t.minutes;
    $("t-marking").textContent = `+${t.mark_correct} / ${minus(t.mark_wrong)}`;
    $("rule-number").hidden = !t.has_numbers;
    $("v-wait").hidden = true;
    $("v-intro").hidden = false;
  }

  /* ---- everything under the score: subjects, rank and solutions ---- */
  function after(r) {
    const table = $("r-table");
    table.hidden = !(r.sections && r.sections.length > 1);
    if (!table.hidden) $("r-subjects").replaceChildren(...r.sections.map(s => el("tr", {},
      el("th", { scope: "row", textContent: s.name }), ...[s.correct, s.wrong, s.skipped].map(n => el("td", { textContent: n })),
      el("td", {}, el("strong", { textContent: minus(s.score) })))));
    $("r-rank").hidden = !(r.takers > 1);
    $("r-rank").textContent = `Rank ${r.rank} of ${r.takers}`;
    const open = !!r.questions;
    $("r-locked").hidden = open;
    if (!open) $("r-locked").textContent = `Your rank and the full solutions will open on ${when(r.solutions_at)}, after the test closes for everyone. Come back to this page then.`;
    $("r-review").hidden = !open;
    pages(r);
  }

  /* ---- view-only solution pages, drawn with the student's name across them ---- */
  function pages(r) {
    const box = $("sol-pages");
    $("r-pages").hidden = !r.solution_pages;
    if (!r.solution_pages || box.children.length) return;
    const name = `${r.student} (${r.username})`;
    async function draw(cv) {
      const n = Number(cv.dataset.n);
      try {
        const src = await rpc("solution_page", { p_test: r.test_id, p_n: n });
        const img = new Image();
        img.src = src;
        await img.decode();
        cv.width = img.width; cv.height = img.height; cv.style.aspectRatio = img.width + "/" + img.height;
        const g = cv.getContext("2d");
        g.drawImage(img, 0, 0);
        g.font = `600 ${Math.round(img.width / 34)}px sans-serif`;
        g.fillStyle = "rgba(12, 27, 51, 0.13)";
        g.textAlign = "center";
        for (let y = 0; y < 5; y++) for (let x = 0; x < 2; x++) {
          g.save();
          g.translate(img.width * (0.27 + 0.46 * x), img.height * (0.1 + 0.2 * y));
          g.rotate(-Math.PI / 7);
          g.fillText(name, 0, 0);
          g.restore();
        }
        cv.setAttribute("aria-label", `Solutions, page ${n}`);
      } catch (e) {
        if (needLogin(e)) return;
        cv.setAttribute("aria-label", `Solutions, page ${n}, could not load`);
        await pause(5000); draw(cv);
      }
    }
    const see = new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { see.unobserve(x.target); draw(x.target); } }), { rootMargin: "600px" });
    for (let n = 1; n <= r.solution_pages; n++) {
      const cv = el("canvas", { className: "sol-page" });
      cv.dataset.n = n;
      cv.setAttribute("role", "img");
      cv.setAttribute("aria-label", `Solutions, page ${n}, loading`);
      box.append(cv);
      see.observe(cv);
    }
  }
  $("v-result").addEventListener("contextmenu", e => e.preventDefault());

  /* ---- a test that is already marked ---- */
  function showResult(r) {
    const n = r.correct + r.wrong + r.skipped, qs = r.questions || Array(n).fill({ body: "", options: [], section: "" });
    $("v-wait").hidden = true;
    window.RPAQuiz({ title: r.title, minutes: 1, marking: marking(r), questions: qs.map(question) }, {
      result: r, onResult: after,
      state: { phase: "result", answers: Array(n).fill(null), marked: Array(n).fill(false), cur: 0, start: 0, end: r.seconds * 1000 },
      save() {}, submit() {},
    });
  }

  /* ---- a running test ---- */
  function run(a, student) {
    const spare = "rpa-unsent-" + a.attempt_id;
    let latest = null, busy = false, saved = JSON.stringify(a.answers);
    const keep = list => store.set(spare, { over: saved, list });
    // Saves one at a time and always finishes with the newest answers.
    async function push() {
      if (busy || !latest) return;
      busy = true;
      while (latest) {
        const now = latest; latest = null;
        try { await rpc("save_answers", { p_attempt: a.attempt_id, p_answers: now }); saved = JSON.stringify(now); if (!latest) { store.drop(spare); state("Saved"); } }
        catch (e) {
          if (needLogin(e)) return;
          state("Not saved yet. Check your internet.");
          if (!e.offline) break;
          latest = latest || now;
          await pause(4000);
        }
      }
      busy = false;
    }
    const n = a.questions.length;
    let sent = JSON.stringify(a.answers), answers = a.answers;
    const kept = store.get(spare);
    // use the spare copy only if nothing newer was saved since, for example from another device
    if (kept && kept.over === sent && Array.isArray(kept.list) && kept.list.length === n) answers = kept.list;
    const marked = store.get("rpa-marked-" + a.attempt_id);
    const screen = {
      onResult: after,
      done: showResult,
      state: {
        visited: store.get("rpa-visited-" + a.attempt_id),
        phase: "test", answers, marked: Array.isArray(marked) && marked.length === n ? marked : Array(n).fill(false), cur: Math.max(0, answers.indexOf(null)),
        start: Date.now() - (a.minutes * 60 - a.seconds_left) * 1000, end: null,
      },
      save(list, S) {
        store.set("rpa-marked-" + a.attempt_id, S.marked);
        if (S.visited) store.set("rpa-visited-" + a.attempt_id, S.visited);
        const now = JSON.stringify(list);
        if (now === sent) return;
        sent = now; latest = JSON.parse(now); keep(latest); state("Saving…"); push();
      },
      async submit(list) {
        latest = null;
        const final = list.slice();
        keep(final);
        $("btn-submit").disabled = true;
        for (;;) {
          state("Submitting…");
          try {
            const r = await rpc("submit_test", { p_attempt: a.attempt_id, p_answers: final });
            store.drop(spare); store.drop("rpa-marked-" + a.attempt_id); store.drop("rpa-visited-" + a.attempt_id); state("");
            history.replaceState(null, "", "student-test.html?attempt=" + a.attempt_id);
            return r;
          } catch (e) {
            if (needLogin(e)) return new Promise(() => {});
            if (!e.offline) { state(e.message); return new Promise(() => {}); }
            state("Not submitted yet. Keep this page open and check your internet.");
            await pause(4000);
          }
        }
      },
    };
    show({ title: a.title, minutes: a.minutes, mark_correct: a.mark_correct, mark_wrong: a.mark_wrong, questions: a.questions }, student, screen);
  }

  // JEE tests get the computer-test screen; everything else keeps the usual one
  function show(t, student, screen) {
    const questions = t.questions.map(question);
    if (window.RPAJee.is(t.title, t.questions)) window.RPAJee.run({ title: t.title, minutes: t.minutes, correct: t.mark_correct, wrong: t.mark_wrong, student, questions }, screen);
    else window.RPAQuiz({ title: t.title, minutes: t.minutes, marking: marking(t), questions }, screen);
  }

  async function intro() {
    const me = await rpc("portal_home");
    const t = (me.tests || []).find(x => x.id === testId);
    if (!t) return fail("This test is not available.");
    if (t.status === "done") return location.replace("student-test.html?attempt=" + t.attempt_id);
    if (t.status === "soon") return fail(`${t.title} opens on ${when(t.opens_at)}.`);
    if (t.status === "missed") return fail(`${t.title} closed on ${when(t.closes_at)}.`);
    const begin = async () => { const a = await rpc("start_test", { p_test: testId }); $("v-wait").hidden = true; run(a, me.name); };
    if (t.status === "running") return begin();
    const left = t.closes_at ? Math.floor((new Date(t.closes_at) - Date.now()) / 60000) : Infinity;
    const closing = t.closes_at ? `This test closes on ${when(t.closes_at)}.` + (left < t.minutes ? ` If you start now, you'll have only ${Math.max(0, left)} minutes.` : "") : "";
    if (window.RPAJee.is(t.title + " " + (t.series || ""))) {
      $("v-wait").hidden = true;
      return window.RPAJee.intro({ title: t.title, minutes: t.minutes, correct: t.mark_correct, wrong: t.mark_wrong, begin, back: "students.html",
        note: ["You can take this test only once. The clock starts when you press PROCEED and does not stop, even if you close the page.", closing].filter(Boolean).join(" "),
        links: [["Not now", "back"]] });
    }
    facts(t);
    $("rule-close").hidden = !closing;
    $("rule-close").textContent = closing;
    $("btn-start").addEventListener("click", async e => {
      e.target.disabled = true; $("start-error").textContent = "";
      try { await begin(); }
      catch (err) { if (!needLogin(err)) { $("start-error").textContent = err.message; e.target.disabled = false; } }
    });
  }

  /* ---- the teacher tries a test; nothing goes to the results ---- */
  async function preview() {
    const t = await rpc("teacher_preview_test", { p_test: previewId });
    if (!t) return fail("This test is not available.");
    const n = t.questions.length, KEY = "rpa-trial-" + previewId, blank = () => Array(n).fill(null);
    document.querySelectorAll("a[href='students.html']").forEach(a => { a.href = "teacher.html"; if (a.classList.contains("back-link")) a.textContent = "Teacher page"; });
    $("trial-note").hidden = false; $("btn-answers").hidden = false; $("rule-once").hidden = true; $("rule-close").hidden = true;
    const mark = (answers, seconds) => {
      const by = {}, right = q => (q.kind === "number" ? Number(q.answer) : q.correct);
      t.questions.forEach((q, i) => {
        const s = by[q.section] = by[q.section] || { name: q.section, correct: 0, wrong: 0, skipped: 0 };
        s[answers[i] === null ? "skipped" : answers[i] === right(q) ? "correct" : "wrong"]++;
      });
      const sections = Object.values(by), sum = k => sections.reduce((x, s) => x + s[k], 0);
      sections.forEach(s => { s.score = s.correct * t.mark_correct + s.wrong * t.mark_wrong; });
      return { ...t, student: "Teacher's copy", username: "trial", sections, correct: sum("correct"), wrong: sum("wrong"), skipped: sum("skipped"), score: sum("score"), seconds, questions: t.questions.map((q, i) => ({ ...q, picked: answers[i] })) };
    };
    let start;
    const go = from => {
      start = from;
      $("v-intro").hidden = true;
      show(t, "Teacher's copy", {
        onResult: after, done: showResult, state: start,
        save(answers, S) { store.set(KEY, { answers, marked: S.marked, visited: S.visited, start: S.start }); },
        async submit(answers) { store.drop(KEY); return mark(answers.slice(), Math.min(t.minutes * 60, Math.round((Date.now() - start.start) / 1000))); },
      });
    };
    const kept = store.get(KEY), resume = kept && kept.answers.length === n && Date.now() - kept.start < t.minutes * 60000;
    const from = () => resume ? { phase: "test", cur: Math.max(0, kept.answers.indexOf(null)), end: null, ...kept }
      : { phase: "test", answers: blank(), marked: Array(n).fill(false), cur: 0, start: Date.now(), end: null };
    const read = () => { $("v-intro").hidden = true; showResult(mark(blank(), 0)); ["score-ring", "r-badge", "r-stats", "r-table"].forEach(id => { $(id).hidden = true; }); $("r-headline").textContent = "Questions and answers"; $("r-msg").textContent = "Read each question, its answer and its solution below."; };
    if (window.RPAJee.is(t.title, t.questions)) {
      $("v-wait").hidden = true;
      return window.RPAJee.intro({ title: t.title, minutes: t.minutes, correct: t.mark_correct, wrong: t.mark_wrong, back: "teacher.html",
        begin: async () => go(from()), note: "This is your trial. It is not saved in the results, and you can repeat it.",
        links: [["Only read questions and answers", read], ["Teacher page", "back"]] });
    }
    facts({ ...t, questions: n, has_numbers: t.questions.some(q => q.kind === "number") });
    if (resume) $("btn-start").textContent = "Continue my trial";
    $("btn-start").addEventListener("click", () => go(from()));
    $("btn-answers").addEventListener("click", read);
  }

  $("year").textContent = new Date().getFullYear();
  if (!signedIn()) return location.replace("students.html");
  (attemptId ? rpc("test_result", { p_attempt: attemptId }).then(showResult) : previewId ? preview() : intro())
    .catch(e => { if (!needLogin(e)) fail(e.code === "42501" ? "This page is only for the teacher." : e.message); });
})();

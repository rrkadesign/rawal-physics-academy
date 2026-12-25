/* Runs one login-only test (?test=ID) or shows a marked one (?attempt=ID).
   The screens and timer are the same engine as the public quiz (js/quiz.js). */
(function () {
  const { $, rpc, signedIn, needLogin } = window.RPA;
  const args = new URLSearchParams(location.search);
  const testId = args.get("test"), attemptId = args.get("attempt");
  const state = msg => { $("save-state").textContent = msg; };
  const pause = ms => new Promise(r => setTimeout(r, ms));

  function fail(msg) {
    $("v-wait").hidden = false;
    $("wait-msg").textContent = msg;
    $("wait-back").hidden = false;
  }
  function marks(correct, wrong) {
    $("t-marking").textContent = `+${correct} / ${wrong < 0 ? "−" + -wrong : wrong}`;
  }

  /* ---- a test that is already marked ---- */
  function showResult(r) {
    const n = r.questions.length;
    $("v-wait").hidden = true;
    window.RPAQuiz({
      title: r.title, minutes: 1, marking: { correct: r.mark_correct, wrong: r.mark_wrong },
      questions: r.questions.map(q => [q.body, q.options, q.correct, q.solution]),
    }, {
      state: { phase: "result", answers: r.questions.map(q => q.picked), marked: Array(n).fill(false), cur: 0, start: 0, end: r.seconds * 1000 },
      save() {}, submit() {},
    });
  }

  /* ---- a running test ---- */
  function run(a) {
    let latest = null, busy = false;
    // Saves one at a time and always finishes with the newest answers.
    async function push() {
      if (busy || !latest) return;
      busy = true;
      while (latest) {
        const now = latest; latest = null;
        try { await rpc("save_answers", { p_attempt: a.attempt_id, p_answers: now }); state("Saved"); }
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
    let sent = JSON.stringify(a.answers);
    const n = a.questions.length;
    window.RPAQuiz({
      title: a.title, minutes: a.minutes, marking: { correct: a.mark_correct, wrong: a.mark_wrong },
      questions: a.questions.map(q => [q.body, q.options, null, ""]),
    }, {
      state: {
        phase: "test", answers: a.answers, marked: Array(n).fill(false), cur: Math.max(0, a.answers.indexOf(null)),
        start: Date.now() - (a.minutes * 60 - a.seconds_left) * 1000, end: null,
      },
      save(answers) {
        const now = JSON.stringify(answers);
        if (now === sent) return;
        sent = now; latest = JSON.parse(now); state("Saving…"); push();
      },
      async submit(answers) {
        latest = null;
        const final = answers.slice();
        $("btn-submit").disabled = true;
        for (;;) {
          state("Submitting…");
          try { const r = await rpc("submit_test", { p_attempt: a.attempt_id, p_answers: final }); state(""); return r; }
          catch (e) {
            if (needLogin(e)) return new Promise(() => {});
            if (!e.offline) { state(e.message); return new Promise(() => {}); }
            state("Not submitted yet. Keep this page open and check your internet.");
            await pause(4000);
          }
        }
      },
    });
  }

  async function intro() {
    const me = await rpc("portal_home");
    const t = (me.tests || []).find(x => x.id === testId);
    if (!t) return fail("This test is not available.");
    if (t.status === "done") return location.replace("student-test.html?attempt=" + t.attempt_id);
    const begin = async () => { const a = await rpc("start_test", { p_test: testId }); $("v-wait").hidden = true; marks(a.mark_correct, a.mark_wrong); run(a); };
    if (t.status === "running") return begin();
    $("t-title").textContent = t.title;
    $("t-sub").textContent = t.subtitle;
    $("t-count").textContent = t.questions;
    $("t-mins").textContent = t.minutes;
    marks(t.mark_correct, t.mark_wrong);
    $("v-wait").hidden = true;
    $("v-intro").hidden = false;
    $("btn-start").addEventListener("click", async e => {
      e.target.disabled = true; $("start-error").textContent = "";
      try { await begin(); }
      catch (err) { if (!needLogin(err)) { $("start-error").textContent = err.message; e.target.disabled = false; } }
    });
  }

  $("year").textContent = new Date().getFullYear();
  if (!signedIn()) return location.replace("students.html");
  (attemptId ? rpc("test_result", { p_attempt: attemptId }).then(showResult) : intro())
    .catch(e => { if (!needLogin(e)) fail(e.message); });
})();

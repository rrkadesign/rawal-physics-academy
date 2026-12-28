/* Student login and "My tests" */
(function () {
  const { $, el, rpc, login, logout, signedIn, forget, when, minus, lectureName, chapters } = window.RPA;
  const show = id => ["v-wait", "v-login", "v-home"].forEach(v => { $(v).hidden = v !== id; });

  function card(t) {
    const done = t.status === "done", running = t.status === "running", closed = t.status === "soon" || t.status === "missed";
    const link = el("a", {
      className: "btn " + (done ? "btn-outline" : "btn-accent"),
      href: "student-test.html?" + (done ? "attempt=" + t.attempt_id : "test=" + t.id),
      textContent: done ? "See result" : running ? "Continue test" : "Open test",
    });
    link.setAttribute("aria-label", link.textContent + ": " + t.title);
    return el("li", { className: "p-test" },
      el("div", { className: "p-test-main" },
        el("h2", { textContent: t.title }),
        el("p", { className: "muted", textContent: [t.series, `${t.questions} questions, ${t.minutes} minutes, ${t.max} marks`].filter(Boolean).join(". ") }),
        t.status === "soon" ? el("p", { className: "p-note", textContent: "Opens " + when(t.opens_at) + (t.closes_at ? ", closes " + when(t.closes_at) : "") }) : null,
        t.status === "new" && t.closes_at ? el("p", { className: "p-note", textContent: "Open now. Closes " + when(t.closes_at) }) : null,
        t.status === "missed" ? el("p", { className: "muted", textContent: "Closed " + when(t.closes_at) + ". You did not take this test." }) : null,
        running ? el("p", { className: "p-note", textContent: "You have started this test. The clock is still running." }) : null,
        done ? el("p", { className: "muted", textContent: "Submitted " + when(t.submitted_at) }) : null),
      done ? el("p", { className: "p-score" }, el("strong", { textContent: minus(t.score) }), el("span", { textContent: " / " + t.max })) : null,
      closed ? null : link);
  }

  /* ---- class assignments ---- */
  function lecture(l) {
    const name = lectureName(l.title);
    const open = (kind, text, cls) => el("a", { className: "btn " + cls, href: `notes.html?id=${l.id}&kind=${kind}`, textContent: text, ariaLabel: `${text}: ${name}` });
    return el("li", { className: "p-test" },
      el("div", { className: "p-test-main" },
        el("h2", { textContent: name }),
        l.solution_pages ? null : el("p", { className: "muted", textContent: "Solutions are not shown yet." })),
      el("div", { className: "p-links" },
        open("a", "Open notes and assignment", "btn-accent"),
        l.solution_pages ? open("s", "Open solutions", "btn-outline") : null));
  }
  function chapterBox([name, list], _, all) {
    return el("li", {}, el("details", { className: "p-chapter", open: all.length === 1 },
      el("summary", { textContent: `${name}: ${list.length} ${list.length === 1 ? "lecture" : "lectures"}` }),
      el("ul", { className: "p-tests" }, ...list.map(lecture))));
  }
  function tab(name) {
    ["tests", "notes"].forEach(n => {
      $("pane-" + n).hidden = n !== name;
      if (n === name) $("tab-" + n).setAttribute("aria-current", "true"); else $("tab-" + n).removeAttribute("aria-current");
    });
    history.replaceState(null, "", name === "notes" ? "#assignments" : location.pathname);
  }
  async function notes() {
    $("notes-error").textContent = "";
    try {
      const list = await rpc("my_lectures");
      $("notes").replaceChildren(...chapters(list).map(chapterBox));
      $("no-notes").hidden = list.length > 0;
    } catch (e) { $("notes-error").textContent = e.message; }
  }
  $("tab-tests").addEventListener("click", () => tab("tests"));
  $("tab-notes").addEventListener("click", () => { tab("notes"); notes(); });

  async function home() {
    show("v-wait");
    let me;
    try { me = await rpc("portal_home"); }
    catch (e) {
      if (!e.offline) forget();
      $("login-error").textContent = e.status === 401 ? "" : e.message;
      return show("v-login");
    }
    if (me.role === "teacher") return location.replace("teacher.html");
    $("me-name").textContent = "Hello, " + me.name;
    $("me-class").textContent = "Class " + me.class_level;
    const order = { running: 0, new: 1, soon: 2, done: 3, missed: 4 };
    $("tests").replaceChildren(...me.tests.sort((a, b) => order[a.status] - order[b.status]).map(card));
    $("no-tests").hidden = me.tests.length > 0;
    tab(location.hash === "#assignments" ? "notes" : "tests");
    await notes();
    show("v-home");
  }

  $("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("login-btn");
    btn.disabled = true; $("login-error").textContent = "";
    try { await login($("username").value, $("password").value); $("password").value = ""; await home(); }
    catch (err) { $("login-error").textContent = err.message; $("password").focus(); }
    btn.disabled = false;
  });
  $("show-pass").addEventListener("change", e => { $("password").type = e.target.checked ? "text" : "password"; });
  $("btn-logout").addEventListener("click", logout);
  $("year").textContent = new Date().getFullYear();

  if (signedIn()) home(); else show("v-login");
})();

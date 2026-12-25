/* Teacher page: logins, results, tests and visitor count */
(function () {
  const { $, el, rpc, manage, logout, signedIn, when, mins, needLogin, forget } = window.RPA;
  const show = id => ["v-wait", "v-setup", "v-teacher"].forEach(v => { $(v).hidden = v !== id; });
  $("year").textContent = new Date().getFullYear();

  /* ---- first visit: choose a password with the one-time link ---- */
  const code = new URLSearchParams(location.hash.slice(1)).get("setup");
  if (code) {
    show("v-setup");
    $("setup-form").addEventListener("submit", async e => {
      e.preventDefault();
      const err = $("setup-error"), btn = $("setup-btn"), pw = $("new-pass").value;
      err.textContent = "";
      if (pw.trim() !== pw) { err.textContent = "Please remove the space at the start or end of the password."; return; }
      if (pw !== $("new-pass2").value) { err.textContent = "The two passwords don't match."; return; }
      btn.disabled = true;
      try {
        await manage({ action: "setup", code, password: pw });
        forget();
        history.replaceState(null, "", location.pathname);
        $("setup-form").hidden = true; $("setup-done").hidden = false;
      } catch (x) { err.textContent = x.message; btn.disabled = false; }
    });
    return;
  }
  if (!signedIn()) return location.replace("students.html");

  const button = (text, cls, fn, label) => {
    const b = el("button", { type: "button", className: "btn btn-sm " + cls, textContent: text });
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", async () => {
      b.disabled = true; $("t-error").textContent = "";
      try { await fn(); } catch (e) { if (!needLogin(e)) $("t-error").textContent = e.message; }
      b.disabled = false;
    });
    return b;
  };
  const ask = (title, text, ok) => new Promise(done => {
    const d = $("ask");
    $("ask-title").textContent = title; $("ask-text").textContent = text; $("ask-ok").textContent = ok;
    d.returnValue = "";
    d.addEventListener("close", () => done(d.returnValue === "yes"), { once: true });
    d.showModal();
  });

  /* ---- passwords are shown once, here, and stored nowhere on this page ---- */
  function newLogin(name, username, password) {
    const text = `Rawal Physics Academy: student login\nName: ${name}\nPage: https://rawalphysics.com/students.html\nUsername: ${username}\nPassword: ${password}`;
    const copy = el("button", { type: "button", className: "btn btn-sm btn-accent", textContent: "Copy message" });
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = "Copied"; }
      catch (e) { copy.textContent = "Select and copy by hand"; }
    });
    $("new-logins").append(el("li", {},
      el("div", {}, el("strong", { textContent: name }), el("p", {}, "Username ", el("code", { textContent: username }), " Password ", el("code", { textContent: password }))), copy));
    $("new-box").hidden = false;
  }
  $("new-close").addEventListener("click", () => { $("new-logins").replaceChildren(); $("new-box").hidden = true; });

  const create = async s => {
    const r = await manage({ action: "create", name: s.name, username: s.username, class_level: s.class_level });
    newLogin(r.name, r.username, r.password);
  };

  function studentRow(s) {
    return el("tr", {},
      el("th", { scope: "row", textContent: s.name }), el("td", { textContent: s.class_level }), el("td", {}, el("code", { textContent: s.username })),
      el("td", { textContent: s.last_login ? when(s.last_login) : "Not yet" }),
      el("td", { className: "p-acts" },
        button("New password", "btn-outline", async () => {
          if (!(await ask("Give " + s.name + " a new password?", "The old password will stop working.", "New password"))) return;
          const r = await manage({ action: "reset", student_id: s.id });
          newLogin(s.name, s.username, r.password); $("new-box").scrollIntoView({ block: "center" });
        }, "New password for " + s.name),
        button("Remove", "btn-plain", async () => {
          if (!(await ask("Remove " + s.name + "?", "This deletes the login and all of this student's scores. It cannot be undone.", "Remove"))) return;
          await manage({ action: "remove", student_id: s.id }); await load();
        }, "Remove " + s.name)));
  }

  function resultBlock(t, d) {
    const rows = d.students.filter(s => s.class_level === t.class_level || d.attempts.some(a => a.test_id === t.id && a.student_id === s.id))
      .map(s => ({ s, a: d.attempts.find(a => a.test_id === t.id && a.student_id === s.id) }))
      .sort((x, y) => (y.a && y.a.submitted_at ? y.a.score : -1e9) - (x.a && x.a.submitted_at ? x.a.score : -1e9));
    const body = rows.map(({ s, a }) => {
      const done = a && a.submitted_at;
      const cells = done
        ? [el("td", {}, el("strong", { textContent: a.score }), " / " + t.max), el("td", { textContent: `${a.correct} right, ${a.wrong} wrong, ${a.skipped} left` }), el("td", { textContent: mins(a.seconds) }), el("td", { textContent: when(a.submitted_at) }),
          el("td", { className: "p-acts" },
            el("a", { className: "btn btn-sm btn-outline", href: "student-test.html?attempt=" + a.id, textContent: "Answers", ariaLabel: "Answers of " + s.name }),
            button("Allow retake", "btn-plain", async () => {
              if (!(await ask("Let " + s.name + " take this test again?", "The present score will be removed from this list.", "Allow retake"))) return;
              await rpc("teacher_allow_retake", { p_attempt: a.id }); await load();
            }, "Allow " + s.name + " to retake"))]
        : [el("td", { colSpan: 5, className: "muted", textContent: a ? "Taking the test now" : "Not attempted yet" })];
      return el("tr", {}, el("th", { scope: "row", textContent: s.name }), ...cells);
    });
    const head = el("tr", {}, ...["Student", "Score", "Answers", "Time", "Submitted", ""].map(h => el("th", { scope: "col", textContent: h })));
    return el("section", { className: "p-panel" },
      el("div", { className: "p-panel-head" },
        el("div", {}, el("h3", { textContent: t.title }), el("p", { className: "muted", textContent: `Class ${t.class_level}, ${t.questions} questions, ${t.minutes} minutes. ${t.published ? "Students can see it." : "Hidden from students."}` })),
        button(t.published ? "Hide test" : "Show test", "btn-outline", async () => { await rpc("teacher_set_published", { p_test: t.id, p_on: !t.published }); await load(); }, (t.published ? "Hide " : "Show ") + t.title)),
      body.length ? el("div", { className: "p-scroll", tabIndex: 0, role: "region", ariaLabel: "Results of " + t.title }, el("table", {}, el("thead", {}, head), el("tbody", {}, ...body)))
        : el("p", { className: "muted", textContent: "No students in this class yet." }));
  }

  async function load() {
    const d = await rpc("teacher_overview");
    $("vis-today").textContent = d.visitors.today.toLocaleString("en-IN");
    $("vis-total").textContent = d.visitors.total.toLocaleString("en-IN");
    $("vis-note").textContent = d.visitors.total >= d.visitors.public_from ? "The total is shown at the bottom of your homepage."
      : `Only you can see this. It appears on the homepage after ${d.visitors.public_from} visitors.`;
    $("students").replaceChildren(...d.students.map(studentRow));
    $("students-box").hidden = !d.students.length;
    $("pending-box").hidden = !d.pending.length;
    $("pending").replaceChildren(...d.pending.map(p => el("li", {},
      el("span", {}, el("strong", { textContent: p.name }), ` Class ${p.class_level}`),
      button("Create login", "btn-outline", async () => { await create(p); await load(); }, "Create login for " + p.name))));
    pending = d.pending;
    $("results").replaceChildren(...d.tests.map(t => resultBlock(t, d)));
    show("v-teacher");
  }
  let pending = [];
  const all = button("Create all logins", "btn-accent", async () => {
    try { for (const p of pending.slice()) await create(p); } finally { await load(); }
  });
  $("pending-all").append(all);

  $("add-form").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("add-btn"), err = $("add-error");
    btn.disabled = true; err.textContent = "";
    try {
      await create({ name: $("add-name").value, username: $("add-user").value, class_level: Number($("add-class").value) });
      e.target.reset(); await load(); $("new-box").scrollIntoView({ block: "center" });
    } catch (x) { if (!needLogin(x)) err.textContent = x.message; }
    btn.disabled = false;
  });
  $("btn-logout").addEventListener("click", logout);

  load().catch(e => {
    if (needLogin(e)) return;
    if (e.code === "42501") return location.replace("students.html");
    $("wait-msg").textContent = e.message;
  });
})();

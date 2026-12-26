/* Teacher page: logins, results, tests and visitor count */
(function () {
  const { $, el, rpc, manage, logout, signedIn, when, mins, minus, needLogin, forget } = window.RPA;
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
    lines.push([name, username, password].join("\t"));
    $("new-copy").textContent = "Copy all"; $("new-copy").hidden = lines.length < 2;
    $("new-box").hidden = false;
  }
  $("new-close").addEventListener("click", () => { $("new-logins").replaceChildren(); lines.length = 0; $("new-box").hidden = true; });

  const create = async s => {
    const r = await manage({ action: "create", name: s.name, username: s.username, class_level: s.class_level });
    newLogin(r.name, r.username, r.password);
  };
  const lines = [];   // what "Copy all" gives, for pasting into Excel or WhatsApp
  $("new-copy").addEventListener("click", async e => {
    try { await navigator.clipboard.writeText("Name\tUsername\tPassword\n" + lines.join("\n")); e.target.textContent = "Copied"; }
    catch (x) { e.target.textContent = "Select and copy by hand"; }
  });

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

  /* ---- tests: who takes them, when, and the marks ---- */
  let data = null;
  const members = (t, d) => { const s = t.series_id && d.series.find(x => x.id === t.series_id); return d.students.filter(x => (s ? s.members.includes(x.id) : x.class_level === t.class_level)); };
  const group = (t, d) => (t.series_id ? (d.series.find(x => x.id === t.series_id) || {}).name : "Class " + t.class_level);
  const timing = t => (t.opens_at ? "Opens " + when(t.opens_at) + ". " : "") + (t.closes_at ? "Closes " + when(t.closes_at) + ". " : "") || "No fixed time. ";

  function ranked(t, d) {
    const list = members(t, d);
    const rows = d.students.filter(s => list.includes(s) || d.attempts.some(a => a.test_id === t.id && a.student_id === s.id))
      .map(s => ({ s, a: d.attempts.find(a => a.test_id === t.id && a.student_id === s.id) }));
    const done = rows.filter(x => x.a && x.a.submitted_at).sort((x, y) => y.a.score - x.a.score || x.s.name.localeCompare(y.s.name));
    done.forEach(x => { x.rank = 1 + done.filter(y => y.a.score > x.a.score).length; });
    return [...done, ...rows.filter(x => !done.includes(x))];
  }

  function marksFile(t, d) {
    const rows = ranked(t, d), subjects = ((rows.find(x => x.rank && x.a.sections) || { a: { sections: [] } }).a.sections).map(s => s.name);
    const many = subjects.length > 1 ? subjects : [];
    const cell = v => { const s = String(v ?? ""); return '"' + (typeof v === "string" && /^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
    const out = [["Rank", "Name", "Username", "Class", ...many, "Total", "Out of", "Correct", "Wrong", "Left", "Time taken", "Submitted"],
      ...rows.map(({ s, a, rank }) => rank
        ? [rank, s.name, s.username, s.class_level, ...many.map(n => a.sections.find(x => x.name === n).score), a.score, t.max, a.correct, a.wrong, a.skipped, mins(a.seconds), when(a.submitted_at)]
        : ["", s.name, s.username, s.class_level, ...many.map(() => ""), a ? "Taking the test" : "Not attempted"])];
    const link = el("a", { href: URL.createObjectURL(new Blob(["\ufeff" + out.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" })), download: t.title.replace(/[^\w ]+/g, "") + " marks.csv" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  /* ---- timings box ---- */
  const toBox = t => (t ? new Date(new Date(t).getTime() + 19800000).toISOString().slice(0, 16) : "");   // always Indian time
  const fromBox = v => (v ? v + ":00+05:30" : null);
  /* bring a test's own box into view, with "Try it yourself" selected */
  function goTo(id) {
    const box = document.getElementById("test-" + id);
    if (!box) return;
    box.scrollIntoView({ block: "start" });
    box.querySelector("a[href*=preview]").focus({ preventScroll: true });
  }
  let timed = null;
  function timings(t) {
    timed = t.id;
    $("sch-title").textContent = "Timings: " + t.title;
    $("sch-who").replaceChildren(...data.series.map(s => el("option", { value: s.id, textContent: `${s.name} (${s.members.length} students)` })),
      ...[11, 12].map(c => el("option", { value: String(c), textContent: "Everyone in class " + c })));
    $("sch-who").value = t.series_id || (t.series_guess && data.series.some(s => s.id === t.series_guess) ? t.series_guess : String(t.class_level));
    $("sch-open").value = toBox(t.opens_at); $("sch-close").value = toBox(t.closes_at);
    $("sch-later").checked = t.solutions_after_close; $("sch-now").checked = !t.solutions_after_close;
    $("sch-error").textContent = "";
    $("sch-form").onsubmit = async e => {
      e.preventDefault();
      const who = $("sch-who").value, cls = who.length < 3, opens = fromBox($("sch-open").value), closes = fromBox($("sch-close").value);
      const room = opens && closes ? (new Date(closes) - new Date(opens)) / 60000 : Infinity;
      $("sch-error").textContent = "";
      if (room > 0 && room < t.minutes) { $("sch-error").textContent = `The test needs ${t.minutes} minutes, but there are only ${room} between these times.`; return; }
      $("sch-save").disabled = true;
      try {
        await rpc("teacher_schedule_test", { p_test: t.id, p_series: cls ? null : who, p_class: cls ? Number(who) : null, p_opens: opens, p_closes: closes, p_after_close: $("sch-later").checked });
        $("schedule").close(); await load(); goTo(t.id);
      } catch (x) { if (!needLogin(x)) $("sch-error").textContent = x.message; }
      $("sch-save").disabled = false;
    };
    $("schedule").showModal();
  }
  $("sch-cancel").addEventListener("click", () => { $("schedule").close(); goTo(timed); });

  function resultBlock(t, d) {
    const rows = ranked(t, d), withSubjects = rows.find(x => x.rank && x.a.sections && x.a.sections.length > 1);
    const subjects = withSubjects ? withSubjects.a.sections.map(s => s.name) : [];
    const cols = 6 + subjects.length;
    const body = rows.map(({ s, a, rank }) => {
      const cells = rank
        ? [...subjects.map(n => el("td", { textContent: minus(a.sections.find(x => x.name === n).score) })),
          el("td", {}, el("strong", { textContent: minus(a.score) }), " / " + t.max), el("td", { textContent: `${a.correct} right, ${a.wrong} wrong, ${a.skipped} left` }), el("td", { textContent: mins(a.seconds) }), el("td", { textContent: when(a.submitted_at) }),
          el("td", { className: "p-acts" },
            el("a", { className: "btn btn-sm btn-outline", href: "student-test.html?attempt=" + a.id, textContent: "Answers", ariaLabel: "Answers of " + s.name }),
            button("Allow retake", "btn-plain", async () => {
              if (!(await ask("Let " + s.name + " take this test again?", "The present score will be removed from this list.", "Allow retake"))) return;
              await rpc("teacher_allow_retake", { p_attempt: a.id }); await load();
            }, "Allow " + s.name + " to retake"))]
        : [el("td", { colSpan: cols - 1, className: "muted", textContent: a ? "Taking the test now" : t.closes_at && new Date(t.closes_at) < Date.now() ? "Did not take the test" : "Not attempted yet" })];
      return el("tr", {}, el("td", { textContent: rank || "" }), el("th", { scope: "row", textContent: s.name }), ...cells);
    });
    const head = el("tr", {}, ...["Rank", "Student", ...subjects, "Score", "Answers", "Time", "Submitted", ""].map(h => el("th", { scope: "col", textContent: h })));
    const taken = rows.filter(x => x.rank).length;
    const table = rows.length ? el("div", { className: "p-scroll", tabIndex: 0, role: "region", ariaLabel: "Results of " + t.title }, el("table", {}, el("thead", {}, head), el("tbody", {}, ...body)))
      : el("p", { className: "muted", textContent: "No students are chosen for this test yet." });
    const box = el("details", { open: openTests.has(t.id) || (!openTests.size && taken > 0) }, el("summary", { textContent: `Marks: ${taken} of ${rows.length} students have taken it` }), table);
    box.addEventListener("toggle", () => { if (box.open) openTests.add(t.id); else openTests.delete(t.id); });
    return el("section", { className: "p-panel", id: "test-" + t.id },
      el("div", { className: "p-panel-head" },
        el("div", {}, el("h3", { textContent: t.title }), el("p", { className: "muted", textContent: `For ${group(t, d)}. ${t.questions} questions, ${t.minutes} minutes, ${t.max} marks.` }),
          el("p", { className: "muted", textContent: timing(t) + "Solutions open " + (t.solutions_after_close ? "after the test closes." : "right after submitting.") + (t.solution_pages ? ` Booklet: ${t.solution_pages} pages.` : "") })),
        el("p", { className: "p-state" + (t.published ? " on" : ""), textContent: t.published ? "Students can see it" : "Hidden from students" })),
      el("div", { className: "p-tools" },
        button(t.published ? "Hide from students" : "Show to students", t.published ? "btn-outline" : "btn-accent", async () => {
          const n = members(t, d).length;
          if (!t.published && !(await ask(`Show ${t.title} to students?`, `${n} ${n === 1 ? "student" : "students"} of ${group(t, d)} will see it. ${timing(t)}`, "Show it"))) return;
          await rpc("teacher_set_published", { p_test: t.id, p_on: !t.published }); await load();
        }, (t.published ? "Hide " : "Show ") + t.title),
        button("Timings and students", "btn-outline", async () => timings(t), "Timings of " + t.title),
        el("a", { className: "btn btn-sm btn-outline", href: "student-test.html?preview=" + t.id, textContent: "Try it yourself", ariaLabel: "Try " + t.title }),
        taken ? button("Marks for Excel", "btn-outline", async () => marksFile(t, d), "Download marks of " + t.title) : null),
      box);
  }
  const openTests = new Set();

  /* ---- series: who belongs to each ---- */
  function seriesRow(s, d) {
    return el("li", {}, el("span", {}, el("strong", { textContent: s.name }), ` ${s.members.length} ${s.members.length === 1 ? "student" : "students"}`),
      button("Choose students", "btn-outline", async () => {
        $("mem-title").textContent = s.name;
        $("mem-list").replaceChildren(...d.students.map(x => {
          const c = el("input", { type: "checkbox", value: x.id, checked: s.members.includes(x.id) });
          return el("li", {}, el("label", { className: "p-check" }, c, `${x.name}, class ${x.class_level}`));
        }));
        $("mem-error").textContent = "";
        $("mem-form").onsubmit = async e => {
          e.preventDefault(); $("mem-save").disabled = true;
          try {
            await rpc("teacher_set_members", { p_series: s.id, p_students: [...$("mem-list").querySelectorAll("input:checked")].map(c => c.value) });
            $("members").close(); await load();
          } catch (x) { if (!needLogin(x)) $("mem-error").textContent = x.message; }
          $("mem-save").disabled = false;
        };
        $("members").showModal();
      }, "Choose students for " + s.name));
  }
  $("mem-cancel").addEventListener("click", () => $("members").close());
  $("mem-all").addEventListener("click", () => {
    const all = [...$("mem-list").querySelectorAll("input")], on = !all.every(c => c.checked);
    all.forEach(c => { c.checked = on; });
  });
  $("series-form").addEventListener("submit", async e => {
    e.preventDefault(); $("series-error").textContent = "";
    try { await rpc("teacher_add_series", { p_name: $("series-name").value.trim() }); e.target.reset(); await load(); }
    catch (x) { if (!needLogin(x)) $("series-error").textContent = x.message; }
  });

  /* ---- load test files: questions first, then the solution pages one by one ---- */
  const byName = (a, b) => a.localeCompare(b, "en", { numeric: true });
  const seriesOf = p => data.series.find(x => x.name.toLowerCase().startsWith((p.series || "-").toLowerCase()));
  async function steady(name, args) {   // the same call again if the internet drops for a moment
    for (let go = 1; ; go++) {
      try { return await rpc(name, args); }
      catch (x) { if (!x.offline || go === 5) throw x; await new Promise(ok => setTimeout(ok, 3000)); }
    }
  }
  async function loadFile(f, say) {
    say("Reading the file…");
    let p;
    try { p = JSON.parse(await f.text()); } catch (x) { throw new Error("This is not a test file."); }
    const sheets = p.pages || []; delete p.pages;
    say("Loading the questions…");
    const id = await steady("teacher_import_test", { p });
    for (let i = 0; i < sheets.length; i++) {
      say(`Loading solution page ${i + 1} of ${sheets.length}…`);
      await steady("teacher_add_solution_page", { p_test: id, p_n: i + 1, p_image: sheets[i] });
    }
    return { id, p, pages: sheets.length };
  }
  $("file-pick").addEventListener("change", async e => {
    const files = [...e.target.files].sort((a, b) => byName(a.name, b.name)), say = m => { $("file-state").textContent = m; };
    if (!files.length) return;
    e.target.disabled = true; $("file-error").textContent = "";
    const done = [], failed = [], settled = new Set(data.tests.filter(t => t.series_id).map(t => t.id));   // already set up: leave their timings alone
    for (const [i, f] of files.entries()) {
      const many = files.length > 1 ? `Test ${i + 1} of ${files.length}, ${f.name.replace(/ \(for website\)|\.json$/g, "")}. ` : "";
      try {
        const one = await loadFile(f, m => say(many + m));
        done.push(one);
        const s = seriesOf(one.p);
        if (files.length > 1 && s && !settled.has(one.id)) await steady("teacher_schedule_test", { p_test: one.id, p_series: s.id, p_class: null, p_opens: null, p_closes: null, p_after_close: false });
      } catch (x) {
        if (needLogin(x)) return;
        failed.push(files.length > 1 ? `${f.name}: ${x.message}` : x.message);
      }
    }
    try {
      await load();
      if (files.length === 1 && done.length) {
        const { id, p, pages } = done[0];
        say(`${p.title} is loaded: ${p.questions.length} questions and ${pages} solution pages. Students can't see it yet. Its box is above, under Tests and marks.`);
        timings({ ...data.tests.find(x => x.id === id), series_guess: (seriesOf(p) || {}).id });
      } else say(files.length > 1 ? `${done.length} of ${files.length} tests are loaded and placed in their series. Students can't see any of them yet. Press Timings and students on a test when you are ready to use it.` : "");
    } catch (x) { if (!needLogin(x)) failed.push(x.message); }
    $("file-error").textContent = failed.join(" ");
    e.target.value = ""; e.target.disabled = false;
  });

  /* ---- many students at once ---- */
  const plain = s => s.normalize("NFD").replace(/[^a-zA-Z ]/g, "").toLowerCase().trim().split(/\s+/);
  function username(name, taken) {
    const w = plain(name), tries = [w[0], w.slice(0, 2).join(""), w.join("")].filter(x => x && x.length >= 3);
    let u = tries.find(x => !taken.has(x));
    for (let n = 2; !u; n++) { const x = (tries[0] || (w[0].length === 2 ? w[0] : "student")) + n; if (!taken.has(x)) u = x; }
    u = u.slice(0, 30); taken.add(u);
    return u;
  }
  $("many-form").addEventListener("submit", async e => {
    e.preventDefault();
    const names = $("many-names").value.split("\n").map(x => x.trim().replace(/\s+/g, " ")).filter(Boolean), err = $("many-error"), btn = $("many-btn");
    err.textContent = "";
    const same = names.filter((n, i) => names.findIndex(x => x.toLowerCase() === n.toLowerCase()) !== i || data.students.some(s => s.name.toLowerCase() === n.toLowerCase()));
    if (same.length) { err.textContent = `Already there, or written twice: ${same.join(", ")}. Please remove or change these names.`; return; }
    const cls = Number($("many-class").value), sid = $("many-series").value;
    if (!(await ask(`Create ${names.length} ${names.length === 1 ? "login" : "logins"}?`, `Class ${cls}. The passwords will be shown once, at the top of this page.`, "Create"))) return;
    const taken = new Set([...data.students, ...data.pending].map(s => s.username)), made = [];
    btn.disabled = true;
    try {
      while (names.length) {
        const u = username(names[0], taken);
        $("many-state").textContent = `Creating ${names[0]}… ${names.length} left`;
        await create({ name: names[0], username: u, class_level: cls });
        made.push(u); names.shift();
      }
    } catch (x) { if (!needLogin(x)) err.textContent = `${names[0]}: ${x.message}`; }
    $("many-names").value = names.join("\n");   // whoever is left stays in the box
    $("many-state").textContent = made.length ? `${made.length} created.` : "";
    try {
      await load();
      const s = data.series.find(x => x.id === sid);
      if (s && made.length) { await rpc("teacher_set_members", { p_series: sid, p_students: [...s.members, ...data.students.filter(x => made.includes(x.username)).map(x => x.id)] }); await load(); }
    } catch (x) { if (!needLogin(x)) err.textContent = x.message; }
    if (made.length) $("new-box").scrollIntoView({ block: "center" });
    btn.disabled = false;
  });

  async function load() {
    const d = data = await rpc("teacher_overview");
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
    const inOrder = [...d.tests].sort((a, b) => byName(group(a, d) + " " + a.title, group(b, d) + " " + b.title));
    $("results").replaceChildren(...inOrder.map(t => resultBlock(t, d)));
    $("series").replaceChildren(...d.series.map(s => seriesRow(s, d)));
    const chosen = $("many-series").value;
    $("many-series").replaceChildren(el("option", { value: "", textContent: "None" }), ...d.series.map(s => el("option", { value: s.id, textContent: s.name })));
    $("many-series").value = chosen;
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

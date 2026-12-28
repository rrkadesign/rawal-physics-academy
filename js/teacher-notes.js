/* Teacher page: lecture notes (with the assignment) and solutions, one set for each lecture.
   A PDF is turned into page pictures here, in the teacher's browser. Only the
   pictures are stored; the PDF file itself is never uploaded. */
(function () {
  const { $, el, rpc, file, signedIn, needLogin, lectureName, chapters } = window.RPA;
  if (!signedIn() || new URLSearchParams(location.hash.slice(1)).get("setup")) return;

  const MOST_PAGES = 40;
  let lectures = [];
  const say = m => { $("note-state").textContent = m; };
  const complete = l => l.assignment_pages > 0 && l.solution_pages > 0;
  const same = (cls, title) => lectures.find(l => l.class_level === cls && l.title.toLowerCase() === title.toLowerCase());

  /* ---- reading a PDF ---- */
  let reader = null;
  async function openPdf(f) {
    if (!reader) {
      reader = await import("./vendor/pdf.min.mjs");
      reader.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.mjs";
    }
    let doc;
    try { doc = await reader.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise; }
    catch (e) { throw new Error(e.name === "PasswordException" ? `${f.name} is locked with a password. Please save it without one.` : `${f.name} could not be read. Please choose a PDF file.`); }
    if (doc.numPages > MOST_PAGES) throw new Error(`${f.name} has ${doc.numPages} pages. Please keep each file to ${MOST_PAGES} pages or fewer.`);
    return doc;
  }
  async function picture(doc, n) {
    const page = await doc.getPage(n), size = page.getViewport({ scale: 1 });
    const view = page.getViewport({ scale: Math.min(1400 / size.width, 4) });
    const canvas = el("canvas", { width: Math.round(view.width), height: Math.round(view.height) });
    // "print" keeps drawing even when the teacher has switched to another tab; "display" would pause
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: view, intent: "print" }).promise;
    const as = type => new Promise(done => canvas.toBlob(done, type, 0.82));
    let small = await as("image/webp");   // some browsers cannot make WebP and give a PNG instead
    if (!small || small.type !== "image/webp") small = await as("image/jpeg");
    canvas.width = 0;                     // give the memory back straight away: there are thousands of pages
    page.cleanup();
    return small;
  }

  async function steady(job) {   // the same step again while the internet is away, for about two minutes
    for (let go = 1; ; go++) {
      try { return await job(); }
      catch (x) { if (!x.offline || go === 10) throw x; await new Promise(ok => setTimeout(ok, go * 3000)); }
    }
  }
  async function send(id, kind, doc, progress) {
    for (let n = 1; n <= doc.numPages; n++) {
      progress(`${kind === "a" ? "notes" : "solutions"}, page ${n} of ${doc.numPages}`);
      const image = await picture(doc, n);
      await steady(() => file("POST", `notes/${id}/${kind}/${n}`, image, image.type));
    }
    await steady(() => rpc("teacher_set_lecture_pages", { p_id: id, p_kind: kind, p_pages: doc.numPages }));
    await doc.destroy();
  }

  const ask = (title, text, ok) => new Promise(done => {
    const d = $("ask");
    $("ask-title").textContent = title; $("ask-text").textContent = text; $("ask-ok").textContent = ok;
    d.returnValue = "";
    d.addEventListener("close", () => done(d.returnValue === "yes"), { once: true });
    d.showModal();
  });

  let busy = false;
  const working = on => { busy = on; $("note-btn").disabled = on; $("note-folder").disabled = on; };
  window.addEventListener("beforeunload", e => { if (busy) e.preventDefault(); });

  /* ---- one lecture ---- */
  $("note-form").addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("note-error"), cls = Number($("note-class").value);
    const clean = id => $(id).value.trim().replace(/\s+/g, " ").replace(/\//g, "-");
    const name = clean("note-title"), title = [clean("note-chapter"), name].filter(Boolean).join(" / ");
    const notes = $("note-a").files[0], solutions = $("note-s").files[0];
    err.textContent = ""; say("");
    if (!name || !notes) { err.textContent = "Please give the lecture a name and choose the notes PDF."; return; }
    if (title.length > 100) { err.textContent = "Please shorten the chapter or lecture name."; return; }
    if (same(cls, title)) { err.textContent = `Class ${cls} already has a lecture with this name.`; return; }
    working(true);
    try {
      say("Reading the PDF…");
      const a = await openPdf(notes), s = solutions ? await openPdf(solutions) : null;
      say("");
      if (await ask(`Upload “${name}” for Class ${cls}?`, `Notes: ${a.numPages} pages. ${s ? `Solutions: ${s.numPages} pages, hidden until you press Show solutions.` : "No solutions file yet."} Class ${cls} students will see the notes as soon as they are uploaded.`, "Upload")) {
        const id = await steady(() => rpc("teacher_add_lecture", { p_class: cls, p_title: title }));
        const progress = step => say(`Uploading ${step}…`);
        try {
          if (s) await send(id, "s", s, progress);
          await send(id, "a", a, progress);     // last: students see the lecture only once everything is in
          e.target.reset();
          say(`${name} is uploaded for Class ${cls}. Press View to check how the pages look.`);
        } catch (x) {
          say("");
          throw new Error(x.message + " The upload did not finish: remove it below and try again.");
        } finally { await load(); }
      }
    } catch (x) { say(""); if (!needLogin(x)) err.textContent = x.message; }
    working(false);
  });

  /* ---- a whole folder: finds each lecture's "Notes (Print)" and "Solutions (Print)" ---- */
  const WANTED = /^(.*?)\s*Lecture\s*No\.?\s*(\d+)\s*-\s*(Notes|Solutions)\s*\(Print\)\s*\.pdf$/i;
  function sortFolder(files) {
    const found = new Map(), deeper = new Set();
    let classSeen = false;
    for (const f of files) {
      const parts = f.webkitRelativePath.split("/"), at = parts.findIndex(p => /^class\s*1[12]$/i.test(p));
      if (at < 0) continue;
      classSeen = true;
      const m = f.name.match(WANTED);
      if (!m) continue;
      if (parts.length > at + 3) { deeper.add(parts.slice(at, -1).join(" / ")); continue; }   // a folder inside a chapter folder
      if (parts.length < at + 3) continue;
      const cls = Number(parts[at].match(/1[12]/)[0]), chapter = parts[at + 1];
      const title = `${chapter} / ${m[1].trim()} Lecture ${Number(m[2])}`;
      const key = cls + "|" + title.toLowerCase();
      if (!found.has(key)) found.set(key, { cls, title });
      found.get(key)[m[3].toLowerCase()] = f;
    }
    const order = (a, b) => a.cls - b.cls || a.title.localeCompare(b.title, "en", { numeric: true });
    return { all: [...found.values()].sort(order), deeper: [...deeper], classSeen };
  }

  $("note-folder").addEventListener("change", async e => {
    const err = $("note-error"), { all, deeper, classSeen } = sortFolder(e.target.files);
    e.target.value = "";
    err.textContent = ""; say("");
    if (!classSeen) { err.textContent = "Please choose a folder that is called Class 11 or Class 12, or the folder that holds them."; return; }
    const pairs = all.filter(x => x.notes && x.solutions), single = all.filter(x => !(x.notes && x.solutions));
    const todo = pairs.filter(x => { const l = same(x.cls, x.title); return !l || !complete(l); });
    const skipped = [deeper.length ? ` Not included, because it is a folder inside a chapter folder: ${deeper.join(", ")}.` : "",
      single.length ? ` Not included, because one of the two files is missing: ${single.map(x => lectureName(x.title)).join(", ")}.` : ""].join("");
    if (!todo.length) { say((pairs.length ? "All lectures in this folder are already uploaded." : "No Notes (Print) and Solutions (Print) files were found.") + skipped); return; }
    const count = c => todo.filter(x => x.cls === c).length;
    if (!(await ask(`Upload ${todo.length} ${todo.length === 1 ? "lecture" : "lectures"}?`,
      `Class 11: ${count(11)}. Class 12: ${count(12)}. ${pairs.length - todo.length ? `${pairs.length - todo.length} already uploaded will be left as they are. ` : ""}They arrive hidden from students. A full set can take an hour or more: keep this page open and the computer awake.${skipped}`, "Upload"))) return;

    working(true);
    const failed = [], started = Date.now();
    let done = 0, chapter = "";
    try {
      for (const x of todo) {
        const left = done ? Math.ceil((Date.now() - started) / done * (todo.length - done) / 60000) : 0;
        const progress = step => say(`Lecture ${done + 1} of ${todo.length}: Class ${x.cls}, ${lectureName(x.title)} (${step}).${left ? ` About ${left} minutes left.` : ""}`);
        try {
          progress("reading");
          const a = await openPdf(x.notes), s = await openPdf(x.solutions);
          const l = same(x.cls, x.title);
          let id = l && l.id;
          if (!id) {
            id = await steady(() => rpc("teacher_add_lecture", { p_class: x.cls, p_title: x.title }));
            await steady(() => rpc("teacher_update_lecture", { p_id: id, p_published: false, p_released: null }));
          }
          await send(id, "s", s, progress);
          await send(id, "a", a, progress);
        } catch (problem) {
          // a bad file: note it and carry on. No internet or a full store: stop, and resume later.
          if (problem.offline || problem.status) throw problem;
          failed.push(`Class ${x.cls}, ${lectureName(x.title)}: ${problem.message}`);
        }
        done++;
        if (x.title.split(" / ")[0] !== chapter) { chapter = x.title.split(" / ")[0]; await load(); }
      }
      say(`Finished: ${done - failed.length} of ${todo.length} lectures uploaded. They are hidden. Press Show to students on a lecture or a chapter when you want students to see it.`);
    } catch (x) {
      if (needLogin(x)) return;
      say("");
      failed.unshift(`Stopped after ${done} lectures. ${x.message} Choose the same folder again to carry on from here.`);
    }
    err.textContent = failed.join(" ");
    working(false);
    await load().catch(() => {});
  });

  /* ---- the list ---- */
  const button = (text, cls, fn, label) => {
    const b = el("button", { type: "button", className: "btn btn-sm " + cls, textContent: text });
    b.setAttribute("aria-label", label);
    b.addEventListener("click", async () => {
      b.disabled = true; $("note-list-error").textContent = "";
      try { await fn(); } catch (e) { if (!needLogin(e)) $("note-list-error").textContent = e.message; }
      b.disabled = false;
    });
    return b;
  };
  const view = (l, kind, text) => el("a", { className: "btn btn-sm btn-outline", href: `notes.html?id=${l.id}&kind=${kind}`, textContent: text, ariaLabel: `${text}: ${lectureName(l.title)}` });

  function addSolutions(l) {
    const pick = el("input", { type: "file", accept: ".pdf,application/pdf" });
    pick.addEventListener("change", async () => {
      const tell = m => { $("note-list-state").textContent = m; };
      $("note-list-error").textContent = "";
      try {
        tell("Reading the PDF…");
        await send(l.id, "s", await openPdf(pick.files[0]), step => tell(`Uploading ${step}…`));
        tell(`Solutions of ${lectureName(l.title)} are uploaded. They stay hidden until you press Show solutions.`);
        await load();
      } catch (x) { tell(""); if (!needLogin(x)) $("note-list-error").textContent = x.message; }
    });
    pick.click();
  }

  async function remove(l) {
    if (!(await ask(`Remove “${lectureName(l.title)}”?`, `The notes and solutions of this lecture will be deleted for Class ${l.class_level}. It cannot be undone. Your PDF files on your computer are not touched.`, "Remove"))) return;
    const paths = [];
    for (let n = 1; n <= MOST_PAGES; n++) paths.push(`${l.id}/a/${n}`, `${l.id}/s/${n}`);
    await file("DELETE", "notes", JSON.stringify({ prefixes: paths }), "application/json");
    await rpc("teacher_remove_lecture", { p_id: l.id });
    await load();
  }

  const update = (l, published, released) => rpc("teacher_update_lecture", { p_id: l.id, p_published: published, p_released: released });
  function row(l) {
    const change = (published, released) => async () => { await update(l, published, released); await load(); };
    const name = lectureName(l.title), ready = l.assignment_pages > 0;
    const state = !ready ? "Upload not finished" : !l.published ? "Hidden from students"
      : l.solution_pages && l.solutions_released ? "Notes and solutions shown" : "Notes shown";
    return el("li", { className: "p-note-row" },
      el("div", {},
        el("strong", { textContent: name }),
        el("p", { className: "muted", textContent: `Notes ${l.assignment_pages || 0} pages, ${l.solution_pages ? `solutions ${l.solution_pages} pages` : "no solutions yet"}.` }),
        el("p", { className: "p-state" + (ready && l.published ? " on" : ""), textContent: state })),
      el("div", { className: "p-tools" },
        ready ? view(l, "a", "View notes") : null,
        ready && l.solution_pages ? view(l, "s", "View solutions") : null,
        ready ? button(l.published ? "Hide from students" : "Show to students", l.published ? "btn-outline" : "btn-accent", change(!l.published, null), `${l.published ? "Hide" : "Show"} ${name}`) : null,
        ready && l.solution_pages ? button(l.solutions_released ? "Hide solutions" : "Show solutions", "btn-outline", change(null, !l.solutions_released), `${l.solutions_released ? "Hide" : "Show"} solutions of ${name}`) : null,
        ready && !l.solution_pages ? button("Add solutions", "btn-outline", async () => addSolutions(l), "Add solutions of " + name) : null,
        button("Remove", "btn-plain", () => remove(l), "Remove " + name)));
  }

  const opened = new Set();
  function chapterBox(cls, name, list) {
    const key = cls + name, shown = list.filter(l => l.published && l.assignment_pages).length, all = shown === list.length;
    const box = el("details", { className: "p-chapter", open: opened.has(key) },
      el("summary", { textContent: `${name}: ${list.length} ${list.length === 1 ? "lecture" : "lectures"}, ${shown} shown` }),
      el("div", { className: "p-tools" }, button(all ? "Hide whole chapter" : "Show whole chapter", "btn-outline", async () => {
        if (!all && !(await ask(`Show all of ${name}?`, `Class ${cls} students will see the notes of all ${list.length} lectures. Solutions stay as they are.`, "Show all"))) return;
        for (const l of list) if (l.published === all) await update(l, !all, null);
        await load();
      }, `${all ? "Hide" : "Show"} all of ${name}, Class ${cls}`)),
      el("ul", { className: "p-list" }, ...list.map(row)));
    box.addEventListener("toggle", () => { if (box.open) opened.add(key); else opened.delete(key); });
    return box;
  }
  function draw() {
    $("note-lists").replaceChildren(...[11, 12].map(c => {
      const mine = lectures.filter(l => l.class_level === c);
      return el("section", { className: "p-panel" },
        el("h3", { textContent: `Class ${c}` }),
        ...(mine.length ? chapters(mine).map(([name, list]) => chapterBox(c, name, list)) : [el("p", { className: "muted", textContent: "Nothing uploaded yet." })]));
    }));
  }

  async function load() { lectures = await rpc("teacher_lectures"); draw(); }
  load().catch(e => { if (!needLogin(e) && e.code !== "42501") $("note-list-error").textContent = e.message; });
})();

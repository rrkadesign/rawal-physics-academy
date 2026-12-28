/* Teacher page: class assignments and their solutions, one set for each lecture.
   A PDF is turned into page pictures here, in the teacher's browser. Only the
   pictures are stored; the PDF file itself is never uploaded. */
(function () {
  const { $, el, rpc, file, signedIn, when, needLogin } = window.RPA;
  if (!signedIn() || new URLSearchParams(location.hash.slice(1)).get("setup")) return;

  const MOST_PAGES = 40;
  let lectures = [];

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
    const small = await as("image/webp");   // some browsers cannot make WebP and give a PNG instead
    return small && small.type === "image/webp" ? small : as("image/jpeg");
  }

  async function steady(job) {   // the same step again if the internet drops for a moment
    for (let go = 1; ; go++) {
      try { return await job(); }
      catch (x) { if (!x.offline || go === 5) throw x; await new Promise(ok => setTimeout(ok, 3000)); }
    }
  }
  async function send(id, kind, doc, say) {
    for (let n = 1; n <= doc.numPages; n++) {
      say(`${kind === "a" ? "Assignment" : "Solutions"}: page ${n} of ${doc.numPages}…`);
      const image = await picture(doc, n);
      await steady(() => file("POST", `notes/${id}/${kind}/${n}`, image, image.type));
    }
    await steady(() => rpc("teacher_set_lecture_pages", { p_id: id, p_kind: kind, p_pages: doc.numPages }));
  }

  /* ---- upload a new lecture ---- */
  const ask = (title, text, ok) => new Promise(done => {
    const d = $("ask");
    $("ask-title").textContent = title; $("ask-text").textContent = text; $("ask-ok").textContent = ok;
    d.returnValue = "";
    d.addEventListener("close", () => done(d.returnValue === "yes"), { once: true });
    d.showModal();
  });

  $("note-form").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("note-btn"), say = m => { $("note-state").textContent = m; }, err = $("note-error");
    const cls = Number($("note-class").value), title = $("note-title").value.trim().replace(/\s+/g, " ");
    const assignment = $("note-a").files[0], solutions = $("note-s").files[0];
    err.textContent = ""; say("");
    if (!title || !assignment) { err.textContent = "Please give the lecture a name and choose the assignment PDF."; return; }
    if (lectures.some(l => l.class_level === cls && l.title.toLowerCase() === title.toLowerCase())) { err.textContent = `Class ${cls} already has a lecture with this name.`; return; }
    btn.disabled = true;
    try {
      say("Reading the PDF…");
      const a = await openPdf(assignment), s = solutions ? await openPdf(solutions) : null;
      say("");
      if (await ask(`Upload “${title}” for Class ${cls}?`, `Assignment: ${a.numPages} pages. ${s ? `Solutions: ${s.numPages} pages, hidden until you press Show solutions.` : "No solutions file yet."} Class ${cls} students will see the assignment as soon as it is uploaded.`, "Upload")) {
        const id = await steady(() => rpc("teacher_add_lecture", { p_class: cls, p_title: title }));
        try {
          if (s) await send(id, "s", s, say);
          await send(id, "a", a, say);     // last: students see the lecture only once everything is in
          e.target.reset();
          say(`${title} is uploaded for Class ${cls}. Press View to check how the pages look.`);
        } catch (x) {
          say("");
          throw new Error(x.message + " The upload did not finish: remove it below and try again.");
        } finally { await load(); }
      }
    } catch (x) { say(""); if (!needLogin(x)) err.textContent = x.message; }
    btn.disabled = false;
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
  const view = (l, kind, text) => el("a", { className: "btn btn-sm btn-outline", href: `notes.html?id=${l.id}&kind=${kind}`, textContent: text, ariaLabel: `${text}: ${l.title}` });

  function addSolutions(l) {
    const pick = el("input", { type: "file", accept: ".pdf,application/pdf" });
    pick.addEventListener("change", async () => {
      const say = m => { $("note-list-state").textContent = m; };
      $("note-list-error").textContent = "";
      try {
        say("Reading the PDF…");
        await send(l.id, "s", await openPdf(pick.files[0]), say);
        say(`Solutions of ${l.title} are uploaded. They stay hidden until you press Show solutions.`);
        await load();
      } catch (x) { say(""); if (!needLogin(x)) $("note-list-error").textContent = x.message; }
    });
    pick.click();
  }

  async function remove(l) {
    if (!(await ask(`Remove “${l.title}”?`, `The assignment and solutions of this lecture will be deleted for Class ${l.class_level}. It cannot be undone. Your PDF files on your computer are not touched.`, "Remove"))) return;
    const paths = [];
    for (let n = 1; n <= MOST_PAGES; n++) paths.push(`${l.id}/a/${n}`, `${l.id}/s/${n}`);
    await file("DELETE", "notes", JSON.stringify({ prefixes: paths }), "application/json");
    await rpc("teacher_remove_lecture", { p_id: l.id });
    await load();
  }

  function row(l) {
    const change = (published, released) => async () => { await rpc("teacher_update_lecture", { p_id: l.id, p_published: published, p_released: released }); await load(); };
    const state = !l.ready ? "Upload not finished" : !l.published ? "Hidden from students"
      : l.solution_pages && l.solutions_released ? "Assignment and solutions shown" : "Assignment shown";
    return el("li", { className: "p-note-row" },
      el("div", {},
        el("strong", { textContent: l.title }),
        el("p", { className: "muted", textContent: `Added ${when(l.created_at)}. Assignment ${l.assignment_pages || 0} pages, ${l.solution_pages ? `solutions ${l.solution_pages} pages` : "no solutions yet"}.` }),
        el("p", { className: "p-state" + (l.ready && l.published ? " on" : ""), textContent: state })),
      el("div", { className: "p-tools" },
        l.ready ? view(l, "a", "View assignment") : null,
        l.ready && l.solution_pages ? view(l, "s", "View solutions") : null,
        l.ready && l.solution_pages ? button(l.solutions_released ? "Hide solutions" : "Show solutions", l.solutions_released ? "btn-outline" : "btn-accent", change(null, !l.solutions_released), `${l.solutions_released ? "Hide" : "Show"} solutions of ${l.title}`) : null,
        l.ready && !l.solution_pages ? button("Add solutions", "btn-outline", async () => addSolutions(l), "Add solutions of " + l.title) : null,
        l.ready ? button(l.published ? "Hide from students" : "Show to students", "btn-outline", change(!l.published, null), `${l.published ? "Hide" : "Show"} ${l.title}`) : null,
        button("Remove", "btn-plain", () => remove(l), "Remove " + l.title)));
  }

  function draw() {
    $("note-lists").replaceChildren(...[11, 12].map(c => {
      const mine = lectures.filter(l => l.class_level === c);
      return el("section", { className: "p-panel" },
        el("h3", { textContent: `Class ${c}` }),
        mine.length ? el("ul", { className: "p-list" }, ...mine.map(row)) : el("p", { className: "muted", textContent: "Nothing uploaded yet." }));
    }));
  }

  async function load() { lectures = await rpc("teacher_lectures"); draw(); }
  load().catch(e => { if (!needLogin(e) && e.code !== "42501") $("note-list-error").textContent = e.message; });
})();

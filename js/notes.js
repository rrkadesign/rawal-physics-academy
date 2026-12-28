/* Shows the pages of one assignment or its solutions, for reading only */
(function () {
  const { $, el, rpc, file, signedIn, needLogin, lectureName, chapterName } = window.RPA;
  $("year").textContent = new Date().getFullYear();
  if (!signedIn()) return location.replace("students.html");

  const q = new URLSearchParams(location.search), id = q.get("id") || "", kind = q.get("kind") === "s" ? "s" : "a";
  const pages = $("n-pages");
  pages.addEventListener("contextmenu", e => e.preventDefault());
  pages.addEventListener("dragstart", e => e.preventDefault());
  document.addEventListener("keydown", e => {   // Ctrl+S and Ctrl+P (Cmd on a Mac)
    if ((e.ctrlKey || e.metaKey) && ["s", "p"].includes(e.key.toLowerCase())) e.preventDefault();
  });

  /* the reader's own name across every page, so a shared screenshot shows whose it was */
  function mark(ctx, width, height, name) {
    const size = Math.round(width / 34), text = `${name}, Rawal Physics Academy`;
    ctx.save();
    ctx.font = `700 ${size}px sans-serif`;
    ctx.fillStyle = "rgba(30, 45, 110, 0.13)";
    ctx.textAlign = "center";
    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 6);
    const step = ctx.measureText(text).width + size * 4, far = Math.hypot(width, height) / 2;
    for (let row = 0, y = -far; y <= far; y += size * 9, row++)
      for (let x = -far - (row % 2) * step / 2; x <= far + step / 2; x += step) ctx.fillText(text, x, y);
    ctx.restore();
  }

  async function paint(canvas, n, name) {
    for (let go = 1; ; go++) {
      try {
        const image = await createImageBitmap(await (await file("GET", `authenticated/notes/${id}/${kind}/${n}`)).blob());
        canvas.width = image.width; canvas.height = image.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        mark(ctx, image.width, image.height, name);
        image.close();
        return;
      } catch (e) {
        if (needLogin(e)) return;
        if (!e.offline || go === 4) { $("n-error").textContent = `Page ${n} could not be loaded. ${e.message} Refresh the page to try again.`; return; }
        await new Promise(ok => setTimeout(ok, 3000));
      }
    }
  }

  rpc("open_lecture", { p_id: id }).then(l => {
    const teacher = l.role === "teacher", count = kind === "s" ? l.solution_pages : l.assignment_pages;
    if (teacher) { $("n-back").href = "teacher.html"; }
    const what = kind === "s" ? "Solutions" : "Notes and assignment", name = lectureName(l.title);
    document.title = `${what}: ${name} | Rawal Physics Academy`;
    $("n-title").textContent = name;
    if (!count) { $("n-sub").textContent = ""; $("n-error").textContent = what + " are not shown yet."; return; }
    $("n-sub").textContent = `${what}, Class ${l.class_level}, ${chapterName(l.title)}. ${count} ${count === 1 ? "page" : "pages"}.`;
    const watch = new IntersectionObserver(list => list.forEach(x => {
      if (!x.isIntersecting) return;
      watch.unobserve(x.target);
      paint(x.target, Number(x.target.dataset.n), l.name);
    }), { rootMargin: "800px" });
    for (let n = 1; n <= count; n++) {
      const canvas = el("canvas", { className: "sol-page n-page", width: 210, height: 297, role: "img", ariaLabel: `${what}, page ${n}` });
      canvas.dataset.n = n;
      pages.append(canvas);
      watch.observe(canvas);
    }
  }).catch(e => {
    if (needLogin(e)) return;
    $("n-title").textContent = "Not available";
    $("n-error").textContent = e.message;
  });
})();

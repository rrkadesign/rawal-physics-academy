/* The exam screen for JEE Main pattern tests, laid out and behaving like the real computer test:
   an answer counts only after a Save or Mark button, the palette has five states, numbers are
   typed on an on-screen keypad. Uses the academy's own name and logo, never NTA's.
   js/student-test.js calls RPAJee.intro() before the clock starts and RPAJee.run() for the test. */
(function () {
  const L = "ABCD";
  const minus = n => String(n).replace("-", "\u2212");
  const two = n => String(n).padStart(2, "0");
  const is = (title, questions) => /\bJEE\b/i.test(title || "") || !!(questions && questions.some(q => /^math/i.test(q.section || "")));
  const STATES = [["nv", "Not Visited"], ["no", "Not Answered"], ["ans", "Answered"], ["mk", "Marked for Review"], ["am", "Answered & Marked for Review (will be considered for evaluation)"]];

  function make(html, cls, id) {
    const d = document.createElement("div");
    d.className = cls; d.id = id; d.innerHTML = html;
    document.body.appendChild(d);
    document.body.classList.add("jee-on");
    return d;
  }
  const drop = id => { const x = document.getElementById(id); if (x) x.remove(); if (!document.querySelector(".jee")) document.body.classList.remove("jee-on"); };
  const top = () => `<header class="jee-top"><img src="assets/logo-192.png" alt="" width="44" height="44"><div><strong>Rawal Physics Academy</strong><small>JEE Main practice test, computer based</small></div></header>`;
  const legend = () => `<ul class="jee-key">${STATES.map(([c, t]) => `<li><i class="jp ${c}">${c === "nv" ? "1" : ""}</i><span>${t}.</span></li>`).join("")}</ul>`;

  const rules = (minutes, mc, mw) => `
    <h2>General instructions</h2>
    <ol>
      <li>The test is of ${minutes} minutes. The clock at the top right shows the time remaining. When it reaches zero the test is submitted by itself.</li>
      <li>The question palette on the right shows the status of each question:${legend()}</li>
      <li>Press <b>&gt;</b> beside the palette to hide it and make the question wider. Press <b>&lt;</b> to bring it back.</li>
    </ol>
    <h2>Going to a question</h2>
    <ol>
      <li>Press a number in the palette to go straight to that question. This <b>does not save</b> your answer to the question you are leaving.</li>
      <li>Press <b>Save &amp; Next</b> to save your answer and go to the next question.</li>
      <li>Press <b>Mark for Review &amp; Next</b> to save your answer, mark the question and go to the next one.</li>
      <li>The subjects and their sections are along the top. After the last question of a section you move to the next section.</li>
    </ol>
    <h2>Answering</h2>
    <ol>
      <li>Choose an option by pressing its circle. Press it again, or press <b>Clear Response</b>, to remove it.</li>
      <li>In Section B, type the number with the keypad on the screen.</li>
      <li><b>An answer is counted only if you have pressed Save &amp; Next, Save &amp; Mark for Review, or Mark for Review &amp; Next.</b></li>
      <li>Each correct answer gets +${mc} marks and each wrong answer ${minus(mw)}. A question you leave gets 0.</li>
    </ol>`;

  /* ---- the instruction page; the clock has not started yet ---- */
  function intro(o) {
    const box = make(`${top()}<div class="jee-ins">
      <h1></h1><p class="jee-note" hidden></p>${rules(o.minutes, o.correct, o.wrong)}
      <label class="jee-ok"><input type="checkbox" id="jee-read"> <span>I have read and understood the instructions.</span></label>
      <div class="jee-go"><button type="button" class="jb blue" id="jee-begin" disabled>PROCEED</button></div>
      <p class="jee-err" role="alert"></p></div>`, "jee jee-page", "jee-intro");
    box.querySelector("h1").textContent = o.title;
    const note = box.querySelector(".jee-note");
    if (o.note) { note.hidden = false; note.textContent = o.note; }
    const go = box.querySelector("#jee-begin"), row = box.querySelector(".jee-go"), err = box.querySelector(".jee-err");
    box.querySelector("#jee-read").addEventListener("change", e => { go.disabled = !e.target.checked; });
    (o.links || []).forEach(([text, act]) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "jb"; b.textContent = text;
      b.addEventListener("click", () => { if (act === "back") location.href = o.back; else { drop("jee-intro"); act(); } });
      row.appendChild(b);
    });
    go.addEventListener("click", async () => {
      go.disabled = true; err.textContent = "";
      if (window.innerWidth > 900 && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      try { await o.begin(); drop("jee-intro"); }
      catch (e) { err.textContent = e.message; go.disabled = false; }
    });
  }

  /* ---- the test ---- */
  // T: {title, minutes, correct, wrong, student, questions[{q,o,kind,section}]}
  // server: {state:{answers,marked,visited,cur,start}, save(answers, S), submit(answers) -> result, done(result)}
  function run(T, server) {
    const Q = T.questions, N = Q.length, S = server.state;
    const saved = S.answers.slice();
    const marked = Array.isArray(S.marked) && S.marked.length === N ? S.marked.slice() : Array(N).fill(false);
    const visited = Array.isArray(S.visited) && S.visited.length === N ? S.visited.slice() : saved.map((a, i) => a !== null || marked[i]);
    const LIMIT = T.minutes * 60000;
    let cur = 0, draft = null, over = false, tick = null;

    // a subject with both kinds of question is shown as its Section A and Section B
    const mixed = s => new Set(Q.filter(q => q.section === s).map(q => q.kind === "number")).size > 1;
    const group = q => (q.section || "Questions") + (mixed(q.section) ? (q.kind === "number" ? " Section B" : " Section A") : "");
    const GROUPS = [...new Set(Q.map(group))];
    const of = g => Q.map((q, i) => i).filter(i => group(Q[i]) === g);
    const status = i => marked[i] ? (saved[i] !== null ? "am" : "mk") : saved[i] !== null ? "ans" : visited[i] ? "no" : "nv";
    const tally = list => { const c = { nv: 0, no: 0, ans: 0, mk: 0, am: 0 }; list.forEach(i => c[status(i)]++); return c; };

    const box = make(`
      ${top()}
      <div class="jee-who">
        <div class="jee-face" aria-hidden="true"><svg viewBox="0 0 48 48"><circle cx="24" cy="17" r="9"/><path d="M6 46c0-11 8-17 18-17s18 6 18 17z"/></svg></div>
        <dl><dt>Candidate Name</dt><dd id="jee-name"></dd><dt>Exam Name</dt><dd id="jee-exam"></dd><dt>Subject Name</dt><dd>Paper 1 (B.E./B.Tech)</dd><dt>Remaining Time</dt><dd><span id="jee-time" role="timer">00:00:00</span></dd></dl>
      </div>
      <div class="jee-main">
        <section class="jee-left">
          <div class="jee-bar"><span id="jee-save" role="status"></span><button type="button" class="jee-link" id="jee-qp">Question Paper</button><button type="button" class="jee-link" id="jee-help">Instructions</button></div>
          <div class="jee-tabs" id="jee-tabs" role="group" aria-label="Sections"></div>
          <div class="jee-qhead"><h2 id="jee-qno"></h2><span>Correct: +${T.correct} &nbsp; Wrong: ${minus(T.wrong)}</span>
            <button type="button" class="jee-round" id="jee-down" aria-label="Go to the bottom of the question">&#8595;</button><button type="button" class="jee-round" id="jee-up" aria-label="Go to the top of the question">&#8593;</button></div>
          <div class="jee-q" id="jee-q"><div class="q-text" id="jee-text"></div><div id="jee-answer"></div></div>
          <p class="jee-err" id="jee-warn" role="alert"></p>
          <div class="jee-acts">
            <button type="button" class="jb green" id="jee-sn">SAVE &amp; NEXT</button>
            <button type="button" class="jb" id="jee-clear">CLEAR RESPONSE</button>
            <button type="button" class="jb orange" id="jee-sm">SAVE &amp; MARK FOR REVIEW</button>
            <button type="button" class="jb blue" id="jee-mn">MARK FOR REVIEW &amp; NEXT</button>
          </div>
          <div class="jee-foot"><button type="button" class="jb" id="jee-back">&lt;&lt; BACK</button><button type="button" class="jb" id="jee-next">NEXT &gt;&gt;</button><button type="button" class="jb green" id="jee-submit">SUBMIT</button></div>
        </section>
        <button type="button" class="jee-fold" id="jee-fold" aria-controls="jee-side" aria-expanded="true" aria-label="Hide the question palette">&gt;</button>
        <aside class="jee-side" id="jee-side">
          <ul class="jee-counts" id="jee-counts"></ul>
          <h3 id="jee-sec"></h3>
          <p>Choose a Question</p>
          <div class="jee-pal" id="jee-pal"></div>
        </aside>
      </div>
      <dialog class="jee-dlg" id="jee-sum" aria-label="Exam summary"><h3>Exam Summary</h3><div class="jee-scroll" id="jee-table"></div><p>Are you sure you want to submit? You can't change your answers after this.</p><div class="jee-go"><button type="button" class="jb green" id="jee-yes">YES, SUBMIT</button><button type="button" class="jb" id="jee-no">NO</button></div></dialog>
      <dialog class="jee-dlg wide" id="jee-view" aria-label="Question paper and instructions"><h3 id="jee-view-h"></h3><div class="jee-scroll" id="jee-view-b"></div><div class="jee-go"><button type="button" class="jb blue" id="jee-close">CLOSE</button></div></dialog>
    `, "jee jee-exam", "jee-exam");
    const $ = id => box.querySelector("#" + id);
    $("jee-name").textContent = T.student;
    $("jee-exam").textContent = T.title;
    box.addEventListener("contextmenu", e => e.preventDefault());

    const persist = () => { if (!over) server.save(saved.slice(), { marked, visited, start: S.start, phase: "test" }); };

    function go(i, keepWarn) {
      cur = (i + N) % N;
      visited[cur] = true;
      draft = saved[cur];
      if (!keepWarn) $("jee-warn").textContent = "";
      persist(); question(); panel();
    }

    function question() {
      const q = Q[cur];
      $("jee-qno").textContent = "Question No. " + (cur + 1);
      $("jee-text").innerHTML = q.q;
      const a = $("jee-answer");
      if (q.kind === "number") keypad(a); else options(a);
      $("jee-q").scrollTop = 0;
      $("jee-back").disabled = cur === 0;
      $("jee-next").disabled = cur === N - 1;
    }
    function options(a) {
      a.className = "jee-opts"; a.setAttribute("role", "radiogroup"); a.innerHTML = "";
      Q[cur].o.forEach((text, k) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "jee-opt"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(draft === k));
        b.innerHTML = `<i aria-hidden="true"></i><b>(${L[k]})</b><span>${text}</span>`;
        b.addEventListener("click", () => {
          draft = draft === k ? null : k;
          $("jee-warn").textContent = "";
          [...a.children].forEach((x, j) => x.setAttribute("aria-checked", String(draft === j)));
        });
        a.appendChild(b);
      });
    }
    function keypad(a) {
      a.className = "jee-num"; a.removeAttribute("role");
      const keys = [["7", "8", "9"], ["4", "5", "6"], ["1", "2", "3"], ["0", ".", "-"]];
      a.innerHTML = `<input id="jee-input" type="text" readonly aria-label="Your answer">
        <div class="jee-pad"><button type="button" class="jk all" data-k="back">Backspace</button>
        ${keys.flat().map(k => `<button type="button" class="jk" data-k="${k}">${k}</button>`).join("")}
        <div class="all two"><button type="button" class="jk" data-k="left" aria-label="Move left">&#8592;</button><button type="button" class="jk" data-k="right" aria-label="Move right">&#8594;</button></div>
        <button type="button" class="jk all" data-k="clear">Clear All</button></div>`;
      const inp = a.querySelector("input");
      let text = draft === null ? "" : String(draft), at = text.length;
      const paint = () => { inp.value = text; inp.focus({ preventScroll: true }); inp.setSelectionRange(at, at); };
      inp.value = text;
      a.querySelectorAll(".jk").forEach(b => b.addEventListener("click", () => {
        const k = b.dataset.k;
        if (k === "back") { if (at) { text = text.slice(0, at - 1) + text.slice(at); at--; } }
        else if (k === "left") at = Math.max(0, at - 1);
        else if (k === "right") at = Math.min(text.length, at + 1);
        else if (k === "clear") { text = ""; at = 0; }
        else {
          const next = text.slice(0, at) + k + text.slice(at);
          // only what can still become a number: one minus sign in front, one point
          if (next.length <= 12 && /^-?\d*\.?\d*$/.test(next)) { text = next; at++; }
        }
        draft = /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
        $("jee-warn").textContent = "";
        paint();
      }));
    }

    function panel() {
      const now = group(Q[cur]), list = of(now);
      const tabs = $("jee-tabs");
      tabs.innerHTML = "";
      GROUPS.forEach(g => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = g;
        if (g === now) b.setAttribute("aria-current", "true");
        b.addEventListener("click", () => { if (g !== now) go(of(g)[0]); });
        tabs.appendChild(b);
      });
      const at = tabs.querySelector("[aria-current]");
      tabs.scrollLeft = at.offsetLeft - tabs.offsetLeft - 40;
      const c = tally(list);
      $("jee-counts").innerHTML = STATES.map(([k, t]) => `<li class="${k === "am" ? "all" : ""}"><i class="jp ${k}">${c[k]}</i><span>${k === "am" ? "Answered &amp; Marked for Review (will be considered for evaluation)" : t}</span></li>`).join("");
      $("jee-sec").textContent = now;
      const pal = $("jee-pal");
      pal.innerHTML = "";
      list.forEach(i => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "jp " + status(i) + (i === cur ? " cur" : ""); b.textContent = i + 1;
        b.setAttribute("aria-label", `Question ${i + 1}, ${STATES.find(s => s[0] === status(i))[1]}`);
        b.addEventListener("click", () => { go(i); if (window.innerWidth <= 900) fold(true); });
        pal.appendChild(b);
      });
    }

    /* ---- the buttons ---- */
    const keep = mark => { saved[cur] = draft; marked[cur] = mark; go(cur + 1); };
    $("jee-sn").addEventListener("click", () => keep(false));
    $("jee-mn").addEventListener("click", () => keep(true));
    $("jee-sm").addEventListener("click", () => {
      if (draft === null) { $("jee-warn").textContent = "Please answer the question first, or press Mark for Review & Next."; return; }
      keep(true);
    });
    $("jee-clear").addEventListener("click", () => { saved[cur] = null; draft = null; marked[cur] = false; $("jee-warn").textContent = ""; persist(); question(); panel(); });
    $("jee-back").addEventListener("click", () => go(cur - 1));
    $("jee-next").addEventListener("click", () => go(cur + 1));
    $("jee-down").addEventListener("click", () => $("jee-q").scrollTo({ top: $("jee-q").scrollHeight, behavior: "smooth" }));
    $("jee-up").addEventListener("click", () => $("jee-q").scrollTo({ top: 0, behavior: "smooth" }));

    function fold(shut) {
      box.classList.toggle("folded", shut);
      const b = $("jee-fold");
      b.textContent = shut ? "<" : ">";
      b.setAttribute("aria-expanded", String(!shut));
      b.setAttribute("aria-label", (shut ? "Show" : "Hide") + " the question palette");
    }
    $("jee-fold").addEventListener("click", () => fold(!box.classList.contains("folded")));
    if (window.innerWidth <= 900) fold(true);

    function view(title, fill) {
      $("jee-view-h").textContent = title;
      fill($("jee-view-b"));
      $("jee-view").showModal();
      $("jee-view-b").scrollTop = 0;
    }
    $("jee-help").addEventListener("click", () => view("Instructions", b => { b.innerHTML = rules(T.minutes, T.correct, T.wrong); }));
    $("jee-qp").addEventListener("click", () => view("Question Paper", b => {
      b.innerHTML = GROUPS.map(g => `<h4>${g}</h4>` + of(g).map(i => `<div class="jee-qp"><b>Q. ${i + 1}</b><div class="q-text">${Q[i].q}</div>${Q[i].kind === "number" ? "" : Q[i].o.map((t, k) => `<div class="jee-opt"><b>(${L[k]})</b><span>${t}</span></div>`).join("")}</div>`).join("")).join("");
    }));
    $("jee-close").addEventListener("click", () => $("jee-view").close());

    $("jee-submit").addEventListener("click", () => {
      const head = ["Section", "Questions", "Answered", "Not Answered", "Marked for Review", "Answered & Marked", "Not Visited"];
      const row = (name, list) => { const c = tally(list); return `<tr><th scope="row">${name}</th>${[list.length, c.ans, c.no, c.mk, c.am, c.nv].map(n => `<td>${n}</td>`).join("")}</tr>`; };
      $("jee-table").innerHTML = `<table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${GROUPS.map(g => row(g, of(g))).join("")}${row("Total", Q.map((q, i) => i))}</tbody></table>`;
      $("jee-sum").showModal();
    });
    $("jee-no").addEventListener("click", () => $("jee-sum").close());
    $("jee-yes").addEventListener("click", finish);

    async function finish() {
      if (over) return;
      over = true;
      clearInterval(tick);
      box.querySelectorAll("dialog[open]").forEach(d => d.close());
      box.classList.add("sending");
      const result = await server.submit(saved.slice());   // keeps retrying until it gets through
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      drop("jee-exam");
      server.done(result);
    }

    function clock() {
      const left = Math.max(0, Math.round((LIMIT - (Date.now() - S.start)) / 1000));
      $("jee-time").textContent = `${two(Math.floor(left / 3600))}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`;
      $("jee-time").classList.toggle("low", left <= 300);
      if (!left) finish();
    }

    go(S.cur || 0);
    tick = setInterval(clock, 1000);
    clock();
  }

  window.RPAJee = { is, intro, run };
})();

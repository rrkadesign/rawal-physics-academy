/* =========================================================
   Student login area: talks to the academy's own database (Supabase).
   The key below is the public one, made to be seen in web pages. It can only
   call the few functions the database allows, and each checks who is asking.
   ========================================================= */
window.RPA = (function () {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);   // local testing uses a stand-in server
  const BASE = local ? location.origin : "https://gacduoafufeebyamnmzv.supabase.co";
  const KEY = "sb_publishable_Tx6UXExkX5jamakU1l4_cg_g5LhO460";
  const STORE = "rpa-login";

  const read = () => { try { return JSON.parse(sessionStorage.getItem(STORE)); } catch (e) { return null; } };
  const keep = s => sessionStorage.setItem(STORE, JSON.stringify({ access: s.access_token, refresh: s.refresh_token, until: Date.now() + s.expires_in * 1000 }));
  const forget = () => sessionStorage.removeItem(STORE);

  /* offline: true on an error means the request never arrived, so it is safe to try again */
  async function post(path, body, token) {
    let res;
    const headers = { apikey: KEY, "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    try { res = await fetch(BASE + path, { method: "POST", headers, body: JSON.stringify(body || {}) }); }
    catch (e) { throw Object.assign(new Error("No internet connection. Please check and try again."), { offline: true }); }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }
    if (!res.ok) {
      const down = res.status >= 500 || res.status === 429;
      const msg = down && !(data && data.error) ? "The server is busy. Please try again in a minute."
        : (data && (data.error || data.message || data.msg)) || "Something went wrong. Please try again.";
      throw Object.assign(new Error(msg), { status: res.status, offline: down, code: data && (data.error_code || data.code) });
    }
    return data;
  }

  let refreshing = null;
  async function token() {
    const s = read();
    if (!s) throw Object.assign(new Error("Please log in."), { status: 401 });
    if (Date.now() < s.until - 60000) return s.access;
    refreshing = refreshing || post("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh })
      .then(keep).finally(() => { refreshing = null; });
    try { await refreshing; }
    catch (e) { if (e.offline) throw e; forget(); throw Object.assign(new Error("Please log in again."), { status: 401 }); }
    return read().access;
  }

  async function login(username, password) {
    const name = username.trim().toLowerCase().replace(/\s+/g, "");
    try { keep(await post("/auth/v1/token?grant_type=password", { email: name + "@students.rawalphysics.com", password: password.trim() })); }
    catch (e) {
      if (e.status === 429) throw new Error("Too many tries. Please wait a few minutes.");
      if (!e.offline) throw new Error("Wrong username or password.");
      throw e;
    }
  }
  async function logout() {
    const s = read();
    forget();
    if (s) { try { await post("/auth/v1/logout?scope=local", {}, s.access); } catch (e) { /* already forgotten here */ } }
    location.href = "students.html";
  }

  const rpc = async (name, args) => post("/rest/v1/rpc/" + name, args, await token());
  const manage = async body => post("/functions/v1/manage-students", body, body.action === "setup" ? null : await token());

  /* page pictures of class assignments: the database checks who may read or change each one */
  async function file(method, path, body, type) {
    const headers = { apikey: KEY, Authorization: "Bearer " + await token() };
    if (type) headers["Content-Type"] = type;
    if (method === "POST") headers["x-upsert"] = "true";
    let res;
    try { res = await fetch(BASE + "/storage/v1/object/" + path, { method, headers, body, cache: "no-store" }); }
    catch (e) { throw Object.assign(new Error("No internet connection. Please check and try again."), { offline: true }); }
    if (!res.ok) {
      const down = res.status >= 500 || res.status === 429;
      throw Object.assign(new Error(down ? "The server is busy. Please try again in a minute." : "This page is not available."), { status: res.status, offline: down });
    }
    return res;
  }

  /* small page helpers */
  const $ = id => document.getElementById(id);
  function el(tag, props, ...kids) {
    const n = Object.assign(document.createElement(tag), props || {});
    n.append(...kids.filter(k => k !== null && k !== undefined));
    return n;
  }
  const when = t => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const mins = s => (s >= 3600 ? Math.floor(s / 3600) + ":" + String(Math.floor(s / 60) % 60).padStart(2, "0") : Math.floor(s / 60)) + ":" + String(s % 60).padStart(2, "0");
  const minus = n => String(n).replace("-", "\u2212");
  const needLogin = e => { if (e.status === 401 || e.code === "28000") { forget(); location.replace("students.html"); return true; } return false; };

  /* a lecture's title is "Chapter / Lecture name"; group them by chapter, in chapter and lecture order */
  const lectureName = title => title.split(" / ").pop();
  const chapterName = title => (title.includes(" / ") ? title.split(" / ")[0] : "Other lectures");
  function chapters(list) {
    const order = (a, b) => a.localeCompare(b, "en", { numeric: true }), map = new Map();
    [...list].sort((a, b) => order(a.title, b.title)).forEach(l => {
      const c = chapterName(l.title);
      if (!map.has(c)) map.set(c, []);
      map.get(c).push(l);
    });
    return [...map].sort((a, b) => order(a[0], b[0]));
  }

  return { login, logout, rpc, manage, file, lectureName, chapterName, chapters, signedIn: () => !!read(), forget, $, el, when, mins, minus, needLogin };
})();

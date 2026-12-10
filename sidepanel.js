"use strict";

/* ---------- constants ---------- */
const INST = crypto.randomUUID();
const NCOL = ["#D9803A", "#C2543A", "#B8943A", "#6E9F6B", "#5E8CA8", "#9B6BA8"];
const ACCENTS = {
  coral: ["#B5532B", "#F0997B"],
  amber: ["#8F5A0B", "#EF9F27"],
  green: ["#4B6F1F", "#97C459"],
  teal: ["#0F6E56", "#5DCAA5"],
  purple: ["#6B4FB0", "#AFA9EC"],
  blue: ["#185FA5", "#85B7EB"],
};
const PRESETS = [["Cream", "#f6e6c8"], ["Peach", "#f5cdb6"], ["Sage", "#d6e2c3"], ["Dusk", "#5a4a42"]];
const ICONS = {
  notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  dots: '<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  star: '<path d="M12 3l2.8 5.9 6.2.9-4.5 4.4 1.1 6.3L12 17.5 6.4 20.5l1.1-6.3L3 9.8l6.2-.9z"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  palette: '<path d="M12 3a9 9 0 100 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a3 3 0 003-3c0-6-4-11-8-11z"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="7.5" r="1"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M3 17l5-5 4 4 3-3 6 6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  minus: '<path d="M5 12h14"/>',
  expand: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
};

const $ = (id) => document.getElementById(id);
const svg = (name, size = 16) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (s) => esc(s).replace(/"/g, "&quot;");

/* ---------- state ---------- */
let S = null;                 // persisted state
let ctx = { tabId: null, host: "", title: "" };
let override = null;          // scope key chosen via favourites/search, until the tab changes
let view = "note";            // "note" | "flow"
let renId = null;             // note being renamed
let menuId = null;            // note whose menu is open
let lastDel = null;           // for undo
let flowText = false;         // flowchart shown as text instead of canvas
let canvas = null;            // drag-and-drop editor (canvas.js)
let dirty = false;            // unsaved changes in this instance

// "?wide=1" is the full-tab flowchart view opened by the Expand button.
const PARAMS = new URLSearchParams(location.search);
const WIDE = PARAMS.get("wide") === "1";

const DEFAULT_SETTINGS = { mode: "global", theme: "system", accent: "coral", density: "comfortable", fontSize: 14 };

function newNote(title, text = "", n = 0) {
  return {
    id: crypto.randomUUID(), title, text, flow: "", color: NCOL[n % NCOL.length],
    fav: false, wp: null, dim: 85, updated: Date.now(),
  };
}

function normalise(state) {
  const s = Object.assign({ settings: {}, scopes: {}, closed: [] }, state || {});
  s.settings = Object.assign({}, DEFAULT_SETTINGS, s.settings);
  return s;
}

async function loadState() {
  const { state } = await chrome.storage.local.get("state");
  S = normalise(state);
}

let saveTimer = null;
function save() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
  setStat("Saving…");
}
async function saveNow() {
  clearTimeout(saveTimer);
  if (!dirty) return;
  dirty = false;
  S._w = INST;
  await chrome.storage.local.set({ state: S });
  setStat("");
}

/* ---------- wallpapers (IndexedDB) ---------- */
const openDb = () =>
  new Promise((resolve, reject) => {
    const r = indexedDB.open("side-notepad", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("wp");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
async function wpTx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction("wp", mode);
    const req = fn(t.objectStore("wp"));
    t.oncomplete = () => { db.close(); resolve(req && req.result); };
    t.onerror = () => reject(t.error);
  });
}
const wpGet = (id) => wpTx("readonly", (s) => s.get(id));
const wpPut = (id, blob) => wpTx("readwrite", (s) => s.put(blob, id));
const wpDel = (id) => wpTx("readwrite", (s) => s.delete(id));
const wpKeys = () => wpTx("readonly", (s) => s.getAllKeys());

const wpUrls = new Map();
async function wpUrl(id) {
  if (wpUrls.has(id)) return wpUrls.get(id);
  const blob = await wpGet(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  wpUrls.set(id, url);
  return url;
}
function wpForget(id) {
  if (wpUrls.has(id)) { URL.revokeObjectURL(wpUrls.get(id)); wpUrls.delete(id); }
}

async function resizeImage(file, max = 1000) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.85));
}

async function gcWallpapers() {
  try {
    const live = new Set();
    Object.values(S.scopes).forEach((sc) => sc.notes.forEach((n) => live.add(n.id)));
    S.closed.forEach((c) => c.notes.forEach((n) => live.add(n.id)));
    if (lastDel) live.add(lastDel.n.id);
    for (const k of await wpKeys()) if (!live.has(k)) { await wpDel(k); wpForget(k); }
  } catch (e) { /* non-fatal */ }
}

/* ---------- scopes ---------- */
function hostOf(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "") : "";
  } catch (e) { return ""; }
}
function derivedKey() {
  const m = S.settings.mode;
  if (m === "global") return "global";
  if (m === "site") return "site:" + (ctx.host || "(browser pages)");
  return "tab:" + (ctx.tabId == null ? "none" : ctx.tabId);
}
const curKey = () => override || derivedKey();
function scope(key) {
  if (!S.scopes[key]) {
    const n = newNote("Notes");
    S.scopes[key] = { act: n.id, notes: [n] };
  }
  const sc = S.scopes[key];
  if (!sc.notes.some((n) => n.id === sc.act)) sc.act = sc.notes[0].id;
  return sc;
}
const curNote = () => { const sc = scope(curKey()); return sc.notes.find((n) => n.id === sc.act); };
function scopeLabel(key) {
  if (key === "global") return "Global";
  if (key.startsWith("site:")) return key.slice(5);
  const sc = S.scopes[key];
  return "Tab · " + ((sc && sc.label) || "untitled");
}

/* ---------- browser context ---------- */
async function refreshCtx() {
  let w = await chrome.windows.getCurrent();
  if (w.type !== "normal") w = await chrome.windows.getLastFocused({ windowTypes: ["normal"] });
  const [t] = await chrome.tabs.query({ active: true, windowId: w.id });
  const before = derivedKey();
  ctx = { tabId: t ? t.id : null, host: hostOf(t && t.url), title: (t && t.title) || "" };
  if (derivedKey() !== before) { override = null; renId = null; closeMenu(); }
  if (S.settings.mode === "tab") scope(derivedKey()).label = ctx.title.slice(0, 30);
  render();
}
let ctxTimer = null;
const refreshSoon = () => { clearTimeout(ctxTimer); ctxTimer = setTimeout(refreshCtx, 80); };

async function reconcileClosedTabs() {
  const live = new Set((await chrome.tabs.query({})).map((t) => "tab:" + t.id));
  let changed = false;
  for (const key of Object.keys(S.scopes)) {
    if (!key.startsWith("tab:") || live.has(key) || key === curKey()) continue;
    const sc = S.scopes[key];
    delete S.scopes[key];
    changed = true;
    if (sc.notes.some((n) => n.text.trim() || n.flow.trim())) {
      S.closed.unshift({ id: crypto.randomUUID(), label: sc.label || "Closed tab", closedAt: Date.now(), notes: sc.notes });
    }
  }
  if (changed) { save(); renderClosed(); renderFavs(); }
}

/* ---------- theme & settings UI ---------- */
const dark = matchMedia("(prefers-color-scheme: dark)");
function setSeg(id, v) {
  [...$(id).children].forEach((b) => b.classList.toggle("on", b.dataset.v === v));
}
function applyTheme() {
  const st = S.settings;
  const t = st.theme === "system" ? (dark.matches ? "dark" : "light") : st.theme;
  const root = document.documentElement;
  root.dataset.theme = t;
  root.dataset.d = st.density;
  root.style.setProperty("--ac", ACCENTS[st.accent][t === "dark" ? 1 : 0]);
  root.style.setProperty("--fs", st.fontSize + "px");
  setSeg("modeSeg", st.mode); setSeg("themeSeg", st.theme); setSeg("denSeg", st.density);
  $("fs").value = st.fontSize; $("fsv").textContent = st.fontSize + " px";
  $("sws").innerHTML = Object.keys(ACCENTS).map((k) =>
    `<button class="sw${k === st.accent ? " on" : ""}" data-k="${k}" aria-label="${k}" title="${k}" style="background:${ACCENTS[k][t === "dark" ? 1 : 0]}"></button>`).join("");
}

/* ---------- rendering ---------- */
function render() {
  renderStrip(); renderFavs(); renderEditor(); renderClosed();
}

function renderStrip() {
  const sc = scope(curKey());
  $("strip").innerHTML = sc.notes.map((n) => {
    const on = n.id === sc.act ? " on" : "";
    const dot = `<i class="dot" style="background:${n.color}"></i>`;
    if (renId === n.id) {
      return `<div class="cw${on}"><div class="ren">${dot}<input type="text" id="rn" class="rn" value="${attr(n.title)}" aria-label="Rename note"></div></div>`;
    }
    const star = n.fav ? `<span class="fs">${svg("star", 12)}</span>` : "";
    return `<div class="cw${on}"><button data-a="sel" data-id="${n.id}">${dot}<span class="nm">${star}${esc(n.title || "Untitled")}</span></button>` +
      `<button class="dots" data-a="menu" data-id="${n.id}" aria-label="Note options">${svg("dots")}</button></div>`;
  }).join("");
  // keep the active note visible in the horizontal list
  const strip = $("strip"), active = strip.querySelector(".cw.on");
  if (active) {
    const left = active.offsetLeft - strip.offsetLeft, right = left + active.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }
  const rn = $("rn");
  if (rn) { rn.focus(); rn.select(); }
}

function renderFavs() {
  const out = [];
  Object.keys(S.scopes).forEach((k) => S.scopes[k].notes.forEach((n) => {
    if (n.fav) out.push(`<button data-k="${attr(k)}" data-id="${n.id}"><i class="dot" style="background:${n.color}"></i>${esc(n.title)}<span class="lbl">${esc(scopeLabel(k))}</span></button>`);
  }));
  $("favs").innerHTML = out.length ? out.join("") : '<span class="lbl">Star a note from its menu to keep it here.</span>';
}

// note.chart holds shapes and positions; note.flow is the same chart as text.
function ensureChart(n) {
  if (!n.chart || n.chartStale) {
    n.chart = Flow.fromText(n.flow, n.chart, n.color);
    delete n.chartStale;
  }
  return n.chart;
}

function renderEditor() {
  const n = curNote();
  const flow = view === "flow";
  const onCanvas = flow && !flowText;
  if (!onCanvas) canvas.endEdit(true);
  const ed = $("ed");
  ed.hidden = onCanvas;
  ed.value = flow ? n.flow : n.text;
  ed.classList.toggle("mono", flow);
  ed.placeholder = flow ? "A[Start] --> B{Decide}\nB -->|Yes| C[Done]" : "Start typing...";
  $("flowtop").hidden = !onCanvas;
  $("cvwrap").hidden = !onCanvas;
  $("flowbot").hidden = !flow;
  ["fsws", "tidy", "fclear", "wide"].forEach((id) => { $(id).hidden = !onCanvas; });
  $("ftext").textContent = flowText ? "Canvas" : "Text";
  if (onCanvas) {
    ensureChart(n);
    canvas.load(n);
  }
  setSeg("viewSeg", view);
  $("ctx").innerHTML = esc(scopeLabel(curKey())) + (override && !WIDE ? ' <button id="back" class="lnk">Back</button>' : "");
  if (WIDE) document.title = (n.title || "Flowchart") + " - Studio Margin";
  applyWallpaper(n);
  setStat("");
}

async function applyWallpaper(n) {
  const w = $("edw");
  w.style.backgroundImage = "none";
  w.style.backgroundColor = "transparent";
  const bg = `color-mix(in srgb, var(--in) ${n.dim}%, transparent)`;
  $("ed").style.background = bg;
  $("cvwrap").style.background = bg;
  $("wpn").textContent = n.title || "Untitled";
  $("dim").value = n.dim;
  $("dimv").textContent = n.dim + "%";
  $("wpt").textContent = !n.wp ? "(none)" : n.wp === "img" ? "(image)" : "(tint)";
  $("wpp").innerHTML = PRESETS.map(([name, c]) =>
    `<button class="wp" data-c="${c}" aria-label="${name} tint" title="${name}" style="background:${c}"></button>`).join("");
  if (n.wp && n.wp.startsWith("color:")) {
    w.style.backgroundColor = n.wp.slice(6);
  } else if (n.wp === "img") {
    const url = await wpUrl(n.id);
    if (url && curNote().id === n.id) w.style.backgroundImage = `url("${url}")`;
  }
}

function renderClosed() {
  $("closedN").textContent = S.closed.length;
  $("closed").innerHTML = S.closed.length
    ? S.closed.map((c) => `<div class="crow"><span>${esc(c.label)}<br><span class="lbl">${c.notes.length} note${c.notes.length === 1 ? "" : "s"} · ${new Date(c.closedAt).toLocaleDateString()}</span></span>` +
        `<button data-cr="restore" data-id="${c.id}">Restore here</button><button data-cr="del" data-id="${c.id}" aria-label="Delete">${svg("trash", 14)}</button></div>`).join("")
    : '<div class="lbl">Notes from closed tabs appear here when Tab mode is used.</div>';
}

/* ---------- status line ---------- */
let statTimer = null;
function setStat(msg) {
  if (msg) { $("stat").textContent = msg; return; }
  if (view === "flow" && !flowText) {
    const chart = curNote().chart;
    const count = chart ? chart.nodes.length : 0;
    $("stat").textContent = count + (count === 1 ? " shape" : " shapes") + " · Saved";
    return;
  }
  const t = $("ed").value;
  const words = t.trim() ? t.trim().split(/\s+/).length : 0;
  $("stat").textContent = words + " words · Saved";
}
function flash(msg, ms = 2200) {
  setStat(msg);
  clearTimeout(statTimer);
  statTimer = setTimeout(() => { $("undo").hidden = true; setStat(""); }, ms);
}

/* ---------- note menu ---------- */
function openMenu(id, btn) {
  const sc = scope(curKey());
  const n = sc.notes.find((x) => x.id === id);
  if (!n) return;
  menuId = id;
  const items = [
    ["rename", "pencil", "Rename"], ["left", "left", "Move left"], ["right", "right", "Move right"],
    ["fav", "star", n.fav ? "Remove favourite" : "Add to favourites"],
    ["color", "palette", "Change colour"], ["wall", "photo", "Wallpaper"], ["del", "trash", "Delete"],
  ];
  const m = $("menu");
  m.innerHTML = items.map(([a, ic, label]) => `<button class="mi" data-m="${a}">${svg(ic, 14)}${label}</button>`).join("");
  m.hidden = false;
  const pr = m.parentElement.getBoundingClientRect(), br = btn.getBoundingClientRect();
  m.style.left = Math.min(Math.max(0, br.left - pr.left - 130), Math.max(0, pr.width - 176)) + "px";
}
function closeMenu() { $("menu").hidden = true; menuId = null; }

function menuAction(a) {
  const key = curKey(), sc = scope(key);
  const i = sc.notes.findIndex((n) => n.id === menuId);
  const n = sc.notes[i];
  closeMenu();
  if (!n) return;
  if (a === "rename") { renId = n.id; renderStrip(); return; }
  if (a === "left" && i > 0) { sc.notes.splice(i, 1); sc.notes.splice(i - 1, 0, n); }
  else if (a === "right" && i < sc.notes.length - 1) { sc.notes.splice(i, 1); sc.notes.splice(i + 1, 0, n); }
  else if (a === "fav") n.fav = !n.fav;
  else if (a === "color") {
    const old = n.color;
    n.color = NCOL[(NCOL.indexOf(old) + 1) % NCOL.length];
    if (n.chart) n.chart.nodes.forEach((x) => { if (x.c === old) x.c = n.color; });
  }
  else if (a === "wall") { sc.act = n.id; $("settings").hidden = false; render(); $("settings").scrollTop = 1e5; return; }
  else if (a === "del") { deleteNote(n.id); return; }
  n.updated = Date.now();
  save(); render();
}

function deleteNote(id) {
  const key = curKey(), sc = scope(key);
  if (sc.notes.length < 2) { flash("Keep at least one note"); return; }
  const i = sc.notes.findIndex((n) => n.id === id);
  const [n] = sc.notes.splice(i, 1);
  lastDel = { key, i, n };
  if (sc.act === id) sc.act = sc.notes[Math.max(0, i - 1)].id;
  save(); render();
  $("undo").hidden = false;
  flash("Note deleted", 6000);
}

/* ---------- navigation to a note in any scope ---------- */
function openNote(key, id) {
  if (!S.scopes[key]) return;
  S.scopes[key].act = id;
  override = key === derivedKey() ? null : key;
  clearSearch();
  save();
  render();
}

/* ---------- search ---------- */
function clearSearch() { $("q").value = ""; runSearch(); }
function runSearch() {
  const q = $("q").value.trim();
  $("qx").hidden = !q;
  $("results").hidden = !q;
  $("main").hidden = !!q;
  if (!q) return;
  const re = new RegExp("(" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
  const out = [];
  Object.keys(S.scopes).forEach((k) => S.scopes[k].notes.forEach((n) => {
    const hay = n.title + "\n" + n.text + "\n" + n.flow;
    const idx = hay.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return;
    const start = Math.max(0, idx - 24);
    const snip = hay.slice(start, idx + q.length + 34).replace(/\n/g, " ");
    out.push(`<button class="res" data-k="${attr(k)}" data-id="${n.id}"><div class="l1"><i class="dot" style="background:${n.color}"></i>` +
      `<span class="grow">${esc(n.title).replace(re, "<mark>$1</mark>")}</span><span class="lbl">${esc(scopeLabel(k))}</span></div>` +
      `<div class="snip">${start > 0 ? "…" : ""}${esc(snip).replace(re, "<mark>$1</mark>")}</div></button>`);
  }));
  $("results").innerHTML = `<div class="lbl" style="margin-bottom:4px">${out.length} result${out.length === 1 ? "" : "s"} across all notes</div>` + out.join("");
}

/* ---------- export / copy ---------- */
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
const fileBase = (n) => (n.title || "note").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "note";
const indentFlow = (src) => String(src).split("\n").filter((l) => l.trim()).map((l) => "  " + l.trim()).join("\n");

function doExport(kind) {
  const n = curNote(), base = fileBase(n);
  if (kind === "txt") download(base + ".txt", n.text, "text/plain");
  else if (kind === "md") {
    let md = `# ${n.title}\n\n${n.text}\n`;
    if (n.flow.trim()) md += "\n```mermaid\nflowchart TD\n" + indentFlow(n.flow) + "\n```\n";
    download(base + ".md", md, "text/markdown");
  } else if (kind === "mmd") {
    if (!n.flow.trim()) { flash("This note has no flowchart yet"); return; }
    download(base + ".mmd", "flowchart TD\n" + indentFlow(n.flow) + "\n", "text/plain");
  } else if (kind === "svg") {
    const out = Flow.toSvg(ensureChart(n));
    if (!out) { flash("This note has no flowchart yet"); return; }
    download(base + ".svg", out, "image/svg+xml");
  }
  flash("Saved " + base + "." + kind);
}

async function copyForFigJam() {
  const flow = view === "flow";
  const text = flow ? curNote().flow : $("ed").value;
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.appendChild(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  flash(flow ? "Copied as text. For the picture, export .svg" : "Copied. Paste into FigJam.", flow ? 4000 : 2200);
}

/* ---------- context-menu selections queued by the background worker ---------- */
async function drainPending() {
  const { pending = [] } = await chrome.storage.session.get("pending");
  if (!pending.length) return;
  await chrome.storage.session.set({ pending: [] });
  const n = curNote();
  pending.forEach((p) => {
    if (n.text && !n.text.endsWith("\n")) n.text += "\n";
    n.text += `> ${p.text.trim()}\n- ${p.title || p.url} (${p.url})\n`;
  });
  n.updated = Date.now();
  view = "note";
  save(); render();
  flash(`Added selection to "${n.title}"`);
}

/* ---------- events ---------- */
function bind() {
  document.querySelectorAll("[data-i]").forEach((el) => { el.innerHTML = svg(el.dataset.i, +el.dataset.s || 16) + el.innerHTML; });

  const seg = (id, fn) => $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) fn(b.dataset.v);
  });
  seg("modeSeg", (v) => {
    S.settings.mode = v; override = null; renId = null; closeMenu();
    save(); applyTheme(); refreshCtx();
    flash(`Showing ${v} notes. Your other notes are kept.`);
  });
  seg("themeSeg", (v) => { S.settings.theme = v; save(); applyTheme(); });
  seg("denSeg", (v) => { S.settings.density = v; save(); applyTheme(); });
  seg("viewSeg", (v) => { view = v; flowText = false; renderEditor(); });
  bindFlow();

  $("fs").addEventListener("input", () => { S.settings.fontSize = +$("fs").value; save(); applyTheme(); });
  $("sws").addEventListener("click", (e) => {
    const b = e.target.closest(".sw");
    if (b) { S.settings.accent = b.dataset.k; save(); applyTheme(); }
  });
  $("gear").onclick = () => { $("settings").hidden = !$("settings").hidden; };

  $("strip").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.a === "sel") {
      closeMenu(); scope(curKey()).act = b.dataset.id; save(); render();
    } else if (b.dataset.a === "menu") {
      menuId === b.dataset.id && !$("menu").hidden ? closeMenu() : openMenu(b.dataset.id, b);
    }
  });
  $("strip").addEventListener("keydown", (e) => {
    if (e.target.id === "rn" && e.key === "Enter") e.target.blur();
    if (e.target.id === "rn" && e.key === "Escape") { renId = null; renderStrip(); }
  });
  $("strip").addEventListener("focusout", (e) => {
    if (e.target.id !== "rn" || renId == null) return;
    const n = scope(curKey()).notes.find((x) => x.id === renId);
    renId = null;
    if (n) { n.title = e.target.value.trim() || "Untitled"; n.updated = Date.now(); save(); }
    render();
  });
  $("menu").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) { e.stopPropagation(); menuAction(b.dataset.m); }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#menu")) closeMenu();
    if (!e.target.closest("#emenu") && e.target.closest("#exp") == null) $("emenu").hidden = true;
  });

  $("add").onclick = () => {
    const sc = scope(curKey());
    const n = newNote("Untitled", "", sc.notes.length);
    sc.notes.push(n); sc.act = n.id; renId = n.id;
    save(); render();
  };

  $("favs").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) openNote(b.dataset.k, b.dataset.id);
  });
  $("results").addEventListener("click", (e) => {
    const b = e.target.closest(".res");
    if (b) openNote(b.dataset.k, b.dataset.id);
  });
  $("q").addEventListener("input", runSearch);
  $("q").addEventListener("keydown", (e) => { if (e.key === "Escape") clearSearch(); });
  $("qx").onclick = clearSearch;
  $("ctx").addEventListener("click", (e) => {
    if (e.target.id === "back") { override = null; render(); }
  });

  $("ed").addEventListener("input", () => {
    const n = curNote();
    if (view === "flow") { n.flow = $("ed").value; n.chartStale = true; } else n.text = $("ed").value;
    n.updated = Date.now();
    save();
  });

  $("wpup").onclick = () => $("wpf").click();
  $("wpf").addEventListener("change", async () => {
    const f = $("wpf").files[0];
    $("wpf").value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) { flash("Choose an image file"); return; }
    try {
      const n = curNote();
      await wpPut(n.id, await resizeImage(f));
      wpForget(n.id);
      n.wp = "img"; n.updated = Date.now();
      save(); applyWallpaper(n);
      flash("Wallpaper set");
    } catch (e) { flash("Couldn't read that image"); }
  });
  $("wprm").onclick = async () => {
    const n = curNote();
    if (n.wp === "img") { await wpDel(n.id); wpForget(n.id); }
    n.wp = null; save(); applyWallpaper(n);
  };
  $("wpp").addEventListener("click", async (e) => {
    const b = e.target.closest(".wp");
    if (!b) return;
    const n = curNote();
    if (n.wp === "img") { await wpDel(n.id); wpForget(n.id); }
    n.wp = "color:" + b.dataset.c; save(); applyWallpaper(n);
  });
  $("dim").addEventListener("input", () => { const n = curNote(); n.dim = +$("dim").value; save(); applyWallpaper(n); });

  $("closed").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const i = S.closed.findIndex((c) => c.id === b.dataset.id);
    if (i < 0) return;
    if (b.dataset.cr === "restore") {
      const sc = scope(curKey());
      S.closed[i].notes.forEach((n) => sc.notes.push(n));
      flash("Restored " + S.closed[i].notes.length + " note(s) here");
    }
    S.closed.splice(i, 1);
    save(); render();
  });

  $("copy").onclick = copyForFigJam;
  $("exp").onclick = (e) => { e.stopPropagation(); $("emenu").hidden = !$("emenu").hidden; };
  $("emenu").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) { $("emenu").hidden = true; doExport(b.dataset.x); }
  });
  $("undo").onclick = () => {
    if (!lastDel) return;
    const sc = scope(lastDel.key);
    sc.notes.splice(Math.min(lastDel.i, sc.notes.length), 0, lastDel.n);
    sc.act = lastDel.n.id;
    lastDel = null; $("undo").hidden = true;
    save(); render(); flash("Restored");
  };

  dark.addEventListener("change", applyTheme);
  window.addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(); });

  if (!WIDE) {
  chrome.tabs.onActivated.addListener(refreshSoon);
  chrome.tabs.onUpdated.addListener((id, info, tab) => {
    if (tab.active && (info.url || info.title || info.status === "complete")) refreshSoon();
  });
  chrome.windows.onFocusChanged.addListener(refreshSoon);
  chrome.tabs.onRemoved.addListener(() => setTimeout(reconcileClosedTabs, 300));
  }

  // Another window, or the full-tab view, changed the notes: take its state.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.state && changes.state.newValue && changes.state.newValue._w !== INST) {
      const keep = WIDE ? scope(curKey()).act : null;
      clearTimeout(saveTimer);
      dirty = false;
      S = normalise(changes.state.newValue);
      if (WIDE) {
        if (!S.scopes[override]) override = "global";
        const sc = scope(override);
        if (sc.notes.some((n) => n.id === keep)) sc.act = keep;
      }
      applyTheme(); render();
    }
    if (area === "session" && changes.pending && !WIDE) drainPending();
  });
}

/* ---------- flowchart canvas controls ---------- */
function bindFlow() {
  canvas = FlowCanvas.create({
    svg: $("cv"),
    input: $("lab"),
    say: (message) => flash(message),
    onChange: (n) => {
      n.flow = Flow.toMermaid(n.chart);
      delete n.chartStale;
      n.updated = Date.now();
      save();
    },
  });

  document.querySelectorAll(".pal").forEach((b) => {
    let start = null;
    const moved = (e) => Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 5;
    const stop = () => { start = null; $("ghost").hidden = true; };
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY };
      b.setPointerCapture(e.pointerId);
    });
    b.addEventListener("pointermove", (e) => {
      if (!start || !moved(e)) return;
      const r = $("edw").getBoundingClientRect();
      $("ghost").hidden = false;
      $("ghost").style.left = e.clientX - r.left - 48 + "px";
      $("ghost").style.top = e.clientY - r.top - 18 + "px";
    });
    b.addEventListener("pointerup", (e) => {
      if (!start) return;
      const dragged = moved(e);
      stop();
      if (dragged) canvas.dropAt(b.dataset.s, e);
      else canvas.addInView(b.dataset.s);
    });
    b.addEventListener("pointercancel", stop);
    // keyboard activation only (pointer clicks are handled above)
    b.addEventListener("click", (e) => { if (e.detail === 0) canvas.addInView(b.dataset.s); });
  });

  $("fundo").onclick = () => canvas.undo();
  $("fredo").onclick = () => canvas.redo();
  $("fdel").onclick = () => canvas.remove();
  $("zi").onclick = () => canvas.zoom(1.2);
  $("zo").onclick = () => canvas.zoom(1 / 1.2);
  $("fit").onclick = () => canvas.fit();
  $("tidy").onclick = () => canvas.tidy();
  $("fclear").onclick = () => canvas.clear();

  $("fsws").innerHTML = NCOL.map((c) =>
    `<button class="sw" data-c="${c}" aria-label="Shape colour ${c}" style="background:${c}"></button>`).join("");
  $("fsws").addEventListener("click", (e) => {
    const b = e.target.closest(".sw");
    if (b) canvas.setColor(b.dataset.c);
  });

  $("ftext").onclick = () => {
    flowText = !flowText;
    renderEditor();
    if (!flowText) {
      const { skipped } = Flow.parse(curNote().flow);
      if (skipped) flash(`${skipped} line(s) not understood. Editing the canvas drops them`, 6000);
    }
  };

  $("wide").onclick = async () => {
    canvas.endEdit(true);
    dirty = true;
    await saveNow();
    const q = new URLSearchParams({ wide: "1", scope: curKey(), note: curNote().id });
    chrome.tabs.create({ url: chrome.runtime.getURL("sidepanel.html") + "?" + q });
  };

  document.addEventListener("keydown", (e) => {
    if (view !== "flow" || flowText || $("main").hidden || e.target.closest("input, textarea")) return;
    if (canvas.key(e)) e.preventDefault();
  });
}

/* ---------- start ---------- */
(async function init() {
  await loadState();
  bind();
  applyTheme();
  if (WIDE) {
    const key = PARAMS.get("scope");
    override = S.scopes[key] ? key : "global";
    const sc = scope(override);
    if (sc.notes.some((n) => n.id === PARAMS.get("note"))) sc.act = PARAMS.get("note");
    view = "flow";
    document.body.classList.add("wide");
    render();
    return;
  }
  await refreshCtx();
  await reconcileClosedTabs();
  await drainPending();
  gcWallpapers();
})();

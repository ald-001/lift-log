'use strict';
/* Lift Log — all data lives in this device's localStorage. */

const KEY = 'liftlog.v1';
const LB_PER_KG = 2.20462;
const DEFAULT_GROUPS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Legs', 'Glutes', 'Abs', 'Cardio'];
const PRESETS = [['Burnt Orange', '#BF5700'], ['None', '#4A5568'], ['Blue', '#2F6FDE'], ['Light Blue', '#3AA6D9'],
  ['Purple', '#7B5CD6'], ['Ferrari Red', '#D40000'], ['Green', '#2E9E5B'], ['Lime', '#7CB518']];
const DIFFS = ['Too easy', 'Easy', 'Avg', 'Hard', 'Fail'];

/* ---------- utils ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r1 = n => Math.round(n * 10) / 10;
const fmt = n => n == null ? '' : String(r1(n));
const fmtInt = n => Math.round(n).toLocaleString('en-US');
const pad = n => String(n).padStart(2, '0');
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoDate(new Date());
const parseDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const lower = s => String(s || '').trim().toLowerCase();
function parseNum(v) {
  v = String(v).replace(',', '.').trim();
  if (!v) return null;
  const n = parseFloat(v);
  return isFinite(n) && n >= 0 ? n : null;
}
function fmtDate(s, long) {
  const d = parseDate(s), o = { weekday: 'short', day: 'numeric', month: 'short' };
  if (long || d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  return d.toLocaleDateString('en-GB', o);
}

const I = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  chev: '<path d="M9 18l6-6-6-6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.8V4h6v6.8l3 3.2v3H6v-3z"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  note: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
};
const icon = n => `<svg class="i" viewBox="0 0 24 24">${I[n]}</svg>`;

/* ---------- data ---------- */
function fresh() {
  return { v: 1, workouts: [], exGroups: {}, hidden: [],
    settings: { accent: '#BF5700', lbFirst: false, groups: [...DEFAULT_GROUPS], lastBackup: 0 } };
}
function normalize(d) {
  const f = fresh();
  d.workouts = Array.isArray(d.workouts) ? d.workouts : [];
  d.exGroups = d.exGroups && typeof d.exGroups === 'object' ? d.exGroups : {};
  d.hidden = Array.isArray(d.hidden) ? d.hidden : [];
  d.settings = { ...f.settings, ...(d.settings || {}) };
  d.v = 1;
  return d;
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && typeof d === 'object') return normalize(d); } catch (e) { }
  return fresh();
}
let db = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Could not save — storage full?'); }
}

const getW = id => db.workouts.find(w => w.id === id);
const before = (a, b) => a.date < b.date || (a.date === b.date && a.createdAt < b.createdAt);
const validSet = s => s.kg > 0 && s.reps > 0;
const e1rm = s => s.kg * (1 + s.reps / 30);
const units = () => db.settings.lbFirst ? ['lb', 'kg'] : ['kg', 'lb'];
const exG = name => db.exGroups[lower(name)] || [];
const newSet = p => ({ id: uid(), kg: p ? p.kg : null, lb: p ? p.lb : null, reps: p ? p.reps : null, diff: null, note: '' });
const newEx = () => ({ id: uid(), name: '', collapsed: false, sets: [newSet()] });

function vol(sets) {
  let kg = 0, lb = 0, n = 0;
  for (const s of sets) if (s.reps > 0) { kg += (s.kg || 0) * s.reps; lb += (s.lb || 0) * s.reps; n++; }
  return { kg, lb, n };
}
function wStats(w) {
  const t = { kg: 0, lb: 0, n: 0, ex: 0 };
  for (const ex of w.exercises) {
    const v = vol(ex.sets); t.kg += v.kg; t.lb += v.lb; t.n += v.n;
    if (ex.name.trim()) t.ex++;
  }
  return t;
}
function volText(v) { const [a, b] = units(); return `${fmtInt(v[a])} ${a} · ${fmtInt(v[b])} ${b}`; }
const isEmpty = w => w.exercises.every(e => !e.name.trim() && e.sets.every(s => s.kg == null && s.reps == null && !s.note));

// Known exercise names (excluding one workout), with usage counts. Canonical name = most recent spelling.
function exIndex(exclude) {
  const idx = {};
  [...db.workouts].sort((a, b) => before(a, b) ? -1 : 1).forEach(w => {
    if (w === exclude) return;
    const seen = new Set();
    for (const ex of w.exercises) {
      const k = lower(ex.name); if (!k || seen.has(k)) continue;
      seen.add(k);
      idx[k] = { name: ex.name.trim(), count: (idx[k] ? idx[k].count : 0) + 1 };
    }
  });
  return idx;
}

function lastTime(w, name) {
  const k = lower(name); if (!k) return null;
  let best = null, sets = null;
  for (const o of db.workouts) {
    if (o === w || !before(o, w)) continue;
    const ex = o.exercises.find(e => lower(e.name) === k && e.sets.some(s => s.reps > 0 || s.kg > 0));
    if (ex && (!best || before(best, o))) { best = o; sets = ex.sets; }
  }
  return best ? { date: best.date, sets: sets.filter(s => s.reps > 0 || s.kg > 0) } : null;
}

// PR = beats all earlier sets of the same exercise on top weight or estimated 1RM.
function computePR(w) {
  const res = new Set(), hist = {};
  const add = (k, s) => { const h = hist[k] || (hist[k] = { kg: 0, e: 0, n: 0 }); h.kg = Math.max(h.kg, s.kg); h.e = Math.max(h.e, e1rm(s)); h.n++; };
  for (const o of db.workouts) {
    if (o === w || !before(o, w)) continue;
    for (const ex of o.exercises) { const k = lower(ex.name); if (k) ex.sets.filter(validSet).forEach(s => add(k, s)); }
  }
  for (const ex of w.exercises) {
    const k = lower(ex.name); if (!k) continue;
    for (const s of ex.sets) {
      if (!validSet(s)) continue;
      const h = hist[k];
      if (h && h.n > 0 && (s.kg > h.kg + 1e-9 || e1rm(s) > h.e + 1e-9)) res.add(s.id);
      add(k, s);
    }
  }
  return res;
}

/* ---------- accent ---------- */
const hexRgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const rgbHex = (r, g, b) => '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
function hsv2rgb(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))); };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, mx ? d / mx : 0, mx];
}
function applyAccent() {
  const c = db.settings.accent, st = document.documentElement.style, [R, G, B] = hexRgb(c);
  st.setProperty('--accent', c);
  st.setProperty('--on-accent', (0.299 * R + 0.587 * G + 0.114 * B) / 255 > 0.62 ? '#1F2633' : '#FFFFFF');
  st.setProperty('--accent-soft', `rgba(${R},${G},${B},.14)`);
}

/* ---------- UI helpers ---------- */
let toastT;
function toast(msg, btn, fn) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${btn ? `<button>${esc(btn)}</button>` : ''}`;
  if (btn) el.querySelector('button').onclick = () => { el.classList.remove('show'); fn(); };
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), btn ? 5000 : 2200);
}
function sheet(title, opts) {
  return new Promise(res => {
    const ov = $('#sheet');
    ov.innerHTML = `<div class="sheet-panel raised">${title ? `<div class="sheet-title">${esc(title)}</div>` : ''}
      ${opts.map((o, i) => `<button class="btn wide ${o.danger ? 'danger' : ''}" data-i="${i}">${esc(o.label)}</button>`).join('')}
      <button class="btn wide flat" data-i="-1">Cancel</button></div>`;
    ov.classList.add('show');
    ov.onclick = e => {
      const b = e.target.closest('[data-i]');
      if (!b && e.target !== ov) return;
      ov.classList.remove('show'); ov.onclick = null;
      res(b ? +b.dataset.i : -1);
    };
  });
}
const closeSheet = () => $('#sheet').classList.remove('show');

/* ---------- swipe ---------- */
let openSw = null;
function closeSwipe(el) {
  if (!el) return;
  el.classList.remove('open');
  el.querySelector('.swipe-card').style.transform = '';
  el.querySelector('.swipe-actions').style.opacity = '';
  if (openSw === el) openSw = null;
}
function openSwipe(el) {
  const w = el.querySelector('.swipe-actions').offsetWidth;
  el.classList.add('open');
  el.querySelector('.swipe-card').style.transform = `translateX(${-w}px)`;
  el.querySelector('.swipe-actions').style.opacity = '';
  openSw = el;
}
function initSwipe(el) {
  if (el._sw) return; el._sw = 1;
  const card = el.querySelector('.swipe-card'), act = el.querySelector('.swipe-actions');
  let sx = 0, sy = 0, dx = 0, base = 0, lock = null, pid = null, w = 0;
  card.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pid = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; lock = null;
    w = act.offsetWidth; base = el.classList.contains('open') ? -w : 0;
  });
  card.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    dx = e.clientX - sx; const dy = e.clientY - sy;
    if (!lock && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (lock === 'x') {
        try { card.setPointerCapture(pid); } catch (_) { }
        if (openSw && openSw !== el) closeSwipe(openSw);
        card.style.transition = 'none';
        if (document.activeElement && card.contains(document.activeElement)) document.activeElement.blur();
      }
    }
    if (lock === 'x') {
      const x = Math.min(0, Math.max(-w - 30, base + dx));
      card.style.transform = `translateX(${x}px)`;
      act.style.opacity = Math.min(1, -x / w);
    }
  });
  const end = e => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (lock !== 'x') return;
    card.style.transition = '';
    (base + dx < -w / 2) ? openSwipe(el) : closeSwipe(el);
    el.dataset.swiped = '1';
    setTimeout(() => delete el.dataset.swiped, 80);
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}
const initSwipes = () => $$('.swipe').forEach(initSwipe);

/* ---------- routing ---------- */
const app = $('#app');
let curW = null, filter = null, expanded = null;
function route() {
  const m = location.hash.match(/^#\/w\/(.+)$/);
  const prev = curW;
  curW = m && getW(m[1]) ? m[1] : null;
  if (prev && prev !== curW) {
    const w = getW(prev);
    if (w && isEmpty(w)) { db.workouts = db.workouts.filter(x => x !== w); save(); }
  }
  closeSheet(); openSw = null;
  if (curW) renderWorkout(true);
  else if (location.hash === '#/settings') renderSettings(true);
  else renderHome(true);
}
const go = h => { location.hash = h; };

/* ---------- home ---------- */
function sortW(a, b) { return b.date.localeCompare(a.date) || b.createdAt - a.createdAt; }
function wDetailHTML(w) {
  const pr = computePR(w), [a, b] = units();
  const exs = w.exercises.map(ex => ({ ex, sets: ex.sets.filter(x => x.kg != null || x.reps != null || x.note) }))
    .filter(x => x.ex.name.trim() || x.sets.length);
  if (!exs.length) return '<div class="wc-detail muted">Nothing logged yet.</div>';
  return `<div class="wc-detail">${exs.map(({ ex, sets }) => `
    <div class="wd-ex">${esc(ex.name.trim() || 'Unnamed exercise')}</div>
    ${sets.map((x, i) => `<div class="wd-set">
      <span class="wd-n">${i + 1}</span>
      <span class="wd-w">${x[a] != null ? `${fmt(x[a])} ${a} / ${fmt(x[b])} ${b}` : '–'} × ${x.reps ?? '–'}</span>
      <span class="wd-d ${x.diff === 4 ? 'danger' : ''}">${x.diff != null ? DIFFS[x.diff] : '–'}</span>
      <span class="wd-pr">${pr.has(x.id) ? '<span class="pr-b">PR</span>' : ''}</span>
    </div>${x.note && x.note.trim() ? `<div class="wd-note">“${esc(x.note.trim())}”</div>` : ''}`).join('')}`).join('')}</div>`;
}
function wCardHTML(w) {
  const s = wStats(w), open = expanded === w.id;
  const names = w.exercises.map(e => e.name.trim()).filter(Boolean);
  return `<div class="swipe" data-w="${w.id}">
    <div class="swipe-actions">
      <button class="sa ${w.pinned ? 'on' : ''}" data-act="pin">${icon('pin')}${w.pinned ? 'Unpin' : 'Pin'}</button>
      <button class="sa" data-act="dup">${icon('copy')}Copy</button>
      <button class="sa danger" data-act="del">${icon('trash')}Delete</button>
    </div>
    <div class="swipe-card raised wcard ${open ? 'expanded' : ''}" data-act="toggle">
      <div class="wc-top"><span class="wc-date">${esc(fmtDate(w.date))}</span>
        ${w.pinned ? `<span class="wc-pin">${icon('pin')}</span>` : ''}
        ${open ? `<button class="btn small wc-edit" data-act="open">Edit</button>` : `<span class="wc-chev">${icon('down')}</span>`}</div>
      ${w.groups.length ? `<div class="chips">${w.groups.map(g => `<span class="chip mini">${esc(g)}</span>`).join('')}</div>` : ''}
      ${open ? wDetailHTML(w) : names.length ? `<div class="wc-ex">${esc(names.join(', '))}</div>` : ''}
      <div class="wc-stats">${s.ex} exercise${s.ex === 1 ? '' : 's'} · ${s.n} set${s.n === 1 ? '' : 's'} · ${volText(s)}</div>
    </div></div>`;
}
// Weekly panel: days trained, totals, change vs the same point last week, sets per muscle group.
function weekPanelHTML(ws) {
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const day = i => { const d = new Date(mon); d.setDate(mon.getDate() + i); return isoDate(d); };
  const days = [0, 1, 2, 3, 4, 5, 6].map(day), td = today(), dayIdx = days.indexOf(td);
  const range = (from, to) => ws.filter(w => w.date >= from && w.date <= to);
  const sum = list => list.reduce((t, w) => { const s = wStats(w); t.kg += s.kg; t.lb += s.lb; t.n += s.n; return t; }, { kg: 0, lb: 0, n: 0 });
  const wk = range(days[0], days[6]), cur = sum(wk);
  const lastMon = new Date(mon); lastMon.setDate(mon.getDate() - 7);
  const lastTo = new Date(lastMon); lastTo.setDate(lastMon.getDate() + dayIdx);
  const prev = sum(range(isoDate(lastMon), isoDate(lastTo)));
  const [a, b] = units();
  let delta = '';
  if (prev.kg > 0) {
    const pct = Math.round((cur.kg - prev.kg) / prev.kg * 100);
    delta = `<span class="wk-delta ${pct >= 0 ? 'up' : 'down'}">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}%</span><span class="sub"> vs this time last week</span>`;
  }
  const grp = {};
  for (const w of wk) for (const ex of w.exercises) {
    const n = ex.sets.filter(x => x.reps > 0).length;
    if (n) for (const g of exG(ex.name)) grp[g] = (grp[g] || 0) + n;
  }
  const gl = Object.entries(grp).sort((x, y) => y[1] - x[1]);
  const trained = new Set(wk.map(w => w.date));
  return `<div class="card raised week">
    <div class="wk-head"><span class="wk-title">This week</span><span class="sub">${esc(fmtDate(days[0]))} – ${esc(fmtDate(days[6]))}</span></div>
    <div class="wk-days">${days.map((d, i) => `<div class="wk-day ${d === td ? 'today' : ''}"><span class="wk-dot ${trained.has(d) ? 'on' : ''}"></span><span>${'MTWTFSS'[i]}</span></div>`).join('')}</div>
    <div class="wk-line"><b>${wk.length}</b> workout${wk.length === 1 ? '' : 's'} · <b>${cur.n}</b> sets</div>
    <div class="wk-vol"><span class="big">${fmtInt(cur[a])}<small>${a}</small></span><span class="sub">${fmtInt(cur[b])} ${b}</span></div>
    ${delta ? `<div class="wk-cmp">${delta}</div>` : ''}
    ${gl.length ? `<div class="chips wk-groups">${gl.map(([g, n]) => `<span class="chip mini">${esc(g)} ${n}</span>`).join('')}</div>` : ''}
  </div>`;
}
function renderHome(top) {
  const ws = [...db.workouts].sort(sortW);
  const shown = filter ? ws.filter(w => w.groups.includes(filter)) : ws;
  const pinned = shown.filter(w => w.pinned), rest = shown.filter(w => !w.pinned);
  const since = db.settings.lastBackup ? Math.floor((Date.now() - db.settings.lastBackup) / 864e5) : null;
  const needBackup = ws.length >= 3 && (since === null || since >= 14);
  const fg = [...new Set(ws.flatMap(w => w.groups))];
  const y = scrollY;
  app.innerHTML = `
    <header class="top"><h1>Workouts</h1><button class="icon-btn" data-act="settings" aria-label="Settings">${icon('gear')}</button></header>
    ${weekPanelHTML(ws)}
    ${needBackup ? `<div class="card raised banner"><span>${since === null ? 'No backup yet.' : `Last backup ${since} days ago.`}</span><button class="btn" data-act="export">Back up</button></div>` : ''}
    ${fg.length > 1 ? `<div class="chips scroll"><button class="chip ${!filter ? 'on' : ''}" data-act="filter" data-g="">All</button>
      ${fg.map(g => `<button class="chip ${filter === g ? 'on' : ''}" data-act="filter" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
    ${!ws.length ? `<div class="card raised empty"><b>No workouts yet</b>Tap “New Workout” to log your first one.</div>` : ''}
    ${pinned.length ? `<div class="label">Pinned</div>${pinned.map(wCardHTML).join('')}${rest.length ? '<div class="label">All workouts</div>' : ''}` : ''}
    ${rest.map(wCardHTML).join('')}
    <button class="fab" data-act="new">${icon('plus')}New Workout</button>`;
  initSwipes();
  scrollTo(0, top ? 0 : y);
}

/* ---------- workout ---------- */
function groupChipsHTML(w) {
  const all = [...db.settings.groups, ...w.groups.filter(g => !db.settings.groups.includes(g))];
  return all.map(g => `<button class="chip ${w.groups.includes(g) ? 'on' : ''}" data-act="wgroup" data-g="${esc(g)}">${esc(g)}</button>`).join('');
}
function exMetaHTML(w, ex) {
  const g = exG(ex.name), v = vol(ex.sets), a = units()[0];
  const l = lastTime(w, ex.name);
  const last = l ? `Last · ${esc(fmtDate(l.date))}: ${l.sets.map(s => `${fmt(s[a]) || 0}×${s.reps ?? 0}`).join(' · ')} ${a}` : '';
  return `${ex.name.trim() ? `<button class="tag ${g.length ? '' : 'none'}" data-act="ex-tag">${g.length ? esc(g.join(', ')) : '+ Muscle group'}</button>` : ''}
    ${last ? `<div class="last">${last}</div>` : ''}
    <div class="ex-sum">${v.n} set${v.n === 1 ? '' : 's'} · ${volText(v)}</div>`;
}
function setHTML(s, i, pr) {
  const [a, b] = units();
  const inp = u => `<input class="inset num" data-f="${u}" inputmode="decimal" placeholder="${u}" value="${fmt(s[u])}">`;
  return `<div class="swipe" data-set="${s.id}">
    <div class="swipe-actions"><button class="sa danger" data-act="del-set">${icon('trash')}</button></div>
    <div class="swipe-card set ${pr ? 'is-pr' : ''}">
      <div class="set-grid">
        <span class="set-num">${i + 1}<span class="pr">PR</span></span>
        ${inp(a)}${inp(b)}
        <input class="inset num" data-f="reps" inputmode="numeric" pattern="[0-9]*" placeholder="reps" value="${s.reps ?? ''}">
        <button class="note-btn ${s.note ? 'has' : ''}" data-act="note" aria-label="Comment">${icon('note')}</button>
      </div>
      <div class="diff">${DIFFS.map((d, j) => `<button class="pill ${s.diff === j ? 'on' : ''}" data-act="diff" data-d="${j}">${d}</button>`).join('')}</div>
      <input class="inset note ${s.note ? 'show' : ''}" data-f="note" placeholder="Comment" value="${esc(s.note)}" enterkeyhint="done">
    </div></div>`;
}
function exHTML(w, ex, pr) {
  const [a, b] = units();
  return `<div class="card raised ex ${ex.collapsed ? 'collapsed' : ''}" data-ex="${ex.id}">
    <div class="ex-head">
      <button class="icon-btn sm flat chev-btn" data-act="ex-collapse" aria-label="Collapse">${icon('down')}</button>
      <div class="ac-wrap">
        <input class="inset ex-name" data-f="name" placeholder="Exercise name" value="${esc(ex.name)}" autocomplete="off" autocorrect="off" autocapitalize="words" enterkeyhint="done">
        <div class="ac-list"></div>
      </div>
      <button class="icon-btn sm" data-act="ex-menu" aria-label="Exercise options">${icon('dots')}</button>
    </div>
    <div class="ex-meta">${exMetaHTML(w, ex)}</div>
    <div class="ex-picker chips" hidden></div>
    <div class="ex-body">
      <div class="set-grid set-head"><span>SET</span><span>${a.toUpperCase()}</span><span>${b.toUpperCase()}</span><span>REPS</span><span></span></div>
      ${ex.sets.map((s, i) => setHTML(s, i, pr.has(s.id))).join('')}
      <button class="btn small wide add-set" data-act="add-set">${icon('plus')}Add set</button>
    </div></div>`;
}
function renderWorkout(top) {
  const w = getW(curW); if (!w) return go('#/');
  const s = wStats(w), pr = computePR(w), [a, b] = units();
  const y = scrollY;
  app.innerHTML = `
    <header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${icon('back')}</button>
      <div class="title">${esc(fmtDate(w.date))}</div><span class="spacer"></span></header>
    <div class="card raised vol-card">
      <div><div class="big" id="volA">${fmtInt(s[a])}<small>${a}</small></div><div class="sub" id="volB">${fmtInt(s[b])} ${b}</div></div>
      <div class="stat-r"><div class="big" id="volN">${s.n}<small>sets</small></div><div class="sub">total moved</div></div>
    </div>
    <div class="section"><div class="label">Date</div>
      <input type="date" class="inset field" data-f="date" value="${w.date}"></div>
    <div class="section"><div class="label">Muscle groups</div><div class="chips" id="wgroups">${groupChipsHTML(w)}</div></div>
    <div class="label">Exercises</div>
    <div id="exList">${w.exercises.map(ex => exHTML(w, ex, pr)).join('')}</div>
    <button class="btn wide" data-act="add-ex">${icon('plus')}Add exercise</button>
    <button class="btn text wide danger" data-act="del-workout" style="margin-top:18px">Delete workout</button>`;
  initSwipes();
  scrollTo(0, top ? 0 : y);
}
function updateStats() {
  const w = getW(curW); if (!w) return;
  const s = wStats(w), [a, b] = units(), pr = computePR(w);
  $('#volA').innerHTML = `${fmtInt(s[a])}<small>${a}</small>`;
  $('#volB').textContent = `${fmtInt(s[b])} ${b}`;
  $('#volN').innerHTML = `${s.n}<small>sets</small>`;
  $$('[data-set] .set').forEach(el => el.classList.toggle('is-pr', pr.has(el.parentElement.dataset.set)));
  for (const ex of w.exercises) {
    const el = $(`[data-ex="${ex.id}"] .ex-sum`);
    if (el) { const v = vol(ex.sets); el.textContent = `${v.n} set${v.n === 1 ? '' : 's'} · ${volText(v)}`; }
  }
}
function refreshExMeta(w, ex) {
  const el = $(`[data-ex="${ex.id}"] .ex-meta`);
  if (el) el.innerHTML = exMetaHTML(w, ex);
  $('#wgroups').innerHTML = groupChipsHTML(w);
}
function ctx(t) {
  const w = getW(curW);
  const exEl = t.closest('[data-ex]'), setEl = t.closest('[data-set]');
  const ex = w && exEl ? w.exercises.find(e => e.id === exEl.dataset.ex) : null;
  const s = ex && setEl ? ex.sets.find(x => x.id === setEl.dataset.set) : null;
  return { w, ex, s, exEl, setEl };
}
// Called when an exercise name is finished: normalise spelling, auto-tag muscle groups.
function commitName(w, ex) {
  ex.name = ex.name.trim();
  const k = lower(ex.name);
  if (k) {
    const known = exIndex(w)[k];
    if (known) ex.name = known.name;
    if (!db.exGroups[k] && w.groups.length === 1) db.exGroups[k] = [w.groups[0]];
    for (const g of exG(ex.name)) if (!w.groups.includes(g)) w.groups.push(g);
  }
  save();
  const input = $(`[data-ex="${ex.id}"] .ex-name`);
  if (input && input.value !== ex.name) input.value = ex.name;
  refreshExMeta(w, ex);
  updateStats();
}
function showAC(input) {
  const { w } = ctx(input);
  const list = input.parentElement.querySelector('.ac-list');
  const q = lower(input.value);
  let names = Object.values(exIndex(w)).filter(x => !db.hidden.includes(lower(x.name)));
  if (q) names = names.filter(x => lower(x.name).includes(q));
  names.sort((x, y) => (q ? lower(y.name).startsWith(q) - lower(x.name).startsWith(q) : 0) || y.count - x.count || x.name.localeCompare(y.name));
  names = names.filter(x => lower(x.name) !== q).slice(0, 6);
  list.innerHTML = names.map(x => `<button type="button" class="ac-item" data-act="ac-pick" data-name="${esc(x.name)}">${esc(x.name)}<span>${x.count}×</span></button>`).join('');
  list.classList.toggle('show', names.length > 0);
}
function hideAC() { $$('.ac-list.show').forEach(l => l.classList.remove('show')); }

function newWorkout() {
  const w = { id: uid(), date: today(), groups: [], pinned: false, createdAt: Date.now(), exercises: [newEx()] };
  db.workouts.push(w); save(); go('#/w/' + w.id);
}
function duplicate(w) {
  const c = { id: uid(), date: today(), groups: [...w.groups], pinned: false, createdAt: Date.now(),
    exercises: w.exercises.filter(e => e.name.trim()).map(e => ({ id: uid(), name: e.name, collapsed: false,
      sets: e.sets.map(s => ({ ...newSet(s), diff: null, note: '' })) })) };
  if (!c.exercises.length) c.exercises.push(newEx());
  db.workouts.push(c); save(); go('#/w/' + c.id);
}
function removeWorkout(w) {
  const i = db.workouts.indexOf(w);
  db.workouts.splice(i, 1); save();
  toast('Workout deleted', 'Undo', () => { db.workouts.splice(i, 0, w); save(); route(); });
}

/* ---------- settings ---------- */
let wheel = null, wheelOpen = false;
function renderSettings(top) {
  const st = db.settings, idx = exIndex(null);
  const exs = Object.values(idx).sort((a, b) => a.name.localeCompare(b.name));
  const custom = !PRESETS.some(p => p[1].toUpperCase() === st.accent.toUpperCase());
  if (custom) wheelOpen = true;
  const y = scrollY;
  app.innerHTML = `
    <header class="top"><button class="icon-btn" data-act="home" aria-label="Back">${icon('back')}</button>
      <div class="title">Settings</div><span class="spacer"></span></header>
    <div class="section"><div class="label">Accent color</div>
      <div class="swatches">${PRESETS.map(([n, c]) => `<button class="swatch ${!custom && c.toUpperCase() === st.accent.toUpperCase() ? 'on' : ''}" data-act="accent" data-c="${c}"><span style="background:${c}"></span>${n}</button>`).join('')}</div>
      <button class="btn wide small" data-act="wheel" style="margin-top:16px">${custom ? 'Custom color' : 'Custom color…'}</button>
      <div class="wheel-panel ${wheelOpen ? 'show' : ''}">
        <div class="wheel-wrap"><canvas id="wheel"></canvas><div class="wheel-mark" id="wheelMark"></div></div>
        <div class="slider-row"><input type="range" id="wheelV" min="20" max="100" step="1">
          <input class="inset hex" id="hex" value="${st.accent}" maxlength="7" autocapitalize="characters" autocorrect="off"></div>
      </div></div>
    <div class="section"><div class="label">Weight order</div>
      <div class="seg inset"><button class="${!st.lbFirst ? 'on' : ''}" data-act="order" data-v="0">kg → lb</button><button class="${st.lbFirst ? 'on' : ''}" data-act="order" data-v="1">lb → kg</button></div></div>
    <div class="section"><div class="label">Muscle groups</div>
      <div class="chips">${st.groups.map(g => `<span class="chip">${esc(g)}<button class="x" data-act="grp-del" data-g="${esc(g)}" aria-label="Remove">${icon('plus').replace('<svg class="i"', '<svg class="i" style="transform:rotate(45deg)"')}</button></span>`).join('')}</div>
      <div class="add-row"><input class="inset field" id="grpNew" placeholder="New group" autocapitalize="words" enterkeyhint="done"><button class="btn" data-act="grp-add">Add</button></div></div>
    <div class="section"><div class="label">Exercises</div>
      ${exs.length ? `<div class="raised list">${exs.map(x => `<button class="list-item ${db.hidden.includes(lower(x.name)) ? 'hid' : ''}" data-act="ex-item" data-name="${esc(x.name)}"><span>${esc(x.name)}</span><span class="muted">${esc(exG(x.name).join(', '))}</span><span class="muted">${x.count}×</span></button>`).join('')}</div>`
      : '<div class="muted" style="margin:0 4px">Exercises you log appear here. Tap one to rename, merge or hide it.</div>'}</div>
    <div class="section"><div class="label">Backup</div>
      <div class="row-btns"><button class="btn" data-act="export">Export</button><button class="btn" data-act="import">Import</button></div>
      <div class="foot">${st.lastBackup ? `Last backup: ${new Date(st.lastBackup).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'No backup yet'} · Data is stored only on this device</div>
      <input type="file" id="importFile" accept="application/json,.json" hidden></div>`;
  initWheel();
  scrollTo(0, top ? 0 : y);
}
function initWheel() {
  const cv = $('#wheel'); if (!cv) return;
  const [h, s, v] = rgb2hsv(...hexRgb(db.settings.accent));
  wheel = { h, s, v };
  $('#wheelV').value = Math.round(v * 100);
  if (wheelOpen) drawWheel();
  const pick = e => {
    const r = cv.getBoundingClientRect(), R = r.width / 2;
    const dx = e.clientX - r.left - R, dy = e.clientY - r.top - R;
    wheel.h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    wheel.s = Math.min(1, Math.hypot(dx, dy) / R);
    setFromWheel(false);
  };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pick(e); });
  cv.addEventListener('pointermove', e => { if (cv.hasPointerCapture(e.pointerId)) pick(e); });
  cv.addEventListener('pointerup', () => { save(); markSwatches(); });
  $('#wheelV').addEventListener('input', e => { wheel.v = e.target.value / 100; drawWheel(); setFromWheel(false); });
  $('#wheelV').addEventListener('change', () => { save(); markSwatches(); });
}
function drawWheel() {
  const cv = $('#wheel'); if (!cv || !cv.clientWidth) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), S = Math.round(cv.clientWidth * dpr), R = S / 2;
  cv.width = cv.height = S;
  const ctx2 = cv.getContext('2d'), img = ctx2.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x - R + .5, dy = y - R + .5, r = Math.hypot(dx, dy) / R, i = (y * S + x) * 4;
    if (r > 1) continue;
    const [cr, cg, cb] = hsv2rgb((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, r, wheel.v);
    d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = r > .98 ? (1 - r) / .02 * 255 : 255;
  }
  ctx2.putImageData(img, 0, 0);
  placeMark();
}
function placeMark() {
  const cv = $('#wheel'), m = $('#wheelMark'); if (!cv || !m) return;
  const R = cv.clientWidth / 2, a = wheel.h * Math.PI / 180;
  m.style.left = R + Math.cos(a) * wheel.s * R + 'px';
  m.style.top = R + Math.sin(a) * wheel.s * R + 'px';
  m.style.background = db.settings.accent;
  $('#wheelV').style.setProperty('--hue', rgbHex(...hsv2rgb(wheel.h, wheel.s, 1)));
}
function setFromWheel(persist) {
  db.settings.accent = rgbHex(...hsv2rgb(wheel.h, wheel.s, wheel.v));
  applyAccent(); placeMark();
  $('#hex').value = db.settings.accent;
  if (persist) save();
}
function markSwatches() {
  $$('.swatch').forEach(b => b.classList.toggle('on', b.dataset.c.toUpperCase() === db.settings.accent.toUpperCase()));
}
function renameExercise(oldName) {
  const nn = (prompt('Rename exercise (use an existing name to merge)', oldName) || '').trim();
  if (!nn || nn === oldName) return;
  const ko = lower(oldName), idx = exIndex(null);
  const target = idx[lower(nn)] && lower(nn) !== ko ? idx[lower(nn)].name : nn;
  for (const w of db.workouts) for (const ex of w.exercises) if (lower(ex.name) === ko) ex.name = target;
  const kn = lower(target);
  if (kn !== ko) {
    if (!db.exGroups[kn] && db.exGroups[ko]) db.exGroups[kn] = db.exGroups[ko];
    delete db.exGroups[ko];
    db.hidden = db.hidden.filter(h => h !== ko);
  }
  save(); renderSettings();
  toast(target !== nn ? `Merged into ${target}` : 'Renamed');
}

/* ---------- backup ---------- */
async function exportData() {
  const name = `lift-log-backup-${today()}.json`;
  const file = new File([JSON.stringify(db)], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Lift Log backup' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    db.settings.lastBackup = Date.now(); save();
    toast('Backup exported');
    curW ? renderWorkout() : location.hash === '#/settings' ? renderSettings() : renderHome();
  } catch (e) { if (e.name !== 'AbortError') toast('Export failed'); }
}
async function importData(file) {
  let d;
  try { d = JSON.parse(await file.text()); } catch (e) { return toast('Not a valid backup file'); }
  if (!d || !Array.isArray(d.workouts)) return toast('Not a valid backup file');
  const i = await sheet(`Replace all current data with this backup (${d.workouts.length} workouts)?`, [{ label: 'Replace', danger: true }]);
  if (i !== 0) return;
  db = normalize(d); save(); applyAccent(); renderSettings(); toast('Backup restored');
}

/* ---------- events ---------- */
document.addEventListener('pointerdown', e => { if (e.target.closest('.ac-list')) e.preventDefault(); });
document.addEventListener('mousedown', e => { if (e.target.closest('.ac-list')) e.preventDefault(); });

document.addEventListener('click', async e => {
  const sw = e.target.closest('.swipe');
  if (sw && sw.dataset.swiped) { e.preventDefault(); return; }
  if (openSw && !(sw === openSw && e.target.closest('.swipe-actions'))) {
    closeSwipe(openSw);
    if (sw) { e.preventDefault(); return; }
  }
  const t = e.target.closest('[data-act]'); if (!t) return;
  const act = t.dataset.act;
  const { w, ex, s, exEl, setEl } = ctx(t);
  const card = t.closest('[data-w]'), cw = card ? getW(card.dataset.w) : null;

  switch (act) {
    // home
    case 'settings': return go('#/settings');
    case 'home': hideAC(); return go('#/');
    case 'new': return newWorkout();
    case 'open': return go('#/w/' + cw.id);
    case 'toggle': expanded = expanded === cw.id ? null : cw.id; return renderHome();
    case 'pin': cw.pinned = !cw.pinned; save(); return renderHome();
    case 'dup': return duplicate(cw);
    case 'del': closeSwipe(card); removeWorkout(cw); return renderHome();
    case 'filter': filter = t.dataset.g || null; return renderHome();
    case 'export': return exportData();

    // workout
    case 'wgroup': {
      const g = t.dataset.g;
      w.groups = w.groups.includes(g) ? w.groups.filter(x => x !== g) : [...w.groups, g];
      save(); t.classList.toggle('on'); return;
    }
    case 'add-ex': {
      const n = newEx(); w.exercises.push(n); save();
      $('#exList').insertAdjacentHTML('beforeend', exHTML(w, n, new Set()));
      initSwipes();
      const inp = $(`[data-ex="${n.id}"] .ex-name`); inp.focus(); showAC(inp);
      return;
    }
    case 'ex-collapse': ex.collapsed = !ex.collapsed; save(); exEl.classList.toggle('collapsed', ex.collapsed); return;
    case 'ex-menu': {
      const i = w.exercises.indexOf(ex);
      const ch = await sheet(ex.name || 'Exercise', [{ label: 'Move up' }, { label: 'Move down' }, { label: 'Delete exercise', danger: true }]);
      if (ch === 0 && i > 0) w.exercises.splice(i - 1, 0, w.exercises.splice(i, 1)[0]);
      else if (ch === 1 && i < w.exercises.length - 1) w.exercises.splice(i + 1, 0, w.exercises.splice(i, 1)[0]);
      else if (ch === 2) {
        w.exercises.splice(i, 1);
        toast('Exercise deleted', 'Undo', () => { w.exercises.splice(i, 0, ex); save(); renderWorkout(); });
      } else return;
      save(); return renderWorkout();
    }
    case 'ex-tag': {
      const p = $('.ex-picker', exEl);
      if (!p.hidden) { p.hidden = true; return; }
      const g = exG(ex.name);
      p.innerHTML = db.settings.groups.map(x => `<button class="chip ${g.includes(x) ? 'on' : ''}" data-act="exg" data-g="${esc(x)}">${esc(x)}</button>`).join('');
      p.hidden = false; return;
    }
    case 'exg': {
      const k = lower(ex.name), g = t.dataset.g, cur = exG(ex.name);
      db.exGroups[k] = cur.includes(g) ? cur.filter(x => x !== g) : [...cur, g];
      if (!db.exGroups[k].length) delete db.exGroups[k];
      if (!cur.includes(g) && !w.groups.includes(g)) w.groups.push(g);
      save(); t.classList.toggle('on'); refreshExMeta(w, ex); return;
    }
    case 'add-set': ex.sets.push(newSet(ex.sets[ex.sets.length - 1])); save(); return renderWorkout();
    case 'del-set': {
      const i = ex.sets.indexOf(s); ex.sets.splice(i, 1); save(); renderWorkout();
      return toast('Set deleted', 'Undo', () => { ex.sets.splice(i, 0, s); save(); renderWorkout(); });
    }
    case 'diff': {
      const d = +t.dataset.d; s.diff = s.diff === d ? null : d; save();
      $$('.pill', setEl).forEach((p, j) => p.classList.toggle('on', s.diff === j)); return;
    }
    case 'note': {
      const n = $('.note', setEl);
      if (n.classList.contains('show') && !s.note) { n.classList.remove('show'); return; }
      n.classList.add('show'); n.focus(); return;
    }
    case 'ac-pick': {
      const inp = $('.ex-name', exEl);
      ex.name = inp.value = t.dataset.name; hideAC(); inp.blur(); commitName(w, ex); return;
    }
    case 'del-workout': {
      const ch = await sheet('Delete this workout?', [{ label: 'Delete workout', danger: true }]);
      if (ch !== 0) return;
      removeWorkout(w); go('#/'); return;
    }

    // settings
    case 'accent': db.settings.accent = t.dataset.c; save(); applyAccent(); markSwatches(); initWheelValues(); return;
    case 'wheel': wheelOpen = !wheelOpen; $('.wheel-panel').classList.toggle('show', wheelOpen); if (wheelOpen) { initWheelValues(); drawWheel(); } return;
    case 'order': db.settings.lbFirst = t.dataset.v === '1'; save(); return renderSettings();
    case 'grp-del': db.settings.groups = db.settings.groups.filter(g => g !== t.dataset.g); save(); return renderSettings();
    case 'grp-add': return addGroup();
    case 'ex-item': {
      const name = t.dataset.name, k = lower(name), hid = db.hidden.includes(k);
      const ch = await sheet(name, [{ label: 'Rename / merge' }, { label: hid ? 'Show in suggestions' : 'Hide from suggestions' }]);
      if (ch === 0) renameExercise(name);
      else if (ch === 1) { db.hidden = hid ? db.hidden.filter(h => h !== k) : [...db.hidden, k]; save(); renderSettings(); }
      return;
    }
    case 'import': return $('#importFile').click();
  }
});
function initWheelValues() {
  if (!$('#wheel')) return;
  const [h, s, v] = rgb2hsv(...hexRgb(db.settings.accent));
  wheel = { h, s, v }; $('#wheelV').value = Math.round(v * 100); $('#hex').value = db.settings.accent;
  if (wheelOpen) drawWheel();
}
function addGroup() {
  const inp = $('#grpNew'), g = inp.value.trim();
  if (!g) return;
  if (db.settings.groups.some(x => lower(x) === lower(g))) return toast('Already exists');
  db.settings.groups.push(g); save(); renderSettings();
}

document.addEventListener('input', e => {
  const t = e.target, f = t.dataset.f; if (!f || f === 'date') return;
  const { w, ex, s, setEl } = ctx(t);
  if (f === 'name') { ex.name = t.value; save(); showAC(t); return; }
  if (f === 'note') { s.note = t.value; $('.note-btn', setEl).classList.toggle('has', !!s.note.trim()); save(); return; }
  if (f === 'kg' || f === 'lb') {
    const o = f === 'kg' ? 'lb' : 'kg', v = parseNum(t.value);
    s[f] = v == null ? null : r1(v);
    s[o] = v == null ? null : r1(f === 'kg' ? v * LB_PER_KG : v / LB_PER_KG);
    $(`[data-f="${o}"]`, setEl).value = fmt(s[o]);
  } else if (f === 'reps') {
    const v = parseInt(t.value, 10); s.reps = isFinite(v) && v >= 0 ? v : null;
  }
  save(); updateStats();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.f === 'date' && t.value) { const w = getW(curW); w.date = t.value; save(); renderWorkout(); }
  if (t.id === 'hex') {
    let v = t.value.trim(); if (!v.startsWith('#')) v = '#' + v;
    if (/^#[0-9a-f]{6}$/i.test(v)) { db.settings.accent = v.toUpperCase(); save(); applyAccent(); markSwatches(); initWheelValues(); }
    else t.value = db.settings.accent;
  }
  if (t.id === 'importFile' && t.files[0]) { importData(t.files[0]); t.value = ''; }
});
document.addEventListener('focusin', e => { if (e.target.dataset.f === 'name') showAC(e.target); });
document.addEventListener('focusout', e => {
  const t = e.target;
  if (t.dataset.f === 'name') {
    setTimeout(hideAC, 150);
    const { w, ex } = ctx(t); if (w && ex) commitName(w, ex);
  }
  if (t.dataset.f === 'note') { const { s, setEl } = ctx(t); if (s && !s.note.trim()) $('.note', setEl).classList.remove('show'); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'grpNew') return addGroup();
  if (e.target.dataset.f === 'name' || e.target.dataset.f === 'note') e.target.blur();
});

/* ---------- start ---------- */
db.workouts = db.workouts.filter(w => !isEmpty(w));
save();
applyAccent();
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });

/* NEXUS web hub - talks to NEXUS through the local Python bridge. */
'use strict';

const TOKEN = new URLSearchParams(location.search).get('t') || localStorage.getItem('nx_t') || '';
try { if (TOKEN) localStorage.setItem('nx_t', TOKEN); } catch (e) {}

let S = null;              // latest state from NEXUS
let page = (location.hash || '#dashboard').slice(1);
let lastKey = '';
let failCount = 0;
const H = { cpu: [], gpu: [], ram: [], ping: [] };   // live history for charts
const HMAX = 120;
let chartTab = localStorage.getItem('nx_tab') || 'cpu';
let selSnip = null;

const $ = (q, el = document) => el.querySelector(q);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------------------------ icons */
const IC = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  key: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  text: '<path d="M4 7V5h16v2M9 19h6M12 5v14"/>',
  drop: '<path d="M12 2.7 6.3 9a7 7 0 1 0 11.4 0z"/>',
  cam: '<path d="M14.5 4h-5L7.5 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.5z"/><circle cx="12" cy="13" r="3.5"/>',
  img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
  wheel: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.6"/><path d="M2.6 11h6.8M14.6 11h6.8M12 14.6v6.8"/>',
  win: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
  afk: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  pen: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.5-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.7 1.7-1.7h2A5.6 5.6 0 0 0 22 11 10 10 0 0 0 12 2z"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  gpu: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="9" cy="12" r="3"/><path d="M15 10h3M15 14h3"/>',
  ram: '<path d="M6 19v-3M10 19v-3M14 19v-3M18 19v-3M2 7h20v9H2z"/><path d="M6 11h.01M10 11h.01M14 11h.01M18 11h.01"/>',
  wifi: '<path d="M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M2 9.5a15 15 0 0 1 20 0M12 20h.01"/>',
  play: '<path d="m6 3 14 9-14 9z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  pin: '<path d="M12 17v5M9 10.8V4h6v6.8l3 3.2H6z"/>',
  ocr: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M8 9h8M8 13h6M8 17h4"/>',
  move: '<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15 6.7L3 16M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M3 21v-5h5"/>',
  sort: '<path d="M3 6h18M6 12h12M10 18h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M9.9 4.2A10 10 0 0 1 12 4c6.4 0 10 8 10 8a17 17 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.6 8 10 8a9.8 9.8 0 0 0 5.4-1.6M2 2l20 20M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  target: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/>',
};
const ic = (n, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}">${IC[n] || ''}</svg>`;

/* ------------------------------------------------------------------ pages / nav */
const NAV = [
  ['OVERVIEW', [['dashboard', 'Dashboard', 'dash'], ['launch', 'Launcher', 'zap']]],
  ['CAPTURE', [['capture', 'Screenshots', 'cam'], ['gallery', 'Gallery', 'img'], ['colors', 'Color Picker', 'drop'], ['snippets', 'Snippets', 'text']]],
  ['GAMING', [['overlay', 'Overlay', 'gauge'], ['wheel', 'Steering Wheel', 'wheel'], ['afk', 'Anti-AFK', 'afk'], ['sessions', 'Sessions', 'clock']]],
  ['WINDOWS', [['windows', 'Windows', 'win'], ['lock', 'Lock (Ghost)', 'lock']]],
  ['FILES', [['sorter', 'Auto-Sorter', 'folder'], ['renamer', 'Renamer', 'pen'], ['cleaner', 'Cleaner', 'trash']]],
  ['SYSTEM', [['world', 'NEXUS World', 'gpu'], ['keybinds', 'Keybinds', 'key'], ['themes', 'Themes & Settings', 'palette']]],
];
const PAGE_NAMES = {};
NAV.forEach(g => g[1].forEach(p => PAGE_NAMES[p[0]] = p[1]));

function navDot(id) {
  if (!S) return '';
  const st = S.st || {};
  const on = { overlay: st.overlay, wheel: st.wheel, afk: st.afk, sorter: st.sort, lock: st.ghosts > 0 }[id];
  return on ? '<i class="dot"></i>' : '';
}
function buildNav() {
  $('#nav').innerHTML = '<i id="navInd"></i>' + NAV.map(([g, items]) => `<div class="grp">${g}</div>` + items.map(([id, name, icon]) =>
    `<button class="nav-i${id === page ? ' on' : ''}" data-nav="${id}">${ic(icon)}<span>${name}</span>${navDot(id)}</button>`).join('')).join('');
  requestAnimationFrame(moveInd);
}

/* ------------------------------------------------------------------ network */
async function api(path, opts = {}) {
  opts.headers = Object.assign({ 'X-Nexus-Token': TOKEN, 'Content-Type': 'application/json' }, opts.headers || {});
  const r = await fetch(path, opts);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
let seq = -1, pendingUntil = 0, cmdBusy = 0;
async function cmd(obj) {
  cmdBusy++;
  pendingUntil = Date.now() + 900;
  try {
    const r = await api('/api/cmd', { method: 'POST', body: JSON.stringify(obj) });
    if (r && r.s) handle(r, true);
  } catch (e) { if (obj.cmd !== 'page') { toast('NEXUS is busy, try again', true); sfx('err'); } }
  cmdBusy--;
  if (!cmdBusy) pendingUntil = 0;
}
function handle(r, fromCmd) {
  failCount = 0;
  if (typeof r.seq === 'number') seq = Math.max(seq, r.seq);
  const fresh = r.age < 12 && r.s && r.s.v;
  $('#conn').classList.toggle('hidden', !!fresh);
  $('#liveDot').classList.toggle('dead', !fresh);
  if (!fresh) $('#connMsg').textContent = r.s && r.s.v ? 'NEXUS stopped sending updates' : 'Waiting for NEXUS to send its state';
  if (!(r.s && r.s.v)) return;
  if (!fromCmd && Date.now() < pendingUntil) { S = r.s; return; }   // a click is on its way: don't flash old state
  apply(r.s);
}
async function pollLoop() {
  for (;;) {
    try {
      const r = await api('/api/state?since=' + seq);
      handle(r, false);
      if (r && r.ev && typeof sbOnEv === 'function') sbOnEv(r.ev);
    } catch (e) {
      if (++failCount > 1) {
        $('#conn').classList.remove('hidden');
        $('#liveDot').classList.add('dead');
        $('#connMsg').textContent = 'NEXUS is restarting or closed';
      }
      seq = -1;
      await new Promise(res => setTimeout(res, 800));
    }
  }
}
async function poll() {}

function pushHist(s) {
  const y = s.sys || {};
  [['cpu', y.cpu], ['gpu', y.gpu], ['ram', y.ram], ['ping', y.ping]].forEach(([k, v]) => {
    if (typeof v !== 'number') return;
    H[k].push(v);
    if (H[k].length > HMAX) H[k].shift();
  });
}

function setTheme(t) {
  if (!t) return;
  const r = document.documentElement.style;
  document.documentElement.dataset.theme = String(t.name || '').toUpperCase();
  const map = { bg: 'bg', panel: 'panel', panel2: 'panel2', hover: 'hover', line: 'line', accent: 'accent', accent2: 'accent2', text: 'text', dim: 'dim', ok: 'ok', off: 'off', warn: 'warn' };
  for (const k in map) if (t[k]) r.setProperty('--' + map[k], '#' + t[k]);
  const meta = $('meta[name=theme-color]');
  if (meta && t.bg) meta.content = '#' + t.bg;
  setFavicon('#' + (t.accent || '00F0FF'), '#' + (t.accent2 || 'FF2BD6'), '#' + (t.bg || '07090F'));
}

/* window / taskbar icon: the NEXUS logo in the theme's colours, drawn sharp at 256 px */
let favKey = '';
function setFavicon(a, b, bg) {
  const k = a + b + bg;
  if (k === favKey) return;
  favKey = k;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#g)"/><g stroke="${bg}" stroke-width="3.5" stroke-linecap="round"><path d="M32 32 18 20M32 32l14-12M32 32v15"/></g>
    <g fill="${bg}"><circle cx="18" cy="20" r="5"/><circle cx="46" cy="20" r="5"/><circle cx="32" cy="47" r="5"/><circle cx="32" cy="32" r="6.5"/></g></svg>`;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    c.getContext('2d').drawImage(img, 0, 0, 256, 256);
    document.querySelectorAll('link[rel~=icon]').forEach(l => l.remove());
    const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/png'; l.sizes = '256x256'; l.href = c.toDataURL('image/png');
    document.head.appendChild(l);
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
setFavicon('#00F0FF', '#FF2BD6', '#07090F');

let lastStamp = 0;
function apply(s) {
  lastStamp = s.stamp || 0;
  const firstTime = !S;
  S = s;
  if (s.hist && s.hist.cpu) { ['cpu', 'gpu', 'ram', 'ping'].forEach(k => { H[k] = (s.hist[k] || []).slice(-HMAX); }); } else pushHist(s);
  setTheme(s.theme);
  $('#ver').textContent = 'v' + s.v;
  const name = s.user || 'NEXUS';
  $('#meName').textContent = name;
  $('#meAv').textContent = name.slice(0, 2).toUpperCase();
  $('#meRole').textContent = s.admin ? 'Administrator' : 'Standard user';
  const mp = $('#masterPill');
  mp.className = 'pill ' + (s.master ? 'ok' : 'offp');
  mp.innerHTML = ic('power') + (s.master ? 'ONLINE' : 'OFFLINE');
  mp.title = 'Master switch: every keybind and snippet on / off';
  if (firstTime) { buildNav(); cmd({ cmd: 'page', name: page }); }
  else document.querySelectorAll('.nav-i').forEach(b => {
    const id = b.dataset.nav, d = b.querySelector('.dot'), want = navDot(id);
    if (!!d !== !!want) { if (want) b.insertAdjacentHTML('beforeend', want); else d.remove(); }
  });
  render(false);
}

/* ------------------------------------------------------------------ helpers for page html */
const sw = (on, attrs) => `<button class="sw${on ? ' on' : ''}" ${attrs}></button>`;
const tog = (name, on) => sw(on, `data-cmd="toggle" data-name="${name}"`);
const setRow = (title, sub, ctrl) => `<div class="set"><div class="st"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</div>${ctrl}</div>`;
const bigSw = (on, name, labelOn = 'ON', labelOff = 'OFF') => `<button class="big-sw ${on ? 'on' : 'off'}" data-cmd="toggle" data-name="${name}"><i></i>${on ? labelOn : labelOff}</button>`;
const keycap = (pretty, on = 1) => {
  if (!pretty || pretty.startsWith('—')) return '<span class="keycap none"><b>none</b></span>';
  return `<span class="keycap${on ? '' : ' off'}">${pretty.split(' + ').map(k => `<b>${esc(k)}</b>`).join('')}</span>`;
};
const act = id => (S.actions || []).find(a => a.id === id) || {};
const keyOf = id => keycap(act(id).pretty, act(id).on);
const PAGE_KEY = { dashboard: 'hub', launch: 'hub', capture: 'shot_region', gallery: 'shot_region', colors: 'color', overlay: 'overlay', wheel: 'wheel', afk: 'afk', windows: 'ontop', lock: 'lock', sorter: 'sort', keybinds: 'master', snippets: 'master' };
const head = (title, sub, acts = '') => {
  const a = act(PAGE_KEY[page] || ''), k = a.pretty && !a.pretty.startsWith('—') ? `<span class="h-key">${keycap(a.pretty, a.on)}</span>` : '';
  return `<div class="page-h"><div><h1>${title}${k}</h1><p>${sub}</p></div><div class="acts">${acts}</div></div>`;
};
const card = (title, sub, inner, cls = '', right = '') => `<div class="card ${cls}"><div class="card-h"><div><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>${inner}</div>`;
const btn = (label, attrs, cls = '', icon = '') => `<button class="btn ${cls}" ${attrs}>${icon ? ic(icon) : ''}${label}</button>`;
const doBtn = (label, name, cls = '', icon = '', arg = '') => btn(label, `data-cmd="do" data-name="${name}"${arg !== '' ? ` data-arg="${esc(arg)}"` : ''}`, cls, icon);
const seg = (opts, cur, name) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-cmd="set" data-name="${name}" data-value="${esc(v)}">${l}</button>`).join('')}</div>`;
const fmtDur = s => { s = Math.max(0, s | 0); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0; return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m` : `${s % 60}s`; };
const stats = a => { if (!a.length) return { min: 0, max: 0, avg: 0, now: 0 }; let mn = Infinity, mx = -Infinity, sum = 0; a.forEach(v => { mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; }); return { min: mn, max: mx, avg: sum / a.length, now: a[a.length - 1] }; };
const select = (name, list, cur, ph = '') => `<select class="inp" data-set="${name}">${ph ? `<option value="">${esc(ph)}</option>` : ''}${list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;

/* ------------------------------------------------------------------ pages */
const P = {};

// 1v1 score: leader on the left, ties keep cuurn on the left
const scoreBody = sc => {
  const c = sc.c | 0, o = sc.o | 0;
  const oLeads = o > c;
  const L = oLeads ? { k: 'o', n: 'opponent', v: o } : { k: 'c', n: 'cuurn', v: c };
  const R = oLeads ? { k: 'c', n: 'cuurn', v: c } : { k: 'o', n: 'opponent', v: o };
  const side = p => `<div style="flex:1;text-align:center">
      <div class="lbl">${p.n}</div>
      <div class="big" style="font-size:44px;margin:6px 0">${p.v}</div>
      <div class="row" style="justify-content:center;gap:8px">
        ${btn('−', `data-cmd="score" data-name="${p.k}" data-value="-1"`, 'sm')}
        ${btn('+', `data-cmd="score" data-name="${p.k}" data-value="1"`, 'sm pri')}
      </div></div>`;
  return `<div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;width:100%;padding:8px 0">${side(L)}<b class="dim">vs</b>${side(R)}</div>`;
};
P.dashboard = {
  key: s => JSON.stringify([s.st, s.master, s.sess && s.sess.top, s.user, s.sys.cpuName, s.sys.gpuName, chartTab, s.sys.fps >= 0, s.score]),
  html(s) {
    const st = s.st, y = s.sys;
    const sysTile = (name, label, on, sub, attrs) => `<button class="sys${on ? ' on' : ''}" ${attrs}><i class="sq"></i><div><b>${label}</b><span>${sub}</span></div></button>`;
    const top = (s.sess && s.sess.top) || [];
    const topMax = top.length ? top[0].secs : 1;
    return head('Dashboard', `Welcome back, ${esc(s.user)}. Here's what NEXUS is doing right now.`,
      btn('Screenshot', 'data-cmd="action" data-id="shot_region"', 'pri', 'cam')) +
    `<div class="card glow hero"><div class="avatar">${esc((s.user || 'NX').slice(0, 2).toUpperCase())}</div>
      <div><h2>Welcome, <em>${esc(s.user)}</em>!</h2><p>NEXUS control hub · ${s.master ? 'all systems online' : 'keybinds paused'}</p></div>
      <div class="hero-r"><div><span class="lbl">Status</span><b class="${s.master ? 'ok-t' : 'off-t'}">${s.master ? 'ONLINE' : 'OFFLINE'}</b></div>
      <div><span class="lbl">Mode</span><b class="${s.admin ? 'warn-t' : 'acc'}">${s.admin ? 'Admin' : 'User'}</b></div>
      <div><span class="lbl">Today</span><b class="acc">${fmtDur(st.today)}</b></div></div></div>
    <div class="grid g4 mt">
      ${statCard('cpu', 'CPU', '%', 'cpu', '--accent', esc(y.cpuName || 'Processor'))}
      ${statCard('gpu', 'GPU', '%', 'gpu', '--accent2', esc(y.gpuName || 'Graphics'))}
      ${statCard('ram', 'Memory', '%', 'ram', '--warn', y.ramGB ? y.ramGB + ' GB installed' : 'RAM in use')}
      ${statCard('ping', 'Ping', 'ms', 'wifi', '--ok', 'to ' + esc(y.pingSrc || 'internet'))}
    </div>
    <div class="grid g-main mt">
      <div class="card"><div class="card-h"><div><h3>Live performance</h3><p>Last ${HMAX} seconds, updated every second</p></div>
        <div class="tabs">${[['cpu', 'CPU'], ['gpu', 'GPU'], ['ram', 'RAM'], ['ping', 'Ping']].map(([k, l]) => `<button class="${k === chartTab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div></div>
        <div class="chart-wrap"><canvas id="bigChart"></canvas></div>
        <div class="chart-foot"><div><span class="lbl">Now</span><b id="cfNow">-</b></div><div><span class="lbl">Min</span><b class="ok-t" id="cfMin">-</b></div><div><span class="lbl">Avg</span><b class="acc" id="cfAvg">-</b></div><div><span class="lbl">Max</span><b class="off-t" id="cfMax">-</b></div></div>
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><div class="card-h"><div><h3>Systems</h3><p>Click a tile to switch it on or off</p></div><span class="badge ${s.master ? 'ok' : 'off'}"><i></i>${s.master ? 'Live' : 'Paused'}</span></div>
          <div class="sys-grid">
            ${sysTile('overlay', 'Overlay', st.overlay, st.overlay ? (y.fps >= 0 ? y.fps + ' fps · ' + esc(y.app || '') : 'showing') : 'off', 'data-cmd="toggle" data-name="overlay"')}
            ${sysTile('wheel', 'Steering wheel', st.wheel, st.wheel ? 'on screen' : 'off', 'data-cmd="toggle" data-name="wheel"')}
            ${sysTile('afk', 'Anti-AFK', st.afk, st.afk ? 'keeping you in' : 'off', 'data-cmd="toggle" data-name="afk"')}
            ${sysTile('sort', 'Auto-sort', st.sort, st.sort ? 'watching downloads' : 'off', 'data-cmd="toggle" data-name="sorter"')}
            ${sysTile('snip', 'Snippets', st.snippets, st.snipCount + ' active', 'data-cmd="toggle" data-name="snippets"')}
            ${sysTile('lock', 'Locked apps', st.ghosts > 0, st.ghosts ? st.ghosts + ' click-through' : 'none', 'data-nav="lock"')}
          </div></div>
        <div class="card"><div class="card-h"><div><h3>Played today</h3><p>Time per app, from Sessions</p></div><button class="btn sm" data-nav="sessions">All</button></div>
          ${top.length ? top.slice(0, 4).map((t, i) => `<div class="bar-row"><div class="t"><span>${esc(t.name)}</span><span>${fmtDur(t.secs)}</span></div><div class="bar"><i style="width:${Math.max(3, t.secs * 100 / topMax)}%;${i ? '' : 'background:var(--accent2);box-shadow:0 0 12px -2px var(--accent2)'}"></i></div></div>`).join('') : '<div class="empty">Nothing tracked yet today.</div>'}
        </div>
      </div>
    </div>
    <div class="grid g3 mt">
      <div class="card acc-card"><div class="acc-h" style="display:flex;justify-content:space-between;align-items:center">1v1 Score<button class="icon-btn" data-cmd="score_reset" title="Reset score">${ic('refresh')}</button></div><div class="acc-b">${scoreBody(s.score || {})}</div></div>
      <div class="card"><div class="card-h"><div><h3>Hotkeys</h3><p>The ones you'll use most</p></div><button class="btn sm" data-nav="keybinds">Edit</button></div>
        ${[['hub', 'Open hub'], ['shot_region', 'Screenshot'], ['overlay', 'Overlay'], ['wheel', 'Wheel']].map(([id, l]) => `<div class="set" style="padding:8px 0"><span>${l}</span>${keyOf(id)}</div>`).join('')}</div>
      <div class="card"><div class="card-h"><div><h3>Session</h3><p>Overlay timer and today's total</p></div></div>
        <div class="row" style="justify-content:space-between"><div><span class="lbl">Today total</span><div class="big" style="font-size:34px;margin-top:6px">${fmtDur(st.today)}</div></div>${doBtn('Reset timer', 'sess_reset', 'sm', 'refresh')}</div>
        <div class="mt"><span class="lbl">Tracking</span> <span class="badge ${st.sessOn ? 'ok' : 'dim'}" style="margin-left:6px"><i></i>${st.sessOn ? 'on' : 'off'}</span></div></div>
    </div>`;
  },
  tick(s) {
    ['cpu', 'gpu', 'ram', 'ping'].forEach(k => {
      const el = $('#v_' + k), sub = $('#s_' + k), cv = $('#sp_' + k);
      const a = H[k], t = stats(a);
      if (el) { if (a.length && !(k === 'ping' && t.now < 0)) tweenNum(el, k, t.now, el.dataset.unit); else el.innerHTML = `--<small>${el.dataset.unit}</small>`; }
      if (sub && a.length) { const tc = k === 'cpu' ? s.sys.cpuT : k === 'gpu' ? s.sys.gpuT : -1; sub.innerHTML = `avg ${Math.round(t.avg)} · max ${Math.round(t.max)}` + (tc > 0 ? ` · <b style="color:var(${tc >= 85 ? '--off' : tc >= 72 ? '--warn' : '--ok'})">${tc}°C</b>` : ''); }
      if (cv) drawSpark(cv, a, cv.dataset.col);
    });
    const big = $('#bigChart');
    if (big) {
      const a = H[chartTab], t = stats(a), u = chartTab === 'ping' ? ' ms' : '%';
      drawChart(big, a, chartTab === 'ping' ? '--ok' : chartTab === 'gpu' ? '--accent2' : chartTab === 'ram' ? '--warn' : '--accent', u);
      $('#cfNow').textContent = a.length ? Math.round(t.now) + u : '-';
      $('#cfMin').textContent = a.length ? Math.round(t.min) + u : '-';
      $('#cfAvg').textContent = a.length ? (Math.round(t.avg * 10) / 10) + u : '-';
      $('#cfMax').textContent = a.length ? Math.round(t.max) + u : '-';
    }
  }
};
function statCard(k, label, unit, icon, col, sub) {
  return `<div class="card stat hov"><div class="stat-top"><div><span class="lbl">${label}</span><div class="val" id="v_${k}" data-unit="${unit}">--<small>${unit}</small></div><div class="sub" id="s_${k}">${sub}</div></div>
    <div class="chip" style="color:var(${col});background:color-mix(in srgb,var(${col}) 12%,transparent)">${ic(icon)}</div></div>
    <canvas class="spark" id="sp_${k}" data-col="${col}"></canvas></div>`;
}

P.launch = {
  key: s => JSON.stringify(s.actions.map(a => [a.id, a.pretty, a.on, a.state, a.stateCol])),
  html(s) {
    const skip = new Set(['hub', 'wheel_mode', 'wheel_up', 'wheel_down', 'wheel_reset', 'trans_up', 'trans_down', 'drag_move']);
    const iconFor = id => ({ master: 'power', shot_region: 'cam', shot_full: 'cam', shot_scroll: 'cam', shot_window: 'win', pin: 'pin', ocr: 'ocr', color: 'drop', overlay: 'gauge', ontop: 'win', trans_reset: 'eye', afk: 'afk', lock: 'lock', unlock: 'lock', sort: 'folder', wheel: 'wheel',
      bin_empty: 'trash', spot_play: 'spmusic', spot_next: 'spnext', spot_prev: 'spprev', spot_like: 'spheart' }[id] || 'zap');
    return head('Launcher', 'Every action as a button. Same as pressing its keybind.') +
      `<div class="grid g3">${s.actions.filter(a => !skip.has(a.id)).map(a => {
        const col = a.stateCol === 'ok' ? '--ok' : a.stateCol === 'off' ? '--off' : '--accent';
        return `<button class="card launch" data-cmd="action" data-id="${a.id}"><div class="lt"><div class="chip" style="color:var(${col});background:color-mix(in srgb,var(${col}) 12%,transparent)">${ic(iconFor(a.id))}</div><b>${esc(a.name)}</b></div>
        <div class="lf">${keycap(a.pretty, a.on)}${a.state ? `<span class="badge ${a.stateCol === 'ok' ? 'ok' : a.stateCol === 'off' ? 'off' : 'dim'}"><i></i>${esc(a.state)}</span>` : ''}</div></button>`;
      }).join('')}</div>`;
  }
};

P.keybinds = {
  key: s => JSON.stringify([s.actions.map(a => [a.id, a.pretty, a.on]), s.capturing]),
  html(s) {
    const cap = s.capturing ? s.actions.find(a => a.id === s.capturing) : null;
    return head('Keybinds', 'Rebind, clear or switch off any hotkey. Rebind, then press the new keys anywhere.',
      btn('Master switch', 'data-cmd="toggle" data-name="master"', s.master ? '' : 'bad', 'power')) +
      (cap ? `<div class="banner">${ic('key')} Press the new keys for <b>${esc(cap.name)}</b> now · Esc cancels</div>` : '') +
      `<div class="card"><table class="tbl"><thead><tr><th>Action</th><th>Key</th><th style="width:70px">On</th><th style="width:260px;text-align:right">Change</th></tr></thead><tbody>
      ${s.actions.map(a => `<tr${cap && cap.id === a.id ? ' class="sel"' : ''}><td>${esc(a.name)}</td><td>${keycap(a.pretty, a.on)}</td><td>${sw(a.on, `data-cmd="key" data-op="flip" data-id="${a.id}"`)}</td>
        <td style="text-align:right"><div class="row" style="justify-content:flex-end">${btn('Rebind', `data-cmd="key" data-op="rebind" data-id="${a.id}"`, 'sm', 'key')}${btn('Clear', `data-cmd="key" data-op="clear" data-id="${a.id}"`, 'sm')}${btn('Default', `data-cmd="key" data-op="default" data-id="${a.id}"`, 'sm')}</div></td></tr>`).join('')}
      </tbody></table></div>`;
  }
};

P.snippets = {
  key: s => JSON.stringify([s.snips, selSnip]),
  html(s) {
    const sn = s.snips, cur = sn.list.find(x => x.trig === selSnip);
    return head('Snippets', 'Type a trigger anywhere and it turns into your text.',
      `<div class="row">${setRowInline('Snippets', tog('snippets', sn.on))}${setRowInline('Hide text', tog('snipHide', sn.hide))}</div>`) +
      `<div class="grid g-main"><div class="card"><div class="card-h"><div><h3>Your snippets</h3><p>${sn.list.length} saved · ${sn.list.filter(x => x.on).length} active</p></div>${btn('New', 'data-pick-snip=""', 'sm', 'plus')}</div>
        ${sn.list.length ? `<table class="tbl"><thead><tr><th>Trigger</th><th>Turns into</th><th style="width:60px">On</th><th style="width:50px"></th></tr></thead><tbody>
        ${sn.list.map(x => `<tr class="${x.trig === selSnip ? 'sel' : ''}" data-pick-snip="${esc(x.trig)}" style="cursor:pointer"><td class="mono acc">${esc(x.trig)}</td><td class="dim" style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${sn.hide ? '•••••••• (hidden)' : esc(x.text)}</td>
          <td>${sw(x.on, `data-cmd="snip" data-op="flip" data-trig="${esc(x.trig)}"`)}</td><td><button class="icon-btn danger" data-cmd="snip" data-op="delete" data-trig="${esc(x.trig)}" title="Delete">${ic('trash')}</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty">No snippets yet.</div>'}</div>
      <div class="card glow"><div class="card-h"><div><h3>${cur ? 'Edit snippet' : 'New snippet'}</h3><p>${sn.hide && cur ? 'Text is hidden. Leave it empty to keep the old text.' : 'Triggers have no spaces, e.g. ;mail'}</p></div></div>
        <div class="field"><span class="lbl">Trigger</span><input class="inp mono" id="snTrig" value="${esc(cur ? cur.trig : '')}" placeholder=";mail" maxlength="40"></div>
        <div class="field mt"><span class="lbl">Turns into</span><textarea class="inp" id="snText" placeholder="${sn.hide && cur ? 'hidden - type to replace' : 'loofedvin@gmail.com'}">${cur && !sn.hide ? esc(cur.text) : ''}</textarea></div>
        <div class="row mt">${btn('Save snippet', 'id="snSave"', 'pri', 'check')}${cur ? btn('Delete', `data-cmd="snip" data-op="delete" data-trig="${esc(cur.trig)}"`, 'bad', 'trash') : ''}</div></div></div>`;
  }
};
const setRowInline = (label, ctrl) => `<span class="row" style="gap:8px"><span class="dim">${label}</span>${ctrl}</span>`;

P.colors = {
  key: s => JSON.stringify(s.colors),
  html(s) {
    const c = s.colors, cells = [];
    for (let i = 0; i < 16; i++) {
      const h = c.hist[i];
      cells.push(h ? `<button class="swatch" style="background:#${h}" data-cmd="color_copy" data-i="${i + 1}" title="Copy"><span>#${h}</span></button>` : '<div class="swatch empty-s"></div>');
    }
    return head('Color Picker', 'Grab any color on screen. Click a swatch to copy it again.', btn('Pick a color', 'data-cmd="action" data-id="color"', 'pri', 'drop')) +
      `<div class="grid g-main"><div class="card"><div class="card-h"><div><h3>History</h3><p>Last 16 colors you picked</p></div></div><div class="swatches" style="padding-bottom:20px">${cells.join('')}</div></div>
      <div class="card">${setRow('Copy format', 'How colors land on your clipboard', seg([['HEX', 'HEX'], ['RGB', 'RGB']], c.fmt, 'colorFmt'))}${setRow('Hotkey', 'Click = copy · Esc = cancel', keyOf('color'))}</div></div>`;
  }
};

P.capture = {
  key: s => JSON.stringify([s.cap, s.actions.map(a => a.pretty)]),
  html(s) {
    const c = s.cap;
    return head('Screenshots', 'Fast replacement for Print Screen, with a draw-first editor.', btn('Region shot', 'data-cmd="action" data-id="shot_region"', 'pri', 'cam')) +
      `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Shortcuts</h3><p>Rebind them on the Keybinds page</p></div></div>
        ${[['shot_region', 'Region (editor)'], ['shot_full', 'Whole screen'], ['shot_window', 'Active window'], ['shot_scroll', 'Scrolling (tall page)'], ['pin', 'Pin to screen'], ['ocr', 'Read text (OCR)']].map(([id, l]) => `<div class="set" style="padding:10px 0"><span>${l}</span><div class="row">${keyOf(id)}${btn('Run', `data-cmd="action" data-id="${id}"`, 'sm', 'play')}</div></div>`).join('')}</div>
      <div class="grid" style="align-content:start"><div class="card">${setRow('Draw before saving', 'Brush, marker, boxes and arrows bar after you select', tog('capEdit', c.edit))}${setRow('Saved to Gallery', 'Every screenshot, including Win+Shift+S and the Snipping Tool', '<span class="badge ok"><i></i>ALWAYS</span>')}${setRow('Hide overlay + wheel from recordings', 'Medal, OBS and Discord won\'t see them', tog('hideRec', s.ov.hideRec))}</div>
        <div class="card"><div class="card-h"><div><h3>Save folder</h3><p class="mono" style="word-break:break-all">${esc(c.folder)}</p></div></div><div class="row">${doBtn('Change', 'pick_folder', '', 'folder', 'cap')}${doBtn('Open', 'open_folder', '', 'ext', 'cap')}${doBtn('Show last shot', 'last_shot', '', 'img')}</div></div></div></div>`;
  }
};

P.overlay = {
  key: s => JSON.stringify([s.ov, s.admin, s.actions.find(a => a.id === 'overlay')]),
  html(s) {
    const o = s.ov;
    const corners = [['TL', 'TOP LEFT'], ['TR', 'TOP RIGHT'], ['BL', 'BOTTOM LEFT'], ['BR', 'BOTTOM RIGHT']];
    return head('Gaming Overlay', 'FPS, ping, CPU / GPU / RAM and session time pinned over your game.', bigSw(o.on, 'overlay', 'OVERLAY ON', 'OVERLAY OFF')) +
      `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Position</h3><p>${o.moving ? 'Drag the overlay now, then Save position' : o.custom ? 'Custom spot (you dragged it)' : 'Pinned to a corner'}</p></div></div>
        <div class="corners">${corners.map(([c, l]) => `<button class="${o.corner === c && !o.custom ? 'on' : ''}" data-cmd="set" data-name="ovCorner" data-value="${c}">${l}</button>`).join('')}</div>
        <div class="row mt">${doBtn(o.moving ? 'Moving...' : 'Move (drag it)', 'ov_move', o.moving ? 'pri' : '', 'move')}${doBtn('Save position', 'ov_save', '', 'check')}</div></div>
      <div class="grid" style="align-content:start"><div class="card"><div class="card-h"><div><h3>Visibility</h3><p>How solid the overlay looks</p></div><span class="badge acc">${o.opacity}%</span></div>${seg([[100, '100'], [85, '85'], [70, '70'], [60, '60'], [50, '50'], [40, '40'], [30, '30'], [20, '20']], o.opacity, 'ovOpacity')}</div>
        <div class="card">${setRow('Hide from recordings', 'Medal / OBS / Discord clips won\'t show it', tog('hideRec', o.hideRec))}${setRow('Always start NEXUS as admin', 'Needed for real per-app FPS', tog('alwaysAdmin', o.alwaysAdmin))}
          <div class="row mt">${s.admin ? '<span class="badge ok"><i></i>Running as admin</span>' : doBtn('Restart as admin', 'restart_admin', '', 'shield')}${doBtn('Reset session timer', 'sess_reset', '', 'refresh')}</div></div></div></div>
      <div class="card mt"><div class="card-h"><div><h3>Good to know</h3></div></div><ul class="help">
        <li>Shows over windowed and borderless games. Exclusive fullscreen draws over it, so use borderless.</li>
        <li>Per-app FPS comes from Windows' own frame events (ETW) and needs NEXUS running as admin.</li>
        <li>Ping "APP" is the server your game talks to; "NET" is general internet when that server doesn't answer.</li>
        <li>Toggle key: ${act('overlay').pretty || 'none'}</li></ul></div>`;
  }
};

P.wheel = {
  key: s => JSON.stringify([s.wheel, s.ov.hideRec, s.actions.filter(a => a.id.startsWith('wheel')).map(a => a.pretty)]),
  html(s) {
    const w = s.wheel;
    return head('Steering Wheel', 'Steer with your mouse: hold left-click on the on-screen wheel and drag. Made for BeamNG.', bigSw(w.on, 'wheel', 'WHEEL ON', 'WHEEL OFF')) +
      `<div class="grid g3"><div class="card glow"><span class="lbl">Steering lock</span><div class="big" style="margin:10px 0 4px">${w.max}°<small>each way</small></div><p class="dim" style="margin:0 0 14px">${w.max * 2}° lock to lock · match your car</p>
        <div class="row">${btn('− 10', 'data-cmd="set" data-name="wheelLock" data-value="' + (w.max - 10) + '"', '', '')}${btn('+ 10', 'data-cmd="set" data-name="wheelLock" data-value="' + (w.max + 10) + '"', '', '')}${btn('270', 'data-cmd="set" data-name="wheelLock" data-value="270"', 'sm', 'refresh')}</div></div>
      <div class="card"><span class="lbl">Mode</span><div style="margin:12px 0 16px">${seg([['radial', 'Radial · circle'], ['slide', 'Slide · left / right']], w.mode, 'wheelMode')}</div>
        <span class="lbl">Size</span><div style="margin-top:12px">${seg([[260, 'S'], [320, 'M'], [360, 'L'], [440, 'XL'], [520, 'XXL']], w.size, 'wheelSize')}</div></div>
      <div class="card">${setRow('Springs back to center', 'When you let go', tog('wheelSpring', w.spring))}${setRow('Hide from recordings', 'Medal / OBS won\'t see it', tog('hideRec', s.ov.hideRec))}<div class="row mt">${doBtn('Reset position', 'wheel_resetpos', 'sm', 'move')}</div></div></div>
      <div class="grid g2 mt"><div class="card"><div class="card-h"><div><h3>Status</h3></div><span class="badge ${w.vjoy ? 'ok' : 'warn'}"><i></i>${w.vjoy ? 'vJoy' : 'A / D keys'}</span></div><p class="mono acc" style="margin:0">${esc(w.status)}</p>
        <div class="mt">${[['wheel', 'On / off'], ['wheel_mode', 'Switch mode'], ['wheel_up', 'Lock +10'], ['wheel_down', 'Lock −10'], ['wheel_reset', 'Lock 270']].map(([id, l]) => `<div class="set" style="padding:8px 0"><span>${l}</span>${keyOf(id)}</div>`).join('')}</div></div>
      <div class="card"><div class="card-h"><div><h3>Setup for exact 1:1</h3><p>Needs vJoy (free)</p></div></div><ul class="help">
        <li>BeamNG › Options › Controls › Bindings › Steering: bind it by dragging the wheel (shows as vJoy Device, X axis).</li>
        <li>In that binding: Filter = Direct, Linearity 1.0, Deadzone 0, and turn OFF "1:1 steering angle".</li>
        <li>Set the lock here to your car's own lock (270 for most road cars).</li>
        <li>No vJoy? It pulses A / D instead. Works, but BeamNG smooths it.</li>
        <li>Right-click + drag the wheel to move it. Run BeamNG borderless or windowed.</li></ul></div></div>`;
  }
};

P.afk = {
  key: s => JSON.stringify(s.afk),
  html(s) {
    const a = s.afk;
    const ring = a.on ? Math.max(0, Math.min(1, 1 - a.next / Math.max(1, a.interval))) : 0;
    return head('Anti-AFK', 'Keeps you from getting kicked for being idle. Does something small in your game every few seconds.', bigSw(a.on, 'afk', 'ANTI-AFK ON', 'ANTI-AFK OFF')) +
      `<div class="grid g-main"><div class="card"><div class="card-h"><div><h3>Setup</h3><p>Pick the game and what to do</p></div>${doBtn('Refresh list', 'afk_procs', 'sm', 'refresh')}</div>
        <div class="grid g2"><div class="field"><span class="lbl">Game</span>${select('afkTarget', a.procs, a.target, 'Pick a game...')}</div>
        <div class="field"><span class="lbl">What it does</span>${select('afkAction', a.actions, a.action)}</div></div>
        <div class="field mt"><span class="lbl">Every</span><div class="row"><input class="inp mono" type="number" min="10" max="3600" style="width:120px" data-set="afkInterval" value="${a.interval}"><span class="dim">seconds</span></div></div>
        <div class="mt">${setRow('Only when I\'m away from the PC', 'Stops while you\'re playing', tog('afkIdle', a.idle))}${setRow('Bring game to front if it\'s in the back', 'Otherwise it only acts while the game is focused', tog('afkFocus', a.focus))}</div></div>
      <div class="card glow" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px">
        <svg class="ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" stroke="var(--line)" stroke-width="8"/><circle cx="60" cy="60" r="52" stroke="var(--accent)" stroke-width="8" stroke-dasharray="${(2 * Math.PI * 52).toFixed(1)}" stroke-dashoffset="${(2 * Math.PI * 52 * (1 - ring)).toFixed(1)}" transform="rotate(-90 60 60)" style="filter:drop-shadow(0 0 6px var(--accent));transition:stroke-dashoffset .9s linear"/>
          <text x="60" y="58" text-anchor="middle" fill="var(--text)" style="font:650 26px var(--disp);stroke:none">${a.on ? a.next + 's' : 'OFF'}</text><text x="60" y="78" text-anchor="middle" fill="var(--dim)" style="font:600 10px var(--mono);stroke:none;letter-spacing:1px">${a.on ? 'NEXT ACTION' : 'IDLE'}</text></svg>
        <div class="row"><span class="badge acc">${a.count} done</span><span class="badge dim">${esc(a.target || 'no game')}</span></div></div></div>
      <div class="card mt"><ul class="help"><li>Roblox kicks you after about 20 minutes idle, so every 120 seconds is plenty.</li><li>Some games don't allow anti-AFK tools, so check the rules of the game you use it in.</li></ul></div>`;
  }
};

P.sessions = {
  key: s => JSON.stringify(s.sess),
  html(s) {
    const x = s.sess, max = x.list.length ? x.list[0].secs : 1;
    return head('Sessions', 'How long you spend in each app and game.', seg([['today', 'Today'], ['week', '7 days'], ['month', '30 days'], ['all', 'All time']], x.view, 'sessView')) +
      `<div class="grid g4"><div class="card stat"><span class="lbl">Total</span><div class="val">${fmtDur(x.total)}</div><div class="sub">${x.list.length} apps</div></div>
        <div class="card stat"><span class="lbl">Top app</span><div class="val" style="font-size:20px;margin-top:10px">${esc(x.list[0] ? x.list[0].name : '—')}</div><div class="sub">${x.list[0] ? fmtDur(x.list[0].secs) : ''}</div></div>
        <div class="card">${setRow('Tracking', 'Counts time in focused apps', tog('sess', x.on))}</div>
        <div class="card">${setRow('Fullscreen only', 'Only count games', tog('sessFull', x.full))}</div></div>
      <div class="card mt"><div class="card-h"><div><h3>Ranking</h3><p>Ordered by time played</p></div></div>
        ${x.list.length ? x.list.slice(0, 25).map((t, i) => `<div class="bar-row"><div class="t"><span><span class="dim mono" style="margin-right:10px">${String(i + 1).padStart(2, '0')}</span>${esc(t.name)}</span><span>${fmtDur(t.secs)} · ${t.days} day${t.days === 1 ? '' : 's'}</span></div><div class="bar"><i style="width:${Math.max(1.5, t.secs * 100 / max)}%;${i ? '' : 'background:var(--accent2);box-shadow:0 0 12px -2px var(--accent2)'}"></i></div></div>`).join('') : '<div class="empty">Nothing tracked for this period yet. Go play something.</div>'}</div>`;
  }
};

P.windows = {
  key: s => JSON.stringify([s.win, s.actions.filter(a => /ontop|trans/.test(a.id)).map(a => a.pretty)]),
  html(s) {
    const w = s.win;
    const lst = (arr, op) => arr.length ? arr.map(x => `<div class="list-i">${ic('win')}<div class="grow"><b>${esc(x.title || '(no title)')}</b><span>${esc(x.exe)}</span></div>${doBtn('Undo', op, 'sm', 'x', x.hwnd)}</div>`).join('') : '<div class="empty">None right now.</div>';
    return head('Windows', 'Pin any window on top, or make it see-through. Works on the window you\'re in.') +
      `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Always on top</h3><p>Key: ${esc(act('ontop').pretty || 'none')}</p></div><span class="badge acc">${w.ontop.length}</span></div>${lst(w.ontop, 'ontop_off')}</div>
      <div class="card"><div class="card-h"><div><h3>See-through</h3><p>More solid ${esc(act('trans_up').pretty || '')} · less ${esc(act('trans_down').pretty || '')}</p></div>${doBtn('Reset all', 'trans_reset_all', 'sm', 'refresh')}</div>${lst(w.trans, 'trans_off')}</div></div>`;
  }
};

P.lock = {
  key: s => JSON.stringify(s.ghost),
  html(s) {
    const g = s.ghost;
    return head('Lock (Ghost)', 'Make an app click-through: you still see it, but clicks go to whatever is behind it.',
      `<div class="row">${btn('Lock / unlock active', 'data-cmd="action" data-id="lock"', 'pri', 'lock')}${btn('Reset all', 'data-cmd="action" data-id="unlock"', 'bad', 'refresh')}</div>`) +
      `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Which app</h3><p>The lock key acts on this app, or the active window</p></div>${doBtn('Refresh', 'ghost_procs', 'sm', 'refresh')}</div>
        ${select('ghostTarget', g.procs, g.target, 'Active window (the one you\'re in)')}
        <div class="mt">${setRow('Keep it on top of everything', 'So it doesn\'t vanish behind your game', tog('ghostTop', g.top))}</div></div>
      <div class="card"><div class="card-h"><div><h3>Locked right now</h3><p>Unlocked automatically when NEXUS closes</p></div><span class="badge ${g.locked.length ? 'ok' : 'dim'}"><i></i>${g.locked.length}</span></div>
        ${g.locked.length ? g.locked.map(x => `<div class="list-i">${ic('lock')}<div class="grow"><b>${esc(x.exe)}</b><span>${esc(x.title)}</span></div>${doBtn('Unlock', 'ghost_unlock', 'sm', 'x', x.hwnd)}</div>`).join('') : '<div class="empty">Nothing locked.</div>'}</div></div>`;
  }
};

P.themes = {
  key: s => JSON.stringify([s.theme.name, s.start, s.themes]),
  html(s) {
    const st = s.start;
    return head('Themes & Settings', 'Colors for the hub, overlay and wheel, plus startup options.') +
      `<div class="grid g3">${s.themes.map(t => `<button class="card theme${t.name === s.theme.name ? ' cur' : ''}" data-cmd="set" data-name="theme" data-value="${t.name}">
        <div class="prev" style="background:#${t.bg}"><i style="left:14px;top:14px;width:46px;height:64px;background:#${t.panel}"></i><i style="left:70px;top:14px;right:14px;height:28px;background:#${t.panel};box-shadow:inset 0 0 0 1px #${t.accent}66"></i>
        <i style="left:70px;top:50px;width:40%;height:6px;background:#${t.accent};box-shadow:0 0 12px #${t.accent}"></i><i style="left:70px;top:64px;width:22%;height:6px;background:#${t.accent2}"></i></div>
        <div class="tn">${t.name}${t.name === s.theme.name ? '<span class="badge acc">Active</span>' : ''}</div></button>`).join('')}</div>
      <div class="grid g2 mt"><div class="card"><div class="card-h"><div><h3>Startup</h3></div></div>
        ${setRow('Start with Windows', 'Adds NEXUS to your startup folder', tog('winStartup', st.winStartup))}${setRow('Boot screen', 'The animated intro', tog('boot', st.boot))}${setRow('Boot sound', '', tog('bootSound', st.sound))}${setRow('Open the hub on start', '', tog('startHub', st.hub))}${setRow('Always start as admin', 'For per-app FPS', tog('alwaysAdmin', s.ov.alwaysAdmin))}</div>
      <div class="card"><div class="card-h"><div><h3>Hub</h3></div></div>
        ${setRow('Click sounds', 'Quiet click on buttons', tog('clicks', st.clicks))}
        <div class="row mt">${doBtn('Reload NEXUS', 'reload', '', 'refresh')}</div>
        <p class="dim mono" style="margin:16px 0 0;font-size:12px">NEXUS v${esc(s.v)} · ${s.admin ? 'admin' : 'user'} · web hub on port ${location.port}</p></div></div>`;
  }
};


/* NEXUS WORLD: interactive 3D system map */
let worldSelected='CORE', worldNodes=[], worldFrame=0, worldLoad=null, worldTheta=.72, worldPhi=1.12, worldRadius=13;
function worldEngine(){if(window.THREE)return Promise.resolve(window.THREE);if(worldLoad)return worldLoad;worldLoad=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';s.onload=()=>window.THREE?ok(window.THREE):no(Error('3D engine unavailable'));s.onerror=()=>no(Error('Could not load 3D engine. Check internet.'));document.head.appendChild(s);});return worldLoad;}
function worldSelect(id){
 worldSelected=id;const y=S?.sys||{},info={CORE:['NEXUS CORE','The central hub connecting your digital environment.','ONLINE'],CPU:[y.cpuName||'CPU','Processor · live utilization',(y.cpu??'—')+'%'],GPU:[y.gpuName||'GPU','Graphics processor · live utilization',(y.gpu??'—')+'%'],RAM:['SYSTEM MEMORY','Installed memory usage',(y.ram??'—')+'%'],STORAGE:['LOCAL STORAGE','Storage node · disk capacity integration can be added next.','CONNECTED'],NETWORK:['NETWORK','Connection and local services.','CONNECTED'],GAMES:['GAME SPACE','A home for installed games and game integrations.','READY'],MEDIA:['MEDIA SPACE','Your media and playback integrations.','READY']};
 const v=info[id]||info.CORE,el=$('#worldDetail');if(el)el.innerHTML='<div class="world-detail-kicker">SELECTED NODE</div><h3>'+esc(v[0])+'</h3><p>'+esc(v[1])+'</p><div class="world-detail-value">'+esc(v[2])+'</div>';
 document.querySelectorAll('[data-world-node]').forEach(b=>b.classList.toggle('on',b.dataset.worldNode===id));
 worldNodes.forEach(n=>{if(n.mesh?.material?.emissiveIntensity!==undefined)n.mesh.material.emissiveIntensity=n.id===id?1.2:.35;});
}
function worldInit(canvas){
 if(!canvas||canvas.dataset.ready)return;canvas.dataset.ready='1';
 worldEngine().then(T=>{if(!canvas.isConnected)return;
 const scene=new T.Scene();scene.background=new T.Color(0x080d14);scene.fog=new T.FogExp2(0x080d14,.034);
 const camera=new T.PerspectiveCamera(48,1,.1,100),renderer=new T.WebGLRenderer({canvas,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
 scene.add(new T.AmbientLight(0x8ba9c6,1.25));const l=new T.PointLight(0x5de5ff,65,30);l.position.set(3,7,5);scene.add(l);const a=new T.PointLight(0xffb45b,35,25);a.position.set(-6,1,-4);scene.add(a);
 const grid=new T.GridHelper(24,24,0x25445b,0x172b3b);grid.position.y=-2.25;scene.add(grid);
 const stars=[];for(let i=0;i<220;i++)stars.push((Math.random()-.5)*35,(Math.random()-.5)*22,(Math.random()-.5)*35);const sg=new T.BufferGeometry();sg.setAttribute('position',new T.Float32BufferAttribute(stars,3));scene.add(new T.Points(sg,new T.PointsMaterial({color:0x9bdfff,size:.035,transparent:true,opacity:.65})));
 const mat=(c,e=c)=>new T.MeshStandardMaterial({color:c,emissive:e,emissiveIntensity:.35,metalness:.6,roughness:.3}),core=new T.Group();scene.add(core);core.add(new T.Mesh(new T.BoxGeometry(2.4,3.8,1.55),mat(0x172534,0x16384a)));
 const face=new T.Mesh(new T.BoxGeometry(2.15,3.5,.06),mat(0x0b1520,0x102c3b));face.position.z=.81;core.add(face);
 const orb=new T.Mesh(new T.IcosahedronGeometry(.48,2),new T.MeshStandardMaterial({color:0x72eaff,emissive:0x1689b2,emissiveIntensity:1.6,metalness:.45,roughness:.2}));orb.position.set(0,.15,.9);core.add(orb);
 const ring=new T.Mesh(new T.TorusGeometry(.68,.045,12,72),new T.MeshBasicMaterial({color:0x64eaff}));ring.position.copy(orb.position);core.add(ring);
 const defs=[['CPU',[-4.1,1.4,0],new T.BoxGeometry(1.05,1.05,1.05),0x55dff2],['GPU',[4.1,.7,0],new T.BoxGeometry(1.9,.65,.9),0xffb45b],['RAM',[-3.1,-1.2,2.7],new T.BoxGeometry(.55,1.45,.35),0x70e8c1],['STORAGE',[3.25,-1.25,2.5],new T.BoxGeometry(1.1,.35,.85),0x83aaff],['NETWORK',[0,2.4,-3.6],new T.OctahedronGeometry(.72),0x6bbaff],['GAMES',[-4.5,-1.25,-2.8],new T.IcosahedronGeometry(.66,1),0xff8cae],['MEDIA',[4.5,1.9,-2.7],new T.DodecahedronGeometry(.62),0xc39aff]];
 worldNodes=[{id:'CORE',mesh:core}];const lineMat=new T.LineBasicMaterial({color:0x3c809c,transparent:true,opacity:.55});
 defs.forEach(([id,pos,geo,color])=>{const mesh=new T.Mesh(geo,mat(color));mesh.position.set(...pos);scene.add(mesh);scene.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(0,0,0),new T.Vector3(...pos)]),lineMat));worldNodes.push({id,mesh});});
 const ray=new T.Raycaster(),resize=()=>{if(!canvas.isConnected)return;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(canvas);resize();
 let drag=null;canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>2)drag.moved=true;worldTheta-=dx*.006;worldPhi=Math.max(.25,Math.min(2.7,worldPhi+dy*.006));drag.x=e.clientX;drag.y=e.clientY;});
 canvas.addEventListener('pointerup',e=>{if(!drag)return;const moved=drag.moved;drag=null;if(moved)return;const r=canvas.getBoundingClientRect(),p=new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(p,camera);const hits=ray.intersectObjects(worldNodes.map(n=>n.mesh),true);if(hits.length){let o=hits[0].object;while(o.parent&&!worldNodes.some(n=>n.mesh===o))o=o.parent;const n=worldNodes.find(n=>n.mesh===o);if(n)worldSelect(n.id);}});
 canvas.addEventListener('wheel',e=>{worldRadius=Math.max(8,Math.min(22,worldRadius+e.deltaY*.012));e.preventDefault();},{passive:false});
 const animate=()=>{if(!canvas.isConnected){cancelAnimationFrame(worldFrame);renderer.dispose();return;}worldFrame=requestAnimationFrame(animate);const t=performance.now()*.00035;core.rotation.y=t*.45;orb.rotation.y=-t;ring.rotation.z=t*.5;defs.forEach(([id],i)=>{worldNodes.find(x=>x.id===id).mesh.rotation.y=t*(i%2?-.4:.55);});const r=worldRadius;camera.position.set(Math.sin(worldTheta)*r,Math.cos(worldPhi)*r*.72,Math.cos(worldTheta)*r);camera.lookAt(0,0,0);renderer.render(scene,camera);};worldSelect(worldSelected);animate();
 }).catch(err=>{const e=canvas.parentElement.querySelector('.world-load-error');if(e)e.textContent=err.message;});
}
P.world={
 key:s=>JSON.stringify([s.sys?.cpuName,s.sys?.gpuName]),
 html(s){const y=s.sys||{},metric=(n,v)=>'<div class="world-metric"><span>'+n+'</span><b id="worldMetric'+n+'">'+esc(v??'—')+(n==='FPS'?'':'%')+'</b></div>';
 return head('NEXUS World','A live 3D map of your PC and the systems connected to it.')+'<div class="world-layout"><div class="world-viewport"><div class="world-viewport-top"><span>LOCAL SYSTEM / LIVE MODEL</span><span class="world-live"><i></i> ONLINE</span></div><canvas id="worldCanvas"></canvas><div class="world-load-error">Initializing 3D environment…</div><div class="world-hint">DRAG TO ORBIT · SCROLL TO ZOOM · SELECT A NODE</div></div><div class="world-side"><div class="card world-detail" id="worldDetail"><div class="world-detail-kicker">SELECTED NODE</div><h3>NEXUS CORE</h3><p>The central hub connecting your digital environment.</p><div class="world-detail-value">ONLINE</div></div><div class="card"><div class="card-h"><h3>System telemetry</h3><span class="badge acc">LIVE</span></div><div class="world-metrics">'+metric('CPU',y.cpu)+metric('GPU',y.gpu)+metric('RAM',y.ram)+metric('FPS',y.fps)+'</div></div><div class="card world-node-list"><div class="card-h"><h3>World nodes</h3></div>'+['CORE','CPU','GPU','RAM','STORAGE','NETWORK','GAMES','MEDIA'].map(id=>'<button data-world-node="'+id+'" class="world-node-btn'+(worldSelected===id?' on':'')+'"><i></i>'+id+'</button>').join('')+'</div></div></div>';},
 tick(s){const c=$('#worldCanvas');if(c)worldInit(c);const y=s.sys||{};[['CPU',y.cpu],['GPU',y.gpu],['RAM',y.ram],['FPS',y.fps]].forEach(([k,v])=>{const e=$('#worldMetric'+k);if(e)e.textContent=(v??'—')+(k==='FPS'?'':'%');});document.querySelectorAll('[data-world-node]').forEach(b=>{if(!b.dataset.bound){b.dataset.bound='1';b.addEventListener('click',()=>worldSelect(b.dataset.worldNode));}});}
};

/* ---------- gallery ---------- */
let galSel = null, galView = null;
const imgUrl = n => `/api/file?d=cap&f=${encodeURIComponent(n)}&t=${TOKEN}`;
P.gallery = {
  key: s => JSON.stringify([s.gal, galSel]),
  html(s) {
    const g = s.gal || { files: [], total: 0, filter: 'all', folder: '' };
    const sel = g.files.find(f => f.name === galSel);
    return head('Gallery', 'Your screenshots. Click to select, double-click for a big preview, right-click for more.',
      `<div class="row">${seg([['all', 'All'], ['today', 'Today'], ['fav', 'Favorites']], g.filter, '__gal')}${doBtn('Open folder', 'open_folder', '', 'folder', 'cap')}</div>`) +
    `<div class="grid g-main"><div class="card">${g.files.length ? `<div class="gal">${g.files.map(f => `<button class="gal-i${f.name === galSel ? ' on' : ''}" data-gal="${esc(f.name)}" title="${esc(f.name)}">
        <img loading="lazy" src="${imgUrl(f.name)}" alt="">${f.fav ? `<span class="gal-fav">★</span>` : ''}<span class="gal-cap">${esc(f.time.slice(5))}</span></button>`).join('')}</div>
        ${g.total > g.files.length ? `<p class="dim" style="margin:12px 0 0">Showing the newest ${g.files.length} of ${g.total}.</p>` : ''}` : `<div class="empty">No screenshots ${g.filter === 'all' ? 'yet' : 'here'}. Take one with ${esc(act('shot_region').pretty || 'the screenshot key')}.</div>`}</div>
      <div class="card glow" style="align-self:start;position:sticky;top:0">${sel ? `<img class="gal-big" src="${imgUrl(sel.name)}" data-galview="${esc(sel.name)}" alt="">
        <h3 style="margin:14px 0 2px;font:600 14px var(--mono);word-break:break-all">${esc(sel.name)}</h3><p class="dim mono" style="margin:0 0 14px;font-size:12px">${esc(sel.time)} · ${esc(sel.size)}</p>
        <div class="grid g2" style="gap:8px">${galBtn('Copy image', 'gal_copy', 'img')}${galBtn('Copy path', 'gal_path', 'text')}${galBtn('Pin on screen', 'gal_pin', 'pin')}${galBtn(sel.fav ? 'Unfavorite' : 'Favorite', 'gal_fav', 'check')}
        ${btn('Send to Discord', `data-cmd="do" data-name="dc_send" data-arg="${esc((typeof DCP !== 'undefined' && !DCP.enter ? '0' : '1') + '|' + (galSel || ''))}"`, '', 'send')}${galBtn('Show in folder', 'gal_show', 'folder')}${galBtn('Open', 'gal_open', 'ext')}${btn('Rename', 'data-galrename="1"', '', 'pen')}${btn('Delete', 'data-galdelete="1"', 'bad', 'trash')}</div>`
      : `<div class="empty">Select a screenshot to see it here.</div><p class="dim mono" style="font-size:12px;word-break:break-all;margin:14px 0 0">${g.total} shot${g.total === 1 ? '' : 's'} in ${esc(g.folder)}</p>`}</div></div>`;
  }
};
const galBtn = (l, name, icon) => btn(l, `data-cmd="do" data-name="${name}" data-arg="${esc(galSel || '')}"`, '', icon);

/* ---------- auto-sorter ---------- */
let junkSel = new Set();
P.sorter = {
  key: s => JSON.stringify([s.sort, [...junkSel]]),
  html(s) {
    const o = s.sort || { junk: [], log: [], deep: {} }, d = o.deep || {};
    const pct = d.pct;
    junkSel = new Set([...junkSel].filter(p => o.junk.some(j => j.path === p)));
    return head('Auto-Sorter', 'Sorts your Downloads into folders and finds junk you can delete.', bigSw(o.on, 'sorter', 'AUTO-SORT ON', 'AUTO-SORT OFF')) +
    `<div class="grid g3"><div class="card"><span class="lbl">Watching</span><p class="mono" style="word-break:break-all;margin:8px 0 12px">${esc(o.folder)}</p>
        <div class="row">${doBtn('Change', 'pick_folder', 'sm', 'folder', 'sort')}${doBtn('Sort now', 'sort_now', 'sm pri', 'sort')}</div></div>
      <div class="card">${setRow('Also sort the Desktop', '', sw(o.desktop, 'data-cmd="do" data-name="sort_desktop"'))}${setRow('Find junk', 'Old installers, temp and duplicate files', sw(o.junkOn, 'data-cmd="do" data-name="sort_junk"'))}</div>
      <div class="card"><span class="lbl">Last moved</span><div style="margin-top:8px">${o.log.length ? o.log.map(e => `<div class="set" style="padding:5px 0"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.name)}</span><span class="badge ${e.cat === 'DELETE ME' ? 'warn' : 'acc'}">${esc(e.cat)}</span></div>`).join('') : '<p class="dim" style="margin:0">Nothing moved yet this session.</p>'}</div></div></div>
    <div class="card glow mt"><div class="card-h"><div><h3>Deep scan</h3><p>Checks a whole folder or drive for junk, folders inside folders too. Windows system folders are always skipped.</p></div>
        <div class="row">${doBtn('Pick folder', 'deep_pick', 'sm', 'folder')}${o.deepBusy ? doBtn('Stop', 'deep_stop', 'sm bad', 'x') : doBtn('Deep scan', 'deep_scan', 'sm pri', 'play')}</div></div>
      <div class="row" style="justify-content:space-between;margin-bottom:8px"><span class="mono" style="font-size:12.5px">${esc(o.deepFolder)}</span><b class="mono acc">${pct < 0 ? '...' : (pct || 0) + '%'}</b></div>
      <div class="bar" style="height:10px"><i class="${pct < 0 ? 'indet' : ''}" style="width:${pct < 0 ? 30 : Math.max(0, pct || 0)}%"></i></div>
      <p class="mono" style="margin:10px 0 0;font-size:12.5px">${esc(d.l1 || '')}</p><p class="dim mono" style="margin:2px 0 0;font-size:11.5px;word-break:break-all">${esc(d.l2 || '')}</p></div>
    <div class="card mt"><div class="card-h"><div><h3>Recommended to delete</h3><p>${o.junkCount ? `<span class="warn-t">${o.junkCount} item${o.junkCount === 1 ? '' : 's'} (${esc(o.junkBytes)}) look like junk.</span>` : 'Nothing to delete right now.'}${junkSel.size ? ` · ${junkSel.size} selected` : ''}</p></div>
        <div class="row">${btn('Open selected', 'data-junk="junk_show"', 'sm', 'ext')}${btn('Keep selected', 'data-junk="junk_keep"', 'sm', 'check')}${btn('Keep all', 'data-junk="junk_keep" data-all="1"', 'sm')}${btn('Delete selected', 'data-junk="junk_delete"', 'sm bad', 'trash')}${btn('Delete all', 'data-junk="junk_delete" data-all="1"', 'sm bad')}</div></div>
      ${o.junk.length ? `<table class="tbl"><thead><tr><th style="width:34px"></th><th>Name</th><th>Why</th><th style="text-align:right">Size</th></tr></thead><tbody>
      ${o.junk.map(j => `<tr class="${junkSel.has(j.path) ? 'sel' : ''}" data-junkrow="${esc(j.path)}" style="cursor:pointer"><td><span class="cb${junkSel.has(j.path) ? ' on' : ''}"></span></td><td style="max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${j.dir ? ic('folder') + ' ' : ''}${esc(j.name)}</td><td class="dim">${esc(j.reason)}</td><td class="mono" style="text-align:right">${esc(j.size)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Clean. Nothing flagged.</div>'}</div>`;
  }
};

/* ---------- renamer ---------- */
P.renamer = {
  key: s => JSON.stringify(s.ren),
  html(s) {
    const r = s.ren || { plan: [] };
    return head('Bulk Renamer', 'Rename many files at once with a live preview. You can undo the last batch.',
      `<div class="row">${r.undo ? doBtn('Undo last', 'ren_undo', '', 'refresh') : ''}${btn('Rename ' + r.count + ' files', 'data-rengo="1"', 'pri', 'pen')}</div>`) +
    `<div class="grid g-main"><div class="card"><div class="card-h"><div><h3>Preview</h3><p>${r.count} file${r.count === 1 ? '' : 's'} match${r.bad ? ` · <span class="off-t">${r.bad} invalid name(s) will be skipped</span>` : ''}</p></div></div>
      ${r.plan.length ? `<table class="tbl"><thead><tr><th>Now</th><th>Becomes</th></tr></thead><tbody>${r.plan.map(p => `<tr><td class="dim" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.old)}</td><td class="${p.bad ? 'off-t' : 'acc'}" style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.bad ? '✕ invalid name' : esc(p.new)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No files match.</div>'}</div>
    <div class="card glow" style="align-self:start"><div class="field"><span class="lbl">Folder</span><div class="row" style="flex-wrap:nowrap"><span class="mono" style="font-size:12.5px;word-break:break-all;flex:1">${esc(r.folder)}</span>${doBtn('Change', 'ren_pick', 'sm', 'folder')}</div></div>
      <div class="field mt"><span class="lbl">Only files like</span><input class="inp mono" data-ren="filter" value="${esc(r.filter)}" placeholder="*.png  (empty = all)"></div>
      <div class="field mt"><span class="lbl">New name</span><input class="inp mono" data-ren="pattern" value="${esc(r.pattern)}" placeholder="{name}"><span class="dim" style="font-size:12px">{n} number · {name} old name · {date} file date · {folder} folder name</span></div>
      <div class="grid g2 mt"><div class="field"><span class="lbl">Start at</span><input class="inp mono" type="number" data-ren="start" value="${esc(r.start)}"></div><div class="field"><span class="lbl">Digits</span><input class="inp mono" type="number" min="1" max="9" data-ren="pad" value="${esc(r.pad)}"></div></div>
      <div class="field mt"><span class="lbl">Order</span>${seg([[0, 'By name'], [1, 'By date']], r.byDate, '__renorder')}</div></div></div>`;
  }
};

/* ---------- cleaner ---------- */
P.cleaner = {
  key: s => JSON.stringify(s.clean),
  html(s) {
    const c = s.clean || { items: [] };
    return head('Cleaner', 'Clears temp files, caches and the recycle bin. Scan first, then pick what goes.',
      `<div class="row">${c.busy ? doBtn('Stop', 'clean_stop', 'bad', 'x') : doBtn('Scan', 'clean_scan', '', 'refresh')}${btn('Clean selected', 'data-cleanrun="1"', 'pri', 'trash')}</div>`) +
    `<div class="grid g4"><div class="card stat glow"><span class="lbl">Selected to free</span><div class="val">${esc(c.total || '—')}</div><div class="sub">${c.scanned ? 'from the scan' : 'scan first'}</div></div>
      <div class="card" style="grid-column:span 3"><div class="row" style="justify-content:space-between;margin-bottom:8px"><span class="lbl">${c.busy ? 'Scanning' : 'Progress'}</span><b class="mono acc">${c.pct || 0}%</b></div><div class="bar" style="height:10px"><i style="width:${c.pct || 0}%"></i></div><p class="dim mono" style="margin:10px 0 0;font-size:12px">${esc(c.now || 'Press Scan to see how much space each item uses.')}</p></div></div>
    <div class="card mt"><table class="tbl"><thead><tr><th style="width:60px">Clean</th><th>What</th><th style="text-align:right">Size</th></tr></thead><tbody>
      ${c.items.map((it, i) => `<tr><td>${sw(it.sel, `data-cmd="do" data-name="clean_item" data-arg="${i + 1}"`)}</td><td>${esc(it.name)}</td><td class="mono ${it.bytes > 0 ? 'warn-t' : 'dim'}" style="text-align:right">${esc(it.info)}</td></tr>`).join('')}</tbody></table></div>`;
  }
};
/* ------------------------------------------------------------------ render */
function morph(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
  if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.nodeType !== 1) return;
  for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
  for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  if (a.tagName === 'CANVAS') return;
  if ((a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) {
    if (a !== document.activeElement && a.value !== b.value) a.value = b.value;
    if (a.tagName !== 'SELECT') return;
  }
  const ac = [...a.childNodes], bc = [...b.childNodes];
  for (let i = 0; i < bc.length; i++) { if (i < ac.length) morph(ac[i], bc[i]); else a.appendChild(bc[i]); }
  for (let i = bc.length; i < ac.length; i++) ac[i].remove();
  if (a.tagName === 'SELECT' && a !== document.activeElement) { const sel = b.querySelector('option[selected]'); if (sel) a.value = sel.value; }
}
let animDir = '';
function render(force) {
  if (!S) return;
  const p = P[page] || P.dashboard;
  const k = page + '|' + p.key(S);
  const m = $('#main');
  if (force || !m.firstElementChild) {
    m.innerHTML = `<div class="page-in ${animDir}">${p.html(S)}</div>`;
    lastKey = k;
  } else if (k !== lastKey) {
    const t = document.createElement('div');
    t.className = m.firstElementChild.className;
    t.innerHTML = p.html(S);
    morph(m.firstElementChild, t);
    lastKey = k;
  }
  if (p.tick) p.tick(S);
}

const ORDER = [];
NAV.forEach(g => g[1].forEach(x => ORDER.push(x[0])));
function go(id, push = true) {
  if (!P[id]) id = 'dashboard';
  if (id === page && $('#main').firstElementChild) return;
  animDir = ORDER.indexOf(id) < ORDER.indexOf(page) ? 'back' : '';
  page = id;
  if (push) history.pushState({ p: id }, '', '#' + id);
  document.querySelectorAll('.nav-i').forEach(b => b.classList.toggle('on', b.dataset.nav === id));
  moveInd();
  $('#main').scrollTop = 0;
  lastKey = '';
  render(true);
  cmd({ cmd: 'page', name: id });
}
function moveInd() {
  const b = $('.nav-i.on'), ind = $('#navInd');
  if (!b || !ind) { if (ind) ind.style.opacity = 0; return; }
  ind.style.transform = `translateY(${b.offsetTop}px)`;
  ind.style.height = b.offsetHeight + 'px';
  ind.style.opacity = 1;
}
window.addEventListener('popstate', e => { const id = (e.state && e.state.p) || location.hash.slice(1) || 'dashboard'; go(id, false); });
// mouse side buttons: back / forward like a browser
document.addEventListener('mouseup', e => {
  if (e.button === 3) { e.preventDefault(); history.back(); }
  else if (e.button === 4) { e.preventDefault(); history.forward(); }
});
document.addEventListener('mousedown', e => { if (e.button === 3 || e.button === 4) e.preventDefault(); });

/* ------------------------------------------------------------------ charts */
function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#0ff'; }
function sizeCanvas(cv) {
  const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  return [g, r.width, r.height];
}
function smoothPath(g, pts) {
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2;
    g.bezierCurveTo(mx, y0, mx, y1, x1, y1);
  }
}
function drawSpark(cv, a, colVar) {
  const [g, w, h] = sizeCanvas(cv);
  g.clearRect(0, 0, w, h);
  const v = a.filter(x => x >= 0).slice(-40);
  if (v.length < 2) return;
  const col = cssVar(colVar);
  const mx = Math.max(10, ...v) * 1.15, mn = 0;
  const pts = v.map((y, i) => [i * w / (v.length - 1), h - 4 - (y - mn) / (mx - mn) * (h - 10)]);
  g.beginPath(); smoothPath(g, pts); g.lineTo(w, h); g.lineTo(0, h); g.closePath();
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, col + '40'); gr.addColorStop(1, col + '00');
  g.fillStyle = gr; g.fill();
  g.beginPath(); smoothPath(g, pts); g.strokeStyle = col; g.lineWidth = 1.8; g.shadowColor = col; g.shadowBlur = 8; g.stroke(); g.shadowBlur = 0;
}
function drawChart(cv, a, colVar, unit) {
  const [g, w, h] = sizeCanvas(cv);
  g.clearRect(0, 0, w, h);
  const col = cssVar(colVar), line = cssVar('--line'), dim = cssVar('--dim');
  const padL = 44, padB = 22, padT = 8, cw = w - padL - 6, ch = h - padB - padT;
  const v = a.map(x => x < 0 ? 0 : x);
  let top = unit === '%' ? 100 : Math.max(20, Math.ceil(Math.max(...v, 1) * 1.25 / 10) * 10);
  g.font = '11px ' + cssVar('--mono'); g.fillStyle = dim; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const y = padT + ch - ch * i / 4;
    g.strokeStyle = line; g.lineWidth = 1; g.setLineDash([3, 4]);
    g.beginPath(); g.moveTo(padL, y); g.lineTo(w - 6, y); g.stroke(); g.setLineDash([]);
    g.fillText(Math.round(top * i / 4) + unit.trim(), padL - 8, y);
  }
  g.textAlign = 'center'; g.textBaseline = 'top';
  [[0, `-${HMAX}s`, 'left'], [.5, `-${HMAX / 2}s`, 'center'], [1, 'now', 'right']].forEach(([f, t, al]) => { g.textAlign = al; g.fillText(t, padL + cw * f, h - padB + 7); });
  if (v.length < 2) return;
  const step = cw / (HMAX - 1), off = HMAX - v.length;
  const pts = v.map((y, i) => [padL + (i + off) * step, padT + ch - Math.min(1, y / top) * ch]);
  g.beginPath(); smoothPath(g, pts); g.lineTo(pts[pts.length - 1][0], padT + ch); g.lineTo(pts[0][0], padT + ch); g.closePath();
  const gr = g.createLinearGradient(0, padT, 0, padT + ch); gr.addColorStop(0, col + '38'); gr.addColorStop(1, col + '02');
  g.fillStyle = gr; g.fill();
  g.beginPath(); smoothPath(g, pts); g.strokeStyle = col; g.lineWidth = 2.2; g.shadowColor = col; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
  const [lx, ly] = pts[pts.length - 1];
  g.beginPath(); g.arc(lx, ly, 4.5, 0, 7); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.fill(); g.shadowBlur = 0;
}

/* ------------------------------------------------------------------ custom dialogs (replace native browser prompt/confirm throughout NEXUS) */
function nxDialog({ title = 'NEXUS', message = '', value = '', placeholder = '', confirmText = 'Continue', cancelText = 'Cancel', mode = 'prompt' } = {}) {
  return new Promise(resolve => {
    document.getElementById('nxDialogOverlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'nxDialogOverlay';
    overlay.className = 'nx-dialog-overlay';
    const isPrompt = mode === 'prompt';
    overlay.innerHTML = `<section class="nx-dialog" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><p>${esc(message)}</p>${isPrompt ? `<input class="nx-dialog-input" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(placeholder)}">` : ''}<div class="nx-dialog-actions"><button type="button" class="nx-dialog-cancel">${esc(cancelText)}</button><button type="button" class="nx-dialog-confirm">${esc(confirmText)}</button></div></section>`;
    document.body.appendChild(overlay);
    const input = overlay.querySelector('input');
    if (input) input.value = value ?? '';
    const finish = result => { overlay.remove(); resolve(result); };
    overlay.querySelector('.nx-dialog-cancel').addEventListener('click', () => finish(isPrompt ? null : false));
    overlay.querySelector('.nx-dialog-confirm').addEventListener('click', () => finish(isPrompt ? input.value : true));
    overlay.addEventListener('click', e => { if (e.target === overlay) finish(isPrompt ? null : false); });
    overlay.addEventListener('keydown', e => { if (e.key === 'Escape') finish(isPrompt ? null : false); if (e.key === 'Enter') { e.preventDefault(); finish(isPrompt ? input.value : true); } });
    requestAnimationFrame(() => { (input || overlay.querySelector('.nx-dialog-confirm')).focus(); if (input) input.select(); });
  });
}
const nxPrompt = (message, value = '', title = 'NEXUS') => nxDialog({ title, message, value, placeholder: 'Type here…', mode: 'prompt' });
const nxConfirm = (message, title = 'Confirm') => nxDialog({ title, message, mode: 'confirm', confirmText: 'Confirm' });

const nxDialogStyle = document.createElement('style');
nxDialogStyle.textContent = `.nx-dialog-overlay{position:fixed;inset:0;z-index:20000;display:grid;place-items:center;padding:22px;background:rgba(0,0,0,.72);backdrop-filter:blur(7px)}.nx-dialog{width:min(440px,100%);box-sizing:border-box;padding:24px;background:#202020;color:#f5f5f5;border:1px solid #3a3a3a;border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.6)}.nx-dialog h3{margin:0 0 9px;font-size:19px;font-weight:800}.nx-dialog p{margin:0 0 17px;color:#b9b9b9;font-size:13px;line-height:1.55;white-space:pre-wrap}.nx-dialog-input{display:block;box-sizing:border-box;width:100%;height:44px;padding:0 12px;border:1px solid #555;border-radius:9px;background:#111;color:#fff;font:inherit;outline:none;user-select:text;-webkit-user-select:text}.nx-dialog-input:focus{border-color:#1ed760;box-shadow:0 0 0 2px #1ed76030}.nx-dialog-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:19px}.nx-dialog-actions button{min-width:88px;padding:9px 15px;border:0;border-radius:999px;font-weight:800;cursor:pointer}.nx-dialog-cancel{background:#383838;color:#fff}.nx-dialog-confirm{background:#1ed760;color:#071b0d}`;
document.head.appendChild(nxDialogStyle);


/* ------------------------------------------------------------------ events */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-win],[data-nav],[data-cmd],[data-tab],[data-pick-snip],[data-gal],[data-galview],[data-galrename],[data-galdelete],[data-junk],[data-junkrow],[data-rengo],[data-cleanrun],#snSave,#openPalette,.pal-i');
  if (!t) return;
  if (t.id === 'openPalette') return openPalette();
  if (t.dataset.win) return cmd({ cmd: 'do', name: t.dataset.win });
  if (t.classList.contains('pal-i')) return runPal(+t.dataset.i);
  if (t.dataset.nav) return go(t.dataset.nav);
  if (t.dataset.tab) { chartTab = t.dataset.tab; localStorage.setItem('nx_tab', chartTab); return render(false); }
  if (t.id === 'snSave') {
    const trig = $('#snTrig').value.trim(), text = $('#snText').value;
    selSnip = trig || selSnip;
    return cmd({ cmd: 'snip', op: 'save', trig, text, old: selSnip });
  }
  if ('pickSnip' in t.dataset && !e.target.closest('[data-cmd]')) { selSnip = t.dataset.pickSnip || null; return render(false); }
  const d = t.dataset;
  const was = t.classList.contains('on');
  optimistic(t);
  if (t.classList.contains('sw') || t.classList.contains('big-sw') || t.classList.contains('sys')) { sfx(was ? 'off' : 'on'); if (!was) burst(t); }
  else if (d.nav) sfx('nav');
  else sfx('click');
  if (d.gal !== undefined) {
    if (galSel === d.gal) return;
    galSel = d.gal; return render(false);
  }
  if (d.galview) return openLightbox(d.galview);
  if (d.galrename) { const n = await nxPrompt('New name (without extension):', (galSel || '').replace(/\.[^.]+$/, ''), 'Rename file'); if (n) cmd({ cmd: 'do', name: 'gal_rename', arg: galSel, value: n }); return; }
  if (d.galdelete) { if (await nxConfirm('Move ' + galSel + ' to the recycle bin?')) { cmd({ cmd: 'do', name: 'gal_delete', arg: galSel }); galSel = null; } return; }
  if (d.junkrow) { junkSel.has(d.junkrow) ? junkSel.delete(d.junkrow) : junkSel.add(d.junkrow); return render(false); }
  if (d.junk) {
    const all = d.all === '1', list = all ? ((S.sort && S.sort.junk) || []).map(j => j.path) : [...junkSel];
    if (!list.length && d.junk !== 'junk_show') return toast(all ? 'Nothing in the list' : 'Select rows first (click them)', true);
    if (d.junk === 'junk_delete' && !await nxConfirm(`Move ${list.length} item${list.length === 1 ? '' : 's'} to the recycle bin?`)) return;
    if (d.junk === 'junk_keep' && all && !await nxConfirm(`Keep all ${list.length}? They go back and won't be flagged again.`)) return;
    cmd({ cmd: 'do', name: d.junk, list: d.junk === 'junk_show' ? list.slice(-1) : list });
    if (d.junk !== 'junk_show') junkSel.clear();
    return;
  }
  if (d.rengo) { const r = S.ren || {}; if (r.count && await nxConfirm(`Rename ${r.count} files in ${r.folder}?`)) cmd({ cmd: 'do', name: 'ren_go' }); return; }
  if (d.cleanrun) { const c = S.clean || {}; if (!c.scanned) return toast('Scan first', true); if (await nxConfirm(`Permanently delete ${c.total} of selected files? Files in use are skipped.`)) cmd({ cmd: 'do', name: 'clean_run' }); return; }
  if (d.cmd === 'set' && d.name === '__gal') return cmd({ cmd: 'do', name: 'gal_filter', arg: d.value });
  if (d.cmd === 'set' && d.name === '__renorder') return cmd({ cmd: 'do', name: 'ren_opts', byDate: +d.value });
  if (!d.cmd) return;
  if (d.cmd === 'quit' && !await nxConfirm('Quit NEXUS completely? Hotkeys, overlay and wheel will stop.')) return;
  if (d.cmd === 'snip' && d.op === 'delete') { if (!await nxConfirm(`Delete snippet ${d.trig}?`)) return; if (selSnip === d.trig) selSnip = null; }
  const o = { cmd: d.cmd };
  ['name', 'id', 'op', 'trig', 'i', 'arg'].forEach(k => { if (d[k] !== undefined) o[k] = d[k]; });
  if (d.value !== undefined) o.value = d.value;
  cmd(o);
});
document.addEventListener('dblclick', e => { const g = e.target.closest('[data-gal]'); if (g) { galSel = g.dataset.gal; openLightbox(g.dataset.gal); } });
let renT = 0;
document.addEventListener('input', e => {
  const t = e.target.closest('[data-ren]');
  if (!t) return;
  clearTimeout(renT);
  renT = setTimeout(() => {
    const o = { cmd: 'do', name: 'ren_opts' };
    document.querySelectorAll('[data-ren]').forEach(x => o[x.dataset.ren] = x.type === 'number' ? (parseInt(x.value, 10) || 0) : x.value);
    cmd(o);
  }, 350);
});
document.addEventListener('change', e => {
  const t = e.target.closest('[data-set]');
  if (!t) return;
  cmd({ cmd: 'set', name: t.dataset.set, value: t.value });
  t.blur();
});

/* ------------------------------------------------------------------ palette */
let palItems = [], palSel = 0;
function palSource() {
  const out = [];
  NAV.forEach(([g, items]) => items.forEach(([id, name, icon]) => out.push({ t: name, k: 'PAGE', icon, run: () => go(id) })));
  if (S) {
    S.actions.forEach(a => out.push({ t: a.name, k: a.pretty && !a.pretty.startsWith('—') ? a.pretty : 'ACTION', icon: 'zap', run: () => cmd({ cmd: 'action', id: a.id }) }));
    S.themes.forEach(t => out.push({ t: 'Theme: ' + t.name, k: 'THEME', icon: 'palette', run: () => cmd({ cmd: 'set', name: 'theme', value: t.name }) }));
  }
  return out;
}
function openPalette() {
  $('#palette').classList.remove('hidden');
  const i = $('#palInput'); i.value = ''; i.focus(); fillPal();
}
function closePalette() { $('#palette').classList.add('hidden'); }
function fillPal() {
  const q = $('#palInput').value.toLowerCase().trim();
  palItems = palSource().filter(x => !q || x.t.toLowerCase().includes(q) || x.k.toLowerCase().includes(q)).slice(0, 40);
  palSel = 0; drawPal();
}
function drawPal() {
  $('#palList').innerHTML = palItems.map((x, i) => `<button class="pal-i${i === palSel ? ' on' : ''}" data-i="${i}">${ic(x.icon)}<span>${esc(x.t)}</span><em>${esc(x.k)}</em></button>`).join('') || '<div class="empty" style="margin:8px">Nothing matches.</div>';
  const on = $('.pal-i.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
function runPal(i) { const x = palItems[i]; closePalette(); if (x) x.run(); }
$('#palInput').addEventListener('input', fillPal);
$('#palette').addEventListener('mousedown', e => { if (e.target.id === 'palette') closePalette(); });
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if ($('#palette').classList.contains('hidden')) return;
  if (e.key === 'Escape') closePalette();
  else if (e.key === 'ArrowDown') { palSel = Math.min(palItems.length - 1, palSel + 1); drawPal(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { palSel = Math.max(0, palSel - 1); drawPal(); e.preventDefault(); }
  else if (e.key === 'Enter') runPal(palSel);
});

// flip the control right away; NEXUS's answer confirms it a moment later
function optimistic(t) {
  if (t.classList.contains('sw')) t.classList.toggle('on');
  else if (t.classList.contains('big-sw')) {
    const on = !t.classList.contains('on');
    t.classList.toggle('on', on); t.classList.toggle('off', !on);
    const txt = [...t.childNodes].find(n => n.nodeType === 3);
    if (txt) txt.nodeValue = on ? txt.nodeValue.replace(/OFF$/, 'ON') : txt.nodeValue.replace(/ON$/, 'OFF');
  } else if (t.parentElement && t.parentElement.classList.contains('seg')) {
    t.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t));
  } else if (t.classList.contains('sys')) t.classList.toggle('on');
  else if (t.classList.contains('cb')) t.classList.toggle('on');
}

// drag the window by the top bar / logo (the Windows title bar is hidden)
document.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  const zone = e.target.closest('#top, .brand');
  if (!zone || e.target.closest('button,input,a,.pill,.live')) return;
  if (e.detail === 2) return cmd({ cmd: 'do', name: 'win_max' });
  cmd({ cmd: 'win_drag' });
});
window.addEventListener('resize', moveInd);

function toast(msg, bad) {
  const d = document.createElement('div');
  d.className = 'toast' + (bad ? ' bad' : '');
  d.textContent = msg;
  $('#toasts').appendChild(d);
  setTimeout(() => d.remove(), 3200);
}

window.addEventListener('resize', () => render(false));

document.addEventListener('contextmenu', e => {
  if (e.target.closest('input,textarea')) return;
  e.preventDefault();
  const g = e.target.closest('[data-gal]');
  if (g) { galSel = g.dataset.gal; render(false); openMenu(e.clientX, e.clientY); }
});
function openMenu(x, y) {
  closeMenu();
  const f = ((S.gal && S.gal.files) || []).find(f => f.name === galSel) || {};
  const items = [['Big preview', () => openLightbox(galSel), 'eye'], ['Copy image', 'gal_copy', 'img'], ['Copy path', 'gal_path', 'text'], null, ['Pin on screen', 'gal_pin', 'pin'], [f.fav ? 'Unfavorite' : 'Favorite', 'gal_fav', 'check'],
    ['Rename...', () => $('[data-galrename]') && $('[data-galrename]').click(), 'pen'], null, ['Show in folder', 'gal_show', 'folder'], ['Open in default app', 'gal_open', 'ext'], null, ['Delete', () => $('[data-galdelete]') && $('[data-galdelete]').click(), 'trash']];
  const m = document.createElement('div');
  m.id = 'ctx';
  m.innerHTML = items.map((it, i) => it ? `<button data-mi="${i}">${ic(it[2])}${it[0]}</button>` : '<hr>').join('');
  document.body.appendChild(m);
  m.style.left = Math.min(x, innerWidth - 220) + 'px'; m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + 'px';
  m.addEventListener('click', ev => { const b = ev.target.closest('[data-mi]'); if (!b) return; const it = items[+b.dataset.mi]; closeMenu(); typeof it[1] === 'function' ? it[1]() : cmd({ cmd: 'do', name: it[1], arg: galSel }); ev.stopPropagation(); });
}
function closeMenu() { const m = $('#ctx'); if (m) m.remove(); }
document.addEventListener('mousedown', e => { if (!e.target.closest('#ctx')) closeMenu(); });
function openLightbox(name) {
  const files = ((S.gal && S.gal.files) || []);
  let i = files.findIndex(f => f.name === name);
  if (i < 0) return;
  const lb = document.createElement('div');
  lb.id = 'lb';
  const show = () => { lb.innerHTML = `<img src="${imgUrl(files[i].name)}"><div class="lb-bar"><span class="mono">${esc(files[i].name)} · ${esc(files[i].time)}</span><span class="dim">← → browse · Esc close</span></div>`; galSel = files[i].name; };
  show();
  document.body.appendChild(lb);
  const key = ev => { if (ev.key === 'Escape') close(); else if (ev.key === 'ArrowRight') { i = Math.min(files.length - 1, i + 1); show(); } else if (ev.key === 'ArrowLeft') { i = Math.max(0, i - 1); show(); } };
  const close = () => { lb.remove(); document.removeEventListener('keydown', key); render(false); };
  lb.addEventListener('click', close);
  document.addEventListener('keydown', key);
}

buildNav();
if (!TOKEN) { $('#conn').classList.remove('hidden'); $('#connMsg').textContent = 'Open the hub from NEXUS (the link needs its key)'; }

/* ------------------------------------------------------------------ sound effects (made on the fly, no files) */
let AC = null;
function sfxOn() { return !S || !S.start || S.start.clicks; }
function tone(freq, dur, type = 'sine', vol = .06, slide = 0, delay = 0) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    f.type = 'lowpass'; f.frequency.value = 4200;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + .02);
  } catch (e) {}
}
const SFX = {
  click: () => tone(1900, .045, 'triangle', .035, -900),
  on: () => { tone(620, .07, 'sine', .05, 260); tone(980, .09, 'sine', .04, 240, .05); },
  off: () => { tone(760, .07, 'sine', .045, -260); tone(480, .09, 'sine', .035, -160, .05); },
  nav: () => tone(1250, .05, 'sine', .025, 500),
  hover: () => tone(2600, .018, 'sine', .008),
  err: () => { tone(220, .12, 'square', .03, -60); tone(180, .14, 'square', .025, -40, .09); },
  boot: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, .5, 'sine', .04, 0, i * .09)); tone(1568, .7, 'triangle', .02, 0, .42); },
};
function sfx(n) { if (sfxOn() && SFX[n]) SFX[n](); }

/* ------------------------------------------------------------------ visual effects */
document.addEventListener('pointerdown', e => {
  const t = e.target.closest('.btn,.sys,.launch,.qa button,.seg button,.tabs button,.nav-i,.theme,.pal-i,.winbtns button,.pill,.big-sw');
  if (!t || e.button !== 0) return;
  const r = t.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
  const sp = document.createElement('span');
  sp.className = 'ripple';
  sp.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  if (getComputedStyle(t).position === 'static') t.style.position = 'relative';
  t.style.overflow = t.classList.contains('nav-i') ? 'hidden' : t.style.overflow || 'hidden';
  t.appendChild(sp);
  setTimeout(() => sp.remove(), 650);
}, true);
function burst(el) {
  if (!el) return;
  el.classList.remove('burst'); void el.offsetWidth; el.classList.add('burst');
  setTimeout(() => el.classList.remove('burst'), 700);
}
let lastHover = null;
document.addEventListener('mouseover', e => {
  const t = e.target.closest('.nav-i,.btn,.sys,.launch,.qa button');
  if (t && t !== lastHover) { lastHover = t; sfx('hover'); }
  if (!t) lastHover = null;
});

/* numbers glide to their new value instead of jumping */
const shownVals = {};
function tweenNum(el, key, to, unit) {
  if (!el) return;
  const from = shownVals[key] ?? to, t0 = performance.now();
  shownVals[key] = to;
  if (from === to) { el.innerHTML = Math.round(to) + `<small>${unit}</small>`; return; }
  const step = now => {
    const p = Math.min(1, (now - t0) / 550), e = 1 - Math.pow(1 - p, 3);
    el.innerHTML = Math.round(from + (to - from) * e) + `<small>${unit}</small>`;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ------------------------------------------------------------------ logo (follows the theme colors) */
function logoSvg(size = 36) {
  const id = 'lg' + size;
  return `<svg class="nx-logo" viewBox="0 0 64 64" style="width:${size}px;height:${size}px"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent2)"/></linearGradient></defs>
    <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#${id})"/>
    <g stroke="var(--bg)" stroke-width="3.5" stroke-linecap="round"><path d="M32 32 18 20M32 32l14-12M32 32v15"/></g>
    <g fill="var(--bg)"><circle cx="18" cy="20" r="5"/><circle cx="46" cy="20" r="5"/><circle cx="32" cy="47" r="5"/><circle cx="32" cy="32" r="6.5"/></g></svg>`;
}

/* ------------------------------------------------------------------ boot animation (plays inside the hub) */
function bootSplash() {
  const d = document.createElement('div');
  d.id = 'boot';
  d.innerHTML = `<div class="boot-glow"></div><div class="boot-box"><div class="boot-logo">${logoSvg(96)}</div>
    <div class="boot-word">${'NEXUS'.split('').map((c, i) => `<span style="animation-delay:${.35 + i * .07}s">${c}</span>`).join('')}</div>
    <div class="boot-sub">CONTROL HUB</div>
    <div class="boot-list"></div><div class="boot-bar"><i></i></div></div>`;
  document.body.appendChild(d);
  sfx('boot');
  const items = () => {
    const st = (S && S.st) || {}, keys = S ? S.actions.filter(a => a.on && a.pretty && !a.pretty.startsWith('—')).length : 0;
    return [['Core', 'online'], ['Theme', S ? S.theme.name : '...'], ['Keybinds', keys + ' active'], ['Snippets', (st.snipCount ?? 0) + ' loaded'],
      ['Overlay', st.overlay ? 'on' : 'standby'], ['Steering wheel', st.wheel ? 'on' : 'ready'], ['Sessions', st.sessOn ? 'recording' : 'off'], ['Auto-sorter', st.sort ? 'watching' : 'standby']];
  };
  const list = d.querySelector('.boot-list'), bar = d.querySelector('.boot-bar i');
  let i = 0;
  const tick = setInterval(() => {
    const it = items();
    if (i < it.length) {
      list.insertAdjacentHTML('beforeend', `<div class="bl"><b>✓</b><span>${it[i][0]}</span><em>${esc(it[i][1])}</em></div>`);
      tone(1400 + i * 90, .035, 'sine', .02);
      i++;
      bar.style.width = (i / it.length * 100) + '%';
    } else {
      clearInterval(tick);
      setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 600); if (S && S.start && !S.start.hub) cmd({ cmd: 'do', name: 'hub_hide' }); }, 450);
    }
  }, 150);
}

function syncFullscreenEdge() {
  const nativeFullscreen = !!document.fullscreenElement || !!(window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches);
  const f11Fullscreen = window.outerWidth >= screen.width - 2 && window.outerHeight >= screen.height - 2;
  document.body.classList.toggle('nx-fullscreen', nativeFullscreen || f11Fullscreen);
}
window.addEventListener('resize', syncFullscreenEdge);
document.addEventListener('fullscreenchange', syncFullscreenEdge);
window.addEventListener('keydown', e => { if (e.key === 'F11') setTimeout(syncFullscreenEdge, 180); });
syncFullscreenEdge();

history.replaceState({ p: page }, '', '#' + page);
$('.logo').innerHTML = logoSvg(36);
if (new URLSearchParams(location.search).get('boot')) { bootSplash(); const u = new URL(location.href); u.searchParams.delete('boot'); history.replaceState({ p: page }, '', u.pathname + '?t=' + TOKEN + '#' + page); }
pollLoop();
setInterval(() => { if (S && P[page] && P[page].tick) P[page].tick(S); }, 1000);

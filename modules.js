/* NEXUS modules: JJS Companion (characters, combo notebook, training) + Minecraft resource calculator */
'use strict';

/* ------------------------------------------------------------------ plumbing */
Object.assign(IC, {
  sword: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6M16 16l4 4M19 21l2-2"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6M19 5l1.5-1.5"/>',
  cube: '<path d="m21 16-9 5-9-5V8l9-5 9 5z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3-6.2 3.3 1.2-6.8-5-4.9 6.9-1z"/>',
  up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/>',
  fire: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-4 5-4 7-1-1-2-2-2-4-2 2-3 5-3 9 0 4 3 7 7 7z"/>',
});
NAV.splice(4, 0, ['JJS COMPANION', [['jjs', 'Characters', 'sword'], ['combos', 'Combo Notebook', 'book'], ['train', 'Training', 'timer']]],
  ['MINECRAFT', [['mc', 'Resource Calculator', 'cube']]]);
ORDER.length = 0;
NAV.forEach(g => g[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; }));

const X = {};          // click actions (data-x)
let MV = 0;            // bump to re-render module pages
const refresh = () => { MV++; lastKey = ''; render(false); };
async function getJ(url) { const r = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + TOKEN, { headers: { 'X-Nexus-Token': TOKEN } }); if (!r.ok) throw new Error(r.status); return r.json(); }
async function postJ(url, body, options = {}) { const r = await fetch(url, { method: 'POST', headers: { 'X-Nexus-Token': TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: options.signal }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status); return r.json(); }
const store = { get: n => getJ('/api/store/' + n), put: (n, o) => postJ('/api/store/' + n, o) };
const uid = () => Math.random().toString(36).slice(2, 10);
const xb = (label, x, attrs = '', cls = '', icon = '') => `<button class="btn ${cls}" data-x="${x}" ${attrs}>${icon ? ic(icon) : ''}${label}</button>`;
const xseg = (opts, cur, x) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-x="${x}" data-v="${esc(v)}">${l}</button>`).join('')}</div>`;
function media(url, cls = '') {
  if (!url) return '';
  const u = String(url).trim();
  const yt = u.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return `<iframe class="${cls} media" src="https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
  if (/\.(mp4|webm)(\?|$)/i.test(u)) return `<video class="${cls} media" src="${esc(u)}" autoplay loop muted playsinline></video>`;
  return `<img class="${cls} media" src="${esc(u)}${u.startsWith('/media/') ? '' : ''}" loading="lazy" alt="" onerror="this.style.visibility='hidden'">`;
}
document.addEventListener('click', e => {
  // Library selection checkboxes live inside clickable title rows; let the checkbox
  // handle its own click/change instead of triggering the row's edit action.
  if (e.target.closest('.md-select')) return;
  const t = e.target.closest('[data-x]');
  if (!t || !X[t.dataset.x]) return;
  e.preventDefault();
  if (!t.classList.contains('sw')) sfx('click');
  X[t.dataset.x](t, e);
});
document.addEventListener('input', e => { const t = e.target.closest('[data-xi]'); if (t && X[t.dataset.xi]) X[t.dataset.xi](t, e); });
document.addEventListener('change', e => { const t = e.target.closest('[data-xc]'); if (t && X[t.dataset.xc]) X[t.dataset.xc](t, e); });
async function upload(file) {
  const r = await fetch('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'X-Nexus-Token': TOKEN }, body: file });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'upload failed');
  return j.url;
}
function pickFile(cb) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = 'image/*,video/mp4,video/webm';
  i.onchange = async () => { if (i.files[0]) { try { cb(await upload(i.files[0])); } catch (err) { toast(err.message, true); } } };
  i.click();
}

/* ================================================================== JJS */
const J = { db: null, edits: {}, combos: [], training: { sessions: [] }, loaded: false, q: '', filter: 'all', char: null, set: 'base', editMove: null, editChar: false };
async function jjsLoad(force) {
  if (J.loaded && !force) return;
  J.loaded = true;
  try {
    const [db, edits, combos, tr] = await Promise.all([getJ('/api/jjs/db'), store.get('jjs_edits'), store.get('jjs_combos'), store.get('jjs_training')]);
    J.db = db; J.edits = edits || {}; J.combos = combos || []; J.training = tr || { sessions: [] };
  } catch (e) { toast('Could not load JJS data: ' + e.message, true); J.loaded = false; }
  refresh();
}
const jChar = id => J.db && J.db.characters.find(c => c.id === id);
const STD_INPUTS = ['M1', 'M1 x3', 'M1 x4', 'Uppercut', 'Downslam', 'Front Dash', 'Side Dash', 'Back Dash', 'Jump', 'Block', 'Feint', 'Special (R)', 'Awakening (G)', 'Move 1', 'Move 2', 'Move 3', 'Move 4'];
const statusBadge = s => `<span class="badge ${s === 'Full' ? 'ok' : s === 'Base-only' ? 'acc' : s === 'Early Access' ? 'warn' : 'dim'}"><i></i>${esc(s)}</span>`;
const propTags = p => String(p || '').split(/[;·]|,(?![^(]*\))/).map(x => x.trim()).filter(Boolean).map(x => `<span class="tag-p${/unblockable|i-frames|uninterruptible/i.test(x) ? ' hi' : ''}">${esc(x)}</span>`).join('');
async function saveEdits() { await store.put('jjs_edits', J.edits); }
async function saveCombos() { await store.put('jjs_combos', J.combos); }
async function saveTraining() { await store.put('jjs_training', J.training); }

P.jjs = {
  key: () => 'jjs' + MV,
  html() {
    jjsLoad();
    if (!J.db) return head('JJS Characters', 'Loading the move database...') + '<div class="empty">Loading...</div>';
    if (J.char && jChar(J.char)) return jjsCharPage(jChar(J.char));
    const q = J.q.toLowerCase().trim();
    const chars = J.db.characters.filter(c => J.filter === 'all' || (J.filter === 'full' ? c.status === 'Full' : J.filter === 'base' ? c.status === 'Base-only' : !['Full', 'Base-only'].includes(c.status)));
    const hits = [];
    if (q) J.db.characters.forEach(c => c.moves.forEach(m => { const hay = [m.name, m.slot, m.props, m.dmg, c.name, m.set].join(' ').toLowerCase(); if (q.split(/\s+/).every(w => hay.includes(w))) hits.push([c, m]); }));
    const shown = q ? chars.filter(c => (c.name + ' ' + c.basedOn + ' ' + (c.special && c.special.name) + ' ' + (c.awakening && c.awakening.name)).toLowerCase().includes(q) || hits.some(h => h[0] === c)) : chars;
    return head('JJS Characters', `Every Jujutsu Shenanigans character and moveset. ${J.db.characters.length} characters · ${J.db.characters.reduce((a, c) => a + c.moves.length, 0)} moves.`,
      `<div class="row"><input class="inp" style="width:280px" placeholder="Search character, move, input, property..." data-xi="jq" value="${esc(J.q)}">${xseg([['all', 'All'], ['full', 'Full'], ['base', 'Base-only'], ['other', 'Other']], J.filter, 'jfilter')}</div>`) +
      `<div class="src-note">${ic('link')} Data: <a href="https://jujutsu-shenanigans.fandom.com/wiki/Characters" target="_blank">Jujutsu Shenanigans Wiki</a> (CC BY-SA 3.0) via rblxguide.com · wiki read ${esc(J.db.wikiRead)} · community data, not tested in-game. Edit anything that's outdated.</div>
      ${q && hits.length ? `<div class="card mt"><div class="card-h"><div><h3>Moves matching "${esc(J.q)}"</h3><p>${hits.length} found</p></div></div><table class="tbl"><thead><tr><th>Character</th><th>Slot</th><th>Move</th><th>Damage</th><th>Cooldown</th></tr></thead><tbody>
        ${hits.slice(0, 60).map(([c, m]) => `<tr style="cursor:pointer" data-x="jopen" data-id="${c.id}"><td>${esc(c.name)}</td><td>${keycap(m.slot)}</td><td><b>${esc(m.name)}</b> <span class="dim" style="font-size:11px">${m.set === 'awakened' ? 'AWAKENED' : ''}</span></td><td class="mono">${esc(m.dmg)}</td><td class="mono dim">${esc(m.cd)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="char-grid mt">${shown.map(c => `<button class="char-card" data-x="jopen" data-id="${c.id}">
        <div class="cc-img"><img src="${esc(c.image)}" loading="lazy" alt="" onerror="this.style.opacity=0"><span class="cc-hp">${esc(String(c.hp))} HP</span></div>
        <div class="cc-b"><b>${esc(c.name)}</b><span>${esc(c.basedOn)}</span><div class="row" style="gap:6px;margin-top:8px">${statusBadge(c.status)}<span class="badge dim">${c.moves.length} moves</span>${J.combos.some(x => x.charId === c.id) ? `<span class="badge acc">${J.combos.filter(x => x.charId === c.id).length} combos</span>` : ''}</div></div></button>`).join('') || '<div class="empty">No characters match.</div>'}</div>`;
  }
};
X.jq = t => { J.q = t.value; clearTimeout(X._jt); X._jt = setTimeout(refresh, 120); };
X.jfilter = t => { J.filter = t.dataset.v; refresh(); };
X.jopen = t => { J.char = t.dataset.id; J.set = 'base'; J.editMove = null; J.editChar = false; $('#main').scrollTop = 0; animDir = ''; lastKey = ''; render(true); };
X.jback = () => { J.char = null; animDir = 'back'; lastKey = ''; render(true); };
X.jset = t => { J.set = t.dataset.v; refresh(); };

function jjsCharPage(c) {
  const moves = c.moves.filter(m => m.set === J.set);
  const mine = J.combos.filter(x => x.charId === c.id);
  const em = J.editMove;
  return `<div class="page-h"><div class="row" style="gap:14px">${xb('', 'jback', 'title="Back"', 'sm', 'up')}<div><h1>${esc(c.name)}${c.edited ? ' <span class="badge warn">edited</span>' : ''}</h1><p>${esc(c.basedOn)} · added ${esc(c.added || '?')}</p></div></div>
    <div class="acts">${xb('Edit character', 'jeditchar', '', '', 'pen')}${xb('New combo', 'cnew', `data-char="${c.id}"`, 'pri', 'plus')}</div></div>
  <div class="char-hero card glow"><div class="ch-img"><img src="${esc(c.image)}" alt="" onerror="this.style.opacity=0"></div>
    <div class="ch-info"><div class="row">${statusBadge(c.status)}<span class="badge acc">${esc(String(c.hp))} HP</span><span class="badge dim">${c.moves.length} moves</span></div>
      <div class="grid g2 mt" style="gap:12px">
        <div class="mini"><span class="lbl">Special · R</span><b>${esc(c.special ? c.special.name : '?')}</b><em>${esc(c.special && c.special.cd || '')}</em><p>${esc(c.special ? c.special.desc : '')}</p></div>
        <div class="mini"><span class="lbl">Awakening · G</span><b>${esc(c.awakening ? c.awakening.name : 'None')}</b><p>${esc(c.awakening ? c.awakening.desc : '')}</p></div></div>
      <p class="src-note" style="margin:12px 0 0">${ic('link')} <a href="${esc(c.source)}" target="_blank">Wiki page</a> · <a href="${esc(c.via || '')}" target="_blank">rblxguide</a> · read ${esc(c.wikiRead || '?')} · ${c.edited ? 'includes your edits' : 'community data, untested'}</p></div></div>
  ${J.editChar ? jjsCharEditor(c) : ''}
  <div class="card mt"><div class="card-h"><div><h3>Moveset</h3><p>Click a move to edit it. Changes are saved on your PC.</p></div><div class="row">${xseg([['base', 'Base'], ['awakened', 'Awakened']], J.set, 'jset')}${xb('Add move', 'jaddmove', '', 'sm', 'plus')}</div></div>
    <div class="moves">${moves.map(m => { const i = c.moves.indexOf(m); return em === i ? jjsMoveEditor(c, m, i) : `<div class="move" data-x="jeditmove" data-i="${i}">
      <div class="mv-slot">${esc(m.slot || '·')}</div><div class="mv-main"><b>${esc(m.name)}</b><div class="mv-tags">${propTags(m.props)}</div>${m.media ? `<div class="mv-media">${media(m.media)}</div>` : ''}${m.note ? `<p class="dim" style="margin:6px 0 0">${esc(m.note)}</p>` : ''}</div>
      <div class="mv-num"><span class="lbl">Damage</span><b>${esc(m.dmg || '-')}</b></div><div class="mv-num"><span class="lbl">Cooldown</span><b>${esc(m.cd || '-')}</b></div></div>`; }).join('') || '<div class="empty">No moves listed for this set.</div>'}
    ${em === 'new' ? jjsMoveEditor(c, { set: J.set, slot: '', name: '', dmg: '', cd: '', props: '' }, 'new') : ''}</div></div>
  <div class="grid g2 mt"><div class="card"><div class="card-h"><div><h3>Community combos</h3><p>From the wiki · untested</p></div></div>
    ${c.combos.length ? c.combos.map((k, i) => `<div class="combo-mini"><div class="row" style="justify-content:space-between"><b>${esc(k.label)} · <span class="acc">${esc(k.dmg)} dmg</span></b>${xb('Save to notebook', 'jsavecombo', `data-i="${i}"`, 'sm', 'book')}</div><div class="steps-inline">${k.steps.map(s => `<span>${esc(s)}</span>`).join('<i>›</i>')}</div></div>`).join('') : '<div class="empty">The wiki lists no combos for this character yet. Make your own in the notebook.</div>'}</div>
  <div class="grid" style="align-content:start">${c.passives && c.passives.length ? `<div class="card"><h3 style="margin:0 0 10px">Passives</h3><ul class="help">${c.passives.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
    <div class="card"><div class="grid g2"><div><span class="lbl ok-t">Pros</span><ul class="help mt">${(c.pros || []).map(p => `<li>${esc(p)}</li>`).join('') || '<li>-</li>'}</ul></div><div><span class="lbl off-t">Cons</span><ul class="help mt">${(c.cons || []).map(p => `<li>${esc(p)}</li>`).join('') || '<li>-</li>'}</ul></div></div></div>
    <div class="card"><div class="card-h"><div><h3>Your combos</h3><p>${mine.length} saved</p></div>${xb('Open notebook', 'cgo', `data-char="${c.id}"`, 'sm', 'book')}</div>${mine.slice(0, 5).map(k => `<div class="set" style="padding:8px 0;cursor:pointer" data-x="copen" data-id="${k.id}"><span>${k.fav ? '★ ' : ''}${esc(k.name)}</span><span class="badge ${k.status === 'mastered' ? 'ok' : k.status === 'learned' ? 'acc' : 'dim'}">${esc(k.status || 'practicing')}</span></div>`).join('') || '<p class="dim" style="margin:0">None yet.</p>'}</div></div></div>`;
}
function jjsMoveEditor(c, m, i) {
  return `<div class="move editing" data-mi="${i}"><div class="grid g4" style="gap:10px;width:100%">
    <div class="field"><span class="lbl">Slot / input</span><input class="inp mono" data-f="slot" value="${esc(m.slot)}"></div>
    <div class="field" style="grid-column:span 3"><span class="lbl">Move name</span><input class="inp" data-f="name" value="${esc(m.name)}"></div>
    <div class="field" style="grid-column:span 2"><span class="lbl">Damage</span><input class="inp mono" data-f="dmg" value="${esc(m.dmg)}"></div>
    <div class="field" style="grid-column:span 2"><span class="lbl">Cooldown</span><input class="inp mono" data-f="cd" value="${esc(m.cd)}"></div>
    <div class="field" style="grid-column:span 4"><span class="lbl">Properties (separate with ;)</span><input class="inp" data-f="props" value="${esc(m.props)}"></div>
    <div class="field" style="grid-column:span 4"><span class="lbl">Tips / notes</span><input class="inp" data-f="note" value="${esc(m.note || '')}"></div>
    <div class="field" style="grid-column:span 4"><span class="lbl">Image / GIF / video / YouTube link</span><div class="row" style="flex-wrap:nowrap"><input class="inp" style="flex:1" data-f="media" value="${esc(m.media || '')}" placeholder="https://... or upload">${xb('Upload', 'jmoveup', '', 'sm', 'upload')}</div></div></div>
    <div class="row mt" style="width:100%">${xb('Save', 'jmovesave', `data-i="${i}"`, 'pri sm', 'check')}${xb('Cancel', 'jmovecancel', '', 'sm')}${i !== 'new' ? xb('Delete move', 'jmovedel', `data-i="${i}"`, 'sm bad', 'trash') : ''}</div></div>`;
}
function jjsCharEditor(c) {
  return `<div class="card mt glow" id="charEd"><div class="card-h"><div><h3>Edit character</h3><p>Saved as your own correction on top of the wiki data.</p></div></div><div class="grid g4" style="gap:10px">
    <div class="field"><span class="lbl">HP</span><input class="inp mono" data-c="hp" value="${esc(String(c.hp))}"></div>
    <div class="field"><span class="lbl">Status</span><input class="inp" data-c="status" value="${esc(c.status)}"></div>
    <div class="field" style="grid-column:span 2"><span class="lbl">Image URL</span><input class="inp" data-c="image" value="${esc(c.image)}"></div>
    <div class="field"><span class="lbl">Special name</span><input class="inp" data-c="special.name" value="${esc(c.special && c.special.name || '')}"></div>
    <div class="field"><span class="lbl">Special cooldown</span><input class="inp" data-c="special.cd" value="${esc(c.special && c.special.cd || '')}"></div>
    <div class="field" style="grid-column:span 2"><span class="lbl">Special description</span><input class="inp" data-c="special.desc" value="${esc(c.special && c.special.desc || '')}"></div>
    <div class="field"><span class="lbl">Awakening name</span><input class="inp" data-c="awakening.name" value="${esc(c.awakening && c.awakening.name || '')}"></div>
    <div class="field" style="grid-column:span 3"><span class="lbl">Awakening description</span><input class="inp" data-c="awakening.desc" value="${esc(c.awakening && c.awakening.desc || '')}"></div></div>
    <div class="row mt">${xb('Save', 'jcharsave', '', 'pri sm', 'check')}${xb('Cancel', 'jeditchar', '', 'sm')}${c.edited ? xb('Reset to wiki data', 'jcharreset', '', 'sm bad', 'refresh') : ''}</div></div>`;
}
function charEdit(c) { if (!J.edits[c.id]) J.edits[c.id] = {}; return J.edits[c.id]; }
X.jeditchar = () => { J.editChar = !J.editChar; refresh(); };
X.jcharsave = async () => {
  const c = jChar(J.char), e = charEdit(c);
  document.querySelectorAll('#charEd [data-c]').forEach(inp => {
    const [a, b] = inp.dataset.c.split('.');
    if (b) { e[a] = Object.assign({}, c[a] || {}, e[a] || {}); e[a][b] = inp.value; c[a] = e[a]; }
    else { e[a] = a === 'hp' && /^\d+$/.test(inp.value) ? +inp.value : inp.value; c[a] = e[a]; }
  });
  c.edited = true; J.editChar = false; await saveEdits(); toast('Character saved'); refresh();
};
X.jcharreset = async () => { if (!await nxConfirm('Throw away your edits for this character?')) return; delete J.edits[J.char]; await saveEdits(); J.editChar = false; await jjsLoad(true); };
X.jeditmove = t => { if (J.editMove !== null) return; J.editMove = +t.dataset.i; refresh(); };
X.jaddmove = () => { J.editMove = 'new'; refresh(); };
X.jmovecancel = () => { J.editMove = null; refresh(); };
X.jmoveup = t => pickFile(url => { t.closest('.move').querySelector('[data-f=media]').value = url; });
X.jmovesave = async t => {
  const c = jChar(J.char), box = t.closest('.move'), m = {};
  box.querySelectorAll('[data-f]').forEach(i => m[i.dataset.f] = i.value.trim());
  if (!m.name) return toast('Give the move a name', true);
  const moves = c.moves.slice();
  if (t.dataset.i === 'new') moves.push(Object.assign({ set: J.set }, m));
  else moves[+t.dataset.i] = Object.assign({}, moves[+t.dataset.i], m);
  c.moves = moves; charEdit(c).moves = moves; c.edited = true; J.editMove = null;
  await saveEdits(); toast('Move saved'); refresh();
};
X.jmovedel = async t => { if (!await nxConfirm('Delete this move?')) return; const c = jChar(J.char); c.moves = c.moves.filter((_, i) => i !== +t.dataset.i); charEdit(c).moves = c.moves; c.edited = true; J.editMove = null; await saveEdits(); refresh(); };
X.jsavecombo = async t => {
  const c = jChar(J.char), k = c.combos[+t.dataset.i];
  const combo = { id: uid(), name: `${c.name} · ${k.label} (${k.dmg})`, charId: c.id, desc: 'Community combo from the JJS wiki (untested).', category: /awak/i.test(k.label) ? 'advanced' : 'intermediate',
    difficulty: 3, status: 'practicing', fav: false, steps: k.steps.map(s => ({ move: s, input: '', note: '', timing: '', media: '' })), source: c.source, created: Date.now(), updated: Date.now() };
  J.combos.unshift(combo); await saveCombos(); toast('Saved to your notebook'); sfx('on'); refresh();
};

/* ---------------- combo notebook */
const NB = { sel: null, edit: null, q: '', char: '', cat: '', st: '', fav: false };
const CATS = ['beginner', 'intermediate', 'advanced', 'situational', 'awakening', 'punish', 'other'];
P.combos = {
  key: () => 'nb' + MV,
  html() {
    jjsLoad();
    if (!J.db) return head('Combo Notebook', 'Loading...') + '<div class="empty">Loading...</div>';
    const q = NB.q.toLowerCase();
    const list = J.combos.filter(k => (!NB.char || k.charId === NB.char) && (!NB.cat || k.category === NB.cat) && (!NB.st || (k.status || 'practicing') === NB.st) && (!NB.fav || k.fav)
      && (!q || [k.name, k.desc, ...(k.steps || []).map(s => s.move + ' ' + s.input + ' ' + s.note)].join(' ').toLowerCase().includes(q)));
    if (!NB.sel && !NB.edit && list.length) NB.sel = list[0].id;
    const sel = J.combos.find(k => k.id === NB.sel);
    return head('Combo Notebook', 'Save, organise and study combos, step by step.', xb('New combo', 'cnew', '', 'pri', 'plus')) +
      `<div class="nb"><div class="card nb-list"><input class="inp" style="width:100%" placeholder="Search combos, moves, notes..." data-xi="nbq" value="${esc(NB.q)}">
        <div class="row mt" style="gap:6px"><select class="inp" style="flex:1;min-width:0" data-xc="nbchar"><option value="">All characters</option>${J.db.characters.map(c => `<option value="${c.id}"${NB.char === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select class="inp" style="width:120px" data-xc="nbcat"><option value="">Any type</option>${CATS.map(c => `<option${NB.cat === c ? ' selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="row mt" style="gap:6px">${xseg([['', 'All'], ['practicing', 'Practice'], ['learned', 'Learned'], ['mastered', 'Mastered']], NB.st, 'nbst')}<button class="icon-btn${NB.fav ? ' fav-on' : ''}" data-x="nbfav" title="Favourites only">${ic('star')}</button></div>
        <div class="nb-items mt">${list.map(k => { const c = jChar(k.charId); return `<button class="nb-item${k.id === NB.sel ? ' on' : ''}" data-x="copen" data-id="${k.id}">${c ? `<img src="${esc(c.image)}" alt="" onerror="this.style.visibility='hidden'">` : '<i></i>'}<div><b>${k.fav ? '<span class="warn-t">★</span> ' : ''}${esc(k.name)}</b><span>${esc(c ? c.name : 'Any character')} · ${(k.steps || []).length} steps · ${'●'.repeat(k.difficulty || 0)}${'○'.repeat(5 - (k.difficulty || 0))}</span></div><em class="st-${k.status || 'practicing'}">${esc(k.status || 'practicing')}</em></button>`; }).join('') || '<div class="empty">No combos yet. Make one, or save a community combo from a character page.</div>'}</div></div>
      <div class="nb-main">${NB.edit ? comboEditor(NB.edit) : sel ? comboView(sel) : '<div class="card empty" style="padding:60px">Pick a combo on the left, or make a new one.</div>'}</div></div>`;
  }
};
X.nbq = t => { NB.q = t.value; clearTimeout(X._nt); X._nt = setTimeout(refresh, 120); };
X.nbchar = t => { NB.char = t.value; refresh(); };
X.nbcat = t => { NB.cat = t.value; refresh(); };
X.nbst = t => { NB.st = t.dataset.v; refresh(); };
X.nbfav = () => { NB.fav = !NB.fav; refresh(); };
X.cgo = t => { NB.char = t.dataset.char || ''; go('combos'); };
X.copen = t => { NB.sel = t.dataset.id; NB.edit = null; if (page !== 'combos') go('combos'); else refresh(); };
X.cnew = t => { NB.edit = { id: null, name: '', charId: t.dataset.char || NB.char || '', desc: '', category: 'beginner', difficulty: 2, status: 'practicing', fav: false, media: '', steps: [{ move: '', input: '', note: '', timing: '', media: '' }] }; NB.sel = null; if (page !== 'combos') go('combos'); else refresh(); };

function stepStrip(steps, active = -1) {
  return `<div class="strip">${steps.map((s, i) => `<div class="step${i === active ? ' active' : ''}"><div class="st-n">${i + 1}</div>
    ${s.media ? `<div class="st-media">${media(s.media)}</div>` : ''}<b>${esc(s.move || '?')}</b>${s.input ? `<div style="margin-top:6px">${keycap(s.input)}</div>` : ''}
    ${s.timing ? `<span class="st-time">${ic('timer')}${esc(s.timing)}</span>` : ''}${s.note ? `<p>${esc(s.note)}</p>` : ''}</div>${i < steps.length - 1 ? '<div class="st-arrow">›</div>' : ''}`).join('')}</div>`;
}
function comboStats(id) {
  let ok = 0, miss = 0, secs = 0;
  (J.training.sessions || []).forEach(s => (s.combos || []).forEach(c => { if (c.id === id) { ok += c.ok; miss += c.miss; } }));
  (J.training.sessions || []).forEach(s => { if ((s.combos || []).some(c => c.id === id)) secs += s.secs || 0; });
  return { ok, miss, total: ok + miss, rate: ok + miss ? Math.round(ok * 100 / (ok + miss)) : null, secs };
}
function comboView(k) {
  const c = jChar(k.charId), st = comboStats(k.id);
  return `<div class="card glow"><div class="card-h"><div class="row" style="gap:14px">${c ? `<img class="nb-av" src="${esc(c.image)}" alt="" onerror="this.style.visibility='hidden'">` : ''}<div><h3 style="font-size:19px">${k.fav ? '<span class="warn-t">★</span> ' : ''}${esc(k.name)}</h3><p>${esc(c ? c.name : 'Any character')} · ${esc(k.category)} · difficulty ${'●'.repeat(k.difficulty || 0)}${'○'.repeat(5 - (k.difficulty || 0))}</p></div></div>
    <div class="row">${xb('', 'cfav', `data-id="${k.id}" title="Favourite"`, 'sm' + (k.fav ? ' fav-on' : ''), 'star')}${xb('Practice', 'cpractice', `data-id="${k.id}"`, 'sm pri', 'play')}${xb('Edit', 'cedit', `data-id="${k.id}"`, 'sm', 'pen')}${xb('Duplicate', 'cdup', `data-id="${k.id}"`, 'sm', 'copy')}${xb('', 'cdel', `data-id="${k.id}" title="Delete"`, 'sm bad', 'trash')}</div></div>
    ${k.desc ? `<p style="margin:0 0 14px">${esc(k.desc)}</p>` : ''}${k.media ? `<div class="combo-media">${media(k.media)}</div>` : ''}
    ${stepStrip(k.steps || [])}
    <div class="grid g4 mt"><div class="mini"><span class="lbl">Status</span>${xseg([['practicing', 'Practicing'], ['learned', 'Learned'], ['mastered', 'Mastered']], k.status || 'practicing', 'cstatus')}</div>
      <div class="mini"><span class="lbl">Success rate</span><b class="big" style="font-size:28px">${st.rate === null ? '—' : st.rate + '%'}</b></div>
      <div class="mini"><span class="lbl">Attempts</span><b class="big" style="font-size:28px">${st.total}</b></div><div class="mini"><span class="lbl">Practiced</span><b class="big" style="font-size:28px">${fmtDur(st.secs)}</b></div></div>
    ${k.source ? `<p class="src-note">${ic('link')} Source: <a href="${esc(k.source)}" target="_blank">${esc(k.source)}</a></p>` : ''}</div>`;
}
function comboEditor(k) {
  const c = jChar(k.charId);
  const moveOpts = c ? c.moves.map(m => `${m.name}`) : [];
  return `<div class="card glow" id="cEd"><div class="card-h"><div><h3>${k.id ? 'Edit combo' : 'New combo'}</h3><p>Steps run top to bottom. Add a picture, GIF, clip or YouTube link to any step.</p></div></div>
    <datalist id="dlMoves">${[...new Set([...moveOpts, ...STD_INPUTS])].map(x => `<option value="${esc(x)}">`).join('')}</datalist><datalist id="dlInputs">${['M1', 'R', 'G', '1', '2', '3', '4', 'Q', 'Space', 'F', 'Shift', 'W+W', 'Hold 1', 'Hold 2', 'Hold 3', 'Hold 4'].map(x => `<option value="${x}">`).join('')}</datalist>
    <div class="grid g2" style="gap:12px"><div class="field"><span class="lbl">Name</span><input class="inp" data-k="name" value="${esc(k.name)}" placeholder="e.g. Vessel BnB"></div>
      <div class="field"><span class="lbl">Character</span><select class="inp" data-k="charId" data-xc="cedchar"><option value="">Any character</option>${J.db.characters.map(x => `<option value="${x.id}"${x.id === k.charId ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div class="field" style="grid-column:span 2"><span class="lbl">Description</span><input class="inp" data-k="desc" value="${esc(k.desc)}" placeholder="When to use it, what it does"></div>
      <div class="field"><span class="lbl">Category</span><select class="inp" data-k="category">${CATS.map(x => `<option${x === k.category ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field"><span class="lbl">Difficulty (1–5)</span><input class="inp" type="range" min="1" max="5" data-k="difficulty" value="${k.difficulty}"></div>
      <div class="field" style="grid-column:span 2"><span class="lbl">Demo for the whole combo (image / GIF / video / YouTube)</span><div class="row" style="flex-wrap:nowrap"><input class="inp" style="flex:1" data-k="media" value="${esc(k.media || '')}">${xb('Upload', 'cup', 'data-k="media"', 'sm', 'upload')}</div></div></div>
    <div class="steps-ed mt">${k.steps.map((s, i) => `<div class="step-ed" data-i="${i}"><div class="st-n">${i + 1}</div><div class="grid g4" style="gap:8px;flex:1">
      <input class="inp" style="grid-column:span 2" list="dlMoves" data-s="move" value="${esc(s.move)}" placeholder="Move / attack">
      <input class="inp mono" list="dlInputs" data-s="input" value="${esc(s.input)}" placeholder="Input (e.g. 3)"><input class="inp" data-s="timing" value="${esc(s.timing)}" placeholder="Timing (e.g. right after hit)">
      <input class="inp" style="grid-column:span 2" data-s="note" value="${esc(s.note)}" placeholder="Explanation, positioning, conditions"><div class="row" style="grid-column:span 2;flex-wrap:nowrap"><input class="inp" style="flex:1;min-width:0" data-s="media" value="${esc(s.media)}" placeholder="Image / GIF / clip URL">${xb('', 'cup', `data-s="${i}" title="Upload"`, 'sm', 'upload')}</div></div>
      <div class="st-tools">${xb('', 'cstepmv', `data-i="${i}" data-d="-1"`, 'sm', 'up')}${xb('', 'cstepmv', `data-i="${i}" data-d="1"`, 'sm', 'down')}${xb('', 'cstepdel', `data-i="${i}"`, 'sm bad', 'x')}</div></div>`).join('')}</div>
    <div class="row mt">${xb('Add step', 'cstepadd', '', '', 'plus')}<span style="flex:1"></span>${xb('Cancel', 'cedcancel', '')}${xb('Save combo', 'cedsave', '', 'pri', 'check')}</div></div>`;
}
function readEditor() {
  const k = NB.edit, box = $('#cEd');
  if (!box) return k;
  box.querySelectorAll('[data-k]').forEach(i => k[i.dataset.k] = i.dataset.k === 'difficulty' ? +i.value : i.value);
  box.querySelectorAll('.step-ed').forEach(row => { const s = k.steps[+row.dataset.i]; row.querySelectorAll('[data-s]').forEach(i => { if (i.tagName !== 'BUTTON') s[i.dataset.s] = i.value; }); });
  return k;
}
X.cedchar = () => { readEditor(); refresh(); };
X.cstepadd = () => { readEditor().steps.push({ move: '', input: '', note: '', timing: '', media: '' }); refresh(); };
X.cstepdel = t => { const k = readEditor(); k.steps.splice(+t.dataset.i, 1); if (!k.steps.length) k.steps.push({ move: '', input: '', note: '', timing: '', media: '' }); refresh(); };
X.cstepmv = t => { const k = readEditor(), i = +t.dataset.i, j = i + +t.dataset.d; if (j < 0 || j >= k.steps.length) return; [k.steps[i], k.steps[j]] = [k.steps[j], k.steps[i]]; refresh(); };
X.cup = t => pickFile(url => { const k = readEditor(); if (t.dataset.k) k.media = url; else k.steps[+t.dataset.s].media = url; refresh(); });
X.cedcancel = () => { NB.edit = null; refresh(); };
X.cedsave = async () => {
  const k = readEditor();
  if (!k.name.trim()) return toast('Give the combo a name', true);
  k.steps = k.steps.filter(s => s.move.trim() || s.input.trim());
  if (!k.steps.length) return toast('Add at least one step', true);
  k.updated = Date.now();
  if (!k.id) { k.id = uid(); k.created = Date.now(); J.combos.unshift(k); } else { const i = J.combos.findIndex(x => x.id === k.id); J.combos[i] = k; }
  await saveCombos(); NB.sel = k.id; NB.edit = null; sfx('on'); toast('Combo saved'); refresh();
};
X.cedit = t => { NB.edit = JSON.parse(JSON.stringify(J.combos.find(k => k.id === t.dataset.id))); refresh(); };
X.cdup = async t => { const k = JSON.parse(JSON.stringify(J.combos.find(k => k.id === t.dataset.id))); k.id = uid(); k.name += ' (copy)'; k.created = k.updated = Date.now(); J.combos.unshift(k); await saveCombos(); NB.sel = k.id; refresh(); };
X.cdel = async t => { if (!await nxConfirm('Delete this combo?')) return; J.combos = J.combos.filter(k => k.id !== t.dataset.id); NB.sel = null; await saveCombos(); refresh(); };
X.cfav = async t => { const k = J.combos.find(k => k.id === t.dataset.id); k.fav = !k.fav; await saveCombos(); refresh(); };
X.cstatus = async t => { const k = J.combos.find(k => k.id === NB.sel); if (!k) return; k.status = t.dataset.v; await saveCombos(); if (k.status === 'mastered') sfx('on'); refresh(); };
X.cpractice = t => { TR.pick = new Set([t.dataset.id]); TR.run = null; go('train'); };

/* ---------------- training */
const TR = { pick: new Set(), mins: 10, run: null };
let trTimer = 0;
P.train = {
  key: () => 'tr' + MV,
  html() {
    jjsLoad();
    if (!J.db) return head('Training', 'Loading...') + '<div class="empty">Loading...</div>';
    if (TR.run) return trainLive();
    const ses = (J.training.sessions || []).slice().reverse();
    const tot = ses.reduce((a, s) => a + (s.secs || 0), 0), att = ses.reduce((a, s) => a + s.combos.reduce((b, c) => b + c.ok + c.miss, 0), 0), ok = ses.reduce((a, s) => a + s.combos.reduce((b, c) => b + c.ok, 0), 0);
    const per = J.combos.map(k => [k, comboStats(k.id)]).filter(x => x[1].total).sort((a, b) => b[1].total - a[1].total);
    return head('Training', 'Practice combos against the clock and track how often you land them.') +
    `<div class="grid g4"><div class="card stat"><span class="lbl">Time practiced</span><div class="val">${fmtDur(tot)}</div><div class="sub">${ses.length} sessions</div></div>
      <div class="card stat"><span class="lbl">Attempts</span><div class="val">${att}</div><div class="sub">all sessions</div></div>
      <div class="card stat"><span class="lbl">Success rate</span><div class="val">${att ? Math.round(ok * 100 / att) : '—'}<small>${att ? '%' : ''}</small></div><div class="sub">${ok} landed</div></div>
      <div class="card stat"><span class="lbl">Mastered</span><div class="val">${J.combos.filter(k => k.status === 'mastered').length}<small>/ ${J.combos.length}</small></div><div class="sub">combos</div></div></div>
    <div class="grid g-main mt"><div class="card glow"><div class="card-h"><div><h3>New session</h3><p>Pick one or more combos. They rotate while the timer runs.</p></div></div>
      ${J.combos.length ? `<div class="pick-list">${J.combos.map(k => { const c = jChar(k.charId), on = TR.pick.has(k.id); return `<button class="pick${on ? ' on' : ''}" data-x="trpick" data-id="${k.id}"><span class="cb${on ? ' on' : ''}"></span>${c ? `<img src="${esc(c.image)}" alt="" onerror="this.style.visibility='hidden'">` : ''}<b>${esc(k.name)}</b><em>${(k.steps || []).length} steps</em></button>`; }).join('')}</div>` : '<div class="empty">Your notebook is empty. Save a combo first.</div>'}
      <div class="row mt"><span class="lbl">Duration</span>${xseg([[5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min'], [0, 'No limit']], TR.mins, 'trmins')}<span style="flex:1"></span>${xb('Start session', 'trstart', '', 'pri', 'play')}</div></div>
      <div class="card"><div class="card-h"><div><h3>Per combo</h3><p>Landed vs missed</p></div></div>${per.length ? per.slice(0, 8).map(([k, s]) => `<div class="bar-row"><div class="t"><span>${esc(k.name)}</span><span>${s.ok}/${s.total} · ${s.rate}%</span></div><div class="bar"><i style="width:${s.rate}%;${s.rate >= 80 ? 'background:var(--ok);box-shadow:0 0 12px -2px var(--ok)' : ''}"></i></div></div>`).join('') : '<div class="empty">No attempts yet.</div>'}</div></div>
    <div class="card mt"><div class="card-h"><div><h3>History</h3><p>Your last sessions</p></div></div>${ses.length ? `<table class="tbl"><thead><tr><th>When</th><th>Length</th><th>Combos</th><th>Landed</th><th>Notes</th></tr></thead><tbody>${ses.slice(0, 25).map(s => { const a = s.combos.reduce((b, c) => b + c.ok + c.miss, 0), o = s.combos.reduce((b, c) => b + c.ok, 0); return `<tr><td class="mono">${new Date(s.start).toLocaleString()}</td><td class="mono">${fmtDur(s.secs)}</td><td>${s.combos.map(c => esc((J.combos.find(k => k.id === c.id) || { name: '(deleted)' }).name)).join(', ')}</td><td class="mono">${o}/${a}</td><td class="dim">${esc(s.notes || '')}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">No sessions yet.</div>'}</div>`;
  }
};
X.trpick = t => { TR.pick.has(t.dataset.id) ? TR.pick.delete(t.dataset.id) : TR.pick.add(t.dataset.id); refresh(); };
X.trmins = t => { TR.mins = +t.dataset.v; refresh(); };
X.trstart = () => {
  const ids = [...TR.pick].filter(id => J.combos.some(k => k.id === id));
  if (!ids.length) return toast('Pick at least one combo', true);
  TR.run = { ids, i: 0, start: Date.now(), limit: TR.mins * 60, elapsed: 0, last: Date.now(), paused: false, stats: Object.fromEntries(ids.map(id => [id, { ok: 0, miss: 0 }])), notes: '', step: 0 };
  sfx('on'); clearInterval(trTimer); trTimer = setInterval(trTick, 250); refresh();
};
function trTick() {
  const r = TR.run;
  if (!r) return clearInterval(trTimer);
  const now = Date.now();
  if (!r.paused) r.elapsed += (now - r.last) / 1000;
  r.last = now;
  if (r.limit && r.elapsed >= r.limit) { r.elapsed = r.limit; sfx('boot'); trEnd(); return; }
  const el = $('#trClock'), ring = $('#trRing');
  if (el) el.textContent = clock(r.limit ? r.limit - r.elapsed : r.elapsed);
  if (ring && r.limit) ring.style.strokeDashoffset = (2 * Math.PI * 92 * (r.elapsed / r.limit)).toFixed(1);
}
const clock = s => { s = Math.max(0, Math.ceil(s)); return String(s / 60 | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function trainLive() {
  const r = TR.run, k = J.combos.find(x => x.id === r.ids[r.i]), c = jChar(k.charId), s = r.stats[k.id], C = 2 * Math.PI * 92;
  const tot = Object.values(r.stats).reduce((a, x) => a + x.ok + x.miss, 0);
  return head('Training', `Session running · ${r.ids.length} combo${r.ids.length > 1 ? 's' : ''} · keys: Space = landed, X = missed, P = pause, ← → = switch combo`) +
  `<div class="grid g-main"><div class="card glow tr-main"><div class="tr-clock"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" stroke="var(--line)" stroke-width="8" fill="none"/>
      <circle id="trRing" cx="100" cy="100" r="92" stroke="var(--accent)" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${r.limit ? (C * r.elapsed / r.limit).toFixed(1) : 0}" transform="rotate(-90 100 100)" style="filter:drop-shadow(0 0 8px var(--accent));transition:stroke-dashoffset .25s linear"/></svg>
      <div><b id="trClock">${clock(r.limit ? r.limit - r.elapsed : r.elapsed)}</b><span>${r.paused ? 'PAUSED' : r.limit ? 'LEFT' : 'ELAPSED'}</span></div></div>
    <div class="row" style="justify-content:center">${xb(r.paused ? 'Resume' : 'Pause', 'trpause', '', '', r.paused ? 'play' : 'pause')}${xb('Reset timer', 'trreset', '', '', 'refresh')}${xb('End & save', 'trend', '', 'bad', 'check')}</div>
    <div class="tr-hit"><button class="hit ok" data-x="trhit" data-v="ok"><b>${s.ok}</b>LANDED<em>Space</em></button><button class="hit miss" data-x="trhit" data-v="miss"><b>${s.miss}</b>MISSED<em>X</em></button></div>
    <p class="dim" style="text-align:center;margin:0">${tot} attempts this session</p></div>
  <div class="grid" style="align-content:start"><div class="card"><div class="card-h"><div class="row" style="gap:12px">${c ? `<img class="nb-av" src="${esc(c.image)}" alt="" onerror="this.style.visibility='hidden'">` : ''}<div><h3>${esc(k.name)}</h3><p>${r.i + 1} of ${r.ids.length} · ${s.ok + s.miss ? Math.round(s.ok * 100 / (s.ok + s.miss)) + '% landed' : 'no tries yet'}</p></div></div>
      <div class="row">${xb('', 'trnext', 'data-d="-1"', 'sm', 'up')}${xb('', 'trnext', 'data-d="1"', 'sm', 'down')}</div></div>${stepStrip(k.steps || [])}</div>
    <div class="card"><span class="lbl">Notes</span><textarea class="inp mt" style="width:100%" data-xi="trnotes" placeholder="What went wrong, timings to remember...">${esc(r.notes)}</textarea></div></div></div>`;
}
X.trhit = t => { const r = TR.run, id = r.ids[r.i]; r.stats[id][t.dataset.v]++; sfx(t.dataset.v === 'ok' ? 'on' : 'off'); refresh(); burst(document.querySelector(`.hit.${t.dataset.v}`)); };
X.trpause = () => { TR.run.paused = !TR.run.paused; refresh(); };
X.trreset = () => { TR.run.elapsed = 0; refresh(); };
X.trnext = t => { const r = TR.run; r.i = (r.i + +t.dataset.d + r.ids.length) % r.ids.length; refresh(); };
X.trnotes = t => { TR.run.notes = t.value; };
X.trend = () => trEnd();
async function trEnd() {
  const r = TR.run;
  if (!r) return;
  clearInterval(trTimer);
  const ses = { id: uid(), start: r.start, secs: Math.round(r.elapsed), notes: r.notes, combos: r.ids.map(id => ({ id, ok: r.stats[id].ok, miss: r.stats[id].miss })) };
  J.training.sessions = J.training.sessions || [];
  if (ses.combos.some(c => c.ok + c.miss) || ses.secs > 30) J.training.sessions.push(ses);
  TR.run = null;
  await saveTraining(); toast('Session saved'); refresh();
}
document.addEventListener('keydown', e => {
  if (page !== 'train' || !TR.run || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); X.trhit({ dataset: { v: 'ok' } }); }
  else if (k === 'x') X.trhit({ dataset: { v: 'miss' } });
  else if (k === 'p') X.trpause();
  else if (k === 'arrowright') X.trnext({ dataset: { d: 1 } });
  else if (k === 'arrowleft') X.trnext({ dataset: { d: -1 } });
});

/* ================================================================== MINECRAFT */
const M = { status: null, projects: [], prefs: { recipe: {}, tag: {}, raw: [], fuel: 'minecraft:coal', allow: ['craft', 'smelt'] }, cur: null, res: null, tab: 'res', q: '', results: [], qty: 64, unit: 1, cat: '', open: {}, loading: false, err: '' };
let mcLoaded = false, mcCalcT = 0;
async function mcLoad() {
  if (mcLoaded) return;
  mcLoaded = true;
  try {
    const [st, pj, pf] = await Promise.all([getJ('/api/mc/status'), store.get('mc_projects'), store.get('mc_prefs')]);
    M.status = st; M.projects = pj || []; if (pf) M.prefs = Object.assign(M.prefs, pf);
    if (!M.projects.length) M.projects.push({ id: uid(), name: 'My first project', items: [], inv: {}, collected: {} });
    M.cur = M.projects[0].id;
    mcCalc();
  } catch (e) { M.err = e.message; mcLoaded = false; }
  refresh();
}
const proj = () => M.projects.find(p => p.id === M.cur) || M.projects[0];
const saveProjects = () => store.put('mc_projects', M.projects);
const savePrefs = () => store.put('mc_prefs', M.prefs);
const mIcon = (it, size = 28) => `<span class="mci" style="width:${size}px;height:${size}px"><img src="/api/mc/icon?i=${encodeURIComponent(it)}&t=${TOKEN}" alt="" onerror="this.remove()"><em>${esc((it.split(':')[1] || '?').slice(0, 2).toUpperCase())}</em></span>`;
const fmtN = n => Number(n).toLocaleString();
function mcCalc() {
  clearTimeout(mcCalcT);
  mcCalcT = setTimeout(async () => {
    const p = proj();
    if (!p) return;
    const wants = {};
    p.items.forEach(i => wants[i.item] = (wants[i.item] || 0) + i.qty);
    if (!Object.keys(wants).length) { M.res = null; refresh(); return; }
    try { M.res = await postJ('/api/mc/calc', { wants, inventory: p.inv, prefs: M.prefs }); M.err = ''; }
    catch (e) { M.err = e.message; }
    refresh();
  }, 120);
}
P.mc = {
  key: () => 'mc' + MV,
  html() {
    mcLoad();
    const st = M.status;
    if (!st) return head('Resource Calculator', 'Reading Minecraft recipes...') + `<div class="empty">${M.err ? 'Error: ' + esc(M.err) : 'Loading...'}</div>`;
    const p = proj(), r = M.res;
    const noData = !st.recipes;
    const cats = [...new Set(p.items.map(i => i.cat || ''))];
    let done = 0, all = 0;
    if (r) r.raw.forEach(x => { all += x.total; done += p.collected[x.item] ? x.total : Math.min(x.total, x.owned); });
    const pct = all ? Math.round(done * 100 / all) : 0;
    return head('Resource Calculator', 'Everything you need to collect for a whole build, worked out from real Minecraft recipes.',
      `<div class="row">${xb('Copy list', 'mcopy', '', '', 'copy')}${xb('Export', 'mexport', '', '', 'ext')}</div>`) +
    `<div class="mc-src ${noData ? 'bad' : ''}">${ic('cube')}<div><b>${noData ? 'No Minecraft found' : esc((st.sources[0] || {}).label || 'Minecraft')}</b><span>${noData ? 'Pick your Minecraft version or a modpack below so the calculator can read the real recipes.' : `${fmtN(st.recipes)} recipes · ${fmtN(st.items)} items · ${st.sources.length} source${st.sources.length > 1 ? 's' : ''}${Object.keys(st.unknownTypes || {}).length ? ` · ${Object.keys(st.unknownTypes).length} modded recipe types skipped` : ''}`}</span></div>
      <select class="inp" data-xc="mjar" style="max-width:260px"><option value="">Minecraft version...</option>${(st.jars || []).concat(st.jar && !(st.jars || []).some(j => j.path === st.jar) ? [{ path: st.jar, version: st.jar.split(/[\\/]/).pop() }] : []).map(j => `<option value="${esc(j.path)}"${j.path === st.jar ? ' selected' : ''}>${esc(j.version)}</option>`).join('')}</select>
      <select class="inp" data-xc="minst" style="max-width:220px"><option value="">No modpack</option>${(st.instances || []).map(j => `<option value="${esc(j.path)}"${j.path === st.instance ? ' selected' : ''}>${esc(j.name)} (${j.mods} mods)</option>`).join('')}</select>${xb('Other folder / jar', 'mextra', '', 'sm', 'folder')}</div>
    <div class="mc-wrap mt"><div class="card mc-side"><div class="card-h"><div><h3>Projects</h3><p>${M.projects.length} saved</p></div>${xb('', 'mnew', 'title="New project"', 'sm', 'plus')}</div>
      ${M.projects.map(q => `<button class="nb-item${q.id === p.id ? ' on' : ''}" data-x="mpick" data-id="${q.id}"><i class="mp-dot"></i><div><b>${esc(q.name)}</b><span>${q.items.length} items</span></div></button>`).join('')}
      <div class="row mt" style="gap:6px">${xb('Rename', 'mren', '', 'sm', 'pen')}${xb('Duplicate', 'mdup', '', 'sm', 'copy')}${xb('', 'mdel', 'title="Delete project"', 'sm bad', 'trash')}</div>
      <div class="mt"><span class="lbl">Settings</span>
        <div class="field mt"><span class="dim" style="font-size:12px">Furnace fuel</span><select class="inp" data-xc="mfuel">${[['minecraft:coal', 'Coal (8 items)'], ['minecraft:charcoal', 'Charcoal (8)'], ['minecraft:coal_block', 'Coal block (80)'], ['minecraft:lava_bucket', 'Lava bucket (100)'], ['minecraft:blaze_rod', 'Blaze rod (12)'], ['minecraft:dried_kelp_block', 'Dried kelp block (20)']].map(([v, l]) => `<option value="${v}"${M.prefs.fuel === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        ${setRow('Use stonecutter', 'Allow 1:1 stonecutter recipes', `<button class="sw${M.prefs.allow.includes('stonecutting') ? ' on' : ''}" data-x="mallow" data-v="stonecutting"></button>`)}
        ${Object.keys(M.prefs.recipe).length + Object.keys(M.prefs.tag).length + M.prefs.raw.length ? xb('Reset recipe choices', 'mresetpref', '', 'sm wide', 'refresh') : ''}</div></div>
    <div class="mc-main">
      <div class="card glow"><div class="card-h"><div><h3>${esc(p.name)}</h3><p>${p.items.length} item types · ${fmtN(p.items.reduce((a, i) => a + i.qty, 0))} items to build</p></div>
        ${r ? `<div class="mc-pct"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" stroke="var(--line)" stroke-width="5" fill="none"/><circle cx="22" cy="22" r="18" stroke="var(--ok)" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="113.1" stroke-dashoffset="${(113.1 * (1 - pct / 100)).toFixed(1)}" transform="rotate(-90 22 22)"/></svg><b>${pct}%</b><span>collected</span></div>` : ''}</div>
        <div class="mc-add"><div class="mc-search"><input class="inp" id="mcQ" placeholder="Search any item... (e.g. hopper, stone bricks)" data-xi="mq" value="${esc(M.q)}" autocomplete="off">
          ${M.q && M.results.length ? `<div class="mc-drop">${M.results.map(x => `<button data-x="madd" data-item="${esc(x.item)}">${mIcon(x.item, 24)}<b>${esc(x.name)}</b><em>${esc(x.item)}</em>${x.recipe ? '' : '<span class="badge dim">raw</span>'}</button>`).join('')}</div>` : ''}</div>
          <input class="inp mono" type="number" min="1" style="width:100px" id="mcQty" value="${M.qty}" data-xi="mqty">${xseg([[1, 'items'], [64, 'stacks'], [1728, 'shulkers']], M.unit, 'munit')}
          <input class="inp" style="width:150px" placeholder="Section (optional)" data-xi="mcat" value="${esc(M.cat)}" list="mcCats"><datalist id="mcCats">${cats.filter(Boolean).map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
        ${p.items.length ? cats.map(cat => `<div class="mc-cat">${cat ? `<span class="lbl">${esc(cat)}</span>` : ''}<div class="mc-items">${p.items.map((it, i) => (it.cat || '') !== cat ? '' : `<div class="mc-item">${mIcon(it.item, 30)}<div class="grow"><b>${esc(it.name)}</b><span>${fmtN(it.qty)}${it.qty >= 64 ? ` · ${Math.floor(it.qty / 64)} st${it.qty % 64 ? ' + ' + it.qty % 64 : ''}` : ''}</span></div>
          <input class="inp mono" type="number" min="1" value="${it.qty}" data-xc="mitemqty" data-i="${i}"><button class="icon-btn danger" data-x="mrm" data-i="${i}">${ic('x')}</button></div>`).join('')}</div></div>`).join('') : '<div class="empty">Search for items above and add them with a quantity. Everything combines into one shopping list.</div>'}</div>
      ${M.err ? `<div class="card mt" style="border-color:var(--off)"><b class="off-t">Calculation problem:</b> ${esc(M.err)}</div>` : ''}
      ${r ? `<div class="row mt" style="justify-content:space-between">${xseg([['res', 'Total resources'], ['tree', 'Crafting breakdown'], ['final', 'Final items'], ['left', 'Leftovers']], M.tab, 'mtab')}
        <div class="row"><span class="badge acc">${fmtN(r.craftOps)} crafts</span><span class="badge warn">${fmtN(r.smeltOps)} smelts</span>${r.fuel ? `<span class="badge dim">${fmtN(r.fuel.qty)} ${esc(r.fuel.item.split(':')[1].replace(/_/g, ' '))} fuel</span>` : ''}</div></div>
      <div class="card mt">${M.tab === 'res' ? mcResTable(r, p) : M.tab === 'tree' ? mcTrees(r) : M.tab === 'final' ? mcFinals(r) : mcLeft(r)}</div>` : ''}
    </div></div>`;
  }
};
function mcResTable(r, p) {
  return `<table class="tbl mc-tbl"><thead><tr><th style="width:40px"></th><th>Resource</th><th style="text-align:right">Total</th><th style="width:110px">Owned</th><th style="text-align:right">To collect</th><th style="text-align:right">Stacks</th><th style="text-align:right">Shulkers</th><th style="width:70px">Got it</th></tr></thead><tbody>
  ${r.raw.map(x => { const got = !!p.collected[x.item]; return `<tr class="${got ? 'got' : ''}"><td>${mIcon(x.item, 28)}</td><td><b>${esc(x.name)}</b>${x.noRecipe ? '' : ' <span class="badge dim" title="Has a recipe, but you marked it raw or it\'s the fuel">raw</span>'}<div class="dim mono" style="font-size:11px">${esc(x.item)}</div></td>
    <td class="mono" style="text-align:right">${fmtN(x.total)}</td><td><input class="inp mono" type="number" min="0" style="width:100%" value="${p.inv[x.item] || ''}" placeholder="0" data-xc="minv" data-item="${esc(x.item)}"></td>
    <td class="mono acc" style="text-align:right;font-weight:700">${fmtN(x.remaining)}</td><td class="mono" style="text-align:right">${x.stacks ? x.stacks + ' × ' + x.stack : ''}${x.extra ? (x.stacks ? ' + ' : '') + x.extra : x.stacks ? '' : '0'}</td>
    <td class="mono dim" style="text-align:right">${x.shulkers >= 0.05 ? x.shulkers : '-'}</td><td><button class="cb${got ? ' on' : ''}" data-x="mgot" data-item="${esc(x.item)}"></button></td></tr>`; }).join('')}</tbody></table>
  ${r.intermediates.length ? `<div class="mt"><span class="lbl">Made along the way (shared between all items)</span><div class="chips mt">${r.intermediates.map(x => `<span class="chip-i">${mIcon(x.item, 20)}${fmtN(x.need)} ${esc(x.name)}${x.leftover ? ` <em>+${x.leftover} left</em>` : ''}</span>`).join('')}</div></div>` : ''}`;
}
function mcNode(n, path) {
  const open = M.open[path] !== false, kids = n.children || [];
  return `<div class="tn"><div class="tn-row${n.raw ? ' raw' : ''}">${kids.length ? `<button class="tn-t" data-x="mtoggle" data-p="${path}">${ic(open ? 'down' : 'up')}</button>` : '<span class="tn-t"></span>'}${mIcon(n.item, 24)}
    <b>${fmtN(n.qty)} × ${esc(n.name)}</b>${n.raw ? '<span class="badge ok">raw</span>' : `<span class="badge ${n.kind === 'smelt' ? 'warn' : 'acc'}">${n.kind === 'smelt' ? 'smelt' : n.kind === 'craft' ? 'craft' : esc(n.kind)} ${fmtN(n.crafts)}×${n.per > 1 ? ' → ' + n.per : ''}</span>`}
    ${n.leftover ? `<span class="dim mono" style="font-size:11px">+${n.leftover} left over</span>` : ''}
    ${!n.raw && path.includes('.') ? `<button class="tn-raw" data-x="mraw" data-item="${esc(n.item)}" title="Count this as something you gather or already have, instead of crafting it">gather instead</button>` : ''}${n.raw && M.prefs.raw.includes(n.item) ? `<button class="tn-raw" data-x="mraw" data-item="${esc(n.item)}">craft it</button>` : ''}
    ${n.choices && n.choices.length ? `<select class="inp tn-sel" data-xc="mrecipe" data-item="${esc(n.item)}">${n.choices.map(c => `<option value="${esc(c.id)}"${c.id === n.recipe ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>` : ''}
    ${n.alts ? `<select class="inp tn-sel" data-xc="mtag" data-key="${esc(n.alts.key)}">${n.alts.items.map(a => `<option value="${esc(a.item)}"${a.item === n.item ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : ''}</div>
    ${kids.length && open ? `<div class="tn-kids">${kids.map((k, i) => mcNode(k, path + '.' + i)).join('')}</div>` : ''}</div>`;
}
const mcTrees = r => `<p class="dim" style="margin:0 0 12px">Each item's own chain. The resource list combines them, so shared things like planks and iron are only counted once. Change a recipe or wood type with the dropdowns.</p>` + Object.values(r.trees).map((t, i) => `<div class="tree">${mcNode(t, 't' + i)}</div>`).join('');
const mcFinals = r => `<table class="tbl"><thead><tr><th></th><th>Item</th><th style="text-align:right">Wanted</th><th style="text-align:right">Already have</th><th style="text-align:right">Crafts</th><th style="text-align:right">Extra made</th></tr></thead><tbody>${r.finals.map(x => `<tr><td>${mIcon(x.item, 26)}</td><td><b>${esc(x.name)}</b>${x.noRecipe ? ' <span class="badge warn">no recipe found</span>' : ''}</td><td class="mono" style="text-align:right">${fmtN(x.qty)}</td><td class="mono" style="text-align:right">${fmtN(x.owned)}</td><td class="mono" style="text-align:right">${fmtN(x.crafts)}</td><td class="mono dim" style="text-align:right">${x.leftover || ''}</td></tr>`).join('')}</tbody></table>`;
const mcLeft = r => r.leftovers.length ? `<p class="dim" style="margin:0 0 12px">Recipes make fixed amounts, so these are left over after everything is built.</p><div class="chips">${r.leftovers.map(x => `<span class="chip-i">${mIcon(x.item, 22)}${fmtN(x.qty)} ${esc(x.name)}</span>`).join('')}</div>` : '<div class="empty">Nothing left over. Every craft is used exactly.</div>';
X.mjar = async t => { M.status = await postJ('/api/mc/load', { jar: t.value, instance: M.status.instance, extra: M.status.extra }); mcCalc(); refresh(); };
X.minst = async t => { M.status = await postJ('/api/mc/load', { jar: M.status.jar, instance: t.value, extra: M.status.extra }); mcCalc(); refresh(); };
X.mextra = async () => { const pth = await nxPrompt('Full path to a mod jar, datapack folder or recipe folder:', '', 'Add extra data folder'); if (!pth) return; M.status = await postJ('/api/mc/load', { jar: M.status.jar, instance: M.status.instance, extra: [...(M.status.extra || []), pth] }); mcCalc(); refresh(); };
X.mq = t => { M.q = t.value; clearTimeout(X._mq); X._mq = setTimeout(async () => { M.results = M.q.trim() ? await getJ('/api/mc/items?q=' + encodeURIComponent(M.q)) : []; refresh(); const i = $('#mcQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 140); };
X.mqty = t => { M.qty = Math.max(1, parseInt(t.value, 10) || 1); };
X.munit = t => { M.unit = +t.dataset.v; refresh(); };
X.mcat = t => { M.cat = t.value; };
X.madd = t => {
  const p = proj(), it = t.dataset.item, name = (M.results.find(x => x.item === it) || {}).name || it, q = M.qty * M.unit;
  const ex = p.items.find(i => i.item === it && (i.cat || '') === (M.cat || ''));
  if (ex) ex.qty += q; else p.items.push({ item: it, name, qty: q, cat: M.cat || '' });
  M.q = ''; M.results = []; sfx('on'); saveProjects(); mcCalc(); refresh();
};
X.mitemqty = t => { const p = proj(); p.items[+t.dataset.i].qty = Math.max(1, parseInt(t.value, 10) || 1); saveProjects(); mcCalc(); };
X.mrm = t => { const p = proj(); p.items.splice(+t.dataset.i, 1); saveProjects(); mcCalc(); refresh(); };
X.minv = t => { const p = proj(), v = parseInt(t.value, 10) || 0; if (v > 0) p.inv[t.dataset.item] = v; else delete p.inv[t.dataset.item]; saveProjects(); mcCalc(); };
X.mgot = t => { const p = proj(); p.collected[t.dataset.item] = !p.collected[t.dataset.item]; if (p.collected[t.dataset.item]) sfx('on'); saveProjects(); refresh(); };
X.mtab = t => { M.tab = t.dataset.v; refresh(); };
X.mtoggle = t => { M.open[t.dataset.p] = M.open[t.dataset.p] === false; refresh(); };
X.mrecipe = t => { M.prefs.recipe[t.dataset.item] = t.value; if (/stonecutting/.test(t.value) && !M.prefs.allow.includes('stonecutting')) M.prefs.allow.push('stonecutting'); savePrefs(); mcCalc(); };
X.mtag = t => { M.prefs.tag[t.dataset.key] = t.value; savePrefs(); mcCalc(); };
X.mfuel = t => { M.prefs.fuel = t.value; savePrefs(); mcCalc(); };
X.mallow = t => { const a = M.prefs.allow, v = t.dataset.v; const i = a.indexOf(v); i < 0 ? a.push(v) : a.splice(i, 1); t.classList.toggle('on', i < 0); savePrefs(); mcCalc(); };
X.mraw = t => { const a = M.prefs.raw, i = a.indexOf(t.dataset.item); i < 0 ? a.push(t.dataset.item) : a.splice(i, 1); savePrefs(); mcCalc(); };
X.mresetpref = () => { M.prefs.recipe = {}; M.prefs.tag = {}; M.prefs.raw = []; savePrefs(); mcCalc(); refresh(); };
X.mpick = t => { M.cur = t.dataset.id; M.res = null; mcCalc(); refresh(); };
X.mnew = async () => { const n = await nxPrompt('Project name:', 'New build', 'New project'); if (!n) return; const q = { id: uid(), name: n, items: [], inv: {}, collected: {} }; M.projects.unshift(q); M.cur = q.id; M.res = null; saveProjects(); refresh(); };
X.mren = async () => { const p = proj(), n = await nxPrompt('Rename project:', p.name, 'Rename project'); if (!n) return; p.name = n; saveProjects(); refresh(); };
X.mdup = () => { const q = JSON.parse(JSON.stringify(proj())); q.id = uid(); q.name += ' (copy)'; M.projects.unshift(q); M.cur = q.id; saveProjects(); mcCalc(); refresh(); };
X.mdel = async () => { if (M.projects.length < 2) return toast('Keep at least one project', true); if (!await nxConfirm('Delete project "' + proj().name + '"?')) return; M.projects = M.projects.filter(q => q.id !== M.cur); M.cur = M.projects[0].id; saveProjects(); mcCalc(); refresh(); };
function mcText() {
  const r = M.res, p = proj();
  if (!r) return '';
  return `${p.name} - resources\n` + r.raw.map(x => `${x.name}: ${fmtN(x.remaining)}${x.stacks ? ` (${x.stacks} stacks${x.extra ? ' + ' + x.extra : ''})` : ''}${p.collected[x.item] ? '  [done]' : ''}`).join('\n');
}
X.mcopy = () => { if (!M.res) return toast('Add items first', true); navigator.clipboard.writeText(mcText()); toast('Resource list copied'); };
X.mexport = () => {
  if (!M.res) return toast('Add items first', true);
  const p = proj(), csv = 'item,name,total,owned,remaining,stacks,extra,shulkers,collected\n' + M.res.raw.map(x => [x.item, '"' + x.name + '"', x.total, x.owned, x.remaining, x.stacks, x.extra, x.shulkers, p.collected[x.item] ? 1 : 0].join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = p.name.replace(/[^\w ]/g, '') + ' resources.csv'; a.click();
};
document.addEventListener('mousedown', e => { if (!e.target.closest('.mc-search') && M.results.length) { M.results = []; M.q = ''; refresh(); } });

buildNav();
if (P[page] && S) { lastKey = ''; render(true); }

/* resize handles: the window border is clipped off, so the page edges resize the window */
['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].forEach(d => {
  const g = document.createElement('div');
  g.className = 'rz rz-' + d;
  g.addEventListener('mousedown', e => { if (e.button === 0) { e.preventDefault(); cmd({ cmd: 'win_resize', dir: d }); } });
  document.body.appendChild(g);
});

/* tell NEXUS how big the page area is, so it can clip Chrome's own bar + border off the window */
let cropT = 0;
function sendCrop() {
  clearTimeout(cropT);
  cropT = setTimeout(() => api('/api/cmd', { method: 'POST', body: JSON.stringify({ cmd: 'win_crop', iw: Math.round(innerWidth * devicePixelRatio), ih: Math.round(innerHeight * devicePixelRatio) }) }).catch(() => {}), 80);
}
window.addEventListener('resize', sendCrop);
setTimeout(sendCrop, 300); setTimeout(sendCrop, 1500);

/* NEXUS was updated but this page is older: reload once to get the new hub */
const PAGE_BUILD = '28';
setInterval(() => {
  if (!S || !S.build || S.build === PAGE_BUILD) return;
  try { if (sessionStorage.getItem('nx_rl') === S.build) return; sessionStorage.setItem('nx_rl', S.build); } catch (e) {}
  location.reload();
}, 2000);

/* ================================================================== Minecraft: enchanting planner (Java Edition) */
// multipliers: Minecraft Wiki, "Anvil mechanics" (Java). [name, max level, item mult, book mult]
const EN = {
  protection: ['Protection', 4, 1, 1], fire_protection: ['Fire Protection', 4, 2, 1], feather_falling: ['Feather Falling', 4, 2, 1],
  blast_protection: ['Blast Protection', 4, 4, 2], projectile_protection: ['Projectile Protection', 4, 2, 1], thorns: ['Thorns', 3, 8, 4],
  respiration: ['Respiration', 3, 4, 2], depth_strider: ['Depth Strider', 3, 4, 2], aqua_affinity: ['Aqua Affinity', 1, 4, 2],
  sharpness: ['Sharpness', 5, 1, 1], smite: ['Smite', 5, 2, 1], bane_of_arthropods: ['Bane of Arthropods', 5, 2, 1], knockback: ['Knockback', 2, 2, 1],
  fire_aspect: ['Fire Aspect', 2, 4, 2], looting: ['Looting', 3, 4, 2], sweeping_edge: ['Sweeping Edge', 3, 4, 2], efficiency: ['Efficiency', 5, 1, 1],
  silk_touch: ['Silk Touch', 1, 8, 4], unbreaking: ['Unbreaking', 3, 2, 1], fortune: ['Fortune', 3, 4, 2], power: ['Power', 5, 1, 1], punch: ['Punch', 2, 4, 2],
  flame: ['Flame', 1, 4, 2], infinity: ['Infinity', 1, 8, 4], luck_of_the_sea: ['Luck of the Sea', 3, 4, 2], lure: ['Lure', 3, 4, 2],
  frost_walker: ['Frost Walker', 2, 4, 2], mending: ['Mending', 1, 4, 2], binding_curse: ['Curse of Binding', 1, 8, 4], vanishing_curse: ['Curse of Vanishing', 1, 8, 4],
  impaling: ['Impaling', 5, 4, 2], riptide: ['Riptide', 3, 4, 2], loyalty: ['Loyalty', 3, 1, 1], channeling: ['Channeling', 1, 8, 4],
  multishot: ['Multishot', 1, 4, 2], piercing: ['Piercing', 4, 1, 1], quick_charge: ['Quick Charge', 3, 2, 1], soul_speed: ['Soul Speed', 3, 8, 4],
  swift_sneak: ['Swift Sneak', 3, 8, 4], wind_burst: ['Wind Burst', 3, 4, 2], density: ['Density', 5, 2, 1], breach: ['Breach', 4, 4, 2],
};
const EN_EXCL = [['protection', 'fire_protection', 'blast_protection', 'projectile_protection'], ['sharpness', 'smite', 'bane_of_arthropods'],
  ['density', 'breach', 'smite', 'bane_of_arthropods'], ['silk_touch', 'fortune'], ['depth_strider', 'frost_walker'], ['infinity', 'mending'],
  ['multishot', 'piercing'], ['riptide', 'loyalty'], ['riptide', 'channeling']];
const ARMOR = ['protection', 'fire_protection', 'blast_protection', 'projectile_protection', 'thorns', 'unbreaking', 'mending', 'binding_curse', 'vanishing_curse'];
const TOOL = ['efficiency', 'silk_touch', 'fortune', 'unbreaking', 'mending', 'vanishing_curse'];
const EN_ITEMS = {
  sword: ['Sword', 'netherite_sword', ['sharpness', 'smite', 'bane_of_arthropods', 'knockback', 'fire_aspect', 'looting', 'sweeping_edge', 'unbreaking', 'mending', 'vanishing_curse']],
  pickaxe: ['Pickaxe', 'netherite_pickaxe', TOOL], axe: ['Axe', 'netherite_axe', ['sharpness', 'smite', 'bane_of_arthropods', ...TOOL]],
  shovel: ['Shovel', 'netherite_shovel', TOOL], hoe: ['Hoe', 'netherite_hoe', TOOL],
  helmet: ['Helmet', 'netherite_helmet', [...ARMOR, 'respiration', 'aqua_affinity']], chestplate: ['Chestplate', 'netherite_chestplate', ARMOR],
  leggings: ['Leggings', 'netherite_leggings', [...ARMOR, 'swift_sneak']], boots: ['Boots', 'netherite_boots', [...ARMOR, 'feather_falling', 'depth_strider', 'frost_walker', 'soul_speed']],
  bow: ['Bow', 'bow', ['power', 'punch', 'flame', 'infinity', 'unbreaking', 'mending', 'vanishing_curse']],
  crossbow: ['Crossbow', 'crossbow', ['multishot', 'piercing', 'quick_charge', 'unbreaking', 'mending', 'vanishing_curse']],
  trident: ['Trident', 'trident', ['impaling', 'loyalty', 'riptide', 'channeling', 'unbreaking', 'mending', 'vanishing_curse']],
  mace: ['Mace', 'mace', ['density', 'breach', 'smite', 'bane_of_arthropods', 'wind_burst', 'fire_aspect', 'unbreaking', 'mending', 'vanishing_curse']],
  rod: ['Fishing Rod', 'fishing_rod', ['luck_of_the_sea', 'lure', 'unbreaking', 'mending', 'vanishing_curse']],
  elytra: ['Elytra', 'elytra', ['unbreaking', 'mending', 'binding_curse', 'vanishing_curse']],
};
// sensible "god" picks per item (curses never)
const EN_BEST = { sword: ['sharpness', 'looting', 'fire_aspect', 'sweeping_edge', 'unbreaking', 'mending', 'knockback'], pickaxe: ['efficiency', 'fortune', 'unbreaking', 'mending'],
  axe: ['efficiency', 'sharpness', 'unbreaking', 'mending', 'silk_touch'], shovel: ['efficiency', 'unbreaking', 'mending', 'silk_touch'], hoe: ['efficiency', 'fortune', 'unbreaking', 'mending'],
  helmet: ['protection', 'respiration', 'aqua_affinity', 'unbreaking', 'mending'], chestplate: ['protection', 'unbreaking', 'mending'],
  leggings: ['protection', 'swift_sneak', 'unbreaking', 'mending'], boots: ['protection', 'feather_falling', 'depth_strider', 'soul_speed', 'unbreaking', 'mending'],
  bow: ['power', 'punch', 'flame', 'infinity', 'unbreaking'], crossbow: ['piercing', 'quick_charge', 'unbreaking', 'mending'],
  trident: ['impaling', 'loyalty', 'channeling', 'unbreaking', 'mending'], mace: ['density', 'wind_burst', 'fire_aspect', 'unbreaking', 'mending'],
  rod: ['luck_of_the_sea', 'lure', 'unbreaking', 'mending'], elytra: ['unbreaking', 'mending'] };
const EP = { item: 'sword', sel: {}, work: 0, res: null };
const roman = n => ['', 'I', 'II', 'III', 'IV', 'V'][n] || n;
const enConflict = (a, b) => a !== b && EN_EXCL.some(g => g.includes(a) && g.includes(b));

function enchPlan(itemWork, books) {
  const n = books.length, IT = 1 << n, FULL = (1 << (n + 1)) - 1, LIMIT = 39;
  const pwp = w => (1 << w) - 1;
  const val = new Array(FULL + 1).fill(0);
  for (let m = 1; m <= FULL; m++) for (let i = 0; i < n; i++) if (m & (1 << i)) val[m] += books[i].v;
  const best = Array.from({ length: FULL + 1 }, () => new Map());
  books.forEach((b, i) => best[1 << i].set(0, { cost: 0, max: 0 }));
  best[IT].set(itemWork, { cost: 0, max: 0 });
  const pc = m => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
  const masks = [...Array(FULL + 1).keys()].filter(m => pc(m) >= 2).sort((a, b) => pc(a) - pc(b));
  for (const m of masks) {
    const out = best[m];
    for (let B = (m - 1) & m; B > 0; B = (B - 1) & m) {
      const A = m ^ B;
      if (!A || (B & IT)) continue;
      for (const [wa, ea] of best[A]) for (const [wb, eb] of best[B]) {
        const step = val[B] + pwp(wa) + pwp(wb);
        if (step > LIMIT) continue;
        const w = Math.max(wa, wb) + 1, cost = ea.cost + eb.cost + step, mx = Math.max(ea.max, eb.max, step);
        const cur = out.get(w);
        if (!cur || cost < cur.cost || (cost === cur.cost && mx < cur.max)) out.set(w, { cost, max: mx, A, B, wa, wb, step });
      }
    }
  }
  let fin = null, fw = 0;
  for (const [w, e] of best[FULL]) if (!fin || e.cost < fin.cost || (e.cost === fin.cost && w < fw)) { fin = e; fw = w; }
  if (!fin) return null;
  const steps = [];
  const desc = m => { const it = !!(m & IT), en = []; books.forEach((b, i) => { if (m & (1 << i)) en.push(b.label); }); return { item: it, en }; };
  const walk = (m, w) => { const e = best[m].get(w); if (!e.A) return; walk(e.A, e.wa); walk(e.B, e.wb); steps.push({ t: desc(e.A), s: desc(e.B), cost: e.step, work: w }); };
  walk(FULL, fw);
  return { steps, total: fin.cost, max: fin.max, work: fw };
}
function enchRun() {
  const ids = Object.keys(EP.sel).filter(k => EN_ITEMS[EP.item][2].includes(k));
  if (!ids.length) { EP.res = null; return; }
  const books = ids.map(k => ({ id: k, label: EN[k][0] + (EN[k][1] > 1 ? ' ' + roman(EP.sel[k]) : ''), v: EP.sel[k] * EN[k][3] }));
  EP.res = enchPlan(EP.work, books);
}
P.ench = {
  key: () => 'ench' + MV,
  html() {
    const it = EN_ITEMS[EP.item], name = it[0];
    const chosen = Object.keys(EP.sel);
    const r = EP.res;
    const chip = d => d.item ? `<span class="en-chip item">${mIcon('minecraft:' + it[1], 22)}${esc(name)}${d.en.length ? ' + ' + d.en.map(esc).join(', ') : ''}</span>`
      : `<span class="en-chip">${mIcon('minecraft:enchanted_book', 22)}${d.en.map(esc).join(' + ')}</span>`;
    return head('Enchanting Planner', 'Pick an item and the enchantments you want. It works out the cheapest order to combine the books on an anvil (Java Edition), so you never hit "Too Expensive!".') +
    `<div class="card"><span class="lbl">Item</span><div class="en-items mt">${Object.entries(EN_ITEMS).map(([k, v]) => `<button class="en-item${k === EP.item ? ' on' : ''}" data-x="enitem" data-v="${k}">${mIcon('minecraft:' + v[1], 30)}<span>${v[0]}</span></button>`).join('')}</div></div>
    <div class="grid g-main mt"><div class="card"><div class="card-h"><div><h3>Enchantments</h3><p>One book each, at the level you pick. Clashing ones are greyed out.</p></div><div class="row">${xb('Best set', 'enbest', '', 'sm', 'star')}${xb('Clear', 'enclear', '', 'sm', 'x')}</div></div>
      <div class="en-list">${it[2].map(k => { const e = EN[k], on = k in EP.sel, bad = !on && chosen.some(c => enConflict(c, k)); return `<div class="en-row${on ? ' on' : ''}${bad ? ' bad' : ''}">
        <button class="cb${on ? ' on' : ''}" data-x="entog" data-k="${k}" ${bad ? 'disabled' : ''}></button><b data-x="entog" data-k="${k}">${e[0]}</b>${k.endsWith('curse') ? '<span class="badge off">curse</span>' : ''}
        <span class="dim mono" style="font-size:11px" title="Anvil cost per level (book / item)">×${e[3]}</span>
        ${e[1] > 1 ? `<select class="inp en-lv" data-xc="enlv" data-k="${k}" ${on ? '' : 'disabled'}>${Array.from({ length: e[1] }, (_, i) => `<option value="${i + 1}"${(EP.sel[k] || e[1]) === i + 1 ? ' selected' : ''}>${roman(i + 1)}</option>`).join('')}</select>` : '<span class="en-lv dim mono">I</span>'}</div>`; }).join('')}</div>
      <div class="field mt"><span class="lbl">Times this ${esc(name.toLowerCase())} has already been on an anvil</span>${xseg([[0, 'New'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], EP.work, 'enwork')}</div></div>
    <div class="card glow" style="align-self:start">${!chosen.length ? '<div class="empty" style="padding:50px 10px">Pick some enchantments to get the order.</div>' : !r ? `<div class="empty" style="padding:40px 10px"><b class="off-t">Too Expensive!</b><br>There's no order that keeps every step at 39 levels or less. Remove an enchantment or start with a fresh ${esc(name.toLowerCase())}.</div>` :
      `<div class="grid g3" style="gap:10px"><div class="mini"><span class="lbl">Total</span><b class="big" style="font-size:26px">${r.total}<small class="dim" style="font-size:12px"> lvls</small></b></div>
        <div class="mini"><span class="lbl">Biggest step</span><b class="big" style="font-size:26px;color:var(${r.max >= 30 ? '--warn' : '--ok'})">${r.max}</b></div><div class="mini"><span class="lbl">Anvil uses</span><b class="big" style="font-size:26px">${r.steps.length}</b></div></div>
      <div class="en-steps mt">${r.steps.map((s, i) => `<div class="en-step"><div class="st-n">${i + 1}</div><div style="flex:1;min-width:0"><div class="en-line">${chip(s.t)}<span class="en-plus">+</span>${chip(s.s)}</div>
        <span class="dim" style="font-size:12px">Left slot + right slot</span></div><div class="en-cost"><b>${s.cost}</b><span>levels</span></div></div>`).join('')}</div>
      <p class="src-note mt">${ic('link')} Java Edition rules from the <a href="https://minecraft.wiki/w/Anvil_mechanics" target="_blank">Minecraft Wiki</a>: book cost = level × multiplier, plus 2ⁿ−1 for each side's prior anvil uses. Final item will have ${r.work} anvil uses.</p>`}</div></div>`;
  }
};
X.enitem = t => { EP.item = t.dataset.v; EP.sel = {}; EP.res = null; refresh(); };
X.entog = t => { const k = t.dataset.k; if (k in EP.sel) delete EP.sel[k]; else if (!Object.keys(EP.sel).some(c => enConflict(c, k))) EP.sel[k] = EN[k][1]; enchRun(); refresh(); };
X.enlv = t => { EP.sel[t.dataset.k] = +t.value; enchRun(); refresh(); };
X.enwork = t => { EP.work = +t.dataset.v; enchRun(); refresh(); };
X.enclear = () => { EP.sel = {}; EP.res = null; refresh(); };
X.enbest = () => { EP.sel = {}; (EN_BEST[EP.item] || []).forEach(k => { if (!Object.keys(EP.sel).some(c => enConflict(c, k))) EP.sel[k] = EN[k][1]; }); enchRun(); refresh(); };
(() => { const g = NAV.find(x => x[0] === 'MINECRAFT'); if (g && !g[1].some(x => x[0] === 'ench')) g[1].push(['ench', 'Enchanting Planner', 'star']);
  ORDER.length = 0; NAV.forEach(g2 => g2[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav(); })();


/* ================================================================== Desktop cleaner */
Object.assign(IC, { desk: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>', flask: '<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21.5h11.6a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7 15h10"/>' });
const DK = { name: null };
const CAT_IC = { Images: 'img', Videos: 'cam', Audio: 'zap', Documents: 'text', Archives: 'folder', Installers: 'zap', Code: 'key', Other: 'folder' };
P.desk = {
  key: s => JSON.stringify(s.desk || {}),
  html(s) {
    const d = s.desk || { files: [], cats: {}, folder: 'Desktop Files' };
    const cats = Object.entries(d.cats || {}).sort((a, b) => b[1] - a[1]);
    return head('Desktop Cleaner', 'One click puts every loose file on your Desktop into tidy folders by type. Shortcuts stay where they are, and you can undo it.',
      `<div class="row">${d.undo ? dxb('Undo last clean', 'desk_undo', '', 'refresh') : ''}${dxb('Clean desktop', 'desk_clean', 'pri', 'check')}</div>`) +
    `${d.last ? `<div class="card mt" style="padding:12px 16px;margin:0 0 16px">${ic('check')} ${esc(d.last)}</div>` : ''}
    <div class="grid g4"><div class="card stat glow"><span class="lbl">Loose files</span><div class="val">${d.files.length}</div><div class="sub">${esc(d.total || '0 B')}</div></div>
      <div class="card" style="grid-column:span 3"><span class="lbl">Goes into</span><div class="row mt" style="flex-wrap:nowrap"><span class="mono dim" style="white-space:nowrap">${esc(d.path || 'Desktop')}\\</span>
        <input class="inp mono" style="flex:1" data-xi="dkname" value="${esc(DK.name ?? d.folder)}">${xb('Save', 'dksave', '', 'sm', 'check')}</div>
        <p class="dim" style="margin:10px 0 0;font-size:12.5px">Inside it: ${['Images', 'Videos', 'Audio', 'Documents', 'Archives', 'Installers', 'Code', 'Other'].join(' · ')}</p></div></div>
    <div class="grid g-main mt"><div class="card"><div class="card-h"><div><h3>Will be moved</h3><p>${d.files.length ? 'Everything below, sorted by type' : ''}</p></div></div>
      ${d.files.length ? `<table class="tbl"><thead><tr><th>File</th><th>Into</th><th style="text-align:right">Size</th></tr></thead><tbody>${d.files.map(f => `<tr><td style="max-width:380px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</td><td><span class="badge acc">${esc(f.cat)}</span></td><td class="mono dim" style="text-align:right">${esc(f.size)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Your desktop is already clean.</div>'}</div>
      <div class="card" style="align-self:start"><div class="card-h"><div><h3>By type</h3></div></div>${cats.length ? cats.map(([c, n]) => `<div class="bar-row"><div class="t"><span>${ic(CAT_IC[c] || 'folder')} ${esc(c)}</span><span>${n}</span></div><div class="bar"><i style="width:${Math.round(n * 100 / d.files.length)}%"></i></div></div>`).join('') : '<div class="empty">Nothing to sort.</div>'}</div></div>`;
  }
};
const dxb = (label, n, cls = '', icon = '') => `<button class="btn ${cls}" data-x="dkdo" data-n="${n}">${icon ? ic(icon) : ''}${label}</button>`;
X.dkdo = t => cmd({ cmd: 'do', name: t.dataset.n });
X.dkname = t => { DK.name = t.value; };
X.dksave = () => { if (DK.name == null) return; cmd({ cmd: 'do', name: 'desk_folder', arg: DK.name }); DK.name = null; toast('Folder name saved'); };

/* ================================================================== Minecraft: brewing guide (Java Edition) */
// recipes and durations: Minecraft Wiki "Brewing" (Java). [name, ingredient, from, [normal, extended, level II], what it does]
const BREW = {
  swiftness: ['Swiftness', 'sugar', 'awkward', ['3:00', '8:00', '1:30'], 'Run faster (Speed)'],
  slowness: ['Slowness', 'fermented_spider_eye', 'swiftness', ['1:30', '4:00', '0:20'], 'Slows the target. Also from Leaping'],
  leaping: ['Leaping', 'rabbit_foot', 'awkward', ['3:00', '8:00', '1:30'], 'Jump higher (Jump Boost)'],
  strength: ['Strength', 'blaze_powder', 'awkward', ['3:00', '8:00', '1:30'], 'More melee damage'],
  healing: ['Healing', 'glistering_melon_slice', 'awkward', ['instant', '', 'instant'], 'Heals right away'],
  harming: ['Harming', 'fermented_spider_eye', 'healing', ['instant', '', 'instant'], 'Instant damage. Also from Poison'],
  poison: ['Poison', 'spider_eye', 'awkward', ['0:45', '1:30', '0:21'], 'Damage over time'],
  regeneration: ['Regeneration', 'ghast_tear', 'awkward', ['0:45', '1:30', '0:22'], 'Heals over time'],
  fire_resistance: ['Fire Resistance', 'magma_cream', 'awkward', ['3:00', '8:00', ''], 'Immune to fire and lava'],
  water_breathing: ['Water Breathing', 'pufferfish', 'awkward', ['3:00', '8:00', ''], 'Breathe underwater'],
  night_vision: ['Night Vision', 'golden_carrot', 'awkward', ['3:00', '8:00', ''], 'See in the dark'],
  invisibility: ['Invisibility', 'fermented_spider_eye', 'night_vision', ['3:00', '8:00', ''], 'Mobs can\'t see you (armor still shows)'],
  slow_falling: ['Slow Falling', 'phantom_membrane', 'awkward', ['1:30', '4:00', ''], 'Fall slowly, no fall damage'],
  turtle_master: ['Turtle Master', 'turtle_helmet', 'awkward', ['0:20', '0:40', '0:20'], 'Slowness IV + Resistance III (II: VI + IV)'],
  weakness: ['Weakness', 'fermented_spider_eye', 'water', ['1:30', '4:00', ''], 'Less melee damage. Cures zombie villagers with a golden apple'],
  wind_charging: ['Wind Charging', 'breeze_rod', 'awkward', ['3:00', '', ''], 'Burst of wind when you die'],
  weaving: ['Weaving', 'cobweb', 'awkward', ['3:00', '', ''], 'Leaves cobwebs when you die'],
  oozing: ['Oozing', 'slime_block', 'awkward', ['3:00', '', ''], 'Spawns slimes when you die'],
  infestation: ['Infestation', 'stone', 'awkward', ['3:00', '', ''], 'Chance to spawn silverfish when hit'],
};
const BREW_NEG = new Set(['slowness', 'harming', 'poison', 'weakness', 'wind_charging', 'weaving', 'oozing', 'infestation']);
const BR = { sel: 'strength', mod: 0, form: 'drink', n: 3 };
const ITN = { sugar: 'Sugar', fermented_spider_eye: 'Fermented Spider Eye', rabbit_foot: "Rabbit's Foot", blaze_powder: 'Blaze Powder', glistering_melon_slice: 'Glistering Melon Slice',
  spider_eye: 'Spider Eye', ghast_tear: 'Ghast Tear', magma_cream: 'Magma Cream', pufferfish: 'Pufferfish', golden_carrot: 'Golden Carrot', phantom_membrane: 'Phantom Membrane',
  turtle_helmet: 'Turtle Shell', breeze_rod: 'Breeze Rod', cobweb: 'Cobweb', slime_block: 'Slime Block', stone: 'Stone', nether_wart: 'Nether Wart', redstone: 'Redstone Dust',
  glowstone_dust: 'Glowstone Dust', gunpowder: 'Gunpowder', dragon_breath: "Dragon's Breath", glass_bottle: 'Glass Bottle' };
function brewChain(k) {          // list of [ingredient, result label] from a water bottle
  if (k === 'water') return [];
  if (k === 'awkward') return [['nether_wart', 'Awkward Potion']];
  const p = BREW[k];
  return [...brewChain(p[2]), [p[1], 'Potion of ' + p[0]]];
}
const quarter = t => { const m = /^(\d+):(\d+)/.exec(t || ''); if (!m) return t; const s = Math.round((+m[1] * 60 + +m[2]) / 4); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
P.brew = {
  key: () => 'brew' + MV,
  html() {
    const p = BREW[BR.sel], t = p[3];
    if (BR.mod === 1 && !t[1]) BR.mod = 0;
    if (BR.mod === 2 && !t[2]) BR.mod = 0;
    const steps = brewChain(BR.sel);
    if (BR.mod === 1) steps.push(['redstone', 'Extended (' + t[1] + ')']);
    const lv2 = BR.sel === 'slowness' ? ' IV' : ' II';
    if (BR.mod === 2) steps.push(['glowstone_dust', p[0] + lv2]);
    if (BR.form !== 'drink') steps.push(['gunpowder', 'Splash ' + p[0]]);
    if (BR.form === 'linger') steps.push(['dragon_breath', 'Lingering ' + p[0]]);
    let dur = t[BR.mod] || t[0];
    if (BR.form === 'linger') dur = quarter(dur);
    const batches = Math.ceil(BR.n / 3), fuel = Math.ceil(batches * steps.length / 20);
    const shop = [['glass_bottle', batches * 3], ...steps.map(s => [s[0], batches]), ['blaze_powder', fuel]];
    const merged = {}; shop.forEach(([i, q]) => merged[i] = (merged[i] || 0) + q);
    const card = k => { const b = BREW[k]; return `<button class="br-p${k === BR.sel ? ' on' : ''}${BREW_NEG.has(k) ? ' neg' : ''}" data-x="brsel" data-v="${k}">${mIcon('minecraft:' + b[1], 26)}<span><b>${b[0]}</b><em>${b[3][0]}</em></span></button>`; };
    return head('Brewing Guide', 'Pick a potion and get the full brewing chain, what goes in each slot, and a shopping list (Java Edition).') +
    `<div class="grid g-main"><div class="card"><span class="lbl">Good potions</span><div class="br-grid mt">${Object.keys(BREW).filter(k => !BREW_NEG.has(k)).map(card).join('')}</div>
      <span class="lbl" style="display:block;margin-top:16px">Throwables & death effects</span><div class="br-grid mt">${Object.keys(BREW).filter(k => BREW_NEG.has(k)).map(card).join('')}</div></div>
    <div class="grid" style="align-content:start"><div class="card glow"><div class="card-h"><div><h3 style="font-size:19px">${(BR.form === 'splash' ? 'Splash ' : BR.form === 'linger' ? 'Lingering ' : '') + 'Potion of ' + p[0]}${BR.mod === 2 ? lv2 : ''}</h3><p>${esc(p[4])}</p></div>
        <div class="mini" style="padding:8px 14px;text-align:right"><span class="lbl">Lasts</span><b style="font-size:20px">${esc(dur)}</b></div></div>
      <div class="row">${xseg([[0, 'Normal'], ...(t[1] ? [[1, 'Longer']] : []), ...(t[2] ? [[2, 'Stronger (II)']] : [])], BR.mod, 'brmod')}${xseg([['drink', 'Drink'], ['splash', 'Splash'], ['linger', 'Lingering']], BR.form, 'brform')}</div>
      <div class="br-chain mt"><div class="br-step start">${mIcon('minecraft:potion', 30)}<b>Water Bottle</b><span>Glass bottle filled at water</span></div>
        ${steps.map((s, i) => `<div class="br-arrow">${mIcon('minecraft:' + s[0], 24)}<span>+ ${esc(ITN[s[0]] || s[0])}</span></div><div class="br-step${i === steps.length - 1 ? ' end' : ''}">${mIcon('minecraft:' + (s[0] === 'gunpowder' ? 'splash_potion' : s[0] === 'dragon_breath' ? 'lingering_potion' : 'potion'), 30)}<b>${esc(s[1])}</b><span>step ${i + 1}</span></div>`).join('')}</div>
      <p class="dim" style="font-size:12.5px;margin:12px 0 0">Put the ingredient in the top slot and up to 3 bottles in the bottom slots. Every step brews all 3 at once. ${BR.form === 'linger' ? 'Lingering potions last a quarter as long as the drinkable one.' : ''}</p></div>
    <div class="card"><div class="card-h"><div><h3>Shopping list</h3><p>For ${BR.n} potion${BR.n > 1 ? 's' : ''} (${batches} brew${batches > 1 ? 's' : ''} of 3)</p></div><input class="inp mono" type="number" min="1" max="999" style="width:90px" data-xc="brn" value="${BR.n}"></div>
      <div class="chips">${Object.entries(merged).map(([i, q]) => `<span class="chip-i">${mIcon('minecraft:' + i, 22)}${q} ${esc(ITN[i] || i)}${i === 'blaze_powder' ? ' <em>fuel, 20 brews each</em>' : ''}</span>`).join('')}</div>
      <p class="src-note mt">${ic('link')} Recipes and times from the <a href="https://minecraft.wiki/w/Brewing" target="_blank">Minecraft Wiki</a> (Java Edition).</p></div></div></div>`;
  }
};
X.brsel = t => { BR.sel = t.dataset.v; refresh(); };
X.brmod = t => { BR.mod = +t.dataset.v; refresh(); };
X.brform = t => { BR.form = t.dataset.v; refresh(); };
X.brn = t => { BR.n = Math.max(1, Math.min(999, parseInt(t.value, 10) || 1)); refresh(); };
(() => {
  const mc = NAV.find(x => x[0] === 'MINECRAFT'), fl = NAV.find(x => x[0] === 'FILES');
  if (mc && !mc[1].some(x => x[0] === 'brew')) mc[1].push(['brew', 'Brewing Guide', 'flask']);
  if (fl && !fl[1].some(x => x[0] === 'desk')) fl[1].push(['desk', 'Desktop Cleaner', 'desk']);
  ORDER.length = 0; NAV.forEach(g => g[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();


/* ================================================================== APPS: Discord, Medal clips, Steam, Brave */
Object.assign(IC, {
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  steam: '<circle cx="12" cy="12" r="10"/><circle cx="15.5" cy="9.5" r="2.5"/><path d="m2.5 14 6 2.5M8.5 16.5a2 2 0 1 0 3.5-1.8"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  film: '<rect x="2" y="2" width="20" height="20" rx="2.5"/><path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5"/>',
  cut: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  hdd: '<path d="M22 12H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/><path d="M6 16h.01M10 16h.01"/>',
});
const DCP = { enter: true };
store.get('discord_prefs').then(o => { if (o && typeof o.enter === 'boolean') DCP.enter = o.enter; }).catch(() => {});
const doCmd = (name, arg = '') => cmd({ cmd: 'do', name, arg: String(arg) });
X.xdo = t => doCmd(t.dataset.n, t.dataset.a ?? '');
const xa = (label, n, a = '', cls = '', icon = '', extra = '') => `<button class="btn ${cls}" data-x="xdo" data-n="${n}" data-a="${esc(a)}" ${extra}>${icon ? ic(icon) : ''}${label}</button>`;
const ago = ts => { if (!ts) return 'never'; const s = Date.now() / 1000 - ts; return s < 3600 ? Math.max(1, s / 60 | 0) + 'm ago' : s < 86400 ? (s / 3600 | 0) + 'h ago' : s < 86400 * 30 ? (s / 86400 | 0) + 'd ago' : new Date(ts * 1000).toLocaleDateString(); };
const hrs = m => m >= 60 ? (m / 60).toFixed(m >= 600 ? 0 : 1) + ' h' : m + ' min';

/* ---------------- Medal clips inside the Gallery */
const GS = { q: '', names: null, info: null };
async function gsSearch() { try { const r = await getJ('/api/gallery/search?q=' + encodeURIComponent(GS.q)); GS.names = new Set(r.names); GS.info = r; } catch (e) {} lastKey = ''; render(false); const i = document.querySelector('[data-xi=gsq]'); if (i && document.activeElement !== i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
X.gsq = t => { GS.q = t.value; clearTimeout(X._gs); X._gs = setTimeout(gsSearch, 200); };
const GV = { mode: 'shots', clips: null, sel: null, loading: false, trim: null, q: '', game: '' };
async function clipsLoad(force) {
  if (GV.loading) return;
  GV.loading = true;
  try { GV.clips = await getJ('/api/medal/clips' + (force ? '?force=1' : '')); } catch (e) { GV.clips = { error: e.message, clips: [] }; }
  GV.loading = false; refresh();
}
const clipSrc = c => `/api/medal/file?i=${c.id}&t=${TOKEN}`;
const fmtT = s => { s = Math.max(0, s); return `${s / 60 | 0}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
function clipsHtml() {
  if (!GV.clips) { clipsLoad(); return '<div class="empty">Loading your Medal clips...</div>'; }
  const d = GV.clips;
  if (d.error) return `<div class="empty">Couldn't read Medal clips: ${esc(d.error)}</div>`;
  const fold = `<p class="dim" style="font-size:12px;margin:0 0 10px">Clip folders: <span class="mono">${esc((d.folders || []).join('  ·  '))}</span> ${xb('Change', 'clfold', '', 'sm', 'folder')}</p>`;
  if (!d.found && !d.clips.length) return fold + `<div class="card empty" style="padding:50px">Medal's clip list wasn't found at <span class="mono">${esc(d.store || '%APPDATA%\\Medal\\store')}</span>.<br>Open Medal once, then press Refresh.</div>`;
  const games = [...new Set(d.clips.map(c => c.game).filter(Boolean))].sort();
  const q = GV.q.toLowerCase();
  const list = d.clips.filter(c => (!GV.game || c.game === GV.game) && (!q || (c.title + ' ' + c.game).toLowerCase().includes(q)));
  const sel = d.clips.find(c => c.id === GV.sel);
  return fold + `<div class="grid g-main"><div class="card"><div class="row" style="margin-bottom:12px;flex-wrap:nowrap"><input class="inp" style="flex:1" placeholder="Search ${d.clips.length} clips..." data-xi="clq" value="${esc(GV.q)}">
      <select class="inp" style="width:180px" data-xc="clgame"><option value="">All games</option>${games.map(g => `<option${g === GV.game ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select>${xb('', 'clref', 'title="Refresh"', 'sm', 'refresh')}</div>
    ${list.length ? `<div class="clipg">${list.slice(0, 300).map(c => `<button class="clip-t${c.id === GV.sel ? ' on' : ''}" data-x="clopen" data-id="${c.id}" title="${c.url ? 'Click: open this clip on Medal' : 'Not uploaded to Medal: plays here'}">
      ${c.hasThumb ? `<img loading="lazy" src="/api/medal/thumb?i=${c.id}&t=${TOKEN}" alt="">` : `<video preload="metadata" muted src="${clipSrc(c)}#t=1"></video>`}
      <span class="clip-play">${ic('play')}</span>${c.url ? '<span class="clip-up" title="On medal.tv">MEDAL</span>' : ''}
      <span class="gal-cap"><b>${esc(c.title)}</b>${esc(c.game || '')} · ${ago(c.time)}</span></button>`).join('')}</div>` : '<div class="empty">No clips match.</div>'}</div>
  <div class="card glow" style="align-self:start;position:sticky;top:0">${sel ? clipSide(sel, d) : '<div class="empty">Click a clip. Uploaded clips open right on Medal; the rest play here.</div>'}</div></div>`;
}
function clipSide(c, d) {
  const tr = GV.trim && GV.trim.id === c.id ? GV.trim : null;
  const op = (label, o, icon) => `<button class="btn sm${tr && tr.busy === o ? ' pri' : ''}" data-x="edop" data-op="${o}" ${tr && tr.busy ? 'disabled' : ''}>${ic(icon)}${tr && tr.busy === o ? 'Working...' : label}</button>`;
  const big = c.size > 20 * 1024 * 1024;
  return `<video id="clipV" class="gal-big" controls autoplay src="${clipSrc(c)}" style="width:100%;background:#000"></video>
    <h3 style="margin:12px 0 2px;font-size:15px">${esc(c.title)}</h3><p class="dim mono" style="margin:0 0 12px;font-size:12px">${esc(c.game || 'Unknown game')} · ${new Date(c.time * 1000).toLocaleString()} · ${esc(c.sizeH)}</p>
    ${tr ? `<div class="trim mt"><div class="row" style="justify-content:space-between"><span class="lbl">Edit a part</span><span class="mono acc" id="trimLen">${fmtT(tr.end - tr.start)}</span></div>
        <div class="row mt" style="gap:6px">${xb('Start here', 'trset', 'data-k="start"', 'sm', 'down')}<span class="mono" id="trS">${fmtT(tr.start)}</span><span style="flex:1"></span><span class="mono" id="trE">${fmtT(tr.end)}</span>${xb('End here', 'trset', 'data-k="end"', 'sm', 'down')}</div>
        <div class="ed-ops mt">${op('Trim', 'trim', 'cut')}${op('GIF', 'gif', 'img')}${op('Sound', 'sound', 'zap')}${op('Slow-mo ½×', 'slow50', 'timer')}${op('Slow-mo ¼×', 'slow25', 'timer')}${op('Speed 2×', 'fast2', 'play')}${op('Reverse', 'reverse', 'refresh')}</div>
        <div class="row mt">${xseg([[0, 'Fast trim'], [1, 'Exact trim']], tr.exact ? 1 : 0, 'trexact')}<span style="flex:1"></span>${xb('Done', 'trcancel', '', 'sm')}</div>
        <p class="dim" style="font-size:11.5px;margin:8px 0 0">Play to a spot, then press Start here / End here, and pick what to make. GIFs stay under 20 MB. Sounds go to the Soundboard.</p></div>` : ''}
    <div class="grid g2 mt" style="gap:8px">${c.url ? xa('Open on Medal', 'x_open', c.url, 'pri', 'ext') : xa('Open Medal app', 'x_medal', '', '', 'ext')}
      ${xb(GV.dcBusy === c.id ? 'Shrinking...' : 'Send to Discord', 'clsend', `data-id="${c.id}" title="${big ? 'Over 20 MB: a smaller copy is made first' : ''}"`, '', 'send')}${d.ffmpeg ? xb('Edit', 'trstart', `data-id="${c.id}"`, '', 'cut') : `<button class="btn" disabled title="Needs ffmpeg: install it on the File Converter page">${ic('cut')}Edit</button>`}
      ${xb('Make GIF', 'clgif', `data-id="${c.id}"`, '', 'img')}${xa('Show in folder', 'x_show', c.file, '', 'folder')}${xa('Copy path', 'x_copypath', c.file, '', 'copy')}${c.url ? xa('Copy Medal link', 'x_copypath', c.url, '', 'link') : ''}</div>
    ${big ? '<p class="dim" style="font-size:12px;margin:10px 0 0">Over 20 MB: Send to Discord makes a smaller copy first.</p>' : ''}
    ${c.url ? '' : '<p class="dim" style="font-size:12px;margin:10px 0 0">This clip isn\'t uploaded, so it has no Medal page yet.</p>'}`;
}
X.edop = async t => {
  const tr = GV.trim; if (!tr || tr.busy) return;
  tr.busy = t.dataset.op; refresh();
  try {
    const r = await postJ('/api/medal/edit', { id: tr.id, start: tr.start, end: tr.end, op: tr.busy, exact: tr.exact });
    if (r.error) throw new Error(r.error);
    toast((tr.busy === 'sound' ? 'Sound saved to the Soundboard' : 'Saved') + ' (' + r.size + ')'); sfx('on');
    if (tr.busy !== 'sound') { GV.clips = null; clipsLoad(true); }
  } catch (e) { toast('Failed: ' + e.message, true); }
  tr.busy = false; refresh();
};
X.clgif = async t => {
  const v = $('#clipV'), c = GV.clips.clips.find(x => x.id === t.dataset.id), dur = v && v.duration ? v.duration : (c.dur || 10);
  toast('Making a GIF...');
  try { const r = await postJ('/api/medal/edit', { id: c.id, start: 0, end: Math.min(dur, 30), op: 'gif' }); if (r.error) throw new Error(r.error); toast('GIF saved (' + r.size + ')' + (dur > 30 ? ' · first 30 s' : '')); sfx('on'); GV.clips = null; clipsLoad(true); }
  catch (e) { toast('GIF failed: ' + e.message, true); }
};
X.clsend = async t => {
  const c = GV.clips.clips.find(x => x.id === t.dataset.id);
  if (!c || GV.dcBusy) return;
  if (c.size > 20 * 1024 * 1024) {
    GV.dcBusy = c.id; refresh(); toast('Over 20 MB: making a smaller copy...');
    try { const r = await postJ('/api/medal/discord', { id: c.id }); if (r.error) throw new Error(r.error); GV.dcBusy = null; refresh(); toast(`Shrunk ${r.was} → ${r.size}`); doCmd('dc_send', (DCP.enter ? '1|' : '0|') + r.file); }
    catch (e) { GV.dcBusy = null; refresh(); toast('Couldn\'t shrink it: ' + e.message, true); }
  } else doCmd('dc_send', (DCP.enter ? '1|' : '0|') + c.file);
};
X.clopen = t => {
  const c = GV.clips.clips.find(x => x.id === t.dataset.id);
  if (!c) return;
  GV.sel = c.id; if (GV.trim && GV.trim.id !== c.id) GV.trim = null;
  if (c.url) doCmd('x_open', c.url);
  refresh();
};
X.clfold = async () => {
  const cur = (GV.clips && GV.clips.folders || []).join('; ');
  const v = await nxPrompt('Folders with your Medal clips (separate with ;). Game folders inside them are found automatically.', cur, 'Medal clip folders');
  if (v == null) return;
  await postJ('/api/medal/folders', { folders: v.split(';').map(x => x.trim()).filter(Boolean) });
  GV.clips = null; clipsLoad(true);
};
X.clq = t => { GV.q = t.value; clearTimeout(X._clq); X._clq = setTimeout(refresh, 120); };
X.clgame = t => { GV.game = t.value; refresh(); };
X.clref = () => { GV.clips = null; clipsLoad(true); };
X.gvmode = t => { GV.mode = t.dataset.v; lastKey = ''; render(true); };
X.trstart = t => { const v = $('#clipV'); GV.trim = { id: t.dataset.id, start: 0, end: v && v.duration ? v.duration : 30, exact: false }; refresh(); };
X.trset = t => { const v = $('#clipV'); if (!v || !GV.trim) return; GV.trim[t.dataset.k] = v.currentTime; if (GV.trim.end <= GV.trim.start) GV.trim.end = Math.min(v.duration || GV.trim.start + 5, GV.trim.start + 5); ['trS', 'trE', 'trimLen'].forEach((id, i) => { const el = $('#' + id); if (el) el.textContent = fmtT(i === 0 ? GV.trim.start : i === 1 ? GV.trim.end : GV.trim.end - GV.trim.start); }); };
X.trexact = t => { GV.trim.exact = t.dataset.v === '1'; refresh(); };
X.trcancel = () => { GV.trim = null; refresh(); };
X.trsave = async () => {
  const tr = GV.trim;
  if (!tr || tr.busy) return;
  tr.busy = true; refresh();
  try { const r = await postJ('/api/medal/trim', { id: tr.id, start: tr.start, end: tr.end, exact: tr.exact }); if (r.error) throw new Error(r.error); toast('Trimmed clip saved (' + r.size + ')'); sfx('on'); GV.trim = null; GV.clips = null; clipsLoad(true); }
  catch (e) { toast('Trim failed: ' + e.message, true); tr.busy = false; refresh(); }
};
(() => {
  const orig = P.gallery;
  P.gallery = {
    key: s => GV.mode !== 'clips' ? orig.key(s) + GS.q + (GS.names ? GS.names.size : '') + JSON.stringify(GS.info) : 'clips' + MV + JSON.stringify([GV.sel, GV.dcBusy, GV.trim && [GV.trim.id, GV.trim.exact, GV.trim.busy]]),
    html: s => {
      const tabs = `<div class="gv-tabs">${xseg([['shots', `${'Screenshots'}`], ['clips', 'Medal clips']], GV.mode, 'gvmode')}</div>`;
      if (GV.mode !== 'clips') {
        let s2 = s;
        if (GS.q.trim() && GS.names && s.gal) s2 = Object.assign({}, s, { gal: Object.assign({}, s.gal, { files: s.gal.files.filter(f => GS.names.has(f.name)), total: GS.names.size }) });
        const bar = `<div class="row" style="margin:-4px 0 14px;flex-wrap:nowrap"><input class="inp" style="flex:1;max-width:520px" placeholder="Search the text inside your screenshots..." data-xi="gsq" value="${esc(GS.q)}">
          <span class="dim mono" style="font-size:11.5px">${GS.info ? `${GS.info.done}/${GS.info.total} read${GS.info.busy ? ' · reading...' : ''}` : ''}</span></div>`;
        return orig.html(s2).replace('<div class="grid g-main">', tabs + bar + '<div class="grid g-main">');
      }
      return head('Gallery', 'Your Medal clips. Click one to open it on Medal (or play it here if it isn\'t uploaded).') + tabs + clipsHtml();
    }
  };
})();

/* ---------------- Steam */
const ST = { lib: null, tab: 'lib', q: '', sort: 'recent', sel: null, friends: null, deals: null, sq: '', sres: [], watch: null, settings: null, pick: null, pmode: 'any', bmp: '' };
async function steamLoad(force) {
  try { ST.lib = await getJ('/api/steam/library' + (force ? '?force=1' : '')); } catch (e) { ST.lib = { error: e.message, games: [], libs: [] }; }
  refresh();
}
const cover = (a, k = 'v') => `/api/steam/cover?a=${a}${k === 'h' ? '&k=h' : ''}&t=${TOKEN}`;
P.steam = {
  key: () => 'steam' + MV,
  html() {
    if (!ST.lib) { steamLoad(); return head('Steam', 'Reading your Steam library...') + '<div class="empty">Loading...</div>'; }
    const L = ST.lib;
    if (!L.found) return head('Steam', '') + `<div class="card empty" style="padding:50px">${L.error ? esc(L.error) : 'Steam wasn\'t found on this PC.'}</div>`;
    const recent = L.games.filter(g => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 6);
    const totalH = L.games.reduce((a, g) => a + g.minutes, 0), totalS = L.games.reduce((a, g) => a + g.size, 0);
    return head('Steam', `${L.games.length} games installed${L.user ? ' · signed in as ' + esc(L.user) : ''}`,
      `<div class="row">${xseg([['lib', 'Library'], ['disk', 'Disk space'], ['deals', 'Deals'], ['friends', 'Friends']], ST.tab, 'sttab')}${xb('', 'stref', 'title="Refresh"', 'sm', 'refresh')}</div>`) +
    (ST.tab === 'lib' ? `${recent.length ? `<span class="lbl">Recently played</span><div class="st-recent mt">${recent.map(g => `<button class="st-rc" data-x="stsel" data-a="${g.appid}" style="background-image:url('${cover(g.appid, 'h')}')"><span><b>${esc(g.name)}</b><em>${ago(g.lastPlayed)} · ${hrs(g.minutes)}</em></span><i data-x="stplay" data-a="${g.appid}" title="Play">${ic('play')}</i></button>`).join('')}</div>` : ''}
      <div class="grid g-main mt"><div class="card"><div class="row" style="flex-wrap:nowrap;margin-bottom:14px"><input class="inp" style="flex:1" placeholder="Search your games..." data-xi="stq" value="${esc(ST.q)}">${xseg([['recent', 'Recent'], ['name', 'A–Z'], ['hours', 'Hours'], ['size', 'Size']], ST.sort, 'stsort')}${xb('Pick for me', 'stpick', '', 'sm', 'play')}</div>
        ${stPickCard(L)}<div class="st-grid">${stWithExtra(stSorted(L.games), L).filter(g => !ST.q || g.name.toLowerCase().includes(ST.q.toLowerCase())).map(g => `<button class="st-g${g.appid === ST.sel ? ' on' : ''}" data-x="stsel" data-a="${g.appid}"><img loading="lazy" src="${cover(g.coverApp || g.appid)}" alt="" onerror="this.src='${cover(g.coverApp || g.appid, 'h')}';this.onerror=null"><span class="st-gn">${esc(g.name)}</span><span class="st-gh">${g.custom ? 'not on Steam' : g.minutes ? hrs(g.minutes) : 'not played'}</span></button>`).join('')}</div></div>
      <div class="card glow" style="align-self:start;position:sticky;top:0">${stSide(L)}</div></div>
      <div class="grid g3 mt"><div class="card stat"><span class="lbl">Games</span><div class="val">${L.games.length}</div></div><div class="card stat"><span class="lbl">Total playtime</span><div class="val">${Math.round(totalH / 60)}<small> h</small></div></div><div class="card stat"><span class="lbl">On disk</span><div class="val">${(totalS / 1073741824).toFixed(0)}<small> GB</small></div></div></div>`
    : ST.tab === 'disk' ? stDisk(L) : ST.tab === 'deals' ? stDeals() : stFriends());
  }
};
/* extra (non-Steam) tiles sit right after the game they belong to; "Pick for me" never launches anything by itself */
function stWithExtra(list, L) {
  const ex = (L.extra || []).slice(), out = [];
  list.forEach(g => { out.push(g); ex.filter(x => x.after === g.appid).forEach(x => out.push(x)); });
  ex.forEach(x => { if (!out.includes(x)) out.push(x); });
  return out;
}
function stCustomSide(g) {
  const bm = ST.bmp !== '' ? ST.bmp : (g.path || '');
  return `<img src="${cover(g.coverApp, 'h')}" style="width:100%;border-radius:10px;display:block" alt=""><h3 style="margin:12px 0 2px;font-size:17px">${esc(g.name)}</h3>
    <p class="dim" style="margin:0 0 12px;font-size:12.5px">The BeamNG multiplayer launcher. It is not a Steam game: start it first, then start BeamNG.</p>
    ${g.path ? `<p class="dim mono" style="margin:0 0 12px;font-size:11.5px;word-break:break-all">${esc(g.path)}</p>${xb('Start BeamMP launcher', 'stcustomgo', 'data-a="beammp"', 'pri wide', 'play')}` : '<p class="warn-t" style="margin:0 0 10px;font-size:12.5px">Launcher not found. Paste the full path of BeamMP-Launcher.exe below.</p>'}
    <div class="row mt" style="flex-wrap:nowrap;gap:6px"><input class="inp mono" style="flex:1;font-size:11.5px" placeholder="C:\\...\\BeamMP-Launcher.exe" data-xi="stbmp" value="${esc(bm)}">${xb('Save', 'stbmpsave', '', 'sm')}</div>
    <div class="mt">${xa('Play BeamNG', 'x_open', 'steam://rungameid/' + g.coverApp, 'wide', 'play')}</div>`;
}
const stNoPick = new Set(['SteamVR', 'Lossless Scaling', 'Wallpaper Engine', 'Blender', 'Steamworks Common Redistributables']);
function stPickCard(L) {
  const g = ST.pick && L.games.find(x => x.appid === ST.pick);
  if (!g) return '';
  const days = g.lastPlayed ? Math.floor((Date.now() / 1000 - g.lastPlayed) / 86400) : -1;
  return `<div class="card glow mb" style="display:flex;gap:14px;align-items:center;padding:12px"><img src="${cover(g.appid, 'h')}" style="width:180px;border-radius:8px" alt=""><div class="grow"><span class="lbl">How about…</span><h3 style="margin:2px 0 4px">${esc(g.name)}</h3>
    <p class="dim" style="margin:0 0 10px;font-size:12.5px">${days < 0 ? 'You have never played it.' : 'Last played ' + (days === 0 ? 'today' : days + ' day' + (days === 1 ? '' : 's') + ' ago') + ' · ' + hrs(g.minutes) + ' in total.'}</p>
    <div class="row">${xa('Play', 'x_open', 'steam://rungameid/' + g.appid, 'pri', 'play')}${xb('Pick again', 'stpick', '', '', 'refresh')}${xb('', 'stpickx', '', 'sm', 'x')}${xseg([['any', 'Any'], ['old', '30+ days'], ['never', 'Never played']], ST.pmode, 'stpmode')}</div></div></div>`;
}
function stSorted(gs) {
  const a = gs.slice();
  if (ST.sort === 'recent') a.sort((x, y) => y.lastPlayed - x.lastPlayed);
  if (ST.sort === 'hours') a.sort((x, y) => y.minutes - x.minutes);
  if (ST.sort === 'size') a.sort((x, y) => y.size - x.size);
  return a;
}
function stSide(L) {
  const g = L.games.concat(L.extra || []).find(x => x.appid === ST.sel);
  if (!g) return '<div class="empty">Pick a game.</div>';
  if (g.custom) return stCustomSide(g);
  return `<img src="${cover(g.appid, 'h')}" style="width:100%;border-radius:10px;display:block" alt=""><h3 style="margin:12px 0 2px;font-size:17px">${esc(g.name)}</h3>
    <p class="dim mono" style="margin:0 0 14px;font-size:12px">${hrs(g.minutes)} played · last ${ago(g.lastPlayed)} · ${esc(g.sizeH)}${g.updating ? ' · <span class="warn-t">updating</span>' : ''}</p>
    ${xa('Play', 'x_open', 'steam://rungameid/' + g.appid, 'pri wide', 'play')}
    <div class="grid g2 mt" style="gap:8px">${xa('Store page', 'x_open', 'https://store.steampowered.com/app/' + g.appid, '', 'ext')}${xa('Game folder', 'x_show', g.lib + '\\steamapps\\common\\' + g.installdir, '', 'folder')}
      ${xb('Watch price', 'stwatchadd', `data-a="${g.appid}" data-n="${esc(g.name)}"`, '', 'tag')}${xa('Uninstall', 'x_open', 'steam://uninstall/' + g.appid, 'bad', 'trash')}</div>`;
}
function stDisk(L) {
  const games = L.games.slice().sort((a, b) => b.size - a.size), max = games[0] ? games[0].size : 1;
  return `<div class="grid g3">${L.libs.map(l => { const used = l.total - l.free, pg = Math.round(l.games * 100 / l.total), po = Math.round((used - l.games) * 100 / l.total); return `<div class="card"><span class="lbl">${esc(l.path)}</span>
      <div class="disk-bar mt"><i class="g" style="width:${pg}%"></i><i class="o" style="width:${po}%"></i></div>
      <div class="row mt" style="justify-content:space-between;font-size:12.5px"><span><b class="acc">${esc(l.gamesH)}</b> games</span><span class="dim">${esc(l.freeH)} free of ${esc(l.totalH)}</span></div></div>`; }).join('')}</div>
    <div class="card mt"><div class="card-h"><div><h3>Biggest games</h3><p>Uninstalling opens Steam's own uninstall prompt</p></div></div>
    ${games.map(g => `<div class="disk-row"><img src="${cover(g.appid, 'h')}" alt="" onerror="this.style.visibility='hidden'"><div class="grow"><div class="row" style="justify-content:space-between"><b>${esc(g.name)}</b><span class="mono">${esc(g.sizeH)}</span></div>
      <div class="bar mt" style="height:6px"><i style="width:${Math.max(1, g.size * 100 / max)}%"></i></div><span class="dim" style="font-size:11.5px">${g.lastPlayed ? 'played ' + ago(g.lastPlayed) : 'never played'} · ${hrs(g.minutes)}</span></div>
      ${xa('', 'x_open', 'steam://uninstall/' + g.appid, 'sm bad', 'trash', 'title="Uninstall"')}</div>`).join('')}</div>`;
}
/* deals */
async function dealsLoad() {
  try { const [w, d, st] = await Promise.all([store.get('steam_watch'), getJ('/api/steam/deals'), store.get('steam_settings')]); ST.watch = w || []; ST.deals = d; ST.settings = st || {}; }
  catch (e) { ST.watch = []; ST.deals = { prices: {} }; ST.settings = {}; }
  refresh();
}
function stDeals() {
  if (!ST.watch) { dealsLoad(); return '<div class="empty">Loading...</div>'; }
  const pr = (ST.deals && ST.deals.prices) || {};
  return `<div class="grid g-main"><div class="card"><div class="card-h"><div><h3>Watch list</h3><p>Checked every hour. You get a toast when one goes on sale.${ST.deals && ST.deals.checked ? ' Last check ' + ago(ST.deals.checked) + '.' : ''}</p></div>${xb('Check now', 'dlcheck', '', 'sm', 'refresh')}</div>
      ${ST.watch.length ? ST.watch.map(w => { const p = pr[w.appid] || {}; return `<div class="disk-row"><img src="${cover(w.appid, 'h')}" alt=""><div class="grow"><b>${esc(w.name)}</b><div style="margin-top:4px">${p.pct ? `<span class="badge ok">-${p.pct}%</span> <b class="ok-t">${esc(p.finalH)}</b> <s class="dim">${esc(p.initialH)}</s>` : p.finalH ? `<span class="mono">${esc(p.finalH)}</span>` : '<span class="dim">not checked yet</span>'}</div></div>
        ${xa('', 'x_open', 'https://store.steampowered.com/app/' + w.appid, 'sm', 'ext', 'title="Store page"')}${xb('', 'dlrm', `data-a="${w.appid}"`, 'sm bad', 'x')}</div>`; }).join('') : '<div class="empty">Nothing watched yet. Search for a game on the right, or use "Watch price" on a game in your library.</div>'}</div>
    <div class="card" style="align-self:start"><span class="lbl">Add a game</span><div class="row mt" style="flex-wrap:nowrap"><input class="inp" style="flex:1" placeholder="Search the Steam store..." data-xi="dlq" value="${esc(ST.sq)}"></div>
      <div class="mt">${ST.sres.map(r => `<div class="set" style="padding:6px 0"><span style="display:flex;align-items:center;gap:8px;min-width:0"><img src="${esc(r.img)}" style="width:60px;border-radius:4px" alt=""><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.name)}</span></span>${xb('Watch', 'stwatchadd', `data-a="${r.appid}" data-n="${esc(r.name)}"`, 'sm', 'plus')}</div>`).join('')}</div>
      <div class="field mt"><span class="lbl">Store country (prices)</span><input class="inp mono" style="width:80px" maxlength="2" data-xc="dlcc" value="${esc((ST.settings && ST.settings.cc) || 'se')}"></div></div></div>`;
}
X.sttab = t => { ST.tab = t.dataset.v; refresh(); };
X.stref = () => { ST.lib = null; ST.friends = null; ST.watch = null; steamLoad(true); };
X.stq = t => { ST.q = t.value; clearTimeout(X._stq); X._stq = setTimeout(refresh, 100); };
X.stpick = () => {
  const L = ST.lib; if (!L || !L.games) return;
  const now = Date.now() / 1000;
  let pool = L.games.filter(g => !stNoPick.has(g.name) && !g.updating);
  const f = ST.pmode === 'never' ? pool.filter(g => !g.lastPlayed) : ST.pmode === 'old' ? pool.filter(g => !g.lastPlayed || now - g.lastPlayed > 30 * 86400) : pool;
  if (f.length) pool = f; else if (ST.pmode !== 'any') toast('Nothing matches that filter, picking from all games');
  if (pool.length > 1 && ST.pick) pool = pool.filter(g => g.appid !== ST.pick);
  if (!pool.length) return toast('No games to pick from', true);
  const w = pool.map(g => g.lastPlayed ? 1 + Math.min(365, (now - g.lastPlayed) / 86400) : 400);      // the longer since you played it, the likelier
  let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
  while (i < pool.length - 1 && (r -= w[i]) > 0) i++;
  ST.pick = pool[i].appid; refresh();
};
X.stpickx = () => { ST.pick = null; refresh(); };
X.stpmode = t => { ST.pmode = t.dataset.v; X.stpick(); };
X.stbmp = t => { ST.bmp = t.value; };
X.stbmpsave = async () => { try { const r = await postJ('/api/custom/set', { id: 'beammp', path: ST.bmp }); if (r.error) throw new Error(r.error); toast('BeamMP launcher saved'); ST.bmp = ''; steamLoad(true); } catch (e) { toast(e.message, true); } };
X.stcustomgo = async t => { try { const r = await postJ('/api/custom/launch', { id: t.dataset.a }); if (r.error) throw new Error(r.error); toast('BeamMP launcher started. Now start BeamNG.'); } catch (e) { toast(e.message, true); } };
X.stsort = t => { ST.sort = t.dataset.v; refresh(); };
X.stsel = (t, e) => { if (e && e.target.closest('[data-x=stplay]')) return; ST.sel = t.dataset.a; if (ST.tab !== 'lib') ST.tab = 'lib'; refresh(); };
X.stplay = (t, e) => { e.stopPropagation(); doCmd('x_open', 'steam://rungameid/' + t.dataset.a); toast('Starting game...'); };
X.stwatchadd = async t => { if (!ST.watch) { const w = await store.get('steam_watch'); ST.watch = w || []; } if (!ST.watch.some(w => w.appid === t.dataset.a)) ST.watch.push({ appid: t.dataset.a, name: t.dataset.n }); await store.put('steam_watch', ST.watch); toast('Watching ' + t.dataset.n); try { ST.deals = await postJ('/api/steam/deals/check', {}); } catch (e) {} refresh(); };
X.dlrm = async t => { ST.watch = ST.watch.filter(w => w.appid !== t.dataset.a); await store.put('steam_watch', ST.watch); refresh(); };
X.dlcheck = async () => { toast('Checking prices...'); try { ST.deals = await postJ('/api/steam/deals/check', {}); } catch (e) { toast(e.message, true); } refresh(); };
X.dlq = t => { ST.sq = t.value; clearTimeout(X._dlq); X._dlq = setTimeout(async () => { if (!ST.sq.trim()) { ST.sres = []; return refresh(); } const r = await getJ('/api/steam/search?q=' + encodeURIComponent(ST.sq)); ST.sres = r.items || []; refresh(); const i = document.querySelector('[data-xi=dlq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); };
X.dlcc = async t => { ST.settings = Object.assign(ST.settings || {}, { cc: t.value.trim().toLowerCase() }); await store.put('steam_settings', ST.settings); X.dlcheck(); };
/* friends */
function stFriends() {
  if (!ST.friends) { (async () => { ST.settings = ST.settings || (await store.get('steam_settings')) || {}; try { ST.friends = await getJ('/api/steam/friends'); } catch (e) { ST.friends = { error: 'fail', detail: e.message }; } refresh(); })(); return '<div class="empty">Loading friends...</div>'; }
  const f = ST.friends;
  if (f.error === 'nokey' || f.error === 'fail') return `<div class="card" style="max-width:640px"><h3 style="margin:0 0 6px">Connect your Steam friends list</h3><p class="dim" style="margin:0 0 14px">Steam needs a free Web API key for this. Get one at <a class="acc" href="https://steamcommunity.com/dev/apikey" target="_blank">steamcommunity.com/dev/apikey</a> (any domain name works, e.g. localhost) and paste it here. It stays on this PC.${f.error === 'fail' ? `<br><span class="off-t">That didn't work: ${esc(f.detail || '')}</span>` : ''}</p>
      <div class="row" style="flex-wrap:nowrap"><input class="inp mono" style="flex:1" placeholder="Steam Web API key" data-xi="frkey" value="${esc((ST.settings && ST.settings.apiKey) || '')}">${xb('Save', 'frsave', '', 'pri', 'check')}</div>
      <p class="dim" style="font-size:12px;margin:10px 0 0">Your Steam profile's friends list must be visible for it to work.</p></div>`;
  if (f.error) return `<div class="empty">${esc(f.error)}</div>`;
  const ingame = f.friends.filter(p => p.game), online = f.friends.filter(p => !p.game && p.state > 0), off = f.friends.filter(p => !p.game && !p.state);
  const row = p => `<div class="fr${p.game ? ' game' : p.state ? ' on' : ''}"><img src="${esc(p.avatar)}" alt=""><div class="grow"><b>${esc(p.name)}</b><span>${p.game ? 'Playing ' + esc(p.game) : p.state ? ['Offline', 'Online', 'Busy', 'Away', 'Snooze', 'Looking to trade', 'Looking to play'][p.state] || 'Online' : 'Offline'}</span></div>${xa('', 'x_open', p.url, 'sm', 'ext', 'title="Profile"')}</div>`;
  return `<div class="row" style="justify-content:flex-end;margin-bottom:10px">${xb('Change API key', 'frreset', '', 'sm', 'pen')}${xb('Refresh', 'frref', '', 'sm', 'refresh')}</div>
    <div class="grid g3"><div class="card"><span class="lbl ok-t">In game · ${ingame.length}</span><div class="mt">${ingame.map(row).join('') || '<p class="dim">Nobody.</p>'}</div></div>
    <div class="card"><span class="lbl acc">Online · ${online.length}</span><div class="mt">${online.map(row).join('') || '<p class="dim">Nobody.</p>'}</div></div>
    <div class="card"><span class="lbl">Offline · ${off.length}</span><div class="mt" style="max-height:600px;overflow:auto">${off.map(row).join('')}</div></div></div>`;
}
X.frkey = t => { ST.settings = Object.assign(ST.settings || {}, { apiKey: t.value.trim() }); };
X.frsave = async () => { await store.put('steam_settings', ST.settings || {}); ST.friends = null; refresh(); };
X.frref = () => { ST.friends = null; refresh(); };
X.frreset = () => { ST.friends = { error: 'nokey' }; refresh(); };

/* ---------------- Brave tab sessions */
const BV = { saved: null, preview: null, name: '', open: null };
async function braveLoad() { try { BV.saved = (await store.get('brave_sessions')) || []; } catch (e) { BV.saved = []; } refresh(); }
const favi = u => { try { return `https://www.google.com/s2/favicons?sz=32&domain=${new URL(u).hostname}`; } catch (e) { return ''; } };
P.brave = {
  key: () => 'brave' + MV,
  html() {
    if (!BV.saved) { braveLoad(); return head('Brave Sessions', '') + '<div class="empty">Loading...</div>'; }
    const pv = BV.preview;
    return head('Brave Sessions', 'Save all the tabs you have open in Brave and bring them back later with one click.', xb('Save open tabs', 'bvgrab', '', 'pri', 'plus')) +
    `${pv ? `<div class="card glow mb">${pv.error ? `<p class="off-t" style="margin:0">${esc(pv.error)}</p>` : `<div class="card-h"><div><h3>${pv.tabs.length} open tab${pv.tabs.length === 1 ? '' : 's'} found</h3><p>Give this session a name</p></div></div>
      <div class="row" style="flex-wrap:nowrap"><input class="inp" style="flex:1" data-xi="bvname" value="${esc(BV.name)}" placeholder="e.g. Roblox scripting">${xb('Cancel', 'bvcancel', '', '')}${xb('Save session', 'bvsave', '', 'pri', 'check')}</div>
      <div class="bv-tabs mt">${pv.tabs.slice(0, 60).map(t => `<span class="bv-t"><img src="${favi(t.url)}" alt="" onerror="this.style.visibility='hidden'">${esc(t.title)}</span>`).join('')}</div>`}</div>` : ''}
    ${BV.saved.length ? `<div class="grid g3">${BV.saved.map(sv => `<div class="card bv-s"><div class="card-h"><div><h3>${esc(sv.name)}</h3><p>${sv.tabs.length} tabs · ${new Date(sv.time).toLocaleString()}</p></div></div>
      <div class="bv-ic">${sv.tabs.slice(0, 14).map(t => `<img src="${favi(t.url)}" title="${esc(t.title)}" alt="" onerror="this.style.visibility='hidden'">`).join('')}${sv.tabs.length > 14 ? `<em>+${sv.tabs.length - 14}</em>` : ''}</div>
      ${BV.open === sv.id ? `<div class="bv-list mt">${sv.tabs.map(t => `<div class="bv-row"><img src="${favi(t.url)}" alt="" onerror="this.style.visibility='hidden'"><span>${esc(t.title)}</span>${xa('', 'brave_open', t.url, 'sm', 'ext', 'title="Open this tab"')}</div>`).join('')}</div>` : ''}
      <div class="row mt">${xa('Open all', 'brave_open', sv.tabs.map(t => t.url).join('\n'), 'pri sm', 'ext')}${xb(BV.open === sv.id ? 'Hide tabs' : 'Show tabs', 'bvtoggle', `data-id="${sv.id}"`, 'sm')}<span style="flex:1"></span>${xb('', 'bvdel', `data-id="${sv.id}" title="Delete"`, 'sm bad', 'trash')}</div></div>`).join('')}</div>`
      : '<div class="card empty" style="padding:50px">No saved sessions yet. Open the tabs you want in Brave, then press Save open tabs.</div>'}`;
  }
};
X.bvgrab = async () => { try { BV.preview = await getJ('/api/brave/tabs'); if (!BV.preview.error && !BV.preview.tabs.length) BV.preview = { error: 'No open tabs found. Brave saves its tabs a few seconds after they change, so try again in a moment.' }; } catch (e) { BV.preview = { error: e.message }; } BV.name = new Date().toLocaleDateString() + ' session'; refresh(); };
X.bvname = t => { BV.name = t.value; };
X.bvcancel = () => { BV.preview = null; refresh(); };
X.bvsave = async () => { BV.saved.unshift({ id: uid(), name: BV.name || 'Session', time: Date.now(), tabs: BV.preview.tabs }); await store.put('brave_sessions', BV.saved); BV.preview = null; sfx('on'); toast('Session saved'); refresh(); };
X.bvtoggle = t => { BV.open = BV.open === t.dataset.id ? null : t.dataset.id; refresh(); };
X.bvdel = async t => { if (!await nxConfirm('Delete this session?')) return; BV.saved = BV.saved.filter(s => s.id !== t.dataset.id); await store.put('brave_sessions', BV.saved); refresh(); };

/* ---------------- Discord */
P.discord = {
  key: s => JSON.stringify([s.voice, DCP.enter]),
  html(s) {
    const v = s.voice || { today: 0, week: [] }, wk = v.week || [], mx = Math.max(3600, ...wk.map(d => d.secs));
    return head('Discord', 'Send screenshots and clips to the chat you have open, and see how long you spend in voice.') +
    `<div class="grid g3"><div class="card stat glow"><span class="lbl">Voice today</span><div class="val">${fmtDur(v.today)}</div><div class="sub">${v.now ? `<span class="ok-t">● in a call · ${fmtDur(v.call)}</span>` : 'not in a call'}</div></div>
      <div class="card stat"><span class="lbl">This week</span><div class="val">${fmtDur(wk.reduce((a, d) => a + d.secs, 0))}</div><div class="sub">voice time</div></div>
      <div class="card stat"><span class="lbl">Discord app</span><div class="val" style="font-size:22px">${v.discord ? '<span class="ok-t">Running</span>' : '<span class="dim">Not open</span>'}</div><div class="sub">needed for sending</div></div></div>
    <div class="grid g-main mt"><div class="card"><div class="card-h"><div><h3>Voice time, last 7 days</h3><p>Counted while Discord has your mic open (you're in a call)</p></div></div>
      <div class="vbars">${wk.map(d => `<div class="vb"><i style="height:${Math.max(2, d.secs * 100 / mx)}%"></i><b>${d.secs ? fmtDur(d.secs) : ''}</b><span>${esc(d.day)}</span></div>`).join('')}</div></div>
      <div class="card"><h3 style="margin:0 0 10px">Sending</h3>
        ${setRow('Press Enter after pasting', 'Off = it only pastes, so you can type a message first', `<button class="sw${DCP.enter ? ' on' : ''}" data-x="dcenter"></button>`)}
        <ul class="help mt"><li>Use <b>Send to Discord</b> on a screenshot or Medal clip in the Gallery.</li><li>It goes to the chat you last had open in Discord: a server channel, group or DM.</li><li>Files over 10 MB need Nitro.</li></ul></div></div>`;
  }
};
X.dcenter = async () => { DCP.enter = !DCP.enter; await store.put('discord_prefs', DCP); refresh(); };

(() => {
  if (!NAV.some(g => g[0] === 'APPS')) NAV.splice(NAV.findIndex(g => g[0] === 'FILES'), 0, ['APPS', [['steam', 'Steam', 'steam'], ['discord', 'Discord', 'chat'], ['brave', 'Brave Sessions', 'globe']]]);
  ORDER.length = 0; NAV.forEach(g => g[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();


/* ================================================================== File converter */
Object.assign(IC, { swap: '<path d="M7 16V4M7 4 3 8M7 4l4 4M17 8v12M17 20l4-4M17 20l-4-4"/>' });
const CV = { to: '', quality: 'high', res: 'orig', fps: 15, jobs: [], targets: null, kinds: null, ff: null, timer: 0 };
const CV_KIND = ext => { if (!CV.kinds) return ''; for (const k in CV.kinds) if (CV.kinds[k].includes(ext)) return k; return ''; };
const KIND_NAME = { video: 'Video', audio: 'Audio', image: 'Image', data: 'Data' };
async function cvPoll() {
  try {
    const [j, f] = await Promise.all([getJ('/api/convert/jobs'), getJ('/api/ffmpeg/status')]);
    CV.jobs = j.jobs; CV.targets = j.targets; CV.kinds = j.kinds; CV.ff = f;
  } catch (e) {}
  if (page === 'convert') refresh();
  clearTimeout(CV.timer);
  if (page === 'convert' && (CV.jobs.some(x => x.status === 'working' || x.status === 'waiting') || (CV.ff && CV.ff.install && CV.ff.install.busy))) CV.timer = setTimeout(cvPoll, 700);
}
function ffCard(compact) {
  const f = CV.ff || {}, ins = f.install || {};
  if (f.have) return compact ? '' : `<span class="badge ok"><i></i>ffmpeg ready</span>`;
  return `<div class="card glow mb"><div class="card-h"><div><h3>ffmpeg is needed for video, audio and images</h3><p>One click downloads it (about 160 MB) into the NEXUS folder. Nothing else on your PC changes.</p></div>
    ${ins.busy ? '' : xb('Install ffmpeg', 'ffinstall', '', 'pri', 'down')}</div>
    ${ins.busy ? `<div class="row" style="justify-content:space-between"><span class="mono" style="font-size:12.5px">${esc(ins.msg)}</span><b class="mono acc">${ins.pct}%</b></div><div class="bar mt" style="height:10px"><i style="width:${ins.pct}%"></i></div>` : ''}
    ${ins.error ? `<p class="off-t" style="margin:8px 0 0">Install failed: ${esc(ins.error)}</p>` : ''}</div>`;
}
X.ffinstall = async () => { await postJ('/api/ffmpeg/install', {}); toast('Downloading ffmpeg...'); setTimeout(cvPoll, 400); };
P.convert = {
  key: s => JSON.stringify([s.conv, CV.to, CV.quality, CV.res, CV.fps, CV.jobs, CV.ff && [CV.ff.have, CV.ff.install]]),
  html(s) {
    if (!CV.kinds) { cvPoll(); return head('File Converter', '') + '<div class="empty">Loading...</div>'; }
    const files = (s.conv && s.conv.files) || [];
    const kinds = [...new Set(files.map(f => CV_KIND(f.ext)).filter(Boolean))];
    let targets = null;
    kinds.forEach(k => { const t = CV.targets[k]; targets = targets ? targets.filter(x => t.includes(x)) : t.slice(); });
    targets = targets || [];
    if (!targets.includes(CV.to)) CV.to = targets[0] || '';
    const isVid = kinds.includes('video'), isAud = targets.length && ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus', 'aac'].includes(CV.to);
    const bad = files.filter(f => !CV_KIND(f.ext));
    const needsFF = kinds.some(k => k !== 'data');
    return head('File Converter', 'Convert videos, audio, images and data files. The new file is saved next to the original.', ffCard(false)) +
    (needsFF || !files.length ? ffCard(true) : '') +
    `<div class="grid g-main"><div class="card"><div class="card-h"><div><h3>Files</h3><p>${files.length ? files.length + ' picked' : 'Pick one or more files'}</p></div><div class="row">${xa('Add files', 'conv_pick', '', 'pri', 'plus')}${files.length ? xa('Clear', 'conv_clear', '', 'sm', 'x') : ''}</div></div>
      ${files.length ? files.map(f => { const k = CV_KIND(f.ext); return `<div class="cv-f"><span class="cv-ext ${k}">${esc(f.ext || '?')}</span><div class="grow"><b>${esc(f.name)}</b><span>${k ? KIND_NAME[k] : '<span class="off-t">can\'t convert this type</span>'} · ${esc(f.size)}</span></div><button class="icon-btn danger" data-x="xdo" data-n="conv_rm" data-a="${esc(f.path)}">${ic('x')}</button></div>`; }).join('') : `<div class="empty">Videos: ${CV.kinds.video.join(', ')}<br>Audio: ${CV.kinds.audio.join(', ')}<br>Images: ${CV.kinds.image.join(', ')}<br>Data: ${CV.kinds.data.join(', ')}</div>`}
      ${bad.length ? `<p class="warn-t" style="font-size:12.5px;margin:10px 0 0">${bad.length} file${bad.length > 1 ? 's' : ''} can't be converted here (documents like Word/PDF need Office).</p>` : ''}</div>
    <div class="card glow" style="align-self:start">${files.length && targets.length ? `<span class="lbl">Convert to</span><div class="cv-to mt">${targets.map(t => `<button class="${t === CV.to ? 'on' : ''}" data-x="cvto" data-v="${t}">${t.toUpperCase()}</button>`).join('')}</div>
      ${CV.to !== 'json' && CV.to !== 'csv' && CV.to !== 'wav' && CV.to !== 'flac' ? `<div class="field mt"><span class="lbl">Quality</span>${xseg([['high', 'Best'], ['medium', 'Balanced'], ['small', 'Smallest file']], CV.quality, 'cvq')}</div>` : ''}
      ${(isVid || kinds.includes('image')) && !isAud && !['json', 'csv', 'ico'].includes(CV.to) ? `<div class="field mt"><span class="lbl">Size</span>${xseg([['orig', 'Original'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']], CV.res, 'cvres')}</div>` : ''}
      ${isVid && CV.to === 'gif' ? `<div class="field mt"><span class="lbl">GIF frame rate</span>${xseg([[10, '10'], [15, '15'], [24, '24'], [30, '30']], CV.fps, 'cvfps')}</div>` : ''}
      ${needsFF && !(CV.ff && CV.ff.have) ? '<p class="warn-t mt" style="font-size:12.5px">Install ffmpeg first (above).</p>' : xb(`Convert ${files.length} file${files.length > 1 ? 's' : ''} to ${CV.to.toUpperCase()}`, 'cvgo', '', 'pri wide mt', 'swap')}`
      : files.length ? '<div class="empty">These files can\'t be converted to a common format. Convert them in separate groups.</div>' : '<div class="empty">Add files to see what they can become.</div>'}</div></div>
    <div class="card mt"><div class="card-h"><div><h3>Conversions</h3><p>Newest at the bottom</p></div>${CV.jobs.length ? xb('Clear finished', 'cvclear', '', 'sm', 'trash') : ''}</div>
      ${CV.jobs.length ? CV.jobs.map(j => `<div class="cv-j ${j.status}"><div class="grow"><div class="row" style="justify-content:space-between"><b>${esc(j.name)} → ${j.to.toUpperCase()}</b><span class="mono ${j.status === 'done' ? 'ok-t' : j.status === 'failed' ? 'off-t' : 'acc'}">${j.status === 'done' ? 'Done · ' + esc(j.size) : j.status === 'failed' ? 'Failed' : j.status === 'working' ? j.pct + '%' : 'Waiting'}</span></div>
        ${j.status === 'working' ? `<div class="bar mt" style="height:6px"><i style="width:${j.pct}%"></i></div>` : ''}${j.error ? `<p class="dim mono" style="font-size:11px;margin:6px 0 0;word-break:break-all">${esc(j.error)}</p>` : ''}</div>
        ${j.status === 'done' ? xa('', 'x_show', j.out, 'sm', 'folder', 'title="Show in folder"') + xa('', 'x_open_file', j.out, 'sm', 'ext', 'title="Open"') : ''}</div>`).join('') : '<div class="empty">Nothing converted yet.</div>'}</div>`;
  }
};
X.cvto = t => { CV.to = t.dataset.v; refresh(); };
X.cvq = t => { CV.quality = t.dataset.v; refresh(); };
X.cvres = t => { CV.res = t.dataset.v; refresh(); };
X.cvfps = t => { CV.fps = +t.dataset.v; refresh(); };
X.cvgo = async () => {
  const files = ((S.conv && S.conv.files) || []).map(f => f.path);
  const r = await postJ('/api/convert', { files, to: CV.to, opts: { quality: CV.quality, res: CV.res, fps: CV.fps } });
  if (!r.added.length) return toast('Nothing to convert', true);
  toast(`Converting ${r.added.length} file${r.added.length > 1 ? 's' : ''}...`); sfx('on'); doCmd('conv_clear'); cvPoll();
};
X.cvclear = async () => { await postJ('/api/convert/clear', {}); cvPoll(); };
(() => {
  const fl = NAV.find(x => x[0] === 'FILES');
  if (fl && !fl[1].some(x => x[0] === 'convert')) fl[1].push(['convert', 'File Converter', 'swap']);
  ORDER.length = 0; NAV.forEach(g => g[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();


/* ================================================================== Session timer, translate language, QR codes, soundboard */
(() => {
  const ov = P.overlay;
  P.overlay = {
    key: s => ov.key(s) + Math.floor(((s.sys && s.sys.ses) || 0) / 5),
    html: s => ov.html(s) + `<div class="card mt"><div class="card-h"><div><h3>Timers on the overlay</h3><p>UP = how long the PC has been on (same as Task Manager). SES = your own session timer.</p></div></div>
      <div class="grid g2"><div class="mini"><span class="lbl">PC uptime</span><b class="big" style="font-size:26px;color:var(--accent2)">${fmtUpJ((s.sys && s.sys.up) || 0)}</b></div><div class="mini"><span class="lbl">Session</span><b class="big" style="font-size:26px;color:var(--accent)">${fmtHms((s.sys && s.sys.ses) || 0)}</b></div></div>
      </div>`
  };
  const cp = P.capture;
  P.capture = {
    key: s => cp.key(s) + JSON.stringify(s.tr && s.tr.to),
    html: s => cp.html(s) + `<div class="card mt"><div class="card-h"><div><h3>Translate & QR</h3><p>Select text on screen to translate it (the language is found automatically), or select a QR code to read it.</p></div>
      <div class="row">${xa('Translate on screen', 'x_translate', '', 'pri', 'globe')}${xa('Read QR code', 'x_qrread', '', '', 'img')}</div></div>
      <div class="row"><span class="lbl">Translate into</span><select class="inp" style="width:240px" data-xc="trlang">${((s.tr && s.tr.langs) || []).sort((a, b) => a.name.localeCompare(b.name)).map(l => `<option value="${l.code}"${l.code === (s.tr && s.tr.to) ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
      <span class="dim" style="font-size:12px">Hotkey: ${esc((act('translate') || {}).pretty || 'Ctrl+Alt+Y')} · the result follows your mouse, right-click to close</span></div></div>`
  };
})();
const fmtHms = s => `${s / 3600 | 0}:${String((s / 60 | 0) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const fmtUpJ = s => s >= 86400 ? `${s / 86400 | 0}d ${String((s / 3600 | 0) % 24).padStart(2, '0')}:${String((s / 60 | 0) % 60).padStart(2, '0')}` : fmtHms(s);
X.trlang = t => doCmd('x_trlang', t.value);

/* QR codes */
const QR = { text: '', size: 360 };
const qrUrl = (t, sz) => `https://api.qrserver.com/v1/create-qr-code/?size=${sz}x${sz}&margin=12&ecc=M&data=${encodeURIComponent(t)}`;
P.qr = {
  key: () => 'qr' + MV,
  html() {
    return head('QR Codes', 'Make a QR code from any link or text, or read one off your screen.', xa('Read QR on screen', 'x_qrread', '', 'pri', 'img')) +
    `<div class="grid g-main"><div class="card"><span class="lbl">Link or text</span><textarea class="inp mt" style="width:100%;min-height:120px" data-xi="qrt" placeholder="https://www.roblox.com/games/...">${esc(QR.text)}</textarea>
      <div class="row mt">${xseg([[240, 'Small'], [360, 'Medium'], [600, 'Large']], QR.size, 'qrsz')}</div>
      <p class="dim" style="font-size:12px;margin:12px 0 0">Codes are made by goqr.me's free QR service. Reading a code from the screen sends just that selected picture to the same service.</p></div>
    <div class="card glow" style="display:grid;place-items:center;align-self:start;min-height:300px">${QR.text.trim() ? `<img id="qrImg" src="${qrUrl(QR.text, QR.size)}" style="width:${Math.min(QR.size, 320)}px;border-radius:12px;background:#fff" alt="">
      <div class="row mt">${xa('Open / save image', 'x_open', qrUrl(QR.text, QR.size), 'sm', 'ext')}</div>` : '<div class="empty">Type something to make a code.</div>'}</div></div>`;
  }
};
X.qrt = t => { QR.text = t.value; clearTimeout(X._qr); X._qr = setTimeout(() => { refresh(); const i = document.querySelector('[data-xi=qrt]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 350); };
X.qrsz = t => { QR.size = +t.dataset.v; refresh(); };

/* ================================================================== SOUNDBOARD (plays to Voicemod / a virtual cable + your headphones) */
const SBD_DEF = { settings: { mic: '', monitor: '', micVol: 1, monVol: 0.6, master: 1, toMic: true, hear: true, oneAtATime: false, stopKey: '', ptt: '' }, boards: [], sounds: {} };
let SBD = null;                       // saved soundboard config
const SB = { list: null, board: 'all', q: '', edit: null, capture: null, devices: [], devReady: false, playing: new Map(), lastEv: -1 };
async function sbLoad() {
  try { const [l, d] = await Promise.all([getJ('/api/sounds'), store.get('soundboard')]); SB.list = l; SBD = Object.assign({}, SBD_DEF, d || {}); SBD.settings = Object.assign({}, SBD_DEF.settings, (d && d.settings) || {}); SBD.sounds = SBD.sounds || {}; SBD.boards = SBD.boards || []; }
  catch (e) { SB.list = { sounds: [], dir: '' }; SBD = JSON.parse(JSON.stringify(SBD_DEF)); }
  sbDevices(); refresh();
}
async function sbSave(keysChanged) { await store.put('soundboard', SBD); if (keysChanged) doCmd('x_sb_reload'); }
async function sbDevices() {
  try {
    if (!SB.devReady) { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); SB.devReady = true; }
    SB.devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
    const st = SBD.settings;
    if (!st.mic) {                       // pick Voicemod / a virtual cable automatically
      const v = SB.devices.find(d => /voicemod/i.test(d.label)) || SB.devices.find(d => /cable input|vb-audio|virtual/i.test(d.label));
      if (v) { st.mic = v.label; sbSave(false); }
    }
  } catch (e) { SB.devErr = e.message; }
  if (page === 'sounds') refresh();
}
const devId = label => { const d = SB.devices.find(x => x.label === label); return d ? d.deviceId : ''; };
const sbCfg = n => (SBD && SBD.sounds[n]) || {};
const sbSetCfg = (n, o) => { SBD.sounds[n] = Object.assign({}, SBD.sounds[n] || {}, o); };
function sbPtt(down) { if (SBD && SBD.settings.ptt) doCmd('x_sb_ptt', down ? 'down' : 'up'); }
function sbStop(n) {
  const arr = SB.playing.get(n); if (!arr) return;
  arr.forEach(a => { try { a.pause(); a.src = ''; } catch (e) {} });
  SB.playing.delete(n);
  if (!SB.playing.size) sbPtt(false);
  sbTick();
}
function sbStopAll() { [...SB.playing.keys()].forEach(sbStop); }
async function sbPlay(n) {
  if (!SBD) await sbLoad();
  return sbPlayUrl(n, `/api/sounds/file?n=${encodeURIComponent(n)}&t=${TOKEN}`, sbCfg(n));
}
async function sbPlayUrl(n, url, c) {
  if (!SBD) await sbLoad();
  const st = SBD.settings, mode = c.mode || 'overlap';
  if (SB.playing.has(n) && (mode === 'toggle' || c.loop)) return sbStop(n);
  if (SB.playing.has(n) && mode === 'restart') sbStop(n);
  if (st.oneAtATime) sbStopAll();
  const vol = (c.vol ?? 1) * (st.master ?? 1);
  const outs = [];
  const mk = async (sink, v) => {
    const a = new Audio(url); a.loop = !!c.loop; a.volume = Math.max(0, Math.min(1, v)); a.preload = 'auto';
    if (sink && a.setSinkId) { try { await a.setSinkId(sink); } catch (e) {} }
    outs.push(a); return a;
  };
  if (st.toMic) await mk(devId(st.mic), vol * (st.micVol ?? 1));
  if (st.hear) await mk(devId(st.monitor), vol * (st.monVol ?? 0.6));
  if (!outs.length) return toast('Turn on "Play to mic" or "Hear it myself"', true);
  const was = SB.playing.size;
  SB.playing.set(n, (SB.playing.get(n) || []).concat(outs));
  if (!was) sbPtt(true);
  outs.forEach(a => { a.onended = () => { const l = (SB.playing.get(n) || []).filter(x => x !== a); if (l.length) SB.playing.set(n, l); else { SB.playing.delete(n); if (!SB.playing.size) sbPtt(false); } sbTick(); }; a.play().catch(() => {}); });
  sbTick();
}
/* text to speech: Windows voices -> wav -> same outputs as the soundboard */
const TT = { voices: null, text: '', busy: false, hist: [], last: null };
async function ttsVoices(force) { try { TT.voices = (await getJ('/api/tts/voices' + (force ? '?force=1' : ''))).voices; } catch (e) { TT.voices = []; } if (page === 'sounds') refresh(); }
async function ttsSpeak(text) {
  text = String(text || '').trim();
  if (!text || TT.busy) return;
  if (!SBD) await sbLoad();
  const t = SBD.settings.tts || {};
  TT.busy = true; if (page === 'sounds') refresh();
  try {
    const r = await postJ('/api/tts/say', { text, voice: t.voice || '', rate: t.rate || 0, volume: t.volume ?? 100 });
    if (r.error) throw new Error(r.error);
    if (r.warn === 'onecore') toast(`That voice needs unlocking first (press "Unlock Windows voices"). Used ${r.used || 'the default voice'} instead.`, true);
    else if (r.warn) toast(`Couldn't switch to that voice. Used ${r.used || 'the default voice'}.`, true);
    TT.last = { name: r.name, text };
    TT.hist = [text].concat(TT.hist.filter(h => h !== text)).slice(0, 8);
    await sbPlayUrl('__tts', `/api/tts/file?n=${encodeURIComponent(r.name)}&t=${TOKEN}&v=${Date.now()}`, { mode: 'restart', vol: 1 });
  } catch (e) { toast('Speech failed: ' + e.message, true); }
  TT.busy = false; if (page === 'sounds') refresh();
}
function sbOnEv(ev) {                 // hotkey pressed in NEXUS
  if (SB.lastEv < 0) { SB.lastEv = ev.n; if (!(ev.n > 0 && ev.age < 3)) return; }
  else if (ev.n <= SB.lastEv) return;
  SB.lastEv = ev.n;
  if (ev.op === 'stop') sbStopAll(); else if (ev.op === 'tts') ttsSpeak(ev.id); else if (ev.id) sbPlay(ev.id);
}
let sbRaf = 0;
function sbTick() {                   // live progress bars without re-rendering the page
  cancelAnimationFrame(sbRaf);
  document.querySelectorAll('.sbt').forEach(el => { const n = el.dataset.n, arr = SB.playing.get(n); el.classList.toggle('on', !!arr); const bar = el.querySelector('.sbt-prog i'); if (bar) { const a = arr && arr[0]; bar.style.width = a && a.duration ? (a.currentTime * 100 / a.duration) + '%' : '0%'; } });
  const stop = document.getElementById('sbStopAll'); if (stop) stop.disabled = !SB.playing.size;
  if (SB.playing.size) sbRaf = requestAnimationFrame(sbTick);
}
/* hotkey capture: browser key -> AHK hotkey text */
const SC = { Backquote: 'SC029', Minus: 'SC00C', Equal: 'SC00D', BracketLeft: 'SC01A', BracketRight: 'SC01B', Backslash: 'SC02B', Semicolon: 'SC027', Quote: 'SC028', Comma: 'SC033', Period: 'SC034', Slash: 'SC035', IntlBackslash: 'SC056' };
const NP = { NumpadAdd: 'NumpadAdd', NumpadSubtract: 'NumpadSub', NumpadMultiply: 'NumpadMult', NumpadDivide: 'NumpadDiv', NumpadDecimal: 'NumpadDot', NumpadEnter: 'NumpadEnter' };
function codeToAhk(e) {
  const c = e.code;
  if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase();
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^Numpad\d$/.test(c)) return c;
  if (NP[c]) return NP[c];
  if (/^F\d{1,2}$/.test(c)) return c;
  if (SC[c]) return SC[c];
  return { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Insert: 'Insert', Delete: 'Del', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn', Pause: 'Pause', ScrollLock: 'ScrollLock', Space: 'Space', Tab: 'Tab', Enter: 'Enter', CapsLock: 'CapsLock' }[c] || '';
}
const PRETTY_SC = { SC029: '`', SC00C: '-', SC00D: '=', SC01A: '[', SC01B: ']', SC02B: '\\', SC027: ';', SC028: "'", SC033: ',', SC034: '.', SC035: '/', SC056: '<' };
function prettyKey(k) {
  if (!k) return '';
  const mods = [], m = /^([\^!+#]*)(.+)$/.exec(k);
  for (const ch of m[1]) mods.push({ '^': 'Ctrl', '!': 'Alt', '+': 'Shift', '#': 'Win' }[ch]);
  let key = PRETTY_SC[m[2]] || m[2].replace(/^Numpad/, 'Num ').replace(/^XButton1$/, 'Mouse 4').replace(/^XButton2$/, 'Mouse 5').replace(/^MButton$/, 'Middle click');
  if (key.length === 1) key = key.toUpperCase();
  return [...mods, key].join('+');
}
function sbCaptureDone(k) {
  const cap = SB.capture; SB.capture = null;
  if (cap === null || k === null) return refresh();
  if (cap === '__stop') SBD.settings.stopKey = k;
  else if (cap === '__ptt') SBD.settings.ptt = k.replace(/^[\^!+#]+/, '');
  else if (cap.startsWith('tts:')) { const x = (SBD.ttsSaved || []).find(y => 'tts:' + y.id === cap); if (x) x.key = k; }
  else {
    for (const n in SBD.sounds) if (k && SBD.sounds[n].key === k && n !== cap) SBD.sounds[n].key = '';     // a key plays one sound only
    sbSetCfg(cap, { key: k });
  }
  sbSave(true); refresh();
}
document.addEventListener('keydown', e => {
  if (SB.capture === null || page !== 'sounds') return;
  e.preventDefault(); e.stopPropagation();
  if (e.code === 'Escape') return sbCaptureDone(null);
  if (e.code === 'Backspace') return sbCaptureDone('');
  if (/^(Control|Alt|Shift|Meta)/.test(e.code)) return;
  const k = codeToAhk(e); if (!k) return;
  sbCaptureDone((e.ctrlKey ? '^' : '') + (e.altKey ? '!' : '') + (e.shiftKey ? '+' : '') + (e.metaKey ? '#' : '') + k);
}, true);
document.addEventListener('mousedown', e => {
  if (SB.capture === null || page !== 'sounds' || ![1, 3, 4].includes(e.button) || e.target.closest('[data-x=sbkey]')) return;
  e.preventDefault(); sbCaptureDone({ 1: 'MButton', 3: 'XButton1', 4: 'XButton2' }[e.button]);
}, true);
/* page */
const SB_COLORS = ['', '#00f0ff', '#ff2bd6', '#00ff9c', '#ffd400', '#ff6b3d', '#8c96ff'];
const sbDisp = n => n.replace(/\.[^.]+$/, '').replace(/_sound( \(\d+\))?$/, '').replace(/_/g, ' ');
P.sounds = {
  key: () => 'sb' + MV + SB.capture + SB.devices.length,
  html() {
    if (!SB.list || !SBD) { sbLoad(); return head('Soundboard', '') + '<div class="empty">Loading...</div>'; }
    const st = SBD.settings, q = SB.q.toLowerCase();
    const all = SB.list.sounds;
    const list = all.filter(x => (SB.board === 'all' || (SB.board === 'fav' ? sbCfg(x.name).fav : sbCfg(x.name).board === SB.board)) && (!q || x.name.toLowerCase().includes(q)));
    const devOpts = sel => `<option value="">Default output</option>${SB.devices.map(d => `<option${d.label === sel ? ' selected' : ''}>${esc(d.label || 'Unnamed device')}</option>`).join('')}`;
    const keyBtn = (k, cap, label) => `<button class="kbtn${SB.capture === cap ? ' cap' : ''}" data-x="sbkey" data-n="${esc(cap)}" title="Click, then press a key (Backspace clears, Esc cancels)">${SB.capture === cap ? 'Press a key...' : k ? esc(prettyKey(k)) : label || 'Set key'}</button>`;
    const ed = SB.edit && all.find(x => x.name === SB.edit);
    return head('Soundboard', 'Play sounds into your mic (through Voicemod or a virtual cable) and hear them yourself. Every sound can have its own key.',
      `<div class="row"><button id="sbStopAll" class="btn bad" data-x="sbstopall" ${SB.playing.size ? '' : 'disabled'}>${ic('pause')}Stop all</button>${xa('Add sounds', 'x_sb_import', '', 'pri', 'plus')}</div>`) +
    `<div class="grid g3"><div class="card"><div class="set" style="padding-top:0"><div><b>Play to mic</b><p>So people in Discord / games hear it</p></div><button class="sw${st.toMic ? ' on' : ''}" data-x="sbset" data-k="toMic"></button></div>
        <select class="inp" style="width:100%" data-xc="sbdev" data-k="mic">${devOpts(st.mic)}</select>
        <div class="row mt" style="flex-wrap:nowrap"><span class="lbl" style="width:60px">Volume</span><input type="range" min="0" max="100" value="${Math.round((st.micVol ?? 1) * 100)}" data-xc="sbvol" data-k="micVol" style="flex:1"></div>
        ${!SB.devices.some(d => /voicemod|cable|virtual/i.test(d.label)) ? `<p class="warn-t" style="font-size:12px;margin:8px 0 0">${SB.devErr ? 'Couldn\'t list audio devices: ' + esc(SB.devErr) : 'No Voicemod or virtual cable output found. Open Voicemod, then press'} ${xb('Refresh', 'sbdevs', '', 'sm', 'refresh')}</p>` : ''}</div>
      <div class="card"><div class="set" style="padding-top:0"><div><b>Hear it myself</b><p>Plays on your headphones too</p></div><button class="sw${st.hear ? ' on' : ''}" data-x="sbset" data-k="hear"></button></div>
        <select class="inp" style="width:100%" data-xc="sbdev" data-k="monitor">${devOpts(st.monitor)}</select>
        <div class="row mt" style="flex-wrap:nowrap"><span class="lbl" style="width:60px">Volume</span><input type="range" min="0" max="100" value="${Math.round((st.monVol ?? 0.6) * 100)}" data-xc="sbvol" data-k="monVol" style="flex:1"></div></div>
      <div class="card"><div class="set" style="padding-top:0"><div><b>One sound at a time</b><p>A new sound stops the others</p></div><button class="sw${st.oneAtATime ? ' on' : ''}" data-x="sbset" data-k="oneAtATime"></button></div>
        <div class="set"><div><b>Stop all key</b></div>${keyBtn(st.stopKey, '__stop')}</div>
        <div class="set"><div><b>Push-to-talk key</b><p>Held down while a sound plays</p></div>${keyBtn(st.ptt, '__ptt', 'None')}</div>
        <div class="row" style="flex-wrap:nowrap"><span class="lbl" style="width:60px">Master</span><input type="range" min="0" max="100" value="${Math.round((st.master ?? 1) * 100)}" data-xc="sbvol" data-k="master" style="flex:1"></div></div></div>
    ${ttsCard()}
    <div class="row mt" style="justify-content:space-between"><div class="seg">${[['all', 'All sounds'], ['fav', '★ Favourites'], ...SBD.boards.map(b => [b.id, b.name])].map(([v, l]) => `<button class="${SB.board === v ? 'on' : ''}" data-x="sbboard" data-v="${esc(v)}">${esc(l)}</button>`).join('')}<button data-x="sbnewboard" title="New board">${ic('plus')}</button></div>
      <div class="row">${SB.board !== 'all' && SB.board !== 'fav' ? xb('Rename board', 'sbrenboard', '', 'sm', 'pen') + xb('', 'sbdelboard', 'title="Delete board"', 'sm bad', 'trash') : ''}<input class="inp" style="width:220px" placeholder="Search sounds..." data-xi="sbq" value="${esc(SB.q)}"></div></div>
    <div class="sb-drop mt" id="sbDrop">${list.length ? `<div class="sbg">${list.map(x => { const c = sbCfg(x.name); return `<div class="sbt${SB.playing.has(x.name) ? ' on' : ''}" data-n="${esc(x.name)}" style="${c.color ? `--sbc:${c.color}` : ''}">
        <button class="sbt-main" data-x="sbplay" data-n="${esc(x.name)}"><span class="sbt-ic">${ic('play')}</span><b>${esc(sbDisp(x.name))}</b>${c.key ? `<em>${esc(prettyKey(c.key))}</em>` : ''}${c.loop ? '<i class="sbt-tag">LOOP</i>' : c.mode === 'toggle' ? '<i class="sbt-tag">TOGGLE</i>' : ''}</button>
        <div class="sbt-prog"><i></i></div>
        <div class="sbt-bar">${keyBtn(c.key, x.name)}<button class="icon-btn${c.fav ? ' fav-on' : ''}" data-x="sbfav" data-n="${esc(x.name)}">${ic('star')}</button><button class="icon-btn" data-x="sbedit" data-n="${esc(x.name)}">${ic('pen')}</button></div></div>`; }).join('')}</div>`
      : `<div class="card empty" style="padding:44px">${all.length ? 'No sounds here.' : 'No sounds yet. Press <b>Add sounds</b>, drag audio files here, or cut sounds out of your Medal clips (Gallery → Medal clips → Edit → Sound).'}</div>`}</div>
    ${ed ? sbEditor(ed) : ''}
    <div class="card mt"><h3 style="margin:0 0 8px">Setting it up with Voicemod</h3><ul class="help"><li>Keep Voicemod open. In <b>Play to mic</b>, pick the <b>Voicemod</b> output (it's picked automatically when found).</li><li>In Discord: Settings → Voice & Video → Input device = <b>Microphone (Voicemod Virtual Audio Device)</b>.</li><li>Turn Discord's noise suppression off, or it may cut the sounds.</li><li>The hub plays the sounds, so keys work while it's hidden but not after you quit NEXUS.</li></ul></div>`;
  }
};
function ttsCard() {
  if (!TT.voices) { ttsVoices(); }
  const t = SBD.settings.tts || {}, vs = TT.voices || [];
  return `<div class="card glow mt"><div class="card-h"><div><h3>Text to speech</h3><p>Type something and it's said out loud through your mic (and your headphones, if Hear it myself is on). Hotkey: give "Text to speech" a key on the Keybinds page.</p></div></div>
    <div class="row" style="flex-wrap:nowrap;align-items:stretch"><textarea class="inp" id="ttsT" style="flex:1;min-height:52px;resize:vertical" placeholder="Type here, press Enter to say it (Shift+Enter = new line)" data-xi="ttst">${esc(TT.text)}</textarea>
      <div style="display:flex;flex-direction:column;gap:6px">${xb(TT.busy ? 'Speaking...' : 'Say it', 'ttssay', '', 'pri', 'play')}${xb('Save line', 'ttssave', '', 'sm', 'star')}${xb('Save as sound', 'ttskeep', TT.last ? '' : 'disabled', 'sm', 'plus')}</div></div>
    <div class="grid g3 mt" style="gap:12px"><div class="field"><span class="lbl">Voice</span><select class="inp" data-xc="ttsvoice">${vs.length ? vs.slice().sort((a, b) => a.name.localeCompare(b.name)).map(v => `<option value="${esc(v.id || v.name)}"${(v.id || v.name) === t.voice || v.name === t.voice ? ' selected' : ''}>${esc(v.name)}${v.lang ? ' · ' + esc(v.lang) : ''}</option>`).join('') : `<option value="">${TT.voices ? 'Default voice' : 'Loading voices...'}</option>`}</select></div>
      <div class="field"><span class="lbl">Speed ${t.rate > 0 ? '+' : ''}${t.rate || 0}</span><input type="range" min="-10" max="10" value="${t.rate || 0}" data-xc="ttsrate"></div>
      <div class="field"><span class="lbl">Loudness ${t.volume ?? 100}%</span><input type="range" min="10" max="100" value="${t.volume ?? 100}" data-xc="ttsvolume"></div></div>
    ${(SBD.ttsSaved || []).length ? `<span class="lbl" style="display:block;margin-top:16px">Saved lines · always spoken with the voice picked above</span><div class="tts-saved mt">${SBD.ttsSaved.map(x => `<div class="tts-line"><button class="sb-play" style="width:34px;height:34px" data-x="ttsplay" data-id="${x.id}">${ic('play')}</button><span>${esc(x.text)}</span>
      <button class="kbtn${SB.capture === 'tts:' + x.id ? ' cap' : ''}" data-x="sbkey" data-n="tts:${x.id}">${SB.capture === 'tts:' + x.id ? 'Press a key...' : x.key ? esc(prettyKey(x.key)) : 'Set key'}</button><button class="icon-btn danger" data-x="ttsdel" data-id="${x.id}">${ic('x')}</button></div>`).join('')}</div>` : ''}
    ${TT.hist.length ? `<span class="lbl" style="display:block;margin-top:14px">Recent</span><div class="chips mt">${TT.hist.map((h, i) => `<button class="chip-i" data-x="ttsagain" data-i="${i}" title="Say again (with the current voice)">${ic('play')}${esc(h.length > 40 ? h.slice(0, 40) + '…' : h)}</button>`).join('')}</div>` : ''}
    <p class="dim" style="font-size:12px;margin:10px 0 0">${vs.length} SAPI 5 voice${vs.length === 1 ? '' : 's'} found. Installed new ones? ${xb('Reload voices', 'ttsreload', '', 'sm', 'refresh')} Some Windows voices won't switch until they're unlocked: ${xb('Unlock Windows voices', 'ttsunlock', '', 'sm', 'key')}</p></div>`;
}
X.ttst = t => { TT.text = t.value; };
X.ttsreload = () => { TT.voices = null; ttsVoices(true); };
X.ttssay = () => { const v = ($('#ttsT') || {}).value || TT.text; TT.text = ''; ttsSpeak(v); };
X.ttsagain = t => { const h = TT.hist[+t.dataset.i]; if (h) ttsSpeak(h); };
X.ttsplay = t => { const x = (SBD.ttsSaved || []).find(y => y.id === t.dataset.id); if (x) ttsSpeak(x.text); };
X.ttssave = async () => { const v = (($('#ttsT') || {}).value || TT.text || (TT.last && TT.last.text) || '').trim(); if (!v) return toast('Type a line first', true); SBD.ttsSaved = (SBD.ttsSaved || []).filter(x => x.text !== v); SBD.ttsSaved.unshift({ id: uid(), text: v, key: '' }); await sbSave(false); toast('Line saved'); refresh(); };
X.ttsdel = async t => { SBD.ttsSaved = (SBD.ttsSaved || []).filter(x => x.id !== t.dataset.id); await sbSave(true); refresh(); };
X.ttsunlock = () => { doCmd('x_tts_unlock'); toast('Unlocking Windows voices...'); setTimeout(() => { TT.voices = null; ttsVoices(true); }, 2500); };
X.ttskeep = async () => { if (!TT.last) return; const r = await postJ('/api/tts/keep', { name: TT.last.name, title: TT.last.text.slice(0, 40) }); if (r.error) return toast(r.error, true); toast('Saved to the soundboard'); SB.list = null; sbLoad(); };
const ttsSet = o => { SBD.settings.tts = Object.assign({}, SBD.settings.tts || {}, o); sbSave(false); refresh(); };
X.ttsvoice = t => ttsSet({ voice: t.value });
X.ttsrate = t => ttsSet({ rate: +t.value });
X.ttsvolume = t => ttsSet({ volume: +t.value });
document.addEventListener('keydown', e => { if (e.target && e.target.id === 'ttsT' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); X.ttssay(); } });

function sbEditor(x) {
  const c = sbCfg(x.name);
  return `<div class="card glow mt" id="sbEd"><div class="card-h"><div><h3>${esc(sbDisp(x.name))}</h3><p class="mono">${esc(x.name)} · ${esc(x.size)}</p></div>${xb('Close', 'sbedclose', '', 'sm', 'x')}</div>
    <div class="grid g4" style="gap:14px"><div class="field"><span class="lbl">Volume ${Math.round((c.vol ?? 1) * 100)}%</span><input type="range" min="0" max="150" value="${Math.round((c.vol ?? 1) * 100)}" data-xc="sbsvol" data-n="${esc(x.name)}"></div>
      <div class="field"><span class="lbl">When pressed again</span>${xseg([['overlap', 'Play again'], ['restart', 'Restart'], ['toggle', 'Stop']], c.mode || 'overlap', 'sbmode')}</div>
      <div class="field"><span class="lbl">Loop</span><button class="sw${c.loop ? ' on' : ''}" data-x="sbloop"></button></div>
      <div class="field"><span class="lbl">Board</span><select class="inp" data-xc="sbsboard"><option value="">None</option>${SBD.boards.map(b => `<option value="${esc(b.id)}"${c.board === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
      <div class="field" style="grid-column:span 2"><span class="lbl">Colour</span><div class="row" style="gap:6px">${SB_COLORS.map(col => `<button class="sb-col${(c.color || '') === col ? ' on' : ''}" data-x="sbcolor" data-v="${col}" style="background:${col || 'var(--panel2)'}"></button>`).join('')}</div></div>
      <div class="field" style="grid-column:span 2"><span class="lbl">Name</span><div class="row" style="flex-wrap:nowrap"><input class="inp" style="flex:1" id="sbRen" value="${esc(sbDisp(x.name))}">${xb('Rename', 'sbrename', '', 'sm', 'check')}</div></div></div>
    <div class="row mt">${xa('Send to Discord', 'dc_send', (DCP.enter ? '1|' : '0|') + x.path, 'sm', 'send')}${xa('Show in folder', 'x_show', x.path, 'sm', 'folder')}<span style="flex:1"></span>${xb('Delete sound', 'sbdel', `data-n="${esc(x.name)}"`, 'sm bad', 'trash')}</div></div>`;
}
X.sbplay = t => sbPlay(t.dataset.n);
X.sbstopall = () => sbStopAll();
X.sbset = t => { SBD.settings[t.dataset.k] = !SBD.settings[t.dataset.k]; sbSave(false); refresh(); };
X.sbdev = t => { SBD.settings[t.dataset.k] = t.value; sbSave(false); };
X.sbvol = t => { SBD.settings[t.dataset.k] = (+t.value) / 100; sbSave(false); };
X.sbdevs = () => { SB.devReady = false; sbDevices(); };
X.sbkey = t => { SB.capture = SB.capture === t.dataset.n ? null : t.dataset.n; refresh(); };
X.sbfav = t => { sbSetCfg(t.dataset.n, { fav: !sbCfg(t.dataset.n).fav }); sbSave(false); refresh(); };
X.sbedit = t => { SB.edit = SB.edit === t.dataset.n ? null : t.dataset.n; refresh(); setTimeout(() => { const e = $('#sbEd'); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 50); };
X.sbedclose = () => { SB.edit = null; refresh(); };
X.sbsvol = t => { sbSetCfg(t.dataset.n, { vol: (+t.value) / 100 }); sbSave(false); refresh(); };
X.sbmode = t => { sbSetCfg(SB.edit, { mode: t.dataset.v }); sbSave(false); refresh(); };
X.sbloop = () => { sbSetCfg(SB.edit, { loop: !sbCfg(SB.edit).loop }); sbSave(false); refresh(); };
X.sbsboard = t => { sbSetCfg(SB.edit, { board: t.value }); sbSave(false); refresh(); };
X.sbcolor = t => { sbSetCfg(SB.edit, { color: t.dataset.v }); sbSave(false); refresh(); };
X.sbrename = async () => {
  const old = SB.edit, to = ($('#sbRen') || {}).value || '';
  const r = await postJ('/api/sounds/rename', { name: old, to });
  if (r.error) return toast(r.error, true);
  if (SBD.sounds[old]) { SBD.sounds[r.name] = SBD.sounds[old]; delete SBD.sounds[old]; }
  SB.edit = r.name; await sbSave(true); SB.list = null; sbLoad();
};
X.sbdel = async t => { if (!await nxConfirm('Delete this sound?')) return; await postJ('/api/sounds/delete', { name: t.dataset.n }); delete SBD.sounds[t.dataset.n]; SB.edit = null; await sbSave(true); SB.list = null; sbLoad(); };
X.sbboard = t => { SB.board = t.dataset.v; refresh(); };
X.sbnewboard = async () => { const n = await nxPrompt('Name of the new board:', '', 'New soundboard'); if (!n) return; const b = { id: uid(), name: n }; SBD.boards.push(b); SB.board = b.id; await sbSave(false); refresh(); };
X.sbrenboard = async () => { const b = SBD.boards.find(x => x.id === SB.board); const n = await nxPrompt('Rename board:', b.name, 'Rename soundboard'); if (!n) return; b.name = n; await sbSave(false); refresh(); };
X.sbdelboard = async () => { if (!await nxConfirm('Delete this board? The sounds stay.')) return; SBD.boards = SBD.boards.filter(x => x.id !== SB.board); for (const n in SBD.sounds) if (SBD.sounds[n].board === SB.board) SBD.sounds[n].board = ''; SB.board = 'all'; await sbSave(false); refresh(); };
X.sbq = t => { SB.q = t.value; clearTimeout(X._sbq); X._sbq = setTimeout(refresh, 120); };
['dragover', 'drop'].forEach(ev => document.addEventListener(ev, async e => {
  if (page !== 'sounds' || !e.dataTransfer) return;
  e.preventDefault();
  if (ev !== 'drop') return;
  const files = [...e.dataTransfer.files].filter(f => /\.(mp3|wav|ogg|m4a|opus|flac|webm)$/i.test(f.name));
  if (!files.length) return toast('Drop audio files (mp3, wav, ogg...)', true);
  for (const f of files) await fetch('/api/sounds/upload?name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'X-Nexus-Token': TOKEN }, body: f });
  toast(`Added ${files.length} sound${files.length > 1 ? 's' : ''}`); sfx('on'); SB.list = null; sbLoad();
}));
store.get('soundboard').then(d => { if (!SBD) { SBD = Object.assign({}, SBD_DEF, d || {}); SBD.settings = Object.assign({}, SBD_DEF.settings, (d && d.settings) || {}); SBD.sounds = SBD.sounds || {}; SBD.boards = SBD.boards || []; sbDevices(); } }).catch(() => {});

(() => {
  const cp = NAV.find(x => x[0] === 'CAPTURE'), ap = NAV.find(x => x[0] === 'APPS');
  Object.assign(IC, { qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
    sound: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>' });
  if (cp && !cp[1].some(x => x[0] === 'qr')) cp[1].push(['qr', 'QR Codes', 'qr']);
  if (ap && !ap[1].some(x => x[0] === 'sounds')) ap[1].push(['sounds', 'Soundboard', 'sound']);
  ORDER.length = 0; NAV.forEach(g => g[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();


/* ================================================================== Game recaps + Roblox FPS cap (build 25) */
(() => {
  Object.assign(IC, { chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>' });
  const g = NAV.find(x => x[0] === 'GAMING');
  if (g && !g[1].some(x => x[0] === 'recaps')) g[1].push(['recaps', 'Recaps', 'chart']);
  ORDER.length = 0; NAV.forEach(g2 => g2[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();

const RC = { list: null, t: 0, game: 'all', busy: false };
const rcLoad = async () => { if (RC.busy) return; RC.busy = true; try { RC.list = (await getJ('/api/recaps')).recaps || []; } catch (e) { RC.list = RC.list || []; } RC.t = Date.now(); RC.busy = false; refresh(); };
const rcDate = s => { const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/.exec(String(s || '')); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null; };
const rcDur = s => s >= 3600 ? `${s / 3600 | 0}h ${String((s / 60 | 0) % 60).padStart(2, '0')}m` : `${Math.max(1, s / 60 | 0)}m`;
const rcHot = (v, warn) => v > 0 ? `<b style="color:${v >= warn ? 'var(--warn)' : 'var(--text)'}">${v}°C</b>` : '<b class="dim">--</b>';
const rcSpark = a => {
  if (!a || a.length < 2) return '';
  const mx = Math.max(...a) * 1.08 || 1, mn = Math.min(...a) * 0.9, w = 300, h = 46;
  const pts = a.map((v, i) => `${(i / (a.length - 1) * w).toFixed(1)},${(h - (v - mn) / (mx - mn || 1) * (h - 4) - 2).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:46px;display:block;margin-top:10px"><polyline points="0,${h} ${pts} ${w},${h}" fill="color-mix(in srgb, var(--accent) 14%, transparent)" stroke="none"/><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
};
P.recaps = {
  key: () => 'recaps' + MV,
  html() {
    if (!RC.list) { rcLoad(); return head('Game Recaps', '') + '<div class="empty">Loading...</div>'; }
    if (Date.now() - RC.t > 20000) setTimeout(rcLoad, 0);
    const games = [...new Set(RC.list.map(r => r.game))].sort();
    const list = RC.list.filter(r => RC.game === 'all' || r.game === RC.game);
    const wk = Date.now() - 7 * 864e5, week = RC.list.filter(r => (rcDate(r.end) || 0) >= wk);
    const wsecs = week.reduce((a, r) => a + (r.secs || 0), 0), per = {};
    week.forEach(r => per[r.game] = (per[r.game] || 0) + (r.secs || 0));
    const top = Object.entries(per).sort((a, b) => b[1] - a[1])[0];
    const hotC = Math.max(0, ...week.map(r => r.cpuT || 0)), hotG = Math.max(0, ...week.map(r => r.gpuT || 0));
    return head('Game Recaps', 'Every game you play is saved here when you close it: playtime, FPS and how hot your PC got. Sessions under 2 minutes are skipped.',
      `<div class="row">${xb('Refresh', 'rcref', '', '', 'refresh')}${RC.list.length ? xb('Clear all', 'rcclear', '', 'bad', 'trash') : ''}</div>`) +
    `<div class="grid g4 mb"><div class="mini"><span class="lbl">Sessions this week</span><b class="big" style="font-size:24px">${week.length}</b></div>
      <div class="mini"><span class="lbl">Played this week</span><b class="big" style="font-size:24px;color:var(--accent)">${rcDur(wsecs)}</b></div>
      <div class="mini"><span class="lbl">Most played</span><b class="big" style="font-size:18px">${top ? esc(top[0]) : '--'}</b>${top ? `<span class="dim" style="font-size:12px">${rcDur(top[1])}</span>` : ''}</div>
      <div class="mini"><span class="lbl">Hottest this week</span><b class="big" style="font-size:18px">CPU ${hotC || '--'}° · GPU ${hotG || '--'}°</b></div></div>
    ${games.length > 1 ? `<div class="row mb"><span class="lbl">Game</span><select class="inp" style="width:240px" data-xc="rcgame"><option value="all">All games</option>${games.map(n => `<option${n === RC.game ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>` : ''}
    ${list.length ? `<div class="grid g2">${list.slice(0, 120).map(r => { const d = rcDate(r.start), e = rcDate(r.end);
      return `<div class="card"><div class="card-h"><div><h3>${esc(r.game)}${r.cut ? ' <span class="rc-tag" title="NEXUS closed while the game was still running">cut short</span>' : ''}</h3>
        <p>${d ? d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + (e ? '–' + e.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '') : ''}</p></div>
        <div class="row"><b class="big" style="font-size:22px;color:var(--accent)">${rcDur(r.secs || 0)}</b>${xb('', 'rcdel', `data-id="${esc(r.id)}" title="Delete"`, 'sm bad', 'trash')}</div></div>
        <div class="grid g5" style="gap:8px">
          <div class="mini"><span class="lbl">Avg FPS</span>${r.fpsAvg ? `<b>${r.fpsAvg}</b>` : '<b class="dim">--</b>'}</div>
          <div class="mini"><span class="lbl">1% low</span>${r.fpsLow ? `<b style="color:${r.fpsLow < 30 ? 'var(--warn)' : 'var(--text)'}">${r.fpsLow}</b>` : '<b class="dim">--</b>'}</div>
          <div class="mini"><span class="lbl">Top FPS</span>${r.fpsMax ? `<b>${r.fpsMax}</b>` : '<b class="dim">--</b>'}</div>
          <div class="mini"><span class="lbl">CPU max</span>${rcHot(r.cpuT, 85)}</div>
          <div class="mini"><span class="lbl">GPU max</span>${rcHot(r.gpuT, 83)}</div></div>
        ${r.spark ? rcSpark(r.spark) : `<p class="dim" style="font-size:12px;margin:10px 0 0">No FPS for this one: FPS needs NEXUS running as administrator (or the overlay on).</p>`}
        ${r.cpuL != null ? `<p class="dim" style="font-size:12px;margin:8px 0 0">Average load: CPU ${r.cpuL}% · GPU ${r.gpuL}%${r.focus ? ` · in the game window ${rcDur(r.focus)}` : ''}</p>` : (r.focus ? `<p class="dim" style="font-size:12px;margin:8px 0 0">In the game window ${rcDur(r.focus)}</p>` : '')}</div>`; }).join('')}</div>`
      : `<div class="card empty" style="padding:50px">${RC.list.length ? 'No recaps for this game.' : 'No recaps yet. Play something for 2+ minutes, close the game, and its recap shows up here.'}</div>`}`;
  }
};
X.rcref = () => rcLoad();
X.rcgame = t => { RC.game = t.value; refresh(); };
X.rcdel = async t => { await postJ('/api/recaps/del', { id: t.dataset.id }); RC.list = RC.list.filter(r => r.id !== t.dataset.id); refresh(); };
X.rcclear = async () => { if (!await nxConfirm('Delete all game recaps?')) return; await postJ('/api/recaps/clear', {}); RC.list = []; refresh(); };



/* ================================================================== Download watcher (build 26) */
(() => {
  Object.assign(IC, { dlico: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>' });
  const g = NAV.find(x => x[0] === 'FILES');
  if (g && !g[1].some(x => x[0] === 'downloads')) g[1].unshift(['downloads', 'Downloads', 'dlico']);
  ORDER.length = 0; NAV.forEach(g2 => g2[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();
const DLS = { st: null, sig: '' };
const dlB = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';
const dlEta = s => s == null ? '' : s >= 3600 ? `${s / 3600 | 0}h ${(s / 60 | 0) % 60}m left` : s >= 60 ? `${s / 60 | 0}m ${s % 60}s left` : `${s}s left`;
const dlRow = d => {
  const pct = d.total ? Math.min(100, d.done / d.total * 100) : null;
  return `<div class="dl-row"><div class="dl-ic">${d.kind === 'steam' && d.appid ? `<img src="/api/steam/cover?a=${d.appid}&k=h&t=${TOKEN}" alt="" onerror="this.remove()">` : ic(d.kind === 'steam' ? 'steam' : 'dlico')}</div>
    <div class="dl-mid"><div class="dl-top"><b>${esc(d.name)}</b><span class="dim">${d.kind === 'steam' ? (d.update ? 'Steam update' : 'Steam') : 'Browser'}</span></div>
      <div class="dl-bar${pct == null ? ' indet' : ''}"><i style="width:${pct == null ? 100 : pct.toFixed(1)}%"></i></div>
      <div class="dl-sub"><span>${dlB(d.done || 0)}${d.total ? ' / ' + dlB(d.total) : ''}${pct != null ? ` · ${pct.toFixed(0)}%` : ''}</span>
        <span>${d.stalled ? '<em class="warn-t">paused / waiting</em>' : `<b style="color:var(--accent)">${dlB(d.speed || 0)}/s</b> ${dlEta(d.eta)}`}</span></div></div></div>`;
};
const dlPoll = async () => {
  if (page !== 'downloads' && page !== 'dashboard') return;
  try {
    const st = await getJ('/api/downloads');
    const sig = JSON.stringify([st.active.map(a => [a.key, a.done, a.stalled]), st.recent.map(r => r.key + r.ended)]);
    DLS.st = st;
    if (sig !== DLS.sig) { DLS.sig = sig; refresh(); }
  } catch (e) { }
};
setInterval(dlPoll, 2000);
P.downloads = {
  key: () => 'dl' + MV,
  html() {
    if (!DLS.st) { setTimeout(dlPoll, 0); return head('Downloads', '') + '<div class="empty">Loading...</div>'; }
    const st = DLS.st, tot = st.active.reduce((a, d) => a + (d.speed || 0), 0);
    return head('Downloads', 'Steam downloads and browser downloads in one place. You get a toast when one finishes.',
      st.active.length ? `<div class="mini" style="padding:8px 14px"><span class="lbl">Total speed</span><b style="color:var(--accent)">${dlB(tot)}/s</b></div>` : '') +
    `<div class="card mb"><div class="card-h"><div><h3>In progress</h3><p>Watching: Steam + ${st.dirs.map(d => esc(d.split('\\').pop())).join(', ') || 'Downloads'}</p></div></div>
      ${st.active.length ? st.active.map(dlRow).join('') : '<div class="empty" style="padding:30px">Nothing downloading right now.</div>'}</div>
    <div class="card"><div class="card-h"><div><h3>Finished</h3><p>Since NEXUS started</p></div>${st.recent.length ? xb('Clear', 'dlclear', '', 'sm', 'trash') : ''}</div>
      ${st.recent.length ? st.recent.map(r => `<div class="dl-row done"><div class="dl-ic">${ic(r.kind === 'steam' ? 'steam' : 'check')}</div>
        <div class="dl-mid"><div class="dl-top"><b>${esc(r.name)}</b><span class="dim">${dlB(r.done || 0)} · ${new Date(r.ended * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div></div>
        ${r.kind !== 'steam' && r.path ? `<div class="row">${xa('', 'x_open_file', r.path, 'sm', 'ext', 'title="Open"')}${xa('', 'x_show', r.path, 'sm', 'folder', 'title="Show in folder"')}</div>` : ''}</div>`).join('')
      : '<div class="empty" style="padding:24px">Nothing finished yet.</div>'}</div>`;
  }
};
X.dlclear = async () => { await postJ('/api/downloads/clear', {}); DLS.st.recent = []; refresh(); };
(() => {
  const d = P.dashboard;
  P.dashboard = {
    tick: d.tick,                     // keep the live numbers and charts updating
    key: s => d.key(s) + '|dl' + DLS.sig,
    html: s => {
      const base = d.html(s), a = DLS.st && DLS.st.active;
      if (!a || !a.length) return base;
      return base + `<div class="card mt"><div class="card-h"><div><h3>Downloading</h3><p>${a.length} active</p></div>${xb('Open', 'dlgo', '', 'sm', 'dlico')}</div>${a.slice(0, 3).map(dlRow).join('')}</div>`;
    }
  };
})();
X.dlgo = () => go('downloads');


/* ================================================================== Greeting, free games, achievements (build 27) */
(() => {
  Object.assign(IC, { trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M12 8C10 4 7 4 7 6.5S10 8 12 8zM12 8c2-4 5-4 5-1.5S14 8 12 8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>' });
  const ap = NAV.find(x => x[0] === 'APPS');
  if (ap && !ap[1].some(x => x[0] === 'achv')) ap[1].splice(1, 0, ['achv', 'Achievements', 'trophy']);
  ORDER.length = 0; NAV.forEach(g2 => g2[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();

const GR = { g: null, t: 0, busy: false, open: false, city: null, name: null };
const FG = { d: null, t: 0, busy: false };
const grLoad = async () => { if (GR.busy) return; GR.busy = true; try { GR.g = await getJ('/api/greet'); } catch (e) { } GR.t = Date.now(); GR.busy = false; refresh(); };
const fgLoad = async (force) => { if (FG.busy) return; FG.busy = true; try { FG.d = force ? await postJ('/api/free/check', {}) : await getJ('/api/free'); } catch (e) { FG.d = FG.d || { epic: [], steam: [], epicNext: [], error: e.message }; } FG.t = Date.now(); FG.busy = false; refresh(); };
const grSet = async o => { try { GR.g = await postJ('/api/greet/settings', o); } catch (e) { toast('Failed: ' + e.message); } refresh(); };
const fgEnd = s => { if (!s) return 'no end date'; const d = new Date(s.replace(' ', 'T')); if (isNaN(d)) return ''; const h = (d - Date.now()) / 36e5; return h <= 0 ? 'ended' : h < 48 ? `${Math.ceil(h)}h left` : 'until ' + d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
const wIcon = c => c == null ? 'sun' : 'sun';
const grCard = () => {
  const g = GR.g;
  if (!g) return '';
  const w = g.weather;
  return `<div class="card glow mb gr-card"><div class="card-h"><div><h3 style="font-size:20px">${esc(g.part)}${g.name ? ', ' + esc(g.name) : ''}</h3><p>${esc(g.time)}</p></div>
    <div class="row">${xb('', 'grspeak', 'title="Read it out loud now"', 'sm', 'sound')}${xb('', 'gropen', 'title="Greeting settings"', 'sm', 'gear')}</div></div>
    <div class="gr-row">${w ? `<div class="gr-w"><b>${w.temp}°</b><span>${esc(w.sky)}<br><em>${esc(w.city)} · H ${w.hi}° L ${w.lo}°${w.rain ? ` · ${w.rain}% rain` : ''}</em></span></div>` : '<div class="dim">Weather unavailable</div>'}
      <div class="gr-up"><span class="lbl">Updated since last time</span>${g.updates.length ? `<div class="gr-chips">${g.updates.slice(0, 8).map(u => `<span>${esc(u.name)}</span>`).join('')}${g.updates.length > 8 ? `<span>+${g.updates.length - 8}</span>` : ''}</div>` : '<p class="dim" style="margin:6px 0 0">No game updates.</p>'}</div></div>
    ${GR.open ? `<div class="gr-set mt"><div class="set"><span>Greet me when NEXUS starts <span class="dim" style="font-size:12px">(at most every 3 hours)</span></span><button class="sw${g.on ? ' on' : ''}" data-x="gron"></button></div>
      <div class="set"><span>Say it out loud (Windows voice)</span><button class="sw${g.speak ? ' on' : ''}" data-x="grsp"></button></div>
      <div class="row mt"><input class="inp" style="width:180px" placeholder="Your name (optional)" data-xi="grname" value="${esc(GR.name ?? g.cfgName ?? '')}">
        <input class="inp" style="width:200px" placeholder="City (empty = automatic)" data-xi="grcity" value="${esc(GR.city ?? g.city ?? '')}">${xb('Save', 'grsave', '', 'pri sm', 'check')}</div></div>` : ''}</div>`;
};
const fgTile = (x, next) => `<div class="fg-t"><div class="fg-img" style="background-image:url('${esc(x.img)}')"><span class="fg-st ${x.store === 'Epic' ? 'ep' : 'sm'}">${esc(x.store)}</span></div>
  <div class="fg-b"><b>${esc(x.title)}</b><span>${next ? 'free from ' + new Date(x.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : fgEnd(x.end)}${x.worth ? ` · <s>${esc(x.worth)}</s>` : ''}</span>
  ${next ? '' : xa('Claim', 'x_open', x.url, 'pri sm', 'ext')}</div></div>`;
const fgCard = () => {
  const d = FG.d;
  if (!d) return '';
  const now = [...(d.epic || []), ...(d.steam || [])];
  return `<div class="card mt"><div class="card-h"><div><h3>Free games</h3><p>Free to keep right now${d.checked ? ' · checked ' + new Date(d.checked * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}. You get a toast when a new one shows up.</p></div>${xb('', 'fgref', 'title="Check now"', 'sm', 'refresh')}</div>
    ${now.length ? `<div class="fg-grid">${now.map(x => fgTile(x)).join('')}</div>` : `<div class="empty" style="padding:24px">${d.error ? esc(d.error) : 'No free games right now.'}</div>`}
    ${(d.epicNext || []).length ? `<span class="lbl" style="display:block;margin:16px 0 8px">Coming next on Epic</span><div class="fg-grid">${d.epicNext.map(x => fgTile(x, true)).join('')}</div>` : ''}</div>`;
};
(() => {
  const d = P.dashboard;
  P.dashboard = {
    tick: d.tick,                     // keep the live numbers and charts updating
    key: s => d.key(s) + '|gr' + MV,
    html: s => {
      if (!GR.g || Date.now() - GR.t > 15 * 60e3) setTimeout(grLoad, 0);
      if (!FG.d || Date.now() - FG.t > 30 * 60e3) setTimeout(() => fgLoad(false), 0);
      const base = d.html(s), i = base.indexOf('<div class="card glow hero">');
      return (i > 0 ? base.slice(0, i) + grCard() + base.slice(i) : grCard() + base) + fgCard();
    }
  };
})();
X.gropen = () => { GR.open = !GR.open; refresh(); };
X.gron = () => grSet({ on: !GR.g.on });
X.grsp = () => grSet({ speak: !GR.g.speak });
X.grname = t => { GR.name = t.value; };
X.grcity = t => { GR.city = t.value; };
X.grsave = async () => { await grSet({ name: (GR.name ?? GR.g.cfgName ?? '').trim(), city: (GR.city ?? GR.g.city ?? '').trim() }); GR.name = GR.city = null; toast('Greeting saved'); };
X.grspeak = () => { if (GR.g) try { const u = new SpeechSynthesisUtterance(GR.g.text); speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } };
X.fgref = () => fgLoad(true);

/* achievements */
const ACH = { o: null, t: 0, busy: false, open: null, det: {}, q: '', show: 'all' };
const acLoad = async force => { if (ACH.busy) return; ACH.busy = true; try { ACH.o = await getJ('/api/achv' + (force ? '?force=1' : '')); } catch (e) { ACH.o = { error: 'fail', detail: e.message }; } ACH.t = Date.now(); ACH.busy = false; refresh(); if (ACH.o && ACH.o.busy) setTimeout(() => { if (page === 'achv') acLoad(false); }, 1500); };
const acDet = async a => { try { ACH.det[a] = await getJ('/api/achv/game?a=' + a); } catch (e) { ACH.det[a] = { error: e.message }; } refresh(); };
P.achv = {
  key: () => 'achv' + MV,
  html() {
    if (!ACH.o) { acLoad(false); return head('Achievements', '') + '<div class="empty">Loading...</div>'; }
    const o = ACH.o;
    if (o.error === 'nokey') return head('Achievements', 'Your Steam achievements, per game.') + `<div class="card" style="max-width:640px"><h3 style="margin:0 0 6px">Needs your Steam Web API key</h3><p class="dim" style="margin:0 0 14px">The same key as the Steam friends tab. Get one free at <a class="acc" href="https://steamcommunity.com/dev/apikey" target="_blank">steamcommunity.com/dev/apikey</a> (any domain, e.g. localhost).</p>
      <div class="row" style="flex-wrap:nowrap"><input class="inp mono" style="flex:1" placeholder="Steam Web API key" data-xi="frkey" value="">${xb('Save', 'acsavekey', '', 'pri', 'check')}</div></div>`;
    const games = (o.games || []).filter(g => !ACH.q || g.name.toLowerCase().includes(ACH.q.toLowerCase()));
    const got = (o.games || []).reduce((a, g) => a + g.got, 0), all = (o.games || []).reduce((a, g) => a + g.total, 0), perfect = (o.games || []).filter(g => g.got === g.total).length;
    const g = ACH.open && (o.games || []).find(x => x.appid === ACH.open), det = ACH.open && ACH.det[ACH.open];
    if (ACH.open && !det) acDet(ACH.open);
    return head('Achievements', 'Your Steam achievements. "Easiest left" = the locked ones most players have, so the likeliest next unlocks.',
      `<div class="row">${o.busy ? `<span class="dim" style="font-size:12px">Checking games ${o.done}/${o.of}...</span>` : ''}${xb('Refresh', 'acref', '', '', 'refresh')}</div>`) +
    (o.error === 'private' ? '<div class="card mb"><p class="warn-t" style="margin:0">Steam says your game details are private. Set Steam profile > Privacy > Game details to Public.</p></div>' : '') +
    `<div class="grid g3 mb"><div class="mini"><span class="lbl">Unlocked</span><b class="big" style="font-size:24px;color:var(--accent)">${got} <span class="dim" style="font-size:14px">/ ${all}</span></b></div>
      <div class="mini"><span class="lbl">Games with achievements</span><b class="big" style="font-size:24px">${(o.games || []).length}</b></div>
      <div class="mini"><span class="lbl">100% games</span><b class="big" style="font-size:24px;color:var(--ok)">${perfect}</b></div></div>
    ${g ? `<div class="card glow mb"><div class="card-h"><div><h3>${esc(g.name)}</h3><p>${g.got} / ${g.total} unlocked · ${Math.round(g.got / g.total * 100)}%</p></div><div class="row">${xseg([['all', 'All'], ['left', 'Locked'], ['got', 'Unlocked']], ACH.show, 'acshow')}${xb('', 'acclose', 'title="Close"', 'sm', 'x')}</div></div>
      ${!det ? '<div class="empty">Loading...</div>' : det.error ? `<p class="off-t">${esc(det.error)}</p>` : (() => {
        const left = det.list.filter(a => !a.got).sort((a, b) => b.pct - a.pct);
        const list = ACH.show === 'left' ? left : ACH.show === 'got' ? det.list.filter(a => a.got).sort((a, b) => b.when - a.when) : [...left, ...det.list.filter(a => a.got).sort((a, b) => b.when - a.when)];
        return `${left.length ? `<span class="lbl">Easiest left</span><div class="ac-easy mt">${left.slice(0, 3).map(a => `<div class="ac-e">${a.icon ? `<img src="${esc(a.icon)}" alt="">` : ''}<div><b>${esc(a.name)}</b><span>${esc(a.desc)}</span><em>${a.pct}% of players have it</em></div></div>`).join('')}</div>` : '<p class="ok-t">All unlocked. Perfect game!</p>'}
        <div class="ac-list mt">${list.map(a => `<div class="ac-a${a.got ? ' got' : ''}">${a.icon ? `<img src="${esc(a.icon)}" alt="">` : '<i></i>'}<div class="grow"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div>
          <div class="ac-r">${a.got ? `<span class="ok-t">${new Date(a.when * 1000).toLocaleDateString()}</span>` : ''}<em>${a.pct}%</em></div></div>`).join('')}</div>`; })()}</div>` : ''}
    <div class="row mb"><input class="inp" style="width:260px" placeholder="Search games" data-xi="acq" value="${esc(ACH.q)}"></div>
    ${games.length ? `<div class="ac-grid">${games.map(x => { const pc = Math.round(x.got / x.total * 100); return `<div class="ac-g${x.appid === ACH.open ? ' on' : ''}" data-x="acopen" data-a="${x.appid}">
      <img src="/api/steam/cover?a=${x.appid}&k=h&t=${TOKEN}" alt="" onerror="this.style.visibility='hidden'"><div class="ac-gb"><b>${esc(x.name)}</b>
      <div class="dl-bar"><i style="width:${pc}%;${pc === 100 ? 'background:var(--ok)' : ''}"></i></div><span>${x.got} / ${x.total} · ${pc}%</span></div></div>`; }).join('')}</div>`
      : `<div class="card empty" style="padding:40px">${o.busy ? 'Checking your games...' : 'No achievements found yet.'}</div>`}`;
  }
};
X.acref = () => acLoad(true);
X.acopen = t => { ACH.open = ACH.open === t.dataset.a ? null : t.dataset.a; ACH.show = 'all'; refresh(); window.scrollTo && document.querySelector('.content, main')?.scrollTo?.({ top: 0, behavior: 'smooth' }); };
X.acclose = () => { ACH.open = null; refresh(); };
X.acshow = t => { ACH.show = t.dataset.v; refresh(); };
X.acq = t => { ACH.q = t.value; clearTimeout(X._acq); X._acq = setTimeout(() => { refresh(); const i = document.querySelector('[data-xi=acq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300); };
X.acsavekey = async () => { await store.put('steam_settings', Object.assign((await store.get('steam_settings')) || {}, { apiKey: ((ST.settings || {}).apiKey || '').trim() })); ACH.o = null; refresh(); };


/* ================================================================== Spotify (build 29b) */
/* Spotify tab (APPS) + dashboard card. Song, cover, progress and the real liked state come from
   /api/spotify/now (spotify.ps1 reads Windows' media session and Spotify's own buttons).
   Lyrics come from LRCLIB through /api/spotify/lyrics. The buttons run NEXUS actions, same as the hotkeys. */
Object.assign(IC, {
  spmusic: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  spprev: '<path d="M19 20 9 12l10-8z"/><path d="M5 19V5"/>',
  spnext: '<path d="m5 4 10 8-10 8z"/><path d="M19 5v14"/>',
  sppause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  spheart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>'
});
Object.assign(IC, {
  spshuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  sprepeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  sprepeat1: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/>',
  spvol: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>',
  spvol0: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  spbookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  spext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  spdel: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  sprefresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'
});
const SPCSS = `
.spx{--spc:#3a3a3a;position:relative;border-radius:18px;overflow:hidden;background:#121212;color:#fff;font-family:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif}
.spx-top{display:flex;gap:28px;align-items:flex-end;padding:34px 32px 26px;background:linear-gradient(180deg,var(--spc) 0%,color-mix(in srgb,var(--spc) 52%,#121212) 100%);transition:background .6s}
.spx-art{width:232px;height:232px;flex:none;border-radius:8px;object-fit:cover;box-shadow:0 8px 40px rgba(0,0,0,.55);background:#282828;display:grid;place-items:center}
.spx-art svg{width:72px;height:72px;color:#7a7a7a}
.spx-meta{min-width:0;flex:1}
.spx-kind{font-size:13px;font-weight:600}
.spx-title{font-size:clamp(32px,4.6vw,72px);font-weight:900;line-height:1.18;padding-bottom:.06em;letter-spacing:-.03em;margin:4px 0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spx-sub{font-size:14px;color:rgba(255,255,255,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spx-sub b{color:#fff;font-weight:700}
.spx-bar{display:flex;align-items:center;gap:14px;padding:22px 32px;background:linear-gradient(180deg,color-mix(in srgb,var(--spc) 30%,#121212),#121212 90px)}
.spx-play{width:56px;height:56px;border-radius:50%;border:0;padding:0;background:#1ed760;color:#000;display:grid;place-items:center;cursor:pointer;transition:transform .12s,background .12s;flex:none}
.spx-play:hover{transform:scale(1.05);background:#3be477}
.spx-play svg{width:22px;height:22px;fill:#000;stroke:none}
.spx-ib{width:40px;height:40px;border:0;padding:0;background:none;color:#b3b3b3;display:grid;place-items:center;cursor:pointer;border-radius:50%;transition:color .12s,transform .12s;flex:none}
.spx-ib:hover{color:#fff;transform:scale(1.07)}
.spx-ib svg{width:22px;height:22px}
.spx-ib.on,.spx-ib.on:hover{color:#1ed760}
.spx-ib svg.fill{fill:currentColor}
.spx-prog{flex:1;display:flex;align-items:center;gap:10px;font-size:12px;color:#a7a7a7;font-variant-numeric:tabular-nums;min-width:160px;margin-left:8px}
.spx-track{flex:1;height:4px;border-radius:2px;background:#4d4d4d;overflow:hidden}
.spx-track i{display:block;height:100%;background:#fff;border-radius:2px}
.spx-bar:hover .spx-track i{background:#1ed760}
.spx-open{background:transparent;border:1px solid #7c7c7c;color:#fff;border-radius:999px;padding:7px 16px;font-weight:700;font-size:13px;cursor:pointer;flex:none;transition:transform .12s,border-color .12s}
.spx-open:hover{border-color:#fff;transform:scale(1.03)}
.spx-body{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr);gap:22px;padding:6px 32px 32px}
.spx-lyr{border-radius:12px;background:var(--spc);padding:26px 30px 120px;height:460px;overflow-y:auto;scrollbar-width:none;position:relative;transition:background .6s}
.spx-lyr::-webkit-scrollbar{display:none}
.spx-lyr h4{margin:0 0 18px;font-size:15px;font-weight:800;letter-spacing:.02em}
.spx-l{font-size:26px;font-weight:800;line-height:1.32;margin:0 0 12px;color:rgba(255,255,255,.36);transition:color .3s}
.spx-l.past{color:rgba(255,255,255,.66)}
.spx-l[data-x]{cursor:pointer}
.spx-l[data-x]:hover{color:rgba(255,255,255,.9)}
.spx-ro{display:block;font-size:15px;font-weight:600;line-height:1.3;margin-top:3px;opacity:.78;letter-spacing:.01em}
.spx-tr{display:block;font-size:14px;font-weight:500;font-style:italic;line-height:1.3;margin-top:2px;opacity:.6}
.spx-lcol{min-width:0;display:flex;flex-direction:column;gap:10px}
.spx-lbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:30px}
.spx-chip{background:#2a2a2a;color:#fff;border:0;border-radius:999px;padding:6px 14px;font-weight:700;font-size:13px;cursor:pointer}
.spx-chip.on{background:#fff;color:#000}
.spx-ovl{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap;margin-left:6px}
.spx-chip.sm{padding:4px 11px;font-size:12px;background:#222;color:#bbb}
.spx-chip.sm.on{background:#1ed760;color:#000}
.spx-tim{margin-left:auto;display:flex;align-items:center;gap:4px;color:#a7a7a7;font-size:12px;font-weight:700}
.spx-tim button{background:#2a2a2a;color:#fff;border:0;border-radius:6px;padding:5px 9px;font-size:12px;font-weight:700;cursor:pointer;font-variant-numeric:tabular-nums}
.spx-tim button:hover{background:#3a3a3a}
.spx-l.cur{color:#fff}
.spx-l.plain{color:#fff;font-size:22px}
.spx-empty{color:rgba(255,255,255,.8);font-size:20px;font-weight:800;line-height:1.4}
.spx-src{margin-top:26px;font-size:11px;color:rgba(255,255,255,.55)}
.spx-side{display:flex;flex-direction:column;gap:16px}
.spx-card{background:#181818;border-radius:12px;padding:18px 20px}
.spx-card h4{margin:0 0 10px;font-size:16px;font-weight:800;color:#fff}
.spx-key{display:flex;justify-content:space-between;align-items:center;padding:7px 0;color:#b3b3b3;font-size:14px}
.spx-tips{margin:0;padding-left:18px;color:#a7a7a7;font-size:13px;line-height:1.55}
.spx-tips li{margin-bottom:6px}
.spd{display:flex;align-items:center;gap:14px}
.spd .spd-art{width:58px;height:58px;border-radius:6px;object-fit:cover;flex:none;background:#282828;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.spd .spx-ib{width:34px;height:34px}.spd .spx-ib svg{width:19px;height:19px}
.spd .spx-play{width:40px;height:40px}.spd .spx-play svg{width:16px;height:16px}
.spd-prog{height:3px;border-radius:2px;background:color-mix(in srgb,currentColor 16%,transparent);margin-top:9px;overflow:hidden}
.spd-prog i{display:block;height:100%;background:#1ed760}
@media (max-width:980px){.spx-body{grid-template-columns:1fr}.spx-top{flex-direction:column;align-items:flex-start}.spx-art{width:170px;height:170px}}`;
if (!document.getElementById('spx-css')) { const st = document.createElement('style'); st.id = 'spx-css'; st.textContent = SPCSS; document.head.appendChild(st); }
if (!document.getElementById('spx2-css')) {
  const st = document.createElement('style'); st.id = 'spx2-css';
  st.textContent = `
.spx-vol{display:flex;align-items:center;gap:8px;color:#b3b3b3;font-size:12px;font-variant-numeric:tabular-nums;flex:none}
.spx-vol svg{width:18px;height:18px;flex:none}
.spx-vol input{width:110px;accent-color:#1ed760;cursor:pointer}
.spx-vol span{width:34px;text-align:right}
.spx-ch{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;flex-wrap:wrap}
.spx-ch h4{margin:0}
.spx-chr{display:flex;align-items:center;gap:8px}
.spx-ch .spx-tabs button{padding:5px 11px;font-size:12px}
.spx-rf{width:30px;height:30px;border:0;border-radius:50%;background:#2a2a2a;color:#fff;display:grid;place-items:center;cursor:pointer;padding:0;flex:none}
.spx-rf:hover{background:#3a3a3a}
.spx-rf svg{width:15px;height:15px}
.spx-rf.busy svg{animation:spin .8s linear infinite}
.spx-note{color:#a7a7a7;font-size:12px;margin:-4px 0 10px;line-height:1.4}
.spx-vb{border:0;background:none;color:inherit;display:grid;place-items:center;padding:2px;cursor:pointer;flex:none}
.spx-vb:hover{color:#fff}
.spx-bms{display:flex;flex-direction:column;gap:10px;max-height:420px;overflow-y:auto;scrollbar-width:thin}.spx-fav-card{display:flex;flex-direction:column;gap:14px;padding:22px 24px}.spx-fav-card .spx-ch{margin:0 0 2px}.spx-fav-card .spx-chr{gap:9px;flex-wrap:wrap}.spx-fav-card .spx-bm{padding:11px 13px}.spx-fav-card .spx-bmh{gap:12px}.spx-fav-card .spx-chr select{min-width:0;min-height:36px}.spx-fav-actions{display:flex;align-items:center;gap:10px;margin-top:2px}.spx-fav-actions .spx-note{margin-left:2px}@media(max-width:700px){.spx-fav-card{padding:16px}.spx-fav-card .spx-ch{align-items:flex-start}.spx-fav-card .spx-chr{gap:6px}.spx-fav-actions{flex-wrap:wrap}}
.spx-bm{background:#202020;border-radius:8px;padding:8px 10px}
.spx-bm.cur{outline:1px solid rgba(30,215,96,.45)}
.spx-bmh{display:flex;align-items:center;gap:8px}
.spx-bmh .t{flex:1;min-width:0}
.spx-bmh .t b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spx-bmh .t span{display:block;font-size:12px;color:#a7a7a7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spx-bmt{border:0;border-radius:999px;background:#2a2a2a;color:#fff;padding:4px 10px;font-weight:800;font-size:12px;cursor:default;opacity:.65;flex:none}
.spx-bm.cur .spx-bmt{background:#1ed760;color:#000;cursor:pointer;opacity:1}
.spx-bmn{width:100%;margin-top:6px;background:#2a2a2a;border:1px solid transparent;border-radius:6px;color:#fff;padding:5px 8px;font-size:12px;outline:none;user-select:text}
.spx-bmn:focus{border-color:#fff}
.spx-ib.sm{width:26px;height:26px}
.spx-ib.sm svg{width:15px;height:15px}
.hm-wrap{overflow-x:auto;padding-bottom:6px}
.hm-grid{display:grid;grid-template-columns:38px repeat(24,minmax(15px,1fr));gap:3px;min-width:560px;align-items:center}
.hm-grid>span{font-size:11px;color:var(--dim);line-height:1}
.hm-grid>i{display:block;aspect-ratio:1;border-radius:3px;background:color-mix(in srgb,var(--text) 7%,transparent)}
.hm-grid>i:hover{outline:1px solid var(--text)}
.hm-grid>i.l1{background:color-mix(in srgb,var(--accent) 28%,transparent)}
.hm-grid>i.l2{background:color-mix(in srgb,var(--accent) 50%,transparent)}
.hm-grid>i.l3{background:color-mix(in srgb,var(--accent) 75%,transparent)}
.hm-grid>i.l4{background:var(--accent);box-shadow:0 0 8px -2px var(--accent)}
.hm-sum{display:flex;gap:22px;flex-wrap:wrap;margin-top:14px;font-size:13px;color:var(--dim)}
.hm-sum b{color:var(--text);font-weight:700}`;
  document.head.appendChild(st);
}

const SPN = { d: null, t: 0, busy: false, lyr: {}, color: {}, lastIdx: -2, hold: 0, key: '' };
const spKey = d => d && d.has ? ((d.artist || '') + '|' + (d.title || '')).toLowerCase() : '';
const spSig = d => d ? JSON.stringify([d.run, d.has, d.title, d.artist, d.album, d.playing, d.liked, d.art, Math.round(d.dur || 0), d.shuffle, d.repeat]) : '';
const spT = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const spLine = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
const spArtUrl = d => `/api/spotify/art?v=${d.art}&t=${TOKEN}`;
// prefer the server's reader; fall back to what NEXUS sees in Spotify's window title
const spNowData = s => {
  if (SPN.d && SPN.d.ok) return SPN.d;
  const a = (s && s.spotify) || {};
  return { ok: 0, run: a.run, has: a.run && a.song ? 1 : 0, title: a.song, artist: a.artist, album: '', playing: a.playing, pos: 0, dur: 0, at: 0, liked: null, art: 0 };
};
const spPos = d => {
  if (!d || !d.dur) return 0;
  let p = d.pos || 0;
  if (d.playing) p += (Date.now() - (d.at > 0 ? d.at : SPN.t)) / 1000;
  return Math.max(0, Math.min(d.dur, p));
};
async function spFetch() {
  if (SPN.busy) return;
  SPN.busy = true;
  try {
    const d = await getJ('/api/spotify/now'), before = spSig(SPN.d);
    // right after a lyric-click jump, an answer that left before it may still show the old time
    if (SPN.seekAt && Date.now() - SPN.seekAt < 1500 && SPN.d && spKey(d) === spKey(SPN.d)) { d.pos = SPN.d.pos; d.at = SPN.d.at; }
    SPN.d = d; SPN.t = Date.now();
    const k = spKey(d);
    if (k !== SPN.key) { SPN.key = k; spPushOff(); SPN.lastIdx = -2; SPN.hold = 0; SPN.fast = Date.now() + 15000; }   // new song: poll faster for a while so the cover shows up quickly
    spSyncVol();
    if (page === 'spotify' && k && !SPN.lyr[k]) spLyrics(d);
    if (spSig(d) !== before) refresh();
  } catch (e) { }
  SPN.busy = false;
}
async function spLyrics(d) {
  const k = spKey(d);
  if (!k || SPN.lyr[k]) return;
  SPN.lyr[k] = { loading: 1 };
  try {
    SPN.lyr[k] = await getJ(`/api/spotify/lyrics?artist=${encodeURIComponent(d.artist || '')}&title=${encodeURIComponent(d.title || '')}&album=${encodeURIComponent(d.album || '')}&dur=${d.dur || 0}`);
  } catch (e) { SPN.lyr[k] = { found: 0, error: 'Couldn\'t load lyrics right now.' }; }
  if (page === 'spotify') refresh();
}
// the cover's main colour tints the page, like Spotify does
function spColor(img) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 24;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 24);
    const px = g.getImageData(0, 0, 24, 24).data;
    let r = 0, gr = 0, b = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) {
      const R = px[i], G = px[i + 1], B = px[i + 2], mx = Math.max(R, G, B);
      if (mx < 28) continue;
      const w = (mx - Math.min(R, G, B)) / 255 + 0.12;        // colourful pixels count more
      r += R * w; gr += G * w; b += B * w; n += w;
    }
    if (!n) return;
    r /= n; gr /= n; b /= n;
    const k = Math.min(1.4, 140 / Math.max(r, gr, b, 1));    // dark enough for white text
    const col = `rgb(${Math.round(r * k)},${Math.round(gr * k)},${Math.round(b * k)})`;
    const v = img.dataset.v;
    if (v && SPN.color[v] !== col) { SPN.color[v] = col; refresh(); }
  } catch (e) { }
}
const spHeart = d => `<button class="spx-ib${d.liked ? ' on' : ''}" data-cmd="action" data-id="spot_like" title="${d.liked === true ? 'In your Liked Songs (press to remove)' : d.liked === false ? 'Add to Liked Songs' : 'Like / unlike'}">${ic('spheart', d.liked ? 'fill' : '')}</button>`;
const spCtl = d => `<button class="spx-ib" data-cmd="action" data-id="spot_prev" title="Previous">${ic('spprev')}</button>` +
  `<button class="spx-play" data-cmd="action" data-id="spot_play" title="${d.playing ? 'Pause' : 'Play'}">${ic(d.playing ? 'sppause' : 'play')}</button>` +
  `<button class="spx-ib" data-cmd="action" data-id="spot_next" title="Next">${ic('spnext')}</button>` + spHeart(d);
const spCtlFull = d =>
  `<button class="spx-ib${d.shuffle ? ' on' : ''}" data-x="spshuf" title="${d.shuffle ? 'Shuffle is on (press to turn off)' : 'Shuffle is off (press to turn on)'}">${ic('spshuffle')}</button>` +
  `<button class="spx-ib" data-cmd="action" data-id="spot_prev" title="Previous">${ic('spprev')}</button>` +
  `<button class="spx-play" data-cmd="action" data-id="spot_play" title="${d.playing ? 'Pause' : 'Play'}">${ic(d.playing ? 'sppause' : 'play')}</button>` +
  `<button class="spx-ib" data-cmd="action" data-id="spot_next" title="Next">${ic('spnext')}</button>` +
  `<button class="spx-ib${d.repeat ? ' on' : ''}" data-x="sprep" title="${d.repeat === 2 ? 'Repeating this song (press to turn off)' : d.repeat === 1 ? 'Repeating all songs (press to repeat just this song)' : 'Repeat is off (press to turn on)'}">${ic(d.repeat === 2 ? 'sprepeat1' : 'sprepeat')}</button>` + spHeart(d);
const spVolHtml = d => {
  const v = d.vol != null ? d.vol : (SPN.lastVol != null ? SPN.lastVol : 100);
  return `<div class="spx-vol" title="Spotify's own volume in the Windows mixer"><button class="spx-vb" data-x="spmute" title="Mute / unmute Spotify (hotkey: ${esc(act('spot_mute').pretty || '')})">${ic(v === 0 ? 'spvol0' : 'spvol')}</button><input type="range" min="0" max="100" step="1" value="${v}" id="spVol" data-xi="spvol"><span id="spVolN">${v}%</span></div>`;
};
// move the slider to what Windows says, unless you just touched it
function spSyncVol() {
  const d = SPN.d;
  if (!d || d.vol == null || Date.now() < (SPN.volHold || 0)) return;
  SPN.lastVol = d.vol;
  const el = document.getElementById('spVol');
  if (el && +el.value !== d.vol) { el.value = d.vol; const n = document.getElementById('spVolN'); if (n) n.textContent = d.vol + '%'; }
  spVolIcon(d.vol);
}
function spVolIcon(v) { const b = document.querySelector('.spx-vb'); if (b) b.innerHTML = ic(v === 0 ? 'spvol0' : 'spvol'); }
const spArt = (d, cls) => d.art ? `<img class="${cls}" src="${spArtUrl(d)}" data-v="${d.art}" onload="spColor(this)" onerror="this.style.display='none';this.parentElement.style.background='#282828';" alt="">` : `<div class="${cls}">${ic('spmusic')}</div>`;
const spIdx = (lines, pos) => { let idx = -1; for (let i = 0; i < lines.length; i++) { if (lines[i][0] <= pos + 0.25) idx = i; else break; } return idx; };

function spLyricsHtml(d) {
  const L = SPN.lyr[spKey(d)];
  if (!d.has) return '<div class="spx-empty">Play something in Spotify and the lyrics show up here.</div>';
  if (!L || L.loading) return '<h4>Lyrics</h4><div class="spx-empty">Loading lyrics...</div>';
  if (!L.found) return `<h4>Lyrics</h4><div class="spx-empty">${esc(L.error || 'No lyrics found for this song.')}</div>`;
  if (L.instrumental) return '<h4>Lyrics</h4><div class="spx-empty">This song is instrumental. ♪</div>';
  const src = `<div class="spx-src">Lyrics from ${esc(L.source || 'LRCLIB')}</div>`;
  const pref = spLyrPref();
  const ro = w => {
    const k = (w || '').trim(), r = pref.roma && L.roma && L.roma[k], t = pref.trans && L.trans && L.trans[k];
    return (r ? `<span class="spx-ro">${esc(r)}</span>` : '') + (t ? `<span class="spx-tr">${esc(t)}</span>` : '');
  };
  if (L.synced && L.synced.length) {
    const idx = spIdx(L.synced, spPos(d) - spOff());
    // click any line to jump there in the song
    return L.synced.map(([t, w], i) => `<p class="spx-l${i < idx ? ' past' : i === idx ? ' cur' : ''}" data-t="${t}" data-x="spseek" title="Jump to ${spT(t)}">${esc(w) || '♪'}${ro(w)}</p>`).join('') + src;
  }
  return '<h4>Lyrics</h4>' + (L.plain || []).map(w => `<p class="spx-l plain">${esc(w) || '&nbsp;'}${ro(w)}</p>`).join('') + src;
}

// ---- bookmarks: a song and the moment you were at (kept by the hub server, added with the hotkey or the button)
const BM = { d: null, v: 0, busy: false, sig: '' };
async function bmLoad() {
  if (BM.busy) return; BM.busy = true;
  try {
    const d = await getJ('/api/spotify/bookmarks');
    if (Array.isArray(d)) { const sig = JSON.stringify(d); if (sig !== BM.sig || !BM.d) { BM.sig = sig; BM.d = d; BM.v++; refresh(); } }
  } catch (e) { BM.d = BM.d || []; }
  BM.busy = false;
}
const bmSame = (b, d) => !!(d && d.has && ((b.artist || '') + '|' + (b.title || '')).toLowerCase() === spKey(d));
function bmCardHtml(d) {
  if (!BM.d) setTimeout(bmLoad, 0);
  const rows = (BM.d || []).map(b => { const same = bmSame(b, d);
    return `<div class="spx-bm${same ? ' cur' : ''}"><div class="spx-bmh"><button class="spx-bmt" data-x="spbmjump" data-id="${esc(b.id)}" title="${same ? 'Jump to ' + spT(b.t) : 'Not playing right now'}">${spT(b.t)}</button>
      <div class="t"><b>${esc(b.title)}</b><span>${esc(b.artist)}</span></div>
      <button class="spx-ib sm" data-x="spbmopen" data-id="${esc(b.id)}" title="Open the album in Spotify">${ic('spext')}</button>
      <button class="spx-ib sm" data-x="spbmdel" data-id="${esc(b.id)}" title="Delete">${ic('spdel')}</button></div>
      <input class="spx-bmn" data-xc="spbmnote" data-id="${esc(b.id)}" value="${esc(b.note || '')}" placeholder="Add a note" maxlength="200"></div>`; }).join('');
  return `<div class="spx-card"><div class="spx-ch"><h4>Bookmarks</h4><button class="spx-open" style="padding:4px 12px" data-x="spbmadd" title="Save this moment of the song">Bookmark now</button></div>
    <div class="spx-note">Saves the song and the moment you are at. Hotkey: ${keyOf('spot_mark')}</div>
    <div class="spx-bms">${rows || '<div style="color:#a7a7a7;font-size:13px">No bookmarks yet.</div>'}</div></div>`;
}
const bmPost = async (url, body) => { try { return await postJ(url, body); } catch (e) { toast('Couldn\'t reach the hub server', true); return null; } };
X.spbmadd = async () => {
  const r = await bmPost('/api/spotify/bookmark', {});
  if (r && r.done === 'added') toast(`Bookmarked ${spT(r.item.t)}`);
  else toast(r && r.done === 'nosong' ? 'Play a song first' : 'Couldn\'t save the bookmark', true);
  bmLoad();
};
X.spbmjump = async t => {
  const b = (BM.d || []).find(x => x.id === t.dataset.id); if (!b) return;
  if (!bmSame(b, SPN.d)) { toast('That song isn\'t playing. The arrow opens its album in Spotify; play the song, then press the time.', true); return; }
  if (SPN.d) { SPN.d.pos = b.t; SPN.d.at = Date.now(); }
  SPN.hold = 0; spTick();
  const r = await bmPost('/api/spotify/seek', { t: b.t });
  if (!r || r.done === 'error') toast((r && r.error) || 'Couldn\'t jump', true);
  setTimeout(spFetch, 300);
};
X.spbmopen = async t => {
  const r = await bmPost('/api/spotify/bookmark/open', { id: t.dataset.id });
  if (r && r.done === 'opened') toast(r.album ? 'Opened the album in Spotify. Play the song, then press the time.' : 'Opened a search for it in Spotify');
  else toast((r && r.error) || 'Couldn\'t open Spotify', true);
};
X.spbmdel = async t => { await bmPost('/api/spotify/bookmark/delete', { id: t.dataset.id }); BM.sig = ''; bmLoad(); };
X.spbmnote = async t => { await bmPost('/api/spotify/bookmark/note', { id: t.dataset.id, note: t.value }); BM.sig = ''; bmLoad(); };
setInterval(() => { if (!document.hidden && page === 'spotify') bmLoad(); }, 2500);   // picks up bookmarks made with the hotkey


// Favorites/categories and Spotify playlist sync (browser-local storage)
const SPF = { items: [], cats: ['Favorites'], cat: 'Favorites', links: {}, auth: null };
try { SPF.items = JSON.parse(localStorage.getItem('nexus_sp_favs') || '[]'); SPF.cats = JSON.parse(localStorage.getItem('nexus_sp_cats') || '["Favorites"]'); SPF.links=JSON.parse(localStorage.getItem('nexus_sp_playlist_links')||'{}'); SPF.auth=JSON.parse(localStorage.getItem('nexus_sp_auth')||'null'); } catch {}
const spFavSave = () => { localStorage.setItem('nexus_sp_favs', JSON.stringify(SPF.items)); localStorage.setItem('nexus_sp_cats', JSON.stringify(SPF.cats)); localStorage.setItem('nexus_sp_playlist_links',JSON.stringify(SPF.links)); };
const spFavHtml = d => {
 const current = d && d.has ? d : null, key = current ? spKey(current) : '';
 const saved = SPF.items.some(x=>x.key===key && x.cat===SPF.cat);
 const opts = SPF.cats.map(c=>`<option value="${esc(c)}" ${c===SPF.cat?'selected':''}>${esc(c)}</option>`).join('');
 const rows = SPF.items.filter(x=>x.cat===SPF.cat).map(x=>`<div class="spx-bm"><div class="spx-bmh"><div class="t"><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></div><select data-xc="spfmove" data-key="${esc(x.key)}" title="Move to category" style="background:#222;color:white;border:1px solid #444;border-radius:6px;padding:4px">${SPF.cats.map(c=>`<option ${c===x.cat?'selected':''}>${esc(c)}</option>`).join('')}</select><button class="spx-ib sm" data-x="spfplay" data-key="${esc(x.key)}" title="Play/open in Spotify">${ic('spext')}</button><button class="spx-ib sm" data-x="spfrm" data-key="${esc(x.key)}" title="Remove">${ic('spdel')}</button></div></div>`).join('');
 const link=SPF.links[SPF.cat];
 return `<div class="spx-card spx-fav-card"><div class="spx-ch"><h4>Favorites</h4><div class="spx-chr"><button class="spx-open" style="padding:4px 12px" data-x="spfaddcurrent" title="Add the song currently playing in Spotify">+ Add current song</button><button class="spx-open" style="padding:4px 12px" data-x="spfaddcat">+ Category</button><button class="spx-open" style="padding:4px 12px" data-x="spfdelcat">Delete</button></div></div>
 <div class="spx-chr"><select data-xc="spfcat" style="flex:1;background:#222;color:white;border:1px solid #444;border-radius:8px;padding:7px">${opts}</select><button class="spx-open" style="padding:4px 12px" data-x="spfup">↑</button><button class="spx-open" style="padding:4px 12px" data-x="spfdown">↓</button><button class="spx-open" style="padding:4px 12px" data-x="spfrename">Rename</button></div>
 <div class="spx-note">${current?esc(current.title+' — '+current.artist):'Play a song to favorite it.'}</div>
 ${current?`<div class="spx-note" style="margin:0 0 8px">Currently playing: ${esc(current.title+' — '+current.artist)}</div>`:''}
 <div class="spx-bms">${rows||'<div style="color:#aaa;font-size:13px">No songs in this category.</div>'}</div>
 <div class="spx-fav-actions"><button class="spx-open" style="padding:7px 14px" data-x="spfplaylist">${link?'Sync playlist':'Create Spotify playlist'}</button><button class="spx-ib sm" data-x="spfrefresh" title="Refresh">${ic('sprefresh')}</button><div class="spx-note">${link?'Linked Spotify playlist · sync only adds missing songs.':'Playlist sync requires a Spotify app Client ID setup once.'}</div></div></div>`;
};
X.spfcat=t=>{SPF.cat=t.value;refresh();};
// Add the track Nexus currently detects as playing in Spotify to the selected category.
X.spfaddcurrent=()=>{
  const d=SPN.d;
  if(!d||!d.has||!d.title){toast('Play a song in Spotify first.',true);return;}
  const key=spKey(d);
  if(SPF.items.some(x=>x.key===key&&x.cat===SPF.cat)){toast('That song is already in '+SPF.cat+'.',true);return;}
  const trackUri=d.uri||d.track_uri||'';
  const trackId=(trackUri.match(/^spotify:track:([a-zA-Z0-9]+)/)||trackUri.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?track\/([a-zA-Z0-9]+)/i)||[])[1]||'';
  SPF.items.push({key,title:d.title,artist:d.artist||'',cat:SPF.cat,uri:trackId?'https://open.spotify.com/track/'+trackId:'https://open.spotify.com/search/'+encodeURIComponent((d.title+' '+(d.artist||'')).trim()),track_uri:trackId?'spotify:track:'+trackId:trackUri});
  spFavSave();refresh();toast('Added '+d.title+' to '+SPF.cat+'.');
};
X.spfaddcat=async()=>{const n=await nxPrompt('Category name?', '', 'New category');if(n&&n.trim()&&!SPF.cats.includes(n.trim())){SPF.cats.push(n.trim());SPF.cat=n.trim();spFavSave();refresh();}};
X.spfdelcat=async()=>{if(SPF.cat==='Favorites'){toast('The default Favorites category cannot be deleted.',true);return;}if(await nxConfirm('Delete category '+SPF.cat+' and its saved songs?')){SPF.items=SPF.items.filter(x=>x.cat!==SPF.cat);delete SPF.links[SPF.cat];SPF.cats=SPF.cats.filter(c=>c!==SPF.cat);SPF.cat='Favorites';spFavSave();refresh();}};
X.spfup=()=>{let i=SPF.cats.indexOf(SPF.cat);if(i>0){[SPF.cats[i-1],SPF.cats[i]]=[SPF.cats[i],SPF.cats[i-1]];spFavSave();refresh();}};
X.spfdown=()=>{let i=SPF.cats.indexOf(SPF.cat);if(i>=0&&i<SPF.cats.length-1){[SPF.cats[i+1],SPF.cats[i]]=[SPF.cats[i],SPF.cats[i+1]];spFavSave();refresh();}};
X.spfrename=async()=>{if(SPF.cat==='Favorites'){toast('Rename the default Favorites category is disabled',true);return;}const old=SPF.cat,n=await nxPrompt('Rename category',old,'Rename category');if(n&&n.trim()&&!SPF.cats.includes(n.trim())){SPF.items.forEach(x=>{if(x.cat===old)x.cat=n.trim()});SPF.cats[SPF.cats.indexOf(old)]=n.trim();if(SPF.links[old]){SPF.links[n.trim()]=SPF.links[old];delete SPF.links[old];}SPF.cat=n.trim();spFavSave();refresh();}};
X.spfadd=t=>{const d=SPN.d;if(!d||!d.has)return;const key=spKey(d),old=SPF.items.find(x=>x.key===key);if(old){if(old.cat===SPF.cat)SPF.items=SPF.items.filter(x=>x.key!==key);else old.cat=SPF.cat;}else SPF.items.push({key,title:d.title,artist:d.artist,cat:SPF.cat,uri:'https://open.spotify.com/search/'+encodeURIComponent(d.title+' '+d.artist),track_uri:d.uri||d.track_uri||''});spFavSave();refresh();};
X.spfrm=t=>{SPF.items=SPF.items.filter(x=>x.key!==t.dataset.key||x.cat!==SPF.cat);spFavSave();refresh();};
X.spfmove=t=>{const x=SPF.items.find(x=>x.key===t.dataset.key&&x.cat===SPF.cat);if(x){x.cat=t.value;spFavSave();refresh();}};
X.spfplay=t=>{const x=SPF.items.find(x=>x.key===t.dataset.key);if(x)window.open(x.uri,'_blank');};
X.spfrefresh=()=>{try{SPF.items=JSON.parse(localStorage.getItem('nexus_sp_favs')||'[]');SPF.cats=JSON.parse(localStorage.getItem('nexus_sp_cats')||'["Favorites"]');SPF.links=JSON.parse(localStorage.getItem('nexus_sp_playlist_links')||'{}');refresh();}catch{}};
// OAuth PKCE and playlist syncing. The Spotify app Client ID is configured once, locally.
const spAuthSave=()=>localStorage.setItem('nexus_sp_auth',JSON.stringify(SPF.auth));
const spBase64Url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function spTokenRefresh(){if(!SPF.auth?.refresh_token)throw Error('Spotify authorization expired. Reconnect.');const id=SPF.auth.client_id;const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:SPF.auth.refresh_token,client_id:id})});const j=await r.json();if(!r.ok)throw Error(j.error_description||j.error||'Token refresh failed');SPF.auth={...SPF.auth,...j,expires_at:Date.now()+j.expires_in*1000};spAuthSave();return SPF.auth.access_token;}
async function spAccess(){if(!SPF.auth?.access_token)throw Error('Connect Spotify first.');if(Date.now()>SPF.auth.expires_at-60000)return spTokenRefresh();return SPF.auth.access_token;}
async function spApi(path,method='GET',body){const token=await spAccess();const r=await fetch('https://api.spotify.com/v1'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const j=r.status===204?{}:await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error?.message||j.error_description||('Spotify API '+r.status));return j;}
async function spAskClientId(){
  return new Promise(resolve=>{
    document.getElementById('spClientModal')?.remove();
    const wrap=document.createElement('div');wrap.id='spClientModal';wrap.className='spc-modal';
    wrap.innerHTML=`<div class="spc-dialog" role="dialog" aria-modal="true" aria-labelledby="spcTitle"><h3 id="spcTitle">Connect Spotify</h3><p>Paste your Spotify app Client ID. Do not enter a Client Secret.</p><input id="spcInput" type="text" autocomplete="off" spellcheck="false" placeholder="Spotify app Client ID"><div class="spc-actions"><button type="button" class="spc-cancel">Cancel</button><button type="button" class="spc-save">Continue</button></div></div>`;
    document.body.appendChild(wrap);const input=wrap.querySelector('#spcInput');const finish=value=>{wrap.remove();resolve(value);};
    wrap.querySelector('.spc-cancel').addEventListener('click',()=>finish(''));
    wrap.querySelector('.spc-save').addEventListener('click',()=>finish(input.value.trim()));
    wrap.addEventListener('click',e=>{if(e.target===wrap)finish('');});
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();finish(input.value.trim());}if(e.key==='Escape')finish('');});
    requestAnimationFrame(()=>{input.focus();input.click();});
  });
}
async function spOAuthStart(){const popup=window.open('about:blank','nexusSpotifyAuth','popup=yes,width=520,height=720,resizable=yes,scrollbars=yes');if(!popup){toast('Your browser blocked the Spotify login popup. Allow popups for Nexus and try again.',true);return;}popup.document.title='Connecting to Spotify…';popup.document.body.innerHTML='<p style="font:16px Arial;padding:24px;background:#121212;color:white">Opening Spotify authorization…</p>';let id=localStorage.getItem('nexus_sp_client_id');if(!id){id=await spAskClientId();if(!id){popup.close();return;}localStorage.setItem('nexus_sp_client_id',id.trim());}const verifier=spBase64Url(crypto.getRandomValues(new Uint8Array(64)));const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));const challenge=spBase64Url(digest);localStorage.setItem('nexus_sp_verifier',verifier);const redirect=location.origin+location.pathname;const state=spBase64Url(crypto.getRandomValues(new Uint8Array(16)));localStorage.setItem('nexus_sp_state',state);const params=new URLSearchParams({client_id:id,response_type:'code',redirect_uri:redirect,code_challenge_method:'S256',code_challenge:challenge,state,scope:'playlist-modify-private playlist-modify-public'});popup.location.href='https://accounts.spotify.com/authorize?'+params.toString();} 
window.addEventListener('storage',e=>{if(e.key==='nexus_sp_auth'&&e.newValue){try{SPF.auth=JSON.parse(e.newValue);toast('Spotify connected.');refresh();}catch{}}});
async function spOAuthCallback(){const q=new URLSearchParams(location.search),code=q.get('code');if(!code)return;if(q.get('state')!==localStorage.getItem('nexus_sp_state')){toast('Spotify login state mismatch.',true);return;}history.replaceState({},'',location.pathname);const verifier=localStorage.getItem('nexus_sp_verifier'),id=localStorage.getItem('nexus_sp_client_id'),redirect=location.origin+location.pathname;const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:redirect,client_id:id,code_verifier:verifier})});const j=await r.json();if(!r.ok)throw Error(j.error_description||j.error||'Spotify login failed');SPF.auth={...j,client_id:id,expires_at:Date.now()+j.expires_in*1000};spAuthSave();if(window.opener){try{window.opener.postMessage({type:'nexus-spotify-connected'},location.origin);}catch{}setTimeout(()=>window.close(),450);}else toast('Spotify connected.');}
X.spfplaylist=async()=>{try{if(!SPF.auth?.access_token){await spOAuthStart();return;}const categoryItems=SPF.items.filter(x=>x.cat===SPF.cat);if(!categoryItems.length){toast('This category is empty.',true);return;}const items=[];for(const x of categoryItems){let uri=x.track_uri;if(!uri){const q=await spApi('/search?q='+encodeURIComponent(x.title+' '+x.artist)+'&type=track&limit=5');const match=(q.tracks?.items||[]).find(t=>t.name.toLowerCase()===x.title.toLowerCase()&&t.artists.some(a=>a.name.toLowerCase()===x.artist.toLowerCase()))||(q.tracks?.items||[])[0];uri=match?.uri;if(uri)x.track_uri=uri;}if(uri)items.push(uri);}spFavSave();if(!items.length){toast('Could not resolve tracks to Spotify URIs.',true);return;}let id=SPF.links[SPF.cat];if(!id){const pl=await spApi('/me/playlists','POST',{name:SPF.cat,description:'Created and synced by Nexus',public:false});id=pl.id;SPF.links[SPF.cat]=id;spFavSave();}let existing=new Set(),offset=0;while(true){const page=await spApi(`/playlists/${id}/items?limit=50&offset=${offset}`);for(const row of(page.items||[])){const uri=row.item?.uri;if(uri)existing.add(uri);}if(!page.next)break;offset+=50;}const missing=items.filter(uri=>!existing.has(uri));for(let i=0;i<missing.length;i+=100)await spApi(`/playlists/${id}/items`,'POST',{uris:missing.slice(i,i+100)});toast(missing.length?`Added ${missing.length} missing songs to ${SPF.cat}.`:`${SPF.cat} is already up to date.`);window.open('https://open.spotify.com/playlist/'+id,'_blank');}catch(e){toast(e.message||'Playlist sync failed',true);}};
try{spOAuthCallback().catch(e=>toast(e.message||'Spotify auth failed',true));}catch{}
P.spotify = {
  key: s => 'spx' + MV + BM.v + spSig(spNowData(s)) + JSON.stringify(s.lyr || 0),
  html(s) {
    const d = spNowData(s);
    if (!SPN.d) setTimeout(spFetch, 0);
    if (d.has && !SPN.lyr[spKey(d)] && SPN.d) setTimeout(() => spLyrics(d), 0);
    const col = (d.art && SPN.color[d.art]) || '#3a3a3a';
    if (!d.run) return `<div class="spx" style="--spc:#2a2a2a"><div class="spx-top"><div class="spx-art">${ic('spmusic')}</div>
      <div class="spx-meta"><div class="spx-kind">Spotify</div><div class="spx-title">Spotify isn't open</div><div class="spx-sub">Start it and whatever you play shows up here, with lyrics.</div></div></div>
      <div class="spx-bar"><button class="spx-open" data-cmd="do" data-name="spot_open">Open Spotify</button></div></div>`;
    const pos = spPos(d), pct = d.dur ? pos / d.dur * 100 : 0;
    const keys = [['spot_play', 'Play / pause'], ['spot_next', 'Next song'], ['spot_prev', 'Previous song'], ['spot_like', 'Like / unlike'], ['spot_mark', 'Bookmark this moment'], ['spot_mute', 'Mute / unmute']];
    return `<div class="spx" style="--spc:${col}">
      <div class="spx-top">${spArt(d, 'spx-art')}
        <div class="spx-meta"><div class="spx-kind">${d.has ? (d.playing ? 'Now playing' : 'Paused') : 'Spotify'}</div>
          <div class="spx-title" title="${esc(d.title || '')}">${esc(d.title || 'Nothing playing')}</div>
          <div class="spx-sub">${d.artist ? `<b>${esc(d.artist)}</b>` : ''}${d.album ? ' • ' + esc(d.album) : ''}${d.dur ? ' • ' + spT(d.dur) : ''}${d.liked ? ' • <span style="color:#1ed760">In Liked Songs</span>' : ''}</div></div></div>
      <div class="spx-bar">${spCtlFull(d)}
        <div class="spx-prog"><span id="spCur">${spT(pos)}</span><div class="spx-track"><i data-spfill style="width:${pct}%"></i></div><span>${spT(d.dur)}</span></div>
        ${spVolHtml(d)}
        <button class="spx-open" data-cmd="do" data-name="spot_open">Open Spotify</button></div>
      <div class="spx-body"><div class="spx-lcol">${spLyrBar(d)}<div class="spx-lyr" id="spLyr">${spLyricsHtml(d)}</div></div>
        <div class="spx-side">
          ${bmCardHtml(d)}
          <div class="spx-card"><div class="row" style="justify-content:space-between"><h4 style="margin:0">Hotkeys</h4><button class="spx-open" style="padding:4px 12px" data-nav="keybinds">Edit</button></div>
            ${keys.map(([id, l]) => `<div class="spx-key"><span>${l}</span>${keyOf(id)}</div>`).join('')}
            <div class="spx-key" style="margin-top:6px"><span>Pause when the PC locks (Win+L)</span>${sw0(!(s.stats) || s.stats.spLock !== 0, 'data-cmd="do" data-name="spot_lockpause"')}</div></div>
          <div class="spx-card"><h4>Good to know</h4><ul class="spx-tips">
            <li>The keys work in every app and game, and only control Spotify, so they never pause a video you're watching.</li>
            <li>The heart turns green when the song is in your Liked Songs. Liking happens in the background with no window switching.</li>
            <li>Unliking uses Spotify's own Alt+Shift+B, so Spotify flashes up for a split second.</li>
            <li>The volume slider only changes Spotify's volume in the Windows mixer, not your main volume. Moving it also un-mutes Spotify. Windows only lists Spotify while it has sound open, so start a song if the slider does nothing.</li>
            <li>Shuffle and repeat press Spotify's own buttons, so the Spotify window has to be open (not hidden in the tray).</li>
            <li>Locking the PC pauses Spotify when that switch is on. It never starts again by itself when you log back in.</li>
            <li>A bookmark can only jump back while that song is playing. For another song the arrow opens its album in Spotify (Spotify has no link to a single song), then press the time.</li>
            <li>Muting Spotify in the Windows volume mixer doesn't stop it, so your listening minutes keep counting.</li></ul></div>
        </div></div>
    </div>`;
  }
};

const spDash = s => {
  const d = spNowData(s);
  if (!d.run) return `<div class="card mt"><div class="card-h"><div><h3>Spotify</h3><p>Not running</p></div>${doBtn('Open Spotify', 'spot_open', 'sm pri', 'ext')}</div></div>`;
  const pct = d.dur ? spPos(d) / d.dur * 100 : 0;
  const todayMin = s.stats && s.stats.todayListen ? ` · ${spMin(s.stats.todayListen)} today` : '';
  return `<div class="card mt"><div class="card-h"><div><h3>Spotify</h3><p>${d.has ? (d.playing ? 'Now playing' : 'Paused') : 'Nothing playing'}${d.liked ? ' · <span style="color:#1ed760">in Liked Songs</span>' : ''}${todayMin}</p></div><button class="btn sm" data-nav="spotify">Open</button></div>
    <div class="spd">${spArt(d, 'spd-art')}<div style="min-width:0;flex:1"><b style="display:block;${spLine}">${esc(d.title || 'Nothing playing')}</b><span class="dim" style="display:block;font-size:13px;${spLine}">${esc(d.artist || '')}</span>
      ${d.dur ? `<div class="spd-prog"><i data-spfill style="width:${pct}%"></i></div>` : ''}</div>
      <div class="row" style="gap:4px;flex-wrap:nowrap">${spCtl(d)}</div></div></div>`;
};

// keep the progress bar moving and the current lyric line lit, without re-drawing the page
function spTick() {
  if (page !== 'spotify' && page !== 'dashboard') return;
  const d = SPN.d;
  if (!d || !d.has || !d.dur) return;
  const pos = spPos(d), pct = pos / d.dur * 100;
  document.querySelectorAll('[data-spfill]').forEach(el => { el.style.width = pct + '%'; });
  const cur = document.getElementById('spCur');
  if (cur) cur.textContent = spT(pos);
  const box = document.getElementById('spLyr');
  if (!box) return;
  const lines = box.querySelectorAll('.spx-l[data-t]');
  if (!lines.length) return;
  let idx = -1;
  const off = spOff();
  for (let i = 0; i < lines.length; i++) { if (+lines[i].dataset.t + off <= pos + 0.25) idx = i; else break; }
  lines.forEach((el, i) => { el.classList.toggle('past', i < idx); el.classList.toggle('cur', i === idx); });
  if (idx !== SPN.lastIdx && Date.now() > SPN.hold) {
    const first = SPN.lastIdx === -2;
    SPN.lastIdx = idx;
    const el = lines[Math.max(0, idx)];
    box.scrollTo({ top: Math.max(0, el.offsetTop - box.clientHeight * 0.32), behavior: first ? 'auto' : 'smooth' });
  }
}
// lyric display options and per-song timing nudge, kept in this browser
function spLs(k, def) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } }
function spLsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: setting just isn't remembered */ } }
const spLyrPref = () => Object.assign({ roma: true, trans: true }, spLs('nx_sp_lyr', {}));
function spPushOff() { if (SPN.key) postJ('/api/spotify/lyroff', { key: SPN.key, off: spOff() }).catch(() => { }); }
const spOff = () => (spLs('nx_sp_off', {})[SPN.key] || 0);
function spLyrBar(d) {
  const L = SPN.lyr[spKey(d)], p = spLyrPref(), off = spOff(), lo = (typeof S !== 'undefined' && S && S.lyr) || {};
  const chip = (on, x, label, title) => `<button class="spx-chip${on ? ' on' : ''}" data-x="${x}" title="${title}">${label}</button>`;
  const hasRoma = L && L.roma && Object.keys(L.roma).length, hasTrans = L && L.trans && Object.keys(L.trans).length;
  return `<div class="spx-lbar">${hasRoma ? chip(p.roma, 'spro', 'Romaji', 'Show the Latin-letter version under each line') : ''}${hasTrans ? chip(p.trans, 'sptr', 'Translation', 'Show an English translation under each line') : ''}
    <span class="spx-ovl">${chip(lo.on, 'spovl', 'Overlay', 'Show these lyrics on the gaming overlay (the overlay itself: ' + esc((act('overlay') || {}).pretty || 'Ctrl+Alt+O') + ')')}${lo.on ? [['default', 'Default'], ['romaji', 'Romaji'], ['translation', 'Translation']].map(([m, l]) => `<button class="spx-chip sm${lo.mode === m ? ' on' : ''}" data-x="spovm" data-m="${m}" title="What the overlay shows: ${l.toLowerCase()}">${l}</button>`).join('') : ''}</span>
    ${L && L.synced && L.synced.length ? `<span class="spx-tim" title="If the lyrics run early or late for this song, nudge them">Timing
      <button data-x="spoff" data-v="-0.5">−0.5s</button><button data-x="spoff" data-v="0" title="Reset">${off > 0 ? '+' : ''}${off.toFixed(1)}s</button><button data-x="spoff" data-v="0.5">+0.5s</button></span>` : ''}</div>`;
}
X.spovl = () => cmd({ cmd: 'lyr_overlay' });
X.spovm = t => cmd({ cmd: 'lyr_mode', name: t.dataset.m });
X.spro = () => { const p = spLyrPref(); p.roma = !p.roma; spLsSet('nx_sp_lyr', p); refresh(); };
X.sptr = () => { const p = spLyrPref(); p.trans = !p.trans; spLsSet('nx_sp_lyr', p); refresh(); };
X.spoff = t => {
  const all = spLs('nx_sp_off', {}), v = +t.dataset.v;
  all[SPN.key] = v === 0 ? 0 : Math.round(((all[SPN.key] || 0) + v) * 10) / 10;   // positive = lyrics later
  if (!all[SPN.key]) delete all[SPN.key];
  spLsSet('nx_sp_off', all); SPN.lastIdx = -3; spPushOff(); refresh();
};
setInterval(spTick, 250);
// click a lyric line: Spotify jumps to that moment
X.spseek = async t => {
  // a quarter second early so the start of the line isn't cut off, plus this song's timing nudge
  const sec = Math.max(0, +t.dataset.t + spOff() - 0.25);
  if (!isFinite(sec)) return;
  if (SPN.d) { SPN.d.pos = sec; SPN.d.at = Date.now(); }       // move the page right away
  SPN.seekAt = Date.now();
  SPN.hold = 0; SPN.lastIdx = -3; spTick();
  try {
    const r = await postJ('/api/spotify/seek', { t: sec });
    if (!r || r.done !== 'seek') toast('Spotify didn\'t jump: ' + ((r && r.error) || 'no answer'), true);
  } catch (e) { toast('Couldn\'t reach Spotify', true); }
  setTimeout(spFetch, 500);
};
// poll every second, every 0.4 s for a few seconds after a song change (the cover can arrive late)
setInterval(() => {
  if (document.hidden || (page !== 'spotify' && page !== 'dashboard')) return;
  if (Date.now() - SPN.t >= (Date.now() < (SPN.fast || 0) ? 400 : 1000)) spFetch();
}, 200);
// shuffle / repeat / volume
async function spToggle(kind) {
  try {
    const r = await postJ('/api/spotify/' + kind, {});
    if (!r || r.done !== kind) toast((r && r.error) || 'Spotify didn\'t respond', true);
  } catch (e) { toast('Couldn\'t reach Spotify', true); }
  setTimeout(spFetch, 300); setTimeout(spFetch, 1200);
}
X.spshuf = () => spToggle('shuffle');
X.sprep = () => spToggle('repeat');
X.spmute = async () => {
  try {
    const r = await postJ('/api/spotify/mutetoggle', {});
    if (r && (r.done === 'muted' || r.done === 'unmuted')) {
      SPN.volHold = 0; SPN.lastVol = r.vol;
      if (SPN.d) SPN.d.vol = r.vol;
      const el = document.getElementById('spVol'); if (el) el.value = r.vol;
      const n = document.getElementById('spVolN'); if (n) n.textContent = r.vol + '%';
      spVolIcon(r.vol);
      toast(r.done === 'muted' ? `Spotify muted (was ${r.prev}%). Press again to bring it back` : `Spotify volume back to ${r.vol}%`);
    } else toast(r && r.done === 'nosession' ? 'Windows has no Spotify sound yet. Play a song first.' : ((r && r.error) || 'Couldn\'t change the volume'), true);
  } catch (e) { toast('Couldn\'t reach Spotify', true); }
};
X.spvol = t => {
  const v = Math.round(+t.value);
  SPN.volHold = Date.now() + 2500; SPN.lastVol = v;
  const lab = document.getElementById('spVolN'); if (lab) lab.textContent = v + '%';
  spVolIcon(v);
  clearTimeout(X._spv);                                         // at most one change every 0.12 s while dragging
  X._spv = setTimeout(async () => {
    SPN.vSent = Date.now();
    try {
      const r = await postJ('/api/spotify/volume', { v });
      if (r && r.done === 'nosession') { if (Date.now() - (SPN.vWarn || 0) > 6000) { SPN.vWarn = Date.now(); toast('Windows has no Spotify sound yet. Play a song, then try again.', true); } }
      else if (!r || r.done !== 'volume') toast('Couldn\'t change the volume: ' + ((r && r.error) || 'no answer'), true);
    } catch (e) { toast('Couldn\'t reach Spotify', true); }
  }, Math.max(0, (SPN.vSent || 0) + 120 - Date.now()));
};
// scrolling the lyrics yourself pauses the auto-scroll for a few seconds
document.addEventListener('wheel', e => { if (e.target.closest && e.target.closest('#spLyr')) SPN.hold = Date.now() + 5000; }, { passive: true });
// after a Spotify button, check again soon so the page catches up quickly
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-id^="spot_"]')) { setTimeout(spFetch, 350); setTimeout(spFetch, 1300); } }, true);

(() => {
  PAGE_KEY.spotify = 'spot_play';
  const ap = NAV.find(x => x[0] === 'APPS');
  if (ap && !ap[1].some(x => x[0] === 'spotify')) ap[1].push(['spotify', 'Spotify', 'spmusic']);
  ORDER.length = 0; NAV.forEach(g2 => g2[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
  // dashboard card, above the quick actions row
  const d = P.dashboard;
  P.dashboard = {
    tick: d.tick,
    key: s => d.key(s) + '|spx' + MV + spSig(spNowData(s)),
    html: s => {
      if (!SPN.d) setTimeout(spFetch, 0);
      const base = d.html(s), i = base.indexOf('<div class="grid g3 mt">');
      return i > 0 ? base.slice(0, i) + spDash(s) + base.slice(i) : base + spDash(s);
    }
  };
})();


/* ================================================================== Listening stats + Wrapped, Keyboard & Mouse (build 30) */
/* NEXUS logs what Spotify plays and how much you type/click/move the mouse (counts only) into
   data/stats; /api/stats/* adds it up. Listening lives at the bottom of the Spotify tab,
   keyboard & mouse gets its own page under GAMING. */
const spMin = secs => { const m = Math.round((secs || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`; };
const spMinN = secs => Math.round((secs || 0) / 60).toLocaleString();
const LS = { d: null, t: 0, busy: false, wrap: false, rf: '' };
const SY = { d: null, busy: false };
LS.sort = Object.assign({ wa: 'time', ws: 'time', aa: 'time', as: 'time', sk: 'week' }, spLs('nx_ls_sort', {}));
const lsSortOpts = [['time', 'Time played'], ['plays', 'Plays']];
const lsHead = (title, k, opts) => `<div class="spx-ch"><h4>${title}</h4><span class="spx-chr"><span class="spx-tabs">${opts.map(([v, l]) => `<button class="${LS.sort[k] === v ? 'on' : ''}" data-x="lssort" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</span><button class="spx-rf${LS.rf === k ? ' busy' : ''}" data-x="lsrefresh" data-k="${k}" title="Reload the numbers">${ic('sprefresh')}</button></span></div>`;
// the list in the order picked ('time' or 'plays'); older servers only send the time order
const lsList = (block, kind, k) => { const t = block && block.tops; return t ? t[LS.sort[k] === 'plays' ? 'plays' : 'time'][kind] : ((kind === 'artists' ? block.topArtists : block.topSongs) || []); };
X.lssort = t => { LS.sort[t.dataset.k] = t.dataset.v; spLsSet('nx_ls_sort', LS.sort); refresh(); };
X.lsrefresh = async t => {
  if (LS.rf) return;
  LS.rf = t.dataset.k || 'x'; refresh();
  const t0 = Date.now();
  await lsLoad();
  await new Promise(r => setTimeout(r, Math.max(0, 600 - (Date.now() - t0))));   // let the spinner be seen
  LS.rf = ''; refresh();
  toast('Listening numbers reloaded');
};
const IN = { d: null, t: 0, busy: false, tab: 'keys', range: 'today' };
async function syLoad() { if (SY.busy) return; SY.busy = true; try { SY.d = await getJ('/api/stats/spotify-yearly'); } catch (e) { toast('Could not load Wrapped counter: ' + e.message, true); } SY.busy = false; refresh(); }
X.syreset = async () => { if (!await nxConfirm('Reset the Wrapped counter to zero? The current total will be saved so you can undo this reset.')) return; try { SY.d = await postJ('/api/stats/spotify-yearly', { action: 'reset' }); toast('Wrapped counter reset'); } catch (e) { toast(e.message, true); } refresh(); };
X.syundo = async () => { if (!SY.d?.undoAvailable) return; try { SY.d = await postJ('/api/stats/spotify-yearly', { action: 'undo' }); toast('Latest reset undone'); } catch (e) { toast(e.message, true); } refresh(); };
X.syrefresh = async () => { await syLoad(); toast('Wrapped counter updated'); };
async function lsLoad() { if (LS.busy) return; LS.busy = true; try { LS.d = await getJ('/api/stats/listening'); LS.t = Date.now(); } catch (e) { LS.d = LS.d || { error: 'Couldn\'t load listening stats' }; } LS.busy = false; refresh(); if (LS.wrap) lsWrapSync(); }
async function inLoad() { if (IN.busy) return; IN.busy = true; try { IN.d = await getJ('/api/stats/input'); IN.t = Date.now(); } catch (e) { IN.d = IN.d || { error: 'Couldn\'t load keyboard & mouse stats' }; } IN.busy = false; refresh(); }
setInterval(() => {
  if (document.hidden) return;
  if (page === 'spotify' && Date.now() - LS.t > 30000) lsLoad();
  if (page === 'input' && Date.now() - IN.t > 10000) inLoad();
}, 2000);

const STCSS = `
.spx-stats{padding:8px 32px 34px}
.spx-sh{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:6px 0 16px}
.spx-sh h3{margin:0;font-size:24px;font-weight:900;letter-spacing:-.02em}
.spx-sgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin-bottom:18px}
.spx-all .spx-card{align-self:start}
.spc-modal{position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.76);display:grid;place-items:center;padding:20px;backdrop-filter:blur(5px)}
.spc-dialog{width:min(440px,100%);background:#202020;color:#fff;border:1px solid #383838;border-radius:16px;padding:24px;box-shadow:0 24px 70px rgba(0,0,0,.55)}
.spc-dialog h3{margin:0 0 8px;font-size:20px}.spc-dialog p{margin:0 0 16px;color:#b3b3b3;font-size:13px;line-height:1.5}
.spc-dialog input{box-sizing:border-box;width:100%;height:44px;background:#121212;color:#fff;border:1px solid #555;border-radius:8px;padding:0 12px;font:inherit;outline:none;user-select:text;-webkit-user-select:text}
.spc-dialog input:focus{border-color:#1ed760;box-shadow:0 0 0 2px rgba(30,215,96,.18)}
.spc-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.spc-actions button{border:0;border-radius:999px;padding:9px 16px;font-weight:800;cursor:pointer}.spc-cancel{background:#383838;color:#fff}.spc-save{background:#1ed760;color:#000}
.spx-star{width:34px;height:34px;display:grid;place-items:center;flex:none;border:0;background:transparent;color:#777;cursor:pointer;border-radius:50%;font-size:23px;line-height:1;padding:0}.spx-star:hover{color:#fff;background:#303030}.spx-star.on{color:#f5c518}.spx-star:focus-visible{outline:2px solid #fff;outline-offset:2px}
.spx-hist .spx-row{grid-template-columns:52px minmax(0,1fr) 34px auto}
.spx-fav-empty{padding:22px 8px;color:#a7a7a7;font-size:14px}

.spx-tile{background:#181818;border-radius:12px;padding:16px 18px}
.spx-tile span{display:block;font-size:12px;color:#a7a7a7;font-weight:700;text-transform:uppercase;letter-spacing:.06em}
.spx-tile b{display:block;font-size:30px;font-weight:900;margin-top:6px;letter-spacing:-.02em}
.spx-tile em{display:block;font-style:normal;font-size:12px;color:#a7a7a7;margin-top:2px}
.spx-tile em.up{color:#1ed760}
.spx-two{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:16px;margin-bottom:16px}
.spx-bars{display:flex;align-items:flex-end;gap:10px;height:150px;padding-top:8px}
.spx-bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:6px;font-size:11px;color:#a7a7a7}
.spx-bars i{display:block;width:100%;max-width:38px;border-radius:5px 5px 2px 2px;background:#535353;min-height:3px}
.spx-bars div.today i{background:#1ed760}
.spx-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:8px 6px;border-radius:6px;font-size:14px}
.spx-row:hover{background:#2a2a2a}
.spx-row .n{color:#a7a7a7;text-align:right;font-variant-numeric:tabular-nums}
.spx-row .t{min-width:0}.spx-row .t b{display:block;color:#fff;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spx-row .t span{display:block;color:#a7a7a7;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spx-row .m{color:#a7a7a7;font-size:13px;font-variant-numeric:tabular-nums}
.spx-wbtn{border:0;border-radius:999px;padding:10px 20px;font-weight:800;font-size:14px;cursor:pointer;color:#000;background:linear-gradient(90deg,#1ed760,#c2f970);transition:transform .12s}
.spx-wbtn:hover{transform:scale(1.04)}
.spx-sw{display:flex;align-items:center;gap:8px;color:#a7a7a7;font-size:13px}
.spw-bg{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.72);display:grid;place-items:center;padding:24px;backdrop-filter:blur(6px)}
.spw{width:min(560px,100%);max-height:92vh;overflow-y:auto;scrollbar-width:none;border-radius:22px;padding:30px 30px 26px;color:#fff;position:relative;
  background:radial-gradient(circle at 15% 10%,#ff4fa3 0,transparent 45%),radial-gradient(circle at 90% 30%,#7a5cff 0,transparent 50%),radial-gradient(circle at 30% 95%,#1ed760 0,transparent 50%),#121212;
  font-family:"Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.spw::-webkit-scrollbar{display:none}
.spw h2{margin:0;font-size:15px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.85}
.spw .big{font-size:76px;font-weight:900;line-height:1;letter-spacing:-.04em;margin:14px 0 2px}
.spw .lbl2{font-size:18px;font-weight:700;opacity:.9}
.spw .sec{background:rgba(0,0,0,.35);border-radius:14px;padding:16px 18px;margin-top:14px}
.spw .sec span{display:block;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.7}
.spw .sec b{display:block;font-size:28px;font-weight:900;letter-spacing:-.02em;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.spw .sec em{display:block;font-style:normal;opacity:.75;font-size:14px}
.spw ol{margin:8px 0 0;padding-left:22px;font-size:16px;font-weight:700;line-height:1.7}
.spw .sec ol li span{display:inline;opacity:.65;font-weight:500;font-size:inherit;text-transform:none;letter-spacing:0}
.spw .g2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.spw .acts{display:flex;gap:10px;margin-top:20px;justify-content:flex-end}
.spw .acts button{border:0;border-radius:999px;padding:10px 18px;font-weight:800;cursor:pointer}
.spw .acts .cp{background:#fff;color:#000}.spw .acts .cl{background:rgba(255,255,255,.14);color:#fff}
@media (max-width:980px){.spx-sgrid{grid-template-columns:repeat(2,minmax(0,1fr))}.spx-two{grid-template-columns:1fr}}`;
if (!document.getElementById('st-css')) { const st = document.createElement('style'); st.id = 'st-css'; st.textContent = STCSS; document.head.appendChild(st); }

const hourTxt = h => h < 0 ? '-' : `${String(h).padStart(2, '0')}:00`;
function lsWrapText(w, range) {
  const ts = w.topSongs || [], ta = w.topArtists || [];
  return `My week on Spotify (${range}), tracked by NEXUS\n` +
    `🎧 ${spMinN(w.secs)} minutes listened\n` +
    (ta[0] ? `🎤 Top artist: ${ta[0].artist} (${spMinN(ta[0].secs)} min)\n` : '') +
    (ts[0] ? `🎵 Top song: ${ts[0].song} · ${ts[0].artist} (${ts[0].plays} plays)\n` : '') +
    (ts.length > 1 ? 'Top 5:\n' + ts.slice(0, 5).map((x, i) => `${i + 1}. ${x.song} · ${x.artist}`).join('\n') + '\n' : '') +
    `${w.uniqSongs} different songs from ${w.uniqArtists} artists`;
}
function lsWrapHtml() {
  const w = LS.d && LS.d.week;
  if (!w) return '';
  const days = w.days || [], range = days.length ? `${new Date(days[0].date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} - ${new Date(days[days.length - 1].date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : '';
  const ts = w.topSongs || [], ta = w.topArtists || [];
  const diff = w.prevSecs > 60 ? Math.round((w.secs - w.prevSecs) * 100 / w.prevSecs) : null;
  if (!w.secs) return `<div class="spw-bg" data-x="lswrap"><div class="spw" data-x="lsnop"><h2>Your week, Wrapped</h2><div class="lbl2" style="margin-top:16px">Nothing recorded yet. Play some music and come back!</div><div class="acts"><button class="cl" data-x="lswrap">Close</button></div></div></div>`;
  return `<div class="spw-bg" data-x="lswrap"><div class="spw" data-x="lsnop">
    <h2>Your week, Wrapped · ${esc(range)}</h2>
    <div class="big">${spMinN(w.secs)}</div><div class="lbl2">minutes of music${diff !== null ? ` · ${diff >= 0 ? '+' : ''}${diff}% vs last week` : ''}</div>
    ${ta[0] ? `<div class="sec"><span>Top artist</span><b>${esc(ta[0].artist)}</b><em>${spMinN(ta[0].secs)} min · ${ta[0].plays} plays · ${ta[0].songs} songs</em></div>` : ''}
    ${ts[0] ? `<div class="sec"><span>Top song</span><b>${esc(ts[0].song)}</b><em>${esc(ts[0].artist)} · played ${ts[0].plays} time${ts[0].plays === 1 ? '' : 's'}</em></div>` : ''}
    ${ts.length > 1 ? `<div class="sec"><span>Top songs</span><ol>${ts.slice(0, 5).map(x => `<li>${esc(x.song)} <span>· ${esc(x.artist)}</span></li>`).join('')}</ol></div>` : ''}
    <div class="g2"><div class="sec"><span>Songs</span><b>${w.uniqSongs}</b><em>different songs</em></div><div class="sec"><span>Artists</span><b>${w.uniqArtists}</b><em>different artists</em></div>
      <div class="sec"><span>Peak time</span><b>${hourTxt(w.peakHour)}</b><em>when you listen most</em></div><div class="sec"><span>Biggest day</span><b>${w.bestDay ? esc(new Date(w.bestDay.date).toLocaleDateString(undefined, { weekday: 'long' })) : '-'}</b><em>${w.bestDay ? spMin(w.bestDay.secs) : ''}</em></div></div>
    <div class="acts"><button class="cp" data-x="lscopy">Copy as text</button><button class="cl" data-x="lswrap">Close</button></div>
  </div></div>`;
}
function lsHtml(s) {
  const on = !s.stats || s.stats.listen;
  const sw = `<span class="spx-sw">Recording ${sw0(on, 'data-cmd="do" data-name="stats_listen"')}</span>`;
  const tabs = `<div class="spx-tabs"><button class="${LS.view === 'overview' ? 'on' : ''}" data-x="lsview" data-v="overview">Overview</button><button class="${LS.view === 'history' ? 'on' : ''}" data-x="lsview" data-v="history">History</button><button class="${LS.view === 'favorites' ? 'on' : ''}" data-x="lsview" data-v="favorites">Favorites</button><button data-x="lsview" data-v="yearly">Wrapped 2027</button><button data-x="lsview" data-v="web">Web Player</button></div>`;
  const head2 = `<div class="spx-sh"><div class="row" style="gap:16px"><h3>Your listening</h3>${tabs}</div><div class="row" style="gap:14px">${sw}<button class="spx-wbtn" data-x="lswrap">Your week, Wrapped ✦</button></div></div>`;
  if (LS.view === 'history') return `<div class="spx-stats">${head2}${lhHtml()}</div>`;
  if (LS.view === 'favorites') return `<div class="spx-stats">${head2}${spFavHtml(null)}</div>`;
  if (LS.view === 'web') return `<div class="spx-stats">${head2}<div class="spx-card" style="padding:24px">
    <h3 style="margin-top:0">Spotify Web Player</h3>
    <p class="dim">This opens the real Spotify website in a browser surface hosted inside the NEXUS window. Sign in there normally. Spotify Web requires internet and does not support offline downloads; offline listening must use the Spotify desktop app, which NEXUS also tracks.</p>
    <div class="row" style="gap:10px;flex-wrap:wrap"><button class="spx-wbtn" data-x="spwebopen">Open Spotify Web</button><button class="spx-wbtn" style="background:#383838;color:#fff" data-x="spwebback">Back to Overview</button></div>
    <p class="dim" style="margin-top:14px">When the player is open, press Ctrl + Shift + F12 to return to NEXUS.</p>
  </div></div>`;
  if (LS.view === 'yearly') {
    if (!SY.d) { setTimeout(syLoad, 0); return `<div class="spx-stats">${head2}<div class="spx-card">Loading Wrapped counter...</div></div>`; }
    const since = SY.d.startedAt ? new Date(SY.d.startedAt).toLocaleString() : 'Not started';
    return `<div class="spx-stats">${head2}<div class="spx-card" style="padding:24px;margin-bottom:16px">
      <div class="lbl2">MANUAL LISTENING COUNTER</div>
      <div style="font-size:clamp(34px,6vw,58px);font-weight:900;margin:10px 0">${(SY.d.hours || 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})} <span style="font-size:20px">hours</span></div>
      <div class="dim">Since ${esc(since)}</div>
      <div class="dim" style="margin-top:8px">Separate from All time. Reset starts a new period; Undo restores the previous period.</div>
      <div class="row" style="gap:10px;margin-top:20px;flex-wrap:wrap">
        <button class="spx-wbtn" data-x="syreset">Refresh / reset counter</button>
        <button class="spx-wbtn" style="background:#383838;color:#fff" data-x="syundo" ${SY.d.undoAvailable ? '' : 'disabled'}>Undo latest reset</button>
        <button class="spx-wbtn" style="background:#383838;color:#fff" data-x="syrefresh">Refresh total</button>
      </div></div><div class="dim">Stored locally in NEXUS. Counts the Spotify desktop app plus playback detected from the dedicated NEXUS Spotify Web window. Avoid playing other media in Chrome, Edge or Brave at the same time, since Windows reports browser media sessions by browser app.</div></div>`;
  }
  if (!LS.d) { setTimeout(lsLoad, 0); return `<div class="spx-stats">${head2}<div class="spx-card">Loading stats...</div></div>`; }
  if (LS.d.error) return `<div class="spx-stats">${head2}<div class="spx-card">${esc(LS.d.error)}</div></div>`;
  const w = LS.d.week, t = LS.d.today, mx = Math.max(60, ...w.days.map(d => d.secs));
  const diff = w.prevSecs > 60 ? Math.round((w.secs - w.prevSecs) * 100 / w.prevSecs) : null;
  const row = (i, a, b, plays, secs) => `<div class="spx-row"><span class="n">${i}</span><div class="t"><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}</div><span class="m">${plays} play${plays === 1 ? '' : 's'}</span><span class="m">${spMin(secs)}</span></div>`;
  const none = '<div style="color:#a7a7a7">Nothing yet.</div>';
  const artRows = list => list.length ? list.map((a, i) => row(i + 1, a.artist, `${a.songs} song${a.songs === 1 ? '' : 's'}`, a.plays, a.secs)).join('') : none;
  const songRows = list => list.length ? list.map((x, i) => row(i + 1, x.song, x.artist, x.plays, x.secs)).join('') : none;
  const skList = LS.sort.sk === 'all' ? ((LS.d.all && LS.d.all.skips) || []) : (w.skips || []);
  const skCard = `<div class="spx-card" style="margin-top:16px">${lsHead('Most skipped songs', 'sk', [['week', 'This week'], ['all', 'All time']])}
      <div class="spx-note">Songs you listened to for less than 30 seconds. NEXUS checks every 5 seconds, so a skip in the first moments of a song can be missed.</div>
      ${skList.length ? skList.map((x, i) => `<div class="spx-row"><span class="n">${i + 1}</span><div class="t"><b>${esc(x.song)}</b><span>${esc(x.artist)}</span></div><span class="m">${x.skips} skip${x.skips === 1 ? '' : 's'}</span><span class="m">${Math.round(x.rate * 100)}% of ${x.plays} play${x.plays === 1 ? '' : 's'}</span></div>`).join('') : '<div style="color:#a7a7a7">Nothing skipped yet.</div>'}</div>`;
  return `<div class="spx-stats">${head2}
    ${on ? '' : '<div class="spx-card" style="margin-bottom:16px">Recording is paused. Songs you play now aren\'t counted.</div>'}
    <div class="spx-sgrid">
      <div class="spx-tile"><span>Today</span><b>${spMinN(t.secs)}</b><em>minutes · ${t.songs} songs</em></div>
      <div class="spx-tile"><span>This week</span><b>${spMinN(w.secs)}</b><em class="${diff > 0 ? 'up' : ''}">${diff === null ? 'minutes' : `${diff >= 0 ? '+' : ''}${diff}% vs last week`}</em></div>
      <div class="spx-tile"><span>All time</span><b>${spMinN(LS.d.allSecs)}</b><em>minutes since NEXUS started counting</em></div>
      <div class="spx-tile"><span>Variety</span><b>${w.uniqSongs}</b><em>songs from ${w.uniqArtists} artists this week</em></div>
      ${LS.d.all ? `<div class="spx-tile"><span>All-time variety</span><b>${LS.d.all.uniqSongs.toLocaleString()}</b><em>songs from ${LS.d.all.uniqArtists.toLocaleString()} artists · ${LS.d.all.plays.toLocaleString()} plays</em></div>` : ''}
    </div>
    <div class="spx-two">
      <div class="spx-card"><h4>Last 7 days</h4><div class="spx-bars">${w.days.map((d, i) => `<div class="${i === w.days.length - 1 ? 'today' : ''}" title="${spMin(d.secs)}"><i style="height:${Math.max(2, d.secs * 100 / mx)}%"></i>${esc(d.label)}</div>`).join('')}</div></div>
      <div class="spx-card">${lsHead('Top artists this week', 'wa', lsSortOpts)}${artRows(lsList(w, 'artists', 'wa').slice(0, 10))}</div>
    </div>
    <div class="spx-card">${lsHead('Top songs this week', 'ws', lsSortOpts)}${lsList(w, 'songs', 'ws').length ? songRows(lsList(w, 'songs', 'ws').slice(0, 10)) : '<div style="color:#a7a7a7">Play something and it shows up here within a minute.</div>'}</div>
    ${skCard}
    ${LS.d.all ? `<div class="spx-sh" style="margin-top:28px"><h3>All time</h3><span class="spx-sw">since NEXUS started counting</span></div>
    <div class="spx-two spx-all">
      <div class="spx-card">${lsHead('Top 25 artists', 'aa', lsSortOpts)}${artRows(lsList(LS.d.all, 'artists', 'aa'))}</div>
      <div class="spx-card">${lsHead('Top 25 songs', 'as', lsSortOpts)}${songRows(lsList(LS.d.all, 'songs', 'as'))}</div>
    </div>` : ''}
  </div>`;
}
// the Wrapped card lives on <body>: inside the page, the page's slide-in transform would
// position it relative to the page instead of the window
function lsWrapSync() {
  let el = document.getElementById('spwRoot');
  if (LS.wrap && page === 'spotify') {
    if (!el) { el = document.createElement('div'); el.id = 'spwRoot'; document.body.appendChild(el); }
    el.innerHTML = lsWrapHtml();
  } else {
    LS.wrap = false;
    if (el) el.remove();
  }
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && LS.wrap) { LS.wrap = false; lsWrapSync(); } });
setInterval(() => { if (LS.wrap && page !== 'spotify') lsWrapSync(); }, 500);
const sw0 = (on, attrs) => `<button class="sw${on ? ' on' : ''}" ${attrs}></button>`;
X.lswrap = () => { LS.wrap = !LS.wrap; lsWrapSync(); if (LS.wrap) lsLoad(); };
X.lsnop = () => { };
X.lscopy = async () => {
  const w = LS.d && LS.d.week;
  if (!w) return;
  const days = w.days || [], range = days.length ? `${days[0].date} to ${days[days.length - 1].date}` : '';
  try { await navigator.clipboard.writeText(lsWrapText(w, range)); toast('Wrapped copied, paste it anywhere'); }
  catch (e) { toast('Couldn\'t copy: ' + e.message, true); }
};
(() => {
  const sp = P.spotify;
  P.spotify = {
    key: s => sp.key(s) + '|ls' + LS.t + JSON.stringify(s.stats || {}),
    html: s => {
      const base = sp.html(s), i = base.lastIndexOf('</div>');
      if (i < 0) return base;
      return base.slice(0, i) + lsHtml(s) + base.slice(i);
    }
  };
})();

/* ---------------- Keyboard & Mouse page */
const inM = (px, dpi) => (px || 0) / (dpi || 96) * 0.0254;              // on-screen distance in metres
const inDist = (px, dpi) => { const m = inM(px, dpi); return m >= 1000 ? (m / 1000).toFixed(2) + ' km' : m >= 10 ? Math.round(m) + ' m' : m.toFixed(1) + ' m'; };
const inN = n => (n || 0).toLocaleString();
P.input = {
  key: s => 'in' + IN.t + IN.tab + IN.range + JSON.stringify(s.stats || {}),
  html(s) {
    const on = !s.stats || s.stats.input;
    const acts = `<span class="row" style="gap:8px"><span class="dim">Recording</span>${sw0(on, 'data-cmd="do" data-name="stats_input"')}</span>`;
    const h = head('Keyboard & Mouse', 'How much you type, click and move the mouse, per day and per app. Only counts are kept, never which keys you press.', acts);
    if (!IN.d) { setTimeout(inLoad, 0); return h + '<div class="empty">Loading...</div>'; }
    if (IN.d.error) return h + `<div class="card empty">${esc(IN.d.error)}</div>`;
    const d = IN.d, t = d.today, w = d.week, dpi = d.dpi;
    const val = x => IN.tab === 'keys' ? x.keys : IN.tab === 'clicks' ? x.clicks : inM(x.px, dpi);
    const fmt = x => IN.tab === 'keys' ? inN(x.keys) + ' keys' : IN.tab === 'clicks' ? inN(x.clicks) + ' clicks' : inDist(x.px, dpi);
    const mx = Math.max(1, ...w.days.map(val));
    const apps = IN.range === 'today' ? t.apps : w.apps;
    return h + (on ? '' : '<div class="card mb"><b class="warn-t">Recording is paused.</b> <span class="dim">Nothing you type or click is counted until you switch it back on.</span></div>') +
      `<div class="grid g3">
        <div class="card stat glow"><span class="lbl">Keys today</span><div class="val">${inN(t.keys)}</div><div class="sub">${inN(w.keys)} this week</div></div>
        <div class="card stat"><span class="lbl">Clicks today</span><div class="val">${inN(t.clicks)}</div><div class="sub">${inN(w.clicks)} this week</div></div>
        <div class="card stat"><span class="lbl">Mouse travel today</span><div class="val">${inDist(t.px, dpi)}</div><div class="sub">${inDist(w.px, dpi)} this week · on screen</div></div></div>
      <div class="grid g-main mt">
        <div class="card"><div class="card-h"><div><h3>Last 7 days</h3><p>${{ keys: 'Key presses', clicks: 'Mouse clicks', dist: 'Mouse travel' }[IN.tab]} per day</p></div>${xseg([['keys', 'Keys'], ['clicks', 'Clicks'], ['dist', 'Mouse']], IN.tab, 'intab')}</div>
          <div class="vbars">${w.days.map(x => `<div class="vb"><i style="height:${Math.max(2, val(x) * 100 / mx)}%"></i><b>${val(x) ? fmt(x) : ''}</b><span>${esc(x.label)}</span></div>`).join('')}</div></div>
        <div class="card"><h3 style="margin:0 0 10px">Good to know</h3><ul class="help">
          <li>Holding a key down counts as one press, so walking in a game doesn't inflate it.</li>
          <li>Mouse travel is how far the pointer moves on screen. Games that lock the pointer in the middle (shooters) barely add any.</li>
          <li>Saved once a minute in NEXUS's data folder, which never goes into git.</li></ul></div></div>
      <div class="card mt"><div class="card-h"><div><h3>Per app</h3><p>Where your keys and clicks went</p></div>${xseg([['today', 'Today'], ['week', 'This week']], IN.range, 'inrange')}</div>
        ${apps.length ? `<table class="tbl"><thead><tr><th>App</th><th style="text-align:right">Keys</th><th style="text-align:right">Clicks</th><th style="text-align:right">Mouse</th></tr></thead><tbody>
          ${apps.map(a => `<tr><td>${esc(a.app)}</td><td class="mono" style="text-align:right">${inN(a.keys)}</td><td class="mono" style="text-align:right">${inN(a.clicks)}</td><td class="mono dim" style="text-align:right">${inDist(a.px, dpi)}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty" style="padding:24px">Nothing counted yet.</div>'}</div>`;
  }
};
X.intab = t => { IN.tab = t.dataset.v; refresh(); };
X.inrange = t => { IN.range = t.dataset.v; refresh(); };
(() => {
  const g = NAV.find(x => x[0] === 'GAMING');
  if (g && !g[1].some(x => x[0] === 'input')) g[1].push(['input', 'Keyboard & Mouse', 'key']);
  ORDER.length = 0; NAV.forEach(g2 => g2[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();
// after the recording switches, reload the numbers so the page shows the new state quickly
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-name="stats_listen"],[data-name="stats_input"]')) setTimeout(() => { LS.t = 0; IN.t = 0; }, 400); }, true);


/* ================================================================== Song history + Activity calendar (build 31) */
const LH = { d: null, t: 0, busy: false, q: '' };
LS.view = 'overview';
async function lhLoad() { if (LH.busy) return; LH.busy = true; try { LH.d = await getJ('/api/stats/history?days=60'); LH.t = Date.now(); } catch (e) { LH.d = LH.d || { error: 'Couldn\'t load your history' }; } LH.busy = false; refresh(); }
const lhDay = iso => {
  const d = new Date(iso + 'T12:00:00'), t = new Date(); t.setHours(12, 0, 0, 0);
  const diff = Math.round((t - d) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
};
function lhHtml() {
  if (!LH.d || Date.now() - LH.t > 60000) setTimeout(lhLoad, 0);
  const search = `<input class="spx-q" placeholder="Search songs or artists" data-xi="lhq" value="${esc(LH.q)}">`;
  if (!LH.d) return `${search}<div class="spx-card" style="margin-top:14px">Loading...</div>`;
  if (LH.d.error) return `${search}<div class="spx-card" style="margin-top:14px">${esc(LH.d.error)}</div>`;
  const q = LH.q.toLowerCase().trim();
  const list = q ? LH.d.filter(x => x.song.toLowerCase().includes(q) || x.artist.toLowerCase().includes(q)) : LH.d;
  if (!list.length) return `${search}<div class="spx-card" style="margin-top:14px;color:#a7a7a7">${q ? 'No songs match that.' : 'Nothing yet. Every song you play shows up here with the time you played it.'}</div>`;
  let html = '', day = '';
  for (const x of list.slice(0, 400)) {
    if (x.date !== day) { day = x.date; html += `<div class="spx-hday">${esc(lhDay(day))}</div>`; }
    const favKey=((x.artist||'')+'|'+(x.song||'')).toLowerCase(), starred=SPF.items.some(f=>f.key===favKey&&f.cat==='Favorites');
    html += `<div class="spx-row"><span class="n" style="width:44px">${esc((x.time||'').slice(0, 5))}</span><div class="t"><b>${esc(x.song)}</b><span>${esc(x.artist)}</span></div><button class="spx-star${starred?' on':''}" data-x="lhfav" data-song="${esc(x.song)}" data-artist="${esc(x.artist)}" title="${starred?'Remove from Favorites':'Add to Favorites'}" aria-label="${starred?'Remove from Favorites':'Add to Favorites'}">${starred?'★':'☆'}</button><span class="m">${spT(x.secs)}</span></div>`;
  }
  return `${search}<div class="spx-card spx-hist" style="margin-top:14px">${html}</div>`;
}
X.lsview = t => { LS.view = t.dataset.v; if (LS.view === 'yearly') syLoad(); if (LS.view === 'web') postJ('/api/cmd', { cmd: 'spotify_web', open: 1 }).catch(e => toast(e.message, true)); refresh(); };
X.spwebopen = async () => { try { await postJ('/api/cmd', { cmd: 'spotify_web', open: 1 }); } catch (e) { toast(e.message, true); } };
X.spwebback = async () => { try { await postJ('/api/cmd', { cmd: 'spotify_web', open: 0 }); } catch (e) { toast(e.message, true); } LS.view = 'overview'; refresh(); };
X.lhfav = t => {
  const song=t.dataset.song||'',artist=t.dataset.artist||'';if(!song||!artist)return;
  const key=(artist+'|'+song).toLowerCase(),idx=SPF.items.findIndex(x=>x.key===key&&x.cat==='Favorites');
  if(idx>=0)SPF.items.splice(idx,1);else SPF.items.push({key,title:song,artist,cat:'Favorites',uri:'https://open.spotify.com/search/'+encodeURIComponent(song+' '+artist),track_uri:''});
  spFavSave();refresh();
};

X.lhq = t => {
  LH.q = t.value; clearTimeout(X._lhq);
  X._lhq = setTimeout(() => { refresh(); const i = document.querySelector('[data-xi=lhq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250);
};
(() => {
  const st = document.getElementById('st-css');
  if (st) st.textContent += `
.spx-tabs{display:flex;gap:8px}
.spx-tabs button{background:#2a2a2a;color:#fff;border:0;border-radius:999px;padding:6px 14px;font-weight:700;font-size:13px;cursor:pointer;transition:background .12s}
.spx-tabs button:hover{background:#333}
.spx-tabs button.on{background:#fff;color:#000}
.spx-q{background:#242424;border:1px solid transparent;border-radius:999px;color:#fff;padding:10px 18px;width:min(320px,100%);font-size:14px;outline:none}
.spx-q:focus{border-color:#fff}
.spx-hday{margin:14px 6px 4px;font-size:12px;font-weight:800;color:#a7a7a7;text-transform:uppercase;letter-spacing:.07em}
.spx-hist .spx-hday:first-child{margin-top:0}
.spx-hist .spx-row{grid-template-columns:52px minmax(0,1fr) auto auto}`;
})();

/* ---------------- Activity calendar */
Object.assign(IC, { cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>' });
const ACT = { d: null, t: 0, busy: false, metric: 'screen' };
async function acaLoad() { if (ACT.busy) return; ACT.busy = true; try { ACT.d = await getJ('/api/stats/calendar'); ACT.t = Date.now(); } catch (e) { ACT.d = ACT.d || { error: 'Couldn\'t load your activity' }; } ACT.busy = false; refresh(); }
const acHM = s => { const m = Math.round((s || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };
const AC_M = { screen: ['Screen time', 'Time in apps and games, from Sessions', x => x.screen, acHM],
  music: ['Music', 'Spotify listening, from NEXUS\'s listening stats', x => x.music, acHM],
  keys: ['Typing', 'Key presses, from Keyboard & Mouse', x => x.keys, n => (n || 0).toLocaleString() + ' keys'] };
P.activity = {
  key: () => 'act' + ACT.t + ACT.metric,
  html() {
    const h = head('Activity', 'Your year at a glance. Each square is a day: the brighter, the more you did.', xseg([['screen', 'Screen time'], ['music', 'Music'], ['keys', 'Typing']], ACT.metric, 'acmetric'));
    if (!ACT.d || Date.now() - ACT.t > 60000) setTimeout(acaLoad, 0);
    if (!ACT.d) return h + '<div class="empty">Loading...</div>';
    if (ACT.d.error) return h + `<div class="card empty">${esc(ACT.d.error)}</div>`;
    const [title, sub, get, fmt] = AC_M[ACT.metric], days = ACT.d.days;
    const vals = days.map(get), nz = vals.filter(v => v > 0).sort((a, b) => a - b);
    const q = p => nz.length ? nz[Math.min(nz.length - 1, Math.floor(nz.length * p))] : 0;
    const cut = [q(.25), q(.5), q(.75)];
    const lvl = v => !v ? 0 : v <= cut[0] ? 1 : v <= cut[1] ? 2 : v <= cut[2] ? 3 : 4;
    // streaks (counting back from today, and the longest ever)
    let cur = 0, best = 0, run = 0;
    vals.forEach(v => { run = v > 0 ? run + 1 : 0; best = Math.max(best, run); });
    for (let i = vals.length - 1; i >= 0 && vals[i] > 0; i--) cur++;
    const total = vals.reduce((a, b) => a + b, 0), active = nz.length;
    const bi = vals.indexOf(Math.max(...vals)), bestDay = vals[bi] > 0 ? days[bi] : null;
    const fmtD = iso => new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    const weeks = Math.ceil(days.length / 7);
    let months = '', lastM = -1;
    for (let w = 0; w < weeks; w++) {
      const m = new Date(days[w * 7].date + 'T12:00:00').getMonth();
      months += `<span>${m !== lastM ? new Date(2000, m, 1).toLocaleDateString(undefined, { month: 'short' }) : ''}</span>`;
      lastM = m;
    }
    const cells = days.map((x, i) => `<i class="l${lvl(vals[i])}" title="${esc(fmtD(x.date))}: ${esc(fmt(vals[i]))}${ACT.metric === 'screen' && x.top ? ` · most: ${esc(x.top)} (${acHM(x.topSecs)})` : ''}"></i>`).join('');
    return h + `<div class="grid g4">
        <div class="card stat glow"><span class="lbl">${title}, this year</span><div class="val" style="font-size:26px">${esc(fmt(total))}</div><div class="sub">${active} active day${active === 1 ? '' : 's'}</div></div>
        <div class="card stat"><span class="lbl">Current streak</span><div class="val" style="font-size:26px">${cur} day${cur === 1 ? '' : 's'}</div><div class="sub">in a row up to today</div></div>
        <div class="card stat"><span class="lbl">Longest streak</span><div class="val" style="font-size:26px">${best} day${best === 1 ? '' : 's'}</div><div class="sub">best run this year</div></div>
        <div class="card stat"><span class="lbl">Biggest day</span><div class="val" style="font-size:26px">${bestDay ? esc(fmt(vals[bi])) : '-'}</div><div class="sub">${bestDay ? esc(fmtD(bestDay.date)) : 'nothing yet'}</div></div></div>
      <div class="card mt"><div class="card-h"><div><h3>${title}</h3><p>${sub}. Hover a square for the day.</p></div></div>
        <div class="ac-wrap"><div class="ac-days"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span></div>
          <div class="ac-main"><div class="ac-months" style="grid-template-columns:repeat(${weeks},var(--acs))">${months}</div><div class="ac-grid">${cells}</div></div></div>
        <div class="ac-leg">Less <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More</div></div>`;
  }
};
X.acmetric = t => { ACT.metric = t.dataset.v; refresh(); };
(() => {
  const st = document.createElement('style'); st.id = 'ac-css';
  st.textContent = `
.ac-wrap{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;--acs:15px;--acg:3px}
.ac-days{display:grid;grid-template-rows:18px repeat(7,var(--acs));row-gap:var(--acg);font-size:11px;color:var(--dim);flex:none}
.ac-days span{line-height:var(--acs)}
.ac-months{display:grid;column-gap:var(--acg);height:18px;font-size:11px;color:var(--dim)}
.ac-months span{white-space:nowrap;overflow:visible}
.ac-grid{display:grid;grid-auto-flow:column;grid-template-rows:repeat(7,var(--acs));grid-auto-columns:var(--acs);gap:var(--acg)}
.ac-grid i,.ac-leg i{display:block;width:var(--acs);height:var(--acs);border-radius:3px;background:color-mix(in srgb,var(--text) 7%,transparent)}
.ac-grid i:hover{outline:1px solid var(--text)}
.ac-grid i.l1,.ac-leg i.l1{background:color-mix(in srgb,var(--accent) 28%,transparent)}
.ac-grid i.l2,.ac-leg i.l2{background:color-mix(in srgb,var(--accent) 50%,transparent)}
.ac-grid i.l3,.ac-leg i.l3{background:color-mix(in srgb,var(--accent) 75%,transparent)}
.ac-grid i.l4,.ac-leg i.l4{background:var(--accent);box-shadow:0 0 8px -2px var(--accent)}
.ac-leg{display:flex;align-items:center;gap:4px;justify-content:flex-end;font-size:12px;color:var(--dim);margin-top:10px;--acs:12px}`;
  document.head.appendChild(st);
  const g = NAV.find(x => x[0] === 'OVERVIEW');
  if (g && !g[1].some(x => x[0] === 'activity')) g[1].push(['activity', 'Activity', 'cal']);
  ORDER.length = 0; NAV.forEach(g2 => g2[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; })); buildNav();
})();

// ---- "When you play": a weekday x hour heatmap under the Activity calendar
const HM = { d: null, t: 0, busy: false, seq: 0, metric: spLs('nx_hm_metric', 'screen'), app: spLs('nx_hm_app', ''), days: spLs('nx_hm_days', 90) };
async function hmLoad() {
  const tag = ++HM.seq; HM.busy = true;
  try {
    const d = await getJ(`/api/stats/heatmap?metric=${HM.metric}&app=${encodeURIComponent(HM.app)}&days=${HM.days}`);
    if (tag === HM.seq) { HM.d = d; HM.t = Date.now(); }
  } catch (e) { if (tag === HM.seq) { HM.d = HM.d || { error: 'Couldn\'t load the numbers' }; HM.t = Date.now(); } }
  if (tag === HM.seq) { HM.busy = false; refresh(); }
}
const hmReload = () => { spLsSet('nx_hm_metric', HM.metric); spLsSet('nx_hm_app', HM.app); spLsSet('nx_hm_days', HM.days); HM.t = 0; hmLoad(); refresh(); };
X.hmmetric = t => { HM.metric = t.dataset.v; HM.app = ''; hmReload(); };
X.hmdays = t => { HM.days = +t.dataset.v; hmReload(); };
X.hmapp = t => { HM.app = t.value; hmReload(); };
function hmHtml() {
  const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], d = HM.d;
  const fmt = s => s < 60 ? Math.round(s) + 's' : acHM(s), hh = h => String(h).padStart(2, '0') + ':00';
  const apps = (d && d.apps) || [];
  const appSel = HM.metric === 'screen' ? `<select class="inp" style="width:170px" data-xc="hmapp"><option value="">All apps</option>${(HM.app && !apps.some(a => a.exe === HM.app) ? [{ exe: HM.app, app: HM.app }] : []).concat(apps).map(a => `<option value="${esc(a.exe)}"${a.exe === HM.app ? ' selected' : ''}>${esc(a.app)}</option>`).join('')}</select>` : '';
  const ctl = `<div class="row" style="gap:8px;flex-wrap:wrap">${xseg([['screen', 'Apps & games'], ['music', 'Music']], HM.metric, 'hmmetric')}${appSel}${xseg([[30, '30 days'], [90, '90 days'], [0, 'All time']], HM.days, 'hmdays')}</div>`;
  const headc = sub => `<div class="card-h"><div><h3>When you play</h3><p>${sub}</p></div>${ctl}</div>`;
  const what = HM.metric === 'music' ? 'listening' : (HM.app ? esc((apps.find(a => a.exe === HM.app) || { app: HM.app }).app) : 'time in apps and games');
  if (!d) return `<div class="card mt">${headc('Loading...')}</div>`;
  if (d.error) return `<div class="card mt">${headc(esc(d.error))}</div>`;
  if (!d.has) return `<div class="card mt">${headc('The busiest hours of your week')}<div class="empty">${HM.metric === 'music' ? 'No listening in this time range yet.' : 'Nothing recorded for this yet. NEXUS started logging hours with this update, so it fills up as you use your PC.'}</div></div>`;
  const g = d.grid, nz = g.flat().filter(v => v > 0).sort((a, b) => a - b);
  const q = p => nz[Math.min(nz.length - 1, Math.floor(nz.length * p))];
  const cut = [q(.25), q(.5), q(.75)];
  const lvl = v => !v ? 0 : v <= cut[0] ? 1 : v <= cut[1] ? 2 : v <= cut[2] ? 3 : 4;
  const hours = Array.from({ length: 24 }, (_, h) => g.reduce((a, r) => a + r[h], 0));
  const days = g.map(r => r.reduce((a, b) => a + b, 0));
  const bh = hours.indexOf(Math.max(...hours)), bd = days.indexOf(Math.max(...days));
  let pw = 0, ph = 0; g.forEach((r, w) => r.forEach((v, h) => { if (v > g[pw][ph]) { pw = w; ph = h; } }));
  const cells = g.map((row, wd) => `<span>${DN[wd]}</span>` + row.map((v, h) => `<i class="l${lvl(v)}" title="${DN[wd]} ${hh(h)}: ${v ? fmt(v) + ' in total' + (d.occ[wd] ? ` (about ${fmt(v / d.occ[wd])} per ${DN[wd]})` : '') : 'nothing'}"></i>`).join('')).join('');
  const since = HM.metric === 'screen' && d.since ? ` Counting from ${new Date(d.since + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, when hour logging began.` : '';
  return `<div class="card mt">${headc(`When your ${what} happens, by weekday and hour. Hover a square for the numbers.`)}
    <div class="hm-wrap"><div class="hm-grid"><span></span>${Array.from({ length: 24 }, (_, h) => `<span>${h % 3 === 0 ? h : ''}</span>`).join('')}${cells}</div></div>
    <div class="ac-leg">Less <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More</div>
    <div class="hm-sum"><span>Busiest slot: <b>${DN[pw]} ${hh(ph)}</b></span><span>Busiest day: <b>${DN[bd]}</b></span><span>Busiest hour overall: <b>${hh(bh)}</b></span></div>
    ${since ? `<div class="dim" style="font-size:12px;margin-top:8px">${since.trim()}</div>` : ''}</div>`;
}
(() => {
  const a = P.activity;
  P.activity = {
    key: s => a.key(s) + '|hm' + HM.t + HM.metric + HM.app + HM.days + (HM.busy ? 1 : 0),
    html(s) {
      if (!HM.busy && (!HM.d || Date.now() - HM.t > 60000)) setTimeout(hmLoad, 0);
      return a.html(s) + hmHtml();
    }
  };
})();

/* =====================================================================
   NEXUS COMMAND LAYER: Mission Control, AI Operator and Extensions
   ===================================================================== */
(() => {
  NAV.push(['COMMAND', [['mission', 'Mission Control', 'gauge'], ['operator', 'AI Operator', 'brain'], ['extensions', 'Extensions', 'blocks']]]);
  ORDER.length = 0; NAV.forEach(g => g[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; }));
  buildNav();
  Object.assign(IC, {
    brain: '<path d="M12 18V5a3 3 0 0 0-5.8-1A4 4 0 0 0 4 11a4 4 0 0 0 3 7h5"/><path d="M12 18V5a3 3 0 0 1 5.8-1A4 4 0 0 1 20 11a4 4 0 0 1-3 7h-5M8 14h.01M16 14h.01M9 21h6"/>',
    blocks: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    orbit: '<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-35 12 12)"/><path d="M12 2v2M12 20v2"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 4l-4 16"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/>',
    gamepad: '<path d="M6 12h4m-2-2v4M16 11h.01M18 13h.01"/><path d="M6 7h12a4 4 0 0 1 3.8 5l-1.1 4a2 2 0 0 1-3.3 1l-2.2-2H8.8l-2.2 2a2 2 0 0 1-3.3-1l-1.1-4A4 4 0 0 1 6 7z"/>'
  });
  const style = document.createElement('style');
  style.textContent = `.nx-command-hero{position:relative;overflow:hidden;background:radial-gradient(ellipse at 82% 10%,color-mix(in srgb,var(--accent) 18%,transparent),transparent 42%),linear-gradient(135deg,color-mix(in srgb,var(--panel) 90%,var(--accent) 7%),var(--panel));border:1px solid color-mix(in srgb,var(--accent) 30%,var(--line))}.nx-command-hero:after{content:'';position:absolute;width:260px;height:260px;border:1px solid color-mix(in srgb,var(--accent) 22%,transparent);border-radius:50%;right:-95px;top:-145px;box-shadow:0 0 0 25px color-mix(in srgb,var(--accent) 3%,transparent),0 0 0 55px color-mix(in srgb,var(--accent) 2%,transparent);pointer-events:none}.nx-metric{min-height:112px;display:flex;flex-direction:column;justify-content:space-between}.nx-metric .val{font:600 30px var(--disp);letter-spacing:-1px}.nx-metric .lbl{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--dim)}.nx-orb{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent);border:1px solid color-mix(in srgb,var(--accent) 35%,var(--line));box-shadow:0 0 24px color-mix(in srgb,var(--accent) 12%,transparent)}.nx-chat{height:360px;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:12px;background:color-mix(in srgb,var(--bg) 60%,transparent);border:1px solid var(--line);border-radius:12px}.nx-msg{max-width:88%;padding:11px 13px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);white-space:pre-wrap;line-height:1.5;font-size:13px}.nx-msg.user{align-self:flex-end;background:color-mix(in srgb,var(--accent) 12%,var(--panel));border-color:color-mix(in srgb,var(--accent) 30%,var(--line))}.nx-msg.assistant{align-self:flex-start}.nx-chat-form{display:flex;gap:8px;margin-top:10px;align-items:flex-end}.nx-chat-form textarea{flex:1;min-width:0;min-height:54px;max-height:180px;resize:vertical}.nx-chat-actions{display:flex;gap:6px;align-items:center}.nx-chat-hint{font-size:11px;color:var(--dim);margin-top:5px}.nx-pending{border:1px solid color-mix(in srgb,var(--warn) 45%,var(--line));background:color-mix(in srgb,var(--warn) 7%,var(--panel));border-radius:10px;padding:12px;margin-top:8px}.nx-pending code{white-space:pre-wrap;overflow-wrap:anywhere}.nx-chat .nx-thinking{color:var(--dim);font-style:italic}.nx-ext{display:flex;gap:13px;align-items:flex-start}.nx-ext-icon{width:42px;height:42px;flex:none;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 10%,var(--panel2));color:var(--accent);border:1px solid var(--line)}.nx-pulse{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 10px var(--ok);display:inline-block;margin-right:6px}.nx-modal-backdrop{position:fixed;inset:0;z-index:10000;background:#05070bd9;display:grid;place-items:center;padding:20px}.nx-modal{max-height:90vh;overflow:auto}`;
  document.head.appendChild(style);
  const OPS = { messages: [], busy: false, abort: null, activeRequestId: '', pendingActions: [], settings: (()=>{try{return JSON.parse(localStorage.getItem('nx_operator_settings')||'{\"provider\":\"ollama\",\"baseUrl\":\"http://127.0.0.1:11434\",\"model\":\"qwen3:8b\",\"apiKey\":\"\"}') }catch{return {provider:'ollama',baseUrl:'http://127.0.0.1:11434',model:'qwen3:8b',apiKey:''}}})() };
  if(!OPS.settings.provider){OPS.settings.provider=OPS.settings.apiKey?'openai':'ollama';}
  if(OPS.settings.provider==='ollama'){OPS.settings.baseUrl=OPS.settings.baseUrl||'http://127.0.0.1:11434';OPS.settings.model=OPS.settings.model||'qwen3:8b';}
  const CATALOG = [
    {id:'github',name:'GitHub Monitor',desc:'Repository activity, releases and project updates.',icon:'code',type:'Online service'},
    {id:'homeassistant',name:'Home Assistant',desc:'Connect smart-home entities and scenes.',icon:'home',type:'Local integration'},
    {id:'jellyfin',name:'Jellyfin Media',desc:'Browse and control your personal media server.',icon:'play',type:'Local integration'},
    {id:'syncthing',name:'Syncthing Monitor',desc:'Inspect sync status and connected devices.',icon:'refresh',type:'Local integration'},
    {id:'youtube',name:'YouTube Dashboard',desc:'A place for channel feeds and saved videos.',icon:'play',type:'Online service'},
    {id:'minecraft',name:'Minecraft Server Tools',desc:'Server status, player list and server controls.',icon:'cube',type:'Gaming'},
    {id:'media',name:'Media Library',desc:'Index and browse local video and audio collections.',icon:'img',type:'Local tools'},
    {id:'network',name:'Network Observatory',desc:'Visualize devices and service availability on your LAN.',icon:'wifi',type:'System'}
  ];
  let EXT = { installed: [], custom: [] }, extLoaded = false;
  async function loadExt(){if(extLoaded)return;try{EXT=await store.get('nexus_extensions')||EXT;}catch{}extLoaded=true;}
  async function saveExt(){await store.put('nexus_extensions',EXT);}
  const stat=(s,k)=>Number.isFinite(s?.sys?.[k])?s.sys[k]:null;
  const fmt=(v,suffix='')=>v==null?'—':Math.round(v)+suffix;
  P.mission={key:s=>JSON.stringify([s.st,s.sys,s.sess?.top,EXT.installed.length]),tick:()=>{if(!extLoaded)loadExt().then(()=>refresh());},html(s){const y=s.sys||{},st=s.st||{},top=(s.sess?.top||[]).slice(0,5),max=Math.max(1,...top.map(x=>x.secs||0));return head('Mission Control','A live command surface for your PC, connected systems and Nexus modules.',`<button class="btn sm" data-x="missionrefresh">${ic('refresh')} Refresh</button>`)+
    `<div class="card nx-command-hero glow"><div class="row" style="align-items:center;gap:16px"><div class="nx-orb">${ic('orbit')}</div><div style="flex:1"><div class="lbl">NEXUS COMMAND NETWORK</div><h2 style="margin:4px 0">All systems, one view.</h2><p class="dim" style="margin:0">${esc(s.user||'User')} · ${s.master?'Hub active':'Hub paused'} · ${new Date().toLocaleString()}</p></div><span class="badge ${s.master?'ok':'off'}"><i></i>${s.master?'ONLINE':'PAUSED'}</span></div></div>
    <div class="grid g4 mt"><div class="card nx-metric"><span class="lbl">CPU LOAD</span><div class="val">${fmt(stat(s,'cpu'),'%')}</div><div class="sub">${esc(y.cpuName||'Processor')}</div></div><div class="card nx-metric"><span class="lbl">GPU LOAD</span><div class="val">${fmt(stat(s,'gpu'),'%')}</div><div class="sub">${esc(y.gpuName||'Graphics')}</div></div><div class="card nx-metric"><span class="lbl">MEMORY</span><div class="val">${fmt(stat(s,'ram'),'%')}</div><div class="sub">${y.ramGB?esc(y.ramGB)+' GB installed':'System memory'}</div></div><div class="card nx-metric"><span class="lbl">NETWORK PING</span><div class="val">${fmt(stat(s,'ping'),' ms')}</div><div class="sub">${esc(y.pingSrc||'Internet')}</div></div></div>
    <div class="grid g-main mt"><div class="card"><div class="card-h"><div><h3>Connected modules</h3><p>Jump directly into active parts of Nexus</p></div></div><div class="grid g2">${[['Spotify','spotify','music'],['Gaming sessions','sessions','gamepad'],['Screenshots','gallery','cam'],['System dashboard','dashboard','cpu'],['AI Operator','operator','brain'],['Extensions','extensions','blocks']].map(([n,id])=>`<button class="sys on" data-nav="${id}"><i class="sq"></i><div><b>${n}</b><span>Open module</span></div>${ic('ext')}</button>`).join('')}</div></div>
    <div class="card"><div class="card-h"><div><h3>Today's activity</h3><p>Tracked application usage</p></div><button class="btn sm" data-nav="sessions">View</button></div>${top.length?top.map((x,i)=>`<div class="bar-row"><div class="t"><span>${esc(x.name)}</span><span>${fmtDur(x.secs)}</span></div><div class="bar"><i style="width:${Math.max(3,x.secs*100/max)}%"></i></div></div>`).join(''):'<div class="empty">No tracked sessions yet.</div>'}</div></div>
    <div class="grid g3 mt"><div class="card"><span class="lbl">EXTENSIONS INSTALLED</span><div class="big">${EXT.installed.length}</div><button class="btn sm mt" data-nav="extensions">Manage extensions</button></div><div class="card"><span class="lbl">TRACKED TODAY</span><div class="big">${fmtDur(st.today||0)}</div><span class="sub">Application usage</span></div><div class="card"><span class="lbl">QUICK ACTION</span><button class="btn pri mt" data-nav="operator">${ic('brain')} Ask AI Operator</button></div></div>`;}};
  X.missionrefresh=()=>{lastKey='';render(true);toast('Mission Control refreshed');};

  function operatorHtml(){const messages=OPS.messages.length?OPS.messages.map(m=>`<div class="nx-msg ${m.role}">${esc(m.content)}</div>`).join(''):'<div class="nx-msg assistant">Operator initialized. I can report Nexus system status and navigate modules. Connect Ollama or an OpenAI-compatible provider in settings to enable natural-language assistance.</div>';const pending=OPS.pendingActions.map((a,i)=>`<div class="nx-pending"><div class="row" style="justify-content:space-between"><b>${a.type==='delete'?'Delete file':'Write file'}</b><span class="badge warn">Approval required</span></div><div class="dim" style="font-size:12px;margin:6px 0"><code>${esc(a.path)}</code></div>${a.type==='write'?`<pre style="max-height:150px;overflow:auto;white-space:pre-wrap;font-size:11px;background:var(--bg);padding:8px;border-radius:6px">${esc(a.content||'')}</pre>`:'<p class="dim" style="font-size:12px">This file will be moved to .nexus-trash so it can be recovered.</p>'}<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sm" data-x="opReject" data-i="${i}">Decline</button><button class="btn sm pri" data-x="opApprove" data-i="${i}">Approve ${a.type==='delete'?'delete':'write'}</button></div></div>`).join('');return head('AI Operator','A conversational control layer for Nexus. File changes are only made after your approval.',`<button class="btn sm" data-x="opsettings">${ic('gear')} Provider settings</button>`)+
    `<div class="grid g-main"><div class="card"><div class="card-h"><div><h3>Operator terminal</h3><p><span class="nx-pulse"></span>${(OPS.settings.provider==='ollama'||OPS.settings.apiKey)?'AI provider configured':'Local tools only'}</p></div><button class="btn sm" data-x="opclear">Clear</button></div><div class="nx-chat" id="nxOpChat">${messages}${OPS.busy?'<div class="nx-msg assistant nx-thinking" id="nxOpThinking">Thinking…</div>':''}</div>${pending}<form class="nx-chat-form" id="nxOpForm"><textarea class="inp" id="nxOpInput" placeholder="Ask Nexus something…" autocomplete="off" rows="2"></textarea><div class="nx-chat-actions">${OPS.busy?'<button class="btn bad" type="button" data-x="opcancel">Cancel</button>':'<button class="btn pri" type="submit">'+ic('up')+' Send</button>'}</div></form><div class="nx-chat-hint">Enter to send · Shift+Enter for a new line · File changes always require approval</div></div><div class="grid" style="align-content:start"><div class="card"><h3>Quick commands</h3><p class="dim">Available without a cloud API key</p><div class="grid">${[['Show system status','status'],['Open Mission Control','mission'],['Open Spotify','spotify'],['Open game sessions','sessions'],['Open Extensions','extensions']].map(([l,c])=>`<button class="btn" data-x="opquick" data-q="${c}">${l}</button>`).join('')}</div></div><div class="card"><h3>Capabilities</h3><div class="set"><span>Read live Nexus telemetry</span><b class="ok-t">Ready</b></div><div class="set"><span>Navigate Nexus modules</span><b class="ok-t">Ready</b></div><div class="set"><span>AI model reasoning</span><b class="${(OPS.settings.provider==='ollama'||OPS.settings.apiKey)?'ok-t':'dim'}">${(OPS.settings.provider==='ollama'||OPS.settings.apiKey)?'Configured':'Needs provider setup'}</b></div><div class="set"><span>Workspace file access</span><b class="${OPS.settings.workspaceRoot?'ok-t':'dim'}">${OPS.settings.workspaceRoot?'Configured':'Not configured'}</b></div><div class="set"><span>Write/delete files</span><b class="warn-t">Approval required</b></div></div></div></div>`;}
  P.operator={key:()=>JSON.stringify([OPS.messages,OPS.busy,OPS.settings.provider,OPS.settings.model,OPS.pendingActions]),html:operatorHtml};
  let opScrollTimer=null;function opScroll(){const el=document.getElementById('nxOpChat');if(el)el.scrollTop=el.scrollHeight;}
  function opAdd(role,content){OPS.messages.push({role,content});if(OPS.messages.length>30)OPS.messages.splice(0,OPS.messages.length-30);}
  async function opSend(q){q=String(q||'').trim();if(!q||OPS.busy)return;opAdd('user',q);OPS.busy=true;OPS.abort=new AbortController();OPS.activeRequestId='op_'+uid();refresh();opScroll();if(opScrollTimer)clearInterval(opScrollTimer);opScrollTimer=setInterval(opScroll,160);try{const lower=q.toLowerCase();let answer='';const routes={mission:'mission',dashboard:'dashboard',spotify:'spotify',sessions:'sessions',extensions:'extensions',gallery:'gallery',minecraft:'mc',games:'sessions'};const target=Object.keys(routes).find(k=>lower==='open '+k||lower==='go to '+k||lower==='show '+k);if(target){go(routes[target]);answer='Opening '+target+'.';}else if(/status|system|cpu|gpu|memory|ram/.test(lower)){const s=S||{},y=s.sys||{};answer=`NEXUS status: ${s.master?'active':'paused'}\nCPU: ${fmt(y.cpu,'%')} — ${y.cpuName||'unknown'}\nGPU: ${fmt(y.gpu,'%')} — ${y.gpuName||'unknown'}\nRAM: ${fmt(y.ram,'%')}\nPing: ${fmt(y.ping,' ms')}\nTracked today: ${fmtDur(s.st?.today||0)}`;}else if(OPS.settings.provider==='ollama'||OPS.settings.apiKey){const r=await postJ('/api/nexus/operator',{provider:OPS.settings.provider||'openai',apiKey:OPS.settings.apiKey||'',baseUrl:OPS.settings.baseUrl||(OPS.settings.provider==='ollama'?'http://127.0.0.1:11434':'https://api.openai.com/v1'),model:OPS.settings.model||(OPS.settings.provider==='ollama'?'qwen3:8b':'gpt-4o-mini'),messages:OPS.messages.slice(-12),context:{page,user:S?.user,sys:S?.sys,master:S?.master,installedExtensions:EXT.installed,workspaceRoot:OPS.settings.workspaceRoot||'',requestId:OPS.activeRequestId}}, {signal:OPS.abort.signal});answer=r.reply||'No response received.';if(Array.isArray(r.pendingActions)&&r.pendingActions.length){OPS.pendingActions.push(...r.pendingActions);OPS.pendingActions=OPS.pendingActions.slice(-8);}}else answer='Choose Ollama or configure a cloud provider under Provider settings to enable AI responses.';if(answer)opAdd('assistant',answer);}catch(e){if(e.name==='AbortError')opAdd('assistant','Generation cancelled.');else opAdd('assistant','Request failed: '+e.message);}finally{OPS.busy=false;OPS.abort=null;OPS.activeRequestId='';if(opScrollTimer){clearInterval(opScrollTimer);opScrollTimer=null;}refresh();opScroll();}}
  X.opquick=t=>{const q=t.dataset.q;if(q==='status')opSend('Show system status');else go(q);};X.opclear=()=>{OPS.messages=[];OPS.pendingActions=[];refresh();};X.opcancel=()=>{if(OPS.activeRequestId)postJ('/api/nexus/operator/cancel',{requestId:OPS.activeRequestId}).catch(()=>{});if(OPS.abort)OPS.abort.abort();};
  X.opApprove=async t=>{const i=Number(t.dataset.i),a=OPS.pendingActions[i];if(!a)return;t.disabled=true;try{const r=await postJ('/api/nexus/file-action',{...a,workspaceRoot:OPS.settings.workspaceRoot||''});OPS.pendingActions.splice(i,1);opAdd('assistant',r.message||'File operation completed.');}catch(e){opAdd('assistant','File operation failed: '+e.message);}refresh();opScroll();};
  X.opReject=t=>{const i=Number(t.dataset.i);if(!OPS.pendingActions[i])return;const a=OPS.pendingActions.splice(i,1)[0];opAdd('assistant',`Declined ${a.type} for ${a.path}. No file was changed.`);refresh();opScroll();};
  X.opsettings=()=>{const wrap=document.createElement('div');wrap.className='nx-modal-backdrop';const provider=OPS.settings.provider||'ollama';wrap.innerHTML=`<div class="card nx-modal" style="width:min(560px,94vw);padding:22px"><div class="card-h"><div><h3>AI provider settings</h3><p>Choose your local Ollama model or a cloud API</p></div><button class="icon-btn" data-close>×</button></div><label class="lbl">Provider</label><select class="inp" id="nxProvider"><option value="ollama" ${provider==='ollama'?'selected':''}>Ollama (local, no API key)</option><option value="openai" ${provider==='openai'?'selected':''}>OpenAI-compatible cloud API</option></select><label class="lbl mt" style="display:block">API base URL</label><input class="inp" id="nxBase" value="${esc(OPS.settings.baseUrl||(provider==='ollama'?'http://127.0.0.1:11434':'https://api.openai.com/v1'))}"><label class="lbl mt" style="display:block">Model</label><input class="inp" id="nxModel" value="${esc(OPS.settings.model||(provider==='ollama'?'qwen3:8b':'gpt-4o-mini'))}"><div id="nxKeyWrap" style="${provider==='ollama'?'display:none':''}"><label class="lbl mt" style="display:block">API key</label><input class="inp" id="nxKey" type="password" value="${esc(OPS.settings.apiKey||'')}" placeholder="Paste your API key"></div><label class="lbl mt" style="display:block">File workspace folder (optional)</label><input class="inp" id="nxWorkspace" value="${esc(OPS.settings.workspaceRoot||'')}" placeholder="e.g. C:\\Users\\You\\Documents\\NexusWorkspace"><p class="dim" style="font-size:12px;margin-top:6px">The AI can list and read files here. It can propose creating, editing or deleting files, but every change needs your approval. Leave blank to disable file access. Use a dedicated project folder rather than your whole drive.</p><p class="dim" id="nxProviderHelp" style="font-size:12px">Ollama runs on this PC. No API key or cloud account is required.</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Cancel</button><button class="btn pri" id="nxSave">Save settings</button></div></div>`;document.body.appendChild(wrap);wrap.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>wrap.remove());const providerEl=wrap.querySelector('#nxProvider'),baseEl=wrap.querySelector('#nxBase'),modelEl=wrap.querySelector('#nxModel'),keyWrap=wrap.querySelector('#nxKeyWrap'),help=wrap.querySelector('#nxProviderHelp');providerEl.onchange=()=>{const local=providerEl.value==='ollama';keyWrap.style.display=local?'none':'';if(local){if(!baseEl.value||baseEl.value.startsWith('https://'))baseEl.value='http://127.0.0.1:11434';if(!modelEl.value||modelEl.value==='gpt-4o-mini')modelEl.value='qwen3:8b';help.textContent='Ollama runs on this PC. No API key or cloud account is required.';}else{if(baseEl.value.startsWith('http://127.0.0.1:11434'))baseEl.value='https://api.openai.com/v1';if(!modelEl.value||modelEl.value==='qwen3:8b')modelEl.value='gpt-4o-mini';help.textContent='Use an HTTPS OpenAI-compatible endpoint and its API key.';}};wrap.querySelector('#nxSave').onclick=()=>{const selected=providerEl.value;OPS.settings={provider:selected,baseUrl:baseEl.value.trim(),model:modelEl.value.trim(),apiKey:selected==='ollama'?'':(wrap.querySelector('#nxKey')?.value.trim()||''),workspaceRoot:wrap.querySelector('#nxWorkspace').value.trim()};localStorage.setItem('nx_operator_settings',JSON.stringify(OPS.settings));wrap.remove();refresh();toast('AI provider settings saved');};};
  document.addEventListener('submit',e=>{if(e.target?.id==='nxOpForm'){e.preventDefault();const i=$('#nxOpInput');const q=i.value;i.value='';opSend(q);}});
  document.addEventListener('keydown',e=>{if(e.target?.id==='nxOpInput'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();const form=e.target.form;if(form)form.requestSubmit();}});


  P.extensions={key:()=>JSON.stringify([EXT,extLoaded]),html(){if(!extLoaded){loadExt().then(refresh);return head('Extensions','A modular system for adding integrations and new capabilities.')+'<div class="card"><div class="empty">Loading extension registry…</div></div>';}
    const all=CATALOG.concat(EXT.custom||[]);return head('Nexus Extensions','Discover and manage integrations that expand what Nexus can connect to.',`<button class="btn sm" data-x="extcustom">${ic('plus')} Add custom extension</button>`)+`<div class="card nx-command-hero"><div class="row" style="align-items:center"><div class="nx-orb">${ic('blocks')}</div><div><h2 style="margin:0">Make Nexus expandable.</h2><p class="dim" style="margin:4px 0 0">A central registry for integrations and independent modules.</p></div></div></div><div class="row mt" style="justify-content:space-between"><b>Available integrations</b><span class="dim">${EXT.installed.length} enabled</span></div><div class="grid g2 mt">${all.map(x=>{const on=EXT.installed.includes(x.id);return `<div class="card"><div class="nx-ext"><div class="nx-ext-icon">${ic(x.icon||'blocks')}</div><div style="flex:1;min-width:0"><div class="row" style="justify-content:space-between"><b>${esc(x.name)}</b><span class="badge">${esc(x.type||'Custom')}</span></div><p class="dim" style="font-size:12px;margin:5px 0 10px">${esc(x.desc)}</p><button class="btn sm ${on?'bad':'pri'}" data-x="exttoggle" data-id="${esc(x.id)}">${on?'Disable':'Enable'}</button></div></div></div>`;}).join('')}</div><div class="card mt"><h3>Extension architecture</h3><p class="dim">This version provides the persistent registry and enable/disable controls. Downloaded code is not executed yet; a signed package format, permission prompts and isolated runtime are required before that is safe.</p><div class="set"><span>Registry persistence</span><b class="ok-t">Enabled</b></div><div class="set"><span>External code execution</span><b class="dim">Not enabled</b></div><div class="set"><span>Permission isolation</span><b class="dim">Planned</b></div></div>`;}};
  X.exttoggle=async t=>{await loadExt();const id=t.dataset.id;EXT.installed=EXT.installed.includes(id)?EXT.installed.filter(x=>x!==id):EXT.installed.concat(id);await saveExt();refresh();};
  X.extcustom=()=>{const modal=document.createElement('div');modal.className='nx-modal-backdrop';modal.innerHTML=`<div class="card nx-modal" style="width:min(440px,94vw);padding:22px"><h3>Add custom extension entry</h3><p class="dim">Register an integration in your Nexus extension library.</p><label class="lbl">Name</label><input class="inp" id="nxExtName" placeholder="e.g. Home Lab Monitor"><label class="lbl mt" style="display:block">Description</label><input class="inp" id="nxExtDesc" placeholder="What does it connect to?"><div class="row mt" style="justify-content:flex-end"><button class="btn" data-close>Cancel</button><button class="btn pri" id="nxExtSave">Add extension</button></div></div>`;document.body.appendChild(modal);modal.querySelector('[data-close]').onclick=()=>modal.remove();modal.querySelector('#nxExtSave').onclick=()=>{const name=modal.querySelector('#nxExtName').value.trim();if(!name)return;EXT.custom.push({id:'custom_'+uid(),name,desc:modal.querySelector('#nxExtDesc').value.trim()||'Custom extension entry',icon:'blocks',type:'Custom'});saveExt().then(()=>{modal.remove();refresh();});};};
})();

/* ================================================================== Media Universe (personal media library + AniList / TMDB / IMDb) */
/* Anime, movies, TV, music, podcasts and audiobooks in one library. Data and sync live in media_hub.py
   (routes under /api/spotify/media/, a path kept only so server.py needs no change). Nothing here talks to the outside services directly. */
(() => {
  const API = '/api/spotify/media/';
  const TYPES = ['anime', 'manga', 'manhwa', 'manhua', 'movie', 'tv'];
  const CORE = TYPES;
  const AL = ['anime', 'manga', 'manhwa', 'manhua'];
  const TL = { anime: 'Anime', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', movie: 'Movies', tv: 'TV' };
  const TL1 = { anime: 'Anime', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', movie: 'Movie', tv: 'TV show' };
  // Keep the backend's AniList-compatible values; display shared category labels in the UI.
  const STAT = { anime: ['Completed', 'Watching', 'Plan to Watch', 'On Hold', 'Dropped'], tv: ['Completed', 'Watching', 'Plan to Watch', 'On Hold', 'Dropped'], manga: ['Completed', 'Reading', 'Plan to Read', 'On Hold', 'Dropped'], manhwa: ['Completed', 'Reading', 'Plan to Read', 'On Hold', 'Dropped'], manhua: ['Completed', 'Reading', 'Plan to Read', 'On Hold', 'Dropped'], movie: ['Watched', 'Plan to Watch'] };
  const GROUPS = [
    { label: 'Completed', statuses: ['Completed', 'Watched'] },
    { label: 'Watching', statuses: ['Watching', 'Reading'] },
    { label: 'Planning', statuses: ['Plan to Watch', 'Plan to Read'] },
    { label: 'Paused', statuses: ['On Hold'] },
    { label: 'Dropped', statuses: ['Dropped'] }
  ];
  const statusLabel = s => ({ 'Plan to Watch': 'Planning', 'Plan to Read': 'Planning', 'Reading': 'Watching', 'On Hold': 'Paused', 'Watched': 'Completed' }[s] || s);
  const SRC = [['anilist', 'Anime'], ['manga', 'Manga & co'], ['tmdb', 'Movies & TV'], ['imdb', 'IMDb link']];
  const unitOf = t => AL.slice(1).includes(t) ? 'chapters' : t === 'music' ? 'tracks' : 'episodes';
  const MD = { v: 0, tab: 'library', lib: null, st: null, q: '', type: 'all', status: 'all', sort: 'recent', src: 'anilist', sq: '', res: null,
    busy: false, err: '', edit: null, manual: null, job: null, jobNote: '', loading: false,
    filters: { genre: '', year_from: '', year_to: '', rating_min: '' }, customLists: null, selectedList: '', customItems: [],
    stats: null, activity: null, rankings: null, recap: null, tiers: null, characters: null, similar: null, franchiseItems: null, selected: [], month: new Date().toISOString().slice(0, 7), random: null, recs: null, seasonal: null,
    seasonYear: new Date().getFullYear(), season: ['WINTER','SPRING','SUMMER','FALL'][Math.floor(new Date().getMonth()/3)] };

  const bump = () => { MD.v++; refresh(); };
  const invalidateInsights = () => { MD.stats = null; MD.rankings = null; MD.activity = null; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const img = u => u ? `${API}img?u=${encodeURIComponent(u)}&t=${TOKEN}` : '';
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
  const readText = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Could not read that file')); r.readAsText(f); });
  const val = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  async function call(path, body, quiet) { try { return await postJ(API + path, body || {}); } catch (e) { if (!quiet) toast(e.message || 'Failed', true); return null; } }

  async function loadLib() {
    MD.loading = true;
    try {
      const fp = new URLSearchParams({ q: MD.q, type: MD.type, status: MD.status, sort: MD.sort, ...MD.filters });
      const u = `${API}library?${fp.toString()}`;
      MD.lib = await getJ(u);
    } catch (e) { MD.lib = MD.lib || { items: [], counts: {}, total: 0, error: 'Could not load your library' }; }
    MD.loading = false; bump();
  }
  async function loadSt() { if (MD.stBusy) return; MD.stBusy = true; try { MD.st = await getJ(API + 'status'); } catch (e) { MD.st = MD.st || { error: true }; } MD.stBusy = false; bump(); }
  async function loadCustomLists() { if (MD.customListsBusy) return; MD.customListsBusy = true; try { MD.customLists = (await getJ(API + 'custom_lists')).lists || []; if (!MD.selectedList && MD.customLists.length) MD.selectedList = MD.customLists[0].id; } catch (e) { MD.customLists = MD.customLists || []; } MD.customListsBusy = false; if (MD.tab === 'custom') loadCustomItems(); bump(); }
  async function loadCustomItems() { if (!MD.selectedList) { MD.customItems = []; bump(); return; } try { const r = await getJ(API + 'custom_list?id=' + encodeURIComponent(MD.selectedList)); MD.customItems = r.items || []; } catch (e) { MD.customItems = []; } bump(); }
  async function loadStats() { if (MD.statsBusy) return; MD.statsBusy = true; try { MD.stats = await getJ(API + 'stats'); } catch (e) { MD.stats = { error: true }; } MD.statsBusy = false; bump(); }
  async function loadRankings() { if (MD.rankingsBusy) return; MD.rankingsBusy = true; try { MD.rankings = (await getJ(API + 'rankings')).items || []; } catch (e) { MD.rankings = []; } MD.rankingsBusy = false; bump(); }
  async function loadRecap() { if (MD.recapBusy) return; MD.recapBusy = true; try { MD.recap = await getJ(API + 'yearly_recap?year=' + new Date().getFullYear()); } catch (e) { MD.recap = { error: true }; } MD.recapBusy = false; bump(); }
  async function loadTiers() { if (MD.tiersBusy) return; MD.tiersBusy = true; try { MD.tiers = await getJ(API + 'tiers'); } catch (e) { MD.tiers = { tiers: {} }; } MD.tiersBusy = false; bump(); }
  async function loadCharacters() { if (MD.charactersBusy) return; MD.charactersBusy = true; try { MD.characters = (await getJ(API + 'characters')).characters || []; } catch (e) { MD.characters = []; } MD.charactersBusy = false; bump(); }
  async function loadActivity() { if (MD.activityBusy) return; MD.activityBusy = true; try { MD.activity = await getJ(API + 'activity?month=' + encodeURIComponent(MD.month)); } catch (e) { MD.activity = { month: MD.month, days: {}, events: [] }; } MD.activityBusy = false; bump(); }
  async function loadRecs() { if (MD.recsBusy) return; MD.recsBusy = true; bump(); try { MD.recs = await getJ(API + 'recommendations'); } catch (e) { MD.recs = { items: [], note: 'Recommendations could not be loaded. Check your connection.' }; } MD.recsBusy = false; bump(); }
  async function loadSeasonal() { if (MD.seasonBusy) return; MD.seasonBusy = true; bump(); try { MD.seasonal = await getJ(API + `seasonal?year=${MD.seasonYear}&season=${MD.season}`); } catch (e) { MD.seasonal = { items: [], livechart_url: `https://www.livechart.me/${MD.season.toLowerCase()}-${MD.seasonYear}/tv`, error: true }; } MD.seasonBusy = false; bump(); }
  async function watch(job, label, after) {
    MD.job = job; MD.jobNote = label; bump();
    for (let i = 0; i < 1800; i++) {
      await sleep(900);
      let j = null; try { j = await getJ(API + 'job?id=' + job.id); } catch (e) { break; }
      MD.job = j; bump();
      if (j.state !== 'running') { if (after) after(j); loadLib(); loadSt(); return; }
    }
  }

  // ------------------------------------------------------------------ pieces
  const stClass = s => ({ 'Plan to Watch': 'pl', 'Plan to Read': 'pl', 'Watching': 'on', 'Reading': 'on', 'Completed': 'ok', 'Watched': 'ok', 'On Hold': 'hd', 'Dropped': 'dr' }[s] || 'pl');
  const sub = it => [it.creator, it.year].filter(Boolean).map(esc).join(' · ');
  const poster = (it, cls = '') => it.cover ? `<img class="md-img ${cls}" src="${img(it.cover)}" loading="lazy" alt="" onerror="this.style.visibility='hidden'">`
    : `<div class="md-img md-noimg ${cls}">${esc((it.title || '?').slice(0, 1))}</div>`;
  function syncBadge(it) {
    const s = it.sync && it.sync.anilist;
    if (!AL.includes(it.type) || !it.ids || !it.ids.anilist) return '';
    if (!s) return '<span class="md-sy" title="Not synced yet">○ AniList</span>';
    if (s.error) return `<span class="md-sy bad" title="${esc(s.error)}">⚠ not synced</span>`;
    if (s.dirty) return '<span class="md-sy warn" title="Waiting to be sent to AniList">⟳ pending</span>';
    if (s.note) return `<span class="md-sy warn" title="${esc(s.note)}">○ unlinked</span>`;
    return '<span class="md-sy ok" title="In sync with AniList">✓ AniList</span>';
  }
  function itemCard(it) {
    const p = it.progress || {};
    // A movie is one complete unit: planned = 0/1, watched = 1/1.
    const movie = it.type === 'movie';
    const progressCur = movie ? (['Watched', 'Completed'].includes(it.status) ? 1 : 0) : (p.cur || 0);
    const progressTotal = movie ? 1 : (p.total || 0);
    const pct = progressTotal ? Math.min(100, Math.round(progressCur * 100 / progressTotal)) : 0;
    return `<div class="md-list-row md-library-row" data-x="mdopen" data-id="${esc(it.id)}"><input type="checkbox" class="md-select" data-xc="mdselect" data-id="${esc(it.id)}" ${MD.selected.includes(it.id) ? 'checked' : ''} aria-label="Select ${esc(it.title)}">
      <div class="md-row-title">${poster(it, 'sm')}<div class="md-row-name"><b title="${esc(it.title)}">${esc(it.title)}</b><span>${sub(it) || '&nbsp;'}</span></div></div>
      <div class="md-row-score">${it.rating ? `<span class="md-score">★ ${it.rating.toFixed ? it.rating.toFixed(1) : it.rating}</span>` : '<span class="md-muted">—</span>'}</div>
      <div class="md-row-progress">${(movie || p.unit) && (progressTotal || progressCur) ? `<span>${progressCur}${progressTotal ? ' / ' + progressTotal : ''}</span>${progressTotal ? `<i class="md-progress-track"><b style="width:${pct}%"></b></i>` : ''}` : '<span class="md-muted">—</span>'}</div>
      <div class="md-row-type">${TL1[it.type]}</div>
      <button class="md-star md-row-star${it.favorite ? ' on' : ''}" data-x="mdstar" data-id="${esc(it.id)}" title="${it.favorite ? 'Remove from Favorites' : 'Add to Favorites'}" aria-label="${it.favorite ? 'Remove from Favorites' : 'Add to Favorites'}">${it.favorite ? '★' : '☆'}</button>
      ${syncBadge(it) ? `<div class="md-row-sync">${syncBadge(it)}</div>` : ''}
    </div>`;
  }
  const jobBanner = () => {
    const j = MD.job; if (!j) return '';
    if (j.state === 'running') return `<div class="md-job">${esc(MD.jobNote || 'Working')}… ${j.total ? `${j.done}/${j.total}` : ''}</div>`;
    if (j.state === 'error') return `<div class="md-job bad">${esc(j.error)} <button class="btn sm" data-x="mdjobx">OK</button></div>`;
    const r = j.report || {};
    const bits = j.kind === 'sync'
      ? [`${r.pushed || 0} sent to AniList`, `${r.pulled || 0} updated from AniList`, `${r.added || 0} added`, r.unlinked ? `${r.unlinked} removed on AniList (kept here)` : '', (r.conflicts || []).length ? `${r.conflicts.length} conflict${r.conflicts.length > 1 ? 's' : ''} resolved (newer edit won)` : '', (r.errors || []).length ? `${r.errors.length} failed` : '']
      : [`${r.added || 0} added`, `${r.updated || 0} updated`, `${r.skipped || 0} unchanged`, r.unsupported ? `${r.unsupported} skipped (episodes/games)` : '', r.not_enriched && r.tmdb ? `${r.not_enriched} not found on TMDB` : '', !r.tmdb && j.kind === 'imdb' ? 'no TMDB key, so no posters' : ''];
    return `<div class="md-job ok">Done: ${bits.filter(Boolean).join(' · ')} <button class="btn sm" data-x="mdjobx">OK</button></div>`;
  };

  // ------------------------------------------------------------------ library tab
  function libHtml() {
    const L0 = MD.lib;
    if (!L0) return '<div class="empty">Loading your library...</div>';
    const c = L0.counts || {};
    const chips = [['all', 'All', L0.total || 0], ...TYPES.map(t => [t, TL[t], c[t] || 0]), ['favorites', 'Favorites', c.favorites || 0]].map(([v, l, n]) => `<button class="md-chip${MD.type === v ? ' on' : ''}" data-x="mdtype" data-v="${v}">${v === 'favorites' ? '★ ' : ''}${l}<em>${n}</em></button>`).join('');
    const typeStatuses = MD.type === 'all' || MD.type === 'favorites' ? GROUPS.map(g => g.label) : [...new Set(STAT[MD.type].map(statusLabel))];
    const bar = `<div class="md-bar2"><input class="md-q" data-xi="mdq" placeholder="Search titles, creators, notes, genres" value="${esc(MD.q)}">
      <select class="md-sel" data-xc="mdstatus"><option value="all">Any status</option>${typeStatuses.map(s => `<option value="${s}"${MD.status === s ? ' selected' : ''}>${s}</option>`).join('')}</select>
      <select class="md-sel" data-xc="mdsort">${[['recent', 'Recently added'], ['title', 'Title A-Z'], ['rating', 'My rating'], ['release', 'Release year'], ['rank', 'Personal rank']].map(([v, l]) => `<option value="${v}"${MD.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      ${btn('Add manually', 'data-x="mdmanual"', 'pri sm')}</div>
      <details class="md-filter"><summary>Advanced filters</summary><div class="md-filter-grid"><input id="mdf-genre" class="md-q" placeholder="Genre contains…" value="${esc(MD.filters.genre)}"><input id="mdf-from" class="md-q" type="number" placeholder="Year from" value="${esc(MD.filters.year_from)}"><input id="mdf-to" class="md-q" type="number" placeholder="Year to" value="${esc(MD.filters.year_to)}"><input id="mdf-rating" class="md-q" type="number" min="0" max="10" step="0.5" placeholder="Minimum rating" value="${esc(MD.filters.rating_min)}"><button class="btn sm pri" data-x="mdapplyfilters">Apply filters</button><button class="btn sm" data-x="mdclearfilters">Clear</button></div></details><div class="md-chips">${chips}</div>`;
    if (L0.error) return bar + `<div class="card empty">${esc(L0.error)}</div>`;
    const total = MD.type === 'favorites' ? (c.favorites || 0) : (L0.total || 0);
    if (!L0.items.length) return bar + `<div class="card empty">${total ? 'Nothing matches that filter.' : MD.type === 'favorites' ? 'No favorites yet. Tap the star on any title to add it here.' : 'Your library is empty. Use <b>Discover</b> to search anime, manga, manhwa, manhua, movies and TV, or bring in your AniList lists and IMDb exports from <b>Connections</b>.'}</div>`;
    const groups = GROUPS.map(group => ({ label: group.label, items: L0.items.filter(it => group.statuses.includes(it.status)) })).filter(g => g.items.length);
    const tableHead = `<div class="md-list-head"><span></span><span>Title</span><span>Score</span><span>Progress</span><span>Type</span><span></span></div>`;
    const bulk = `<div class="md-tool-card"><div class="md-tool-head"><div><h3>Bulk edit</h3><p>${MD.selected.length} selected. Tick titles below, choose a field, then apply.</p></div><button class="btn sm" data-x="mdselectall">Select visible</button></div><div class="md-bar2"><select id="md-bulk-status" class="md-sel"><option value="">Keep status</option>${['Completed','Watching','Planning','Paused','Dropped'].map(x=>`<option>${x}</option>`).join('')}</select><select id="md-bulk-tier" class="md-sel"><option value="">Keep tier</option>${['S','A','B','C','D','F'].map(x=>`<option>${x}</option>`).join('')}</select><select id="md-bulk-fav" class="md-sel"><option value="">Keep favorite</option><option value="true">Favorite</option><option value="false">Unfavorite</option></select><button class="btn pri sm" data-x="mdbulk">Apply to selected</button><button class="btn sm" data-x="mdclearselect">Clear</button></div></div>`;
    return bar + bulk + `<div class="md-sections">${groups.map(g => `<section class="md-section"><div class="md-section-head"><h3>${g.label}</h3><span>${g.items.length}</span></div>${tableHead}<div class="md-list">${g.items.map(itemCard).join('')}</div></section>`).join('')}</div>`;
  }

  // ------------------------------------------------------------------ edit / manual modal
  function editModal() {
    if (MD.manual) return '';
    const it = MD.lib && MD.lib.items.find(x => x.id === MD.edit);
    if (!it) return '';
    const p = it.progress || {}, ids = it.ids || {}, ex = it.extra || {};
    const links = [it.url ? `<a class="btn sm" href="${esc(it.url)}" target="_blank" rel="noopener">Open ${esc(it.source === 'manual' ? 'link' : it.source)}</a>` : '',
      ids.imdb ? `<a class="btn sm" href="https://www.imdb.com/title/${esc(ids.imdb)}/" target="_blank" rel="noopener">IMDb</a>` : '',
      ''].join('');
    const s = it.sync && it.sync.anilist;
    const syncLine = AL.includes(it.type) && ids.anilist ? `<div class="md-note">${s && s.entry ? (s.dirty ? 'Edits are waiting to be sent to AniList.' : 'Kept in sync with your AniList list.') : 'Not on your AniList list yet; saving will add it (when connected).'}${s && s.error ? ` <b class="bad">${esc(s.error)}</b>` : ''}${s && s.note ? ` ${esc(s.note)}` : ''}</div>` : '';
    return `<div class="md-bg"><div class="md-modal">
      <div class="md-mh">${poster(it, 'sm')}<div><h2>${esc(it.title)}</h2><p>${TL1[it.type]}${it.kind && it.kind !== it.type ? ' · ' + esc(it.kind) : ''}${it.source !== 'manual' ? ' · from ' + esc(it.source) : ''} · added ${esc((it.added || '').slice(0, 10))}</p><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">${links}</div></div></div>
      ${syncLine}
      <div class="md-form">
        <label>Status<select id="mde-status">${STAT[it.type].map(x => `<option value="${x}"${it.status === x ? ' selected' : ''}>${statusLabel(x)}</option>`).join('')}</select></label>
        ${p.unit ? `<label>Progress (${esc(p.unit)})<span class="row" style="gap:6px"><input id="mde-cur" type="number" min="0" value="${p.cur}"><span>of</span><input id="mde-total" type="number" min="0" value="${p.total || ''}" placeholder="?"></span></label>` : ''}
        <label>My rating (0-10)<input id="mde-rating" type="number" min="0" max="10" step="0.5" value="${it.rating ?? ''}" placeholder="not rated"></label>
        <label>Personal rank<input id="mde-rank" type="number" min="1" max="9999" value="${it.rank ?? ''}" placeholder="not ranked"></label>
        <label>Time spent (minutes)<input id="mde-time" type="number" min="0" max="10000000" value="${it.time_spent_minutes || 0}"></label>
        <label>Tier<select id="mde-tier"><option value="">No tier</option>${['S','A','B','C','D','F'].map(t=>`<option${it.tier===t?' selected':''}>${t}</option>`).join('')}</select></label>
        <label>Franchise / series<input id="mde-franchise" value="${esc(it.franchise || '')}" placeholder="e.g. Star Wars"></label>
        <label class="wide">Alternative titles (one per line)<textarea id="mde-aliases" rows="2">${esc((it.aliases || []).join('\n'))}</textarea></label>
        <label class="wide">Characters (one per line)<textarea id="mde-characters" rows="2">${esc((it.characters || []).join('\n'))}</textarea></label>
        <label class="wide">Notes<textarea id="mde-notes" rows="3">${esc(it.notes)}</textarea></label>
        <details class="wide"><summary>Details</summary><div class="md-form" style="margin-top:8px">
          <label>Title<input id="mde-title" value="${esc(it.title)}"></label><label>${it.type === 'movie' ? 'Director' : it.type === 'anime' ? 'Studio' : AL.includes(it.type) ? 'Author / artist' : 'Creator / artist'}<input id="mde-creator" value="${esc(it.creator)}"></label>
          <label>Year<input id="mde-year" type="number" value="${it.year ?? ''}"></label><label>Link<input id="mde-url" value="${esc(it.url)}"></label>
          <label class="wide">Description<textarea id="mde-desc" rows="4">${esc(it.description)}</textarea></label></div></details>
      </div>
      <div class="md-acts"><button class="btn pri" data-x="mdsave">Save</button><button class="btn" data-x="mdclose">Cancel</button><button class="btn" data-x="mdrewatch" data-id="${esc(it.id)}">↻ Rewatch / Reread (${it.rewatches || 0})</button><span style="flex:1"></span><button class="btn" data-x="mdstar" data-id="${esc(it.id)}">${it.favorite ? '★ Favorited' : '☆ Add to Favorites'}</button><button class="btn danger" data-x="mdremove">Remove</button></div>
      ${MD.customLists && MD.customLists.length ? `<div class="md-list-assign"><select id="mde-list" class="md-sel">${MD.customLists.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select><button class="btn sm" data-x="mdlistadd" data-id="${esc(it.id)}">Add to custom list</button></div>` : ''}
      <div class="md-list-assign"><button class="btn sm" data-x="mdsimilar">Find similar titles</button><button class="btn sm" data-x="mdfranchise">Generate watch order</button></div>
    </div></div>`;
  }
  function manualModal() {
    if (MD.edit) return '';
    const m = MD.manual; if (!m) return '';
    return `<div class="md-bg"><div class="md-modal"><h2>Add manually</h2>
      <div class="md-form"><label>Type<select id="mdm-type" data-xc="mdmtype">${TYPES.map(t => `<option value="${t}"${m.type === t ? ' selected' : ''}>${TL1[t]}</option>`).join('')}</select></label>
        <label>Status<select id="mdm-status">${STAT[m.type].map(x => `<option value="${x}">${statusLabel(x)}</option>`).join('')}</select></label>
        <label class="wide">Title<input id="mdm-title" placeholder="Title" value="${esc(m.title || '')}"></label>
        <label>${m.type === 'movie' ? 'Director' : AL.includes(m.type) ? 'Author / artist' : 'Creator / artist'}<input id="mdm-creator"></label><label>Year<input id="mdm-year" type="number"></label>
        <label class="wide">Description<textarea id="mdm-desc" rows="3"></textarea></label></div>
      <div class="md-acts"><button class="btn pri" data-x="mdmsave">Add to library</button><button class="btn" data-x="mdclose">Cancel</button></div></div></div>`;
  }

  // ------------------------------------------------------------------ discover tab
  function discHtml() {
    const ph = { anilist: 'Search anime', manga: 'Search manga, manhwa and manhua', tmdb: 'Search movies and TV shows', imdb: 'Paste an IMDb link or ID (tt0903747)' }[MD.src];
    const bar = `<div class="md-bar2">${xseg(SRC, MD.src, 'mdsrc')}<input id="md-sq" class="md-q" placeholder="${ph}" value="${esc(MD.sq)}">${btn(MD.src === 'imdb' ? 'Look up' : 'Search', 'data-x="mdsearch"', 'pri sm')}</div>`;
    const note = MD.src === 'tmdb' ? '<div class="md-note">Movie and TV data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</div>'
      : MD.src === 'imdb' ? '<div class="md-note">IMDb itself cannot be searched (it has no API), so NEXUS looks the title up through TMDB. Open any movie or series on imdb.com, copy the address and paste it here. Needs a TMDB key.</div>'
      : MD.src === 'manga' ? '<div class="md-note">Korean titles are filed as manhwa, Chinese ones as manhua, the rest as manga. They sync with your AniList manga list.</div>' : '';
    if (MD.busy) return bar + note + '<div class="empty">Searching...</div>';
    if (MD.err) return bar + note + `<div class="card empty"><b class="bad">${esc(MD.err)}</b>${/Connections|key|Connect/i.test(MD.err) ? `<div style="margin-top:10px">${btn('Open Connections', 'data-x="mdtab" data-v="connections"', 'sm')}</div>` : ''}</div>`;
    if (!MD.res) return bar + note + '<div class="card empty">Search above. Results show cover, year and description, and one click saves them to your library.</div>';
    if (!MD.res.length) return bar + note + '<div class="card empty">No results.</div>';
    return bar + note + `<div class="md-res">${MD.res.map((r, i) => `<div class="md-r">${poster(r, 'sm')}<div class="md-rb"><b>${esc(r.title)}</b><span>${TL1[r.type]}${r.kind && r.kind !== r.type && r.kind !== 'manga' ? ' · ' + esc(r.kind.replace('_', ' ')) : ''} · ${sub(r) || '-'}${r.progress && r.progress.total ? ` · ${r.progress.total} ${unitOf(r.type)}` : ''}${r.extra && r.extra.tmdb_rating ? ` · TMDB ${r.extra.tmdb_rating}` : ''}</span>
      <p>${esc((r.genres || []).slice(0, 4).join(', '))}${r.genres && r.genres.length && r.description ? ' - ' : ''}${esc((r.description || '').slice(0, 170))}${(r.description || '').length > 170 ? '…' : ''}</p>
      <div class="row" style="gap:8px">${r.in_library ? `<button class="btn sm" data-x="mdopen" data-id="${esc(r.in_library)}">✓ In library (edit)</button>` : `<button class="btn pri sm" data-x="mdadd" data-i="${i}">Add to library</button>`}${r.url ? `<a class="btn sm" href="${esc(r.url)}" target="_blank" rel="noopener">Open</a>` : ''}${r.ids && r.ids.imdb ? `<a class="btn sm" href="https://www.imdb.com/title/${esc(r.ids.imdb)}/" target="_blank" rel="noopener">IMDb</a>` : ''}</div></div></div>`).join('')}</div>`;
  }

  // ------------------------------------------------------------------ custom lists / insights / discovery tools
  function customHtml() {
    if (!MD.customLists) { setTimeout(loadCustomLists, 0); return '<div class="empty">Loading custom lists…</div>'; }
    const options = MD.customLists.map(x => `<option value="${esc(x.id)}"${MD.selectedList === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    const items = MD.customItems || [];
    return `<div class="md-tool-card"><div class="md-tool-head"><div><h2>Custom lists</h2><p>Build your own collections across anime, manga, movies and TV.</p></div><button class="btn pri" data-x="mdlistcreate">＋ New list</button></div>
      ${MD.customLists.length ? `<div class="md-bar2"><select class="md-sel" data-xc="mdlistselect">${options}</select><button class="btn sm" data-x="mdlistrename">Rename</button><button class="btn sm danger" data-x="mdlistdelete">Delete list</button></div>
      <div class="md-list-assign"><select id="md-list-add-item" class="md-sel"><option value="">Choose a library title…</option>${(MD.lib?.items || []).map(i => `<option value="${esc(i.id)}">${esc(i.title)} · ${TL1[i.type]}</option>`).join('')}</select><button class="btn sm pri" data-x="mdlistaddselected">Add title</button></div>
      ${items.length ? `<div class="md-list">${items.map(i => `<div class="md-list-row"><div class="md-row-title" data-x="mdopen" data-id="${esc(i.id)}">${poster(i,'sm')}<div class="md-row-name"><b>${esc(i.title)}</b><span>${TL1[i.type]} · ${esc(i.status)}</span></div></div><span class="md-row-type">${i.rating ? '★ '+i.rating : '—'}</span><button class="btn sm" data-x="mdlistremove" data-id="${esc(i.id)}">Remove</button></div>`).join('')}</div>` : '<div class="md-empty">This list is empty. Add titles from the selector or from a title’s edit window.</div>'}` : '<div class="md-empty">No custom lists yet. Create one to start collecting titles.</div>'}</div>`;
  }
  function statsHtml() {
    if (!MD.stats) { setTimeout(loadStats, 0); return '<div class="empty">Calculating your statistics…</div>'; }
    const s = MD.stats, bars = Object.entries(s.by_type || {}).filter(([,n])=>n).map(([k,n])=>`<div class="md-stat-line"><span>${TL[k]}</span><b>${n}</b><i><em style="width:${s.total ? n*100/s.total : 0}%"></em></i></div>`).join('');
    const status = Object.entries(s.by_status || {}).map(([k,n])=>`<div class="md-stat-pill"><b>${n}</b><span>${k}</span></div>`).join('');
    const genres = (s.top_genres || []).map(g=>`<div class="md-stat-line"><span>${esc(g.name)}</span><b>${g.count}</b><i><em style="width:${s.top_genres[0]?.count ? g.count*100/s.top_genres[0].count : 0}%"></em></i></div>`).join('');
    return `<div class="md-stat-grid"><div class="md-stat-tile"><span>Total titles</span><b>${s.total}</b></div><div class="md-stat-tile"><span>Favorites</span><b>${s.favorites}</b></div><div class="md-stat-tile"><span>Average rating</span><b>${s.average_rating ?? '—'}</b></div><div class="md-stat-tile"><span>Rewatches / rereads</span><b>${s.rewatches}</b></div><div class="md-stat-tile"><span>Time spent</span><b>${Math.floor((s.time_spent_minutes||0)/60)}h ${(s.time_spent_minutes||0)%60}m</b></div><div class="md-tool-card"><h3>Library breakdown</h3>${bars || '<div class="md-empty">Add titles to see your breakdown.</div>'}</div><div class="md-tool-card"><h3>Status breakdown</h3><div class="md-stat-pills">${status}</div></div><div class="md-tool-card"><h3>Top genres</h3>${genres || '<div class="md-empty">Genre data will appear as you add titles.</div>'}</div><div class="md-tool-card"><h3>Score distribution</h3>${Object.entries(s.score_distribution||{}).map(([k,n])=>`<div class="md-stat-line"><span>${k}</span><b>${n}</b><i><em style="width:${s.rated?n*100/s.rated:0}%"></em></i></div>`).join('') || '<div class="md-empty">No ratings yet.</div>'}</div><div class="md-tool-card"><h3>Tier distribution</h3><div class="md-stat-pills">${Object.entries(s.tier_counts||{}).map(([k,n])=>`<div class="md-stat-pill"><b>${n}</b><span>${k} tier</span></div>`).join('')}</div></div><div class="md-tool-card"><h3>Progress totals</h3><div class="md-stat-pills"><div class="md-stat-pill"><b>${s.progress?.episodes || 0}</b><span>Episodes</span></div><div class="md-stat-pill"><b>${s.progress?.chapters || 0}</b><span>Chapters</span></div></div></div></div>`;
  }
  function calendarHtml() {
    if (!MD.activity || MD.activity.month !== MD.month) { setTimeout(loadActivity, 0); return '<div class="empty">Loading activity…</div>'; }
    const [y,m] = MD.month.split('-').map(Number), first = new Date(y,m-1,1).getDay(), days = new Date(y,m,0).getDate(), counts = MD.activity.days || {};
    const cells = [...Array((first+6)%7).fill(0), ...Array.from({length:days},(_,i)=>i+1)];
    const grid = cells.map(d=>d ? `<div class="md-cal-day${counts[String(d).padStart(2,'0')] ? ' active' : ''}"><b>${d}</b>${counts[String(d).padStart(2,'0')] ? `<span>${counts[String(d).padStart(2,'0')]}</span>` : ''}</div>` : '<div class="md-cal-day blank"></div>').join('');
    const events = (MD.activity.events || []).slice(0,30).map(e=>`<div class="md-activity-row"><span>${esc(e.date || '')}</span><b>${esc(e.title || '')}</b><em>${esc(e.action || '')}${e.detail ? ' · '+esc(e.detail) : ''}</em></div>`).join('');
    return `<div class="md-tool-card"><div class="md-tool-head"><div><h2>Activity calendar</h2><p>Your NEXUS media activity, based on changes made in this library.</p></div><div class="row"><button class="btn sm" data-x="mdmonth" data-step="-1">←</button><b>${esc(MD.month)}</b><button class="btn sm" data-x="mdmonth" data-step="1">→</button></div></div><div class="md-calendar"><div class="md-cal-dayname">Mon</div><div class="md-cal-dayname">Tue</div><div class="md-cal-dayname">Wed</div><div class="md-cal-dayname">Thu</div><div class="md-cal-dayname">Fri</div><div class="md-cal-dayname">Sat</div><div class="md-cal-dayname">Sun</div>${grid}</div><h3 class="md-subhead">Recent activity</h3>${events || '<div class="md-empty">No activity recorded this month.</div>'}</div>`;
  }
  function rankingsHtml() {
    if (!MD.rankings) { setTimeout(loadRankings, 0); return '<div class="empty">Loading rankings…</div>'; }
    const items = MD.rankings;
    return `<div class="md-tool-card"><div class="md-tool-head"><div><h2>Personal rankings</h2><p>Give titles a rank in their edit window. Lower numbers rank higher.</p></div><button class="btn sm" data-x="mdtab" data-v="library">Open library</button></div>${items.length ? `<div class="md-list">${items.map(i=>`<div class="md-list-row"><b>#${i.rank}</b><div class="md-row-title" data-x="mdopen" data-id="${esc(i.id)}">${poster(i,'sm')}<div class="md-row-name"><b>${esc(i.title)}</b><span>${TL1[i.type]}</span></div></div><span>${i.rating ? '★ '+i.rating : '—'}</span></div>`).join('')}</div>` : '<div class="md-empty">No ranked titles yet. Set a personal rank in any title’s edit window.</div>'}</div>`;
  }
  function recapHtml() { if(!MD.recap){setTimeout(loadRecap,0);return '<div class="empty">Building yearly recap…</div>';} const r=MD.recap; return `<div class="md-tool-card"><div class="md-tool-head"><div><h2>${r.year} recap</h2><p>Your NEXUS activity for this year.</p></div></div><div class="md-stat-grid"><div class="md-stat-tile"><span>Activity events</span><b>${r.events||0}</b></div><div class="md-stat-tile"><span>Titles added</span><b>${r.added||0}</b></div><div class="md-stat-tile"><span>Completed</span><b>${r.completed||0}</b></div><div class="md-stat-tile"><span>Rewatches</span><b>${r.rewatches||0}</b></div><div class="md-stat-tile"><span>Time logged</span><b>${Math.floor((r.minutes||0)/60)}h ${(r.minutes||0)%60}m</b></div><div class="md-stat-tile"><span>Ratings given</span><b>${r.rated||0}</b></div></div><h3 class="md-subhead">Most active titles</h3>${(r.most_active_titles||[]).map(x=>`<div class="md-stat-line"><span>${esc(x.title)}</span><b>${x.events}</b></div>`).join('')||'<div class="md-empty">No activity recorded this year yet.</div>'}</div>`; }
  function tiersHtml() { if(!MD.tiers){setTimeout(loadTiers,0);return '<div class="empty">Loading tiers…</div>';} const tiers=MD.tiers.tiers||{}; return `<div class="md-tool-card"><h2>Personal tier list</h2><p>Set a tier from a title’s edit window.</p>${['S','A','B','C','D','F'].map(t=>`<section class="md-section"><div class="md-section-head"><h3>${t} Tier</h3><span>${(tiers[t]||[]).length}</span></div>${(tiers[t]||[]).map(i=>`<div class="md-r">${poster(i,'sm')}<div class="md-rb"><b>${esc(i.title)}</b><span>${TL1[i.type]}</span><button class="btn sm" data-x="mdopen" data-id="${esc(i.id)}">Edit</button></div></div>`).join('')||'<div class="md-empty">No titles here yet.</div>'}</section>`).join('')}</div>`; }
  function charactersHtml() { if(!MD.characters){setTimeout(loadCharacters,0);return '<div class="empty">Loading characters…</div>';} const rows=MD.characters; return `<div class="md-tool-card"><h2>Character database</h2><p>Characters you have manually associated with titles.</p><input class="md-q" id="md-char-q" placeholder="Filter characters…" oninput="this.parentElement.querySelectorAll('[data-char]').forEach(x=>x.hidden=!x.dataset.char.includes(this.value.toLowerCase()))"><div class="md-list">${rows.map(c=>`<div class="md-list-row" data-char="${esc((c.name+' '+c.title).toLowerCase())}"><div class="md-row-title"><div class="md-row-name"><b>${esc(c.name)}</b><span>${esc(c.title)} · ${TL1[c.type]}</span></div></div><button class="btn sm" data-x="mdopen" data-id="${esc(c.item_id)}">Open title</button></div>`).join('')||'<div class="md-empty">Add character names in a title’s edit window.</div>'}</div></div>`; }
  function dashboardHtml(){ const s=MD.stats||{}; return '<div class="md-stat-grid"><div class="md-stat-tile"><span>Library titles</span><b>'+ (s.total??'—') +'</b></div><div class="md-stat-tile"><span>Favorites</span><b>'+ (s.favorites??'—') +'</b></div><div class="md-stat-tile"><span>Average score</span><b>'+ (s.average_rating??'—') +'</b></div><div class="md-stat-tile"><span>Time logged</span><b>'+ Math.floor((s.time_spent_minutes||0)/60)+'h '+((s.time_spent_minutes||0)%60)+'m</b></div></div><div class="md-tool-grid"><div class="md-tool-card"><h3>Library breakdown</h3>'+Object.entries(s.by_type||{}).map(([k,n])=>'<div class="md-stat-line"><span>'+esc(TL[k])+'</span><b>'+n+'</b></div>').join('')+'</div><div class="md-tool-card"><h3>Top genres</h3>'+((s.top_genres||[]).slice(0,5).map(g=>'<div class="md-stat-line"><span>'+esc(g.name)+'</span><b>'+g.count+'</b></div>').join('')||'<div class="md-empty">No genre data yet.</div>')+'</div></div>'; }
  function insightsHtml() { const tab=MD.insightTab||'dashboard'; const tabs=[['dashboard','Dashboard'],['stats','Statistics'],['calendar','Activity'],['rankings','Rankings'],['recap','Yearly recap'],['tiers','Tier list'],['characters','Characters']]; return '<div class="md-subtabs">'+xseg(tabs,tab,'mdinsight')+'</div>'+(tab==='dashboard'?dashboardHtml():tab==='calendar'?calendarHtml():tab==='rankings'?rankingsHtml():tab==='recap'?recapHtml():tab==='tiers'?tiersHtml():tab==='characters'?charactersHtml():statsHtml()); }
  function discoverToolsHtml() {
    const pick = MD.random ? `<div class="md-random-result">${poster(MD.random,'sm')}<div><b>${esc(MD.random.title)}</b><span>${TL1[MD.random.type]} · ${esc(MD.random.status)}</span><button class="btn sm" data-x="mdopen" data-id="${esc(MD.random.id)}">Open title</button></div></div>` : '<div class="md-empty">Pick something from your active or paused list.</div>';
    const recs = MD.recsBusy ? '<div class="md-empty">Finding recommendations…</div>' : (MD.recs?.items || []).map((i,n)=>`<div class="md-r">${poster(i,'sm')}<div class="md-rb"><b>${esc(i.title)}</b><span>${TL1[i.type]} · ${i.year || 'Year unknown'}</span><p>${esc((i.description || '').slice(0,140))}</p><button class="btn pri sm" data-x="mdrecadd" data-i="${n}">Add to library</button></div></div>`).join('') || `<div class="md-empty">${esc(MD.recs?.note || 'No recommendations loaded yet.')}</div>`;
    return `<div class="md-tool-grid"><div class="md-tool-card"><h2>Random picker</h2><p>Choose by status and optionally narrow it to a genre.</p><div class="md-bar2"><select id="md-random-type" class="md-sel"><option value="all">Any type</option>${TYPES.map(t=>`<option value="${t}">${TL[t]}</option>`).join('')}</select><select id="md-random-group" class="md-sel"><option value="watching">Watching / Reading</option><option value="paused">Paused</option><option value="all">Anything</option></select><select id="md-random-genre" class="md-sel"><option value="">Any genre</option>${(MD.stats?.top_genres||[]).map(g=>`<option>${esc(g.name)}</option>`).join('')}</select><button class="btn pri" data-x="mdpick">Pick for me</button></div>${pick}</div><div class="md-tool-card"><div class="md-tool-head"><div><h2>Recommendations</h2><p>Based on your AniList-linked anime and manga.</p></div><button class="btn sm" data-x="mdrecs">Refresh</button></div>${recs}</div></div>`;
  }
  function seasonalHtml() {
    if (!MD.seasonal && !MD.seasonBusy) setTimeout(loadSeasonal,0);
    const items = MD.seasonal?.items || [];
    return `<div class="md-tool-card"><div class="md-tool-head"><div><h2>Seasonal anime</h2><p>Seasonal catalog from AniList; use LiveChart for the airing schedule and times.</p></div><a class="btn sm" href="${MD.seasonal?.livechart_url || `https://www.livechart.me/${MD.season.toLowerCase()}-${MD.seasonYear}/tv`}" target="_blank" rel="noopener">Open LiveChart ↗</a></div><div class="md-bar2"><select class="md-sel" data-xc="mdseason">${['WINTER','SPRING','SUMMER','FALL'].map(x=>`<option${MD.season===x?' selected':''}>${x}</option>`).join('')}</select><input id="md-season-year" class="md-q" type="number" value="${MD.seasonYear}" min="2000" max="2200"><button class="btn pri sm" data-x="mdseasonload">Load season</button></div>${MD.seasonBusy ? '<div class="md-empty">Loading seasonal anime…</div>' : items.length ? `<div class="md-res">${items.map((i,n)=>`<div class="md-r">${poster(i,'sm')}<div class="md-rb"><b>${esc(i.title)}</b><span>${i.year || MD.seasonYear} · ${esc((i.genres||[]).slice(0,4).join(', '))}</span><p>${esc((i.description||'').slice(0,160))}</p><button class="btn sm pri" data-x="mdseasonadd" data-i="${n}">Add to library</button></div></div>`).join('')}</div>` : '<div class="md-empty">No seasonal entries loaded. Open LiveChart to view the schedule.</div>'}</div>`;
  }

  // ------------------------------------------------------------------ connections tab
  const capRows = list => `<ul class="md-caps">${(list || []).map(([t, s, n]) => `<li class="${s}"><i>${s === 'works' ? '✓' : s === 'setup' ? '⚙' : '✕'}</i><div><b>${esc(t)}</b><span>${esc(n)}</span></div></li>`).join('')}</ul>`;
  function connHtml() {
    const S0 = MD.st;
    if (!S0) return '<div class="empty">Loading...</div>';
    if (S0.error) return '<div class="card empty">Could not load the connection status.</div>';
    const al = S0.anilist, tm = S0.tmdb, caps = S0.caps || {};
    const alState = !al.connected ? 'Not connected' : al.auth === 'expired' ? '<b class="bad">Sign-in expired, paste a new token</b>' : `Connected as <b>${esc(al.user || '?')}</b> · scores use ${esc(al.score_format)}${al.token_warn ? ` · <b class="warn">token is ${al.token_age_days} days old (they last 1 year)</b>` : ''}`;
    const lr = S0.last_report;
    const alCard = card('AniList', 'Two-way sync of anime and manga: status, episode / chapter progress, score and notes', `
      <div class="md-note">${alState}${S0.pending ? ` · <b class="warn">${S0.pending} edit${S0.pending > 1 ? 's' : ''} waiting to send</b>` : ''}</div>
      ${al.connected && al.auth !== 'expired' ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">${btn('Sync now', 'data-x="mdsync"', 'pri sm')}${btn('Test', 'data-x="mdtest" data-s="anilist"', 'sm')}${btn('Disconnect', 'data-x="mdalout"', 'sm')}
        <span class="dim">Auto-sync</span>${sw0(S0.autosync, 'data-x="mdauto"')}<select class="md-sel" data-xc="mdint">${[5, 15, 30, 60].map(n => `<option value="${n}"${S0.interval == n ? ' selected' : ''}>every ${n} min</option>`).join('')}</select></div>
        <div class="md-note">${S0.last_sync ? `Last full sync ${esc(S0.last_sync.replace('T', ' '))}${lr ? `: ${lr.pushed} sent, ${lr.pulled} updated, ${lr.added} added${lr.conflicts.length ? `, ${lr.conflicts.length} conflict(s)` : ''}${lr.errors.length ? `, ${lr.errors.length} error(s)` : ''}` : ''}` : 'No full sync yet.'} Edits to a linked anime are sent right away.</div>` :
        `<ol class="md-steps"><li>Open <a href="https://anilist.co/settings/developer" target="_blank" rel="noopener">anilist.co/settings/developer</a> and create a client. Set its <b>Redirect URL</b> to <code>https://anilist.co/api/v2/oauth/pin</code>.</li>
          <li>Paste its Client ID: <span class="row" style="gap:6px"><input id="md-alid" class="md-q" style="width:140px" value="${esc(al.client_id)}" placeholder="Client ID">${btn('Save', 'data-x="mdalid"', 'sm')}</span></li>
          <li>${al.client_id ? `<a class="btn sm pri" href="https://anilist.co/api/v2/oauth/authorize?client_id=${esc(al.client_id)}&response_type=token" target="_blank" rel="noopener">Get my token</a> and approve. AniList shows a long token.` : 'Then a "Get my token" button appears here.'}</li>
          <li>Paste the token: <span class="row" style="gap:6px"><input id="md-altok" class="md-q" type="password" autocomplete="off" placeholder="Token">${btn('Connect', 'data-x="mdaltoken"', 'pri sm')}</span></li></ol>
        <div class="row" style="gap:8px;margin:6px 0">${btn('Test search (no sign-in needed)', 'data-x="mdtest" data-s="anilist"', 'sm')}</div>`}
      ${capRows(caps.anilist)}`);
    const tmCard = card('TMDB', 'Movie and TV search, posters, genres and IMDb IDs', `
      <div class="md-note">${tm.configured ? 'Key saved (encrypted).' : 'No key yet. Create a free account at <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">themoviedb.org/settings/api</a> and paste the <b>API Key</b> or the long <b>API Read Access Token</b>.'}</div>
      <div class="row" style="gap:6px;margin:10px 0"><input id="md-tmkey" class="md-q" type="password" autocomplete="off" placeholder="${tm.configured ? 'Replace key' : 'TMDB key'}">${btn('Save', 'data-x="mdtmkey"', 'pri sm')}${btn('Test', 'data-x="mdtest" data-s="tmdb"', 'sm')}${tm.configured ? btn('Remove', 'data-x="mdtmdel"', 'sm') : ''}</div>
      <div class="md-note">This product uses the TMDB API but is not endorsed or certified by TMDB.</div>${capRows(caps.tmdb)}`);

 
    const imCard = card('IMDb', 'Import your IMDb library using a local CSV file path', `
      <div class="md-note">
        Paste the full path to your exported IMDb CSV file below.
      </div>

      <div class="md-form" style="margin:10px 0">
        <label class="wide">
          IMDb CSV file path
          <input
            id="md-imdb-path"
            class="md-q"
            type="text"
            placeholder="D:\\Downloads\\your-imdb-export.csv"
            style="width:100%"
          >
        </label>

        <label>Rated series count as
          <select id="md-imtv">
            <option>Completed</option>
            <option>Watching</option>
            <option>On Hold</option>
          </select>
        </label>

        <label class="wide row" style="gap:8px">
          <input type="checkbox" id="md-imow" style="width:auto">
          Overwrite ratings and statuses I already have
        </label>

        <div class="row" style="gap:8px;margin-top:10px">
          ${btn('Import from path', 'data-x="mdimdbpath"', 'pri sm')}
        </div>
      </div>

      <div class="md-note">
        Export your ratings, watchlist or a list from IMDb as a CSV first.
        Series episode counts require a configured TMDB key.
      </div>

      <div class="row" style="gap:8px;margin:10px 0">
        <a class="btn sm" href="${API}imdb_csv?t=${TOKEN}" download="nexus-movies-tv.csv">Export movies &amp; TV as CSV</a>
      </div>
      ${capRows(caps.imdb)}`);
    const bk = card('Backup', 'Your library is saved automatically; this is for safekeeping or moving PCs', `
      <div class="row" style="gap:8px;flex-wrap:wrap">${btn('Export backup (.json)', 'data-x="mdexport"', 'pri sm')}<select id="md-bkmode" class="md-sel"><option value="merge">Import: merge into library</option><option value="replace">Import: replace library</option></select><input type="file" accept=".json,application/json" data-xc="mdimport"></div>
      <div class="md-note">Secrets (API keys, tokens) are never in the backup. They are stored encrypted with ${esc(S0.secure_store)}.</div>`);
    const logs = (S0.log || []).length ? card('Recent conflicts and errors', 'The newer edit wins; this is what was overruled', `<ul class="md-log">${S0.log.map(e => `<li><b>${esc(e.t.replace('T', ' '))}</b>${e.conflicts.map(c => `<div>${esc(c.title)} · ${esc(c.field)}: here ${esc(c.here)} vs AniList ${esc(c.anilist)} → kept ${esc(c.kept)}</div>`).join('')}${e.errors.map(x => `<div class="bad">${esc(x)}</div>`).join('')}</li>`).join('')}</ul>`) : '';
    return `<div class="md-conn">${alCard}${tmCard}${imCard}${bk}${logs}</div>`;
  }

  // ------------------------------------------------------------------ page
  function mdHtml() {
    if (!MD.lib && !MD.loading) { MD.loading = true; setTimeout(loadLib, 0); }
    if (!MD.st) setTimeout(loadSt, 0);
    if (['custom','insights'].includes(MD.tab) && !MD.customLists) setTimeout(loadCustomLists,0);
    if (MD.tab === 'insights' && !MD.stats) setTimeout(loadStats,0);
    if (MD.tab === 'discover' && !MD.stats) setTimeout(loadStats,0);
    if (MD.tab === 'discover' && !MD.stats) setTimeout(loadStats,0);
    if (MD.tab === 'insights' && MD.insightTab === 'rankings' && !MD.rankings) setTimeout(loadRankings,0);
    if (MD.tab === 'insights' && MD.insightTab === 'recap' && !MD.recap) setTimeout(loadRecap,0);
    if (MD.tab === 'insights' && MD.insightTab === 'tiers' && !MD.tiers) setTimeout(loadTiers,0);
    if (MD.tab === 'insights' && MD.insightTab === 'characters' && !MD.characters) setTimeout(loadCharacters,0);
    if (MD.tab === 'library' && !MD.customLists) setTimeout(loadCustomLists,0);
    if (MD.tab === 'insights' && (MD.insightTab || 'stats') === 'calendar' && !MD.activity) setTimeout(loadActivity,0);
    if (MD.tab === 'discover' && MD.recs === null && !MD.recsBusy) setTimeout(loadRecs,0);
    const tabs = xseg([['library', 'Library'], ['custom', 'Custom lists'], ['insights', 'Insights'], ['discover', 'Discover'], ['seasonal', 'Seasonal'], ['connections', 'Connections']], MD.tab, 'mdtab');
    const body = MD.tab === 'discover' ? discHtml() + discoverToolsHtml() : MD.tab === 'connections' ? connHtml() : MD.tab === 'custom' ? customHtml() : MD.tab === 'insights' ? insightsHtml() : MD.tab === 'seasonal' ? seasonalHtml() : libHtml();
    return head('Media Universe', 'Your anime, manga, movies and TV — organized, tracked and discovered.', tabs) + jobBanner() + body + editModal() + (MD.tab === 'library' ? manualModal() : '');
  }

  
  // ------------------------------------------------------------------ actions
  let qT = 0;
  Object.assign(X, {
    mdtab: t => { MD.edit = null; MD.manual = null; MD.tab = t.dataset.v; if (MD.tab === 'connections') loadSt(); if (MD.tab === 'custom') loadCustomLists(); if (MD.tab === 'insights') { loadStats(); if ((MD.insightTab || 'dashboard') === 'calendar') loadActivity(); } if (MD.tab === 'discover' && MD.recs === null) loadRecs(); if (MD.tab === 'seasonal') loadSeasonal(); bump(); },
    mdinsight: t => { MD.insightTab = t.dataset.v; if (MD.insightTab === 'calendar') loadActivity(); if (MD.insightTab === 'stats' || MD.insightTab === 'dashboard') loadStats(); if (MD.insightTab === 'rankings') loadRankings(); if (MD.insightTab === 'recap') loadRecap(); if (MD.insightTab === 'tiers') loadTiers(); if (MD.insightTab === 'characters') loadCharacters(); bump(); },
    async mdapplyfilters() { MD.filters = { genre: val('mdf-genre'), year_from: val('mdf-from'), year_to: val('mdf-to'), rating_min: val('mdf-rating') }; await loadLib(); },
    async mdclearfilters() { MD.filters = { genre:'', year_from:'', year_to:'', rating_min:'' }; await loadLib(); },
    async mdlistcreate() { const name = await nxPrompt('Name your custom list:', '', 'Create custom list'); if (!name || !name.trim()) return; const r = await call('custom_list/create',{name}); if (r) { MD.customLists = null; await loadCustomLists(); MD.selectedList = r.list.id; await loadCustomItems(); } },
    async mdlistselect(t) { MD.selectedList = t.value; await loadCustomItems(); },
    async mdlistrename() { const row = (MD.customLists||[]).find(x=>x.id===MD.selectedList); if (!row) return; const name = await nxPrompt('New list name:',row.name,'Rename list'); if (!name || !name.trim()) return; const r=await call('custom_list/update',{id:row.id,name}); if(r){await loadCustomLists();} },
    async mdlistdelete() { const row=(MD.customLists||[]).find(x=>x.id===MD.selectedList); if(!row || !await nxConfirm(`Delete custom list “${row.name}”? Titles in your library will not be deleted.`,'Delete list')) return; const r=await call('custom_list/update',{id:row.id,delete:true}); if(r){MD.selectedList='';MD.customLists=null;await loadCustomLists();} },
    async mdlistadd(t) { const id=t.dataset.id, list=val('mde-list'); if(!id||!list)return; const r=await call('custom_list/update',{id:list,item_id:id}); if(r)toast('Added to custom list'); },
    async mdlistaddselected() { const id=val('md-list-add-item'); if(!id || !MD.selectedList)return toast('Choose a title first',true); const r=await call('custom_list/update',{id:MD.selectedList,item_id:id}); if(r){toast('Added to list');await loadCustomItems();} },
    async mdlistremove(t) { const r=await call('custom_list/update',{id:MD.selectedList,item_id:t.dataset.id,remove:true}); if(r)await loadCustomItems(); },
    async mdmonth(t) { const d=new Date(MD.month+'-01T12:00:00'); d.setMonth(d.getMonth()+Number(t.dataset.step)); MD.month=d.toISOString().slice(0,7); await loadActivity(); },
    async mdrewatch(t) { const r=await call('rewatch',{id:t.dataset.id}); if(r){invalidateInsights();MD.edit=r.item.id;toast('Rewatch / reread recorded');await loadLib();} },
    async mdpick() { const r=await getJ(API+`random?group=${encodeURIComponent(val('md-random-group'))}&type=${encodeURIComponent(val('md-random-type'))}&genre=${encodeURIComponent(val('md-random-genre'))}`); MD.random=r.item; if(!MD.random)toast('No titles match that picker selection',true); bump(); },
    async mdsimilar() { const id=MD.edit; if(!id)return; try{const r=await getJ(API+'similar?id='+encodeURIComponent(id)); const names=(r.items||[]).map(x=>x.title+' ('+TL1[x.type]+')'); alert(names.length?'Similar titles in your library:\n\n'+names.join('\n'):'No similar titles found in your library.');}catch(e){toast('Could not load similar titles',true);} },
    async mdfranchise() { const it=MD.lib?.items.find(x=>x.id===MD.edit); if(!it?.franchise)return toast('Add a franchise name first, then save the title',true); try{const r=await getJ(API+'watch_order?franchise='+encodeURIComponent(it.franchise)); const names=(r.items||[]).map((x,n)=>(n+1)+'. '+x.title+(x.year?' ('+x.year+')':'')); alert(names.length?'Suggested release order for '+it.franchise+':\n\n'+names.join('\n'):'No other titles found for this franchise.');}catch(e){toast('Could not load franchise order',true);} },
    async mdrecs() { MD.recs=null; await loadRecs(); },
    async mdrecadd(t) { const it=MD.recs?.items?.[+t.dataset.i]; if(!it)return; const r=await call('add',{item:it}); if(r){invalidateInsights();toast(r.duplicate?'Already in library':'Added to library');loadLib();} },
    mdseason: t => { MD.season=t.value; },
    async mdseasonload() { MD.seasonYear=Number(val('md-season-year'))||new Date().getFullYear(); MD.seasonal=null; await loadSeasonal(); },
    async mdseasonadd(t) { const it=MD.seasonal?.items?.[+t.dataset.i]; if(!it)return; const r=await call('add',{item:it}); if(r){invalidateInsights();toast(r.duplicate?'Already in library':'Added to library');loadLib();} },
    mdtype: t => { MD.type = t.dataset.v; MD.status = 'all'; MD.selected=[]; loadLib(); },
    mdselect: t => { MD.selected = t.checked ? [...new Set([...MD.selected,t.dataset.id])] : MD.selected.filter(x=>x!==t.dataset.id); bump(); },
    mdselectall: () => { MD.selected=[...(MD.lib?.items||[]).map(i=>i.id)]; bump(); },
    mdclearselect: () => { MD.selected=[]; bump(); },
    async mdbulk() { const fields={}; const st=val('md-bulk-status'),tier=val('md-bulk-tier'),fav=val('md-bulk-fav'); if(st) fields.status=({Planning:'Plan to Watch',Paused:'On Hold',Completed:'Completed',Watching:'Watching',Dropped:'Dropped'})[st]; if(tier) fields.tier=tier; if(fav!=='') fields.favorite=fav==='true'; if(!MD.selected.length||!Object.keys(fields).length)return toast('Select titles and at least one change',true); const r=await call('bulk_update',{ids:MD.selected,fields}); if(r){MD.selected=[];invalidateInsights();toast(`${r.updated} titles updated`);await loadLib();} },
    async mdstar(t) {
      const it = MD.lib && MD.lib.items.find(x => x.id === t.dataset.id);
      if (!it) return;
      const r = await call('update', { id: it.id, fields: { favorite: !it.favorite } });
      if (r) { invalidateInsights(); toast(r.item.favorite ? 'Added to Favorites' : 'Removed from Favorites'); await loadLib(); }
    },
    mdq: t => { MD.q = t.value; clearTimeout(qT); qT = setTimeout(async () => { await loadLib(); const i = document.querySelector('[data-xi=mdq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); },
    mdstatus: t => { MD.status = t.value; loadLib(); },
    mdsort: t => { MD.sort = t.value; loadLib(); },

    async mdopen(t) {
      MD.manual = null;
      MD.edit = t.dataset.id;
      if (MD.tab === 'connections') MD.tab = 'library';
      if (!MD.lib || !MD.lib.items.some(x => x.id === MD.edit)) {
        MD.q = '';
        MD.type = 'all';
        MD.status = 'all';
        MD.filters = { genre: '', year_from: '', year_to: '', rating_min: '' };
        await loadLib();
      }
      bump();
    },

    mdclose: () => { MD.edit = null; MD.manual = null; bump(); },
    mdjobx: () => { MD.job = null; bump(); },

    async mdsave() {
      const it = MD.lib.items.find(x => x.id === MD.edit);
      if (!it) return;

      const f = {
        status: val('mde-status'),
        time_spent_minutes: val('mde-time'), tier: val('mde-tier'), franchise: val('mde-franchise'),
        aliases: val('mde-aliases').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),
        characters: val('mde-characters').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),
        rating: val('mde-rating'),
        rank: val('mde-rank'),
        notes: val('mde-notes'),
        title: val('mde-title'),
        creator: val('mde-creator'),
        year: val('mde-year'),
        url: val('mde-url'),
        description: val('mde-desc')
      };

      if (document.getElementById('mde-cur')) {
        f.progress_cur = val('mde-cur');
        f.progress_total = val('mde-total');
      }

      const r = await call('update', { id: it.id, fields: f });

      if (r) {
        invalidateInsights();
        MD.edit = null;
        toast('Saved' + (AL.includes(it.type) && it.ids && it.ids.anilist && r.item.sync && r.item.sync.anilist && r.item.sync.anilist.error ? ' here; AniList will be retried' : ''));
        loadLib();
        loadSt();
        MD.rankings = null;
      }
    },

    async mdremove() {
      const it = MD.lib.items.find(x => x.id === MD.edit);
      if (!it) return;

      if (!confirm(`Remove "${it.title}" from your library?`)) return;

      const linked = AL.includes(it.type) && it.sync && it.sync.anilist && it.sync.anilist.entry;
      const both = linked && confirm('It is also on your AniList list. OK = remove it from AniList too, Cancel = keep it on AniList.');

      const r = await call('remove', { id: it.id, delete_remote: !!both });

      if (r) {
        invalidateInsights();
        MD.edit = null;
        toast(r.message || 'Removed');
        loadLib();
      }
    },

    mdmanual: () => { MD.edit = null; MD.manual = { type: 'movie' }; bump(); },
    mdmtype: t => { MD.manual = { type: t.value, title: val('mdm-title') }; bump(); },

    async mdmsave() {
      const d = {
        type: val('mdm-type'),
        title: val('mdm-title'),
        creator: val('mdm-creator'),
        year: val('mdm-year'),
        description: val('mdm-desc'),
        status: val('mdm-status'),
        source: 'manual'
      };

      if (!d.title.trim()) {
        toast('Give it a title', true);
        return;
      }

      const r = await call('add', { item: d });
      if (!r) return;

      if (r.duplicate) {
        toast('You already have that one', true);
        MD.manual = null;
        MD.edit = r.item.id;
        bump();
        return;
      }

      MD.manual = null;
      invalidateInsights();
      toast('Added');
      loadLib();
    },

    mdsrc: t => { MD.src = t.dataset.v; MD.res = null; MD.err = ''; bump(); },

    async mdsearch() {
      MD.sq = val('md-sq').trim();

      if (MD.sq.length < 2) {
        toast(MD.src === 'imdb' ? 'Paste an IMDb link or ID' : 'Type at least 2 letters', true);
        return;
      }

      MD.busy = true;
      MD.err = '';
      bump();

      const body = MD.src === 'anilist'
        ? { src: 'anilist', kind: 'anime' }
        : MD.src === 'manga'
          ? { src: 'anilist', kind: 'manga' }
          : { src: MD.src };

      body.q = MD.sq;

      try {
        const r = await postJ(API + 'search', body);
        MD.res = r.items;
      } catch (e) {
        MD.res = null;
        MD.err = e.message || 'Search failed';
      }

      MD.busy = false;
      bump();
    },

    async mdadd(t) {
      const r0 = MD.res[+t.dataset.i];
      if (!r0) return;

      const r = await call('add', { item: r0 });
      if (!r) return;

      r0.in_library = r.item.id;
      invalidateInsights();
      toast(r.duplicate ? 'Already in your library' : `Added "${r.item.title}"`);
      loadLib();
      bump();
    },

    async mdalid() {
      const r = await call('settings', { anilist_client_id: val('md-alid') });
      if (r) { MD.st = r; bump(); }
    },

    async mdaltoken() {
      const r = await call('anilist/token', { token: val('md-altok') });
      if (r) { MD.st = r; toast('AniList connected'); bump(); }
    },

    async mdalout() {
      if (!confirm('Disconnect AniList? Your library stays.')) return;
      const r = await call('anilist/disconnect');
      if (r) { MD.st = r; bump(); }
    },

    async mdsync() {
      const j = await call('sync/anilist');
      if (j) watch(j, 'Syncing with AniList');
    },

    async mdauto() {
      const r = await call('settings', { autosync: !MD.st.autosync });
      if (r) { MD.st = r; bump(); }
    },

    async mdint(t) {
      const r = await call('settings', { interval: +t.value });
      if (r) { MD.st = r; bump(); }
    },

    async mdtmkey() {
      const k = val('md-tmkey').trim();
      if (!k) { toast('Paste the key first', true); return; }

      const r = await call('settings', { tmdb_key: k });
      if (r) { MD.st = r; toast('Key saved'); bump(); }
    },

    async mdtmdel() {
      const r = await call('settings', { tmdb_key: '' });
      if (r) { MD.st = r; bump(); }
    },

    async mdtest(t) {
      toast('Testing...');
      try {
        const r = await postJ(API + 'test', { service: t.dataset.s });
        toast(r.detail);
      } catch (e) {
        toast(e.message, true);
      }
    },

    async mdimdbpath() {
      const path = val('md-imdb-path').trim();

      if (!path) {
        toast('Enter a CSV file path first', true);
        return;
      }

      if (!path.toLowerCase().endsWith('.csv')) {
        toast('The file path must end in .csv', true);
        return;
      }

      toast('Reading IMDb CSV...');

      try {
        const j = await call('imdb/import_path', {
          path: path,
          tv_status: val('md-imtv') || 'Completed',
          overwrite: !!document.getElementById('md-imow')?.checked
        });

        if (j) {
          watch(j, 'Importing from IMDb');
        }
      } catch (e) {
        console.error('[IMDb] Import failed:', e);
        toast(e.message || 'IMDb import failed', true);
      }
    },

    async mdexport() {
      try {
        const d = await getJ(API + 'export');
        dl(
          'nexus-media-backup-' + new Date().toISOString().slice(0, 10) + '.json',
          JSON.stringify(d, null, 1),
          'application/json'
        );
      } catch (e) {
        console.error('[Backup] Export failed:', e);
        toast('Export failed', true);
      }
    },

    async mdimport(t) {
      const f = t.files && t.files[0];
      if (!f) return;

      console.log('[Backup] Selected:', f.name, f.size);

      try {
        const data = JSON.parse(await readText(f));
        t.value = '';

        const mode = val('md-bkmode') || 'merge';

        if (mode === 'replace' && !confirm('Replace your whole library with this backup? (A copy of the current one is kept.)')) return;

        const r = await call('import', { data, mode });

        if (r) {
          toast(`Imported: ${r.added} added, ${r.updated} updated, ${r.skipped} unchanged${r.invalid ? `, ${r.invalid} invalid` : ''}`);
          loadLib();
        }
      } catch (e) {
        console.error('[Backup] Import failed:', e);
        toast('That file is not a valid backup or could not be imported: ' + e.message, true);
      }
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target && e.target.id === 'md-sq') X.mdsearch();
  });

  document.addEventListener('click', e => {
    if (e.target && e.target.classList && e.target.classList.contains('md-bg')) X.mdclose();
  });
  document.addEventListener('click', e => {
    const row = e.target.closest('.md-list-row[data-x="mdopen"]');
    if (!row) return;
    if (e.target.closest('button,a,select,input')) return;
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (MD.edit || MD.manual)) X.mdclose();
  });

  // ------------------------------------------------------------------ nav + style
  P.mediauniverse = { key: () => 'md' + MD.v, html: mdHtml, _md: MD };

  const ap = NAV.find(x => x[0] === 'APPS');
  if (ap && !ap[1].some(x => x[0] === 'mediauniverse')) {
    ap[1].push(['mediauniverse', 'Media Universe', 'film']);
  }

  ORDER.length = 0;
  NAV.forEach(g2 => g2[1].forEach(x => {
    ORDER.push(x[0]);
    PAGE_NAMES[x[0]] = x[1];
  }));

  buildNav();

  const st = document.getElementById('st-css');

  if (st) st.textContent += `
.md-bar2{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
.md-q{background:#242424;border:1px solid transparent;border-radius:999px;color:#fff;padding:9px 16px;min-width:200px;flex:1;max-width:420px;font-size:14px;outline:none}
.md-q:focus{border-color:#fff}
.md-sel,.md-modal select,.md-modal input,.md-modal textarea{background:#242424;color:#fff;border:1px solid #333;border-radius:10px;padding:8px 10px;font:inherit;font-size:13px;outline:none}
.md-modal textarea{width:100%;resize:vertical}.md-modal input[type=number]{width:90px}
.md-chips{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}
.md-chip{background:#2a2a2a;color:#ddd;border:0;border-radius:999px;padding:6px 14px;font-weight:700;font-size:13px;cursor:pointer}
.md-chip em{font-style:normal;opacity:.55;margin-left:6px;font-weight:600}.md-chip.on{background:#fff;color:#000}
.md-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:16px}
.md-card{background:rgba(255,255,255,.04);border-radius:12px;padding:10px;cursor:pointer;transition:background .12s,transform .12s;min-width:0}
.md-card:hover{background:rgba(255,255,255,.09);transform:translateY(-2px)}
.md-poster{position:relative;aspect-ratio:2/3;border-radius:8px;overflow:hidden;background:#1d1d1d}
.md-img{width:100%;height:100%;object-fit:cover;display:block;border-radius:8px}
.md-noimg{display:flex;align-items:center;justify-content:center;font-size:40px;font-weight:800;color:#666;background:linear-gradient(135deg,#222,#2c2c34);aspect-ratio:2/3}
.md-img.sm{width:64px;height:96px;flex:none;aspect-ratio:auto;font-size:26px}
.md-type{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.65);font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px}
.md-rate{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.7);color:#ffd166;font-size:12px;font-weight:800;padding:2px 8px;border-radius:999px}
.md-t{margin-top:8px;display:flex;flex-direction:column;min-width:0}.md-t b{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.md-t span{font-size:12px;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.md-meta{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:11.5px}
.md-st{padding:2px 8px;border-radius:999px;font-weight:700;background:#333}.md-st.on{background:#1d4ed8}.md-st.ok{background:#15803d}.md-st.hd{background:#b45309}.md-st.dr{background:#991b1b}
.md-pg{opacity:.7}.md-sy{opacity:.75}.md-sy.ok{color:#4ade80}.md-sy.warn{color:#fbbf24}.md-sy.bad{color:#f87171}
.md-bar{height:3px;background:#333;border-radius:3px;margin-top:8px;overflow:hidden}.md-bar i{display:block;height:100%;background:#4ade80}
.md-bg{position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:50;display:flex;align-items:center;justify-content:center;padding:20px}
.md-modal{background:#17171c;border:1px solid #2a2a33;border-radius:16px;padding:22px;width:min(640px,100%);max-height:90vh;overflow:auto}
.md-mh{display:flex;gap:16px;margin-bottom:14px}.md-mh h2{margin:0 0 4px;font-size:20px}.md-mh p{margin:0;opacity:.6;font-size:13px}
.md-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}.md-form label{display:flex;flex-direction:column;gap:5px;font-size:12px;opacity:.9;font-weight:600}.md-form .wide{grid-column:1/-1}
.md-acts{display:flex;gap:10px;margin-top:18px;align-items:center}.btn.danger{background:#7f1d1d;color:#fff}
.md-note{font-size:12.5px;opacity:.8;margin:6px 0;line-height:1.5}.md-note a,.md-steps a,.md-r a.btn{color:inherit}
.md-job{background:#1e293b;border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:13px}.md-job.ok{background:#14351f}.md-job.bad{background:#451a1a}
.md-res{display:flex;flex-direction:column;gap:12px}.md-r{display:flex;gap:14px;background:rgba(255,255,255,.04);border-radius:12px;padding:12px}
.md-rb{min-width:0;display:flex;flex-direction:column;gap:4px}.md-rb b{font-size:15px}.md-rb span{font-size:12px;opacity:.6}.md-rb p{margin:2px 0 6px;font-size:12.5px;opacity:.75;line-height:1.45}
.md-conn{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:16px;align-items:start}
.md-caps{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:8px}.md-caps li{display:flex;gap:10px;font-size:12.5px}
.md-caps i{font-style:normal;width:18px;text-align:center;font-weight:800}.md-caps .works i{color:#4ade80}.md-caps .setup i{color:#fbbf24}.md-caps .no i{color:#f87171}
.md-caps b{display:block}.md-caps span{opacity:.65;display:block;line-height:1.4}
.md-steps{margin:10px 0;padding-left:20px;font-size:12.5px;line-height:1.7}.md-steps code{background:#242424;padding:1px 6px;border-radius:6px;user-select:all}
.md-log{list-style:none;margin:0;padding:0;font-size:12.5px}.md-log li{margin-bottom:10px}.md-log div{opacity:.8}
.md-tool-card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px;margin:0 0 16px;min-width:0}.md-tool-card h2{margin:0 0 5px;font-size:19px}.md-tool-card h3{margin:0 0 12px}.md-tool-card p{margin:0 0 12px;color:var(--dim);font-size:12.5px}.md-tool-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:15px}.md-tool-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}.md-empty{padding:22px;text-align:center;border:1px dashed var(--line);border-radius:10px;color:var(--dim);font-size:13px}.md-filter{margin:0 0 14px;padding:10px 12px;background:var(--panel);border:1px solid var(--line);border-radius:10px}.md-filter summary{cursor:pointer;font-size:12px;color:var(--dim);font-weight:700}.md-filter-grid{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.md-filter-grid .md-q{max-width:180px;min-width:120px}.md-list-assign{display:flex;gap:8px;align-items:center;margin:10px 0 14px}.md-stat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.md-stat-tile{padding:16px;background:var(--panel);border:1px solid var(--line);border-radius:12px}.md-stat-tile span{display:block;color:var(--dim);font-size:12px}.md-stat-tile b{display:block;margin-top:5px;font:700 27px var(--mono);color:var(--accent)}.md-stat-line{display:grid;grid-template-columns:minmax(90px,1fr) 35px minmax(100px,2fr);gap:10px;align-items:center;margin:10px 0;font-size:12px}.md-stat-line i{height:6px;border-radius:10px;background:var(--line);overflow:hidden}.md-stat-line em{display:block;height:100%;background:var(--accent);border-radius:10px}.md-stat-pills{display:flex;gap:8px;flex-wrap:wrap}.md-stat-pill{min-width:90px;padding:10px;background:var(--panel2);border:1px solid var(--line);border-radius:9px}.md-stat-pill b{display:block;font:700 19px var(--mono)}.md-stat-pill span{font-size:11px;color:var(--dim)}.md-subtabs{margin-bottom:14px}.md-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.md-cal-day{min-height:62px;padding:8px;background:var(--panel2);border:1px solid var(--line);border-radius:8px;display:flex;justify-content:space-between;align-items:flex-start;font-size:12px}.md-cal-day.active{background:color-mix(in srgb,var(--accent) 15%,var(--panel2));border-color:color-mix(in srgb,var(--accent) 50%,var(--line))}.md-cal-day.active span{font:700 11px var(--mono);color:var(--accent)}.md-cal-day.blank{background:transparent;border-color:transparent}.md-cal-dayname{text-align:center;color:var(--dim);font:10px var(--mono);padding:4px}.md-subhead{margin:20px 0 10px}.md-activity-row{display:grid;grid-template-columns:90px minmax(130px,1fr) minmax(120px,1fr);gap:12px;padding:9px 0;border-top:1px solid var(--line);font-size:12px}.md-activity-row span,.md-activity-row em{color:var(--dim);font-style:normal}.md-random-result{display:flex;gap:14px;align-items:center;padding:14px;background:var(--panel2);border:1px solid var(--line);border-radius:10px}.md-random-result>div{display:flex;flex-direction:column;gap:7px}.md-random-result span{font-size:12px;color:var(--dim)}.md-season{display:flex;gap:8px;flex-wrap:wrap}
.md-sections{display:flex;flex-direction:column;gap:24px}.md-section{min-width:0}.md-section-head{display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:0 2px 9px;border-bottom:1px solid var(--line)}.md-section-head h3{margin:0;font-size:17px;font-weight:800;letter-spacing:-.02em}.md-section-head span{font-size:12px;color:var(--dim);background:var(--panel2);border:1px solid var(--line);border-radius:999px;padding:2px 8px}.md-list-head,.md-library-row{display:grid;grid-template-columns:20px minmax(0,2.5fr) minmax(48px,.55fr) minmax(70px,1fr) minmax(58px,.6fr) 34px;gap:10px;align-items:center;min-width:0;box-sizing:border-box}.md-list-head{padding:7px 12px;color:var(--dim);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.07em}.md-list{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:color-mix(in srgb,var(--panel) 70%,transparent)}.md-list-row{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:9px 12px;min-height:84px;border-top:1px solid var(--line);cursor:pointer;transition:background .12s}.md-list-row:first-child{border-top:0}.md-library-row{grid-template-columns:20px minmax(0,2.5fr) minmax(48px,.55fr) minmax(70px,1fr) minmax(58px,.6fr) 34px;min-width:0;box-sizing:border-box}.md-list-row:hover{background:color-mix(in srgb,var(--accent) 7%,var(--panel))}.md-row-title{display:flex;align-items:center;gap:12px;min-width:0;overflow:hidden}.md-img.sm{width:46px;height:66px;object-fit:cover;border-radius:5px}.md-noimg.md-img.sm{display:flex;align-items:center;justify-content:center}.md-row-name{display:flex;flex-direction:column;gap:4px;min-width:0;overflow:hidden}.md-row-name b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.md-row-name span,.md-muted{font-size:11.5px;color:var(--dim)}.md-row-score{font-size:12px;font-weight:700}.md-score{color:var(--warn)}.md-row-progress{display:flex;flex-direction:column;gap:6px;font-size:12px}.md-progress-track{display:block;width:100%;height:4px;border-radius:9px;background:var(--line);overflow:hidden}.md-progress-track b{display:block;height:100%;background:var(--accent);border-radius:9px}.md-row-type{font-size:12px;color:var(--dim)}.md-star{width:30px;height:30px;border:1px solid var(--line);border-radius:50%;background:var(--panel2);color:var(--dim);font-size:19px;line-height:1;cursor:pointer;display:grid;place-items:center}.md-star:hover{border-color:var(--accent);color:var(--accent)}.md-star.on{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 55%,transparent)}.md-row-sync{grid-column:1/-1;font-size:10px;margin-left:58px;margin-top:-5px}.md-chip.on{background:var(--accent);color:var(--bg)}.md-chip{background:var(--panel2);color:var(--text);border:1px solid var(--line)}.md-chip:hover{border-color:var(--accent)}
@media(max-width:720px){.md-list-head{display:none}.md-list-row{grid-template-columns:minmax(0,1fr) auto auto;gap:8px}.md-library-row{grid-template-columns:18px minmax(0,1fr) 34px;gap:8px}.md-row-score,.md-row-progress,.md-row-type{display:none}.md-row-sync{grid-column:1/-1}}
.bad{color:#f87171}.warn{color:#fbbf24}`;
})();
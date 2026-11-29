/* NEXUS tools (build 28): image, audio, calculators, decoder, code checker + nav categories + speed limits */
(() => {
'use strict';
const $i = id => document.getElementById(id);
const put = (id, h) => { const e = $i(id); if (e) e.innerHTML = h; };
const fmtSize = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : b + ' B';
const baseName = n => String(n || 'file').replace(/\.[^.]+$/, '');
const sleep0 = () => new Promise(r => setTimeout(r, 0));
const pickFiles = (accept, multi) => new Promise(res => {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = accept || ''; inp.multiple = !!multi;
  inp.onchange = () => res([...inp.files]);
  inp.click();
});
const saveBlob = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
};
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
const loadImg = file => new Promise((res, rej) => {
  const im = new Image();
  im.onload = () => res(im); im.onerror = () => rej(new Error('Could not open that image'));
  im.src = typeof file === 'string' ? file : URL.createObjectURL(file);
});
const scripts = {};
const loadScript = src => scripts[src] || (scripts[src] = new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = src; s.onload = res; s.onerror = () => { delete scripts[src]; rej(new Error('Could not load ' + src.split('/').slice(-1)[0] + ' (internet needed the first time)')); };
  document.head.appendChild(s);
}));
const loadCss = href => { if (!document.querySelector(`link[href="${href}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); } };
const copyText = t => { navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast('Copy failed', true)); };
const dropZone = (id, label, accept, multi, extra = '') => `<div class="tl-drop" data-tldrop="${id}" data-x="tlpick" data-id="${id}" data-accept="${esc(accept)}" data-multi="${multi ? 1 : 0}">
  ${ic('dlico')}<b>${label}</b><span>Drop ${multi ? 'files' : 'a file'} here or click to choose${extra}</span></div>`;
const DROP = {};
X.tlpick = async t => { const fs = await pickFiles(t.dataset.accept, t.dataset.multi === '1'); if (fs.length && DROP[t.dataset.id]) DROP[t.dataset.id](fs); };
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('[data-tldrop]'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('[data-tldrop]'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => {
  const z = e.target.closest && e.target.closest('[data-tldrop]');
  if (!z) return;
  e.preventDefault(); z.classList.remove('over');
  const fs = [...(e.dataTransfer.files || [])];
  if (fs.length && DROP[z.dataset.tldrop]) DROP[z.dataset.tldrop](fs);
});
// paste an image anywhere on an image tool page
const PASTE = {};
document.addEventListener('paste', e => {
  if (!PASTE[page]) return;
  const f = [...(e.clipboardData && e.clipboardData.files || [])].filter(x => x.type.startsWith('image/'));
  if (f.length && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); PASTE[page](f); }
});

/* ---------- zip (stored) ---------- */
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = crcT[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), nm = enc.encode(f.name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
    parts.push(h.buffer, nm, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(c.buffer, nm);
    off += 30 + nm.length + data.length;
  }
  const csize = central.reduce((a, b) => a + b.byteLength, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
}

/* ---------- audio encode ---------- */
const wavEnc = (chs, sr) => {
  const n = chs[0].length, nc = chs.length, buf = new ArrayBuffer(44 + n * nc * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * nc * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, nc, true); v.setUint32(24, sr, true); v.setUint32(28, sr * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * nc * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const s = Math.max(-1, Math.min(1, chs[c][i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true); o += 2; }
  return new Blob([buf], { type: 'audio/wav' });
};
async function mp3Enc(chs, sr, kbps, onProg) {
  await loadScript('https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js');
  if (![8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000].includes(sr)) { chs = await resample(chs, sr, 44100); sr = 44100; }
  const nc = Math.min(2, chs.length), enc = new lamejs.Mp3Encoder(nc, sr, kbps || 192);
  const toI16 = a => { const o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) { const s = Math.max(-1, Math.min(1, a[i])); o[i] = s < 0 ? s * 0x8000 : s * 0x7FFF; } return o; };
  const L = toI16(chs[0]), R = nc > 1 ? toI16(chs[1]) : null, out = [], B = 1152;
  for (let i = 0; i < L.length; i += B) {
    const b = nc > 1 ? enc.encodeBuffer(L.subarray(i, i + B), R.subarray(i, i + B)) : enc.encodeBuffer(L.subarray(i, i + B));
    if (b.length) out.push(new Uint8Array(b));
    if (i % (B * 300) === 0) { if (onProg) onProg(i / L.length); await sleep0(); }
  }
  const e = enc.flush();
  if (e.length) out.push(new Uint8Array(e));
  return new Blob(out, { type: 'audio/mpeg' });
}
async function resample(chs, from, to) {
  const len = Math.ceil(chs[0].length * to / from), oc = new OfflineAudioContext(chs.length, len, to), b = oc.createBuffer(chs.length, chs[0].length, from);
  chs.forEach((c, i) => b.copyToChannel(c, i));
  const s = oc.createBufferSource(); s.buffer = b; s.connect(oc.destination); s.start();
  const r = await oc.startRendering();
  return [...Array(r.numberOfChannels)].map((_, i) => r.getChannelData(i));
}
let actx = null;
const audioCtx = () => actx || (actx = new AudioContext());
async function decodeFile(f) {
  try { return await audioCtx().decodeAudioData(await f.arrayBuffer()); }
  catch (e) { throw new Error('Chrome can\'t read the sound in this file. Try the File Converter page for this one.'); }
}

/* ---------- nav: categories, collapsible groups ---------- */
const LAYOUT = [
  ['OVERVIEW', ['dashboard', 'activity', 'launch']],
  ['GAMING', ['overlay', 'recaps', 'sessions', 'input', 'afk', 'wheel']],
  ['JJS COMPANION', ['jjs', 'combos', 'train']],
  ['MINECRAFT', ['mc', 'ench', 'brew']],
  ['APPS', ['steam', 'achv', 'discord', 'spotify', 'brave']],
  ['CAPTURE', ['capture', 'gallery', 'colors', 'qr']],
  ['IMAGE TOOLS', ['bgremove', 'crop', 'compress', 'split']],
  ['AUDIO', ['sounds', 'atrim', 'aextract']],
  ['CALCULATORS', ['calc', 'algebra', 'units', 'timecalc']],
  ['TEXT & CODE', ['decode', 'code', 'snippets']],
  ['FILES', ['downloads', 'convert', 'sorter', 'renamer', 'cleaner', 'desk']],
  ['WINDOWS', ['windows', 'lock']],
  ['SYSTEM', ['keybinds', 'themes']]
];
const NEWPAGES = [['bgremove', 'Background Remover', 'tlwand'], ['crop', 'Image Cropper', 'tlcrop'], ['compress', 'Image Compressor', 'tlzip'], ['split', 'Image Splitter', 'tlgrid'],
  ['atrim', 'Audio Trimmer', 'tlcut'], ['aextract', 'Audio Extractor', 'tlwave'], ['calc', 'Scientific Calculator', 'tlcalc'], ['algebra', 'Algebra Solver', 'tlsigma'],
  ['units', 'Unit Converter', 'tlruler'], ['timecalc', 'Time Calculator', 'clock'], ['decode', 'Encoder / Decoder', 'tllock'], ['code', 'Code Checker', 'tlcode']];
Object.assign(IC, {
  tlwand: '<path d="m15 4 5 5L9 20H4v-5z"/><path d="M13 6l5 5M19 2v3M22 4h-3M5 4v2M6 5H4"/>',
  tlcrop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  tlzip: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  tlgrid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18"/>',
  tlcut: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  tlwave: '<path d="M2 12h2M6 8v8M10 4v16M14 7v10M18 10v4M22 12h0"/>',
  tlcalc: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v4M8 19h4"/>',
  tlsigma: '<path d="M18 4H6l6 8-6 8h12"/>',
  tlruler: '<path d="M21.3 8.7 15.3 2.7a1 1 0 0 0-1.4 0L2.7 13.9a1 1 0 0 0 0 1.4l6 6a1 1 0 0 0 1.4 0L21.3 10.1a1 1 0 0 0 0-1.4z"/><path d="m7.5 10.5 2 2M10.5 7.5l2 2M13.5 4.5l2 2M4.5 13.5l2 2"/>',
  tllock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  tlcode: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  tlchev: '<path d="m6 9 6 6 6-6"/>'
});
const NL = { edit: false, drag: null, drop: null, ren: null, user: false, hidden: [], names: {}, orig: {}, def: null, rstAt: 0 };
function relayout() {
  const all = {};
  if (!NAV.some(g => g[0] === '_NEW')) NAV.push(['_NEW', NEWPAGES]);
  NAV.forEach(([g, items]) => items.forEach(x => { if (!all[x[0]]) all[x[0]] = { x, g }; }));
  const nn = LAYOUT.map(([g, ids]) => [g, ids.filter(id => all[id]).map(id => { const it = all[id].x; delete all[id]; return it; })]).filter(g => g[1].length || NL.user);   // your own empty categories stay
  for (const id in all) {
    const gname = all[id].g === '_NEW' ? 'TOOLS' : all[id].g;
    let grp = nn.find(g => g[0] === gname);
    if (!grp) { grp = [gname, []]; if (NL.user) nn.push(grp); else nn.splice(nn.length - 2, 0, grp); }
    grp[1].push(all[id].x);
  }
  NAV.length = 0; nn.forEach(g => NAV.push(g));
  NAV.forEach(g => g[1].forEach(x => { if (!(x[0] in NL.orig)) NL.orig[x[0]] = x[1]; x[1] = NL.names[x[0]] || NL.orig[x[0]]; }));   // your own tab names
  ORDER.length = 0; NAV.forEach(g => g[1].forEach(x => { ORDER.push(x[0]); PAGE_NAMES[x[0]] = x[1]; }));
}
let NC = {};
try { NC = JSON.parse(localStorage.getItem('nx_navc') || '{}') || {}; } catch (e) { NC = {}; }
buildNav = function () {
  const nav = $i('nav');
  if (!nav) return;
  nav.innerHTML = '<i id="navInd"></i>' + NAV.map(([g, items]) => {
    const shut = NC[g] && !items.some(x => x[0] === page);
    return `<div class="grp tl-grp${shut ? ' shut' : ''}" data-navg="${esc(g)}" title="Click to ${shut ? 'open' : 'fold'}"><span>${g}</span>${shut ? `<em>${items.length}</em>` : ''}${ic('tlchev')}</div>` +
      (shut ? '' : items.map(([id, name, icon]) => `<button class="nav-i${id === page ? ' on' : ''}" data-nav="${id}">${ic(icon)}<span>${name}</span>${navDot(id)}</button>`).join(''));
  }).join('');
  requestAnimationFrame(moveInd);
};
document.addEventListener('click', e => {
  const g = e.target.closest('[data-navg]');
  if (!g) return;
  NC[g.dataset.navg] = !NC[g.dataset.navg];
  try { localStorage.setItem('nx_navc', JSON.stringify(NC)); } catch (er) { }
  buildNav();
});
const rawGo = go;
go = function (id, push) { rawGo(id, push); if (!document.querySelector(`#nav [data-nav="${page}"]`)) buildNav(); };

/* ---------- speed limits: ~40 fps when focused, 5 fps in the background, no animations when idle ---------- */
const root = document.documentElement;
const isIdle = () => document.hidden || !document.hasFocus();
const setIdle = () => root.classList.toggle('nx-idle', isIdle());
addEventListener('focus', setIdle); addEventListener('blur', setIdle); document.addEventListener('visibilitychange', setIdle); setIdle();
const rawRaf = window.requestAnimationFrame.bind(window), rawCaf = window.cancelAnimationFrame.bind(window);
let rq = [], rqId = 0, rqOn = false, rqLast = 0;
function pump(t) {
  const gap = isIdle() ? 200 : 25;
  if (t - rqLast < gap - 2) { setTimeout(() => rawRaf(pump), gap - (t - rqLast)); return; }
  rqLast = t; rqOn = false;
  const run = rq; rq = [];
  for (const it of run) try { it.cb(t); } catch (er) { console.error(er); }
}
window.requestAnimationFrame = cb => { const id = ++rqId; rq.push({ id, cb }); if (!rqOn) { rqOn = true; rawRaf(pump); } return id; };
window.cancelAnimationFrame = id => { rq = rq.filter(x => x.id !== id); };
const rawRender = render;
let rPend = false, rLast = 0;
render = function (force) {
  if (force || !isIdle()) { rLast = Date.now(); return rawRender(force); }
  if (rPend) return;
  rPend = true;
  setTimeout(() => { rPend = false; rLast = Date.now(); rawRender(false); }, Math.max(0, 1500 - (Date.now() - rLast)));
};
addEventListener('focus', () => rawRender(false));

/* ================================================================== Background remover */
const V = { bgr: 0, crop: 0, cmp: 0, spl: 0, atr: 0, aex: 0 };
const BG = { img: null, name: '', w: 0, h: 0, raw: null, edit: null, strokes: [], hard: 30, shift: 0, feather: 1, mode: 'none', color: '#ffffff', bgImg: null,
  brush: 'off', size: 40, fmt: 'png', trim: false, busy: false, status: '', compare: false, device: '' };
let RM = null;
async function rmbgLoad(st) {
  if (RM) return RM;
  st('Loading the AI model... (first time downloads about 170 MB, then it stays saved)');
  let T = null, lastErr = null;
  for (const u of ['https://cdn.jsdelivr.net/npm/@huggingface/transformers@3', 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3/+esm']) {
    try { T = await import(u); if (T && T.AutoModel) break; } catch (e) { lastErr = e; }
  }
  if (!T || !T.AutoModel) throw new Error('Could not load the AI library: ' + (lastErr ? lastErr.message : '?'));
  T.env.allowLocalModels = false;
  const prog = p => { if (p && p.status === 'progress' && /onnx/.test(p.file || '')) st(`Downloading the AI model... ${Math.round(p.progress || 0)}%`); };
  let device = 'wasm';
  try { if (navigator.gpu && await navigator.gpu.requestAdapter()) device = 'webgpu'; } catch (e) { }
  const load = dev => T.AutoModel.from_pretrained('briaai/RMBG-1.4', { config: { model_type: 'custom' }, device: dev, dtype: 'fp32', progress_callback: prog });
  let model;
  try { model = await load(device); } catch (e) { device = 'wasm'; model = await load('wasm'); }
  const proc = await T.AutoProcessor.from_pretrained('briaai/RMBG-1.4', { config: { do_normalize: true, do_pad: false, do_rescale: true, do_resize: true,
    image_mean: [0.5, 0.5, 0.5], feature_extractor_type: 'ImageFeatureExtractor', image_std: [1, 1, 1], resample: 2, rescale_factor: 0.00392156862745098, size: { width: 1024, height: 1024 } } });
  RM = { T, model, proc, device };
  return RM;
}
const bgStatus = s => { BG.status = s; put('bgStatus', s ? `<span class="spin sm"></span>${esc(s)}` : ''); };
async function bgOpen(files) {
  const f = files.find(x => x.type.startsWith('image/'));
  if (!f) return toast('That is not an image', true);
  if (BG.busy) return;
  BG.busy = true;
  try {
    BG.img = await loadImg(f); BG.name = baseName(f.name); BG.w = BG.img.naturalWidth; BG.h = BG.img.naturalHeight;
    BG.raw = null; BG.edit = null; BG.strokes = []; V.bgr++; refresh();
    const m = await rmbgLoad(bgStatus);
    bgStatus(`Cutting out the background (${m.device === 'webgpu' ? 'graphics card' : 'processor'})...`);
    BG.device = m.device;
    await sleep0();
    const image = await m.T.RawImage.fromURL(BG.img.src);
    const { pixel_values } = await m.proc(image);
    const { output } = await m.model({ input: pixel_values });
    const mask = await m.T.RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(BG.w, BG.h);
    const md = mask.data, ch = mask.channels || 1;
    const raw = document.createElement('canvas'); raw.width = BG.w; raw.height = BG.h;
    const rc = raw.getContext('2d'), id = rc.createImageData(BG.w, BG.h);
    for (let i = 0, j = 0; i < BG.w * BG.h; i++, j += ch) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = md[j]; }
    rc.putImageData(id, 0, 0);
    BG.raw = raw;
    bgLevels();
    bgStatus('');
    sfx('on');
  } catch (e) {
    console.error(e); bgStatus(''); put('bgStatus', `<span class="off-t">${esc(e.message || String(e))}</span>`);
  }
  BG.busy = false;
  bgDraw();
}
// edge hardness + grow/shrink, then the brush strokes on top
function bgLevels() {
  if (!BG.raw) return;
  const w = BG.w, h = BG.h, e = BG.edit || document.createElement('canvas');
  e.width = w; e.height = h;
  const c = e.getContext('2d', { willReadFrequently: true });
  c.clearRect(0, 0, w, h);
  const sh = BG.shift, r = Math.abs(sh) * Math.max(1, Math.round(Math.max(w, h) / 1500));
  c.filter = r ? `blur(${r}px)` : 'none';
  c.drawImage(BG.raw, 0, 0); c.filter = 'none';
  const d = c.getImageData(0, 0, w, h), a = d.data;
  const k = BG.hard / 100;
  let lo = k * 110, hi = 255 - k * 110;
  if (sh > 0) { lo += sh * 22; hi += sh * 22; } else if (sh < 0) { lo += sh * 22; hi += sh * 22; }
  lo = Math.max(0, Math.min(250, lo)); hi = Math.max(lo + 4, Math.min(255, hi));
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.round(Math.max(0, Math.min(1, (i - lo) / (hi - lo))) * 255);
  for (let i = 3; i < a.length; i += 4) a[i] = lut[a[i]];
  c.putImageData(d, 0, 0);
  for (const s of BG.strokes) bgStroke(c, s, 0);
  BG.edit = e;
}
function bgStroke(c, s, from) {
  c.save();
  c.globalCompositeOperation = s.mode === 'erase' ? 'destination-out' : 'source-over';
  c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = s.size;
  c.beginPath();
  const p = s.pts;
  if (p.length === 1 || from >= p.length - 1) { const q = p[p.length - 1]; c.arc(q[0], q[1], s.size / 2, 0, 7); c.fill(); }
  else { c.moveTo(p[Math.max(0, from)][0], p[Math.max(0, from)][1]); for (let i = Math.max(1, from + 1); i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.stroke(); }
  c.restore();
}
function bgCompose(ctx, W, H, forExport) {
  const sc = W / BG.w;
  ctx.clearRect(0, 0, W, H);
  if (BG.compare || !BG.edit) { ctx.drawImage(BG.img, 0, 0, W, H); return; }
  if (BG.mode === 'color') { ctx.fillStyle = BG.color; ctx.fillRect(0, 0, W, H); }
  else if (BG.mode === 'blur') { ctx.filter = `blur(${Math.max(4, 22 * sc)}px)`; ctx.drawImage(BG.img, -20 * sc, -20 * sc, W + 40 * sc, H + 40 * sc); ctx.filter = 'none'; }
  else if (BG.mode === 'image' && BG.bgImg) { const bi = BG.bgImg, s = Math.max(W / bi.naturalWidth, H / bi.naturalHeight); ctx.drawImage(bi, (W - bi.naturalWidth * s) / 2, (H - bi.naturalHeight * s) / 2, bi.naturalWidth * s, bi.naturalHeight * s); }
  const fg = document.createElement('canvas'); fg.width = W; fg.height = H;
  const f = fg.getContext('2d');
  f.drawImage(BG.img, 0, 0, W, H);
  f.globalCompositeOperation = 'destination-in';
  if (BG.feather) f.filter = `blur(${BG.feather * sc}px)`;
  f.drawImage(BG.edit, 0, 0, W, H);
  ctx.drawImage(fg, 0, 0);
}
function bgDraw() {
  const cv = $i('bgCanvas'), box = $i('bgStage');
  if (!cv || !box || !BG.img) return;
  const maxW = box.clientWidth - 2, maxH = Math.max(320, innerHeight - 260);
  const s = Math.min(1, maxW / BG.w, maxH / BG.h), W = Math.max(1, Math.round(BG.w * s)), H = Math.max(1, Math.round(BG.h * s));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  cv._s = s;
  bgCompose(cv.getContext('2d'), W, H);
  cv._v = V.bgr;
  box.classList.toggle('solid', BG.mode !== 'none' && !BG.compare);
  const info = $i('bgInfo');
  if (info) info.textContent = `${BG.w} × ${BG.h}` + (BG.device ? ` · ran on your ${BG.device === 'webgpu' ? 'graphics card' : 'processor'}` : '');
}
let bgDrawQ = false;
const bgDrawSoon = () => { if (bgDrawQ) return; bgDrawQ = true; requestAnimationFrame(() => { bgDrawQ = false; bgDraw(); }); };
function bgPointer() {
  const cv = $i('bgCanvas');
  if (!cv || cv._ptr) return;
  cv._ptr = true;
  let cur = null;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / cv._s, (e.clientY - r.top) / cv._s]; };
  const ring = $i('bgRing');
  cv.addEventListener('pointermove', e => {
    if (ring) { const r = cv.getBoundingClientRect(), d = BG.size * cv._s; ring.style.display = BG.brush === 'off' || !BG.edit ? 'none' : 'block'; ring.style.width = ring.style.height = d + 'px'; ring.style.left = (e.clientX - r.left - d / 2 + cv.offsetLeft) + 'px'; ring.style.top = (e.clientY - r.top - d / 2 + cv.offsetTop) + 'px'; }
    if (!cur) return;
    cur.pts.push(pos(e));
    bgStroke(BG.edit.getContext('2d'), cur, cur.pts.length - 2);
    bgDrawSoon();
  });
  cv.addEventListener('pointerleave', () => { if (ring) ring.style.display = 'none'; });
  cv.addEventListener('pointerdown', e => {
    if (BG.brush === 'off' || !BG.edit) return;
    cv.setPointerCapture(e.pointerId);
    cur = { mode: BG.brush, size: BG.size, pts: [pos(e)] };
    BG.strokes.push(cur);
    bgStroke(BG.edit.getContext('2d'), cur, 0);
    bgDrawSoon();
  });
  const end = () => { cur = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
function bgTrimBox() {
  const c = document.createElement('canvas'); c.width = BG.w; c.height = BG.h;
  const x = c.getContext('2d'); x.filter = BG.feather ? `blur(${BG.feather}px)` : 'none'; x.drawImage(BG.edit, 0, 0);
  const a = x.getImageData(0, 0, BG.w, BG.h).data;
  let x0 = BG.w, y0 = BG.h, x1 = -1, y1 = -1;
  for (let y = 0; y < BG.h; y++) for (let xx = 0; xx < BG.w; xx++) if (a[(y * BG.w + xx) * 4 + 3] > 10) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return [0, 0, BG.w, BG.h];
  const pad = 4;
  return [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(BG.w, x1 + pad + 1) - Math.max(0, x0 - pad), Math.min(BG.h, y1 + pad + 1) - Math.max(0, y0 - pad)];
}
async function bgExport(copy) {
  if (!BG.edit) return;
  const full = document.createElement('canvas'); full.width = BG.w; full.height = BG.h;
  const was = BG.compare; BG.compare = false;
  bgCompose(full.getContext('2d'), BG.w, BG.h, true);
  BG.compare = was;
  let out = full;
  if (BG.trim) { const [x, y, w, h] = bgTrimBox(); out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(full, -x, -y); }
  if (copy) {
    const b = await toBlob(out, 'image/png');
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toast('Copied, paste it anywhere'); } catch (e) { toast('Copy failed: ' + e.message, true); }
    return;
  }
  const type = BG.fmt === 'png' ? 'image/png' : BG.fmt === 'webp' ? 'image/webp' : 'image/jpeg';
  if (type === 'image/jpeg' && BG.mode === 'none') { const j = document.createElement('canvas'); j.width = out.width; j.height = out.height; const jc = j.getContext('2d'); jc.fillStyle = '#fff'; jc.fillRect(0, 0, j.width, j.height); jc.drawImage(out, 0, 0); out = j; }
  saveBlob(await toBlob(out, type, 0.95), BG.name + '_nobg.' + (BG.fmt === 'jpg' ? 'jpg' : BG.fmt));
}
DROP.bg = bgOpen; PASTE.bgremove = bgOpen;
DROP.bgimg = async fs => { try { BG.bgImg = await loadImg(fs[0]); BG.mode = 'image'; bgCtl(); bgDraw(); } catch (e) { toast(e.message, true); } };
const bgCtl = () => put('bgCtl', bgCtlHtml());
const bgCtlHtml = () => `
  <span class="lbl">Edges</span>
  <label class="tl-sl"><span>Hardness</span><input type="range" min="0" max="100" value="${BG.hard}" data-xi="bghard"><b id="bgHardV">${BG.hard}</b></label>
  <label class="tl-sl"><span>Shrink / grow</span><input type="range" min="-4" max="4" value="${BG.shift}" data-xi="bgshift"><b id="bgShiftV">${BG.shift}</b></label>
  <label class="tl-sl"><span>Softness</span><input type="range" min="0" max="12" step="0.5" value="${BG.feather}" data-xi="bgfeather"><b id="bgFeathV">${BG.feather}</b></label>
  <span class="lbl mt">Brush (fix spots by hand)</span>
  <div class="row">${xseg([['off', 'Off'], ['erase', 'Erase'], ['restore', 'Bring back']], BG.brush, 'bgbrush')}</div>
  <label class="tl-sl"><span>Size</span><input type="range" min="4" max="300" value="${BG.size}" data-xi="bgsize"><b id="bgSizeV">${BG.size}</b></label>
  <div class="row">${xb('Undo stroke', 'bgundo', '', 'sm')}${xb('Clear brush', 'bgclearb', '', 'sm')}</div>
  <span class="lbl mt">New background</span>
  <div class="row">${xseg([['none', 'None'], ['color', 'Colour'], ['blur', 'Blur'], ['image', 'Image']], BG.mode, 'bgmode')}</div>
  ${BG.mode === 'color' ? `<div class="row"><input type="color" class="tl-color" value="${BG.color}" data-xi="bgcolor">${['#ffffff', '#000000', '#00ff00', '#0047ff', '#ff2bd6'].map(c => `<button class="tl-sw" style="background:${c}" data-x="bgsw" data-c="${c}"></button>`).join('')}</div>` : ''}
  ${BG.mode === 'image' ? `<div class="row">${xb(BG.bgImg ? 'Change image' : 'Choose image', 'tlpick', 'data-id="bgimg" data-accept="image/*"', 'sm', 'img')}</div>` : ''}
  <span class="lbl mt">Save</span>
  <div class="row">${xseg([['png', 'PNG'], ['webp', 'WebP'], ['jpg', 'JPG']], BG.fmt, 'bgfmt')}</div>
  <div class="set"><span>Crop to the subject</span><button class="sw${BG.trim ? ' on' : ''}" data-x="bgtrim"></button></div>
  <div class="row mt">${xb('Download', 'bgsave', '', 'pri', 'dlico')}${xb('Copy', 'bgcopy', '', '', 'copy')}</div>`;
P.bgremove = {
  key: () => 'bgr' + V.bgr,
  html() {
    return head('Background Remover', 'AI cut-out that runs on your own PC (nothing is uploaded). Fine-tune the edges, brush out or bring back bits, then pick a new background.',
      BG.img ? `<div class="row">${xb('Hold to compare', 'bgnop', 'id="bgCmp"', '', 'eye')}${xb('New image', 'bgnew', '', '', 'plus')}</div>` : '') +
    (BG.img ? `<div class="tl-two"><div class="card tl-stagecard"><div class="tl-stage checker" id="bgStage"><canvas id="bgCanvas"></canvas><i id="bgRing" class="tl-ring"></i></div>
        <div class="row" style="justify-content:space-between;margin-top:8px"><span class="dim" style="font-size:12px" id="bgInfo"></span><span id="bgStatus" class="tl-status"></span></div></div>
      <div class="card tl-side" id="bgCtl">${bgCtlHtml()}</div></div>`
    : `${dropZone('bg', 'Drop a photo', 'image/*', false, ' · or paste one with Ctrl+V')}<div id="bgStatus" class="tl-status mt"></div>
      <div class="card mt"><ul class="help"><li>Works on people, pets, products, cars, logos, game screenshots.</li><li>The AI model (BRIA RMBG-1.4) downloads once (~170 MB) and is then saved in the hub, so later cut-outs start instantly and work offline.</li><li>Uses your graphics card when Chrome allows it, otherwise the processor.</li></ul></div>`);
  },
  tick() {
    const cv = $i('bgCanvas');
    if (cv && cv._v !== V.bgr) bgDraw();
    bgPointer();
    const b = $i('bgCmp');
    if (b && !b._w) {
      b._w = true;
      const on = v => () => { BG.compare = v; bgDraw(); };
      b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointerleave', on(false));
    }
    if (BG.status && !($i('bgStatus') || {}).innerHTML) bgStatus(BG.status);
  }
};
addEventListener('resize', () => { if (page === 'bgremove') bgDraw(); });
let bgLvlT = 0;
const bgLvlSoon = () => { clearTimeout(bgLvlT); bgLvlT = setTimeout(() => { bgLevels(); bgDraw(); }, 60); };
X.bghard = t => { BG.hard = +t.value; put('bgHardV', BG.hard); bgLvlSoon(); };
X.bgshift = t => { BG.shift = +t.value; put('bgShiftV', BG.shift); bgLvlSoon(); };
X.bgfeather = t => { BG.feather = +t.value; put('bgFeathV', BG.feather); bgDrawSoon(); };
X.bgsize = t => { BG.size = +t.value; put('bgSizeV', BG.size); };
X.bgbrush = t => { BG.brush = t.dataset.v; bgCtl(); };
X.bgundo = () => { BG.strokes.pop(); bgLevels(); bgDraw(); };
X.bgclearb = () => { BG.strokes = []; bgLevels(); bgDraw(); };
X.bgmode = t => { BG.mode = t.dataset.v; bgCtl(); bgDraw(); if (BG.mode === 'image' && !BG.bgImg) X.tlpick({ dataset: { id: 'bgimg', accept: 'image/*' } }); };
X.bgcolor = t => { BG.color = t.value; bgDrawSoon(); };
X.bgsw = t => { BG.color = t.dataset.c; bgCtl(); bgDraw(); };
X.bgfmt = t => { BG.fmt = t.dataset.v; bgCtl(); };
X.bgtrim = () => { BG.trim = !BG.trim; bgCtl(); };
X.bgsave = () => bgExport(false);
X.bgcopy = () => bgExport(true);
X.bgnop = () => { };
X.bgnew = () => { BG.img = null; BG.raw = BG.edit = null; BG.strokes = []; BG.status = ''; V.bgr++; refresh(); };

/* ================================================================== Image cropper */
const CR = { img: null, name: '', work: null, rot: 0, fx: false, fy: false, x: 0, y: 0, w: 0, h: 0, ar: 0, fmt: 'png', q: 92, outW: 0 };
function crWork() {
  const im = CR.img, r = CR.rot % 360, sw = r % 180 ? im.naturalHeight : im.naturalWidth, sh = r % 180 ? im.naturalWidth : im.naturalHeight;
  const c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const x = c.getContext('2d');
  x.translate(sw / 2, sh / 2); x.rotate(r * Math.PI / 180); x.scale(CR.fx ? -1 : 1, CR.fy ? -1 : 1);
  x.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight / 2);
  CR.work = c;
  CR.x = 0; CR.y = 0; CR.w = sw; CR.h = sh;
  if (CR.ar) crApplyAr();
}
function crApplyAr() {
  const W = CR.work.width, H = CR.work.height;
  let w = W, h = w / CR.ar;
  if (h > H) { h = H; w = h * CR.ar; }
  CR.w = Math.round(w); CR.h = Math.round(h); CR.x = Math.round((W - w) / 2); CR.y = Math.round((H - h) / 2);
}
async function crOpen(fs) {
  const f = fs.find(x => x.type.startsWith('image/'));
  if (!f) return toast('That is not an image', true);
  try { CR.img = await loadImg(f); } catch (e) { return toast(e.message, true); }
  CR.name = baseName(f.name); CR.rot = 0; CR.fx = CR.fy = false;
  crWork(); V.crop++; refresh();
}
DROP.crop = crOpen; PASTE.crop = crOpen;
function crDraw() {
  const cv = $i('crCanvas'), st = $i('crStage');
  if (!cv || !st || !CR.work) return;
  const W = CR.work.width, H = CR.work.height, s = Math.min(1, (st.clientWidth - 2) / W, Math.max(300, innerHeight - 270) / H);
  const dw = Math.round(W * s), dh = Math.round(H * s);
  if (cv.width !== dw || cv.height !== dh) { cv.width = dw; cv.height = dh; }
  cv.style.width = dw + 'px'; cv.style.height = dh + 'px';
  cv.getContext('2d').drawImage(CR.work, 0, 0, dw, dh);
  cv._s = s; cv._v = V.crop;
  crBox();
}
function crBox() {
  const cv = $i('crCanvas'), b = $i('crBox');
  if (!cv || !b) return;
  const s = cv._s || 1;
  b.style.left = (cv.offsetLeft + CR.x * s) + 'px'; b.style.top = (cv.offsetTop + CR.y * s) + 'px';
  b.style.width = (CR.w * s) + 'px'; b.style.height = (CR.h * s) + 'px';
  for (const k of ['x', 'y', 'w', 'h']) { const i = $i('crIn' + k); if (i && i !== document.activeElement) i.value = Math.round(CR[k]); }
  put('crSize', `${Math.round(CR.w)} × ${Math.round(CR.h)} px`);
}
function crPointer() {
  const b = $i('crBox');
  if (!b || b._ptr) return;
  b._ptr = true;
  let drag = null;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); b.setPointerCapture(e.pointerId);
    drag = { h: e.target.dataset.h || 'move', sx: e.clientX, sy: e.clientY, o: { x: CR.x, y: CR.y, w: CR.w, h: CR.h } };
  });
  b.addEventListener('pointermove', e => {
    if (!drag) return;
    const s = $i('crCanvas')._s || 1, W = CR.work.width, H = CR.work.height;
    const dx = (e.clientX - drag.sx) / s, dy = (e.clientY - drag.sy) / s, o = drag.o, hd = drag.h;
    let { x, y, w, h } = o;
    if (hd === 'move') { x = Math.max(0, Math.min(W - w, o.x + dx)); y = Math.max(0, Math.min(H - h, o.y + dy)); }
    else {
      if (hd.includes('e')) w = Math.max(8, Math.min(W - o.x, o.w + dx));
      if (hd.includes('s')) h = Math.max(8, Math.min(H - o.y, o.h + dy));
      if (hd.includes('w')) { x = Math.max(0, Math.min(o.x + o.w - 8, o.x + dx)); w = o.x + o.w - x; }
      if (hd.includes('n')) { y = Math.max(0, Math.min(o.y + o.h - 8, o.y + dy)); h = o.y + o.h - y; }
      if (CR.ar) {
        if (hd === 'n' || hd === 's') w = h * CR.ar; else h = w / CR.ar;
        if (hd.includes('w')) x = o.x + o.w - w;
        if (hd.includes('n')) y = o.y + o.h - h;
        if (x < 0 || y < 0 || x + w > W || y + h > H) return;
      }
    }
    CR.x = x; CR.y = y; CR.w = w; CR.h = h;
    crBox();
  });
  const end = () => { drag = null; };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}
P.crop = {
  key: () => 'crop' + V.crop,
  html() {
    const ars = [[0, 'Free'], [1, '1:1'], [4 / 3, '4:3'], [3 / 4, '3:4'], [16 / 9, '16:9'], [9 / 16, '9:16'], [3 / 2, '3:2'], [4 / 5, '4:5'], [21 / 9, '21:9']];
    return head('Image Cropper', 'Crop, rotate and flip pictures. Drag the box or its corners, or type exact numbers.', CR.img ? xb('New image', 'crnew', '', '', 'plus') : '') +
    (CR.img ? `<div class="tl-two"><div class="card tl-stagecard"><div class="tl-stage dark" id="crStage"><canvas id="crCanvas"></canvas>
        <div class="tl-crop" id="crBox">${['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(h => `<i data-h="${h}" class="h-${h}"></i>`).join('')}<span class="tl-thirds"></span></div></div>
        <div class="row" style="justify-content:space-between;margin-top:8px"><b id="crSize" class="acc"></b><span class="dim" style="font-size:12px">${CR.work.width} × ${CR.work.height} original</span></div></div>
      <div class="card tl-side"><span class="lbl">Shape</span><div class="tl-chips">${ars.map(([v, l]) => `<button class="${Math.abs(CR.ar - v) < .001 ? 'on' : ''}" data-x="crar" data-v="${v}">${l}</button>`).join('')}</div>
        <span class="lbl mt">Exact (pixels)</span><div class="grid g2" style="gap:6px">${['x', 'y', 'w', 'h'].map(k => `<label class="tl-num"><span>${k === 'w' ? 'Width' : k === 'h' ? 'Height' : k.toUpperCase()}</span><input class="inp" type="number" id="crIn${k}" data-xi="crin" data-k="${k}"></label>`).join('')}</div>
        <span class="lbl mt">Turn</span><div class="row">${xb('⟲ 90°', 'crrot', 'data-d="270"', 'sm')}${xb('⟳ 90°', 'crrot', 'data-d="90"', 'sm')}${xb('⇋ Flip', 'crflip', 'data-d="x"', 'sm')}${xb('⇵ Flip', 'crflip', 'data-d="y"', 'sm')}</div>
        <span class="lbl mt">Save</span><div class="row">${xseg([['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WebP']], CR.fmt, 'crfmt')}</div>
        <label class="tl-num mt"><span>Resize width (0 = keep)</span><input class="inp" type="number" min="0" value="${CR.outW}" data-xi="crow"></label>
        <div class="row mt">${xb('Download', 'crsave', '', 'pri', 'dlico')}${xb('Copy', 'crcopy', '', '', 'copy')}${xb('Reset', 'crreset', '', '')}</div></div></div>`
    : dropZone('crop', 'Drop a picture to crop', 'image/*', false, ' · or paste with Ctrl+V'));
  },
  tick() { const cv = $i('crCanvas'); if (cv && cv._v !== V.crop) crDraw(); crPointer(); }
};
addEventListener('resize', () => { if (page === 'crop') crDraw(); });
async function crOut() {
  let w = Math.round(CR.w), h = Math.round(CR.h), ow = CR.outW > 0 ? CR.outW : w, oh = Math.round(h * ow / w);
  const c = document.createElement('canvas'); c.width = ow; c.height = oh;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  if (CR.fmt === 'jpg') { x.fillStyle = '#fff'; x.fillRect(0, 0, ow, oh); }
  x.drawImage(CR.work, Math.round(CR.x), Math.round(CR.y), w, h, 0, 0, ow, oh);
  return c;
}
X.crar = t => { CR.ar = +t.dataset.v; if (CR.ar) crApplyAr(); document.querySelectorAll('[data-x=crar]').forEach(b => b.classList.toggle('on', b === t)); crBox(); };
X.crin = t => { const v = +t.value, k = t.dataset.k, W = CR.work.width, H = CR.work.height; if (!(v >= 0)) return; CR[k] = v; if (CR.ar && k === 'w') CR.h = v / CR.ar; if (CR.ar && k === 'h') CR.w = v * CR.ar; CR.w = Math.min(CR.w, W - CR.x); CR.h = Math.min(CR.h, H - CR.y); crBox(); };
X.crrot = t => { CR.rot = (CR.rot + +t.dataset.d) % 360; crWork(); crDraw(); };
X.crflip = t => { if ((t.dataset.d === 'x') !== (CR.rot % 180 !== 0)) CR.fx = !CR.fx; else CR.fy = !CR.fy; crWork(); crDraw(); };
X.crfmt = t => { CR.fmt = t.dataset.v; document.querySelectorAll('[data-x=crfmt]').forEach(b => b.classList.toggle('on', b === t)); };
X.crow = t => { CR.outW = Math.max(0, +t.value || 0); };
X.crreset = () => { CR.rot = 0; CR.fx = CR.fy = false; CR.ar = 0; crWork(); V.crop++; refresh(); };
X.crsave = async () => { const c = await crOut(); saveBlob(await toBlob(c, CR.fmt === 'png' ? 'image/png' : CR.fmt === 'webp' ? 'image/webp' : 'image/jpeg', CR.q / 100), CR.name + '_crop.' + CR.fmt); };
X.crcopy = async () => { const c = await crOut(); try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await toBlob(c, 'image/png') })]); toast('Copied'); } catch (e) { toast('Copy failed', true); } };
X.crnew = () => { CR.img = CR.work = null; V.crop++; refresh(); };

/* ================================================================== Image compressor */
const CM = { items: [], fmt: 'jpg', q: 80, max: 0, target: 0, busy: false, run: 0 };
DROP.cmp = fs => { const imgs = fs.filter(f => f.type.startsWith('image/')); if (!imgs.length) return toast('No pictures in that', true); imgs.forEach(f => CM.items.push({ id: Math.random().toString(36).slice(2), file: f, name: f.name, orig: f.size })); cmRun(); };
PASTE.compress = DROP.cmp;
const cmType = (it) => CM.fmt === 'same' ? (/png/.test(it.file.type) ? 'image/png' : /webp/.test(it.file.type) ? 'image/webp' : 'image/jpeg') : CM.fmt === 'png' ? 'image/png' : CM.fmt === 'webp' ? 'image/webp' : 'image/jpeg';
async function cmOne(it, run) {
  const im = await loadImg(it.file);
  let w = im.naturalWidth, h = im.naturalHeight;
  if (CM.max > 0 && Math.max(w, h) > CM.max) { const s = CM.max / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  const type = cmType(it);
  if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
  x.drawImage(im, 0, 0, w, h);
  let blob;
  if (CM.target > 0 && type !== 'image/png') {
    let lo = 0.05, hi = 0.95, best = null;
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, b = await toBlob(c, type, m); if (b.size <= CM.target * 1024) { best = b; lo = m; } else hi = m; if (run !== CM.run) return; }
    blob = best || await toBlob(c, type, 0.05);
  } else blob = await toBlob(c, type, CM.q / 100);
  if (run !== CM.run) return;
  if (it.url) URL.revokeObjectURL(it.url);
  Object.assign(it, { blob, size: blob.size, w, h, ow: im.naturalWidth, oh: im.naturalHeight, url: URL.createObjectURL(blob), ext: type.split('/')[1].replace('jpeg', 'jpg') });
}
async function cmRun() {
  const run = ++CM.run;
  CM.busy = true; cmList();
  for (const it of CM.items) { if (run !== CM.run) return; it.busy = true; cmList(); try { await cmOne(it, run); it.err = ''; } catch (e) { it.err = e.message; } it.busy = false; cmList(); }
  CM.busy = false; cmList();
}
let cmT = 0;
const cmRunSoon = () => { clearTimeout(cmT); cmT = setTimeout(cmRun, 350); };
function cmList() {
  const tot = CM.items.reduce((a, i) => a + i.orig, 0), out = CM.items.reduce((a, i) => a + (i.size || 0), 0);
  put('cmSum', CM.items.length ? `<b>${fmtSize(tot)}</b> → <b class="acc">${fmtSize(out)}</b> ${out && tot ? `<span class="${out < tot ? 'ok-t' : 'warn-t'}">(${out < tot ? '-' : '+'}${Math.abs(Math.round((1 - out / tot) * 100))}%)</span>` : ''}` : '');
  put('cmList', CM.items.map(it => `<div class="tl-row">${it.url ? `<img src="${it.url}" alt="">` : '<i class="tl-ph"></i>'}<div class="grow"><b>${esc(it.name)}</b>
    <span>${it.err ? `<em class="off-t">${esc(it.err)}</em>` : it.busy ? 'Compressing...' : it.size ? `${fmtSize(it.orig)} → <b class="${it.size < it.orig ? 'ok-t' : 'warn-t'}">${fmtSize(it.size)}</b> · ${it.w}×${it.h}${it.w !== it.ow ? ` (was ${it.ow}×${it.oh})` : ''}` : ''}</span></div>
    ${it.size ? xb('', 'cmdl', `data-id="${it.id}" title="Download"`, 'sm', 'dlico') : ''}${xb('', 'cmrm', `data-id="${it.id}" title="Remove"`, 'sm bad', 'x')}</div>`).join(''));
  const b = $i('cmAll'); if (b) b.disabled = !CM.items.some(i => i.size);
}
P.compress = {
  key: () => 'cmp' + V.cmp,
  html() {
    return head('Image Compressor', 'Make pictures much smaller to send or upload. Nothing leaves your PC. Metadata (camera, GPS) is removed too.') +
    `<div class="tl-two"><div><div class="card">${dropZone('cmp', 'Drop pictures', 'image/*', true, ' · as many as you like')}
        <div class="row mt" style="justify-content:space-between"><span id="cmSum"></span><div class="row">${xb('Download all (.zip)', 'cmall', 'id="cmAll"', 'pri', 'dlico')}${xb('Clear', 'cmclear', '', '', 'trash')}</div></div>
        <div id="cmList" class="tl-list mt"></div></div></div>
      <div class="card tl-side"><span class="lbl">Format</span><div class="row">${xseg([['jpg', 'JPG'], ['webp', 'WebP'], ['png', 'PNG'], ['same', 'Same']], CM.fmt, 'cmfmt')}</div>
        <label class="tl-sl mt"><span>Quality</span><input type="range" min="10" max="100" value="${CM.q}" data-xi="cmq"><b id="cmQV">${CM.q}</b></label>
        <label class="tl-num"><span>Max width/height in px (0 = keep)</span><input class="inp" type="number" min="0" value="${CM.max}" data-xi="cmmax"></label>
        <div class="tl-chips">${[[0, 'Keep'], [3840, '4K'], [1920, '1080p'], [1280, '720p'], [800, 'Small']].map(([v, l]) => `<button class="${CM.max === v ? 'on' : ''}" data-x="cmmaxp" data-v="${v}">${l}</button>`).join('')}</div>
        <label class="tl-num mt"><span>Aim for a file size in KB (0 = off)</span><input class="inp" type="number" min="0" value="${CM.target}" data-xi="cmtgt"></label>
        <div class="tl-chips">${[[0, 'Off'], [100, '100 KB'], [500, '500 KB'], [1000, '1 MB'], [8000, 'Discord 8 MB']].map(([v, l]) => `<button class="${CM.target === v ? 'on' : ''}" data-x="cmtgtp" data-v="${v}">${l}</button>`).join('')}</div>
        <p class="dim" style="font-size:12px;margin:12px 0 0">WebP is usually the smallest. PNG keeps transparency but only shrinks by resizing.</p></div></div>`;
  },
  tick() { const l = $i('cmList'); if (l && l._v !== V.cmp) { l._v = V.cmp; cmList(); } }
};
X.cmfmt = t => { CM.fmt = t.dataset.v; document.querySelectorAll('[data-x=cmfmt]').forEach(b => b.classList.toggle('on', b === t)); cmRunSoon(); };
X.cmq = t => { CM.q = +t.value; put('cmQV', CM.q); cmRunSoon(); };
X.cmmax = t => { CM.max = Math.max(0, +t.value || 0); cmRunSoon(); };
X.cmmaxp = t => { CM.max = +t.dataset.v; V.cmp++; refresh(); cmRunSoon(); };
X.cmtgt = t => { CM.target = Math.max(0, +t.value || 0); cmRunSoon(); };
X.cmtgtp = t => { CM.target = +t.dataset.v; V.cmp++; refresh(); cmRunSoon(); };
X.cmdl = t => { const it = CM.items.find(i => i.id === t.dataset.id); if (it && it.blob) saveBlob(it.blob, baseName(it.name) + '_small.' + it.ext); };
X.cmrm = t => { CM.items = CM.items.filter(i => i.id !== t.dataset.id); cmList(); };
X.cmclear = () => { CM.items = []; CM.run++; cmList(); };
X.cmall = async () => { const fs = CM.items.filter(i => i.blob); if (!fs.length) return; const used = {}; saveBlob(await makeZip(fs.map(i => { let n = baseName(i.name) + '.' + i.ext; while (used[n]) n = baseName(i.name) + '_' + (++used[n]) + '.' + i.ext; used[n] = 1; return { name: n, blob: i.blob }; })), 'compressed_images.zip'); };

/* ================================================================== Image splitter */
const SP = { img: null, name: '', mode: 'grid', rows: 3, cols: 3, tw: 512, th: 512, fmt: 'png' };
DROP.spl = async fs => { const f = fs.find(x => x.type.startsWith('image/')); if (!f) return toast('That is not an image', true); try { SP.img = await loadImg(f); } catch (e) { return toast(e.message, true); } SP.name = baseName(f.name); V.spl++; refresh(); };
PASTE.split = DROP.spl;
function spRects() {
  const W = SP.img.naturalWidth, H = SP.img.naturalHeight, out = [];
  if (SP.mode === 'grid') {
    for (let r = 0; r < SP.rows; r++) for (let c = 0; c < SP.cols; c++) {
      const x0 = Math.round(c * W / SP.cols), x1 = Math.round((c + 1) * W / SP.cols), y0 = Math.round(r * H / SP.rows), y1 = Math.round((r + 1) * H / SP.rows);
      out.push([x0, y0, x1 - x0, y1 - y0, r, c]);
    }
  } else {
    for (let y = 0, r = 0; y < H; y += SP.th, r++) for (let x = 0, c = 0; x < W; x += SP.tw, c++) out.push([x, y, Math.min(SP.tw, W - x), Math.min(SP.th, H - y), r, c]);
  }
  return out;
}
function spDraw() {
  const cv = $i('spCanvas'), st = $i('spStage');
  if (!cv || !st || !SP.img) return;
  const W = SP.img.naturalWidth, H = SP.img.naturalHeight, s = Math.min(1, (st.clientWidth - 2) / W, Math.max(300, innerHeight - 280) / H);
  cv.width = Math.round(W * s); cv.height = Math.round(H * s);
  const x = cv.getContext('2d');
  x.drawImage(SP.img, 0, 0, cv.width, cv.height);
  const rs = spRects();
  x.strokeStyle = getComputedStyle(document.body).getPropertyValue('--accent') || '#0ff'; x.lineWidth = 2; x.font = '600 13px sans-serif';
  rs.forEach((r, i) => {
    x.strokeRect(r[0] * s + 1, r[1] * s + 1, r[2] * s - 2, r[3] * s - 2);
    x.fillStyle = '#000a'; x.fillRect(r[0] * s + 4, r[1] * s + 4, 26, 18); x.fillStyle = '#fff'; x.fillText(i + 1, r[0] * s + 8, r[1] * s + 17);
  });
  cv._v = V.spl;
  put('spInfo', `${rs.length} pieces · ${W} × ${H} px`);
}
async function spTiles() {
  return Promise.all(spRects().map(async (r, i) => {
    const c = document.createElement('canvas'); c.width = r[2]; c.height = r[3];
    const x = c.getContext('2d');
    if (SP.fmt === 'jpg') { x.fillStyle = '#fff'; x.fillRect(0, 0, r[2], r[3]); }
    x.drawImage(SP.img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
    return { name: `${SP.name}_${String(i + 1).padStart(2, '0')}_r${r[4] + 1}c${r[5] + 1}.${SP.fmt}`, blob: await toBlob(c, SP.fmt === 'png' ? 'image/png' : SP.fmt === 'webp' ? 'image/webp' : 'image/jpeg', 0.95) };
  }));
}
P.split = {
  key: () => 'spl' + V.spl,
  html() {
    return head('Image Splitter', 'Cut one picture into a grid of pieces: Instagram grids and carousels, sprite sheets, big maps.', SP.img ? xb('New image', 'spnew', '', '', 'plus') : '') +
    (SP.img ? `<div class="tl-two"><div class="card tl-stagecard"><div class="tl-stage dark" id="spStage"><canvas id="spCanvas"></canvas></div><div class="dim mt" style="font-size:12px" id="spInfo"></div></div>
      <div class="card tl-side"><span class="lbl">Split by</span><div class="row">${xseg([['grid', 'Rows × columns'], ['size', 'Piece size']], SP.mode, 'spmode')}</div>
        ${SP.mode === 'grid' ? `<div class="grid g2 mt" style="gap:6px"><label class="tl-num"><span>Rows</span><input class="inp" type="number" min="1" max="50" value="${SP.rows}" data-xi="spn" data-k="rows"></label><label class="tl-num"><span>Columns</span><input class="inp" type="number" min="1" max="50" value="${SP.cols}" data-xi="spn" data-k="cols"></label></div>
          <div class="tl-chips">${[[1, 2, '1×2'], [1, 3, 'Carousel 1×3'], [2, 2, '2×2'], [3, 3, 'Grid 3×3'], [4, 4, '4×4']].map(([r, c, l]) => `<button class="${SP.rows === r && SP.cols === c ? 'on' : ''}" data-x="spp" data-r="${r}" data-c="${c}">${l}</button>`).join('')}</div>`
        : `<div class="grid g2 mt" style="gap:6px"><label class="tl-num"><span>Width px</span><input class="inp" type="number" min="8" value="${SP.tw}" data-xi="spn" data-k="tw"></label><label class="tl-num"><span>Height px</span><input class="inp" type="number" min="8" value="${SP.th}" data-xi="spn" data-k="th"></label></div>
          <div class="tl-chips">${[16, 32, 64, 128, 256, 512].map(v => `<button class="${SP.tw === v && SP.th === v ? 'on' : ''}" data-x="sps" data-v="${v}">${v}</button>`).join('')}</div>`}
        <span class="lbl mt">Save as</span><div class="row">${xseg([['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WebP']], SP.fmt, 'spfmt')}</div>
        <div class="row mt">${xb('Download all (.zip)', 'spzip', '', 'pri', 'dlico')}</div></div></div>`
    : dropZone('spl', 'Drop a picture to split', 'image/*', false, ' · or paste with Ctrl+V'));
  },
  tick() { const cv = $i('spCanvas'); if (cv && cv._v !== V.spl) spDraw(); }
};
addEventListener('resize', () => { if (page === 'split') spDraw(); });
X.spmode = t => { SP.mode = t.dataset.v; V.spl++; refresh(); };
X.spn = t => { const v = Math.max(1, Math.min(t.dataset.k.length === 2 ? 99999 : 50, parseInt(t.value) || 1)); SP[t.dataset.k] = v; spDraw(); };
X.spp = t => { SP.rows = +t.dataset.r; SP.cols = +t.dataset.c; V.spl++; refresh(); };
X.sps = t => { SP.tw = SP.th = +t.dataset.v; V.spl++; refresh(); };
X.spfmt = t => { SP.fmt = t.dataset.v; document.querySelectorAll('[data-x=spfmt]').forEach(b => b.classList.toggle('on', b === t)); };
X.spzip = async () => { const ts = await spTiles(); if (ts.length > 2000) return toast('Too many pieces', true); saveBlob(await makeZip(ts), SP.name + '_pieces.zip'); };
X.spnew = () => { SP.img = null; V.spl++; refresh(); };

/* ================================================================== Audio trimmer */
const AT = { buf: null, name: '', a: 0, b: 0, fin: 0, fout: 0, gain: 0, norm: false, fmt: 'mp3', kbps: 192, src: null, t0: 0, off: 0, peaks: null, pw: 0, busy: false };
const fmtT = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(2).padStart(5, '0')}`; };
const parseT = v => { const p = String(v).trim().split(':').map(Number); if (p.some(isNaN)) return NaN; return p.reduce((a, x) => a * 60 + x, 0); };
async function atOpen(fs) {
  const f = fs[0];
  if (!f) return;
  put('atStatus', '<span class="spin sm"></span> Reading the sound...');
  try { AT.buf = await decodeFile(f); } catch (e) { put('atStatus', `<span class="off-t">${esc(e.message)}</span>`); return; }
  AT.name = baseName(f.name); AT.a = 0; AT.b = AT.buf.duration; AT.peaks = null; atStop();
  V.atr++; refresh();
}
DROP.atr = atOpen;
function atPeaks(W) {
  if (AT.peaks && AT.pw === W) return AT.peaks;
  const d = AT.buf.getChannelData(0), d2 = AT.buf.numberOfChannels > 1 ? AT.buf.getChannelData(1) : null, step = d.length / W, out = new Float32Array(W * 2);
  for (let x = 0; x < W; x++) {
    let mn = 1, mx = -1;
    const s0 = Math.floor(x * step), s1 = Math.min(d.length, Math.floor((x + 1) * step)), inc = Math.max(1, Math.floor((s1 - s0) / 400));
    for (let i = s0; i < s1; i += inc) { const v = d2 ? (d[i] + d2[i]) / 2 : d[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    out[x * 2] = mn; out[x * 2 + 1] = mx;
  }
  AT.peaks = out; AT.pw = W;
  return out;
}
function atDraw() {
  const cv = $i('atCanvas');
  if (!cv || !AT.buf) return;
  const W = cv.clientWidth, H = 180, dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const css = getComputedStyle(document.body), acc = css.getPropertyValue('--accent').trim() || '#0ff', dim = css.getPropertyValue('--dim').trim() || '#888';
  const D = AT.buf.duration, xa = AT.a / D * W, xb2 = AT.b / D * W, pk = atPeaks(Math.max(1, Math.floor(W)));
  x.clearRect(0, 0, W, H);
  x.fillStyle = 'rgba(127,127,127,.08)'; x.fillRect(0, 0, W, H);
  x.fillStyle = acc + '22'; x.fillRect(xa, 0, xb2 - xa, H);
  for (let i = 0; i < pk.length / 2; i++) {
    const inSel = i >= xa && i <= xb2;
    x.fillStyle = inSel ? acc : dim;
    x.globalAlpha = inSel ? 0.95 : 0.35;
    const y0 = H / 2 - pk[i * 2 + 1] * H / 2 * 0.95, y1 = H / 2 - pk[i * 2] * H / 2 * 0.95;
    x.fillRect(i, y0, 1, Math.max(1, y1 - y0));
  }
  x.globalAlpha = 1;
  x.fillStyle = acc;
  for (const hx of [xa, xb2]) { x.fillRect(hx - 1, 0, 2, H); x.fillRect(hx - 6, 0, 12, 10); x.fillRect(hx - 6, H - 10, 12, 10); }
  if (AT.src) { const px = atNow() / D * W; x.fillStyle = '#fff'; x.fillRect(px - 1, 0, 2, H); }
  cv._v = V.atr;
  for (const [id, v] of [['atA', AT.a], ['atB', AT.b]]) { const i = $i(id); if (i && i !== document.activeElement) i.value = fmtT(v); }
  put('atLen', `${fmtT(AT.b - AT.a)} selected of ${fmtT(D)}`);
}
const atNow = () => AT.src ? Math.min(AT.b, AT.off + audioCtx().currentTime - AT.t0) : AT.a;
function atPointer() {
  const cv = $i('atCanvas');
  if (!cv || cv._ptr) return;
  cv._ptr = true;
  let drag = null;
  const tAt = e => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(AT.buf.duration, (e.clientX - r.left) / r.width * AT.buf.duration)); };
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, D = AT.buf.duration, xa = AT.a / D * r.width, xb2 = AT.b / D * r.width, t = tAt(e);
    if (Math.abs(px - xa) < 10) drag = 'a'; else if (Math.abs(px - xb2) < 10) drag = 'b';
    else { drag = 'new'; AT._s = t; AT.a = AT.b = t; }
    atDraw();
  });
  cv.addEventListener('pointermove', e => {
    const r = cv.getBoundingClientRect(), D = AT.buf.duration, px = e.clientX - r.left;
    cv.style.cursor = Math.abs(px - AT.a / D * r.width) < 10 || Math.abs(px - AT.b / D * r.width) < 10 ? 'ew-resize' : 'crosshair';
    if (!drag) return;
    const t = tAt(e);
    if (drag === 'a') AT.a = Math.min(t, AT.b - 0.01); else if (drag === 'b') AT.b = Math.max(t, AT.a + 0.01); else { AT.a = Math.min(AT._s, t); AT.b = Math.max(AT._s, t); }
    atDraw();
  });
  const end = () => { if (drag === 'new' && AT.b - AT.a < 0.02) { AT.a = 0; AT.b = AT.buf.duration; } drag = null; atDraw(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
function atStop() { if (AT.src) { try { AT.src.onended = null; AT.src.stop(); } catch (e) { } AT.src = null; } put('atPlayB', `${ic('play')}Play selection`); atDraw(); }
function atPlay() {
  if (AT.src) return atStop();
  const ac = audioCtx(); ac.resume();
  const s = ac.createBufferSource(), g = ac.createGain(), len = AT.b - AT.a, vol = Math.pow(10, AT.gain / 20) * (AT.norm ? atNormK() : 1);
  s.buffer = AT.buf; s.connect(g); g.connect(ac.destination);
  const now = ac.currentTime;
  g.gain.setValueAtTime(AT.fin ? 0 : vol, now);
  if (AT.fin) g.gain.linearRampToValueAtTime(vol, now + Math.min(AT.fin, len));
  if (AT.fout) { g.gain.setValueAtTime(vol, now + Math.max(0, len - AT.fout)); g.gain.linearRampToValueAtTime(0, now + len); }
  s.start(now, AT.a, len);
  AT.src = s; AT.t0 = now; AT.off = AT.a;
  s.onended = () => { AT.src = null; put('atPlayB', `${ic('play')}Play selection`); atDraw(); };
  put('atPlayB', `${ic('x')}Stop`);
  const loop = () => { if (!AT.src) return; atDraw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
function atNormK() {
  const sr = AT.buf.sampleRate, i0 = Math.floor(AT.a * sr), i1 = Math.floor(AT.b * sr);
  let pk = 0;
  for (let c = 0; c < AT.buf.numberOfChannels; c++) { const d = AT.buf.getChannelData(c); for (let i = i0; i < i1; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; } }
  return pk > 0 ? 0.98 / pk : 1;
}
function atRender() {
  const sr = AT.buf.sampleRate, i0 = Math.floor(AT.a * sr), i1 = Math.floor(AT.b * sr), n = i1 - i0;
  const vol = Math.pow(10, AT.gain / 20) * (AT.norm ? atNormK() : 1), fi = Math.floor(AT.fin * sr), fo = Math.floor(AT.fout * sr);
  const chs = [];
  for (let c = 0; c < AT.buf.numberOfChannels; c++) {
    const d = AT.buf.getChannelData(c).slice(i0, i1);
    for (let i = 0; i < n; i++) { let g = vol; if (fi && i < fi) g *= i / fi; if (fo && i > n - fo) g *= (n - i) / fo; d[i] *= g; }
    chs.push(d);
  }
  return chs;
}
async function atExport(toBoard) {
  if (AT.busy) return;
  AT.busy = true;
  try {
    put('atStatus', '<span class="spin sm"></span> Saving...');
    const chs = atRender(), mp3 = toBoard || AT.fmt === 'mp3';
    const blob = mp3 ? await mp3Enc(chs, AT.buf.sampleRate, AT.kbps, p => put('atStatus', `<span class="spin sm"></span> Making MP3... ${Math.round(p * 100)}%`)) : wavEnc(chs, AT.buf.sampleRate);
    const name = AT.name + '_cut.' + (mp3 ? 'mp3' : 'wav');
    if (toBoard) {
      const r = await fetch('/api/sounds/upload?name=' + encodeURIComponent(name), { method: 'POST', headers: { 'X-Nexus-Token': TOKEN }, body: blob });
      if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
      toast('Added to the Soundboard');
    } else saveBlob(blob, name);
    put('atStatus', `<span class="ok-t">Done · ${fmtSize(blob.size)}</span>`);
  } catch (e) { put('atStatus', `<span class="off-t">${esc(e.message)}</span>`); }
  AT.busy = false;
}
function atTrimSilence() {
  const sr = AT.buf.sampleRate, d = AT.buf.getChannelData(0), th = 0.01;
  let s = Math.floor(AT.a * sr), e = Math.floor(AT.b * sr) - 1;
  while (s < e && Math.abs(d[s]) < th) s++;
  while (e > s && Math.abs(d[e]) < th) e--;
  AT.a = Math.max(0, s / sr - 0.02); AT.b = Math.min(AT.buf.duration, e / sr + 0.05);
  atDraw();
}
P.atrim = {
  key: () => 'atr' + V.atr,
  html() {
    return head('Audio Trimmer', 'Cut a part out of a song, voice clip or video sound. Drag on the waveform to pick the part you want.', AT.buf ? xb('New file', 'atnew', '', '', 'plus') : '') +
    (AT.buf ? `<div class="card"><canvas id="atCanvas" class="tl-wave"></canvas>
      <div class="row mt" style="justify-content:space-between"><div class="row"><button class="btn pri" data-x="atplay" id="atPlayB">${ic('play')}Play selection</button>${xb('Select all', 'atall', '', 'sm')}${xb('Cut off silence', 'atsil', '', 'sm')}</div><b id="atLen" class="acc"></b></div>
      <div class="grid g4 mt" style="gap:10px"><label class="tl-num"><span>Start (m:ss)</span><input class="inp mono" id="atA" data-xi="atab" data-k="a"></label><label class="tl-num"><span>End (m:ss)</span><input class="inp mono" id="atB" data-xi="atab" data-k="b"></label>
        <label class="tl-num"><span>Fade in (s)</span><input class="inp" type="number" min="0" step="0.1" value="${AT.fin}" data-xi="atf" data-k="fin"></label><label class="tl-num"><span>Fade out (s)</span><input class="inp" type="number" min="0" step="0.1" value="${AT.fout}" data-xi="atf" data-k="fout"></label></div>
      <div class="row mt" style="gap:18px;align-items:center"><label class="tl-sl" style="min-width:260px"><span>Volume</span><input type="range" min="-20" max="20" value="${AT.gain}" data-xi="atgain"><b id="atGainV">${AT.gain > 0 ? '+' : ''}${AT.gain} dB</b></label>
        <div class="set" style="gap:10px;border:0;padding:0"><span>Make as loud as possible</span><button class="sw${AT.norm ? ' on' : ''}" data-x="atnorm"></button></div></div>
      <div class="row mt" style="justify-content:space-between"><div class="row">${xseg([['mp3', 'MP3'], ['wav', 'WAV']], AT.fmt, 'atfmt')}${AT.fmt === 'mp3' ? xseg([[128, '128k'], [192, '192k'], [320, '320k']], AT.kbps, 'atkb') : ''}</div>
        <div class="row">${xb('Add to Soundboard', 'atboard', '', '', 'sound')}${xb('Download', 'atsave', '', 'pri', 'dlico')}</div></div><div id="atStatus" class="tl-status mt"></div></div>
      <p class="dim" style="font-size:12px">${esc(AT.name)} · ${AT.buf.numberOfChannels === 1 ? 'mono' : 'stereo'} · ${AT.buf.sampleRate} Hz · space = play / stop</p>`
    : `${dropZone('atr', 'Drop a sound or video', 'audio/*,video/*', false, ' · MP3, WAV, OGG, M4A, FLAC, MP4, WEBM')}<div id="atStatus" class="tl-status mt"></div>`);
  },
  tick() { const cv = $i('atCanvas'); if (cv && cv._v !== V.atr) atDraw(); atPointer(); }
};
addEventListener('resize', () => { if (page === 'atrim') { AT.peaks = null; atDraw(); } });
document.addEventListener('keydown', e => { if (page === 'atrim' && AT.buf && e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); atPlay(); } });
X.atplay = () => atPlay();
X.atall = () => { AT.a = 0; AT.b = AT.buf.duration; atDraw(); };
X.atsil = () => atTrimSilence();
X.atab = t => { const v = parseT(t.value); if (isNaN(v)) return; if (t.dataset.k === 'a') AT.a = Math.max(0, Math.min(v, AT.b - 0.01)); else AT.b = Math.min(AT.buf.duration, Math.max(v, AT.a + 0.01)); atDraw(); };
X.atf = t => { AT[t.dataset.k] = Math.max(0, +t.value || 0); };
X.atgain = t => { AT.gain = +t.value; put('atGainV', (AT.gain > 0 ? '+' : '') + AT.gain + ' dB'); };
X.atnorm = t => { AT.norm = !AT.norm; t.classList.toggle('on', AT.norm); };
X.atfmt = t => { AT.fmt = t.dataset.v; V.atr++; refresh(); };
X.atkb = t => { AT.kbps = +t.dataset.v; document.querySelectorAll('[data-x=atkb]').forEach(b => b.classList.toggle('on', b === t)); };
X.atsave = () => atExport(false);
X.atboard = () => atExport(true);
X.atnew = () => { atStop(); AT.buf = null; V.atr++; refresh(); };

/* ================================================================== Audio extractor */
const AX = { items: [], fmt: 'mp3', kbps: 192, busy: false };
DROP.aex = fs => { fs.forEach(f => AX.items.push({ id: Math.random().toString(36).slice(2), file: f, name: f.name })); axRun(); };
async function axRun() {
  if (AX.busy) return;
  AX.busy = true;
  for (const it of AX.items) {
    if (it.blob || it.err) continue;
    it.busy = 'Reading...'; axList();
    try {
      const buf = await decodeFile(it.file);
      it.info = `${fmtT(buf.duration)} · ${buf.numberOfChannels === 1 ? 'mono' : 'stereo'} · ${buf.sampleRate} Hz`;
      const chs = [...Array(buf.numberOfChannels)].map((_, i) => buf.getChannelData(i));
      it.ext = AX.fmt;
      it.blob = AX.fmt === 'mp3' ? await mp3Enc(chs, buf.sampleRate, AX.kbps, p => { it.busy = `Making MP3... ${Math.round(p * 100)}%`; axList(); }) : wavEnc(chs, buf.sampleRate);
    } catch (e) { it.err = e.message; }
    it.busy = ''; axList();
  }
  AX.busy = false; axList();
}
function axList() {
  put('axList', AX.items.map(it => `<div class="tl-row"><i class="tl-ph">${ic('tlwave')}</i><div class="grow"><b>${esc(it.name)}</b><span>${it.err ? `<em class="off-t">${esc(it.err)}</em>` : it.busy ? esc(it.busy) : it.blob ? `${esc(it.info)} · ${fmtSize(it.file.size)} → <b class="ok-t">${fmtSize(it.blob.size)} ${it.ext.toUpperCase()}</b>` : 'Waiting...'}</span></div>
    ${it.blob ? xb('', 'axdl', `data-id="${it.id}" title="Download"`, 'sm', 'dlico') : ''}${xb('', 'axrm', `data-id="${it.id}" title="Remove"`, 'sm bad', 'x')}</div>`).join('') || '');
}
P.aextract = {
  key: () => 'aex' + V.aex,
  html() {
    return head('Audio Extractor', 'Pull the sound out of videos (MP4, WEBM, MOV) and save it as MP3 or WAV. Everything stays on your PC.') +
    `<div class="tl-two"><div class="card">${dropZone('aex', 'Drop videos', 'video/*,audio/*', true)}
      <div class="row mt" style="justify-content:flex-end">${xb('Download all (.zip)', 'axall', '', 'pri', 'dlico')}${xb('Clear', 'axclear', '', '', 'trash')}</div><div id="axList" class="tl-list mt"></div></div>
      <div class="card tl-side"><span class="lbl">Save as</span><div class="row">${xseg([['mp3', 'MP3'], ['wav', 'WAV']], AX.fmt, 'axfmt')}</div>
        ${AX.fmt === 'mp3' ? `<span class="lbl mt">Quality</span><div class="row">${xseg([[128, '128k'], [192, '192k'], [320, '320k']], AX.kbps, 'axkb')}</div>` : ''}
        <p class="dim" style="font-size:12px;margin:12px 0 0">MKV and AVI files can't be read by the hub itself: use the File Converter page for those (choose MP3 as the output).</p></div></div>`;
  },
  tick() { const l = $i('axList'); if (l && l._v !== V.aex) { l._v = V.aex; axList(); } }
};
X.axfmt = t => { AX.fmt = t.dataset.v; V.aex++; refresh(); };
X.axkb = t => { AX.kbps = +t.dataset.v; document.querySelectorAll('[data-x=axkb]').forEach(b => b.classList.toggle('on', b === t)); };
X.axdl = t => { const it = AX.items.find(i => i.id === t.dataset.id); if (it && it.blob) saveBlob(it.blob, baseName(it.name) + '.' + it.ext); };
X.axrm = t => { AX.items = AX.items.filter(i => i.id !== t.dataset.id); axList(); };
X.axclear = () => { AX.items = AX.items.filter(i => i.busy); axList(); };
X.axall = async () => { const fs = AX.items.filter(i => i.blob); if (fs.length) saveBlob(await makeZip(fs.map((i, n) => ({ name: `${String(n + 1).padStart(2, '0')}_${baseName(i.name)}.${i.ext}`, blob: i.blob }))), 'extracted_audio.zip'); };

/* ================================================================== Encoder / decoder */
const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.',
  '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.', 'Å': '.--.-', 'Ä': '.-.-', 'Ö': '---.', 'Ü': '..--' };
const MORSE_R = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
const NATO = 'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu'.split(' ');
const NATO_D = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const BRAILLE = { a: '⠁', b: '⠃', c: '⠉', d: '⠙', e: '⠑', f: '⠋', g: '⠛', h: '⠓', i: '⠊', j: '⠚', k: '⠅', l: '⠇', m: '⠍', n: '⠝', o: '⠕', p: '⠏', q: '⠟', r: '⠗', s: '⠎', t: '⠞', u: '⠥', v: '⠧', w: '⠺', x: '⠭', y: '⠽', z: '⠵',
  ' ': ' ', ',': '⠂', ';': '⠆', ':': '⠒', '.': '⠲', '!': '⠖', '?': '⠦', "'": '⠄', '-': '⠤', '#': '⠼', '1': '⠁', '2': '⠃', '3': '⠉', '4': '⠙', '5': '⠑', '6': '⠋', '7': '⠛', '8': '⠓', '9': '⠊', '0': '⠚' };
const UPSIDE = { a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', C: 'Ɔ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', J: 'ſ', L: '˥', M: 'W', P: 'Ԁ', T: '┴', U: '∩', V: 'Λ', W: 'M', Y: '⅄', '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ', '6': '9', '7': 'ㄥ', '8': '8', '9': '6', '0': '0',
  '.': '˙', ',': "'", "'": ',', '"': '„', '?': '¿', '!': '¡', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '_': '‾', '&': '⅋' };
const UPSIDE_R = Object.fromEntries(Object.entries(UPSIDE).map(([k, v]) => [v, k]));
const LEET = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7', g: '9', b: '8', l: '|' };
const u8 = s => new TextEncoder().encode(s), un8 = b => new TextDecoder('utf-8', { fatal: true }).decode(b);
const b64e = s => { let r = ''; u8(s).forEach(c => r += String.fromCharCode(c)); return btoa(r); };
const b64d = s => { s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s); return un8(Uint8Array.from(b, c => c.charCodeAt(0))); };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32e = s => { const b = u8(s); let bits = 0, val = 0, out = ''; for (const x of b) { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += B32[(val << (5 - bits)) & 31]; while (out.length % 8) out += '='; return out; };
const b32d = s => { s = s.toUpperCase().replace(/[=\s]/g, ''); let bits = 0, val = 0; const out = []; for (const ch of s) { const i = B32.indexOf(ch); if (i < 0) throw new Error('Not Base32'); val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } } return un8(new Uint8Array(out)); };
const shiftL = (s, n) => s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - b + ((n % 26) + 26)) % 26 + b); });
const vig = (s, key, dir) => { const k = (key || '').toLowerCase().replace(/[^a-z]/g, ''); if (!k) throw new Error('Type a key word'); let j = 0; return s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97, sh = k.charCodeAt(j++ % k.length) - 97; return String.fromCharCode((c.charCodeAt(0) - b + dir * sh + 26) % 26 + b); }); };
const BACON = c => { const i = c.toUpperCase().charCodeAt(0) - 65; return i < 0 || i > 25 ? '' : i.toString(2).padStart(5, '0').replace(/0/g, 'A').replace(/1/g, 'B'); };
const bytesIn = (s, re, base) => { const parts = s.trim().replace(/0x|0b|\\x/gi, ' ').split(/[\s,]+/).filter(Boolean); if (!parts.length) return ''; if (!parts.every(p => re.test(p))) throw new Error('Unexpected characters'); return un8(new Uint8Array(parts.map(p => parseInt(p, base)))); };
const binIn = s => { const c = s.replace(/[\s,]/g, ''); if (!/^[01]*$/.test(c) || c.length % 8) throw new Error('Not 8-bit binary'); return un8(new Uint8Array(c.length / 8).map((_, i) => parseInt(c.substr(i * 8, 8), 2))); };
const CODECS = [
  { id: 'morse', name: 'Morse code', enc: s => s.toUpperCase().split(/\n/).map(l => l.split(/\s+/).filter(Boolean).map(w => [...w].map(c => MORSE[c] || '').filter(Boolean).join(' ')).join(' / ')).join('\n'),
    dec: s => { const t = s.replace(/[•·∙]/g, '.').replace(/[—–_−]/g, '-'); if (!/^[.\-\s/|\n]+$/.test(t)) throw new Error('Morse uses only . - / and spaces'); return t.split(/\n/).map(l => l.trim().split(/\s*[/|]\s*|\s{3,}/).map(w => w.split(/\s+/).map(c => MORSE_R[c] || (c ? '?' : '')).join('')).join(' ')).join('\n'); } },
  { id: 'b64', name: 'Base64', enc: b64e, dec: b64d },
  { id: 'b64url', name: 'Base64 URL', enc: s => b64e(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: b64d },
  { id: 'b32', name: 'Base32', enc: b32e, dec: b32d },
  { id: 'hex', name: 'Hex', enc: s => [...u8(s)].map(b => b.toString(16).padStart(2, '0')).join(' '), dec: s => { const c = s.replace(/0x|\\x|[\s,:]/gi, ''); if (!/^[0-9a-f]*$/i.test(c) || c.length % 2) throw new Error('Not hex'); const a = new Uint8Array(c.length / 2); for (let i = 0; i < a.length; i++) a[i] = parseInt(c.substr(i * 2, 2), 16); return un8(a); } },
  { id: 'bin', name: 'Binary', enc: s => [...u8(s)].map(b => b.toString(2).padStart(8, '0')).join(' '), dec: binIn },
  { id: 'dec', name: 'Decimal (ASCII)', enc: s => [...s].map(c => c.codePointAt(0)).join(' '), dec: s => { const p = s.trim().split(/[\s,]+/).filter(Boolean); if (!p.every(x => /^\d+$/.test(x))) throw new Error('Numbers only'); return p.map(x => String.fromCodePoint(+x)).join(''); } },
  { id: 'oct', name: 'Octal', enc: s => [...u8(s)].map(b => b.toString(8).padStart(3, '0')).join(' '), dec: s => bytesIn(s, /^[0-7]{1,3}$/, 8) },
  { id: 'url', name: 'URL encoding', enc: s => encodeURIComponent(s), dec: s => decodeURIComponent(s.replace(/\+/g, ' ')) },
  { id: 'html', name: 'HTML entities', enc: s => s.replace(/[&<>"']|[^\x00-\x7f]/gu, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || `&#${c.codePointAt(0)};`),
    dec: s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; } },
  { id: 'uni', name: 'Unicode escapes', enc: s => [...s].map(c => { const p = c.codePointAt(0); return p < 128 ? c : p > 0xffff ? `\\u{${p.toString(16)}}` : '\\u' + p.toString(16).padStart(4, '0'); }).join(''),
    dec: s => s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|U\+([0-9a-f]{4,6})/gi, (_, a, b, c, d) => String.fromCodePoint(parseInt(a || b || c || d, 16))) },
  { id: 'rot13', name: 'ROT13', enc: s => shiftL(s, 13), dec: s => shiftL(s, 13) },
  { id: 'rot47', name: 'ROT47', enc: s => s.replace(/[!-~]/g, c => String.fromCharCode(33 + (c.charCodeAt(0) + 14) % 94)), dec: s => s.replace(/[!-~]/g, c => String.fromCharCode(33 + (c.charCodeAt(0) + 14) % 94)) },
  { id: 'caesar', name: 'Caesar shift', p: 'shift', enc: (s, o) => shiftL(s, +o.shift || 0), dec: (s, o) => shiftL(s, -(+o.shift || 0)) },
  { id: 'vig', name: 'Vigenère', p: 'key', enc: (s, o) => vig(s, o.key, 1), dec: (s, o) => vig(s, o.key, -1) },
  { id: 'atbash', name: 'Atbash', enc: s => s.replace(/[a-z]/gi, c => { const b = c <= 'Z' ? 65 : 97; return String.fromCharCode(b + 25 - (c.charCodeAt(0) - b)); }), dec: null },
  { id: 'a1z26', name: 'A1Z26 (A=1)', enc: s => s.split(/\s+/).filter(Boolean).map(w => [...w.toUpperCase()].filter(c => /[A-Z]/.test(c)).map(c => c.charCodeAt(0) - 64).join('-')).join(' '),
    dec: s => { if (!/^[\d\s\-,./]+$/.test(s.trim())) throw new Error('Numbers 1-26 only'); return s.trim().split(/\s+|\s*\/\s*/).map(w => w.split(/[-,.]/).filter(Boolean).map(n => String.fromCharCode(64 + (+n))).join('')).join(' '); } },
  { id: 'nato', name: 'NATO phonetic', enc: s => [...s.toUpperCase()].map(c => /[A-Z]/.test(c) ? NATO[c.charCodeAt(0) - 65] : /\d/.test(c) ? NATO_D[+c] : c === ' ' ? '/' : c).join(' '),
    dec: s => s.split(/\s+/).filter(Boolean).map(w => { if (w === '/') return ' '; const i = NATO.findIndex(n => n.toLowerCase() === w.toLowerCase().replace('alpha', 'alfa').replace('juliet', 'juliett').replace('xray', 'x-ray')); if (i >= 0) return String.fromCharCode(65 + i); const d = NATO_D.findIndex(n => n.toLowerCase() === w.toLowerCase()); return d >= 0 ? String(d) : w; }).join('') },
  { id: 'braille', name: 'Braille', enc: s => [...s.toLowerCase()].map(c => BRAILLE[c] || c).join(''), dec: s => { const r = Object.fromEntries(Object.entries(BRAILLE).filter(([k]) => !/\d/.test(k)).map(([k, v]) => [v, k])); return [...s].map(c => r[c] || c).join(''); } },
  { id: 'bacon', name: 'Bacon cipher', enc: s => [...s].map(c => /[a-z]/i.test(c) ? BACON(c) : c === ' ' ? '/' : '').filter(Boolean).join(' '),
    dec: s => { const c = s.toUpperCase().replace(/[^AB/ ]/g, ''); return c.split(/\s*\/\s*/).map(w => (w.replace(/\s/g, '').match(/.{5}/g) || []).map(g => String.fromCharCode(65 + parseInt(g.replace(/A/g, 0).replace(/B/g, 1), 2))).join('')).join(' '); } },
  { id: 'rev', name: 'Reverse', enc: s => [...s].reverse().join(''), dec: null },
  { id: 'upside', name: 'Upside down', enc: s => [...s].reverse().map(c => UPSIDE[c] || UPSIDE[c.toLowerCase()] || c).join(''), dec: s => [...s].reverse().map(c => UPSIDE_R[c] || c).join('') },
  { id: 'leet', name: 'Leetspeak', enc: s => s.replace(/[aeiostgbl]/gi, c => LEET[c.toLowerCase()]), dec: s => s.replace(/[431057 98|]/g, c => ({ 4: 'a', 3: 'e', 1: 'i', 0: 'o', 5: 's', 7: 't', 9: 'g', 8: 'b', '|': 'l', ' ': ' ' })[c]) },
  { id: 'jwt', name: 'JWT token (decode)', enc: null, dec: s => { const p = s.trim().split('.'); if (p.length < 2) throw new Error('A JWT has 3 parts split by dots'); const j = x => JSON.stringify(JSON.parse(b64d(x)), null, 2); const pl = JSON.parse(b64d(p[1])); let extra = ''; if (pl.exp) extra = `\n\nExpires: ${new Date(pl.exp * 1000).toLocaleString()}${pl.exp * 1000 < Date.now() ? '  (EXPIRED)' : ''}`; return '// Header\n' + j(p[0]) + '\n\n// Payload\n' + j(p[1]) + extra; } },
  { id: 'case', name: 'Case changer', p: 'case', enc: (s, o) => ({ upper: s.toUpperCase(), lower: s.toLowerCase(), title: s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()), camel: s.toLowerCase().replace(/[^a-z0-9]+(.)/g, (_, c) => c.toUpperCase()), snake: s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'), kebab: s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'), alt: [...s].map((c, i) => i % 2 ? c.toUpperCase() : c.toLowerCase()).join('') })[o.case || 'upper'], dec: null }
];
const DC = { id: 'morse', dir: 'enc', input: '', shift: 3, key: 'nexus', case: 'upper', magic: null };
const dcCodec = () => CODECS.find(c => c.id === DC.id);
function dcRun() {
  const c = dcCodec(), out = $i('dcOut'), err = $i('dcErr');
  if (!out) return;
  let dir = DC.dir;
  if (dir === 'dec' && !c.dec) dir = 'enc';
  if (dir === 'enc' && !c.enc) dir = 'dec';
  try { out.value = DC.input ? c[dir](DC.input, DC) : ''; if (err) err.textContent = ''; }
  catch (e) { out.value = ''; if (err) err.textContent = (e.message || 'Could not do that').replace(/^.*fatal.*$/i, 'That doesn\'t decode to readable text'); }
  put('dcCount', `${[...DC.input].length} → ${[...out.value].length} characters`);
}
const readable = s => { if (!s || s.length < 2) return 0; const ok = (s.match(/[a-z0-9 .,!?'"\-:;()\n]/gi) || []).length / s.length; const words = (s.match(/\b(the|and|you|is|to|of|a|in|it|i|hi|hello|yes|no|är|och|jag|det|en)\b/gi) || []).length; return ok + Math.min(0.5, words * 0.1); };
function dcMagic() {
  const res = [];
  for (const c of CODECS) {
    if (!c.dec || ['rev', 'leet', 'upside', 'case', 'html'].includes(c.id)) continue;
    const tries = c.id === 'caesar' ? [...Array(25)].map((_, i) => ({ shift: i + 1 })) : [{}];
    for (const o of tries) {
      try { const r = c.dec(DC.input, Object.assign({}, DC, o)); if (r && r !== DC.input) res.push({ name: c.name + (o.shift ? ' ' + o.shift : ''), id: c.id, o, r, sc: readable(r) }); } catch (e) { }
    }
  }
  res.sort((a, b) => b.sc - a.sc);
  DC.magic = res.filter(r => r.sc > 0.75).slice(0, 6);
  put('dcMagic', DC.magic.length ? `<span class="lbl">Probably one of these</span>` + DC.magic.map((m, i) => `<div class="tl-row" data-x="dcuse" data-i="${i}" style="cursor:pointer"><b style="min-width:150px">${esc(m.name)}</b><span class="grow mono" style="white-space:pre-wrap;word-break:break-all">${esc(m.r.slice(0, 200))}</span></div>`).join('') : '<p class="dim">Couldn\'t guess it. Try picking a type by hand.</p>');
}
function dcBeep() {
  const c = dcCodec(), ac = audioCtx();
  const m = DC.id === 'morse' ? (DC.dir === 'enc' ? ($i('dcOut') || {}).value : DC.input) : CODECS[0].enc(DC.input);
  if (!m) return;
  ac.resume();
  const u = 0.07, o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = 650; o.connect(g); g.connect(ac.destination); g.gain.value = 0;
  let t = ac.currentTime + 0.05;
  for (const ch of m) {
    if (ch === '.' || ch === '-') { const d = ch === '.' ? u : u * 3; g.gain.setValueAtTime(0.25, t); g.gain.setValueAtTime(0, t + d); t += d + u; }
    else if (ch === ' ') t += u * 2; else if (ch === '/') t += u * 4;
  }
  o.start(); o.stop(t + 0.1);
}
P.decode = {
  key: () => 'dc' + DC.id + DC.dir + (DC.magic ? 1 : 0),
  html() {
    const c = dcCodec();
    return head('Encoder / Decoder', 'Turn text into Morse, Base64, binary, ciphers and more, and back again. Paste something weird and press Auto-detect.') +
    `<div class="tl-chips mb">${CODECS.map(x => `<button class="${x.id === DC.id ? 'on' : ''}" data-x="dcpick" data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>
    <div class="card"><div class="row" style="justify-content:space-between">${c.enc && c.dec ? xseg([['enc', 'Text → ' + c.name.replace(/ \(.*\)/, '')], ['dec', c.name.replace(/ \(.*\)/, '') + ' → Text']], DC.dir, 'dcdir') : `<b>${esc(c.name)}</b>`}
      <div class="row">${c.p === 'shift' ? `<label class="tl-num" style="flex-direction:row;align-items:center;gap:8px"><span>Shift</span><input class="inp" style="width:70px" type="number" value="${DC.shift}" data-xi="dcp" data-k="shift"></label>` : ''}
        ${c.p === 'key' ? `<label class="tl-num" style="flex-direction:row;align-items:center;gap:8px"><span>Key</span><input class="inp" style="width:140px" value="${esc(DC.key)}" data-xi="dcp" data-k="key"></label>` : ''}
        ${c.p === 'case' ? xseg([['upper', 'UPPER'], ['lower', 'lower'], ['title', 'Title'], ['camel', 'camelCase'], ['snake', 'snake_case'], ['kebab', 'kebab-case'], ['alt', 'aLtErNaTe']], DC.case, 'dccase') : ''}
        ${DC.id === 'morse' ? xb('Play beeps', 'dcbeep', '', 'sm', 'sound') : ''}${xb('Auto-detect', 'dcmagic', '', 'sm', 'tlwand')}</div></div>
      <div class="tl-io mt"><textarea class="inp mono" id="dcIn" data-xi="dcin" placeholder="Type or paste here...">${esc(DC.input)}</textarea>
        <div class="tl-iomid">${xb('', 'dcswap', 'title="Swap: use the result as input"', 'sm', 'swap')}</div>
        <textarea class="inp mono" id="dcOut" readonly placeholder="Result"></textarea></div>
      <div class="row mt" style="justify-content:space-between"><span class="off-t" id="dcErr" style="font-size:12.5px"></span><div class="row"><span class="dim" style="font-size:12px" id="dcCount"></span>${xb('Copy result', 'dccopy', '', 'pri sm', 'copy')}</div></div></div>
    <div class="card mt" id="dcMagic" ${DC.magic ? '' : 'style="display:none"'}></div>`;
  },
  tick() { const o = $i('dcOut'); if (o && o._v !== P.decode.key()) { o._v = P.decode.key(); dcRun(); if (DC.magic) dcMagic(); } }
};
X.dcpick = t => { DC.id = t.dataset.v; DC.magic = null; const c = dcCodec(); if (!c.enc) DC.dir = 'dec'; if (!c.dec) DC.dir = 'enc'; refresh(); };
X.dcdir = t => { DC.dir = t.dataset.v; refresh(); };
X.dcin = t => { DC.input = t.value; dcRun(); };
X.dcp = t => { DC[t.dataset.k] = t.value; dcRun(); };
X.dccase = t => { DC.case = t.dataset.v; refresh(); };
X.dccopy = () => { const o = $i('dcOut'); if (o && o.value) copyText(o.value); };
X.dcswap = () => { const o = $i('dcOut'); if (!o) return; DC.input = o.value; const c = dcCodec(); if (c.enc && c.dec) DC.dir = DC.dir === 'enc' ? 'dec' : 'enc'; const i = $i('dcIn'); if (i) i.value = DC.input; refresh(); dcRun(); };
X.dcmagic = () => { if (!DC.input.trim()) return toast('Paste something first'); DC.magic = []; refresh(); const m = $i('dcMagic'); if (m) m.style.display = ''; dcMagic(); };
X.dcuse = t => { const m = DC.magic[+t.dataset.i]; DC.id = m.id; DC.dir = 'dec'; if (m.o.shift) DC.shift = m.o.shift; DC.magic = null; refresh(); };
X.dcbeep = () => dcBeep();

/* ================================================================== Scientific calculator */
const MATHJS = 'https://cdn.jsdelivr.net/npm/mathjs@13/lib/browser/math.js';
const SC = { expr: '', ans: 0, mem: 0, deg: true, hist: [], err: '' };
try { SC.hist = JSON.parse(localStorage.getItem('nx_calc_hist') || '[]'); } catch (e) { }
const scPrep = s => s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/\bANS\b/gi, 'ans').replace(/,/g, '.').replace(/(\d)\s*e\s*([+-]?\d)/g, '$1e$2');
function scScope() {
  const d = SC.deg, k = Math.PI / 180, tr = f => x => f(d ? x * k : x), itr = f => x => d ? f(x) / k : f(x);
  return { ans: SC.ans, sin: tr(Math.sin), cos: tr(Math.cos), tan: tr(Math.tan), asin: itr(Math.asin), acos: itr(Math.acos), atan: itr(Math.atan),
    ln: x => math.log(x), lg: x => math.log10(x), cbrt: x => math.cbrt(x), mem: SC.mem };
}
async function scEval(final) {
  if (!window.math) { try { await loadScript(MATHJS); } catch (e) { SC.err = e.message; return scShow(); } }
  const raw = SC.expr.trim();
  if (!raw) { put('scRes', '&nbsp;'); return; }
  try {
    let r = math.evaluate(scPrep(raw), scScope());
    if (typeof r === 'function' || r === undefined) throw new Error('');
    let s = typeof r === 'number' ? (Math.abs(r) < 1e-12 && r !== 0 ? r.toExponential(6) : String(+r.toPrecision(14))) : math.format(r, { precision: 14 });
    SC.err = '';
    if (final) {
      SC.hist.unshift({ e: raw, r: s }); SC.hist = SC.hist.slice(0, 40);
      try { localStorage.setItem('nx_calc_hist', JSON.stringify(SC.hist)); } catch (e) { }
      if (typeof r === 'number') SC.ans = r;
      SC.expr = s;
      const i = $i('scIn'); if (i) i.value = s;
      scHist();
    }
    put('scRes', '= ' + esc(s));
  } catch (e) { put('scRes', final ? `<span class="off-t">${esc((e.message || 'Error').replace(/\(char \d+\)/, ''))}</span>` : '&nbsp;'); }
}
function scShow() { put('scRes', SC.err ? `<span class="off-t">${esc(SC.err)}</span>` : '&nbsp;'); }
const scHist = () => put('scHist', SC.hist.length ? SC.hist.map((h, i) => `<div class="tl-hrow" data-x="schuse" data-i="${i}"><span>${esc(h.e)}</span><b>= ${esc(h.r)}</b></div>`).join('') : '<p class="dim">Your calculations show up here.</p>');
const KEYS = [['2nd', ''], ['(', '('], [')', ')'], ['mod', ' mod '], ['AC', 'AC'], ['⌫', 'BS'],
  ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['π', 'π'], ['e', 'e'], ['÷', '÷'],
  ['ln', 'ln('], ['log', 'lg('], ['√', '√('], ['7', '7'], ['8', '8'], ['×', '×'],
  ['x²', '^2'], ['xʸ', '^'], ['x!', '!'], ['4', '4'], ['5', '5'], ['−', '−'],
  ['1/x', '1/('], ['|x|', 'abs('], ['EXP', 'e'], ['1', '1'], ['2', '2'], ['+', '+'],
  ['nCr', 'combinations('], ['ANS', 'ANS'], ['±', 'NEG'], ['0', '0'], ['.', '.'], ['=', 'EQ']];
const KEYS2 = { sin: ['sin⁻¹', 'asin('], cos: ['cos⁻¹', 'acos('], tan: ['tan⁻¹', 'atan('], ln: ['eˣ', 'exp('], log: ['10ˣ', '10^('], '√': ['∛', 'cbrt('], 'x²': ['x³', '^3'], 'nCr': ['nPr', 'permutations('] };
SC.second = false;
const CONSTS = [['Speed of light c', '299792458', 'm/s'], ['Gravity g', '9.80665', 'm/s²'], ['Planck h', '6.62607015e-34', 'J·s'], ['Avogadro Nₐ', '6.02214076e23', '1/mol'],
  ['Boltzmann k', '1.380649e-23', 'J/K'], ['Gas constant R', '8.314462618', 'J/(mol·K)'], ['Elementary charge e', '1.602176634e-19', 'C'], ['Gravitational G', '6.6743e-11', 'N·m²/kg²'],
  ['Electron mass', '9.1093837015e-31', 'kg'], ['Proton mass', '1.67262192369e-27', 'kg'], ['Coulomb k', '8.9875517923e9', 'N·m²/C²'], ['Standard atm', '101325', 'Pa']];
const ELEM = 'H 1.008 He 4.0026 Li 6.94 Be 9.0122 B 10.81 C 12.011 N 14.007 O 15.999 F 18.998 Ne 20.180 Na 22.990 Mg 24.305 Al 26.982 Si 28.085 P 30.974 S 32.06 Cl 35.45 Ar 39.948 K 39.098 Ca 40.078 Sc 44.956 Ti 47.867 V 50.942 Cr 51.996 Mn 54.938 Fe 55.845 Co 58.933 Ni 58.693 Cu 63.546 Zn 65.38 Ga 69.723 Ge 72.630 As 74.922 Se 78.971 Br 79.904 Kr 83.798 Rb 85.468 Sr 87.62 Y 88.906 Zr 91.224 Nb 92.906 Mo 95.95 Tc 98 Ru 101.07 Rh 102.91 Pd 106.42 Ag 107.87 Cd 112.41 In 114.82 Sn 118.71 Sb 121.76 Te 127.60 I 126.90 Xe 131.29 Cs 132.91 Ba 137.33 La 138.91 Ce 140.12 Pr 140.91 Nd 144.24 Pm 145 Sm 150.36 Eu 151.96 Gd 157.25 Tb 158.93 Dy 162.50 Ho 164.93 Er 167.26 Tm 168.93 Yb 173.05 Lu 174.97 Hf 178.49 Ta 180.95 W 183.84 Re 186.21 Os 190.23 Ir 192.22 Pt 195.08 Au 196.97 Hg 200.59 Tl 204.38 Pb 207.2 Bi 208.98 Po 209 At 210 Rn 222 Fr 223 Ra 226 Ac 227 Th 232.04 Pa 231.04 U 238.03 Np 237 Pu 244 Am 243 Cm 247 Bk 247 Cf 251 Es 252 Fm 257 Md 258 No 259 Lr 266 Rf 267 Db 268 Sg 269 Bh 270 Hs 277 Mt 278 Ds 281 Rg 282 Cn 285 Nh 286 Fl 289 Mc 290 Lv 293 Ts 294 Og 294'
  .split(' ').reduce((m, v, i, a) => { if (i % 2 === 0) m[v] = +a[i + 1]; return m; }, {});
function molar(f) {
  let i = 0;
  const parseGroup = () => {
    const counts = {};
    while (i < f.length) {
      const ch = f[i];
      if (ch === '(' || ch === '[') { i++; const inner = parseGroup(); i++; const n = num(); for (const k in inner) counts[k] = (counts[k] || 0) + inner[k] * n; }
      else if (ch === ')' || ch === ']') break;
      else if (/[A-Z]/.test(ch)) { let sym = ch; i++; while (i < f.length && /[a-z]/.test(f[i])) sym += f[i++]; if (!(sym in ELEM)) throw new Error('Unknown element ' + sym); const n = num(); counts[sym] = (counts[sym] || 0) + n; }
      else if (ch === '·' || ch === '*' || ch === '.') { i++; const k = num(); const rest = parseGroup(); for (const s in rest) counts[s] = (counts[s] || 0) + rest[s] * k; }
      else if (ch === ' ') i++;
      else throw new Error('Unexpected "' + ch + '"');
    }
    return counts;
  };
  const num = () => { let s = ''; while (i < f.length && /\d/.test(f[i])) s += f[i++]; return s ? +s : 1; };
  const c = parseGroup();
  let tot = 0;
  for (const k in c) tot += ELEM[k] * c[k];
  return { tot, c };
}
P.calc = {
  key: () => 'calc' + (SC.deg ? 1 : 0) + (SC.second ? 1 : 0),
  html() {
    return head('Scientific Calculator', 'Type or click. Knows sin/cos/tan, logs, powers, roots, factorials, units like "5 km to mi" and a lot more.') +
    `<div class="tl-two"><div class="card"><div class="tl-disp"><input class="inp mono" id="scIn" data-xi="scin" placeholder="e.g. 2^10 + sqrt(81) * sin(30)" value="${esc(SC.expr)}" autocomplete="off"><div id="scRes" class="tl-res">&nbsp;</div></div>
      <div class="row" style="justify-content:space-between;margin:10px 0">${xseg([[1, 'DEG'], [0, 'RAD']], SC.deg ? 1 : 0, 'scdeg')}<div class="row">${['MC', 'MR', 'M+', 'M−'].map(m => `<button class="btn sm" data-x="scmem" data-m="${m}">${m}</button>`).join('')}<span class="dim" style="font-size:12px" id="scMem">${SC.mem ? 'M = ' + SC.mem : ''}</span></div></div>
      <div class="tl-keys">${KEYS.map(([l, v]) => { const k2 = SC.second && KEYS2[l]; const lab = k2 ? k2[0] : l, val = k2 ? k2[1] : v; return `<button class="tl-key${/^\d$|^\.$/.test(l) ? ' n' : ''}${l === '=' ? ' eq' : ''}${l === '2nd' && SC.second ? ' on' : ''}${['AC', '⌫'].includes(l) ? ' f' : ''}" data-x="sckey" data-v="${esc(val)}" data-l="${esc(l)}">${lab}</button>`; }).join('')}</div></div>
      <div class="tl-side"><div class="card"><div class="card-h"><div><h3>History</h3></div>${xb('Clear', 'schclear', '', 'sm')}</div><div id="scHist" class="tl-hist"></div></div>
        <div class="card mt"><h3 style="margin:0 0 8px">Constants</h3><div class="tl-consts">${CONSTS.map(c => `<div data-x="scconst" data-v="${c[1]}"><span>${c[0]}</span><b class="mono">${c[1]}</b><em>${c[2]}</em></div>`).join('')}</div></div>
        <div class="card mt"><h3 style="margin:0 0 8px">Molar mass</h3><input class="inp mono" style="width:100%" placeholder="e.g. H2O, C6H12O6, Ca(OH)2, CuSO4·5H2O" data-xi="scmol"><div id="scMol" class="mt" style="font-size:13px"></div></div></div></div>`;
  },
  tick() { const h = $i('scHist'); if (h && h._k !== P.calc.key()) { h._k = P.calc.key(); scHist(); scEval(false); } }
};
X.scin = t => { SC.expr = t.value; scEval(false); };
document.addEventListener('keydown', e => { if (page === 'calc' && e.target && e.target.id === 'scIn' && e.key === 'Enter') { e.preventDefault(); scEval(true); } });
X.sckey = t => {
  const v = t.dataset.v, l = t.dataset.l, i = $i('scIn');
  if (l === '2nd') { SC.second = !SC.second; refresh(); return; }
  if (v === 'AC') SC.expr = '';
  else if (v === 'BS') SC.expr = SC.expr.slice(0, -1);
  else if (v === 'EQ') { scEval(true); return; }
  else if (v === 'NEG') SC.expr = SC.expr ? `-(${SC.expr})` : '-';
  else if (v === 'e' && l === 'EXP') SC.expr += 'e';
  else SC.expr += v;
  if (SC.second && KEYS2[l]) { SC.second = false; refresh(); }
  if (i) { i.value = SC.expr; i.focus(); }
  scEval(false);
};
X.scdeg = t => { SC.deg = t.dataset.v === '1'; refresh(); scEval(false); };
X.scmem = async t => { const m = t.dataset.m; if (m === 'MC') SC.mem = 0; else if (m === 'MR') { SC.expr += String(SC.mem); const i = $i('scIn'); if (i) i.value = SC.expr; scEval(false); } else { await scEval(false); const v = SC.ans; try { const r = math.evaluate(scPrep(SC.expr || '0'), scScope()); if (typeof r === 'number') SC.mem += m === 'M+' ? r : -r; } catch (e) { } } put('scMem', SC.mem ? 'M = ' + +SC.mem.toPrecision(12) : ''); };
X.schuse = t => { const h = SC.hist[+t.dataset.i]; SC.expr = h.e; const i = $i('scIn'); if (i) i.value = h.e; scEval(false); };
X.schclear = () => { SC.hist = []; try { localStorage.removeItem('nx_calc_hist'); } catch (e) { } scHist(); };
X.scconst = t => { SC.expr += t.dataset.v; const i = $i('scIn'); if (i) i.value = SC.expr; scEval(false); };
X.scmol = t => {
  const v = t.value.trim();
  if (!v) return put('scMol', '');
  try { const r = molar(v); put('scMol', `<b class="acc" style="font-size:18px">${r.tot.toFixed(3)} g/mol</b><div class="dim mt">${Object.entries(r.c).map(([k, n]) => `${k}${n > 1 ? '×' + n : ''}: ${(ELEM[k] * n).toFixed(3)} (${(ELEM[k] * n / r.tot * 100).toFixed(1)}%)`).join('<br>')}</div>`); }
  catch (e) { put('scMol', `<span class="off-t">${esc(e.message)}</span>`); }
};

/* ================================================================== Algebra solver */
const NERD = 'https://cdn.jsdelivr.net/npm/nerdamer@1.1.13/';
const AL = { mode: 'solve', input: '', v: 'x', a: '', b: '', n: 1, out: null, err: '', view: { cx: 0, cy: 0, sc: 40 } };
async function alLibs() {
  await loadScript(NERD + 'nerdamer.core.js');
  await loadScript(NERD + 'Algebra.js'); await loadScript(NERD + 'Calculus.js'); await loadScript(NERD + 'Solve.js');
  await loadScript(MATHJS);
  loadCss('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css');
  try { await loadScript('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js'); } catch (e) { }
}
const tex = (t, plain) => { try { return window.katex ? katex.renderToString(t, { throwOnError: false, displayMode: true }) : `<code>${esc(plain || t)}</code>`; } catch (e) { return `<code>${esc(plain || t)}</code>`; } };
const alClean = s => s.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/π/g, 'pi').replace(/√/g, 'sqrt');
const alVars = s => [...new Set((s.replace(/\b(sqrt|sin|cos|tan|log|ln|exp|abs|pi|asin|acos|atan|sec|csc|cot)\b/g, '').match(/[a-z]/gi) || []).map(x => x.toLowerCase()))].filter(x => x !== 'e');
const numFmt = s => { const n = Number(s); return isFinite(n) ? String(+n.toPrecision(10)) : s; };
async function alGo() {
  AL.err = ''; AL.out = null;
  put('alOut', '<span class="spin sm"></span> Working...');
  try { await alLibs(); } catch (e) { AL.err = e.message; return alShow(); }
  const raw = alClean(AL.input.trim());
  if (!raw) { put('alOut', ''); return; }
  try {
    const lines = raw.split(/\n|;/).map(s => s.trim()).filter(Boolean);
    const vars = alVars(raw), v = (AL.v || '').trim() || (vars.includes('x') ? 'x' : vars[0] || 'x');
    const r = { steps: [] };
    if (AL.mode === 'solve') {
      if (lines.length > 1) {
        const sol = nerdamer.solveEquations(lines);
        r.title = 'Solution';
        r.rows = sol.map(([k, val]) => ({ t: `${k} = ${nerdamer(String(val)).toTeX()}`, p: `${k} = ${val}`, d: numFmt(nerdamer(String(val)).evaluate().text('decimals')) }));
      } else {
        const eq = lines[0].includes('=') ? lines[0] : lines[0] + '=0';
        const sol = nerdamer.solve(eq, v).symbol.elements || [];
        r.title = `Solving for ${v}`;
        r.rows = sol.length ? sol.map(s => ({ t: `${v} = ${nerdamer(s.toString()).toTeX()}`, p: `${v} = ${s}`, d: numFmt(nerdamer(s.toString()).evaluate().text('decimals')) })) : [{ t: '\\text{No solution found}', p: 'No solution found' }];
        const [L, R] = eq.split('=');
        r.plot = `(${L})-(${R || 0})`; r.pv = v; r.roots = sol.map(s => Number(nerdamer(s.toString()).evaluate().text('decimals'))).filter(isFinite);
      }
    } else {
      const ex = lines[0];
      let res, label;
      if (AL.mode === 'simplify') { res = nerdamer(`simplify(${ex})`); label = 'Simplified'; }
      else if (AL.mode === 'expand') { res = nerdamer(`expand(${ex})`); label = 'Expanded'; }
      else if (AL.mode === 'factor') { res = nerdamer(`factor(${ex})`); label = 'Factored'; }
      else if (AL.mode === 'diff') { res = nerdamer(`diff(${ex}, ${v}, ${Math.max(1, AL.n | 0)})`); label = `${AL.n > 1 ? AL.n + '. ' : ''}Derivative (d/d${v})`; }
      else if (AL.mode === 'int') {
        if (AL.a !== '' && AL.b !== '') { res = nerdamer(`defint(${ex}, ${alClean(AL.a)}, ${alClean(AL.b)}, ${v})`); label = `Area from ${AL.a} to ${AL.b}`; }
        else { res = nerdamer(`integrate(${ex}, ${v})`); label = 'Integral (+ C)'; }
      } else { const subs = {}; (AL.a || '').split(',').forEach(p => { const m = p.split('='); if (m.length === 2) subs[m[0].trim()] = alClean(m[1].trim()); }); res = nerdamer(ex, subs); label = 'Value'; }
      r.title = label;
      r.input = nerdamer(ex).toTeX();
      let d = '';
      try { d = numFmt(res.evaluate().text('decimals')); } catch (e) { }
      r.rows = [{ t: res.toTeX(), p: res.toString(), d: d !== res.toString() ? d : '' }];
      if (alVars(ex).length === 1) { r.plot = ex; r.pv = alVars(ex)[0]; if (['diff', 'int'].includes(AL.mode) && alVars(res.toString()).length <= 1) r.plot2 = res.toString(); }
    }
    AL.out = r;
  } catch (e) { AL.err = 'Could not do that: ' + (e.message || e).toString().slice(0, 200); }
  alShow();
}
function alShow() {
  if (AL.err) return put('alOut', `<p class="off-t">${esc(AL.err)}</p><p class="dim" style="font-size:12px">Tips: use * for multiply if it gets confused (2*x), ^ for powers, sqrt(x), and = for equations.</p>`);
  const r = AL.out;
  if (!r) return put('alOut', '');
  put('alOut', `${r.input ? `<div class="tl-tex dim">${tex(r.input)}</div>` : ''}<span class="lbl">${esc(r.title)}</span>
    ${r.rows.map(x => `<div class="tl-ans"><div class="tl-tex">${tex(x.t, x.p)}</div><div class="row" style="gap:6px">${x.d ? `<span class="dim mono" style="font-size:12px">≈ ${esc(x.d)}</span>` : ''}<button class="btn sm" data-x="alcopy" data-v="${esc(x.p)}">${ic('copy')}Copy</button></div></div>`).join('')}`);
  const g = $i('alGraph');
  if (g) { g.parentElement.style.display = r.plot ? '' : 'none'; if (r.plot) alPlot(); }
}
function alPlot() {
  const cv = $i('alGraph'), r = AL.out;
  if (!cv || !r || !r.plot || !window.math) return;
  const W = cv.clientWidth, H = 300, dpr = devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr;
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const vw = AL.view, css = getComputedStyle(document.body), acc = css.getPropertyValue('--accent').trim() || '#0ff', acc2 = css.getPropertyValue('--accent2').trim() || '#f0f', dim = css.getPropertyValue('--line').trim() || '#333';
  const X0 = W / 2 - vw.cx * vw.sc, Y0 = H / 2 + vw.cy * vw.sc, toX = v => X0 + v * vw.sc, toY = v => Y0 - v * vw.sc;
  x.clearRect(0, 0, W, H);
  let step = Math.pow(10, Math.floor(Math.log10(80 / vw.sc))); if (step * vw.sc < 40) step *= 5;
  x.strokeStyle = dim; x.lineWidth = 1; x.fillStyle = css.getPropertyValue('--dim').trim() || '#888'; x.font = '10px monospace';
  for (let gx = Math.floor((0 - X0) / vw.sc / step) * step; toX(gx) < W; gx += step) { x.beginPath(); x.moveTo(toX(gx), 0); x.lineTo(toX(gx), H); x.stroke(); if (Math.abs(gx) > 1e-9) x.fillText(+gx.toPrecision(6), toX(gx) + 2, Math.min(H - 4, Math.max(10, Y0 - 3))); }
  for (let gy = Math.floor((Y0 - H) / vw.sc / step) * step; toY(gy) > 0; gy += step) { x.beginPath(); x.moveTo(0, toY(gy)); x.lineTo(W, toY(gy)); x.stroke(); if (Math.abs(gy) > 1e-9) x.fillText(+gy.toPrecision(6), Math.min(W - 30, Math.max(2, X0 + 3)), toY(gy) - 2); }
  x.strokeStyle = css.getPropertyValue('--dim').trim() || '#aaa'; x.lineWidth = 1.5;
  x.beginPath(); x.moveTo(X0, 0); x.lineTo(X0, H); x.moveTo(0, Y0); x.lineTo(W, Y0); x.stroke();
  const draw = (expr, col) => {
    let f;
    try { f = math.compile(alClean(expr).replace(/\bln\(/g, 'log(')); } catch (e) { return; }
    x.strokeStyle = col; x.lineWidth = 2.2; x.beginPath();
    let pen = false, lastY = null;
    for (let px = 0; px <= W; px++) {
      const xv = (px - X0) / vw.sc; let yv;
      try { yv = f.evaluate({ [r.pv]: xv }); if (typeof yv !== 'number') yv = NaN; } catch (e) { yv = NaN; }
      const py = toY(yv);
      if (!isFinite(py) || (lastY !== null && Math.abs(py - lastY) > H * 3)) { pen = false; lastY = null; continue; }
      if (!pen) { x.moveTo(px, py); pen = true; } else x.lineTo(px, py);
      lastY = py;
    }
    x.stroke();
  };
  draw(r.plot, acc);
  if (r.plot2) draw(r.plot2, acc2);
  if (r.roots) { x.fillStyle = acc2; for (const rt of r.roots) { x.beginPath(); x.arc(toX(rt), Y0, 5, 0, 7); x.fill(); } }
}
function alGraphPtr() {
  const cv = $i('alGraph');
  if (!cv || cv._ptr) return;
  cv._ptr = true;
  let d = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); d = { x: e.clientX, y: e.clientY, cx: AL.view.cx, cy: AL.view.cy }; });
  cv.addEventListener('pointermove', e => { if (!d) return; AL.view.cx = d.cx - (e.clientX - d.x) / AL.view.sc; AL.view.cy = d.cy + (e.clientY - d.y) / AL.view.sc; alPlot(); });
  cv.addEventListener('pointerup', () => { d = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); AL.view.sc = Math.max(0.5, Math.min(5000, AL.view.sc * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); alPlot(); }, { passive: false });
}
const AL_MODES = [['solve', 'Solve'], ['simplify', 'Simplify'], ['expand', 'Expand'], ['factor', 'Factor'], ['diff', 'Derivative'], ['int', 'Integral'], ['eval', 'Plug in']];
const AL_EX = { solve: ['2x + 3 = 11', 'x^2 - 5x + 6 = 0', 'x + y = 10\nx - y = 2', '3/(x-1) = 2'], simplify: ['(x^2 - 1)/(x - 1)', '2x + 3x - x^2 + x^2'], expand: ['(x + 2)^3', '(a - b)(a + b)'],
  factor: ['x^2 + 5x + 6', 'x^3 - 8'], diff: ['x^3 + 2x', 'sin(x)*x^2', 'e^(2x)'], int: ['x^2', 'cos(x)', '1/x'], eval: ['x^2 + 3x'] };
P.algebra = {
  key: () => 'alg' + AL.mode,
  html() {
    return head('Algebra Solver', 'Solve equations and systems, simplify, factor, take derivatives and integrals, with a graph you can drag and zoom.') +
    `<div class="card"><div class="row">${xseg(AL_MODES, AL.mode, 'almode')}</div>
      <textarea class="inp mono mt" id="alIn" data-xi="alin" rows="${AL.mode === 'solve' ? 3 : 2}" style="width:100%;font-size:16px" placeholder="${AL.mode === 'solve' ? 'e.g. 2x + 3 = 11   (one equation per line for systems)' : 'e.g. x^2 + 5x + 6'}">${esc(AL.input)}</textarea>
      <div class="row mt" style="justify-content:space-between"><div class="row">
        ${['solve', 'diff', 'int'].includes(AL.mode) ? `<label class="tl-num" style="flex-direction:row;align-items:center;gap:6px"><span>Variable</span><input class="inp" style="width:60px" value="${esc(AL.v)}" data-xi="alp" data-k="v"></label>` : ''}
        ${AL.mode === 'diff' ? `<label class="tl-num" style="flex-direction:row;align-items:center;gap:6px"><span>Order</span><input class="inp" type="number" min="1" max="6" style="width:60px" value="${AL.n}" data-xi="alp" data-k="n"></label>` : ''}
        ${AL.mode === 'int' ? `<label class="tl-num" style="flex-direction:row;align-items:center;gap:6px"><span>From</span><input class="inp" style="width:70px" value="${esc(AL.a)}" data-xi="alp" data-k="a"></label><label class="tl-num" style="flex-direction:row;align-items:center;gap:6px"><span>to</span><input class="inp" style="width:70px" value="${esc(AL.b)}" data-xi="alp" data-k="b"></label>` : ''}
        ${AL.mode === 'eval' ? `<label class="tl-num" style="flex-direction:row;align-items:center;gap:6px"><span>Values</span><input class="inp" style="width:180px" placeholder="x=3, y=2" value="${esc(AL.a)}" data-xi="alp" data-k="a"></label>` : ''}
        <span class="dim" style="font-size:12px">Try:</span>${(AL_EX[AL.mode] || []).map(e => `<button class="btn sm" data-x="alex" data-v="${esc(e)}">${esc(e.replace('\n', '; '))}</button>`).join('')}</div>
        ${xb('Go', 'algo', '', 'pri', 'check')}</div></div>
    <div class="tl-two mt"><div class="card" id="alOut" style="min-height:120px"><p class="dim">The answer shows up here. Ctrl+Enter also works.</p></div>
      <div class="card" style="display:none"><canvas id="alGraph" class="tl-graph"></canvas><div class="row" style="justify-content:space-between"><span class="dim" style="font-size:12px">Drag to move · scroll to zoom</span>${xb('Reset view', 'alview', '', 'sm')}</div></div></div>`;
  },
  tick() { const ao = $i('alOut'); if (ao && ao._k !== P.algebra.key()) { ao._k = P.algebra.key(); if (AL.out || AL.err) alShow(); alLibs().catch(() => { }); } alGraphPtr(); }
};
document.addEventListener('keydown', e => { if (page === 'algebra' && e.target && e.target.id === 'alIn' && e.key === 'Enter' && (e.ctrlKey || AL.mode !== 'solve')) { e.preventDefault(); alGo(); } });
addEventListener('resize', () => { if (page === 'algebra') alPlot(); });
X.almode = t => { AL.mode = t.dataset.v; AL.out = null; AL.err = ''; AL.a = AL.b = ''; refresh(); };
X.alin = t => { AL.input = t.value; };
X.alp = t => { AL[t.dataset.k] = t.dataset.k === 'n' ? +t.value || 1 : t.value; };
X.alex = t => { AL.input = t.dataset.v; const i = $i('alIn'); if (i) i.value = AL.input; alGo(); };
X.algo = () => alGo();
X.alcopy = t => copyText(t.dataset.v);
X.alview = () => { AL.view = { cx: 0, cy: 0, sc: 40 }; alPlot(); };

/* ================================================================== Unit converter */
const U = {};
const UCATS = {};
const addU = (cat, id, name, f, al, fns) => { const u = { cat, id, name, f, al: [id, ...(al || [])].map(a => a.toLowerCase()), to: fns ? fns[0] : v => v * f, from: fns ? fns[1] : v => v / f }; U[cat + ':' + id] = u; (UCATS[cat] = UCATS[cat] || []).push(u); };
[['mm', 'Millimetre', 1e-3, ['millimeter', 'millimeters', 'millimetres']], ['cm', 'Centimetre', 1e-2, ['centimeter', 'centimeters', 'centimetres']], ['dm', 'Decimetre', 0.1], ['m', 'Metre', 1, ['meter', 'meters', 'metre', 'metres']],
  ['km', 'Kilometre', 1e3, ['kilometer', 'kilometers', 'kilometres', 'kms']], ['in', 'Inch', 0.0254, ['inch', 'inches', '"', '″']], ['ft', 'Foot', 0.3048, ['foot', 'feet', "'", '′']], ['yd', 'Yard', 0.9144, ['yard', 'yards']],
  ['mi', 'Mile', 1609.344, ['mile', 'miles']], ['nmi', 'Nautical mile', 1852, ['nautical mile', 'nautical miles']], ['mil', 'Swedish mil (10 km)', 1e4, ['swedish mil', 'scandinavian mile']], ['µm', 'Micrometre', 1e-6, ['um', 'micron', 'microns']],
  ['nm', 'Nanometre', 1e-9, ['nanometer', 'nanometers']], ['ly', 'Light-year', 9.4607304725808e15, ['lightyear', 'light year', 'light years', 'light-years']], ['au', 'Astronomical unit', 1.495978707e11]].forEach(u => addU('Length', ...u));
[['µg', 'Microgram', 1e-9, ['ug', 'mcg']], ['mg', 'Milligram', 1e-6, ['milligram', 'milligrams']], ['g', 'Gram', 1e-3, ['gram', 'grams', 'gr']], ['kg', 'Kilogram', 1, ['kilo', 'kilos', 'kilogram', 'kilograms', 'kgs']],
  ['t', 'Tonne (metric)', 1e3, ['tonne', 'tonnes', 'metric ton']], ['oz', 'Ounce', 0.028349523125, ['ounce', 'ounces']], ['lb', 'Pound', 0.45359237, ['lbs', 'pound', 'pounds']], ['st', 'Stone', 6.35029318, ['stone', 'stones']],
  ['ton', 'US ton (short)', 907.18474, ['short ton', 'tons']], ['ct', 'Carat', 2e-4, ['carat', 'carats']]].forEach(u => addU('Weight', ...u));
[['ml', 'Millilitre', 1e-3, ['milliliter', 'milliliters', 'millilitres', 'cm3', 'cc']], ['cl', 'Centilitre', 1e-2], ['dl', 'Decilitre', 0.1], ['l', 'Litre', 1, ['liter', 'liters', 'litre', 'litres', 'ltr']],
  ['m³', 'Cubic metre', 1e3, ['m3', 'cubic meter', 'cubic meters']], ['tsp', 'Teaspoon (US)', 0.00492892159375, ['teaspoon', 'teaspoons']], ['tbsp', 'Tablespoon (US)', 0.01478676478125, ['tablespoon', 'tablespoons']],
  ['fl oz', 'Fluid ounce (US)', 0.0295735295625, ['floz', 'fluid ounce', 'fluid ounces']], ['cup', 'Cup (US)', 0.2365882365, ['cups']], ['pt', 'Pint (US)', 0.473176473, ['pint', 'pints']],
  ['qt', 'Quart (US)', 0.946352946, ['quart', 'quarts']], ['gal', 'Gallon (US)', 3.785411784, ['gallon', 'gallons']], ['imp gal', 'Gallon (UK)', 4.54609, ['uk gallon']], ['bbl', 'Barrel (oil)', 158.987294928, ['barrel', 'barrels']],
  ['ft³', 'Cubic foot', 28.316846592, ['ft3', 'cubic foot', 'cubic feet']]].forEach(u => addU('Volume', ...u));
[['mm²', 'Square millimetre', 1e-6, ['mm2']], ['cm²', 'Square centimetre', 1e-4, ['cm2']], ['m²', 'Square metre', 1, ['m2', 'sqm', 'square meter', 'square meters']], ['km²', 'Square kilometre', 1e6, ['km2']],
  ['ha', 'Hectare', 1e4, ['hectare', 'hectares']], ['acre', 'Acre', 4046.8564224, ['acres', 'ac']], ['in²', 'Square inch', 6.4516e-4, ['in2', 'sq in']], ['ft²', 'Square foot', 0.09290304, ['ft2', 'sq ft', 'sqft']],
  ['yd²', 'Square yard', 0.83612736, ['yd2']], ['mi²', 'Square mile', 2589988.110336, ['mi2', 'sq mi']]].forEach(u => addU('Area', ...u));
addU('Temperature', '°C', 'Celsius', 1, ['c', 'celsius', 'degc', 'degrees celsius'], [v => v, v => v]);
addU('Temperature', '°F', 'Fahrenheit', 1, ['f', 'fahrenheit', 'degf'], [v => (v - 32) * 5 / 9, v => v * 9 / 5 + 32]);
addU('Temperature', 'K', 'Kelvin', 1, ['kelvin'], [v => v - 273.15, v => v + 273.15]);
[['m/s', 'Metres per second', 1, ['mps']], ['km/h', 'Kilometres per hour', 1 / 3.6, ['kmh', 'kph', 'kmph']], ['mph', 'Miles per hour', 0.44704, ['mi/h']], ['kn', 'Knot', 0.514444, ['knot', 'knots', 'kt']],
  ['ft/s', 'Feet per second', 0.3048, ['fps']], ['mach', 'Mach (sea level)', 340.29]].forEach(u => addU('Speed', ...u));
[['ns', 'Nanosecond', 1e-9], ['µs', 'Microsecond', 1e-6, ['us']], ['ms', 'Millisecond', 1e-3, ['millisecond', 'milliseconds']], ['s', 'Second', 1, ['sec', 'secs', 'second', 'seconds']],
  ['min', 'Minute', 60, ['minute', 'minutes', 'mins']], ['h', 'Hour', 3600, ['hr', 'hrs', 'hour', 'hours']], ['d', 'Day', 86400, ['day', 'days']], ['wk', 'Week', 604800, ['week', 'weeks', 'w']],
  ['mo', 'Month (avg)', 2629746, ['month', 'months']], ['yr', 'Year', 31556952, ['y', 'year', 'years']]].forEach(u => addU('Time', ...u));
[['bit', 'Bit', 0.125, ['bits']], ['B', 'Byte', 1, ['byte', 'bytes']], ['KB', 'Kilobyte', 1e3, ['kilobyte', 'kilobytes']], ['MB', 'Megabyte', 1e6, ['megabyte', 'megabytes']], ['GB', 'Gigabyte', 1e9, ['gigabyte', 'gigabytes']],
  ['TB', 'Terabyte', 1e12, ['terabyte', 'terabytes']], ['KiB', 'Kibibyte', 1024], ['MiB', 'Mebibyte', 1048576], ['GiB', 'Gibibyte', 1073741824], ['TiB', 'Tebibyte', 1099511627776], ['Mbit', 'Megabit', 125000, ['mb it', 'megabit', 'megabits']]].forEach(u => addU('Data', ...u));
[['J', 'Joule', 1, ['joule', 'joules']], ['kJ', 'Kilojoule', 1e3], ['cal', 'Calorie', 4.184, ['calorie', 'calories']], ['kcal', 'Kilocalorie (food)', 4184, ['kcals', 'kilocalorie', 'kilocalories']],
  ['Wh', 'Watt-hour', 3600], ['kWh', 'Kilowatt-hour', 3.6e6, ['kwh']], ['eV', 'Electronvolt', 1.602176634e-19], ['BTU', 'BTU', 1055.05585262]].forEach(u => addU('Energy', ...u));
[['W', 'Watt', 1, ['watt', 'watts']], ['kW', 'Kilowatt', 1e3, ['kilowatt', 'kilowatts']], ['MW', 'Megawatt', 1e6], ['hp', 'Horsepower', 745.699872, ['horsepower']], ['PS', 'Metric horsepower (hk)', 735.49875, ['hk', 'cv']]].forEach(u => addU('Power', ...u));
[['Pa', 'Pascal', 1, ['pascal']], ['kPa', 'Kilopascal', 1e3], ['bar', 'Bar', 1e5], ['atm', 'Atmosphere', 101325], ['psi', 'PSI', 6894.757293], ['mmHg', 'mm of mercury', 133.322387]].forEach(u => addU('Pressure', ...u));
[['°', 'Degree', 1, ['deg', 'degree', 'degrees']], ['rad', 'Radian', 180 / Math.PI, ['radian', 'radians']], ['grad', 'Gradian', 0.9, ['gon']], ['turn', 'Turn', 360, ['turns', 'rev', 'revolution']], ['′', 'Arcminute', 1 / 60, ['arcmin']], ['″', 'Arcsecond', 1 / 3600, ['arcsec']]].forEach(u => addU('Angle', ...u));
[['Hz', 'Hertz', 1, ['hz']], ['kHz', 'Kilohertz', 1e3], ['MHz', 'Megahertz', 1e6], ['GHz', 'Gigahertz', 1e9], ['rpm', 'Revolutions per minute', 1 / 60]].forEach(u => addU('Frequency', ...u));
addU('Fuel', 'km/l', 'Kilometres per litre', 1, ['kmpl'], [v => v, v => v]);
addU('Fuel', 'l/100km', 'Litres per 100 km', 1, ['l/100 km', 'liters per 100km'], [v => 100 / v, v => 100 / v]);
addU('Fuel', 'l/mil', 'Litres per Swedish mil', 1, [], [v => 10 / v, v => 10 / v]);
addU('Fuel', 'mpg', 'Miles per gallon (US)', 1, ['mpg us'], [v => v * 0.425143707, v => v / 0.425143707]);
addU('Fuel', 'mpg uk', 'Miles per gallon (UK)', 1, ['mpg imp'], [v => v * 0.35400619, v => v / 0.35400619]);
const findU = (s, cat) => { s = s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^degrees? /, '').replace(/^square /, 'sq '); const cand = Object.values(U).filter(u => (!cat || u.cat === cat) && (u.al.includes(s) || u.id.toLowerCase() === s)); return cand.find(u => u.id === s) || cand.find(u => u.id.toLowerCase() === s) || cand[0]; };
const ufmt = v => { if (!isFinite(v)) return '—'; const a = Math.abs(v); if (a !== 0 && (a >= 1e12 || a < 1e-6)) return v.toExponential(6).replace(/\.?0+e/, 'e'); return (+v.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 10 }).replace(/,/g, ' '); };
const UC = { cat: 'Length', val: '1', from: 'm', q: '' };
function ucQuick() {
  const q = UC.q.trim();
  if (!q) return put('ucQ', '');
  const m = q.match(/^(-?[\d.,]+(?:e-?\d+)?)\s*(.+?)\s+(?:to|in|into|->|=|i|till)\s+(.+)$/i);
  const hm = q.match(/^(\d+)\s*(?:'|ft|feet)\s*(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?\s+(?:to|in)\s+(.+)$/i);
  try {
    if (hm) { const cm = (+hm[1] * 12 + +hm[2]) * 2.54, t = findU(hm[3], 'Length'); if (!t) throw 0; return put('ucQ', `<b class="acc">${ufmt(t.from(cm / 100))} ${esc(t.id)}</b>`); }
    if (!m) return put('ucQ', '<span class="dim">Type like: 500 g to kg · 5 ft 11 in to cm · 100 f to c · 60 mph in km/h</span>');
    const v = parseFloat(m[1].replace(/,/g, '.')), a = findU(m[2]);
    if (!a) return put('ucQ', `<span class="off-t">Don't know the unit "${esc(m[2])}"</span>`);
    const b = findU(m[3], a.cat);
    if (!b) return put('ucQ', `<span class="off-t">Can't turn ${esc(a.name)} into "${esc(m[3])}"</span>`);
    put('ucQ', `<span class="dim">${ufmt(v)} ${esc(a.id)} =</span> <b class="acc" style="font-size:22px">${ufmt(b.from(a.to(v)))} ${esc(b.id)}</b> <button class="btn sm" data-x="uccopy" data-v="${esc(ufmt(b.from(a.to(v))))}">${ic('copy')}</button>`);
  } catch (e) { put('ucQ', '<span class="off-t">Couldn\'t read that</span>'); }
}
function ucTable() {
  const v = parseFloat(String(UC.val).replace(/,/g, '.').replace(/\s/g, '')), us = UCATS[UC.cat], from = us.find(u => u.id === UC.from) || us[0];
  put('ucTab', isNaN(v) ? '<p class="dim">Type a number.</p>' : us.map(u => `<div class="tl-urow${u === from ? ' on' : ''}"><span>${esc(u.name)}</span><b class="mono">${ufmt(u.from(from.to(v)))}</b><em>${esc(u.id)}</em><button class="btn sm" data-x="uccopy" data-v="${esc(ufmt(u.from(from.to(v))))}" title="Copy">${ic('copy')}</button></div>`).join(''));
}
P.units = {
  key: () => 'uc' + UC.cat + UC.from,
  html() {
    const us = UCATS[UC.cat];
    return head('Unit Converter', 'Grams to kilos, feet to metres, °F to °C, MB to GB, mph to km/h and lots more.') +
    `<div class="card mb"><span class="lbl">Quick convert</span><input class="inp" style="width:100%;font-size:16px;margin-top:6px" placeholder="500 g to kg" value="${esc(UC.q)}" data-xi="ucq" id="ucQin"><div id="ucQ" class="mt" style="min-height:30px"></div></div>
    <div class="tl-chips mb">${Object.keys(UCATS).map(c => `<button class="${c === UC.cat ? 'on' : ''}" data-x="uccat" data-v="${c}">${c}</button>`).join('')}</div>
    <div class="card"><div class="row" style="gap:10px"><input class="inp mono" style="width:200px;font-size:18px" value="${esc(UC.val)}" data-xi="ucval">
      <select class="inp" data-xc="ucfrom">${us.map(u => `<option value="${esc(u.id)}"${u.id === UC.from ? ' selected' : ''}>${esc(u.name)} (${esc(u.id)})</option>`).join('')}</select><span class="dim">is the same as</span></div>
      <div id="ucTab" class="mt"></div></div>`;
  },
  tick() { const t = $i('ucTab'); if (t && t._k !== P.units.key()) { t._k = P.units.key(); ucTable(); ucQuick(); } }
};
X.ucq = t => { UC.q = t.value; ucQuick(); };
X.uccat = t => { UC.cat = t.dataset.v; UC.from = UCATS[UC.cat][Math.min(3, UCATS[UC.cat].length - 1)].id; if (UC.cat === 'Temperature') UC.from = '°C'; refresh(); };
X.ucval = t => { UC.val = t.value; ucTable(); };
X.ucfrom = t => { UC.from = t.value; refresh(); };
X.uccopy = t => copyText(t.dataset.v.replace(/ /g, ''));

/* ================================================================== Time calculator */
const TZA = { UTC: 0, GMT: 0, Z: 0, UT: 0, EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420, AKST: -540, AKDT: -480, HST: -600, AST: -240, NST: -210,
  WET: 0, WEST: 60, BST: 60, IST: 330, CET: 60, CEST: 120, EET: 120, EEST: 180, MSK: 180, GST: 240, PKT: 300, NPT: 345, BDT: 360, ICT: 420, WIB: 420, SGT: 480, HKT: 480, AWST: 480, PHT: 480,
  JST: 540, KST: 540, ACST: 570, ACDT: 630, AEST: 600, AEDT: 660, NZST: 720, NZDT: 780, BRT: -180, ART: -180, CLT: -240, COT: -300, PET: -300, SAST: 120, CAT: 120, EAT: 180, WAT: 60 };
let ZONES = [];
try { ZONES = Intl.supportedValuesOf('timeZone'); } catch (e) { ZONES = ['UTC', 'Europe/Stockholm', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo']; }
const LOCALTZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
function parseZone(s) {
  const raw = String(s || '').trim();
  if (!raw || /^(local|here|me|my time)$/i.test(raw)) return { iana: LOCALTZ, label: 'Your time (' + LOCALTZ.split('/').pop().replace(/_/g, ' ') + ')' };
  const m = raw.toUpperCase().replace(/\s+/g, '').match(/^([A-Z]{1,5})?([+-])?(\d{1,2})?(?::?(\d{2}))?$/);
  if (m && (m[1] in TZA || (!m[1] && m[2]) || /^(UTC|GMT)$/.test(m[1] || '')) && (m[1] ? true : m[3] !== undefined)) {
    const base = m[1] ? TZA[m[1]] : 0, d = m[2] ? (m[2] === '-' ? -1 : 1) * ((+m[3] || 0) * 60 + (+m[4] || 0)) : 0;
    return { fixed: base + d, label: raw.toUpperCase().replace(/\s+/g, '') + ` (UTC${fmtOff(base + d)})` };
  }
  const iana = ZONES.find(z => z.toLowerCase() === raw.toLowerCase()) || ZONES.find(z => z.split('/').pop().toLowerCase().replace(/_/g, ' ') === raw.toLowerCase())
    || ZONES.find(z => z.toLowerCase().includes(raw.toLowerCase().replace(/ /g, '_')));
  if (iana) return { iana, label: iana.split('/').pop().replace(/_/g, ' ') };
  return null;
}
const fmtOff = m => { const s = m < 0 ? '-' : '+', a = Math.abs(m); return s + Math.floor(a / 60) + (a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''); };
const ianaOff = (iana, ts) => { const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: iana, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ts)).forEach(x => p[x.type] = x.value); return (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ts / 1000) * 1000) / 60000; };
const zoneOff = (z, ts) => z.fixed !== undefined ? z.fixed : ianaOff(z.iana, ts);
function wallToTs(str, z) {
  const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return NaN;
  const g = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
  let ts = g - zoneOff(z, g) * 60000;
  ts = g - zoneOff(z, ts) * 60000;
  return ts;
}
const tsToWall = (ts, z) => new Date(ts + zoneOff(z, ts) * 60000);
const wallStr = d => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}T${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const niceWall = d => `<b>${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}</b> <span>${DAYN[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}</span>`;
const nowLocalStr = () => wallStr(tsToWall(Date.now(), { iana: LOCALTZ }));
const TC = { mode: 'zones', dv: '3600', du: 's', from: 'local', fromT: nowLocalStr(), zones: ['local', 'UTC', 'EST', 'EST+3', 'PST', 'Asia/Tokyo'], newZ: '', a: '', b: '', addD: '', addOp: '+', addA: '', unix: '' };
try { const z = JSON.parse(localStorage.getItem('nx_tc_zones') || 'null'); if (Array.isArray(z) && z.length) TC.zones = z; } catch (e) { }
const DUR = [['ms', 'Milliseconds', 1e-3], ['s', 'Seconds', 1], ['min', 'Minutes', 60], ['h', 'Hours', 3600], ['d', 'Days', 86400], ['wk', 'Weeks', 604800], ['mo', 'Months', 2629746], ['yr', 'Years', 31556952], ['dec', 'Decades', 315569520]];
const breakdown = sec => { const neg = sec < 0; sec = Math.abs(sec); const parts = []; for (const [n, l] of [[31556952, 'year'], [2629746, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']]) { const k = Math.floor(sec / n + 1e-9); if (k) { parts.push(`${k} ${l}${k > 1 ? 's' : ''}`); sec -= k * n; } } return (neg ? '-' : '') + (parts.join(', ') || '0 seconds'); };
const parseDur = s => { let t = 0, ok = false; String(s).toLowerCase().replace(/(\d+(?:\.\d+)?)\s*(y|yr|years?|mo|months?|w|wk|weeks?|d|days?|h|hr|hours?|m|min|minutes?|s|sec|seconds?)\b/g, (_, n, u) => { ok = true; const f = /^y/.test(u) ? 31556952 : /^mo/.test(u) ? 2629746 : /^w/.test(u) ? 604800 : /^d/.test(u) ? 86400 : /^h/.test(u) ? 3600 : /^m/.test(u) ? 60 : 1; t += +n * f; }); return ok ? t : NaN; };
function tcRun() {
  if (TC.mode === 'dur') {
    const v = parseFloat(String(TC.dv).replace(',', '.')), f = DUR.find(d => d[0] === TC.du)[2], sec = v * f;
    put('tcOut', isNaN(v) ? '<p class="dim">Type a number.</p>' : `<p class="acc" style="font-size:15px;margin:0 0 10px">${breakdown(sec)}</p>` + DUR.map(([id, n, k]) => `<div class="tl-urow${id === TC.du ? ' on' : ''}"><span>${n}</span><b class="mono">${ufmt(sec / k)}</b><em></em><button class="btn sm" data-x="uccopy" data-v="${esc(ufmt(sec / k))}">${ic('copy')}</button></div>`).join(''));
  } else if (TC.mode === 'zones') {
    const fz = parseZone(TC.from);
    if (!fz) return put('tcOut', `<p class="off-t">Don't know the zone "${esc(TC.from)}"</p>`);
    const ts = wallToTs(TC.fromT, fz);
    if (isNaN(ts)) return put('tcOut', '<p class="dim">Pick a date and time.</p>');
    put('tcFromL', esc(fz.label) + (fz.fixed === undefined ? ` · UTC${fmtOff(zoneOff(fz, ts))}` : ''));
    put('tcOut', TC.zones.map((zs, i) => { const z = parseZone(zs); if (!z) return `<div class="tl-zrow"><span class="off-t">Unknown: ${esc(zs)}</span><em></em>${xb('', 'tcrm', `data-i="${i}"`, 'sm bad', 'x')}</div>`;
      const w = tsToWall(ts, z), diff = (zoneOff(z, ts) - zoneOff(fz, ts)) / 60;
      return `<div class="tl-zrow"><div><b>${esc(z.label)}</b><span class="dim">UTC${fmtOff(zoneOff(z, ts))}${diff ? ` · ${diff > 0 ? '+' : ''}${+diff.toFixed(2)} h` : ' · same time'}</span></div><div class="tl-zt">${niceWall(w)}</div>${xb('', 'tcrm', `data-i="${i}" title="Remove"`, 'sm bad', 'x')}</div>`; }).join(''));
  } else if (TC.mode === 'diff') {
    const a = Date.parse(TC.a), b = Date.parse(TC.b);
    if (isNaN(a) || isNaN(b)) return put('tcOut', '<p class="dim">Pick both dates.</p>');
    const sec = (b - a) / 1000;
    let wd = 0; const s = new Date(Math.min(a, b)); s.setHours(0, 0, 0, 0); const e = new Date(Math.max(a, b)); e.setHours(0, 0, 0, 0);
    for (let d = new Date(s); d < e && wd < 200000; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) wd++;
    put('tcOut', `<p class="acc" style="font-size:18px;margin:0 0 10px">${breakdown(sec)}</p>` + DUR.slice(1).map(([id, n, k]) => `<div class="tl-urow"><span>${n}</span><b class="mono">${ufmt(sec / k)}</b><em></em><span></span></div>`).join('') + `<div class="tl-urow"><span>Weekdays (Mon–Fri)</span><b class="mono">${wd}</b><em></em><span></span></div>`);
  } else if (TC.mode === 'add') {
    const a = Date.parse(TC.addD), d = parseDur(TC.addA);
    if (isNaN(a)) return put('tcOut', '<p class="dim">Pick a date.</p>');
    if (isNaN(d)) return put('tcOut', '<p class="dim">Type how much, like: 3 days 4 hours, 90 min, 2w, 1y 6mo</p>');
    const r = new Date(a + (TC.addOp === '+' ? 1 : -1) * d * 1000);
    put('tcOut', `<p style="font-size:22px;margin:0"><b class="acc">${r.toLocaleString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</b></p><p class="dim">Week ${isoWeek(r)} · day ${Math.floor((r - new Date(r.getFullYear(), 0, 0)) / 864e5)} of the year</p>`);
  } else if (TC.mode === 'unix') {
    const raw = TC.unix.trim();
    let ts = /^-?\d+(\.\d+)?$/.test(raw) ? (raw.length > 11 ? +raw : +raw * 1000) : Date.parse(raw);
    if (!raw) ts = Date.now();
    if (isNaN(ts)) return put('tcOut', '<p class="off-t">Type a Unix time (like 1700000000) or a date.</p>');
    const d = new Date(ts);
    put('tcOut', [['Your time', d.toLocaleString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })], ['UTC', d.toUTCString()], ['ISO 8601', d.toISOString()], ['Unix seconds', Math.floor(ts / 1000)], ['Unix milliseconds', Math.round(ts)], ['Discord timestamp', `<t:${Math.floor(ts / 1000)}:F>`], ['Relative', relT(ts)]]
      .map(([k, v]) => `<div class="tl-urow"><span>${k}</span><b class="mono">${esc(String(v))}</b><em></em><button class="btn sm" data-x="uccopy" data-v="${esc(String(v))}">${ic('copy')}</button></div>`).join(''));
  }
}
const isoWeek = d => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); };
const relT = ts => { const s = (ts - Date.now()) / 1000, a = Math.abs(s); const t = a < 60 ? `${Math.round(a)} seconds` : a < 3600 ? `${Math.round(a / 60)} minutes` : a < 86400 ? `${(a / 3600).toFixed(1)} hours` : a < 2629746 * 2 ? `${Math.round(a / 86400)} days` : a < 31556952 * 2 ? `${(a / 2629746).toFixed(1)} months` : `${(a / 31556952).toFixed(1)} years`; return s < 0 ? t + ' ago' : 'in ' + t; };
P.timecalc = {
  key: () => 'tc' + TC.mode + TC.zones.length,
  html() {
    const modes = [['zones', 'Time zones'], ['dur', 'Seconds ↔ years'], ['diff', 'Time between'], ['add', 'Add / subtract'], ['unix', 'Unix time']];
    let body = '';
    if (TC.mode === 'zones') body = `<div class="row" style="gap:10px;align-items:flex-end"><label class="tl-num"><span>Time</span><input class="inp" type="datetime-local" value="${esc(TC.fromT)}" data-xi="tcp" data-k="fromT"></label>
        <label class="tl-num"><span>In this zone</span><input class="inp" list="tcZl" value="${esc(TC.from)}" data-xi="tcp" data-k="from" placeholder="local, EST, UTC+2, Tokyo"></label>${xb('Now', 'tcnow', '', 'sm')}<span class="dim" style="font-size:12px" id="tcFromL"></span></div>
      <div id="tcOut" class="mt"></div>
      <div class="row mt"><input class="inp" list="tcZl" style="width:280px" placeholder="Add a zone: EST+3, GMT-5, CET, London, Asia/Seoul" data-xi="tcnz" id="tcNz">${xb('Add', 'tcadd', '', 'pri sm', 'plus')}</div>
      <datalist id="tcZl">${Object.keys(TZA).map(z => `<option value="${z}">`).join('')}${ZONES.map(z => `<option value="${z}">`).join('')}</datalist>`;
    else if (TC.mode === 'dur') body = `<div class="row" style="gap:10px"><input class="inp mono" style="width:200px;font-size:18px" value="${esc(TC.dv)}" data-xi="tcp" data-k="dv"><select class="inp" data-xc="tcdu">${DUR.map(([id, n]) => `<option value="${id}"${id === TC.du ? ' selected' : ''}>${n}</option>`).join('')}</select></div><div id="tcOut" class="mt"></div>`;
    else if (TC.mode === 'diff') body = `<div class="row" style="gap:10px;align-items:flex-end"><label class="tl-num"><span>From</span><input class="inp" type="datetime-local" value="${esc(TC.a)}" data-xi="tcp" data-k="a"></label><label class="tl-num"><span>To</span><input class="inp" type="datetime-local" value="${esc(TC.b)}" data-xi="tcp" data-k="b"></label>${xb('From now', 'tcdnow', '', 'sm')}</div><div id="tcOut" class="mt"></div>`;
    else if (TC.mode === 'add') body = `<div class="row" style="gap:10px;align-items:flex-end"><label class="tl-num"><span>Start</span><input class="inp" type="datetime-local" value="${esc(TC.addD)}" data-xi="tcp" data-k="addD"></label>${xseg([['+', '+ Add'], ['-', '− Subtract']], TC.addOp, 'tcop')}
        <label class="tl-num"><span>How much</span><input class="inp" style="width:220px" placeholder="3 days 4 hours" value="${esc(TC.addA)}" data-xi="tcp" data-k="addA"></label></div><div id="tcOut" class="mt"></div>`;
    else body = `<input class="inp mono" style="width:320px;font-size:16px" placeholder="1700000000 (empty = now)" value="${esc(TC.unix)}" data-xi="tcp" data-k="unix"><div id="tcOut" class="mt"></div>`;
    return head('Time Calculator', 'Convert time zones (like EST → EST+3), turn seconds into hours or years, count the time between dates and more.') +
      `<div class="row mb">${xseg(modes, TC.mode, 'tcmode')}</div><div class="card">${body}</div>`;
  },
  tick() { const o = $i('tcOut'); if (o && o._k !== P.timecalc.key()) { o._k = P.timecalc.key(); tcRun(); } }
};
X.tcmode = t => { TC.mode = t.dataset.v; if (TC.mode === 'diff' && !TC.a) { TC.a = nowLocalStr(); } if (TC.mode === 'add' && !TC.addD) TC.addD = nowLocalStr(); refresh(); };
X.tcp = t => { TC[t.dataset.k] = t.value; tcRun(); };
X.tcdu = t => { TC.du = t.value; tcRun(); };
X.tcop = t => { TC.addOp = t.dataset.v; document.querySelectorAll('[data-x=tcop]').forEach(b => b.classList.toggle('on', b === t)); tcRun(); };
X.tcnow = () => { TC.fromT = nowLocalStr(); TC.from = 'local'; refresh(); tcRun(); };
X.tcdnow = () => { TC.a = nowLocalStr(); refresh(); tcRun(); };
X.tcnz = t => { TC.newZ = t.value; };
X.tcadd = () => { const z = TC.newZ.trim(); if (!z) return; if (!parseZone(z)) return toast('Don\'t know that zone', true); TC.zones.push(z); TC.newZ = ''; try { localStorage.setItem('nx_tc_zones', JSON.stringify(TC.zones)); } catch (e) { } const i = $i('tcNz'); if (i) i.value = ''; refresh(); };
X.tcrm = t => { TC.zones.splice(+t.dataset.i, 1); try { localStorage.setItem('nx_tc_zones', JSON.stringify(TC.zones)); } catch (e) { } refresh(); };
document.addEventListener('keydown', e => { if (page === 'timecalc' && e.target && e.target.id === 'tcNz' && e.key === 'Enter') X.tcadd(); });

/* ================================================================== Code checker */
const CK = { lang: 'auto', code: '', res: null, busy: false, ai: null, aiBusy: false, models: null, model: '' };
try { CK.model = localStorage.getItem('nx_ck_model') || ''; } catch (e) { }
const LANGS = [['auto', 'Auto'], ['python', 'Python'], ['javascript', 'JavaScript'], ['ahk', 'AutoHotkey v2'], ['lua', 'Lua / Luau (Roblox)'], ['json', 'JSON'], ['html', 'HTML'], ['css', 'CSS'], ['csharp', 'C# (Unity)']];
function ckDetect(s) {
  if (/#Requires\s+AutoHotkey|^\s*#SingleInstance|\w+\s*:=\s*Gui\(|^\s*\S+::\s*$|MsgBox\(|SetTimer\(/mi.test(s)) return 'ahk';
  if (/game:GetService|\blocal\s+\w+\s*=|\bend\s*$|\bthen\b|:Connect\(|\belseif\b/m.test(s)) return 'lua';
  if (/using\s+UnityEngine|using\s+System|public\s+class\s+\w+\s*:\s*MonoBehaviour|void\s+(Start|Update)\s*\(/.test(s)) return 'csharp';
  if (/^\s*[{[]/.test(s)) { try { JSON.parse(s); return 'json'; } catch (e) { if (/^\s*\{\s*"/.test(s)) return 'json'; } }
  if (/^\s*<(!doctype|html|div|head|body|span|p|a|script|style)\b/i.test(s)) return 'html';
  if (/^\s*(def |import |from \w+ import|class \w+.*:\s*$|if __name__)|print\(|:\s*\n\s{2,}\S/m.test(s) && !/[;{}]\s*$/m.test(s)) return 'python';
  if (/\b(function|const|let|var)\b|=>|console\.|document\./.test(s)) return 'javascript';
  if (/^[^{]+\{[^}]*:[^}]*;?\s*\}/m.test(s)) return 'css';
  return 'python';
}
const RULES = {
  python: [[/except\s*:/, 'A bare "except:" also catches Ctrl+C and typos. Catch a specific error, e.g. except ValueError:'], [/[=!]=\s*None\b/, 'Use "is None" / "is not None" instead of == None.'],
    [/==\s*(True|False)\b/, 'No need for "== True": just write "if x:" (or "if not x:").'], [/def\s+\w+\([^)]*=\s*(\[\]|\{\}|set\(\))/, 'A list/dict as a default argument is shared between calls. Use None and create it inside.'],
    [/for\s+\w+\s+in\s+range\(len\(/, 'Use enumerate(): for i, item in enumerate(items):'], [/from\s+\S+\s+import\s+\*/, '"import *" hides where names come from. Import what you need.'],
    [/\bopen\([^)]*\)(?!\s*as)/, 'Open files with "with open(...) as f:" so they always get closed.'], [/\beval\(|\bexec\(/, 'eval/exec run any code: risky and slow. Usually there is a safer way.'],
    [/\btype\(\w+\)\s*==/, 'Use isinstance(x, Type) instead of type(x) == Type.'], [/^\t+ +|^ +\t+/, 'Mixed tabs and spaces in the indent.']],
  javascript: [[/[^=!<>]==[^=]/, 'Use === instead of == (== converts types in surprising ways).'], [/[^!]!=[^=]/, 'Use !== instead of !=.'], [/\bvar\s/, 'Use let or const instead of var.'],
    [/console\.log\(/, 'Leftover console.log: remove it when you are done debugging.'], [/\beval\(/, 'eval() runs any code: avoid it.'], [/document\.write\(/, 'document.write is outdated: use DOM methods.'],
    [/innerHTML\s*[+]?=\s*[^'"`]*\+/, 'Building innerHTML from variables can break the page or allow injection: escape it or use textContent.'], [/setTimeout\(\s*['"]/, 'Pass a function to setTimeout, not a string.']],
  ahk: [[/^\s*(MsgBox|Send|Sleep|Run|SetTimer|ToolTip|WinActivate|IfWinActive|SendInput|Click|FileAppend),\s*/i, 'This is AutoHotkey v1 syntax (comma after the command). In v2 it is a function call: MsgBox("hi")'],
    [/%\w+%/, '%var% is v1 style. In v2 write the variable name directly, or "text " var " text".'], [/^\s*#NoEnv\b|^\s*SetBatchLines\b|^\s*StringReplace\b|^\s*IfEqual\b|^\s*SetFormat\b|^\s*Gosub\b/i, 'This command does not exist in AutoHotkey v2.'],
    [/^\s*\w+\s*=\s*[^=]/, 'In v2 use := to assign (a single = is a comparison).'], [/Return\s*$/i, ''], [/\bLoop,\s*\d/i, 'v1 Loop syntax: in v2 write Loop 5 (no comma).']],
  lua: [[/(^|[^.\w])wait\(/, 'wait() is old: use task.wait()'], [/(^|[^.\w])spawn\(/, 'spawn() is old: use task.spawn()'], [/(^|[^.\w])delay\(/, 'delay() is old: use task.delay()'],
    [/:connect\(/, ':connect is deprecated: use :Connect (capital C).'], [/game\.(Players|ReplicatedStorage|ServerStorage|RunService|UserInputService|TweenService|Lighting|Workspace)\b/, 'Use game:GetService("...") instead of game.Service.'],
    [/Instance\.new\(\s*["']\w+["']\s*,/, 'Instance.new with a parent argument is slow: set .Parent last, after the other properties.'], [/!=/, 'Lua uses ~= for "not equal", not !='],
    [/while\s+true\s+do\s*$/, 'An endless loop: make sure it has task.wait() inside or the game will freeze.'], [/\.Changed:Connect/, 'Tip: GetPropertyChangedSignal("Prop") only fires for the property you care about.'],
    [/FindFirstChild\([^)]*\)\.\w/, 'FindFirstChild can return nil: check it before using .Something on it.']],
  csharp: [[/GameObject\.Find\(/, 'GameObject.Find is slow: keep a reference instead (e.g. a [SerializeField] field).'], [/GetComponent<[^>]+>\(\)/, 'If this runs in Update, cache GetComponent in Start/Awake instead.'],
    [/void\s+Update\s*\(\s*\)\s*\{[^}]*Find/, 'Find in Update runs every frame: very slow.'], [/Camera\.main/, 'Camera.main does a search: cache it if used every frame.'], [/==\s*null/, 'For Unity objects, "if (obj)" works too; for normal C#, "is null" is the safest.']],
  json: [], html: [[/<img(?![^>]*\balt=)[^>]*>/i, '<img> without alt text.'], [/style\s*=/i, 'Inline style: a CSS class is easier to change later.']], css: [[/!important/, '!important makes styles hard to override later.']]
};
function ckLuaBlocks(src) {
  const out = [], st = [];
  const lines = src.replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, m => m.replace(/[^\n]/g, ' ')).split('\n');
  lines.forEach((ln, i) => {
    const clean = ln.replace(/--.*$/, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""').replace(/\[(=*)\[.*?\]\1\]/g, '""');
    const toks = clean.match(/\b(function|if|then|elseif|for|while|do|repeat|until|end)\b/g) || [];
    let pendingLoop = false;
    for (const t of toks) {
      if (t === 'function' || t === 'repeat') st.push([t, i + 1]);
      else if (t === 'if') st.push(['if', i + 1]);
      else if (t === 'for' || t === 'while') { st.push([t, i + 1]); pendingLoop = true; }
      else if (t === 'do') { if (pendingLoop) pendingLoop = false; else st.push(['do', i + 1]); }
      else if (t === 'end') { const top = st.pop(); if (!top) out.push({ line: i + 1, sev: 'error', msg: '"end" with nothing to close' }); else if (top[0] === 'repeat') out.push({ line: i + 1, sev: 'error', msg: `"repeat" on line ${top[1]} must close with "until", not "end"` }); }
      else if (t === 'until') { const top = st.pop(); if (!top || top[0] !== 'repeat') out.push({ line: i + 1, sev: 'error', msg: '"until" without a "repeat"' }); }
    }
    if (/^\s*(if|elseif)\b/.test(clean) && !/\bthen\b/.test(clean) && !/\b(and|or|not|==|~=|[<>(,])\s*$/.test(clean)) out.push({ line: i + 1, sev: 'error', msg: '"if" needs "then" at the end' });
    if (/^\s*(for|while)\b/.test(clean) && !/\bdo\b/.test(clean) && !/[,(]\s*$/.test(clean)) out.push({ line: i + 1, sev: 'error', msg: `"${clean.trim().split(/\s/)[0]}" needs "do" at the end` });
  });
  st.forEach(([t, l]) => out.push({ line: l, sev: 'error', msg: `"${t}" on this line is never closed with ${t === 'repeat' ? '"until"' : '"end"'}` }));
  return out;
}
function ckHtml(src) {
  const out = [], st = [], VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr|!doctype)$/i;
  const re = /<\/?([a-zA-Z!][\w-]*)[^>]*?(\/?)>/g;
  let m;
  const lineAt = p => src.slice(0, p).split('\n').length;
  const s2 = src.replace(/<!--[\s\S]*?-->/g, m2 => m2.replace(/[^\n]/g, ' ')).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, m2 => m2.replace(/[^\n<>/a-z]/gi, ' '));
  while ((m = re.exec(s2))) {
    const tag = m[1].toLowerCase(), closing = m[0][1] === '/';
    if (VOID.test(tag) || m[2] === '/') continue;
    if (!closing) st.push([tag, lineAt(m.index)]);
    else { const i = st.map(x => x[0]).lastIndexOf(tag); if (i < 0) out.push({ line: lineAt(m.index), sev: 'error', msg: `</${tag}> closes something that was never opened` }); else { st.splice(i).slice(1).forEach(([t, l]) => out.push({ line: l, sev: 'warn', msg: `<${t}> is never closed` })); } }
  }
  st.forEach(([t, l]) => { if (!/^(html|body|head|p|li|td|tr|th|option)$/.test(t)) out.push({ line: l, sev: 'warn', msg: `<${t}> is never closed` }); });
  return out;
}
function ckBraces(src) {
  const out = [], st = [], pairs = { ')': '(', ']': '[', '}': '{' };
  src.split('\n').forEach((ln, i) => {
    const c = ln.replace(/\/\/.*$|\/\*.*?\*\//g, '').replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
    for (const ch of c) { if ('([{'.includes(ch)) st.push([ch, i + 1]); else if (')]}'.includes(ch)) { const t = st.pop(); if (!t || t[0] !== pairs[ch]) { out.push({ line: i + 1, sev: 'error', msg: `"${ch}" without a matching "${pairs[ch]}"` }); if (t) st.push(t); } } }
  });
  st.forEach(([ch, l]) => out.push({ line: l, sev: 'error', msg: `"${ch}" is never closed` }));
  return out;
}
async function ckRun() {
  const src = CK.code;
  if (!src.trim()) return toast('Paste some code first');
  const lang = CK.lang === 'auto' ? ckDetect(src) : CK.lang;
  CK.busy = true; put('ckRes', '<span class="spin sm"></span> Checking...');
  let issues = [], tool = '';
  try {
    if (lang === 'json') {
      try { JSON.parse(src); tool = 'JSON parser'; } catch (e) { const pm = /position (\d+)/.exec(e.message) || /line (\d+) column (\d+)/.exec(e.message); let line = 1; if (pm && pm.length === 2) line = src.slice(0, +pm[1]).split('\n').length; else if (pm) line = +pm[1]; issues.push({ line, sev: 'error', msg: e.message.replace(/^JSON\.parse: /, '') }); }
      if (/,\s*[}\]]/.test(src)) issues.push({ line: src.slice(0, src.search(/,\s*[}\]]/)).split('\n').length, sev: 'error', msg: 'Trailing comma: JSON does not allow a comma before } or ]' });
    } else if (lang === 'javascript') {
      try { await loadScript('https://cdn.jsdelivr.net/npm/acorn@8/dist/acorn.min.js'); tool = 'acorn'; } catch (e) { }
      if (window.acorn) { try { acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, allowAwaitOutsideFunction: true }); } catch (e) { issues.push({ line: e.loc ? e.loc.line : 1, col: e.loc ? e.loc.column + 1 : 0, sev: 'error', msg: e.message.replace(/\s*\(\d+:\d+\)$/, '') }); } }
      else issues.push(...ckBraces(src));
    } else if (lang === 'python' || lang === 'ahk') {
      const r = await postJ('/api/code/check', { lang, code: src });
      issues = r.issues || []; tool = r.tool || '';
      if (r.note) issues.push({ line: 0, sev: 'info', msg: r.note });
    } else if (lang === 'lua') { issues = ckLuaBlocks(src); tool = 'block checker'; }
    else if (lang === 'html') { issues = ckHtml(src); tool = 'tag checker'; }
    else if (lang === 'css' || lang === 'csharp') { issues = ckBraces(src); tool = 'bracket checker'; }
    const lines = src.split('\n');
    for (const [re, msg] of RULES[lang] || []) {
      if (!msg) continue;
      const hit = lines.findIndex(l => re.test(l));
      if (hit >= 0) { const n = lines.filter(l => re.test(l)).length; issues.push({ line: hit + 1, sev: 'tip', msg: msg + (n > 1 ? ` (${n} places)` : '') }); }
    }
    if (lang === 'lua' && /\bwhile\s+true\s+do\b/.test(src) && !/task\.wait|wait\(|RunService/.test(src)) issues.push({ line: lines.findIndex(l => /while\s+true/.test(l)) + 1, sev: 'error', msg: 'while true loop with no wait: this will freeze Roblox.' });
  } catch (e) { issues.push({ line: 0, sev: 'error', msg: 'Checker failed: ' + e.message }); }
  CK.res = { lang, issues: issues.sort((a, b) => ({ error: 0, warn: 1, tip: 2, info: 3 }[a.sev] - { error: 0, warn: 1, tip: 2, info: 3 }[b.sev]) || a.line - b.line), tool };
  CK.busy = false;
  ckShow();
}
function ckShow() {
  const r = CK.res;
  if (!r) return put('ckRes', '<p class="dim">Paste code and press Check. Errors, warnings and tips show here. Click one to jump to the line.</p>');
  const n = s => r.issues.filter(i => i.sev === s).length, langN = (LANGS.find(l => l[0] === r.lang) || [0, r.lang])[1];
  put('ckRes', `<div class="row mb"><b>${esc(langN)}</b>${r.tool ? `<span class="dim" style="font-size:12px">checked with ${esc(r.tool)}</span>` : ''}<span class="tl-pill bad">${n('error')} errors</span><span class="tl-pill warn">${n('warn')} warnings</span><span class="tl-pill tip">${n('tip')} tips</span></div>
    ${r.issues.length ? r.issues.map(i => `<div class="tl-iss ${i.sev}" data-x="ckline" data-l="${i.line}"><span class="tl-sev">${{ error: 'ERROR', warn: 'WARN', tip: 'TIP', info: 'INFO' }[i.sev]}</span>${i.line ? `<b>line ${i.line}</b>` : ''}<span>${esc(i.msg)}</span></div>`).join('') : '<p class="ok-t" style="font-size:15px">✓ No problems found.</p>'}`);
  ckGutter();
}
function ckGutter() {
  const ta = $i('ckIn'), g = $i('ckGut');
  if (!ta || !g) return;
  const n = ta.value.split('\n').length, bad = new Set(((CK.res && CK.res.issues) || []).filter(i => i.sev === 'error').map(i => i.line));
  g.innerHTML = Array.from({ length: n }, (_, i) => `<i${bad.has(i + 1) ? ' class="bad"' : ''}>${i + 1}</i>`).join('');
  g.scrollTop = ta.scrollTop;
}
const md = s => esc(s).replace(/```(\w*)\n([\s\S]*?)```/g, (_, l, c) => `<pre class="tl-pre">${c}</pre>`).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<h4>$1</h4>').replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>').replace(/\n{2,}/g, '<br><br>');
async function ckModels() {
  try { CK.models = (await getJ('/api/ai/models')).models || []; } catch (e) { CK.models = []; }
  if (CK.models.length && !CK.models.includes(CK.model)) CK.model = CK.models.find(m => /coder|code|qwen|deepseek|llama/i.test(m)) || CK.models[0];
  ckAiBox();
}
function ckAiBox() {
  const m = CK.models;
  put('ckAi', m === null ? '<span class="dim">Looking for local AI...</span>' : !m.length
    ? `<p class="dim" style="margin:0">For "better ways to write it" suggestions, NEXUS can use a free AI that runs on your own PC: install <b>Ollama</b> (ollama.com), then run <code>ollama pull qwen2.5-coder:7b</code> once. ${xb('Check again', 'ckmodels', '', 'sm', 'refresh')}</p>`
    : `<div class="row"><select class="inp" data-xc="ckmodel">${m.map(x => `<option${x === CK.model ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>${xb(CK.aiBusy ? 'Thinking...' : 'Ask AI for improvements', 'ckai', CK.aiBusy ? 'disabled' : '', 'pri', 'tlwand')}</div>
      ${CK.ai ? `<div class="tl-aiout mt">${CK.ai.error ? `<p class="off-t">${esc(CK.ai.error)}</p>` : md(CK.ai.text || '')}</div>` : ''}`);
}
P.code = {
  key: () => 'ck' + CK.lang,
  html() {
    return head('Code Checker', 'Finds errors and suggests better ways to write Python, JavaScript, AutoHotkey, Roblox Lua, JSON, HTML, CSS and C#.') +
    `<div class="card"><div class="row" style="justify-content:space-between"><div class="tl-chips">${LANGS.map(([v, l]) => `<button class="${v === CK.lang ? 'on' : ''}" data-x="cklang" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="row">${xb('Clear', 'ckclear', '', 'sm')}${xb('Check', 'ckrun', '', 'pri', 'check')}</div></div>
      <div class="tl-editor mt"><div class="tl-gut" id="ckGut"></div><textarea class="mono" id="ckIn" data-xi="ckin" spellcheck="false" placeholder="Paste your code here... (Ctrl+Enter to check)">${esc(CK.code)}</textarea></div></div>
    <div class="tl-two mt"><div class="card" id="ckRes"></div><div class="card"><h3 style="margin:0 0 8px">AI suggestions</h3><div id="ckAi"></div></div></div>`;
  },
  tick() {
    const r = $i('ckRes');
    if (r && r._k !== P.code.key()) { r._k = P.code.key(); ckShow(); ckAiBox(); if (CK.models === null) ckModels(); }
    const ta = $i('ckIn');
    if (ta && !ta._w) { ta._w = true; ta.addEventListener('scroll', () => { const g = $i('ckGut'); if (g) g.scrollTop = ta.scrollTop; });
      ta.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('    ', s, ta.selectionEnd, 'end'); CK.code = ta.value; } if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); ckRun(); } }); ckGutter(); }
  }
};
X.cklang = t => { CK.lang = t.dataset.v; refresh(); };
X.ckin = t => { CK.code = t.value; ckGutter(); };
X.ckrun = () => ckRun();
X.ckclear = () => { CK.code = ''; CK.res = null; CK.ai = null; const ta = $i('ckIn'); if (ta) ta.value = ''; ckShow(); ckAiBox(); };
X.ckline = t => { const l = +t.dataset.l, ta = $i('ckIn'); if (!ta || !l) return; const lines = ta.value.split('\n'), s = lines.slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0); ta.focus(); ta.setSelectionRange(s, s + (lines[l - 1] || '').length); ta.scrollTop = Math.max(0, (l - 5) * 19); ckGutter(); };
X.ckmodels = () => { CK.models = null; ckAiBox(); ckModels(); };
X.ckmodel = t => { CK.model = t.value; try { localStorage.setItem('nx_ck_model', CK.model); } catch (e) { } };
X.ckai = async () => {
  if (!CK.code.trim()) return toast('Paste some code first');
  const lang = CK.lang === 'auto' ? ckDetect(CK.code) : CK.lang;
  CK.aiBusy = true; CK.ai = null; ckAiBox();
  try { CK.ai = await postJ('/api/ai/review', { model: CK.model, lang: (LANGS.find(l => l[0] === lang) || [0, lang])[1], code: CK.code }); } catch (e) { CK.ai = { error: e.message }; }
  CK.aiBusy = false; ckAiBox();
};

/* ================================================================== Mordhau practice: training only, nothing touches the game */
const FT = { tab: 'react', rx: { st: 'idle', t0: 0, to: 0, times: [], msg: '' },
  dr: { on: false, locked: false, want: '', t0: 0, to: 0, win: 800, min: 25, hit: 0, tot: 0, streak: 0, best: 0, rts: [], msg: '', mv: [] },
  rg: { on: false, t0: 0, T: 1000, raf: 0, offs: [], msg: '' }, lo: [], duel: [], ping: { busy: false, res: null } };
const ftLoad = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
FT.rx.times = ftLoad('nx_ft_rx', []); FT.lo = ftLoad('nx_ft_lo', []); FT.duel = ftLoad('nx_ft_duel', []);
const ftSave = () => { try { localStorage.setItem('nx_ft_rx', JSON.stringify(FT.rx.times.slice(-50))); localStorage.setItem('nx_ft_lo', JSON.stringify(FT.lo)); localStorage.setItem('nx_ft_duel', JSON.stringify(FT.duel.slice(-200))); } catch (e) { } };
const ftAvg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0;
Object.assign(IC, { tlsword: '<path d="m14.5 17.5 6-6V4h-7.5l-6 6"/><path d="m9 8-6 6 3 3-3 3 2 2 3-3 3 3 6-6"/>' });
NEWPAGES.push(['fight', 'Mordhau Practice', 'tlsword']);
LAYOUT.find(g => g[0] === 'GAMING')[1].push('fight');

const ftTabs = [['react', 'Reaction'], ['dir', 'Parry direction'], ['ring', 'Parry timing'], ['duel', 'Duel tally'], ['lo', 'Loadout notes'], ['ping', 'Connection check']];
P.fight = {
  key: () => 'ft' + FT.tab,
  html() {
    return head('Mordhau Practice', 'Train your reactions and parries, and keep duel stats and loadout notes. Nothing on this page touches Mordhau, so there is no risk to your account.') +
      `<div class="tl-chips mb">${ftTabs.map(([k, n]) => `<button class="${FT.tab === k ? 'on' : ''}" data-x="fttab" data-v="${k}">${n}</button>`).join('')}</div><div id="ftBody">${ftBody()}</div>`;
  },
  tick() { if (FT.tab === 'ring' && !FT.rg.on) { const c = $i('ftCv'); if (c && !c._d) { c._d = 1; ftRgDraw(0); } } }
};
function ftBody() {
  const t = FT.tab;
  if (t === 'react') {
    const ts = FT.rx.times;
    return `<div class="card"><div id="ftRx" class="tl-ft-box" data-x="ftrx" tabindex="0"><b>${ftRxText()}</b></div>
      <div class="row mt" style="gap:22px"><div><span class="lbl">Last</span><div class="mono" style="font-size:20px">${ts.length ? ts[ts.length - 1] + ' ms' : '—'}</div></div><div><span class="lbl">Average (last 10)</span><div class="mono" style="font-size:20px">${ts.length ? ftAvg(ts.slice(-10)) + ' ms' : '—'}</div></div><div><span class="lbl">Best</span><div class="mono" style="font-size:20px">${ts.length ? Math.min(...ts) + ' ms' : '—'}</div></div><button class="btn sm" data-x="ftrxclear">Reset</button></div>
      <p class="dim mt">Click the box (or press Space) to start. When it turns green, press as fast as you can. Under 250 ms is good, under 200 ms is very fast.</p></div>`;
  }
  if (t === 'dir') {
    const d = FT.dr;
    return `<div class="card"><div id="ftDr" class="tl-ft-box" data-x="ftdr" tabindex="0"><b>${ftDrText()}</b></div>
      <div class="row mt" style="gap:14px;flex-wrap:wrap"><label class="dim">Time to answer</label><select class="inp" data-xc="ftwin">${[1500, 1200, 1000, 800, 700, 600, 500, 400].map(v => `<option value="${v}"${v === d.win ? ' selected' : ''}>${v} ms</option>`).join('')}</select>
        <label class="dim">Move at least</label><select class="inp" data-xc="ftmin">${[10, 15, 25, 40, 60, 90].map(v => `<option value="${v}"${v === d.min ? ' selected' : ''}>${v} px</option>`).join('')}</select>
        <span class="dim" id="ftDrS">${ftDrStats()}</span></div>
      <p class="dim mt">Click the box to start (it captures your mouse, press Esc to stop). An arrow shows which way to guard. Move the mouse that way, then <b>right-click</b> to parry, like in the game. It checks the direction you moved just before the click. Right-clicking before the arrow shows counts as a miss.</p></div>`;
  }
  if (t === 'ring') {
    const r = FT.rg;
    return `<div class="card"><div class="row" style="gap:18px;align-items:flex-start"><canvas id="ftCv" width="280" height="280" data-x="ftring" style="cursor:pointer;border-radius:14px;background:var(--bg);border:1px solid var(--line)"></canvas>
      <div class="grow"><div id="ftRgMsg" style="font-size:18px;min-height:30px">${esc(r.msg || 'Click the circle to start.')}</div>
      <div class="row mt" style="gap:12px"><label class="dim">Ring time</label><select class="inp" data-xc="ftT">${[600, 800, 1000, 1300, 1600].map(v => `<option value="${v}"${v === r.T ? ' selected' : ''}>${v} ms</option>`).join('')}</select></div>
      <div class="mt" id="ftRgS">${ftRgStats()}</div>
      <p class="dim mt">A ring shrinks towards the middle circle. <b>Right-click</b> (or press Space) at the exact moment it lands. It shows how many milliseconds early or late you were. This trains your sense of timing for parries.</p></div></div></div>`;
  }
  if (t === 'duel') {
    const d = FT.duel, w = d.filter(x => x.w).length, l = d.length - w;
    let st = 0; for (let i = d.length - 1; i >= 0 && d[i].w === d[d.length - 1].w; i--) st++;
    return `<div class="card mb"><div class="row" style="gap:10px;flex-wrap:wrap"><input class="inp" id="ftdN" placeholder="Opponent or weapon (optional)" style="width:240px"><button class="btn" data-x="ftdw">Won</button><button class="btn" data-x="ftdl">Lost</button><button class="btn sm" data-x="ftdundo">Undo last</button><button class="btn sm" data-x="ftdclear">Reset all</button></div>
      <div class="row mt" style="gap:26px"><div><span class="lbl">Record</span><div class="mono" style="font-size:22px">${w} - ${l}</div></div><div><span class="lbl">Win rate</span><div class="mono" style="font-size:22px">${d.length ? Math.round(w * 100 / d.length) + '%' : '—'}</div></div><div><span class="lbl">Streak</span><div class="mono" style="font-size:22px">${d.length ? (d[d.length - 1].w ? 'W' : 'L') + st : '—'}</div></div></div></div>
      <div class="card">${d.length ? d.slice(-15).reverse().map(x => `<div class="tl-row"><b style="width:24px;color:${x.w ? '#3c6' : '#d55'}">${x.w ? 'W' : 'L'}</b><div class="grow"><span>${esc(x.n || '—')}</span></div><span class="dim">${new Date(x.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') : '<p class="dim">Press Won or Lost after each duel. Add who or what you fought to spot what beats you.</p>'}</div>`;
  }
  if (t === 'lo') {
    return `<div class="card mb"><span class="lbl">Save a loadout or a note</span><div class="row mt" style="gap:8px;flex-wrap:wrap"><input class="inp" id="ftlN" placeholder="Name (e.g. Duel sword)" style="width:200px"><input class="inp" id="ftlW" placeholder="Weapon / armor / perks" style="flex:1;min-width:200px"></div>
      <textarea class="inp mt" id="ftlO" placeholder="Notes: what it is good against, tips, what to change…" style="width:100%;height:80px;padding:8px 12px"></textarea><div class="mt"><button class="btn" data-x="ftladd">Save</button></div></div>
    <div class="card">${FT.lo.length ? FT.lo.map((c, i) => `<div class="tl-row"><div class="grow"><b>${esc(c.n)}</b>${c.w ? `<span>${esc(c.w)}</span>` : ''}${c.o ? `<span style="white-space:pre-wrap">${esc(c.o)}</span>` : ''}</div><button class="btn sm" data-x="ftldel" data-i="${i}">Delete</button></div>`).join('') : '<p class="dim">Nothing saved yet.</p>'}</div>`;
  }
  const p = FT.ping;
  return `<div class="card"><div class="row" style="gap:12px"><button class="btn" data-x="ftping"${p.busy ? ' disabled' : ''}>${p.busy ? 'Testing…' : 'Test my connection'}</button><span class="dim">Takes about 10 seconds.</span></div>
    <div class="mt" id="ftPingO">${p.res ? ftPingHtml(p.res) : '<span class="dim">Measures your delay to the internet and how steady it is. It does not measure the delay to a Mordhau server, but a bad result here will make parries feel late everywhere.</span>'}</div></div>`;
}
function ftPingHtml(r) {
  if (!r.n) return '<span style="color:#d55">No answer. Check your internet connection.</span>';
  const v = r.avg < 40 && r.jit < 12 ? 'Good' : r.avg < 80 && r.jit < 25 ? 'OK' : 'Rough';
  return `<div class="row" style="gap:26px"><div><span class="lbl">Average</span><div class="mono" style="font-size:22px">${r.avg} ms</div></div><div><span class="lbl">Best</span><div class="mono" style="font-size:22px">${r.min} ms</div></div><div><span class="lbl">Worst</span><div class="mono" style="font-size:22px">${r.max} ms</div></div><div><span class="lbl">Jitter</span><div class="mono" style="font-size:22px">${r.jit} ms</div></div><div><span class="lbl">Verdict</span><div style="font-size:22px">${v}</div></div></div><p class="dim mt">${r.n} of ${r.sent} replies came back. Jitter is how much the delay jumps around: low is better than a low average.</p>`;
}
const ftRefresh = () => { const b = $i('ftBody'); if (b) b.innerHTML = ftBody(); };
X.fttab = t => { ftStop(); FT.tab = t.dataset.v; refresh(); };
function ftStop() { clearTimeout(FT.rx.to); clearTimeout(FT.dr.to); cancelAnimationFrame(FT.rg.raf); FT.rx.st = 'idle'; FT.rg.on = false; ftDrOff(); }
/* ---- reaction ---- */
function ftRxText() { const r = FT.rx; return r.st === 'wait' ? 'Wait for green…' : r.st === 'go' ? 'NOW!' : r.msg || 'Click here or press Space to start'; }
function ftRxPaint() { const e = $i('ftRx'); if (!e) return; e.className = 'tl-ft-box' + (FT.rx.st === 'go' ? ' go' : FT.rx.st === 'wait' ? ' wait' : ''); e.innerHTML = `<b>${ftRxText()}</b>`; }
function ftRxHit() {
  const r = FT.rx;
  if (r.st === 'wait') { clearTimeout(r.to); r.st = 'idle'; r.msg = 'Too early! Click to try again.'; return ftRxPaint(); }
  if (r.st === 'go') { const ms = Math.round(performance.now() - r.t0); r.times.push(ms); r.st = 'idle'; r.msg = ms + ' ms. Click to go again.'; ftSave(); ftRefresh(); return; }
  r.st = 'wait'; ftRxPaint();
  r.to = setTimeout(() => { r.st = 'go'; r.t0 = performance.now(); ftRxPaint(); }, 1200 + Math.random() * 2800);
}
X.ftrx = ftRxHit;
X.ftrxclear = () => { FT.rx.times = []; FT.rx.msg = ''; ftSave(); ftRefresh(); };
/* ---- direction: mouse flick + right click ---- */
const FT_DIRS = [['left', '←'], ['right', '→'], ['up', '↑'], ['down', '↓']];
const ftArrow = k => FT_DIRS.find(x => x[0] === k)[1];
function ftDrText() { const d = FT.dr; return d.on ? (d.want ? `<span style="font-size:64px">${ftArrow(d.want)}</span>` : d.msg || 'Get ready…') : d.msg || 'Click here to start'; }
function ftDrStats() { const d = FT.dr; return `Right ${d.hit}/${d.tot} · streak ${d.streak} (best ${d.best})${d.rts.length ? ' · average ' + ftAvg(d.rts.slice(-20)) + ' ms' : ''}`; }
function ftDrPaint() { const e = $i('ftDr'), s = $i('ftDrS'); if (e) { e.className = 'tl-ft-box' + (FT.dr.on && FT.dr.want ? ' go' : ''); e.innerHTML = `<b>${ftDrText()}</b>`; } if (s) s.textContent = ftDrStats(); }
function ftDrOff() { const d = FT.dr; clearTimeout(d.to); d.on = false; d.want = ''; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } }
function ftDrNext() {
  const d = FT.dr; if (!d.on) return;
  if (page !== 'fight' || FT.tab !== 'dir') return ftDrOff();
  d.want = ''; d.mv = []; ftDrPaint();
  d.to = setTimeout(() => { d.want = FT_DIRS[Math.floor(Math.random() * 4)][0]; d.t0 = performance.now(); d.mv = []; ftDrPaint(); d.to = setTimeout(() => ftDrDone(false, 'Too slow'), d.win); }, 700 + Math.random() * 1600);
}
function ftDrDone(ok, why, ms) {
  const d = FT.dr; if (!d.on) return;
  clearTimeout(d.to); d.tot++;
  if (ok) { d.hit++; d.streak++; d.best = Math.max(d.best, d.streak); d.rts.push(ms); } else d.streak = 0;
  d.want = ''; d.msg = ok ? `Good! ${ms} ms` : why; ftDrPaint();
  d.to = setTimeout(ftDrNext, 450);
}
function ftDrClick() {                                // right mouse button pressed
  const d = FT.dr; if (!d.on) return;
  if (!d.want) return ftDrDone(false, 'Too early: wait for the arrow');
  const now = performance.now(); let dx = 0, dy = 0;
  d.mv.forEach(m => { if (now - m.t <= 350) { dx += m.x; dy += m.y; } });
  const ax = Math.abs(dx), ay = Math.abs(dy), big = Math.max(ax, ay);
  if (big < d.min) return ftDrDone(false, 'No flick: move the mouse first, then right-click');
  const got = ax >= ay ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  if (got !== d.want) return ftDrDone(false, `Wrong way: you moved ${ftArrow(got)}`);
  ftDrDone(true, '', Math.round(now - d.t0));
}
X.ftdr = () => {
  const d = FT.dr;
  if (d.on) { ftDrOff(); d.msg = 'Stopped. Click to start again.'; return ftDrPaint(); }
  d.on = true; d.hit = d.tot = d.streak = 0; d.rts = []; d.msg = '';
  const box = $i('ftDr');
  try { const p = box && box.requestPointerLock && box.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
  ftDrNext();
};
X.ftwin = t => { FT.dr.win = +t.value; };
X.ftmin = t => { FT.dr.min = +t.value; };
/* ---- timing ring ---- */
function ftRgStats() { const o = FT.rg.offs; if (!o.length) return '<span class="dim">No tries yet.</span>'; return `<span class="mono">Last ${o[o.length - 1] > 0 ? '+' : ''}${o[o.length - 1]} ms</span> · average miss ${ftAvg(o.slice(-10).map(Math.abs))} ms · best ${Math.min(...o.map(Math.abs))} ms<br><span class="dim">Minus means early, plus means late.</span>`; }
function ftRgDraw(now) {
  const cv = $i('ftCv'); if (!cv) return;
  const c = cv.getContext('2d'), r = FT.rg, cs = getComputedStyle(document.documentElement), acc = cs.getPropertyValue('--accent').trim() || '#6cf', dim = cs.getPropertyValue('--dim').trim() || '#888';
  c.clearRect(0, 0, 280, 280);
  c.lineWidth = 3; c.strokeStyle = dim; c.beginPath(); c.arc(140, 140, 40, 0, 7); c.stroke();
  if (r.on) { const p = Math.min(1.25, (now - r.t0) / r.T), rad = 130 - 90 * p; c.strokeStyle = acc; c.lineWidth = 5; c.beginPath(); c.arc(140, 140, Math.max(6, rad), 0, 7); c.stroke(); }
}
function ftRgLoop() { const r = FT.rg; if (!r.on) return ftRgDraw(0); const n = performance.now(); ftRgDraw(n); if (n - r.t0 > r.T * 1.25) { r.on = false; r.msg = 'Too slow. Click to try again.'; const m = $i('ftRgMsg'); if (m) m.textContent = r.msg; return ftRgDraw(0); } r.raf = requestAnimationFrame(ftRgLoop); }
function ftRgHit() {
  const r = FT.rg;
  if (!r.on) { r.on = true; r.t0 = performance.now(); r.msg = 'Right-click when it lands!'; const m = $i('ftRgMsg'); if (m) m.textContent = r.msg; return ftRgLoop(); }
  const off = Math.round(performance.now() - r.t0 - r.T); r.on = false; cancelAnimationFrame(r.raf); r.offs.push(off); ftRgDraw(0);
  r.msg = Math.abs(off) <= 40 ? `Perfect! (${off > 0 ? '+' : ''}${off} ms)` : `${Math.abs(off)} ms ${off < 0 ? 'early' : 'late'}`;
  const m = $i('ftRgMsg'), s = $i('ftRgS'); if (m) m.textContent = r.msg; if (s) s.innerHTML = ftRgStats();
}
X.ftring = ftRgHit;
X.ftT = t => { FT.rg.T = +t.value; };
/* ---- duel tally ---- */
const ftDuel = w => { const n = (($i('ftdN') || {}).value || '').trim(); FT.duel.push({ w, n, t: Date.now() }); ftSave(); ftRefresh(); };
X.ftdw = () => ftDuel(true); X.ftdl = () => ftDuel(false);
X.ftdundo = () => { FT.duel.pop(); ftSave(); ftRefresh(); };
X.ftdclear = () => { FT.duel = []; ftSave(); ftRefresh(); };
/* ---- loadout notes ---- */
X.ftladd = () => { const g = id => (($i(id) || {}).value || '').trim(), n = g('ftlN'); if (!n) return toast('Give it a name', true); FT.lo.push({ n, w: g('ftlW'), o: g('ftlO') }); ftSave(); ftRefresh(); };
X.ftldel = t => { FT.lo.splice(+t.dataset.i, 1); ftSave(); ftRefresh(); };
/* ---- connection check ---- */
X.ftping = async () => {
  const p = FT.ping; if (p.busy) return; p.busy = true; ftRefresh();
  const ts = [], N = 12;
  for (let i = 0; i < N; i++) {
    const t0 = performance.now();
    try { await fetch('https://www.cloudflare.com/cdn-cgi/trace?x=' + Date.now() + i, { mode: 'no-cors', cache: 'no-store' }); ts.push(performance.now() - t0); } catch (e) { }
    await new Promise(r => setTimeout(r, 350));
  }
  const rs = ts.map(Math.round), avg = ftAvg(rs);
  p.res = { sent: N, n: rs.length, avg, min: rs.length ? Math.min(...rs) : 0, max: rs.length ? Math.max(...rs) : 0, jit: rs.length > 1 ? Math.round(rs.slice(1).reduce((s, v, i) => s + Math.abs(v - rs[i]), 0) / (rs.length - 1)) : 0 };
  p.busy = false; if (page === 'fight' && FT.tab === 'ping') ftRefresh();
};
/* ---- input: only while this page is open ---- */
window.addEventListener('keydown', e => {
  if (page !== 'fight' || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.key !== ' ') return;
  const tg = e.target; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
  e.preventDefault(); if (FT.tab === 'react') ftRxHit(); else if (FT.tab === 'ring') ftRgHit();
});
window.addEventListener('mousemove', e => { const d = FT.dr; if (page === 'fight' && d.on && (e.movementX || e.movementY)) { d.mv.push({ t: performance.now(), x: e.movementX, y: e.movementY }); if (d.mv.length > 400) d.mv.splice(0, 200); } });
window.addEventListener('mousedown', e => {
  if (page !== 'fight' || e.button !== 2) return;
  if (FT.tab === 'dir' && FT.dr.on) { e.preventDefault(); ftDrClick(); } else if (FT.tab === 'ring' && FT.rg.on) { e.preventDefault(); ftRgHit(); }
});
window.addEventListener('contextmenu', e => { if (page === 'fight' && ((FT.tab === 'dir' && FT.dr.on) || FT.tab === 'ring')) e.preventDefault(); });
try { document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && FT.dr.on && page === 'fight') { ftDrOff(); FT.dr.msg = 'Stopped. Click to start again.'; ftDrPaint(); } }); } catch (e) { }

/* ================================================================== Game Tools: Roblox rejoin + cleanup, VR launch helper, mod manager */
const GT = { tab: 'roblox', rb: null, vr: null, games: null, game: '', mods: null, q: '', dupOnly: false, more: 1, busy: false };
Object.assign(IC, { tlwrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>' });
NEWPAGES.push(['gtools', 'Game Tools', 'tlwrench']);
LAYOUT.find(g => g[0] === 'GAMING')[1].push('gtools');
const gtDot = on => `<i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${on ? '#3c6' : '#777'};margin-right:7px"></i>`;
const gtLoad = async (what, force) => {
  try {
    if (what === 'rb') GT.rb = await getJ('/api/gt/roblox');
    if (what === 'vr') GT.vr = await getJ('/api/gt/vr');
    if (what === 'games') { GT.games = (await getJ('/api/gt/mods')).games || []; if (!GT.game && GT.games.length) GT.game = GT.games[0].id; }
    if (what === 'mods') GT.mods = await getJ('/api/gt/mods?game=' + encodeURIComponent(GT.game));
  } catch (e) { if (what === 'rb') GT.rb = { error: e.message }; if (what === 'vr') GT.vr = { error: e.message }; if (what === 'games') GT.games = []; if (what === 'mods') GT.mods = { error: e.message, game: GT.game }; }
  if (page === 'gtools') refresh();
};
P.gtools = {
  key: () => 'gt' + MV,
  html() {
    return head('Game Tools', 'Helpers for specific games. Nothing here launches a game by itself.',
      `<div class="row">${xseg([['roblox', 'Roblox'], ['vr', 'VR helper'], ['mods', 'Mod manager']], GT.tab, 'gttab')}${xb('', 'gtref', 'title="Refresh"', 'sm', 'refresh')}</div>`) +
      (GT.tab === 'roblox' ? gtRoblox() : GT.tab === 'vr' ? gtVr() : gtMods());
  }
};
function gtRoblox() {
  if (!GT.rb) { gtLoad('rb'); return '<div class="empty">Reading Roblox\'s logs...</div>'; }
  const r = GT.rb;
  if (r.error) return `<div class="card empty">${esc(r.error)}</div>`;
  if (!r.found) return '<div class="card empty" style="padding:40px">Roblox logs were not found on this PC.</div>';
  const l = r.last;
  return `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Rejoin your last game</h3><p>Read from Roblox's own log from your last session</p></div></div>
    ${l ? `<div style="font-size:18px;margin:6px 0"><b>${esc(l.name || 'Place ' + l.place)}</b></div><p class="dim" style="margin:0 0 14px;font-size:12.5px">${ago(l.when)}${l.job ? ' · same server if it is still running, otherwise a new one' : ' · the exact server was not in the log, so this joins a new one'}</p>
      ${xb('Rejoin', 'gtrejoin', '', 'pri', 'play')}` : '<p class="dim">No earlier game found in the logs yet.</p>'}</div>
    <div class="card"><div class="card-h"><div><h3>Clean up</h3><p>Old log files and Roblox's temporary cache. Your settings and games are not touched.</p></div></div>
      <div class="row mt" style="gap:26px"><div><span class="lbl">Logs</span><div class="mono" style="font-size:20px">${esc(r.logsH)}</div></div><div><span class="lbl">Temp cache</span><div class="mono" style="font-size:20px">${esc(r.tempH)}</div></div></div>
      ${r.running ? '<p class="warn-t mt" style="font-size:12.5px">Roblox is running. Files it is using are skipped.</p>' : ''}
      <div class="mt">${xb('Clean up', 'gtclean', '', '', 'trash')}</div><p class="dim mt" style="font-size:12px">The newest 3 logs are kept so the rejoin button keeps working.</p></div></div>`;
}
X.gtrejoin = async () => { try { const r = await postJ('/api/gt/roblox/rejoin', {}); if (r.error) throw new Error(r.error); toast(r.sameServer ? 'Rejoining the same server...' : 'Joining the game...'); } catch (e) { toast(e.message, true); } };
X.gtclean = async () => { try { const r = await postJ('/api/gt/roblox/clean', {}); toast('Freed ' + r.freedH); GT.rb = null; refresh(); } catch (e) { toast(e.message, true); } };
function gtVr() {
  if (!GT.vr) { gtLoad('vr'); return '<div class="empty">Checking...</div>'; }
  const v = GT.vr;
  if (v.error) return `<div class="card empty">${esc(v.error)}</div>`;
  const row = (on, n, d) => `<div class="tl-row"><div class="grow"><b>${gtDot(on)}${n}</b><span>${d}</span></div></div>`;
  return `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Status</h3><p>What is running right now</p></div></div>
      ${row(v.steam, 'Steam', v.steam ? 'running' : 'not running')}${row(v.steamvr, 'SteamVR', v.steamvr ? 'running' : 'not running')}
      ${row(v.meta, 'Meta / Oculus app', v.meta ? 'running' : 'not running')}${row(v.vd, 'Virtual Desktop streamer', v.vd ? 'running' : 'not running')}${row(v.alvr, 'ALVR', v.alvr ? 'running' : 'not running')}
      <p class="dim mt" style="font-size:12px">NEXUS can see which programs run, but not whether your headset is connected: that shows in SteamVR's own window.</p></div>
    <div class="card"><div class="card-h"><div><h3>Start in the right order</h3><p>1. Start your headset link (Quest Link, Air Link or Virtual Desktop)<br>2. Start SteamVR<br>3. Start the game</p></div></div>
      <div class="row mt">${xa(v.steamvr ? 'SteamVR is running' : 'Start SteamVR', 'x_open', 'steam://rungameid/250820', v.steamvr ? '' : 'pri', 'play')}${xb('Stop SteamVR', 'gtvrstop', v.steamvr ? '' : 'disabled', 'bad')}</div>
      ${v.games.filter(g => g.appid !== '250820').length ? `<span class="lbl mt">Your VR games</span>${v.games.filter(g => g.appid !== '250820').map(g => `<div class="tl-row"><div class="grow"><b>${esc(g.name)}</b></div>${xa('Play', 'x_open', 'steam://rungameid/' + g.appid, 'sm', 'play')}</div>`).join('')}` : ''}</div></div>`;
}
X.gtvrstop = async () => { try { await postJ('/api/gt/vr/stop', {}); toast('SteamVR stopped'); GT.vr = null; refresh(); } catch (e) { toast(e.message, true); } };
function gtMods() {
  if (!GT.games) { gtLoad('games'); return '<div class="empty">Looking for mod folders...</div>'; }
  if (!GT.games.length) return '<div class="card empty" style="padding:40px">None of the supported games (Garry\'s Mod, Lethal Company, Project Zomboid, BeamNG.drive) are installed.</div>';
  if (!GT.mods || GT.mods.game !== GT.game) { if (!GT.mods || GT.mods.game !== GT.game) gtLoad('mods'); return `<div class="row mb">${xseg(GT.games.map(g => [g.id, esc(g.name)]), GT.game, 'gtgame')}</div><div class="empty">Reading mods...</div>`; }
  const m = GT.mods;
  if (m.error) return `<div class="card empty">${esc(m.error)}</div>`;
  const q = GT.q.toLowerCase();
  let items = m.items.filter(i => (!q || (i.title || i.name).toLowerCase().includes(q)) && (!GT.dupOnly || i.dup));
  const shown = items.slice(0, 80 * GT.more);
  return `<div class="row mb" style="justify-content:space-between;flex-wrap:wrap;gap:10px">${xseg(GT.games.map(g => [g.id, esc(g.name)]), GT.game, 'gtgame')}<div class="row"><input class="inp" placeholder="Search mods..." data-xi="gtq" value="${esc(GT.q)}" style="width:200px">${xb(GT.dupOnly ? 'Showing possible duplicates' : 'Possible duplicates (' + m.dups + ')', 'gtdup', '', GT.dupOnly ? 'pri sm' : 'sm')}</div></div>
    <div class="card"><div class="card-h"><div><h3>${esc(m.label)}</h3><p>${m.items.filter(i => i.on).length} mods on · ${esc(m.total)}. "Switch off" moves a mod to a "_disabled" folder next to the original, so nothing is deleted. Workshop items are managed by Steam, so unsubscribe from them there.</p></div></div>
    ${shown.length ? shown.map(i => `<div class="tl-row" style="${i.on ? '' : 'opacity:.55'}"><div class="grow"><b style="white-space:normal">${esc(i.title || i.name)}</b><span>${esc(i.src)}${i.title ? ' · ' + esc(i.name) : ''} · ${esc(i.sizeH)} · ${ago(i.mtime)}${i.dup ? ' · <span class="warn-t">possible duplicate</span>' : ''}${i.on ? '' : ' · switched off'}</span></div>
      ${i.wid ? xa('', 'x_open', 'https://steamcommunity.com/sharedfiles/filedetails/?id=' + i.wid, 'sm', 'ext', 'title="Workshop page"') : ''}${xa('', 'x_show', i.path, 'sm', 'folder', 'title="Show in folder"')}
      ${i.can ? xb(i.on ? 'Switch off' : 'Switch on', 'gtmod', `data-p="${esc(i.path)}" data-to="${i.on ? 'off' : 'on'}"`, 'sm') : ''}</div>`).join('') : '<p class="dim">No mods match.</p>'}
    ${items.length > shown.length ? `<div class="mt">${xb('Show more (' + (items.length - shown.length) + ' left)', 'gtmore', '', 'sm')}</div>` : ''}</div>`;
}
X.gttab = t => { GT.tab = t.dataset.v; refresh(); };
X.gtref = () => { GT.rb = null; GT.vr = null; GT.games = null; GT.mods = null; refresh(); };
X.gtgame = t => { GT.game = t.dataset.v; GT.mods = null; GT.more = 1; refresh(); };
X.gtq = t => { GT.q = t.value; clearTimeout(X._gtq); X._gtq = setTimeout(() => { refresh(); const i = document.querySelector('[data-xi=gtq]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); };
X.gtdup = () => { GT.dupOnly = !GT.dupOnly; refresh(); };
X.gtmore = () => { GT.more++; refresh(); };
X.gtmod = async t => { try { const r = await postJ('/api/gt/mods/toggle', { path: t.dataset.p, to: t.dataset.to }); if (r.error) throw new Error(r.error); toast(t.dataset.to === 'off' ? 'Switched off' : 'Switched on'); GT.mods = null; refresh(); } catch (e) { toast(e.message, true); } };

/* ================================================================== Overlay page: key remap (button, no hotkey) */
(() => {
  const ov = P.overlay;
  P.overlay = {
    key: s => ov.key(s) + JSON.stringify(s.km),
    html: s => {
      const k = s.km || { on: 0, from: '', to: '' };
      const F = k.from.split(','), T = k.to.split(','); const nm = c => c.startsWith('np') ? 'Keypad ' + c.slice(2) : c.toUpperCase(); const pairs = F.map((c, i) => `<span class="badge acc" style="margin:2px">${esc(nm(c))} &rarr; ${esc(nm(T[i] || '?'))}</span>`).join('');
      return ov.html(s) + `<div class="card mt"><div class="card-h"><div><h3>Key remap</h3><p>While it is on, pressing a key in the left box sends the key in the same spot of the right box. No hotkey, just this button.</p></div>${xa(k.on ? 'Turn off' : 'Turn on', 'x_km_toggle', '', k.on ? '' : 'pri', 'zap')}</div>
        <div class="row"><span class="lbl">Press</span><input class="inp mono" style="width:160px" id="kmFrom" data-xc="kmset" value="${esc(k.from)}" maxlength="60" autocomplete="off">
        <span class="lbl">Sends</span><input class="inp mono" style="width:160px" id="kmTo" data-xc="kmset" value="${esc(k.to)}" maxlength="60" autocomplete="off"><span class="badge ${k.on ? 'ok' : ''}"><i></i>${k.on ? 'ON' : 'OFF'}</span></div>
        <div class="row mt" style="flex-wrap:wrap">${pairs}</div>
        <p class="dim" style="font-size:12px;margin:10px 0 0">Separate keys with commas. Letters and top-row numbers are just the key (a, s, 5). Keypad keys are np0 to np9 and np. and work with NumLock on or off. Same amount in both boxes, keypad on the Press side only. It pauses while this hub window is in front so you can still type here.</p></div>`;
    }
  };
  X.kmset = () => doCmd('x_km_set', document.getElementById('kmFrom').value + '|' + document.getElementById('kmTo').value);
})();

/* ================================================================== customize the sidebar (like Discord) */
// Drag categories and tabs to reorder them, drop a tab on another category to move it, rename with the pencil,
// hide a tab with the eye (Ctrl+K still finds it, the Hidden tabs list brings it back), add and delete categories.
// Everything is saved in this browser (nx_layout, nx_hidden, nx_tabnames); Reset puts the original layout back.
const nlGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const nlPut = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
NL.hidden = nlGet('nx_hidden', []); NL.names = nlGet('nx_tabnames', {});
Object.assign(IC, { nlgrip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>' });
if (!document.getElementById('nl-css')) {
  const st = document.createElement('style'); st.id = 'nl-css';
  st.textContent = `
.nl-open{display:flex;align-items:center;gap:10px;width:100%;margin-top:14px;padding:7px 10px;border:1px dashed var(--line);border-radius:9px;background:none;color:var(--dim);font:inherit;font-size:12px;cursor:pointer}
.nl-open:hover{color:var(--text);border-color:var(--accent)}
.nl-open svg{width:15px;height:15px}
.nl-bar{padding:10px;border-radius:10px;background:var(--panel2);border:1px solid var(--line);margin:2px 0 10px}
.nl-bar b{display:block;font-size:13px}
.nl-bar > span{display:block;font-size:11px;color:var(--dim);margin:3px 0 9px;line-height:1.4}
.nl-btns{display:flex;gap:6px;flex-wrap:wrap}
.nl-btns button{display:flex;align-items:center;gap:5px;padding:5px 10px;border-radius:8px;border:1px solid var(--line);background:none;color:var(--text);font:inherit;font-size:12px;cursor:pointer}
.nl-btns button:hover{border-color:var(--accent)}
.nl-btns button svg{width:13px;height:13px}
.nl-btns .nl-pri{background:var(--accent);border-color:var(--accent);color:#000;font-weight:700}
.nl-g{border-radius:10px;margin-bottom:6px}
.nl-gh{display:flex;align-items:center;gap:6px;padding:7px 6px;font:600 10px var(--mono);letter-spacing:1.4px;color:var(--dim);cursor:grab;border-radius:8px;user-select:none}
.nl-gh:hover{background:color-mix(in srgb,var(--panel2) 80%,transparent);color:var(--text)}
.nl-gn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nl-gh em{font-style:normal;font-size:10px;opacity:.6;padding:0 6px;border-radius:8px;background:var(--panel2)}
.nl-t{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;cursor:grab;font-size:13px;color:color-mix(in srgb,var(--text) 80%,var(--dim));user-select:none}
.nl-t:hover{background:color-mix(in srgb,var(--panel2) 80%,transparent);color:var(--text)}
.nl-t > svg{width:16px;height:16px;flex:none}
.nl-t > span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nl-grip svg{width:12px;height:12px;opacity:.45;display:block}
.nl-b{display:grid;place-items:center;padding:3px;border:0;border-radius:6px;background:none;color:var(--dim);opacity:.55;cursor:pointer;flex:none}
.nl-b svg{width:14px;height:14px}
.nl-b:hover{opacity:1;color:var(--text);background:var(--panel2)}
.nl-b.dng:hover{color:#ff5d6c}
.nl-in{flex:1;min-width:0;background:var(--bg);border:1px solid var(--accent);color:var(--text);border-radius:6px;padding:3px 6px;font:inherit;outline:none;letter-spacing:0}
.nl-empty{padding:8px 10px;font-size:12px;color:var(--dim);border:1px dashed var(--line);border-radius:8px;margin:2px 4px}
.nl-hid{margin-top:12px;padding-top:6px;border-top:1px solid var(--line)}
.nl-hh{font:600 10px var(--mono);letter-spacing:1.4px;color:var(--dim);padding:6px 6px 4px}
.nl-hid .nl-t{cursor:default;opacity:.75}
.nl-drag{opacity:.35}
.nl-t.nl-ib{box-shadow:0 -2px 0 var(--accent)}
.nl-t.nl-ia{box-shadow:0 2px 0 var(--accent)}
.nl-g.nl-ib{box-shadow:0 -3px 0 var(--accent)}
.nl-g.nl-ia{box-shadow:0 3px 0 var(--accent)}
.nl-it{background:color-mix(in srgb,var(--accent) 20%,transparent)!important}`;
  document.head.appendChild(st);
}
const nlSync = () => { LAYOUT.length = 0; NAV.forEach(([g, items]) => LAYOUT.push([g, items.map(x => x[0])])); };
function nlCommit() {
  NL.user = true;
  relayout();
  nlPut('nx_layout', NAV.map(([g, items]) => [g, items.map(x => x[0])]));
  buildNav();
}
function nlMoveTab(id, toG, ref, pos) {
  if (ref === id) return;
  nlSync();
  LAYOUT.forEach(g => { const i = g[1].indexOf(id); if (i > -1) g[1].splice(i, 1); });
  const tg = LAYOUT.find(g => g[0] === toG); if (!tg) return;
  if (ref && tg[1].indexOf(ref) > -1) tg[1].splice(tg[1].indexOf(ref) + (pos === 'after' ? 1 : 0), 0, id);
  else if (pos === 'top') tg[1].unshift(id);
  else tg[1].push(id);
  nlCommit();
}
function nlMoveGroup(name, ref, pos) {
  if (ref === name) return;
  nlSync();
  const i = LAYOUT.findIndex(g => g[0] === name); if (i < 0) return;
  const g = LAYOUT.splice(i, 1)[0];
  const j = LAYOUT.findIndex(x => x[0] === ref);
  if (j < 0) LAYOUT.push(g); else LAYOUT.splice(j + (pos === 'after' ? 1 : 0), 0, g);
  nlCommit();
}
function nlAddGroup() {
  nlSync();
  let n = 'NEW CATEGORY', i = 1;
  while (LAYOUT.some(g => g[0] === n)) n = 'NEW CATEGORY ' + (++i);
  LAYOUT.push([n, []]);
  NL.ren = { k: 'g', id: n };
  nlCommit();
  const nav = $i('nav'); if (nav) nav.scrollTop = nav.scrollHeight;
}
function nlDelGroup(name) {
  nlSync();
  const i = LAYOUT.findIndex(g => g[0] === name); if (i < 0) return;
  const g = LAYOUT[i];
  if (g[1].length) {                                         // its tabs are kept: they move to UNSORTED, in the same spot
    let u = LAYOUT.find(x => x[0] === 'UNSORTED');
    if (u === g) { u = LAYOUT[i - 1] || LAYOUT[i + 1]; if (!u) return toast('Nowhere to move those tabs to', true); }
    else if (!u) { u = ['UNSORTED', []]; LAYOUT.splice(i, 0, u); }
    u[1].push(...g[1]);
    toast(`Moved ${g[1].length} tab${g[1].length === 1 ? '' : 's'} to ${u[0]}`);
  }
  LAYOUT.splice(LAYOUT.indexOf(g), 1);
  nlCommit();
}
function nlRenCommit(k, id, val) {
  NL.ren = null;
  val = String(val || '').trim();
  if (k === 'g') {
    val = val.toUpperCase().slice(0, 24);
    if (!val || val === id) return buildNav();
    if (NAV.some(g => g[0].toUpperCase() === val)) { toast('There is already a category called ' + val, true); return buildNav(); }
    nlSync();
    const g = LAYOUT.find(x => x[0] === id); if (g) g[0] = val;
    if (id in NC) { NC[val] = NC[id]; delete NC[id]; nlPut('nx_navc', NC); }
    nlCommit();
  } else {
    val = val.slice(0, 30);
    if (!val || val === NL.orig[id]) delete NL.names[id]; else NL.names[id] = val;
    nlPut('nx_tabnames', NL.names);
    nlSync(); nlCommit();
  }
}
function nlReset() {
  LAYOUT.length = 0; NL.def.forEach(g => LAYOUT.push([g[0], g[1].slice()]));
  NL.user = false; NL.hidden = []; NL.names = {}; NL.ren = null;
  ['nx_layout', 'nx_hidden', 'nx_tabnames'].forEach(k => { try { localStorage.removeItem(k); } catch (e) { } });
  relayout(); buildNav();
  toast('Sidebar is back to the original layout');
}
function nlToggle(on) { NL.edit = on; NL.ren = null; buildNav(); }
function nlRender(nav) {
  const hid = new Set(NL.hidden), hiddenItems = [];
  const groups = NAV.map(([g, items]) => {
    const gr = NL.ren && NL.ren.k === 'g' && NL.ren.id === g;
    const head = `<div class="nl-gh" ${gr ? '' : 'draggable="true"'} data-ng="${esc(g)}"><i class="nl-grip">${ic('nlgrip')}</i>${gr ? `<input class="nl-in" data-nlren="g" data-id="${esc(g)}" value="${esc(g)}" maxlength="24" spellcheck="false">` : `<span class="nl-gn">${esc(g)}</span>`}<em>${items.length}</em><button class="nl-b" data-nl="ren" data-k="g" data-id="${esc(g)}" title="Rename category">${ic('pen')}</button><button class="nl-b dng" data-nl="delg" data-id="${esc(g)}" title="Delete category (its tabs move to UNSORTED)">${ic('trash')}</button></div>`;
    const rows = items.filter(x => { if (hid.has(x[0])) { hiddenItems.push(x); return false; } return true; }).map(([id, name, icon]) => {
      const tr = NL.ren && NL.ren.k === 't' && NL.ren.id === id;
      return `<div class="nl-t" ${tr ? '' : 'draggable="true"'} data-nt="${esc(id)}"><i class="nl-grip">${ic('nlgrip')}</i>${ic(icon)}${tr ? `<input class="nl-in" data-nlren="t" data-id="${esc(id)}" value="${esc(name)}" maxlength="30" spellcheck="false">` : `<span>${esc(name)}</span>`}<button class="nl-b" data-nl="ren" data-k="t" data-id="${esc(id)}" title="Rename tab">${ic('pen')}</button><button class="nl-b" data-nl="hide" data-id="${esc(id)}" title="Hide from the sidebar (Ctrl+K still finds it)">${ic('eyeoff')}</button></div>`;
    }).join('');
    return `<div class="nl-g" data-ngb="${esc(g)}">${head}${rows || '<div class="nl-empty">Drop tabs here</div>'}</div>`;
  }).join('');
  const shelf = hiddenItems.length ? `<div class="nl-hid"><div class="nl-hh">HIDDEN TABS</div>${hiddenItems.map(([id, name, icon]) => `<div class="nl-t"><i class="nl-grip"></i>${ic(icon)}<span>${esc(name)}</span><button class="nl-b" data-nl="show" data-id="${esc(id)}" title="Show in the sidebar again">${ic('eye')}</button></div>`).join('')}</div>` : '';
  nav.innerHTML = `<div class="nl-bar"><b>Customize sidebar</b><span>Drag categories and tabs to move them. Pencil renames, eye hides, trash deletes a category.</span><div class="nl-btns"><button class="nl-pri" data-nl="done">Done</button><button data-nl="add">${ic('plus')} New category</button><button data-nl="reset">Reset</button></div></div>${groups}${shelf}`;
  const inp = nav.querySelector('.nl-in'); if (inp) { inp.focus(); inp.select(); }
}
const nlBase = buildNav;
buildNav = function () {
  const nav = $i('nav'); if (!nav) return;
  if (NL.edit) return nlRender(nav);
  const hid = new Set(NL.hidden);
  nav.innerHTML = '<i id="navInd"></i>' + NAV.map(([g, items0]) => {
    const items = items0.filter(x => !hid.has(x[0]));
    if (items0.length && !items.length) return '';             // everything in it is hidden
    const shut = NC[g] && !items.some(x => x[0] === page);
    return `<div class="grp tl-grp${shut ? ' shut' : ''}" data-navg="${esc(g)}" title="Click to ${shut ? 'open' : 'fold'}"><span>${esc(g)}</span>${shut ? `<em>${items.length}</em>` : ''}${ic('tlchev')}</div>` +
      (shut ? '' : items.map(([id, name, icon]) => `<button class="nav-i${id === page ? ' on' : ''}" data-nav="${id}">${ic(icon)}<span>${esc(name)}</span>${navDot(id)}</button>`).join(''));
  }).join('') + `<button class="nl-open" data-nl="edit" title="Reorder, rename, add and delete categories and tabs (or right-click here)">${ic('pen')}<span>Customize sidebar</span></button>`;
  requestAnimationFrame(moveInd);
};
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-nl]'); if (!b) return;
  const a = b.dataset.nl, id = b.dataset.id;
  if (a === 'edit') nlToggle(true);
  else if (a === 'done') nlToggle(false);
  else if (a === 'add') nlAddGroup();
  else if (a === 'delg') nlDelGroup(id);
  else if (a === 'ren') { NL.ren = { k: b.dataset.k, id }; buildNav(); }
  else if (a === 'hide') { if (!NL.hidden.includes(id)) NL.hidden.push(id); nlPut('nx_hidden', NL.hidden); buildNav(); }
  else if (a === 'show') { NL.hidden = NL.hidden.filter(x => x !== id); nlPut('nx_hidden', NL.hidden); buildNav(); }
  else if (a === 'reset') {
    if (NL.rstAt && Date.now() - NL.rstAt < 3500) { NL.rstAt = 0; nlReset(); }
    else { NL.rstAt = Date.now(); toast('Press Reset again to put everything back the way it was'); }
  }
});
document.addEventListener('keydown', e => {
  const t = e.target; if (!t.matches || !t.matches('.nl-in')) return;
  if (e.key === 'Enter') { e.preventDefault(); t.blur(); }
  else if (e.key === 'Escape') { e.preventDefault(); NL.ren = null; buildNav(); }
});
document.addEventListener('focusout', e => {
  const t = e.target; if (t.matches && t.matches('.nl-in') && NL.ren) nlRenCommit(t.dataset.nlren, t.dataset.id, t.value);
});
document.addEventListener('contextmenu', e => {
  if (!NL.edit && e.target.closest && e.target.closest('#nav')) { e.preventDefault(); nlToggle(true); }
});
// drag and drop
const nlClear = () => document.querySelectorAll('.nl-ib,.nl-ia,.nl-it').forEach(el => el.classList.remove('nl-ib', 'nl-ia', 'nl-it'));
document.addEventListener('dragstart', e => {
  if (!NL.edit) return;
  const t = e.target.closest && e.target.closest('[data-nt],[data-ng]'); if (!t || !t.closest('#nav')) return;
  NL.drag = t.dataset.ng !== undefined ? { k: 'g', id: t.dataset.ng } : { k: 't', id: t.dataset.nt };
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', NL.drag.id);
  setTimeout(() => (NL.drag && NL.drag.k === 'g' ? t.closest('.nl-g') : t).classList.add('nl-drag'), 0);
});
document.addEventListener('dragover', e => {
  if (!NL.edit || !NL.drag) return;
  const nav = $i('nav'); if (!nav || !nav.contains(e.target)) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  const r = nav.getBoundingClientRect();
  if (e.clientY < r.top + 36) nav.scrollTop -= 14; else if (e.clientY > r.bottom - 36) nav.scrollTop += 14;
  nlClear();
  const d = NL.drag, gb = e.target.closest('.nl-g'), row = e.target.closest('[data-nt]');
  let drop = null;
  if (d.k === 'g') {
    if (gb && gb.dataset.ngb !== d.id) {
      const rc = gb.getBoundingClientRect(), pos = e.clientY < rc.top + rc.height / 2 ? 'before' : 'after';
      drop = { ref: gb.dataset.ngb, pos }; gb.classList.add(pos === 'before' ? 'nl-ib' : 'nl-ia');
    }
  } else if (row && row.dataset.nt !== d.id) {
    const rc = row.getBoundingClientRect(), pos = e.clientY < rc.top + rc.height / 2 ? 'before' : 'after';
    drop = { g: row.closest('.nl-g').dataset.ngb, ref: row.dataset.nt, pos }; row.classList.add(pos === 'before' ? 'nl-ib' : 'nl-ia');
  } else if (gb && !row) {
    const head = e.target.closest('.nl-gh');
    drop = { g: gb.dataset.ngb, pos: head ? 'top' : 'end' }; if (head) head.classList.add('nl-it'); else gb.classList.add('nl-ia');
  }
  NL.drop = drop;
});
document.addEventListener('drop', e => {
  if (!NL.edit || !NL.drag) return;
  e.preventDefault();
  const d = NL.drag, dr = NL.drop;
  nlClear(); NL.drag = null; NL.drop = null;
  if (!dr) return;
  if (d.k === 'g') nlMoveGroup(d.id, dr.ref, dr.pos); else nlMoveTab(d.id, dr.g, dr.ref, dr.pos);
});
document.addEventListener('dragend', () => {
  nlClear(); NL.drag = null; NL.drop = null;
  document.querySelectorAll('.nl-drag').forEach(el => el.classList.remove('nl-drag'));
});
const nlPal = palSource;
palSource = function () { const o = nlPal(); o.push({ t: 'Customize sidebar', k: 'ACTION', icon: 'pen', run: () => nlToggle(true) }); return o; };

/* ================================================================== put it all in the nav */
NL.def = LAYOUT.map(g => [g[0], g[1].slice()]);                 // the original layout, for Reset
{
  const sv = nlGet('nx_layout', null);
  if (Array.isArray(sv) && sv.length && sv.every(g => Array.isArray(g) && typeof g[0] === 'string' && Array.isArray(g[1]))) {
    LAYOUT.length = 0; sv.forEach(g => LAYOUT.push([g[0], g[1].filter(i => typeof i === 'string')])); NL.user = true;
  }
}
relayout();
buildNav();
if (P[page] && ['bgremove', 'crop', 'compress', 'split', 'atrim', 'aextract', 'calc', 'algebra', 'units', 'timecalc', 'decode', 'code', 'fight', 'gtools'].includes(page)) setTimeout(() => render(true), 0);
})();

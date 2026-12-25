'use strict';
const { two, bj, days, dow, monday, dayOK, stamp, cleanName, csv, save, bytes64, data64, digest, zip } =
  LocalOps;
const $ = (id) => document.getElementById(id),
  sel = (q, r = document) => r.querySelector(q),
  all = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (a) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[a],
  );
const opt = (pairs, value) =>
  Object.entries(pairs)
    .map(
      ([k, v]) => `<option value="${esc(k)}" ${String(value) === k ? 'selected' : ''}>${esc(v)}</option>`,
    )
    .join('');
const listOpt = (a, value) => opt(Object.fromEntries(a.map((v) => [v, v])), value);
const clamp = (x, l, h) => Math.max(l, Math.min(x, h));
const iconPaths = {
  printer: 'M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6ZM17 11h1',
  verify: 'M14 3H4v18h11M9 8h7M9 12h3M15 16l2 2 5-6',
  folder: 'M2 6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM3 10h18',
  add: 'M12 5v14M5 12h14',
  save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  tick: 'm4 12 5 5L20 6',
  file: 'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6M9 17h4',
  eye: 'M2 12Q12-4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  box: 'm3 7 9-4 9 4v10l-9 4-9-4ZM3 7l9 4 9-4m-9 4v10M7 5l9 4',
  reset: 'M3 11A9 9 0 1 1 5 18M3 4v7h7',
  right: 'm9 5 7 7-7 7',
  left: 'm15 5-7 7 7 7',
  cross: 'M6 6l12 12M6 18 18 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  help: 'M21 12A9 9 0 1 1 3 12a9 9 0 0 1 18 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1',
  up: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
};
const icon = (k) =>
  `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPaths[k] || iconPaths.file}"/></svg>`;
const button = (name, title, i = '', cl = 'lite', attr = '') =>
  `<button type="button" data-op="${esc(name)}" class="${cl}" ${attr}>${i ? icon(i) : ''}${esc(title)}</button>`;
function table(head, rows, cls = '') {
  return `<div class="tableWrap ${cls}"><table><thead><tr>${head.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="${r.cls || ''}" ${r.data || ''}>${r.map((t) => '<td>' + t + '</td>').join('')}</tr>`).join('')}</tbody></table></div>`;
}
const info = (txt, tone = '') => `<div class="note ${tone}">${txt}</div>`;
const waitFrame = () => new Promise((r) => setTimeout(r, 0));
let notifyTimer = 0,
  modalDone = null;
function say(x, alarm = false) {
  let n = $('toast');
  if ($('dialog').open) $('dialog').append(n);
  else document.body.append(n);
  n.textContent = x;
  n.hidden = false;
  n.classList.toggle('error', alarm);
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => (n.hidden = true), alarm ? 6500 : 3400);
}
function popup(title, body, cls = '') {
  if (modalDone) {
    modalDone();
    modalDone = null;
  }
  $('dlgTitle').textContent = title;
  $('dlgContent').innerHTML = body;
  const q = $('dialog');
  q.className = cls;
  if (!q.open) q.showModal();
  q.scrollTop = 0;
}
function dismiss() {
  if ($('dialog').open) $('dialog').close();
}
$('dialog').addEventListener('close', () => {
  if ($('dialog').open) return;
  if (modalDone) {
    modalDone();
    modalDone = null;
  }
  $('toast').hidden = true;
  document.body.append($('toast'));
  $('dlgContent').replaceChildren();
});
$('close').onclick = dismiss;
function remember(k, o) {
  try {
    localStorage.setItem('PaperMint.Prefs.1.' + k, JSON.stringify(o));
    return true;
  } catch {
    return false;
  }
}
function recall(k, d) {
  try {
    return JSON.parse(localStorage.getItem('PaperMint.Prefs.1.' + k)) ?? d;
  } catch {
    return d;
  }
}
function openJSON(done) {
  const f = $('presetsFile');
  f.value = '';
  f.onchange = async () => {
    try {
      const x = f.files?.[0];
      if (!x) return;
      if (x.size > 4 * 1024 * 1024) throw Error('配置超过 4 MB，请检查文件。');
      await done(JSON.parse((await x.text()).replace(/^\uFEFF/, '')));
    } catch (e) {
      say('未导入。' + e.message, true);
    }
  };
  f.click();
}
const exportJSON = (name, x) => save(name + '.json', JSON.stringify(x, null, 2), 'application/json');
const unzipGzip = async (s) =>
  new Uint8Array(
    await new Response(
      new Blob([bytes64(s)]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer(),
  );
const moduleUri = async (s) =>
  URL.createObjectURL(new Blob([await unzipGzip(s)], { type: 'text/javascript' }));
class OfflineData {
  async fetch({ kind, filename }) {
    let b = BUNDLED.resources[kind]?.[filename];
    if (!b || typeof b !== 'string') throw Error('缺少本地字体或图像组件。');
    return unzipGzip(b);
  }
}
let readKit = null,
  writeKit = null;
async function pdfReader() {
  if (!readKit)
    readKit = (async () => {
      const url = await moduleUri(BUNDLED.reader),
        lib = await import(url);
      lib.GlobalWorkerOptions.workerSrc = await moduleUri(BUNDLED.worker);
      return lib;
    })();
  return readKit;
}
async function pdfWriter() {
  if (!writeKit)
    writeKit = (async () => {
      const uri = await moduleUri(BUNDLED.writer);
      const x = await import(uri);
      URL.revokeObjectURL(uri);
      return x.default;
    })();
  return writeKit;
}
const MAX_FILE = 110 * 1024 * 1024;
async function readDoc(file, strict = false) {
  if (!file || !file.size || file.size > MAX_FILE) throw Error('请使用 110 MB 以内的非空 PDF。');
  const lib = await pdfReader();
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    BinaryDataFactory: OfflineData,
    cMapUrl: 'file:///internal/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'file:///internal/standard_fonts/',
    wasmUrl: 'file:///internal/wasm/',
    useWorkerFetch: false,
    useSystemFonts: false,
    enableXfa: false,
    stopAtErrors: strict,
    enableHWA: false,
    isEvalSupported: false,
    verbosity: 0,
    maxImageSize: 32 * 1024 * 1024,
    canvasMaxAreaInBytes: 96 * 1024 * 1024,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 500 || !doc.numPages) {
      await doc.destroy();
      throw Error('页数超出单文件 1 至 500 页范围。');
    }
    return doc;
  } catch (e) {
    try {
      await task.destroy();
    } catch {}
    if (e.name === 'PasswordException') throw Error('文件受密码保护，请自行提供可读取的副本。');
    throw e;
  }
}
async function paintPDF(page, scale, canvas = document.createElement('canvas')) {
  const vp = page.getViewport({ scale });
  if (
    !Number.isFinite(vp.width * vp.height) ||
    vp.width * vp.height > 17500000 ||
    Math.max(vp.width, vp.height) > 13000
  )
    throw Error('页面尺寸过大。请降低分辨率或分开检查。');
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  const context = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvas,
    canvasContext: context,
    viewport: vp,
    background: 'white',
    intent: 'print',
    annotationMode: 2,
  }).promise;
  return canvas;
}
async function headerPDF(doc) {
  const page = await doc.getPage(1);
  try {
    const vp = page.getViewport({ scale: 1 });
    const t = await page.getTextContent();
    return {
      sample: t.items
        .slice(0, 90)
        .map((x) => x.str || '')
        .join(' ')
        .slice(0, 750),
      w: vp.width,
      h: vp.height,
    };
  } finally {
    page.cleanup();
  }
}
function msg(e) {
  return String(e?.message || e || '未知错误').slice(0, 360);
}
function downloadNotices() {
  unzipGzip(BUNDLED.notices)
    .then((s) => save('PaperMint_第三方许可.txt', s))
    .catch((e) => say(msg(e), true));
}
const weekLabel = (d) => '周' + '日一二三四五六'[dow(d)];
const shortDate = (d) => (d ? d.slice(5) + ' ' + weekLabel(d) : '待填');
const humanSize = (n) =>
  n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.ceil(n / 1024)) + ' KB';
async function folderFiles(items, photos = false) {
  const out = [];
  async function visit(e) {
    if (e.isFile) {
      const f = await new Promise((ok, no) => e.file(ok, no));
      if (/\.pdf$/i.test(f.name) || (photos && PhotoPage.isPhoto(f))) {
        try {
          Object.defineProperty(f, 'relative', { value: e.fullPath || f.name });
        } catch {}
        out.push(f);
      }
      return;
    }
    if (!e.isDirectory) return;
    const reader = e.createReader();
    let batch;
    do {
      batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      for (const v of batch) await visit(v);
    } while (batch.length);
  }
  const src = Array.from(items)
    .filter((v) => v.kind === 'file')
    .map((i) => i.webkitGetAsEntry?.() || i.getAsFile());
  for (const e of src) {
    if (e instanceof File) out.push(e);
    else if (e) await visit(e);
  }
  return out;
}

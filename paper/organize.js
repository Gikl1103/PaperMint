const Studio = {
  docs: new Map(),
  pages: [],
  pick: new Set(),
  mode: 'original',
  duplex: true,
  margin: 6,
  serial: 0,
  back: [],
  ahead: [],
  busy: false,
  stop: false,
  anchor: 0,
  tiles: null,
  revision: 0,
  proof: null,
  baseName: '',
  zoom: 1,
};
const modes = { original: '原页合并', a4: '统一 A4', two: '两页拼一面', book: '折页小册子' };
const inkLabel = (p) => (p ? (p.blank ? '空白页' : Studio.docs.get(p.src).label + ' · ' + p.page) : '补白');
const chosen = () => Studio.pages.filter((p) => Studio.pick.has(p.id));
function checkStop() {
  if (Studio.stop) throw Error('已取消。未修改原文件。');
}
function setWork(value, label = '', index = 0, total = 0) {
  Studio.busy = value;
  $('studioWork').hidden = !value;
  $('studioInner').inert = value;
  $('studio').setAttribute('aria-busy', value);
  if (value) {
    $('workText').textContent = label;
    $('workCount').textContent = total ? index + ' / ' + total : '';
    const bar = $('workMeter');
    bar.max = total || 1;
    if (total) bar.value = index;
    else bar.removeAttribute('value');
  }
}
async function workOn(label, fn) {
  if (Studio.busy) return;
  Studio.stop = false;
  setWork(true, label);
  try {
    return await fn();
  } catch (e) {
    if (e.name === 'NotReadableError') say('原件无法读取或已被改动。请重新选择 PDF。', true);
    else say(msg(e), true);
  } finally {
    setWork(false);
  }
}
function disposeProof() {
  const proof = Studio.proof;
  Studio.proof = null;
  if (proof) proof.doc.destroy().catch(() => {});
}
function snapshot() {
  return { pages: Studio.pages, pick: [...Studio.pick] };
}
function changed(next, selection = [], saveHistory = true) {
  if (next.length > 500) throw Error('一次最多整理 500 页。');
  if (saveHistory) {
    Studio.back.push(snapshot());
    if (Studio.back.length > 36) Studio.back.shift();
    Studio.ahead.length = 0;
  }
  Studio.pages = next;
  Studio.pick = new Set(selection);
  Studio.anchor = selection.at(-1) || 0;
  Studio.revision++;
  disposeProof();
  paintBoard();
}
function travel(reverse) {
  const here = reverse ? Studio.back : Studio.ahead,
    there = reverse ? Studio.ahead : Studio.back;
  if (!here.length) return;
  there.push(snapshot());
  const old = here.pop();
  changed(old.pages, old.pick, false);
}
function fresh(src, page) {
  return { id: ++Studio.serial, src, page, rotate: 0 };
}
async function addSources(input) {
  const files = Array.from(input).filter(
    (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf' || PhotoPage.isPhoto(f),
  );
  if (!files.length) throw Error('请选择 PDF、JPG 或 PNG 文件。');
  if (Studio.docs.size + files.length > 40) throw Error('此工作区已加载太多原稿，请先导出并清空。');
  const bytes =
    files.reduce((n, f) => n + f.size, 0) + [...Studio.docs.values()].reduce((n, f) => n + f.file.size, 0);
  if (bytes > 210 * 1024 * 1024) throw Error('原稿总计超过 210 MB，请分批处理。');
  return workOn('读取页面', async () => {
    const notes = [],
      pending = [],
      newPages = [],
      seen = new Set([...Studio.docs.values()].map((q) => q.originalHash || q.sha));
    try {
      for (let [i, file] of files.entries()) {
        checkStop();
        setWork(true, '读取 ' + file.name, i + 1, files.length);
        let source;
        try {
          source = PhotoPage.isPhoto(file) ? await PhotoPage.load(file) : await MintOutput.loadFile(file);
        } catch (e) {
          notes.push([file.name, msg(e)]);
          continue;
        }
        const signature = source.originalHash || source.sha;
        const already = [...Studio.docs.values()].find((q) => (q.originalHash || q.sha) === signature);
        if (
          already &&
          !Studio.pages.some((p) => p.src === already.id) &&
          !newPages.some((p) => p.src === already.id)
        ) {
          await source.doc.destroy();
          source = already;
        } else if (seen.has(signature)) {
          notes.push([file.name, '与已加入的原稿内容相同。如需加印，可选页后点「复制」。']);
          await source.doc.destroy();
          continue;
        } else {
          const number = Studio.docs.size + pending.length;
          Object.assign(source, {
            id: ++Studio.serial,
            label: number < 26 ? String.fromCharCode(65 + number) : 'F' + (number + 1),
            accent: number % 6,
          });
          seen.add(signature);
          pending.push(source);
        }
        for (let k = 1; k <= source.count; k++) newPages.push(fresh(source.id, k));
        if (Studio.pages.length + newPages.length > 500) throw Error('合并后超过 500 页。请分批整理。');
      }
      checkStop();
      if (newPages.length) {
        if ([...Studio.docs.values(), ...pending].reduce((s, f) => s + f.file.size, 0) > 210 * 1024 * 1024)
          throw Error('照片转换后总计超过 210 MB，请分批处理。');
        for (let source of pending) Studio.docs.set(source.id, source);
        if (!Studio.pages.length) {
          const first = Studio.docs.get(newPages[0].src);
          Studio.baseName = cleanName(first.name.replace(/\.(pdf|jpe?g|png)$/i, '')).slice(0, 56);
          $('studioName').value = Studio.baseName + '_整理';
        } else if ($('studioName').value === Studio.baseName + '_整理')
          $('studioName').value = Studio.baseName + '_合并';
        changed([...Studio.pages, ...newPages]);
        if (!notes.length) say('已加入 ' + newPages.length + ' 页。拖动缩略图可调整顺序。');
      }
      if (notes.length)
        popup(
          '有 ' + notes.length + ' 份未加入',
          info('其余有效页面已保留。') +
            table(
              ['文件', '原因'],
              notes.map((q) => q.map(esc)),
            ),
        );
    } catch (e) {
      for (const q of pending) if (!Studio.docs.has(q.id)) await q.doc.destroy().catch(() => {});
      throw e;
    }
  });
}
function emptyStudio() {
  Studio.tiles?.disconnect();
  disposeProof();
  for (const item of Studio.docs.values()) item.doc.destroy().catch(() => {});
  Studio.docs.clear();
  Studio.back.length = Studio.ahead.length = 0;
  Studio.baseName = '';
  $('studioName').value = '';
  $('pageRange').value = '';
  Studio.mode = 'original';
  Studio.margin = 6;
  Studio.duplex = true;
  sel('#modes [value=original]').checked = true;
  $('edgeSpace').value = '6';
  changed([], [], false);
}
function selectPages(ids, anchor) {
  Studio.pick = new Set(ids);
  Studio.anchor = anchor ?? ids.at(-1) ?? 0;
  markSelection();
}
function togglePage(id, range = false) {
  const ids = new Set(Studio.pick),
    pages = Studio.pages;
  const from = pages.findIndex((q) => q.id === Studio.anchor),
    to = pages.findIndex((q) => q.id === id);
  if (range && from !== -1) {
    for (const p of pages.slice(Math.min(from, to), Math.max(from, to) + 1)) ids.add(p.id);
  } else if (ids.has(id)) ids.delete(id);
  else ids.add(id);
  selectPages([...ids], range && from !== -1 ? Studio.anchor : id);
}
function moveSelection(ids, before) {
  const next = MintLayout.move(Studio.pages, ids, before);
  if (next.some((p, i) => p !== Studio.pages[i])) changed(next, [...ids]);
}
function editSelection(op) {
  const all = Studio.pages,
    ids = Studio.pick,
    rows = chosen();
  if (!rows.length && !['blank', 'reverse'].includes(op)) throw Error('先点页面缩略图勾选一页或多页。');
  let idx = rows.length ? all.indexOf(rows.at(-1)) + 1 : all.length;
  let next,
    keep = rows.map((p) => p.id);
  switch (op) {
    case 'remove':
      next = all.filter((p) => !ids.has(p.id));
      keep = [];
      break;
    case 'only':
      next = rows;
      keep = [];
      break;
    case 'turn':
      next = all.map((p) => (ids.has(p.id) ? { ...p, rotate: (p.rotate + 90) % 360 } : p));
      break;
    case 'duplicate':
    case 'blank': {
      const inserted =
        op === 'blank'
          ? [{ ...fresh(0, 0), blank: true }]
          : rows.map((p) => ({ ...p, id: ++Studio.serial }));
      keep = inserted.map((p) => p.id);
      next = [...all.slice(0, idx), ...inserted, ...all.slice(idx)];
      break;
    }
    case 'reverse': {
      if (rows.length === 1) throw Error('请选多页来反转，或取消选择后反转全部页面。');
      const rev = rows.slice().reverse();
      next = rows.length ? all.map((p) => (ids.has(p.id) ? rev.shift() : p)) : all.slice().reverse();
      break;
    }
    case 'earlier':
    case 'later':
      next = MintLayout.shift(all, ids, op === 'earlier' ? -1 : 1);
      break;
    case 'first':
      return moveSelection(ids, all.find((p) => !ids.has(p.id))?.id);
    case 'last':
      return moveSelection(ids, null);
    default:
      throw Error('未知整理动作。');
  }
  changed(next, keep);
}
function outputName(suffix = '') {
  const title =
    cleanName($('studioName').value.trim() || 'PaperMint_整理')
      .replace(/\.pdf$/i, '')
      .replace(/[. ]+$/g, '') || 'PaperMint';
  return (/^(?:con|nul|prn|aux|com\d|lpt\d)$/i.test(title) ? '_' + title : title) + suffix;
}
async function makeProof() {
  if (Studio.proof) return Studio.proof;
  const result = await MintOutput.exportPDF(
    Studio.pages,
    Studio.docs,
    Studio,
    (i, n) => setWork(true, '生成打印预览', i, n),
    checkStop,
  );
  if (Studio.stop) {
    await result.doc.destroy();
    checkStop();
  }
  Studio.proof = result;
  return result;
}
async function showProof() {
  const proof = await workOn('准备输出', makeProof);
  if (!proof) return;
  const count = proof.doc.numPages;
  const hint =
    Studio.mode === 'book'
      ? '横向 A4，实际大小，双面短边翻页。按输出顺序对折，先试印一张。'
      : Studio.mode === 'two'
        ? '横向 A4，每面已排两页。打印机里选择每面 1 页。'
        : '按输出页序打印。单双面请在打印机设置里确认。';
  popup(
    '成品预览　·　' + modes[Studio.mode],
    `<div class="proofBar">
  <div class="actions"><button id="pvPrev" class="lite" aria-label="上一面">${icon('left')}</button>
  <input type="number" aria-label="预览第几面" id="pvNum" min="1" max="${count}" value="1"><span> / ${count} 面</span>
  <button id="pvNext" class="lite" aria-label="下一面">${icon('right')}</button>
  <button id="pvZoom" class="text">放大</button></div>
  <button id="pvSave" class="dark">${icon('save')}保存 PDF · ${humanSize(proof.pdf.size)}</button></div>
  <div id="pvCanvas" class="pvCanvas"></div><div class="pvDesc" id="pvDesc"></div>
  <div class="note">${esc(hint)}${proof.fallback ? ' 有 ' + proof.fallback + ' 页含注释或特殊尺寸，已按可打印外观转成图像，请核对。' : ''}</div>`,
    'large proof',
  );
  let index = 0,
    token = 0,
    big = false,
    closed = false;
  async function show(i) {
    index = clamp(Math.trunc(i) || 0, 0, count - 1);
    const mine = ++token;
    $('pvNum').value = index + 1;
    $('pvPrev').disabled = !index;
    $('pvNext').disabled = index + 1 === count;
    const paper =
      Studio.duplex || Studio.mode === 'book'
        ? '第 ' + (1 + Math.floor(index / 2)) + ' 张' + (index % 2 ? '背面' : '正面')
        : '第 ' + (index + 1) + ' 张';
    $('pvDesc').textContent = paper + '　·　' + proof.sides[index].map(inkLabel).join('　|　');
    const host = $('pvCanvas');
    host.textContent = '正在渲染…';
    host.classList.toggle('big', big);
    let pg;
    try {
      pg = await proof.doc.getPage(index + 1);
      const v = pg.getViewport({ scale: 1 }),
        canvas = await paintPDF(pg, Math.min(big ? 2.4 : 1.8, 3000 / Math.max(v.width, v.height)));
      if (mine === token && !closed) {
        host.replaceChildren(canvas);
        host.scrollTop = host.scrollLeft = 0;
      }
    } catch (e) {
      if (!closed && token === mine) host.textContent = '预览失败。' + msg(e);
    } finally {
      pg?.cleanup();
    }
  }
  modalDone = () => {
    closed = true;
    token++;
  };
  $('pvSave').onclick = () => downloadStudio(proof);
  $('pvPrev').onclick = () => show(index - 1);
  $('pvNext').onclick = () => show(index + 1);
  $('pvNum').onchange = (e) => show(+e.target.value - 1);
  $('pvZoom').onclick = (e) => {
    big = !big;
    e.currentTarget.textContent = big ? '适应页面' : '放大';
    show(index);
  };
  await show(0);
}
function downloadStudio(proof) {
  let name = outputName();
  if ([...Studio.docs.values()].some((q) => q.name.toLowerCase() === name.toLowerCase() + '.pdf'))
    name += '_副本';
  save(name + '.pdf', proof.pdf);
  say('已准备 ' + proof.sides.length + ' 面的成品，打印前请核对设置。');
}
async function splitPages() {
  const chosenPages = chosen(),
    rows = chosenPages.length ? chosenPages : Studio.pages;
  if (!rows.length) return;
  if (rows.length > 100) throw Error('逐页拆分一次最多 100 页。请用范围选择分批导出。');
  return workOn('拆分为独立 PDF', async () => {
    const files = [];
    let bytes = 0;
    for (const p of rows) {
      checkStop();
      setWork(true, '每页保存为原尺寸 PDF', files.length + 1, rows.length);
      const q = await MintOutput.exportPDF(
        [p],
        Studio.docs,
        { mode: 'original', margin: 0 },
        () => {},
        checkStop,
      );
      await q.doc.destroy();
      bytes += q.pdf.size;
      if (bytes > 260 * 1024 * 1024) throw Error('拆分包超过 260 MB，请减少选择页数。');
      files.push([
        outputName('_' + String(Studio.pages.indexOf(p) + 1).padStart(3, '0')) + '.pdf',
        new Uint8Array(await q.pdf.arrayBuffer()),
      ]);
    }
    checkStop();
    save(outputName('_拆分') + '.zip', zip(files));
    say('已拆分 ' + files.length + ' 页。');
  });
}

const Rpdf = ReviewPDF;
const blankPair = (role) => ({
  role,
  before: null,
  after: null,
  boxes: [],
  requests: [],
  missing: [],
  confirmed: false,
  query: '',
  page: 1,
});
const V = {
  student: blankPair('学生卷'),
  teacher: blankPair('教师版'),
  which: 'student',
  layer: 'before',
  dpi: 144,
  threshold: 0,
  needTeacher: true,
  report: null,
  serial: 0,
  busy: false,
  halt: false,
  zoom: 1,
  ink: null,
  started: false,
  paintToken: 0,
};
const pairNow = () => V[V.which];
const niceNumber = (n) => Number(n).toLocaleString('zh-CN');
const pointWord = (b, p) => {
  let [x, y, w, h] = Rpdf.mm(b, p);
  return `左 ${x}、上 ${y}，${w} × ${h} mm`;
};
const areaLabel = (b) => (b.n ? '第 ' + b.n + ' 题' : '手绘范围');
const safeDetails = (x) => String(x ?? '').slice(0, 380);
function pairReady(s) {
  return !!(s.before && s.after);
}
function changeReport() {
  V.serial++;
  V.report = null;
  if (V.layer === 'delta') V.layer = 'before';
}
function alertVerify(m, i = 0, n = 0, allowCancel = false) {
  $('verifyProgress').hidden = !m;
  $('verifyProgress').innerHTML = m
    ? `<div class="busyRow"><span>${esc(m)}</span>${n ? `<b>${i} / ${n}</b>` : ''}${allowCancel ? button('vCancel', '取消', '', 'text') : ''}</div>${n ? `<progress max="${n}" value="${i}"></progress>` : ''}`
    : '';
  V.busy = !!m;
  if ($('verifyBody')) $('verifyBody').inert = V.busy;
}
async function inspectSource(file, cue) {
  if (!file || !/\.pdf$/i.test(file.name)) throw Error('请选择 PDF 文件。');
  let doc = null;
  try {
    doc = await readDoc(file, true);
    if (doc.numPages > 180) throw Error('为保证内存可控，单份对比文件不超过 180 页。');
    const hash = await digest(await file.arrayBuffer());
    let pages = await Rpdf.inspect(doc, (i, n) => cue?.(i, n));
    return { file, doc, hash, pages };
  } catch (e) {
    if (doc) await doc.destroy().catch(() => {});
    throw e;
  }
}
function setRange(side, query, keepManual = true) {
  if (!side.before) throw Error('请先选择改前 PDF。');
  let requests = Rpdf.parse(query);
  let range = Rpdf.locate(side.before.pages, requests);
  const manual = keepManual ? side.boxes.filter((b) => !b.auto) : [];
  // A manually drawn box assigned a question number takes precedence over a full-width auto box.
  const pinned = (q) => manual.some((b) => b.n === q.n && (!q.page || b.page === q.page));
  side.boxes = [...manual, ...range.boxes.filter((b) => !pinned(b))];
  side.requests = requests;
  side.query = query;
  side.applied = query;
  side.missing = range.missing.filter((q) => !pinned(q));
  side.confirmed = false;
  const start = side.boxes.find((b) => b.auto) || side.boxes[0];
  if (start) side.page = start.page;
  return side;
}
async function setVerifyFile(which, version, file) {
  if (!file || V.busy) return;
  const side = V[which];
  alertVerify('正在读取 ' + side.role + '…');
  try {
    const source = await inspectSource(file, (i, n) => alertVerify('提取题号　' + file.name, i, n));
    V.paintToken++;
    const old = side[version];
    side[version] = source;
    if (old) await old.doc.destroy().catch(() => {});
    if (version === 'before') {
      side.boxes = [];
      side.requests = [];
      side.missing = [];
      side.page = 1;
      side.confirmed = false;
      if (side.query) {
        try {
          setRange(side, side.query, false);
        } catch {
          side.query = '';
          side.applied = '';
        }
      }
    }
    V.which = which;
    V.layer = side.before ? 'before' : 'after';
    V.zoom = 1;
    changeReport();
    if (which === 'teacher') V.needTeacher = true;
    drawVerify();
  } finally {
    alertVerify('');
  }
}
function inputCard(which, version) {
  const data = V[which][version],
    tag = V[which].role + (version === 'before' ? ' · 改前' : ' · 改后');
  return `<div class="vFile ${data ? 'loaded' : ''}">
  <button data-vchoose="${which}-${version}" class="slot" title="${esc(data?.file.name || tag)}">
  <span class="slotIcon">${icon(data ? 'tick' : 'add')}</span><span><b>${tag}</b><strong>${esc(data?.file.name || '选择或拖入 PDF')}</strong>
  <small>${data ? data.pages.length + ' 页　·　' + data.hash.slice(0, 10) : which === 'teacher' ? '可选，独立检查对应题目' : '原件仅读取，不修改'}</small></span>
  </button>${data ? `<button class="dropSlot round" data-vremove="${which}-${version}" aria-label="移除${tag}">${icon('cross')}</button>` : ''}
  <input type="file" accept="application/pdf,.pdf" hidden id="v_${which}_${version}"></div>`;
}
function activeDoc(side) {
  return V.layer === 'after' ? side.after || side.before : side.before || side.after;
}
function validPairNames(side) {
  return pairReady(side) && side.before.file.name === side.after.file.name;
}
function rowsAllowed(s) {
  return s.boxes.length
    ? `<div class="boundsList">${s.boxes
        .map((b, i) => {
          const p = s.before.pages[b.page - 1];
          return `<div class="boundRow ${s.page === b.page ? 'chosen' : ''}"><button class="text" data-vbox="${i}"><b>${b.page} 页　·　${areaLabel(b)}　${b.auto ? '题号' : '手绘'}</b><small>${pointWord(b, p)}</small></button>
   <button data-vdelete="${i}" class="round" aria-label="移除范围">${icon('cross')}</button></div>`;
        })
        .join('')}</div>`
    : info('当前没有允许区域。直接比对时，任何可见变化都将列入区外。');
}
function rangeControls() {
  const s = pairNow(),
    doc = activeDoc(s),
    p = doc?.pages[s.page - 1],
    nums = p ? Rpdf.numbers(p) : [];
  return `<div class="vRules card pad">
  <div class="row"><h3>允许变化的范围</h3>${button('vClearBoxes', '清空', '', 'text small')}</div>
  <p class="mutedLine">先填题号，再看左图。需要精确控制时，在改前页面拖出绿色矩形。</p>
  <label for="vQuestions">题号或“页码:题号”</label>
  <div class="inputRow"><input type="text" placeholder="8,9 或 2:8,2:9" id="vQuestions" maxlength="320" value="${esc(s.query)}">
   ${button('vLocate', '定位', '', 'dark small', s.before ? '' : 'disabled')}</div>
  <div class="actions mini">${button('vBoth', '两版分别定位', '', 'text small', V.student.before && V.teacher.before ? '' : 'disabled')}${button('vUndo', '撤回上个框', '', 'text small', s.boxes.length ? '' : 'disabled')}</div>
  <p class="mutedLine">此页题号　${nums.length ? esc(nums.slice(0, 40).join('、')) : '未识别'}</p>
  ${s.missing.length ? info(s.missing.map((m) => esc(`第 ${m.n} 题　${m.why}${m.places?.length ? '（页 ' + m.places.join(' / ') + '）' : ''}`)).join('<br>'), 'warn') : ''}
  <label class="inlineNo">手绘框对应题号<input id="vManualQ" type="number" min="1" max="999" placeholder="可留空" value="${s.manualQ || ''}"></label>
  ${rowsAllowed(s)}
  ${s.boxes.some((b) => b.uncertain) ? info('末题或分栏范围为近似值，检查是否覆盖下一道题、页眉或页脚。', 'warn') : ''}
  ${s.boxes.length ? `<label class="check vOkay"><input type="checkbox" id="vChecked" ${s.confirmed ? 'checked' : ''}>已逐页核对本版允许框</label>` : ''}
  <div class="vGap"></div>
  <div class="row"><h3>比对设置</h3>${button('vSaveBounds', '保存范围', '', 'text small')}${button('vReadBounds', '导入', '', 'text small')}</div>
  <div class="row vPair"><label>分辨率<select id="vDpi">${opt({ 96: '96 dpi · 快查', 144: '144 dpi · 标准', 216: '216 dpi · 细查' }, V.dpi)}</select></label>
  <label>色差阈值<select id="vTolerance">${opt({ 0: '严格 · 0', 8: '容差 · 8', 24: '容差 · 24' }, V.threshold)}</select></label></div>
  <label class="check vOkay"><input id="vTeacher" type="checkbox" ${V.needTeacher ? 'checked' : ''}>需要核对教师答案区域</label>
  <small>非零阈值会忽略细微差别。未附教师版时若需验答案，将提示待核对。</small>
  ${button('vCompare', '开始逐页比对', 'verify', 'dark wideButton', pairReady(V.student) ? '' : 'disabled')}
  </div>`;
}
function viewer() {
  const s = pairNow(),
    doc = activeDoc(s),
    count = doc?.pages.length || 0;
  if (count) s.page = clamp(s.page, 1, count);
  return `<div class="vPanel card"><div class="strip">
 <div class="chips">${['student', 'teacher'].map((k) => `<button data-vrole="${k}" aria-pressed="${k === V.which}">${V[k].role} ${V[k].boxes.length || ''}${V[k].boxes.length && V[k].confirmed ? ' ✓' : ''}</button>`).join('')}</div>
 <div class="chips">${Object.entries({ before: '改前', after: '改后', delta: '差异' })
   .map(
     ([k, label]) =>
       `<button data-vlayer="${k}" aria-pressed="${V.layer === k}" ${(k === 'delta' ? !pairReady(s) : !s[k]) ? 'disabled' : ''}>${label}</button>`,
   )
   .join('')}</div>
 </div>
 ${
   doc
     ? `<div class="strip vPageTools">
 <div class="actions">${button('vPrev', '', 'left', 'round', s.page <= 1 ? 'aria-label="上一页" disabled' : 'aria-label="上一页"')}<input aria-label="页码" type="number" min="1" max="${count}" value="${s.page}" id="vPage"><small>/ ${count} 页</small>${button('vNext', '', 'right', 'round', s.page >= count ? 'aria-label="下一页" disabled' : 'aria-label="下一页"')}</div>
 <div class="actions"><small>显示</small><select id="vZoom" aria-label="页面缩放">${opt({ 1: '适应宽度', 1.5: '150%', 2: '200%', 3: '300%' }, V.zoom)}</select></div></div>
 <div class="vViewport" id="vViewport"><div class="vPaper" style="width:${V.zoom * 100}%;aspect-ratio:${doc.pages[s.page - 1].width}/${doc.pages[s.page - 1].height}"><canvas id="vBase"></canvas><canvas id="vBox" aria-label="在原稿上拖动绘制允许区域"></canvas></div>
 <div class="vLoading" id="vLoading">正在渲染 PDF…</div></div>
 <div class="vLegend"><span><i></i>允许区内</span><span><i class="redKey"></i>区外变化</span><small id="vCanvasStatus">${V.layer === 'before' ? '拖动即可画框。框内仍检查题号。' : '切回改前页可画框。'}</small></div>`
     : `<div class="vEmpty"><span class="dropIcon">${icon('verify')}</span><h2>只留下你允许修改的地方</h2><p>选改前和改后文件，用题号或矩形指定范围。学生卷和教师版可以使用不同页码。</p>
 <div class="actions"><button class="dark" data-vchoose="${V.which}-before">${icon('folder')}选择改前 PDF</button></div></div>`
 }
 </div>`;
}
function drawVerify() {
  if (!$('verify') || !V.started) return;
  const old = $('vViewport'),
    savedTop = old?.scrollTop || 0,
    savedLeft = old?.scrollLeft || 0;
  V.paintToken++;
  $('verify').innerHTML = `<div id="verifyProgress" hidden></div>
 <div id="verifyBody">
 <div class="heading"><div><div class="label">检查改动　/　逐页比对</div><h1>改卷比对</h1></div><div class="actions">
 ${button('vDemo', '试用样例', '', 'text')}${button('vReset', '清空这组', 'reset', 'lite')}${button('vExport', '导出报告', 'save', 'lite', V.report ? '' : 'disabled')}${button('vCompare', '开始比对', 'verify', 'dark', pairReady(V.student) ? '' : 'disabled')}</div></div>
 <div class="vFiles">${['student', 'teacher'].flatMap((k) => ['before', 'after'].map((v) => inputCard(k, v))).join('')}</div>
 <div id="vNotices">${['student', 'teacher']
   .filter((k) => pairReady(V[k]) && !validPairNames(V[k]))
   .map((k) => info(V[k].role + '的前后文件名不同。可照常比对，报告将标记名称待核对。', 'warn'))
   .join('')}</div>
 <div id="vResult">${V.report ? showResult(V.report) : ''}</div>
 <div class="vGrid">${viewer()}${rangeControls()}</div>
 <div class="miniGuide"><div><b>题号定位有条件</b><p>适合从左到右、逐题排版且有文字层的卷子。分栏或跨页请用手绘框补齐，至少保留题号、页眉、页脚和其他题的保护。</p></div>
 <div><b>按实际渲染核对</b><p>在同一分辨率比较打印视图的 RGB 像素。默认严格模式，不允许框外任何变化。报告坐标从显示页左上角开始，单位为毫米。</p></div>
 <div><b>学生与答案分开</b><p>同号题不要求两版同页。如果教师答案没变，仍需确认是否需要更新。颜色、答案语义与实物打印效果需人工复核。</p></div></div>
 </div>`;
  if ($('vViewport')) {
    $('vViewport').scrollTop = savedTop;
    $('vViewport').scrollLeft = savedLeft;
  }
  all('.vFile').forEach((el) => {
    const d = sel('[data-vchoose]', el).dataset.vchoose.split('-');
    el.ondragover = (e) => {
      e.preventDefault();
      el.classList.add('hover');
    };
    el.ondragleave = () => el.classList.remove('hover');
    el.ondrop = (e) => {
      e.preventDefault();
      el.classList.remove('hover');
      if (e.dataTransfer.files.length !== 1) {
        say('每一格放 1 个 PDF。', true);
        return;
      }
      setVerifyFile(...d, e.dataTransfer.files[0]).catch((e) => say(msg(e), true));
    };
  });
  if ($('vBase')) void paintViewer(V.paintToken);
}

function drawZones(temporary = null, score = V.ink) {
  const canvas = $('vBox');
  if (!canvas) return;
  const w = canvas.width,
    h = canvas.height,
    ctx = canvas.getContext('2d'),
    s = pairNow();
  ctx.clearRect(0, 0, w, h);
  const width = Math.max(1.5, w / 420);
  function frame(r, col, bg, dashed = false) {
    const x = r.x * w,
      y = r.y * h,
      rw = r.w * w,
      rh = r.h * h;
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, rw, rh);
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.setLineDash(dashed ? [width * 2, width * 1.5] : []);
    ctx.strokeRect(x, y, rw, rh);
    ctx.setLineDash([]);
  }
  for (const b of s.boxes.filter((v) => v.page === s.page))
    frame(b, '#088a62', V.layer === 'before' ? '#16a47413' : null, b.auto);
  if (temporary) frame(temporary, '#057b55', '#1970521c');
  if (V.layer === 'delta' && score)
    for (const r of score.bad.slice(0, 100))
      frame({ x: r.x - 0.003, y: r.y - 0.004, w: r.w + 0.006, h: r.h + 0.008 }, '#dc2c2c', null);
}
async function paintViewer(token, focus = null) {
  const s = pairNow(),
    version = activeDoc(s);
  if (!version || !$('vBase')) return;
  const canvas = $('vBase'),
    boxes = $('vBox'),
    page = s.page;
  V.ink = null;
  try {
    const meta = version.pages[page - 1];
    if (V.layer === 'delta') {
      const a = s.before?.pages[page - 1],
        b = s.after?.pages[page - 1];
      if (!a || !b || !Rpdf.compareSize(a, b))
        throw Error('本页缺失或尺寸、方向不同，请分别切换改前、改后查看。');
      const v = await Rpdf.renderPair(
        s.before,
        s.after,
        page,
        V.dpi,
        s.boxes.filter((q) => q.page === page),
        V.threshold,
        true,
      );
      if (token !== V.paintToken) return;
      canvas.width = v.delta.width;
      canvas.height = v.delta.height;
      canvas.getContext('2d').drawImage(v.delta, 0, 0);
      v.before.width = v.after.width = v.delta.width = 1;
      delete v.score.tinted;
      V.ink = v.score;
      $('vCanvasStatus').textContent =
        '区内 ' + niceNumber(v.score.inside) + ' 像素，区外 ' + niceNumber(v.score.outside) + ' 像素';
    } else {
      const pg = await version.doc.getPage(page);
      if (token !== V.paintToken) return;
      await paintPDF(pg, Math.min(3, 1750 / meta.width), canvas);
      pg.cleanup();
    }
    if (token !== V.paintToken) return;
    $('vLoading').hidden = true;
    boxes.width = canvas.width;
    boxes.height = canvas.height;
    drawZones();
    const f = focus || V.target;
    if (f) {
      const vp = $('vViewport'),
        paper = sel('.vPaper');
      vp.scrollTop = Math.max(0, paper.clientHeight * f.y - vp.clientHeight * 0.23);
      vp.scrollLeft = Math.max(0, paper.clientWidth * f.x - vp.clientWidth * 0.12);
      V.target = null;
    }
    if (V.layer === 'before') bindSketch(boxes, token);
    else boxes.style.pointerEvents = 'none';
  } catch (e) {
    if (token === V.paintToken) {
      $('vLoading').hidden = false;
      $('vLoading').textContent = msg(e);
    }
  }
}
function bindSketch(canvas, token) {
  let p = null;
  const s = pairNow();
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
  };
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || V.busy) return;
    canvas.setPointerCapture(e.pointerId);
    p = point(e);
  };
  canvas.onpointermove = (e) => {
    if (p) drawZones(Rpdf.makeBox(...p, ...point(e)));
  };
  canvas.onpointercancel = () => {
    p = null;
    drawZones();
  };
  canvas.onpointerup = (e) => {
    if (!p || token !== V.paintToken || V.busy) return;
    const rect = Rpdf.makeBox(...p, ...point(e));
    p = null;
    const q = $('vManualQ').value,
      n = q ? Number(q) : null;
    if (rect.w < 0.007 || rect.h < 0.003) {
      drawZones();
      say('框太小，请拖出完整区域。');
      return;
    }
    if (q && (!Number.isInteger(n) || n <= 0 || n > 999)) {
      drawZones();
      say('题号应为 1 至 999 的整数，也可留空。', true);
      return;
    }
    if (s.boxes.length >= 100) {
      drawZones();
      say('单版最多 100 个区域。', true);
      return;
    }
    let b = { ...rect, n, page: s.page, auto: false, uncertain: false };
    if (n) s.boxes = s.boxes.filter((r) => !r.auto || r.n !== n || r.page !== s.page);
    s.boxes.push(b);
    s.missing = s.missing.filter((r) => !(r.n === n && (!r.page || r.page === s.page)));
    s.confirmed = false;
    s.manualQ = '';
    changeReport();
    drawVerify();
  };
}
function checkAllQueries() {
  for (const s of [V.student, V.teacher]) {
    if (s.query.trim() !== (s.applied || '').trim()) {
      setRange(s, s.query, true);
      s.applied = s.query;
    }
  }
}
async function runComparison() {
  if (V.busy) return;
  if (!pairReady(V.student)) throw Error('需要成对的学生卷。');
  if (!!V.teacher.before !== !!V.teacher.after) throw Error('还缺一份教师版。请补齐或移除不完整的教师版。');
  checkAllQueries();
  V.halt = false;
  const n = [V.student, ...(pairReady(V.teacher) ? [V.teacher] : [])].reduce(
    (a, b) => a + Math.max(b.before.pages.length, b.after.pages.length),
    0,
  );
  let i = 0;
  V.report = null;
  V.paintToken++;
  const update = (role, no) => {
    if (V.halt) throw Error('已取消比对，不会生成没有完成的报告。');
    alertVerify(role + '　第 ' + no + ' 页　·　' + V.dpi + ' dpi', ++i, n, true);
  };
  let ready = false;
  try {
    const st = await Rpdf.compareRole(V.student, V.dpi, V.threshold, update);
    const te = pairReady(V.teacher) ? await Rpdf.compareRole(V.teacher, V.dpi, V.threshold, update) : null;
    if (V.halt) throw Error('已取消比对。');
    V.report = {
      ...Rpdf.summary(st, te, V.needTeacher),
      dpi: V.dpi,
      threshold: V.threshold,
      when: bj(),
      standard: V.needTeacher,
    };
    const fail = V.report.roles.find((r) => r.outside > 0 || r.flags.length) || st;
    V.which = fail === te ? 'teacher' : 'student';
    const row =
      fail.pages.find((p) => p.score?.outside > 0) ||
      fail.pages.find((p) => p.incidents.length) ||
      fail.pages.find((p) => p.score?.inside);
    if (row) {
      pairNow().page = row.page;
      V.layer = row.score ? 'delta' : pairNow().before.pages[row.page - 1] ? 'before' : 'after';
      V.target = row.score?.bad[0] || row.regions[0] || null;
    }
    ready = true;
  } finally {
    alertVerify('');
    drawVerify();
    if (ready) $('vResult').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}
const resultTone = (s) => (s === '通过' ? 'good' : s === '不通过' ? 'fail' : 'warn');
function listDiff(r, reportMode = false) {
  const rows = r.pages.map((p) => {
    const score = p.score,
      where = score?.bad?.[0],
      hot = p.incidents.length > 0,
      any = score?.inside;
    const numberList = (arr) => (arr?.length ? arr.join('、') : '—');
    const marks =
      numberList(p.oldMarks) +
      (JSON.stringify(p.oldMarks) !== JSON.stringify(p.newMarks) ? ' → ' + numberList(p.newMarks) : '');
    let label =
      p.incidents.join('、') || (any ? '允许区内改动' : score?.ignored ? '有阈值内差异' : '视觉一致');
    const v = [
      reportMode
        ? String(p.page)
        : `<button data-vjump="${r.role === '学生卷' ? 'student' : 'teacher'}-${p.page}" class="text">第 ${p.page} 页</button>`,
      esc(marks),
      score ? niceNumber(score.inside) : '—',
      score ? niceNumber(score.outside) : '—',
      `<b>${esc(label)}</b>${where ? `<br><small>${where.where}　${pointWord(where, p)}${score.badCount > 1 ? ' 等 ' + score.badCount + ' 处' : ''}</small>` : ''}`,
    ];
    v.cls = hot ? 'badRow' : any ? 'okRow' : '';
    return v;
  });
  return table(['页码', '可识别题号', '区内像素', '区外像素', '判定 / 首处坐标'], rows, 'diffTable');
}
function findings(r) {
  return `<div class="ruleList">${r.flags.length ? info(r.flags.slice(0, 10).map(esc).join('　·　') + (r.flags.length > 10 ? ' 等。' : ''), 'fail') : ''}${r.warn.length ? info(r.warn.map(esc).join('　·　'), 'warn') : ''}</div>`;
}
function showResult(q) {
  let count = q.roles.reduce((n, r) => n + r.outside, 0);
  return `<div class="card vOutcome">
 <div class="row"><div class="actions"><b class="stampResult ${resultTone(q.status)}">${q.status}</b><h2>区外变化　${niceNumber(count)} 像素</h2></div><span class="softText">${q.dpi} dpi　·　阈值 ${q.threshold}</span></div>
 <p>${esc(q.answer)}</p>
 <div class="pairSummaries">${q.roles.map((r) => `<details ${r.flags.length ? 'open' : ''}><summary>${r.role}　·　${r.before.pages} → ${r.after.pages} 页　·　${r.flags.length ? '有问题' : r.warn.length ? '待核对' : '范围正常'}　·　展开逐页查看</summary>${findings(r)}${listDiff(r)}</details>`).join('')}</div>
 <div class="row"><small>${esc(q.scope)}</small><div class="actions">${button('vExport', '图文报告', 'save', 'tint small')}${button('vJson', '明细 JSON', '', 'lite small')}</div></div>
 </div>`;
}
function htmlDiff(q) {
  const graphs = (r) =>
    r.pages
      .filter((p) => p.thumbnail)
      .map(
        (
          p,
        ) => `<figure><figcaption>${r.role}　·　第 ${p.page} 页　·　改后缩略图，绿色虚线为允许框，红框是区外改动</figcaption><img alt="变化定位" src="${p.thumbnail}">
 ${
   p.score.bad.length
     ? `<p>${p.score.bad
         .slice(0, 12)
         .map((b) => b.where + ' ' + pointWord(b, p))
         .join('　/　')}</p>`
     : ''
 }</figure>`,
      )
      .join('');
  const fmtDoc = (label, doc) =>
    `<p class="name">${label}　${esc(doc.name)}　·　${doc.pages} 页<br><small>SHA-256　${doc.sha}</small></p>`;
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'"><title>改卷验收报告</title>
 <style>*{box-sizing:border-box}body{font:15px/1.75 "Microsoft YaHei",sans-serif;color:#1d4038;background:#f5f8f6;margin:auto;max-width:1040px;padding:36px 26px}header,section{padding:22px 28px;background:white;border-radius:14px;border:1px solid #d9e5df;margin-bottom:20px}h1{font-size:26px;margin:0}h2{font-size:18px;margin-top:0}.good{color:#147349}.fail,.badRow{background:#fff0ef;color:#a8392e}.warn{color:#995813;background:#fff2e2}.note{margin:10px 0;padding:10px 14px;border-radius:9px}.name,td{overflow-wrap:anywhere}small{font-size:12px;color:#57716a}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:8px 10px;border:1px solid #dbe8e0;text-align:left}th{background:#e7f2ef}tr,.name{break-inside:avoid}.okRow td:last-child{color:#08795d}figure{margin:20px 0;break-inside:avoid;text-align:center}figcaption{font-size:14px;font-weight:bold;margin-bottom:8px}img{display:block;margin:auto;max-width:100%;max-height:78vh;border:1px solid #dfe7e2}figure p{font-size:12px;text-align:left}footer{color:#52655e;font-size:13px}@media print{body{padding:0;background:white}header,section{border:0;padding:0}figure{break-before:page}img{max-height:212mm}*{print-color-adjust:exact}}@page{size:A4;margin:14mm}</style>
 </head><body><header><h1>改卷验收　·　<span class="${resultTone(q.status)}">${q.status}</span></h1><p>${q.when}　·　${q.dpi} dpi　·　RGB 最大通道色差阈值 ${q.threshold}</p><p>${esc(q.answer)}</p><small>${esc(q.scope)}</small></header>
 ${q.roles
   .map(
     (
       r,
     ) => `<section><h2>${r.role}　·　区内 ${niceNumber(r.inside)} 像素，区外 ${niceNumber(r.outside)} 像素</h2>
 ${fmtDoc('改前', r.before)}${fmtDoc('改后', r.after)}${findings(r)}
 <h3>逐页结果</h3>${listDiff(r, true)}<h3>允许区域</h3>
 ${r.pages.flatMap((p) => p.regions.map((b, i) => `<p>第 ${p.page} 页　${areaLabel(b)}　·　${b.auto ? '自动定位' : '手绘'}　·　${pointWord(b, p)}　·　改动 ${p.score ? niceNumber(p.score.hits[i]) : '未测'} 像素</p>`)).join('') || '<p>没有允许区域。</p>'}${graphs(r)}</section>`,
   )
   .join('')}
 <footer>由 PaperMint 在本机生成。坐标从可见页面左上角算起，单位为毫米。报告包含缩略图，可能带有个人资料与教师答案，请妥善保管。单版最多展示 12 张缩略图，逐页表保留所有结果。微小颜色误差、文字转曲和扫描倾斜都可能引起差异，建议在同一导出流程下对照。</footer></body></html>`;
}
function reportJSON(q) {
  return JSON.stringify(q, (k, v) => (k === 'thumbnail' ? undefined : v), 2);
}
function saveBounds() {
  const pack = { type: 'PaperMint.Allowed/1', pairs: {} };
  for (const k of ['student', 'teacher']) {
    const s = V[k];
    if (!s.before) continue;
    pack.pairs[k] = { hash: s.before.hash, query: s.query, boxes: s.boxes };
  }
  if (!Object.keys(pack.pairs).length) throw Error('请先选改前文件。');
  exportJSON('改卷允许范围_' + stamp(), pack);
}
function loadBounds(v) {
  if (v?.type !== 'PaperMint.Allowed/1' || !v.pairs) throw Error('无法识别允许范围。');
  const pending = [];
  for (let k of ['student', 'teacher']) {
    let item = v.pairs[k],
      side = V[k];
    if (!item) continue;
    if (item.hash !== side.before?.hash || !side.before)
      throw Error('改前文件摘要不匹配，请先选择相同的原稿。');
    if (
      !Array.isArray(item.boxes) ||
      item.boxes.length > 100 ||
      !item.boxes.every((b) => Rpdf.validRect(b, side.before.pages))
    )
      throw Error('允许框坐标无效。');
    let query = String(item.query || '').slice(0, 320),
      requests = Rpdf.parse(query);
    const boxes = item.boxes.map((b) => ({
      x: b.x,
      y: b.y,
      w: b.w,
      h: b.h,
      n: b.n || null,
      auto: !!b.auto,
      uncertain: !!b.uncertain,
      page: b.page,
    }));
    const missing = requests
      .filter((n) => !boxes.some((b) => b.n === n.n && (!n.page || b.page === n.page)))
      .map((n) => ({ ...n, why: '需要补充手绘范围' }));
    pending.push([
      k,
      { boxes, query, applied: query, requests, confirmed: false, missing, page: boxes[0]?.page || 1 },
    ]);
  }
  if (!pending.length) throw Error('没有可恢复的位置信息。');
  pending.forEach(([k, s]) => Object.assign(V[k], s));
  V.which = pending[0][0];
  V.layer = 'before';
  changeReport();
  drawVerify();
  say('已按原稿摘要恢复，请重新核对范围。');
}

function clearAreas(s) {
  Object.assign(s, {
    boxes: [],
    requests: [],
    missing: [],
    confirmed: false,
    query: '',
    applied: '',
    manualQ: '',
  });
}
function dropRect(s, i) {
  s.boxes.splice(i, 1);
  s.missing = s.requests
    .filter((q) => !s.boxes.some((b) => q.n === b.n && (!q.page || b.page === q.page)))
    .map((q) => ({ ...q, why: '范围已移除，请补充或重新定位' }));
  s.confirmed = false;
  changeReport();
}
async function verifyClick(e) {
  const t = e.target.closest('button');
  if (!t || t.disabled) return;
  const d = t.dataset,
    s = pairNow(),
    op = d.op;
  if (op === 'vCancel') {
    V.halt = true;
    return;
  }
  if (V.busy) return;
  if (d.vchoose) {
    $('v_' + d.vchoose.replace('-', '_')).click();
    return;
  }
  if (d.vremove) {
    const [key, m] = d.vremove.split('-'),
      side = V[key],
      target = side[m];
    V.paintToken++;
    side[m] = null;
    if (m === 'before') clearAreas(side);
    target?.doc.destroy().catch(() => {});
    changeReport();
    if (V.which === key) {
      V.layer = s.before ? 'before' : 'after';
      s.page = 1;
    }
    drawVerify();
    return;
  }
  if (d.vrole) {
    V.which = d.vrole;
    V.layer = pairNow().before ? 'before' : 'after';
    V.target = pairNow().boxes.find((b) => b.page === pairNow().page) || null;
    drawVerify();
    return;
  }
  if (d.vlayer) {
    V.layer = d.vlayer;
    drawVerify();
    return;
  }
  if (d.vbox !== undefined) {
    const b = s.boxes[+d.vbox];
    s.page = b.page;
    V.layer = 'before';
    V.target = b;
    drawVerify();
    return;
  }
  if (d.vdelete !== undefined) {
    dropRect(s, +d.vdelete);
    drawVerify();
    return;
  }
  if (d.vjump) {
    const [key, n] = d.vjump.split('-');
    V.which = key;
    const side = pairNow();
    side.page = +n;
    const entry = V.report?.roles.find((r) => r.role === side.role)?.pages[side.page - 1];
    V.layer = entry?.score ? 'delta' : side.before?.pages[side.page - 1] ? 'before' : 'after';
    V.target = entry?.score?.bad[0] || entry?.regions[0] || { x: 0, y: 0 };
    drawVerify();
    sel('.vPanel').scrollIntoView({ block: 'start' });
    return;
  }
  switch (op) {
    case 'vDemo':
      return applyExample('verify');
    case 'vReset':
      if (!V.student.before && !V.student.after && !V.teacher.before && !V.teacher.after) return;
      popup(
        '清空本次验收',
        `<p>本次选择和允许框将被移除。原 PDF 保持不变。要留存范围，请先保存。</p><div class="actions"><button data-reset-no class="lite">返回</button><button data-reset-yes class="dark">清空本次</button></div>`,
      );
      sel('[data-reset-no]').onclick = dismiss;
      sel('[data-reset-yes]').onclick = () => {
        V.paintToken++;
        dismiss();
        for (const k of ['student', 'teacher']) {
          const side = V[k];
          for (const m of ['before', 'after']) side[m]?.doc.destroy().catch(() => {});
          V[k] = blankPair(side.role);
        }
        V.which = 'student';
        V.layer = 'before';
        V.zoom = 1;
        V.needTeacher = true;
        changeReport();
        drawVerify();
      };
      return;
    case 'vCompare':
      await runComparison();
      return;
    case 'vExport':
      if (V.report)
        save(
          '改卷验收_' + V.report.status + '_' + stamp() + '.html',
          htmlDiff(V.report),
          'text/html;charset=utf-8',
        );
      return;
    case 'vJson':
      if (V.report) save('改卷明细_' + stamp() + '.json', reportJSON(V.report), 'application/json');
      return;
    case 'vLocate':
    case 'vBoth': {
      const query = $('vQuestions').value.trim();
      if (!query) throw Error('先填写题号，例如 8,9。无需题号时可直接画框。');
      setRange(s, query);
      if (op === 'vBoth') {
        const other = s === V.student ? V.teacher : V.student;
        setRange(other, [...new Set(s.requests.map((x) => x.n))].join(','));
        say('已分别定位。请切换学生卷和教师版，核对两版允许框。');
      }
      changeReport();
      V.layer = 'before';
      V.target = s.boxes.find((b) => b.page === s.page) || null;
      break;
    }
    case 'vClearBoxes':
      clearAreas(s);
      changeReport();
      break;
    case 'vUndo':
      dropRect(s, s.boxes.length - 1);
      break;
    case 'vSaveBounds':
      checkAllQueries();
      saveBounds();
      drawVerify();
      return;
    case 'vReadBounds':
      openJSON(loadBounds);
      return;
    case 'vPrev':
    case 'vNext':
      s.page += op === 'vNext' ? 1 : -1;
      V.target = { x: 0, y: 0 };
      break;
    default:
      return;
  }
  drawVerify();
}
function initVerify() {
  V.started = true;
  const host = $('verify'),
    fail = (e) => {
      say(msg(e), true);
    };
  host.onclick = (e) => verifyClick(e).catch(fail);
  host.onkeydown = (e) => {
    if (e.key === 'Enter' && e.target.id === 'vQuestions') {
      e.preventDefault();
      sel('[data-op=vLocate]').click();
    }
  };
  host.oninput = (e) => {
    const t = e.target,
      s = pairNow();
    if (t.id === 'vQuestions') {
      s.query = t.value;
      if (s.query.trim() !== (s.applied || '').trim()) {
        s.confirmed = false;
        if ($('vChecked')) $('vChecked').checked = false;
        const active = V.layer;
        changeReport();
        $('vResult').replaceChildren();
        all('[data-op=vExport]').forEach((x) => (x.disabled = true));
        if (active === 'delta') {
          V.layer = active;
        }
      }
    }
    if (t.id === 'vManualQ') s.manualQ = clamp(parseInt(t.value) || 0, 0, 999) || '';
  };
  host.onchange = (e) => {
    if (V.busy) return;
    const t = e.target,
      s = pairNow();
    if (t.type === 'file' && t.id.startsWith('v_')) {
      const [, k, m] = t.id.split('_'),
        file = t.files[0];
      t.value = '';
      setVerifyFile(k, m, file).catch(fail);
      return;
    }
    switch (t.id) {
      case 'vTeacher':
        V.needTeacher = t.checked;
        changeReport();
        break;
      case 'vChecked':
        if (s.query.trim() !== (s.applied || '').trim()) {
          t.checked = false;
          s.confirmed = false;
          say('题号刚改过，请点“定位”后再核对。', true);
          return;
        }
        s.confirmed = t.checked;
        changeReport();
        break;
      case 'vDpi':
        V.dpi = +t.value;
        changeReport();
        break;
      case 'vTolerance':
        V.threshold = +t.value;
        changeReport();
        break;
      case 'vPage':
        s.page = Math.floor(+t.value) || 1;
        V.target = { x: 0, y: 0 };
        break;
      case 'vZoom':
        V.zoom = +t.value;
        break;
      default:
        return;
    }
    drawVerify();
  };
}

const PR = PrintRules;
const cur = bj();
function validDefaults(p) {
  const config = PR.standard();
  for (let g of PR.grades) {
    if (Number.isInteger(p?.[g]?.students) && p[g].students > 0 && p[g].students <= 80)
      config[g].students = p[g].students;
    if (Number.isInteger(p?.[g]?.day) && p[g].day >= -1 && p[g].day <= 6) config[g].day = p[g].day;
  }
  return config;
}
const Batch = {
  source: [],
  files: [],
  from: days(cur, -1),
  to: cur,
  week: cur,
  useDates: false,
  mode: 'all',
  classKey: '',
  query: '',
  settings: validDefaults(recall('defaults', null)),
  duplex: true,
  stop: false,
  working: false,
  scan: 0,
  seen: new Map(),
  openKey: -1,
};
const printKeys = ['grade', 'subject', 'role', 'copies', 'duplex', 'on', 'date', 'approved'];
const fileSettings = (f) => Object.fromEntries(printKeys.map((k) => [k, f[k]]));
const rowKey = (k) => Batch.files.find((x) => x.key === +k);
function progress(text, n = 0, total = 0) {
  const v = $('batchProgress');
  if (!v) return;
  v.hidden = !text;
  v.innerHTML = text
    ? `<div class="busyRow"><span>${esc(text)}</span><b>${n} / ${total}</b>${button('stop', '取消', '', 'text')}</div><progress max="${Math.max(1, total)}" value="${n}"></progress>`
    : '';
}
function busyPrint(on) {
  Batch.working = on;
  for (const zone of all('#batch [data-lock]')) zone.inert = on;
  $('batch').setAttribute('aria-busy', on);
  if (!on) progress('');
}
const visibleFile = (f) =>
  (!Batch.classKey || f.grade === Batch.classKey) &&
  (!Batch.query ||
    [f.name, f.grade, f.subject, PR.roles[f.role], f.date]
      .join(' ')
      .toLowerCase()
      .includes(Batch.query.toLowerCase())) &&
  {
    all: true,
    student: f.role === 'student',
    teacher: f.role === 'teacher',
    warn: !PR.valid(f),
    selected: PR.active(f),
    excluded: !PR.active(f),
  }[Batch.mode];
function stopWork() {
  if (Batch.stop) throw Error('已取消。上一批清单未改动。');
}
async function scanOne(file, key, seen, old) {
  const rel = file.relative || file.webkitRelativePath || file.name,
    modified = bj(file.lastModified || Date.now());
  const raw = {
    file,
    name: file.name,
    path: rel,
    key,
    modified,
    hash: '',
    pages: 0,
    on: false,
    approved: false,
    duplex: Batch.duplex,
    error: '',
    grade: '',
    subject: '',
    role: 'unknown',
    date: '',
    copies: 1,
    source: '',
    why: [],
  };
  let doc = null;
  try {
    if (file.size > MAX_FILE || file.size < 1) throw Error('非空 PDF，最大 110 MB。');
    raw.hash = await digest(await file.arrayBuffer());

    const cache = Batch.seen.get(raw.hash);
    let head = cache?.head,
      form = cache?.form;
    if (cache) {
      raw.pages = cache.pages;
    } else {
      doc = await readDoc(file);
      raw.pages = doc.numPages;
      head = await headerPDF(doc);
      const meta = await doc.getMetadata().catch(() => null);
      form = meta?.info?.IsAcroFormPresent || meta?.info?.IsXFAPresent || false;
      const rights = await doc.getPermissions().catch(() => null);
      if (rights) throw Error('受保护的 PDF 不参与合并，请使用获授权的普通副本。');
      Batch.seen.set(raw.hash, { head, form, pages: raw.pages });
    }
    raw.w = head.w;
    raw.h = head.h;
    Object.assign(raw, PR.identify(file.name, rel, head.sample, Batch.week, Batch.settings));
    if (form) throw Error('含有交互式表单。请先用原程序确认并导出扁平副本。');
    raw.form = !!form;
    if (seen.has(raw.hash)) {
      raw.duplicate = seen.get(raw.hash);
      raw.why.push('内容重复，首份为 ' + raw.duplicate);
    } else seen.set(raw.hash, raw.name);
    raw.on = PR.valid(raw);
    const prior = old.get(raw.hash + '\x1f' + raw.path);
    if (prior && prior.dirty) {
      Object.assign(raw, fileSettings(prior), { dirty: true });
      if (prior.date && !prior.manualDate && PR.followsWeek(raw))
        raw.date = PR.weekday(Batch.week, Batch.settings[raw.grade]?.day ?? -1);
      raw.manualDate = prior.manualDate;
      if (raw.duplicate && !prior.duplicate) {
        raw.approved = false;
        raw.on = false;
      }
      if (!PR.valid(raw)) raw.on = false;
    }
  } catch (e) {
    raw.error = '无法列入打印。' + msg(e);
    raw.why = ['无法读取'];
    raw.on = false;
  } finally {
    if (doc) await doc.destroy().catch(() => {});
  }
  return raw;
}
async function scanFiles(input, append = false) {
  if (Batch.working) return;
  if (Batch.useDates && (!dayOK(Batch.from) || !dayOK(Batch.to) || Batch.from > Batch.to))
    throw Error('请检查修改日期的起止顺序。');
  if (!dayOK(Batch.week)) throw Error('请选择备课周。');
  const src = append ? [...Batch.source, ...input] : Array.from(input);
  const allPDF = [...new Set(src.filter((f) => /\.pdf$/i.test(f.name)))];
  if (!allPDF.length) throw Error('没有找到 PDF。上一批清单已保留。');
  const selected = allPDF.filter((f) => {
    const d = bj(f.lastModified || Date.now());
    return !Batch.useDates || (d >= Batch.from && d <= Batch.to);
  });
  if (selected.length > 600) throw Error('一次最多核对 600 份。请收窄日期或目录范围。');
  const old = new Map(Batch.files.map((f) => [f.hash + '\x1f' + f.path, f])),
    seen = new Map(),
    found = [];
  Batch.stop = false;
  busyPrint(true);
  try {
    let i = 0;
    for (let f of selected) {
      stopWork();
      progress('读取　' + f.name, i, selected.length);
      const data = await scanOne(f, i++, seen, old);
      found.push(data);
      if (i % 4 === 0) await waitFrame();
    }
    stopWork();
    Batch.scan++;
    Batch.source = allPDF;
    Batch.files = found.sort(PR.sort);
    Batch.mode = 'all';
    Batch.query = '';
    Batch.classKey = '';
    $('printQuery').value = '';
    renderFiles(true);
    if (!found.length)
      say('已选目录有 ' + allPDF.length + ' 份 PDF，当前日期范围内没有文件。可切换到全部日期。', true);
    else say('已读取 ' + found.length + ' 份，待核对 ' + PR.stats(found).review + ' 份。');
  } finally {
    busyPrint(false);
  }
}
function checklist(files = Batch.files) {
  const rows = [
    [
      '是否列印',
      '上课日期',
      '年级',
      '学科',
      '材料去向',
      '单份页数',
      '份数',
      '单双面',
      '印刷面',
      '纸张',
      '补空白背面',
      '文件名',
      '所选文件修改日期_北京时间',
      '核对提示',
      '识别依据',
      'SHA256',
    ],
  ];
  for (const f of [...files].sort(PR.sort)) {
    const selected = PR.active(f);
    rows.push([
      selected ? '是' : '否',
      f.date,
      f.grade,
      f.subject,
      PR.roles[f.role],
      f.pages,
      f.copies,
      f.duplex ? '双面' : '单面',
      selected ? f.pages * f.copies : 0,
      selected ? PR.sheet(f.pages, f.duplex) * f.copies : 0,
      selected && f.duplex && f.pages % 2 ? f.copies : 0,
      f.name,
      f.modified,
      [f.error, ...f.why, f.approved ? '已人工确认' : ''].filter(Boolean).join('，'),
      f.source,
      f.hash,
    ]);
  }
  return csv(rows);
}
function jobSummary(files) {
  const groups = PR.layout(files),
    x = PR.stats(files);
  return csv([
    ['组名', '用途', '印刷面', '纸张', '补空白背面', '合并后 PDF 页数', '打印设置', '份数已展开'],
    ...groups.map((g) => {
      const t = PR.stats(g.items);
      return [
        g.label,
        PR.roles[g.items[0].role],
        t.sides,
        t.sheets,
        t.blanks,
        g.plan.length,
        g.items[0].duplex ? '双面，翻边方式按纸张方向确认' : '单面',
        '整份打印 1 次',
      ];
    }),
    ['总计', '', x.sides, x.sheets, x.blanks, x.sides + x.blanks, '先预览，不自动送印', ''],
  ]);
}
function pagesLedger(files) {
  const rows = [['组名', '合并 PDF 页码', '纸张序号', '正背', '原文件', '第几份', '原页码', '说明']];
  for (const g of PR.layout(files)) {
    const map = new Map(g.items.map((q) => [q.key, q]));
    let double = g.items[0].duplex;
    g.plan.forEach((item, i) =>
      rows.push([
        g.label,
        i + 1,
        double ? Math.floor(i / 2) + 1 : i + 1,
        double && i % 2 ? '背' : '正',
        map.get(item.key).name,
        item.copy,
        item.blank ? '' : item.page + 1,
        item.blank ? '有意置空，保证下一份从新纸开始' : '印刷面',
      ]),
    );
  }
  return csv(rows);
}
function jobConfig(files = Batch.files) {
  return {
    type: 'PaperMint.PrintJob/1',
    week: Batch.week,
    range: Batch.useDates ? [Batch.from, Batch.to] : null,
    docs: files
      .filter((f) => !!f.hash && !f.error)
      .map((f) => ({
        sha: f.hash,
        name: f.name,
        ...fileSettings(f),
        ...(f.manualDate && f.approved && dayOK(f.date) ? { confirmedDate: f.date } : {}),
      })),
  };
}
function applyJob(obj) {
  if (obj?.type !== 'PaperMint.PrintJob/1' || !Array.isArray(obj.docs) || obj.docs.length > 600)
    throw Error('打印配置不匹配。');
  const dateWarning = '批次日期与文件名不一致，请填写上课日期';
  const records = obj.docs.slice(),
    matched = [];
  for (let f of Batch.files) {
    if (!f.hash || f.error) continue;
    const pos = records.findIndex((d) => d?.sha === f.hash && d.name === f.name);
    if (pos < 0) continue;
    const r = records.splice(pos, 1)[0];
    if (
      !['duplex', 'on', 'approved'].every((k) => typeof r[k] === 'boolean') ||
      !Number.isInteger(r.copies) ||
      r.copies < 1 ||
      r.copies > 80 ||
      (!PR.grades.includes(r.grade) && r.grade !== '') ||
      (!PR.subjects.includes(r.subject) && r.subject !== '') ||
      !Object.hasOwn(PR.roles, r.role) ||
      (r.date !== '' && !dayOK(r.date))
    )
      throw Error('配置含有无效班级、日期、份数或用途。');
    const options = fileSettings(r);
    // Jobs created before validation may contain a guessed date even when marked approved.
    const conflicts = f.dateFound && f.dateFound !== r.date;
    const needsDate =
      (f.dateProblem || conflicts) && (!r.approved || !dayOK(r.date) || r.confirmedDate !== r.date);
    if (needsDate) {
      options.date = '';
      options.approved = false;
      options.on = false;
    }
    matched.push([f, options, needsDate && conflicts && !f.dateProblem]);
  }
  if (!matched.length) throw Error('当前清单没有同名且内容一致的文件。请先选取原目录。');
  for (const f of Batch.files) f.on = false;
  for (const [f, v, conflict] of matched) {
    f.why = f.why.filter((msg) => msg !== dateWarning);
    if (conflict) f.why.push(dateWarning);
    Object.assign(f, v, { dirty: true, manualDate: true });
    if (f.duplicate) {
      f.approved = false;
      f.on = false;
    }
    if (!PR.valid(f)) f.on = false;
  }
  renderFiles(true);
  say('匹配 ' + matched.length + ' 份，未匹配、内容变化和重复的文件未自动列印。');
}
function packInstructions(x) {
  return `PaperMint　分组打印说明\r\n\r\n共 ${x.documents} 份原稿，按份数展开 ${x.copies} 份。\r\n实际印刷面 ${x.sides}，预计用纸 ${x.sheets} 张，已补 ${x.blanks} 个双面空白背面。\r\n\r\n每个合并 PDF 只印 1 份。份数已经在里面，不要在打印机里再乘人数。\r\n分开教师与学生文件，按文件名的单双面设置，关闭“跳过空白页”。双面需核对翻边，纵向 A4 通常用长边。先预览或试印一份。\r\n一页一面，勿启用拼版或省纸功能。纸张大小和方向以源稿为准。\r\n清单标明未选文件与待复核项。页码对照可精确追溯原 PDF 和每份的位置。工具不发起打印作业。`;
}
async function buildJobs(files = Batch.files, notify = () => {}) {
  const kit = await pdfWriter(),
    x = PR.stats(files);
  if (!x.documents) throw Error('请勾选至少一份已确认的资料。');
  if (
    x.sides + x.blanks > 1500 ||
    files.filter(PR.active).reduce((n, f) => n + f.file.size * f.copies, 0) > 350 * 1024 * 1024
  )
    throw Error('本批次较大，请分次勾选，控制在 1,500 页或 350 MB 以内。');
  const g = PR.layout(files);
  const entries = [
    ['打印说明.txt', '\uFEFF' + packInstructions(x)],
    ['01_分组概览.csv', jobSummary(files)],
    ['02_打印清单.csv', checklist(files)],
    ['03_页码对照.csv', pagesLedger(files)],
    ['04_批次设置.json', JSON.stringify(jobConfig(files), null, 2)],
  ];
  let pos = 0;
  for (const group of g) {
    stopWork();
    const doc = await kit.PDFDocument.create();
    doc.setTitle(group.label);
    doc.setProducer('PaperMint');
    for (const f of group.items) {
      stopWork();
      notify('整理　' + f.name, pos++, x.documents);
      await waitFrame();
      if (f.form) throw Error('表单类 PDF 容易丢失填写内容，请从合并中取消勾选并单独预览打印。');
      const data = await f.file.arrayBuffer();
      if ((await digest(data)) !== f.hash) throw Error('扫描后文件发生变化，请重新选择。');
      const src = await kit.PDFDocument.load(data, { updateMetadata: false, throwOnInvalidObject: true });
      if (src.getPageCount() !== f.pages) throw Error('页数二次核对未通过。' + f.name);
      for (let copy = 0; copy < f.copies; copy++) {
        const pages = await doc.copyPages(src, src.getPageIndices());
        for (let page of pages) {
          page.node.delete(kit.PDFName.of('AA'));
          doc.addPage(page);
        }
        if (f.duplex && pages.length % 2) {
          const last = pages.at(-1);
          const vp = last.getCropBox();
          const pad = doc.addPage([vp.width, vp.height]);
          pad.setRotation(last.getRotation());
        }
      }
    }
    if (doc.getPageCount() !== group.plan.length) throw Error('页码对照与输出页数不一致。');
    const data = await doc.save({ useObjectStreams: true, addDefaultPage: false, objectsPerTick: 100 });
    const prefix = group.items[0].role === 'teacher' ? '教师专用' : '学生课堂';
    entries.push([prefix + '/' + group.label + '.pdf', data]);
  }
  stopWork();
  notify('写入清单', x.documents, x.documents);
  return entries;
}
async function exportPrintZIP() {
  Batch.stop = false;
  busyPrint(true);
  try {
    const arr = await buildJobs(Batch.files, progress);
    stopWork();
    save('分组打印_' + stamp() + '.zip', zip(arr));
    say('已生成分组打印包。每个合并文件只印 1 份。');
  } finally {
    busyPrint(false);
  }
}

function drawBatch() {
  const t = Batch;
  $('batch').innerHTML = `<div id="batchProgress" hidden></div>
 <div data-lock>
 <div class="heading"><div><div class="label">分印与份数　/　按课次整理</div><h1>按班级分印</h1></div>
 <div class="actions">${button('batchSample', '试用样例', '', 'text')}${button('folder', '选择文件夹', 'folder', 'lite')}${button('files', '添加 PDF', 'add', 'dark')}</div></div>
 <div class="card filters">
 <div class="filterBlock"><label for="cycleWeek">上课周内任一天</label>
 <div class="inputRow"><input id="cycleWeek" type="date" value="${t.week}">${button('schedule', '人数与星期', '', 'text')}</div></div>
 <div class="filterBlock"><label class="check"><input id="includeDates" type="checkbox" ${t.useDates ? 'checked' : ''}>按文件修改日期筛选 <small>北京时间</small></label>
 <div class="inputRow"><input id="dateFrom" aria-label="开始日期" type="date" value="${t.from}"><span>至</span><input id="dateTo" aria-label="结束日期" type="date" value="${t.to}"></div></div>
 <div class="filterBlock grow"><label>扫描设置</label><div class="actions">${button('recent', '近两日', '', 'lite small')}${button('alldate', '全部日期', '', 'lite small')}${button('rescan', '应用筛选', 'reset', 'dark small')}</div></div>
 </div>
 <div id="statsBatch"></div>
 <div class="card" id="basket">
 <div id="batchDrop">
 <span class="dropIcon">${icon('folder')}</span><h2>把讲义、学生卷和教师版拖到这里</h2>
 <p>或选择本机的资料文件夹。按文件名、首页和目录识别用途。日期可写在文件名里，也可在「人数与星期」设置。</p>
 <div class="actions">${button('folder', '选文件夹', 'folder', 'dark')}${button('files', '选多份 PDF', 'file')}</div>
 <p id="emptySource" class="soft"></p>
 </div>
 <div id="fileArea" hidden>
 <div class="strip"><div class="chips" id="viewPrint"></div>
 <div class="actions"><select id="classPrint" aria-label="按年级过滤"></select>
 <label class="sbox">${icon('search')}<input type="search" id="printQuery" aria-label="查找" placeholder="搜文件或学科"></label></div></div>
 <div id="filterNote"></div>
 <div id="fileGrid"></div>
 <div class="strip batchFooter"><div class="actions">${button('pickVisible', '勾选可用项', '', 'text small')}${button('unpick', '取消勾选', '', 'text small')}${button('one', '改为单面', '', 'lite small')}${button('two', '改为双面', '', 'lite small')}${button('restoreCount', '按人数复位', '', 'lite small')}</div>
 <small>批量操作仅影响当前筛选结果</small></div>
 </div></div>
 <div class="endbar" id="batchActions"><div class="actions">${button('fileconfig', '读取批次', 'up', 'text small')}${button('dumpconfig', '保存批次', 'save', 'text small')}${button('new', '清空列表', '', 'text small')}</div>
 <div class="actions">${button('export', '导出清单', 'save', 'lite')}${button('summary', '检查分组', 'eye', 'lite')}${button('studentZip', '只发学生卷', 'save', 'lite')}${button('pack', '完整打印包', 'box', 'dark')}</div></div>
 <div class="miniGuide"><div><b>每份单独起印</b><p>5 页印 2 份，双面计 6 张。合并包已补背面空白。请关闭打印机的“跳过空白页”。</p></div>
 <div><b>教师资料单独装</b><p>教师版默认 1 份。「只发学生卷」不包含原件清单或教师文件。文件重复或标题含糊时不勾选，先预览，再点“核对”。</p></div>
 <div><b>筛选与重新扫描</b><p>筛选针对上次所选文件。文件夹新增或修改了资料，请重新选取。批次设置只保存属性和摘要。</p></div></div></div>`;
  $('dateFrom').disabled = $('dateTo').disabled = !t.useDates;
  renderFiles(true);
}
function batchStats() {
  const x = PR.stats(Batch.files);
  let ui = [
    [
      '已选原稿',
      x.documents + ' <em>/ ' + x.scans + '</em>',
      '原始 ' + x.rawPages + ' 页，展开 ' + x.copies + ' 份',
    ],
    ['实际印刷面', x.sides + ' <em>面</em>', '学生 ' + x.studentPages + '　教师 ' + x.teacherPages],
    ['预计用纸', x.sheets + ' <em>张</em>', '补 ' + x.blanks + ' 个空白背面'],
    ['待核对', x.review + ' <em>份</em>', x.review ? '暂不参与打印' : '按勾选自动合计'],
  ];
  $('statsBatch').innerHTML =
    `<div class="meters">${ui.map(([label, num, txt], i) => `<div class="meter ${i === 3 && x.review ? 'nudge' : ''}"><span>${label}</span><strong>${num}</strong><small>${txt}</small></div>`).join('')}</div>`;
  $('viewPrint').innerHTML = Object.entries({
    all: '全部',
    student: '学生',
    teacher: '教师',
    warn: '待核对',
    selected: '已选',
    excluded: '未选',
  })
    .map(([k, v]) => {
      const num = {
        all: x.scans,
        student: Batch.files.filter((f) => f.role === 'student').length,
        teacher: Batch.files.filter((f) => f.role === 'teacher').length,
        warn: x.review,
        selected: x.documents,
        excluded: x.scans - x.documents,
      }[k];
      return `<button data-pfilter="${k}" aria-pressed="${Batch.mode === k}">${v}<small>${num}</small></button>`;
    })
    .join('');
  const n = Batch.files.filter(visibleFile).length;
  const current = Batch.files.filter(visibleFile).filter(PR.active).length;
  $('filterNote').innerHTML =
    `<small>已选来源 ${Batch.source.length} 份 PDF　·　本批 ${x.scans} 份　·　当前可见 ${n} 份</small><b>导出包含已勾选的全部 ${x.documents} 份${current < x.documents ? '，其中 ' + (x.documents - current) + ' 份被当前视图隐藏' : ''}</b>`;
  all('[data-op=pack],[data-op=summary]', $('batch')).forEach((b) => (b.disabled = !x.documents));
  sel('[data-op=studentZip]', $('batch')).disabled = !x.student;
  all('[data-op=export],[data-op=dumpconfig],[data-op=fileconfig]', $('batch')).forEach(
    (b) => (b.disabled = !x.scans),
  );
}
function printRow(f) {
  const warn = !PR.valid(f),
    active = PR.active(f);
  const attrs = `data-number="${f.key}"`;
  let line = [
    `<input aria-label="勾选${esc(f.name)}" type="checkbox" data-rkey="on" ${f.on ? 'checked' : ''} ${warn ? 'disabled' : ''}>`,
    `<button class="text docName" data-preview="${f.key}" title="${esc(f.source + (f.why.length ? '　' + f.why.join('，') : ''))}" ${f.error ? 'disabled' : ''}>${esc(f.name)}</button>
 <div class="muteline">${esc(f.modified.slice(5))} 修改　·　${humanSize(f.file.size)}${warn ? '　<span class="alertText">' + esc(f.error || f.why.join('，') || '请核对') + '</span>' : f.approved ? '　已核对' : ''}</div>`,
    `<button class="text stamp" data-editpdf="${f.key}" ${f.error ? 'disabled' : ''}>${esc(f.grade || '年级?')}　${esc(f.subject || '学科?')}<small>${shortDate(f.date)}</small></button>`,
    `<button class="tag ${f.role}" data-editpdf="${f.key}" ${f.error ? 'disabled' : ''}>${esc(PR.roles[f.role])}</button>`,
    String(f.pages || '—'),
    `<input aria-label="${esc(f.name)}份数" type="number" min="1" max="80" step="1" data-rkey="copies" value="${f.copies}" ${f.error ? 'disabled' : ''}>`,
    `<select aria-label="单双面" data-rkey="duplex" ${f.error ? 'disabled' : ''}>${opt({ yes: '双面', no: '单面' }, f.duplex ? 'yes' : 'no')}</select>`,
    `<b data-subtotal>${active ? f.pages * f.copies + ' / ' + PR.sheet(f.pages, f.duplex) * f.copies : '—'}</b>`,
    `<div class="actions">${button('rowedit', warn ? '核对' : '调整', '', warn ? 'tint small' : 'lite small', f.error ? 'disabled' : '')}<button data-preview="${f.key}" class="round" aria-label="预览" ${f.error ? 'disabled' : ''}>${icon('eye')}</button></div>`,
  ];
  line.cls = warn ? 'rowWarn' : f.on ? '' : 'rowInactive';
  line.data = attrs;
  return line;
}
function renderFiles(reset = false) {
  $('batchDrop').hidden = !!Batch.files.length;
  $('fileArea').hidden = !Batch.files.length;
  $('emptySource').textContent = Batch.source.length
    ? '已选 ' + Batch.source.length + ' 份 PDF，本批未命中。点击“全部日期”再看。'
    : '可重复选取，含子目录。单份上限 110 MB。';
  if (reset) {
    const grades = PR.grades.filter((g) => Batch.files.some((f) => f.grade === g));
    if (!grades.includes(Batch.classKey)) Batch.classKey = '';
    $('classPrint').innerHTML = opt(
      { '': '所有年级', ...Object.fromEntries(grades.map((g) => [g, g])) },
      Batch.classKey,
    );
  }
  let list = Batch.files.filter(visibleFile);
  const prev = sel('#fileGrid .tableWrap');
  let x = prev?.scrollLeft || 0,
    y = prev?.scrollTop || 0;
  $('fileGrid').innerHTML = list.length
    ? table(
        ['选', '资料　·　点文件名预览', '班级 / 日期', '去向', '页', '份数', '模式', '面 / 张', '操作'],
        list.map(printRow),
        'queueTable',
      )
    : info('当前视图没有匹配的资料，换个筛选条件试试。');
  const next = sel('#fileGrid .tableWrap');
  if (next && !reset) {
    next.scrollLeft = x;
    next.scrollTop = y;
  }
  batchStats();
}
async function previewDoc(f) {
  if (!f?.file || f.error) return;
  const view = `<div class="previewHead"><div><b>${esc(f.name)}</b><p>${esc(f.source)}</p></div>${button('editPreview', '核对属性', '', 'tint small')}</div>
 <div class="row mid"><button id="prevPDF" class="lite small">上一页</button><small id="peekNo">准备中</small><button id="nextPDF" class="lite small">下一页</button></div>
 <div class="previewPage"><canvas id="peek"></canvas></div>`;
  popup('只读预览', view, 'large');
  const target = $('peek');
  let pos = 1,
    painting = false,
    doc = null,
    alive = true;
  modalDone = () => {
    alive = false;
    if (doc) doc.destroy().catch(() => {});
  };
  const editButton = sel('[data-op=editPreview]');
  editButton.onclick = () => editFile(f);
  try {
    doc = await readDoc(f.file);
    if (!alive) {
      await doc.destroy();
      return;
    }
    async function draw() {
      if (painting || !alive) return;
      painting = true;
      try {
        $('peekNo').textContent = pos + ' / ' + doc.numPages + ' 页';
        $('prevPDF').disabled = pos <= 1;
        $('nextPDF').disabled = pos >= doc.numPages;
        const p = await doc.getPage(pos),
          vp = p.getViewport({ scale: 1 });
        if (!alive) return;
        await paintPDF(p, Math.min(2, 1180 / vp.width), target);
        p.cleanup();
        if (alive) sel('.previewPage').scrollTop = 0;
      } catch (e) {
        if (alive) say(msg(e), true);
      } finally {
        painting = false;
      }
    }
    $('prevPDF').onclick = () => {
      if (!painting && pos > 1) {
        pos--;
        draw();
      }
    };
    $('nextPDF').onclick = () => {
      if (!painting && pos < doc.numPages) {
        pos++;
        draw();
      }
    };
    await draw();
  } catch (e) {
    if (alive) say(msg(e), true);
  }
}
function editFile(f) {
  if (!f || f.error) return;
  popup(
    '核对资料',
    `<h3 class="wrapWord">${esc(f.name)}</h3><p>${esc(f.source)}</p>
 ${f.why.length ? info(esc(f.why.join('，')) + '。确认资料无误后保存。', 'warn') : ''}
 <div class="formGrid">
 <label>年级<select id="efGrade">${listOpt(['', ...PR.grades], f.grade)}</select></label>
 <label>学科<select id="efSubject">${listOpt(['', ...PR.subjects], f.subject)}</select></label>
 <label>用途<select id="efRole">${opt(PR.roles, f.role)}</select></label>
 <label>上课日期<input id="efDate" type="date" value="${esc(f.date)}"></label>
 <label>打印份数<input id="efCopies" type="number" min="1" max="80" value="${f.copies}"></label>
 <label>单双面<select id="efDuplex">${opt({ yes: '双面', no: '单面' }, f.duplex ? 'yes' : 'no')}</select></label></div>
 <label class="check"><input id="efOn" type="checkbox" ${f.on || (!f.approved && f.why.length && !f.duplicate) ? 'checked' : ''}>把这份资料加入打印包</label>
 <p><small>上课日期只用于分组与新文件命名。不会重命名或覆盖原件。</small></p>
 <div class="confirm">${button('efPreview', '预览原稿', 'eye')}${button('efSave', '确认并保存', 'tick', 'dark')}</div>`,
  );
  let pickedDate = !PR.followsWeek(f);
  $('efDate').oninput = () => {
    pickedDate = true;
  };
  $('efGrade').onchange = () => {
    const g = $('efGrade').value;
    if (!pickedDate) $('efDate').value = PR.weekday(Batch.week, Batch.settings[g]?.day ?? -1);
    $('efCopies').value = $('efRole').value === 'teacher' ? 1 : Batch.settings[g]?.students || 1;
  };
  $('efRole').onchange = () =>
    ($('efCopies').value =
      $('efRole').value === 'teacher' ? 1 : Batch.settings[$('efGrade').value]?.students || 1);
  sel('[data-op=efPreview]').onclick = () => previewDoc(f);
  sel('[data-op=efSave]').onclick = () => {
    let next = {
      ...f,
      grade: $('efGrade').value,
      subject: $('efSubject').value,
      role: $('efRole').value,
      date: $('efDate').value,
      copies: $('efCopies').valueAsNumber,
      duplex: $('efDuplex').value === 'yes',
      on: $('efOn').checked,
      approved: true,
      dirty: true,
      manualDate: true,
    };
    if (!PR.valid(next)) {
      say('请检查 ' + PR.issues(next).join('、') + '。份数应为 1 至 80 的整数。', true);
      return;
    }
    Object.assign(f, next);
    dismiss();
    Batch.files.sort(PR.sort);
    renderFiles(true);
  };
}

function schedulePrint() {
  const rows = PR.grades.map((g, i) => {
    let c = Batch.settings[g];
    return [
      g,
      `<input data-students="${i}" type="number" min="1" max="80" value="${c.students}" aria-label="${g} 人数">`,
      `<select data-day="${i}" aria-label="${g} 上课星期">${opt({ '-1': '逐份填写', 1: '周一', 2: '周二', 3: '周三', 4: '周四', 5: '周五', 6: '周六', 0: '周日' }, c.day)}</select>`,
      PR.weekday(Batch.week, c.day) || '待填',
    ];
  });
  popup(
    '学生份数与上课星期',
    `<p>每个年级可设常用人数。教师资料默认 1 份。文件名已注明日期时，优先采用原日期。临时调课可在单份资料上调整。</p>
 ${table(['年级', '学生人数', '上课星期', '当前上课日'], rows, 'peopleRows')}
 <label class="check"><input id="useDefaultsNow" type="checkbox" checked>将新设置应用到这批资料的份数与未手动指定的日期</label>
 <div class="confirm">${button('loadPeople', '导入设定', 'up', 'lite small')}${button('exportPeople', '导出设定', 'save', 'lite small')}${button('restorePeople', '恢复内置值', '', 'text small')}${button('savePeople', '保存设置', 'tick', 'dark')}</div>`,
  );
  function showDates() {
    all('[data-day]').forEach(
      (e) => (e.closest('tr').lastElementChild.textContent = PR.weekday(Batch.week, +e.value) || '待填'),
    );
  }
  function fill(defaults) {
    PR.grades.forEach((g, i) => {
      sel('[data-students="' + i + '"]').value = defaults[g].students;
      sel('[data-day="' + i + '"]').value = defaults[g].day;
    });
    showDates();
  }
  function read() {
    let config = PR.standard();
    for (const [i, g] of PR.grades.entries()) {
      const students = sel('[data-students="' + i + '"]').valueAsNumber,
        day = +sel('[data-day="' + i + '"]').value;
      if (!Number.isInteger(students) || students < 1 || students > 80) {
        say(g + '人数需为 1 至 80 的整数。', true);
        return null;
      }
      config[g] = { students, day };
    }
    return config;
  }
  sel('[data-op=restorePeople]').onclick = () => fill(PR.standard());
  sel('[data-op=exportPeople]').onclick = () => {
    const config = read();
    if (config) exportJSON('PaperMint_班级设置', { type: 'PaperMint.Classes/1', classes: config });
  };
  sel('[data-op=loadPeople]').onclick = () =>
    openJSON((x) => {
      if (
        x?.type !== 'PaperMint.Classes/1' ||
        !x.classes ||
        Object.keys(x.classes).length !== PR.grades.length
      )
        throw Error('请选择 PaperMint 班级设置。');
      const config = validDefaults(x.classes);
      for (const grade of PR.grades)
        if (
          config[grade].students !== x.classes[grade]?.students ||
          config[grade].day !== x.classes[grade]?.day
        )
          throw Error(grade + ' 的人数或星期不合规。');
      fill(config);
      say('已填入设置，请检查后按「保存设置」。');
    });
  all('[data-day]').forEach((e) => (e.onchange = showDates));
  sel('[data-op=savePeople]').onclick = () => {
    const config = read();
    if (!config) return;
    Batch.settings = config;
    const persisted = remember('defaults', config);
    if ($('useDefaultsNow').checked) {
      for (let f of Batch.files) {
        f.copies = PR.defaultCount(f, config);
        f.dirty = true;
        if (PR.followsWeek(f)) f.date = PR.weekday(Batch.week, config[f.grade]?.day ?? -1);
        if (!PR.valid(f)) f.on = false;
      }
    }
    dismiss();
    Batch.files.sort(PR.sort);
    renderFiles(true);
    say(
      persisted ? '已保存本机默认设置。' : '此浏览器限制保存，设置仅在本次生效。可导出设定留存。',
      !persisted,
    );
  };
}
function batchOverview(prepare = false) {
  const x = PR.stats(Batch.files);
  const rows = PR.groups(Batch.files).map(([k, f]) => {
    let s = PR.stats(f);
    return [k.replaceAll('_', '　'), s.documents, s.copies, s.sides, s.blanks, s.sheets];
  });
  let others = Batch.files.filter((f) => PR.active(f) && f.role === 'teacher' && f.copies > 1);
  popup(
    prepare ? '生成前确认' : '分组预览',
    `<p>${x.documents} 份原稿，按份数展开为 ${x.copies} 份。${x.sides} 个印刷面，${x.sheets} 张纸。另补 ${x.blanks} 个空白背面。</p>
 ${x.review ? info('有 ' + x.review + ' 份待核对，本次一律排除。', 'warn') : ''}
 ${others.length ? info('发现 ' + others.length + ' 份教师资料设为多份，请确认是否有意。', 'warn') : ''}
 ${table(['组别', '稿件', '份', '面', '空白', '张'], rows, 'groupOverview')}
 ${info('学生与教师版分包。已展开份数，每个文件只需打印 1 份。双面关闭跳过空白页，并按源纸型选择翻边方式。')}
 <div class="confirm">${button('cancelPackage', '返回调整')}${button('createPackage', '生成 ZIP', 'box', 'dark')}</div>`,
    'large',
  );
  sel('[data-op=cancelPackage]').onclick = dismiss;
  sel('[data-op=createPackage]').onclick = () => {
    dismiss();
    exportPrintZIP().catch((e) => say(msg(e), true));
  };
}
function dateNotice() {
  if (Batch.source.length) return scanFiles(Batch.source);
  else renderFiles();
}
function controlsDates() {
  $('dateFrom').value = Batch.from;
  $('dateTo').value = Batch.to;
  $('includeDates').checked = Batch.useDates;
  $('dateFrom').disabled = $('dateTo').disabled = !Batch.useDates;
}
async function commandBatch(e) {
  const el = e.target.closest('button');
  if (!el || el.disabled) return;
  const d = el.dataset,
    op = d.op;
  if (op === 'stop') {
    Batch.stop = true;
    return;
  }
  if (Batch.working) return;
  if (d.pfilter) {
    Batch.mode = d.pfilter;
    renderFiles(true);
    return;
  }
  if (d.preview !== undefined) {
    await previewDoc(rowKey(d.preview));
    return;
  }
  if (d.editpdf !== undefined || op === 'rowedit') {
    editFile(rowKey(d.editpdf ?? el.closest('tr')?.dataset.number));
    return;
  }
  switch (op) {
    case 'batchSample':
      return applyExample('batch');
    case 'folder':
      $('chooseDir').value = '';
      $('chooseDir').click();
      return;
    case 'files':
      $('choosePDF').value = '';
      $('choosePDF').click();
      return;
    case 'schedule':
      schedulePrint();
      return;
    case 'recent':
      Batch.useDates = true;
      Batch.from = days(bj(), -1);
      Batch.to = bj();
      controlsDates();
      return dateNotice();
    case 'alldate':
      Batch.useDates = false;
      controlsDates();
      return dateNotice();
    case 'rescan':
      if (!Batch.source.length) {
        say('请先选文件夹或添加 PDF。');
        return;
      }
      return dateNotice();
    case 'dumpconfig':
      exportJSON('打印批次_' + stamp(), jobConfig());
      return;
    case 'fileconfig':
      openJSON(applyJob);
      return;
    case 'studentZip':
      return studentOnly();
    case 'summary':
    case 'pack':
      batchOverview(op === 'pack');
      return;
    case 'export':
      save('打印清单_' + stamp() + '.csv', checklist(), 'text/csv;charset=utf-8');
      return;
    case 'new':
      if (!Batch.source.length) return;
      popup(
        '清空本批清单',
        `<p>将清空当前选择与未导出的调整。磁盘上的 PDF 和本机班级设置都保留。</p><div class="confirm">${button('clearCancel', '取消')}${button('clearYes', '清空列表', '', 'dark')}</div>`,
      );
      sel('[data-op=clearCancel]').onclick = dismiss;
      sel('[data-op=clearYes]').onclick = () => {
        Object.assign(Batch, {
          source: [],
          files: [],
          seen: new Map(),
          query: '',
          mode: 'all',
          classKey: '',
        });
        dismiss();
        drawBatch();
      };
      return;
    case 'pickVisible':
    case 'unpick':
    case 'two':
    case 'one':
    case 'restoreCount': {
      const visible = Batch.files.filter(visibleFile);
      for (const f of visible) {
        if (f.error) continue;
        if (op === 'pickVisible' || op === 'unpick') f.on = op === 'pickVisible' && PR.valid(f);
        if (op === 'two' || op === 'one') f.duplex = op === 'two';
        if (op === 'restoreCount') f.copies = PR.defaultCount(f, Batch.settings);
        f.dirty = true;
      }
      renderFiles();
      return;
    }
  }
}
function changeBatch(e) {
  const x = e.target,
    k = x.dataset.rkey;
  if (k) {
    const f = rowKey(x.closest('[data-number]').dataset.number);
    if (k === 'on') f.on = PR.valid(f) && x.checked;
    if (k === 'copies') {
      const n = x.valueAsNumber;
      if (!Number.isInteger(n) || n < 1 || n > 80) {
        x.value = f.copies;
        say('份数应为 1 至 80 的整数，已保留原值。', true);
        return;
      }
      f.copies = n;
    }
    if (k === 'duplex') f.duplex = x.value === 'yes';
    f.dirty = true;
    if (!visibleFile(f)) renderFiles();
    else {
      const row = x.closest('tr');
      row.classList.toggle('rowInactive', !f.on);
      sel('[data-subtotal]', row).textContent = PR.active(f)
        ? f.pages * f.copies + ' / ' + PR.sheet(f.pages, f.duplex) * f.copies
        : '—';
      batchStats();
    }
    return;
  }
  if (x.id === 'classPrint') {
    Batch.classKey = x.value;
    renderFiles();
    return;
  }
  if (x.id === 'cycleWeek') {
    if (!dayOK(x.value)) {
      x.value = Batch.week;
      return;
    }
    Batch.week = x.value;
    for (const f of Batch.files)
      if (PR.followsWeek(f)) {
        f.date = PR.weekday(Batch.week, Batch.settings[f.grade]?.day ?? -1);
        if (!PR.valid(f)) f.on = false;
      }
    Batch.files.sort(PR.sort);
    renderFiles(true);
    return;
  }
  if (['dateFrom', 'dateTo', 'includeDates'].includes(x.id)) {
    Batch.useDates = $('includeDates').checked;
    Batch.from = $('dateFrom').value;
    Batch.to = $('dateTo').value;
    controlsDates();
    if (Batch.source.length) say('日期已更改，点击「应用筛选」更新本批文件。');
  }
}
function initBatch() {
  drawBatch();
  const area = $('batch'),
    catcher = (e) => say(msg(e), true);
  area.onclick = (e) => commandBatch(e).catch(catcher);
  area.onchange = changeBatch;
  area.oninput = (e) => {
    if (e.target.id === 'printQuery') {
      Batch.query = e.target.value.trim();
      renderFiles();
    }
  };
  $('choosePDF').onchange = (e) => {
    if (e.target.files.length) scanFiles(e.target.files, true).catch(catcher);
  };
  $('chooseDir').onchange = (e) => {
    if (e.target.files.length) scanFiles(e.target.files, false).catch(catcher);
  };
  area.ondragover = (e) => {
    e.preventDefault();
    if (!Batch.working) $('basket').classList.add('hover');
  };
  area.ondragleave = (e) => {
    if (!area.contains(e.relatedTarget)) $('basket').classList.remove('hover');
  };
  area.ondrop = async (e) => {
    e.preventDefault();
    $('basket').classList.remove('hover');
    if (Batch.working) return;
    try {
      await scanFiles(await folderFiles(e.dataTransfer.items), true);
    } catch (err) {
      catcher(err);
    }
  };
}

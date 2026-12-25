/* Self-contained examples, generated from scratch. No third-party worksheets. */
async function examplePDF(n = 3, teacher = false, change = false) {
  const lib = await pdfWriter(),
    doc = await lib.PDFDocument.create();
  doc.setProducer('PaperMint');
  doc.setTitle(teacher ? 'Teacher copy' : 'Practice');
  const palettes = [
    ['#185949', '#D3F0E2', '#EC9948'],
    ['#41548d', '#e0e5f6', '#ec9249'],
    ['#8a4639', '#fae0cc', '#399c7e'],
  ];
  const names = ['三角形的面积', '一组数的规律', '每一份是多少'];
  for (let i = 0; i < n; i++) {
    const cv = document.createElement('canvas');
    cv.width = 1000;
    cv.height = 1414;
    const c = cv.getContext('2d'),
      [ink, fog, accent] = palettes[i % 3];
    const mark = (s, x, y, size = 30, color = ink, bold = false) => {
      c.fillStyle = color;
      c.font = (bold ? 'bold ' : '') + size + 'px "Microsoft YaHei", sans-serif';
      c.fillText(s, x, y);
    };
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    rect(0, 0, 1000, 1414, 'white');
    rect(60, 78, 13, 49, accent);
    mark('数学   /   ' + (teacher ? '教师答案' : '学生卷'), 91, 116, 34, ink, true);
    mark('0' + (i + 1), 824, 155, 115, ink, true);
    mark(names[i % 3], 64, 242, 60, ink, true);
    rect(64, 295, 872, 398, fog);
    if (i % 3 === 0) {
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(205, 611);
      c.lineTo(442, 347);
      c.lineTo(788, 611);
      c.closePath();
      c.fill();
      rect(439, 350, 6, 260, accent);
      mark('8 cm', 441, 659, 28);
      mark('5 cm', 459, 522, 27, '#ffffff');
    } else if (i % 3 === 1) {
      [2, 4, 8, 2, 4, 8].forEach((k, j) => {
        c.fillStyle = j % 3 === 2 ? accent : ink;
        c.beginPath();
        c.arc(166 + j * 132, 482, 53, 0, 2 * Math.PI);
        c.fill();
        mark(k, 151 + j * 132, 501, 52, '#ffffff', true);
      });
    } else {
      for (let j = 0; j < 4; j++) rect(186 + j * 158, 390, 146, 192, j === 0 ? accent : ink);
      mark('100%', 448, 643, 34);
    }
    const a = change && i === 0 ? 10 : 8;
    const q = [
      [
        change ? '将底改为 10 厘米，高不变，求面积。' : '根据图中的底和高，求三角形面积。',
        '面积是 ' + (a * 5) / 2 + ' 平方厘米。',
      ],
      ['照这样排下去，第 18 个数是几？', '第 18 个数是 8。'],
      ['绿色部分占整个长条的百分之几？', '绿色部分占 25%。'],
    ][i % 3];
    mark('01', 64, 776, 32, accent, true);
    mark(q[0], 143, 779, 36, ink, true);
    if (teacher) mark(q[1], 143, 872, 34, ink, true);
    [925, 1030, 1135].forEach((y) => rect(67, y, 868, 3, '#e3e8e7'));
    rect(64, 1280, 870, 3, ink);
    mark('PaperMint   /   试用样例', 64, 1337, 25);
    mark('0' + (i + 1) + '   /   0' + n, 831, 1337, 25);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')),
      png = await doc.embedPng(await blob.arrayBuffer());
    const page = doc.addPage([500, 707]);
    page.drawImage(png, { x: 0, y: 0, width: 500, height: 707 });
    cv.width = cv.height = 1;
  }
  return new File(
    [await doc.save()],
    bj() + '_五年级_数学_课堂练习_' + (teacher ? '教师答案' : '学生卷') + '.pdf',
    { type: 'application/pdf' },
  );
}
let samplePending = false;
async function applyExample(type) {
  if (samplePending) return;
  if (type === 'batch' && Batch.source.length) throw Error('请先保存并清空当前分印清单，再试用样例。');
  if (type === 'verify' && [V.teacher, V.student].some((k) => k.before || k.after))
    throw Error('请先清空本次比对，再试用样例。');
  if (type === 'studio' && Studio.pages.length) throw Error('工作区已有文件，未再加入样例。');
  samplePending = true;
  const btn = sel(
    type === 'batch' ? '[data-op=batchSample]' : type === 'studio' ? '[data-op=demo]' : '[data-op=vDemo]',
  );
  if (btn) btn.disabled = true;
  try {
    const a = await examplePDF(3);
    if (type === 'studio') {
      if (!Studio.pages.length) await addSources([a]);
      return;
    }
    if (type === 'batch') {
      const b = await examplePDF(1, true);
      if (Batch.source.length || Batch.working) return;
      Batch.useDates = false;
      $('includeDates').checked = false;
      controlsDates();
      await scanFiles([a, b]);
      const first = Batch.files.find((f) => f.role === 'student');
      if (first) {
        first.copies = 2;
        first.dirty = true;
      }
      renderFiles(true);
      say('样例已放入两份学生卷和一份教师版，未修改你的班级设置。');
      return;
    }
    const b = await examplePDF(3, false, true);
    if ([V.teacher, V.student].some((k) => k.before || k.after)) return;
    await setVerifyFile('student', 'before', a);
    await setVerifyFile('student', 'after', b);
    V.needTeacher = false;
    V.student.boxes = [{ x: 0.13, y: 0.51, w: 0.8, h: 0.071, page: 1 }];
    V.student.confirmed = false;
    drawVerify();
    say('样例只改了第 1 页的题干。请检查示例框，确认后开始比对。');
  } finally {
    samplePending = false;
    if (btn) btn.disabled = false;
  }
}

/* Never put the complete job log, teacher PDFs, or file names in a student package. */
async function inspectStudent(files) {
  const blocking = [],
    images = [];
  for (const [ix, f] of files.entries()) {
    checkBatchStudent(f);
    let doc;
    try {
      const data = await f.file.arrayBuffer();
      if ((await digest(data)) !== f.hash) throw Error('原稿已变更，请重新扫描。');
      doc = await readDoc(new File([data], 'check.pdf'), true);
      for (let j = 1; j <= doc.numPages; j++) {
        stopWork();
        progress('复核学生卷　' + (ix + 1) + ' / ' + files.length + '　' + f.name, j, doc.numPages);
        const pg = await doc.getPage(j);
        try {
          const txt = (await pg.getTextContent()).items
            .map((t) => t.str || '')
            .join('')
            .normalize('NFKC')
            .replace(/\s+/g, '');
          if (
            /教师(?:版|用|专用|解析|答案)|教师参考|仅供教师|参考答案|答案解析|解题详解|教师讲评|参考解答|答案与解析|Teacher(?:s)?(?:Copy|Edition)|AnswerKey/i.test(
              txt,
            )
          )
            blocking.push([f.name, j]);
          if (txt.length < 8) images.push([f.name, j]);
        } finally {
          pg.cleanup();
        }
      }
    } finally {
      if (doc) await doc.destroy();
    }
  }
  return { blocking, images };
}
function checkBatchStudent(f) {
  if (f.role !== 'student' || !PR.active(f) || f.form || f.error) throw Error('仅能导出核对过的学生材料。');
}
/* Screen copies contain only visible print pixels, never the input PDF objects. */
async function studentArchive(files, printing = false) {
  if (!files.length) throw Error('没有选中的学生卷。');
  files.forEach(checkBatchStudent);
  const kit = await pdfWriter(),
    docs = [];
  const list = printing ? files : files.map((f) => ({ ...f, duplex: false, copies: 1 }));
  let finished = 0,
    bytes = 0;
  const sheets = PR.stats(list).rawPages;
  if (sheets > 350 || PR.stats(list).sides + PR.stats(list).blanks > 1500)
    throw Error('学生包请分批处理，每批原稿最多 350 页，成品最多 1,500 页。');
  for (const group of PR.layout(list)) {
    const output = await kit.PDFDocument.create();
    const name = printing ? group.label : group.label.replace(/_单面$/, '_阅读版');
    output.setTitle(name);
    output.setCreator('PaperMint');
    output.setProducer('PaperMint');
    for (const f of group.items) {
      stopWork();
      const source = await f.file.arrayBuffer();
      if ((await digest(source)) !== f.hash) throw Error('复核后原稿有变化，请重新扫描。');
      const input = await readDoc(new File([source], 'content.pdf'), true);
      const images = [];
      try {
        if (input.numPages !== f.pages) throw Error('实际页数不一致，请重新扫描。');
        for (let i = 1; i <= f.pages; i++) {
          stopWork();
          progress('生成学生副本　' + f.name, ++finished, sheets);
          const pg = await input.getPage(i);
          try {
            const { width: w, height: h } = pg.getViewport({ scale: 1 });
            const cv = await paintPDF(pg, Math.min(2.5, 3500 / Math.max(w, h), Math.sqrt(1e7 / (w * h))));
            const jpg = await new Promise((ok, fail) =>
              cv.toBlob((blob) => (blob ? ok(blob) : fail(Error('页面图像未生成。'))), 'image/jpeg', 0.94),
            );
            cv.width = cv.height = 1;
            bytes += jpg.size;
            if (bytes > 180 * 1024 * 1024) throw Error('生成的学生包超过 180 MB。请减少文件后重试。');
            images.push({ image: await output.embedJpg(await jpg.arrayBuffer()), w, h });
          } finally {
            pg.cleanup();
          }
        }
      } finally {
        await input.destroy();
      }
      for (let copy = 0; copy < f.copies; copy++) {
        for (const { image, w, h } of images)
          output.addPage([w, h]).drawImage(image, { x: 0, y: 0, width: w, height: h });
        if (f.duplex && images.length % 2) output.addPage([images.at(-1).w, images.at(-1).h]);
      }
    }
    if (output.getPageCount() !== group.plan.length) throw Error('导出页数与清单不一致。');
    const bytesOut = await output.save({ useObjectStreams: true, addDefaultPage: false });
    const check = await readDoc(new File([bytesOut], 'copy.pdf'), true);
    try {
      if (check.numPages !== group.plan.length) throw Error('回读页数不一致。');
    } finally {
      await check.destroy();
    }
    docs.push([name + '.pdf', bytesOut]);
  }
  stopWork();
  return zip(docs);
}
async function studentOnly() {
  const chosen = Batch.files.filter((f) => PR.active(f) && f.role === 'student');
  if (!chosen.length) return;
  Batch.stop = false;
  busyPrint(true);
  let report;
  try {
    report = await inspectStudent(chosen);
    stopWork();
  } finally {
    busyPrint(false);
  }
  const list = (arr) =>
    table(
      ['文件', '页码'],
      arr.slice(0, 50).map(([file, p]) => [esc(file), p]),
    );
  if (report.blocking.length) {
    popup(
      '发现疑似答案页，已停止导出',
      info('请预览对应页。可在页面整理中移除答案页，另存后重新加入。这里只显示前 50 处。', 'warn') +
        list(report.blocking),
      'large',
    );
    return;
  }
  const stats = PR.stats(chosen),
    files = chosen.map((f) => [esc(f.name), f.pages + ' 页', f.copies + ' 份']);
  popup(
    '只发学生卷',
    `<div class="prose">
 <p>每份成品使用打印外观生成图片 PDF，不附带原始文本层、嵌入附件、教师文件或批次清单。生成后无法选择文字。</p>
 <label class="check"><input name="shareMode" type="radio" value="read" checked>发给学生　每份只放一次，共 ${stats.rawPages} 页，无补白</label>
 <label class="check"><input name="shareMode" type="radio" id="sharePrint" value="print">交给打印店　展开份数并补白，约 ${stats.sheets} 张纸</label>
 ${report.images.length ? info('有 ' + report.images.length + ' 页文字不足，可能为扫描件或图片，请目视核对。', 'warn') + '<details><summary>查看前 50 处</summary>' + list(report.images) + '</details>' : ''}
 ${table(['学生原稿', '页数', '交给打印店时'], files)}
 <p>检测只识别部分文字标记。照片、手写答案、姓名和可见批注仍可能出现在画面上。请核对实际页面，分班发送。</p>
 <label class="check"><input id="studentConfirm" type="checkbox">已人工检查所选材料，不含教师答案及不宜分享的内容</label>
 <div class="confirm"><button id="studentSave" disabled class="dark">导出学生包</button></div></div>`,
    'large',
  );
  $('studentConfirm').onchange = (e) => ($('studentSave').disabled = !e.target.checked);
  $('studentSave').onclick = async () => {
    if (!$('studentConfirm').checked) return;
    const print = $('sharePrint').checked;
    dismiss();
    Batch.stop = false;
    busyPrint(true);
    try {
      const data = await studentArchive(chosen, print);
      stopWork();
      save((print ? '学生打印包_' : '学生阅读包_') + stamp() + '.zip', data);
      say(print ? '已准备学生打印包。每个文件只印 1 份。' : '已准备学生阅读包。请按文件名分班发送。');
    } catch (e) {
      say(msg(e), true);
    } finally {
      busyPrint(false);
    }
  };
}

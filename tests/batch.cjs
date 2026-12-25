const { pages, entries, upload, PDF } = require('./fixtures.cjs');
module.exports = async ({
  page,
  go,
  fs,
  path,
  out,
  click,
  shot,
  value,
  assert,
  adjust,
  sizes,
  download,
}) => {
  await go('build/paper.html');
  await click('[data-tab=batch]');
  const q = (fn) => page.evaluate(fn),
    op = (k) => '[data-op="' + k + '"]',
    doOp = (k) => click(op(k));
  const stats = () => q(() => PR.stats(Batch.files)),
    loadZip = (file) => entries(fs.readFileSync(path.join(out, file)));
  const clear = async () => {
    await doOp('new');
    await doOp('clearYes');
    await page.waitForSelector('#dialog', { state: 'hidden' });
  };
  const files = async (list) => {
    const scan = await q(() => Batch.scan);
    await page.setInputFiles('#choosePDF', list);
    await page.waitForFunction((n) => !Batch.working && Batch.scan > n, scan);
  };
  const share = async (mode, filename) => {
    await doOp('studentZip');
    await page.waitForSelector('#studentConfirm');
    assert(await page.isDisabled('#studentSave'));
    if (mode === 'print') await click('#sharePrint');
    await click('#studentConfirm');
    await download('#studentSave', filename);
    return loadZip(filename);
  };
  await doOp('batchSample');
  await page.waitForSelector('#fileGrid tbody tr');
  let x = await stats();
  assert.deepEqual([x.student, x.teacher, x.sides, x.copies, x.sheets, x.blanks], [1, 1, 7, 3, 5, 3]);
  await doOp('studentZip');
  await page.waitForSelector('#studentConfirm');
  assert.match(await value('#dialog'), /扫描件/);
  await click('#close');
  await clear();
  await doOp('schedule');
  await adjust('[data-students="4"]', 3);
  await adjust('[data-day="4"]', 1);
  await download(op('exportPeople'), 'classes.json');
  await doOp('restorePeople');
  assert.equal(await page.inputValue('[data-students="4"]'), '1');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), doOp('loadPeople')]);
  await chooser.setFiles(path.join(out, 'classes.json'));
  await page.waitForFunction(() => document.querySelector('[data-students="4"]').value === '3');
  await doOp('savePeople');
  await page.reload();
  await click('[data-tab=batch]');
  assert.deepEqual(await q(() => Batch.settings['五年级']), { students: 3, day: 1 });
  const student = await pages(['Lesson 01', 'Lesson 02', 'Lesson 03'], { link: true });
  const teacher = await pages(['Answer Key']);
  const studentFile = upload('2030-01-16_五年级_数学_学生卷_代号A.pdf', student);
  await files([
    studentFile,
    upload('2030-01-16_五年级_数学_教师版_私有B.pdf', teacher),
    upload('2030-01-16_五年级_数学_学生卷_重复.pdf', student),
    upload('bad.pdf', Buffer.from('bad data')),
    upload('2030-01-16_五年级_数学_学生卷_表单.pdf', await pages(['Test'], { form: true })),
  ]);
  x = await stats();
  assert.deepEqual(
    [x.scans, x.documents, x.student, x.teacher, x.sides, x.copies, x.sheets, x.blanks, x.review],
    [5, 2, 1, 1, 10, 4, 7, 4, 3],
  );
  await adjust('[data-number="0"] [data-rkey="copies"]', 2);
  x = await stats();
  assert.deepEqual([x.sides, x.sheets, x.blanks], [7, 5, 3]);
  await click('[data-pfilter=student]');
  assert.match(await value('#filterNote'), /1 份被当前视图隐藏/);
  await doOp('pack');
  await download(op('createPackage'), 'batch.zip');
  const pack = loadZip('batch.zip');
  assert.equal(pack.size, 7);
  assert.match(pack.get('03_页码对照.csv').toString(), /有意置空/);
  let found = 0;
  for (const [name, buf] of pack) {
    if (!name.endsWith('.pdf')) continue;
    found++;
    assert.equal((await PDF.PDFDocument.load(buf)).getPageCount(), name.includes('学生课堂') ? 8 : 2);
  }
  assert.equal(found, 2);
  for (const kind of ['read', 'print']) {
    const shared = await share(kind, kind + '.zip');
    assert.equal(shared.size, 1);
    const [[name, bytes]] = [...shared];
    assert.doesNotMatch(name, /教师|代号A|私有B|\/|\.csv|\.json/);
    assert.match(name, kind === 'read' ? /_阅读版\.pdf$/ : /_双面\.pdf$/);
    const doc = await PDF.PDFDocument.load(bytes);
    assert.equal(doc.getPageCount(), kind === 'read' ? 3 : 8);
    assert(!doc.getAuthor());
    assert(doc.getPages().every((p) => !p.node.Annots()?.size()));
    assert(!bytes.includes(Buffer.from('test-only-note')));
  }
  await download(op('dumpconfig'), 'batch.json');
  await adjust('[data-number="0"] [data-rkey="copies"]', 5);
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), doOp('fileconfig')]);
  await picker.setFiles(path.join(out, 'batch.json'));
  await page.waitForFunction(() => PR.stats(Batch.files).copies === 3);
  const restored = await q(() => {
    const x = jobConfig();
    x.docs[0].copies = -2;
    try {
      applyJob(x);
      return false;
    } catch {
      return PR.stats(Batch.files).copies === 3;
    }
  });
  assert(restored);
  await sizes(380);
  assert(await q(() => document.documentElement.scrollWidth <= 380));
  await sizes(1280);
  await clear();
  await files([upload(studentFile.name, await pages(['Exercise 1', 'Teacher Edition']))]);
  await doOp('studentZip');
  await page.waitForSelector('#dialog[open]');
  assert.match(await value('#dialog'), /疑似答案页/);
  assert.equal(await page.locator('#studentSave').count(), 0);
  assert.equal(await value('#dialog tbody tr td:last-child'), '2');
  await click('#close');
  await clear();
  await files([upload('2030-01-16_五年级_数学_学生卷.pdf', await pages(['Different']))]);
  await q(() => {
    let cfg = jobConfig();
    cfg.docs[0].sha = '000';
    let rejected = false;
    try {
      applyJob(cfg);
    } catch {
      rejected = true;
    }
    if (!rejected) throw Error('mismatched input accepted');
  });
  console.log(
    'Print routing, classes, round-trip, mixed errors, duplicate blocking, student packages and answer detection OK',
  );
};

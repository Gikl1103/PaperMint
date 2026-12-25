module.exports = async ({ page, work, fs, path, go, click, shot, assert, adjust, sizes, download }) => {
  const q = (s) => page.evaluate(s),
    dir = path.join(work, 'build/test-data/pairs');
  await go('build/paper.html');
  await click('[data-tab=verify]');
  const imp = async (k, v, where) => {
    const location = path.join(dir, where);
    const fn = fs
      .readdirSync(location)
      .find((f) => f.endsWith((k === 'student' ? '学生卷' : '教师答案') + '.pdf'));
    let old = await q('V.serial');
    await page.setInputFiles('#v_' + k + '_' + v, path.join(location, fn));
    await page.waitForFunction((n) => !V.busy && V.serial > n, old, { timeout: 9000 });
  };
  await shot('verifyWelcome');
  for (const k of ['student', 'teacher'])
    for (const v of ['before', 'after']) await imp(k, v, v === 'before' ? '原版' : '只换两题');
  await click('[data-vrole=student]');
  await page.fill('#vQuestions', '8,9');
  await click('[data-op=vBoth]');
  assert.deepEqual(await q('[V.student.boxes.length,V.teacher.boxes.length]'), [2, 2]);
  const ok = async (k) => {
    await click('[data-vrole=' + k + ']');
    await page.check('#vChecked');
  };
  await ok('teacher');
  await ok('student');
  await page.waitForFunction(() => $('vLoading').hidden);
  await shot('verifySelection');
  await download('[data-op=vSaveBounds]', 'bounds.json');
  const run = async (expected) => {
    await click('[data-op=vCompare]');
    await page.waitForFunction(() => !!V.report && !V.busy, null, { timeout: 20000 });
    await page.waitForFunction(() => $('vLoading')?.hidden);
    await page.waitForTimeout(460);
    let r = await q('[V.report.status,V.report.roles.map(r=>[r.flags,r.warn,r.outside])]');
    console.log(r[0], JSON.stringify(r[1]).slice(0, 350));
    assert.equal(r[0], expected);
  };
  await run('通过');
  await download('[data-op=vExport]', 'okPair.html');
  await download('[data-op=vJson]', 'okPair.json');
  await imp('student', 'after', '误改页脚');
  await run('不通过');
  await download('[data-op=vExport]', 'badPair.html');
  await shot('verifyOutcome');
  for (const w of [1280, 980, 840, 780, 414]) {
    await sizes(w);
    let extra = await q('document.documentElement.scrollWidth-window.innerWidth');
    assert(extra <= 1, w + ' overflow ' + extra);
  }
  await sizes(1450);
  await click('[data-vjump=student-2]');
  await page.waitForFunction(() => $('vLoading').hidden);
  await page.waitForTimeout(300);
  assert(await q('V.ink.outside>0'));
  await shot('verifyDelta');
  await click('[data-vlayer=before]');
  await click('[data-op=vClearBoxes]');
  assert.equal(await q('V.report'), null);
  await page.waitForFunction(() => $('vLoading').hidden);
  const r = await page.locator('#vViewport').boundingBox();
  await page.mouse.move(r.x + 100, r.y + 145);
  await page.mouse.down();
  await page.mouse.move(r.x + 500, r.y + 250, { steps: 8 });
  await page.mouse.up();
  assert.equal(await q('V.student.boxes.length'), 1);
  await click('[data-op=vUndo]');
  assert.equal(await q('V.student.boxes.length'), 0);
  await click('[data-op=vReadBounds]');
  await page.setInputFiles('#presetsFile', path.join(work, 'build/test-data/bounds.json'));
  await page.waitForFunction(() => V.student.boxes.length === 2 && !V.student.confirmed);
  await ok('teacher');
  await ok('student');
  await imp('student', 'after', '误改题号');
  await run('不通过');
  await imp('student', 'after', '缺少页面');
  await run('不通过');
  await imp('student', 'after', '只换两题');
  await imp('teacher', 'after', '原版');
  await run('待核对');
  await click('[data-op=vReset]');
  await click('[data-reset-yes]');
  assert.equal(await q('V.student.before'), null);
  for (const f of ['okPair', 'badPair']) {
    await go('build/test-data/' + f + '.html');
    assert(
      await q('[...document.images].every(x=>x.complete&&x.naturalWidth>0)&&document.images.length>0'),
    );
    assert.equal(await page.locator('h1 span').textContent(), f === 'okPair' ? '通过' : '不通过');
  }
};

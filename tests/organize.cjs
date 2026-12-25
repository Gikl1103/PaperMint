const { pages, entries, upload, PDF } = require('./fixtures.cjs');
module.exports = async ({ page, go, fs, path, out, click, shot, assert, adjust, sizes, download }) => {
  await go('build/paper.html');
  const op = (k) => '#studio [data-op="' + k + '"]',
    doOp = (k) => click(op(k)),
    q = (fn) => page.evaluate(fn);
  const first = await pages(['A', 'B', 'C', 'D'], { corners: true });
  const doc = await pages(['Ink', ''], { link: true });
  const tiles = page.locator('.pageTile'),
    order = () => q(() => Studio.pages.map((p) => p.page));
  await page.setInputFiles('#addSource', [
    upload('Color.pdf', first),
    upload('marks.pdf', doc),
    upload('same.pdf', first),
    upload('form.pdf', await pages(['form'], { form: true })),
  ]);
  await page.waitForSelector('#dialog[open]');
  assert.match(await page.innerText('#dialog'), /表单/);
  assert.match(await page.innerText('#dialog'), /内容相同/);
  await click('#close');
  await page.waitForSelector('.pageTile canvas');
  assert.deepEqual(await order(), [1, 2, 3, 4, 1, 2]);
  await page.fill('#pageRange', '1、3至4');
  await page.press('#pageRange', 'Enter');
  assert.equal(await page.locator('[data-page-tile][aria-pressed=true]').count(), 3);
  await doOp('only');
  assert.deepEqual(await order(), [1, 3, 4]);
  await doOp('undo');
  await doOp('duplicate');
  assert.deepEqual(await order(), [1, 2, 3, 4, 1, 3, 4, 1, 2]);
  await doOp('blank');
  assert.equal(await q(() => Studio.pages[7].blank), true);
  await doOp('undo');
  await doOp('undo');
  await doOp('none');
  await tiles.nth(1).click();
  await tiles.nth(3).click({ modifiers: ['Shift'] });
  assert.deepEqual(await q(() => chosen().map((p) => p.page)), [2, 3, 4]);
  await doOp('earlier');
  assert.deepEqual(await order(), [2, 3, 4, 1, 1, 2]);
  await doOp('undo');
  await doOp('none');
  await tiles.nth(2).dragTo(tiles.first(), { targetPosition: { x: 9, y: 40 } });
  assert.deepEqual(await order(), [3, 1, 2, 4, 1, 2]);
  await page.keyboard.press('Control+z');
  assert.deepEqual(await order(), [1, 2, 3, 4, 1, 2]);
  await doOp('redo');
  await doOp('undo');
  await doOp('none');
  await page.fill('#pageRange', '1,2');
  await doOp('range');
  await click('#extraEdit summary');
  await download(op('split'), 'split.zip');
  const split = entries(fs.readFileSync(path.join(out, 'split.zip')));
  assert.equal(split.size, 2);
  for (const [pos, bytes] of [...split.values()].entries()) {
    const part = await PDF.PDFDocument.load(bytes);
    assert.equal(part.getPageCount(), 1);
    assert.equal(part.getPage(0).getRotation().angle, pos * 90);
  }
  await doOp('none');
  const colors = await q(async () => {
    const expected = [];
    for (const mode of ['original', 'a4', 'two', 'book']) {
      const result = await MintOutput.exportPDF(Studio.pages, Studio.docs, { mode, margin: 6 });
      try {
        const data = [];
        for (let i = 0; i < result.sides.length; i++) {
          const pg = await result.doc.getPage(i + 1),
            cv = await paintPDF(pg, 1.2),
            ctx = cv.getContext('2d');
          let slots = result.sides[i],
            w = cv.width / slots.length,
            h = cv.height;
          for (const [idx, row] of slots.entries()) {
            if (!row || row.src !== Studio.pages[0].src) continue;
            const rgb = [];
            for (const [x, y] of [
              [-0.13, -0.13],
              [0.13, -0.13],
              [-0.13, 0.13],
              [0.13, 0.13],
            ]) {
              const [r, g, b] = ctx.getImageData((idx + 0.5 + x) * w, (0.5 + y) * h, 1, 1).data;
              rgb.push((r > 180 ? 4 : 0) + (g > 180 ? 2 : 0) + (b > 180 ? 1 : 0));
            }
            data[row.page - 1] = rgb;
          }
          pg.cleanup();
          cv.width = cv.height = 1;
        }
        expected.push({ data, fallback: result.fallback, mode });
      } finally {
        await result.doc.destroy();
      }
    }
    return expected;
  });
  for (const { data, fallback, mode } of colors) {
    assert.equal(fallback, 1);
    assert.deepEqual(
      data,
      [
        [4, 2, 1, 6],
        [1, 4, 6, 2],
        [6, 1, 2, 4],
        [2, 6, 4, 1],
      ],
      mode,
    );
  }
  await tiles.first().click();
  await doOp('turn');
  assert.equal(await q(() => Studio.pages[0].rotate), 90);
  await doOp('undo');
  await click('#modes [value=book]');
  await doOp('preview');
  await page.waitForSelector('#pvCanvas canvas');
  assert.match(await page.innerText('#pvDesc'), /补白/);
  await click('#pvNext');
  assert.match(await page.innerText('#pvDesc'), /背面/);
  await page.waitForSelector('#pvCanvas canvas');
  await shot('booklet', '#dialog');
  await download('#pvSave', 'booklet.pdf');
  await click('#close');
  const book = await PDF.PDFDocument.load(fs.readFileSync(path.join(out, 'booklet.pdf')));
  assert.equal(book.getPageCount(), 4);
  assert(book.getPages().every((p) => Math.abs(p.getWidth() - 841.89) < 0.01));
  await doOp('all');
  await doOp('remove');
  await click('#freeSources');
  await click('#dropAll');
  assert.equal(await q(() => Studio.docs.size), 0);
  await doOp('demo');
  await page.waitForSelector('.pageTile canvas');
  await page.fill('#studioName', 'CON');
  assert.equal(await download(op('exportPDF'), 'sample.pdf'), '_CON.pdf');
  await sizes(380);
  assert(await q(() => document.documentElement.scrollWidth <= 380));
  await sizes(1250);
  console.log(
    'Page editing, booklet, rotations, crop boxes, form/duplicate exclusion, marks, demo and ZIP OK',
  );
};

const { pages, upload, PDF } = require('./fixtures.cjs');
module.exports = async ({ page, go, out, fs, path, click, download, assert }) => {
  await go('build/paper.html');
  const images = await page.evaluate(() => {
    const cv = document.createElement('canvas'),
      g = cv.getContext('2d');
    return [
      [300, 120, 'jpeg'],
      [110, 180, 'png'],
    ].map(([w, h, type]) => {
      cv.width = w;
      cv.height = h;
      g.fillStyle = '#ef1805';
      g.fillRect(w / 4, h / 4, w / 2, h / 2);
      const url = cv.toDataURL('image/' + type, 0.98);
      return url.split(',')[1];
    });
  });
  const [landscape, portrait] = images.map((s) => Buffer.from(s, 'base64'));
  const jpg = (name, buffer) => ({ name, buffer, mimeType: 'image/jpeg' });
  await page.setInputFiles('#addSource', [
    jpg('photo.jpg', landscape),
    { name: 'transparent.png', buffer: portrait, mimeType: 'image/png' },
    upload('notes.pdf', await pages(['lesson'])),
    jpg('same.jpg', landscape),
    jpg('broken.jpg', Buffer.from('broken')),
    jpg('test.heic', landscape),
  ]);
  await page.waitForSelector('#dialog[open]');
  assert.match(await page.innerText('#dialog'), /3 份未加入/);
  await click('#close');
  assert.equal(await page.locator('[data-page-tile]').count(), 3);
  await download('#studio [data-op=exportPDF]', 'mixed.pdf');
  const doc = await PDF.PDFDocument.load(fs.readFileSync(path.join(out, 'mixed.pdf')));
  assert.equal(doc.getPageCount(), 3);
  assert(doc.getPage(0).getWidth() > doc.getPage(0).getHeight());
  assert(doc.getPage(1).getWidth() < doc.getPage(1).getHeight());
  const result = await page.evaluate(async () => {
    const proof = await makeProof(),
      check = [];
    for (const page of [1, 2]) {
      const pg = await proof.doc.getPage(page),
        cv = await paintPDF(pg, 1),
        g = cv.getContext('2d');
      const [r, b] = g.getImageData(cv.width / 2, cv.height / 2, 1, 1).data;
      const isWhite = [...g.getImageData(50, cv.height / 2, 1, 1).data].every((c) => c > 245);
      check.push(r > 210 && b < 60 && (page === 1 || isWhite));
      pg.cleanup();
    }
    return check;
  });
  assert.deepEqual(result, [true, true]);
  console.log('JPG & transparent PNG, mixed document, duplicate, unsupported and broken images OK');
};

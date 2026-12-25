module.exports = async ({ page, go, work, fs, path, assert, shot }) => {
  const sample = require('./samples.cjs');
  const dir = path.join(work, 'build/test-data/pairs');
  fs.mkdirSync(dir, { recursive: true });
  await page.goto('about:blank');
  await page.emulateMedia({ media: 'print' });
  const items = [
    ['原版', {}],
    ['只换两题', { after: true }],
    ['误改页脚', { after: true, footer: true }],
    ['误改题号', { after: true, renumber: true }],
    ['缺少页面', { after: true, omit: true }],
  ];
  for (let [label, opt] of items)
    for (const teacher of [false, true]) {
      if (teacher && !['原版', '只换两题'].includes(label)) continue;
      let out = path.join(dir, label);
      fs.mkdirSync(out, { recursive: true });
      await page.setContent(sample({ ...opt, teacher }));
      await page.evaluate(() => document.fonts.ready);
      let gap = await page.evaluate(() =>
        [...document.querySelectorAll('footer')].map(
          (f) => f.getBoundingClientRect().top - f.previousElementSibling.getBoundingClientRect().bottom,
        ),
      );
      assert(
        gap.every((n) => n >= 4),
        JSON.stringify(gap),
      );
      await page.pdf({
        path: path.join(
          out,
          '2027-01-08_三年级_数学_周期练习验收示例_' + (teacher ? '教师答案' : '学生卷') + '.pdf',
        ),
        printBackground: true,
        preferCSSPageSize: true,
      });
    }
  console.log('Synthetic PDFs ready');
};

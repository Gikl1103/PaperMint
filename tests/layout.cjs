const a = require('node:assert/strict'),
  P = require('../paper/layout');
a.deepEqual(P.selection('１，3 – 5、 4, 8', 8), [0, 2, 3, 4, 7]);
for (const s of ['', '0', '1-', '4-3', '1,', '22', '-1', '4.2', '2, 6-80'])
  a.throws(() => P.selection(s, 8));
a.deepEqual(P.impose([1, 2, 3, 4, 5, 6, 7, 8], 'book'), [
  [8, 1],
  [2, 7],
  [6, 3],
  [4, 5],
]);
a.deepEqual(P.impose([1, 2, 3, 4, 5], 'book'), [
  [null, 1],
  [2, null],
  [null, 3],
  [4, 5],
]);
for (let size = 1; size <= 500; size++) {
  const orig = Array.from({ length: size }, (_, i) => i + 1);
  for (const mode of ['original', 'two', 'a4', 'book']) {
    const plan = P.counts(orig, mode, true);
    a.deepEqual(
      plan.rows
        .flat()
        .filter(Boolean)
        .sort((x, y) => x - y),
      orig,
    );
    a.equal(plan.sheets, Math.ceil(size / (['book', 'two'].includes(mode) ? 4 : 2)));
    if (mode === 'book') {
      const pages = plan.rows.flat().map((k) => k || 0);
      const ordered = [];
      for (let j = 0; j < pages.length; j += 4) {
        const [backCover, front, frontBack, insideBack] = pages.slice(j, j + 4);
        ordered.splice(j / 2, 0, front, frontBack, insideBack, backCover);
      }
      a.deepEqual(ordered.slice(0, size), orig);
      a(ordered.slice(size).every((x) => !x));
    }
  }
}
for (const w of [15, 210, 900])
  for (const h of [80, 1700])
    for (const r of [0, 90, 180, 270, 360, -90]) {
      const b = { x: 20, y: 30, w: 500, h: 299 },
        v = P.fit(w, h, r, b),
        t = (v.angle * Math.PI) / 180;
      for (const x of [0, w])
        for (const y of [0, h]) {
          const X = v.x + (Math.cos(t) * x - Math.sin(t) * y) * v.xScale,
            Y = v.y + (Math.sin(t) * x + Math.cos(t) * y) * v.yScale;
          a(X >= b.x - 1e-6 && Y >= b.y - 1e-6 && X <= b.x + b.w + 1e-6 && Y <= b.y + b.h + 1e-6);
        }
    }
const src = 'abcde'.split('').map((id) => ({ id })),
  ids = new Set(['b', 'c']),
  str = (x) => x.map((o) => o.id).join('');
a.equal(str(P.shift(src, ids, -1)), 'bcade');
a.equal(str(P.shift(src, ids, 1)), 'adbce');
a.equal(str(P.move(src, ids, 'e')), 'adbce');
a.equal(str(P.move(src, ids, null)), 'adebc');
console.log('500 booklet sizes and 4 layouts, range selection, move and image bounds OK');

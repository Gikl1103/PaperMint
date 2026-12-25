'use strict';
const t = require('node:assert/strict');
const P = require('../paper/rules'),
  R = require('../paper/compare'),
  U = require('../shared/local');
const w = '2026-12-25',
  s = P.standard();
s['初二'] = { students: 4, day: 1 };
s['四年级'] = { students: 3, day: 5 };
const get = (f) => P.identify(f, f, '', w, s);
t.equal(U.bj(Date.parse('2026-12-24T16:00:00.000Z')), w);
t.equal(U.monday(w), '2026-12-21');
t.equal(U.days('2026-12-31', 1), '2027-01-01');
t.equal(U.dayOK('2027-02-29'), false);
t.equal(get('四年级_数学_学生卷.pdf').date, w);
t.equal(get('2027-01-08_四年级_数学_学生卷.pdf').date, '2027-01-08');
// Only missing dates may follow the weekly schedule. Ambiguous labels must not go to print.
const named = (label) => get(label + '_四年级_数学_学生卷.pdf');
const numeric = get('2030-12-31 4年级_数学_学生卷.pdf');
t.equal(numeric.grade, '四年级');
t.equal(numeric.date, '2030-12-31');
t.equal(numeric.copies, 3);
t(P.valid(numeric));
for (const [label, day] of [
  ['2028-02-29', '2028-02-29'],
  ['２０２７．１．６', '2027-01-06'],
  ['2027年 1 月 6 日', '2027-01-06'],
  ['2027_01_06', '2027-01-06'],
  ['20270106', '2027-01-06'],
  ['2027-01-06（2027年1月6日）', '2027-01-06'],
  ['2026年期末', '2026-12-25'],
  ['2030-12-31 4年级', '2030-12-31'],
]) {
  const row = named(label);
  t.equal(row.date, day, label);
  t(P.valid(row), label);
}
for (const label of [
  '2027-02-29',
  '2026年12月',
  '20260431',
  '2027010',
  '2026_13_02',
  '2026年12月15日改到2026年12月17日',
  '2031-10-18_2031-10-21',
  '2026-12-17_2026-12-32',
  '2026-02',
  '202602',
  '2026-12-041',
]) {
  const row = named(label);
  t.equal(row.date, '', label);
  t.match(row.dateProblem, /日期/, label);
  t(!P.valid(row), label);
  t.equal(P.stats([{ ...row, on: true, pages: 2 }]).documents, 0);
  t.equal(P.valid({ ...row, approved: true }), false);
  t(P.valid({ ...row, approved: true, date: '2027-02-28' }));
}
t.equal(get('初二_英语_学生卷.pdf').copies, 4);
t.equal(get('初二_英语_教师答案.pdf').copies, 1);
t.equal(get('练习.pdf').role, 'unknown');
const bad = get('数学_教师版_学生卷.pdf');
t.equal(P.valid(bad), false);
t.equal(P.sheet(5, true), 3);
t.equal(P.sheet(5, false), 5);
const files = [
  { ...get('初二_英语_学生卷.pdf'), pages: 3, duplex: true, on: true },
  { ...get('初二_英语_教师答案.pdf'), pages: 1, duplex: true, on: true },
];
const stats = P.stats(files);
t.equal(stats.sides, 13);
t.equal(stats.sheets, 9);
t.equal(stats.blanks, 5);
const box = { x: 0.2, y: 0.4, w: 0.5, h: 0.18, page: 1, n: 8 };
t(R.validRect(box, [{}]));
t(!R.validRect({ ...box, w: 1 }, [{}]));
const a = new Uint8Array(101 * 120 * 4),
  b = a.slice();
b[(44 + 50 * 101) * 4] = 50;
b[(48 + 112 * 101) * 4 + 2] = 75;
b[(14 + 6 * 101) * 4] = 4;
let q = R.diff(a, b, 101, 120, [box], 0, false);
t.deepEqual([q.inside, q.outside, q.ignored], [1, 2, 0]);
q = R.diff(a, b, 101, 120, [box], 8, false);
t.deepEqual([q.inside, q.outside, q.ignored], [1, 1, 1]);
t.equal(R.parse('２：８，2:9').length, 2);
t.equal(R.parse('第8题、9-11').length, 4);
t.throws(() => R.parse('0'));
t(U.csv([['=2+2', 'a,b']]).includes("'=2+2"));
console.log(
  'Print routing, date boundaries, separate jobs, protected regions, threshold and formula escaping OK',
);

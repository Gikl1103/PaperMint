/* Fully synthetic pairs for regression and manual inspection. No student records or source material. */
const cards = [
  {
    type: 'period',
    seed: 0,
    date: '2027-01-08',
    grade: '三年级',
    subject: '数学',
    title: '周期定位与求和',
    items: [
      {
        body: '运动会的加油牌从左到右排成一列，牌上的数字按下面一组不断重复。',
        display: '6，1，8，3，6，1，8，3，……',
        ask: '第 20 块牌上写的数是多少？前 20 块牌上的数字相加得多少？',
        solution: [
          '第 20 个是 3，前 20 个的和为 90。',
          '20 ÷ 4 = 5，正好分完，看本组最后一位。每组和为 6 + 1 + 8 + 3 = 18。总和为 5 × 18 = 90。',
          '再问“如果再添一个，轮到谁？”应回到 6。余数 0 对应组尾。',
        ],
        form: { a: [6, 1, 8, 3], n: 20, size: 4, q: 5, r: 0, one: 18, tail: 0, value: 3, total: 90 },
        key: '整除取组尾',
      },
      {
        body: '屏幕循环显示数字 047，从最左边的 0 开始，一个数字占一格。',
        display: '0  4  7  0  4  7  0  4  7  ……',
        ask: '第 23 个数字是几？前 23 个数字的和是多少？',
        solution: [
          '第 23 个是 4，前 23 个的和为 81。',
          '23 ÷ 3 = 7 …… 2，看下一组的第 2 位。每组和为 0 + 4 + 7 = 11。总和为 7 × 11 + 4 = 81。',
          '再问“余下的 2 个数字是哪几个？”应圈出 0、4。0 也占一位。',
        ],
        form: { a: [0, 4, 7], n: 23, size: 3, q: 7, r: 2, one: 11, tail: 4, value: 4, total: 81 },
        key: '循环节中的0',
      },
    ],
  },
  {
    type: 'period',
    seed: 1,
    date: '2027-01-08',
    grade: '三年级',
    subject: '数学',
    title: '周期定位与求和',
    items: [
      {
        body: '一串彩灯从左到右依次亮起。每盏灯显示一个数字，按下面一组反复出现。',
        display: '8，2，5，1，4，8，2，5，1，4，……',
        ask: '第 30 盏灯显示的数是多少？前 30 盏灯显示的数字相加得多少？',
        solution: [
          '第 30 个是 4，前 30 个的和为 120。',
          '30 ÷ 5 = 6，正好分完，看本组最后一位。每组和为 8 + 2 + 5 + 1 + 4 = 20。总和为 6 × 20 = 120。',
          '再问“如果再添一个，轮到谁？”应回到 8。余数 0 对应组尾。',
        ],
        form: { a: [8, 2, 5, 1, 4], n: 30, size: 5, q: 6, r: 0, one: 20, tail: 0, value: 4, total: 120 },
        key: '整除取组尾',
      },
      {
        body: '有一个小数 0.058058058……，小数点后按 058 循环。从小数点后第一个数字开始数。',
        display: '0  5  8  0  5  8  0  5  8  ……',
        ask: '第 26 个数字是几？前 26 个数字的和是多少？',
        solution: [
          '第 26 个是 5，前 26 个的和为 109。',
          '26 ÷ 3 = 8 …… 2，看下一组的第 2 位。每组和为 0 + 5 + 8 = 13。总和为 8 × 13 + 5 = 109。',
          '再问“余下的 2 个数字是哪几个？”应圈出 0、5。0 也占一位。',
        ],
        form: { a: [0, 5, 8], n: 26, size: 3, q: 8, r: 2, one: 13, tail: 5, value: 5, total: 109 },
        key: '循环节中的0',
      },
    ],
  },
];
const css = `@page{size:A4 portrait;margin:0}body{margin:0;font:15px/1.7 "Microsoft YaHei",sans-serif;color:#223c34}*{box-sizing:border-box}article{height:296.8mm;width:210mm;padding:16mm 17mm;position:relative;break-after:page}article:last-child{break-after:auto}
header,footer{display:flex;align-items:center;justify-content:space-between;color:#306451;font-size:14px;font-weight:600}header{border-bottom:2px solid #417863;padding-bottom:10px}h1{font-size:25px;margin:14px 0 4px}h2,p{margin:0}p{font-size:16px;line-height:1.7}h2{font-size:17px;color:#2e6356;font-weight:600}.question{display:grid;grid-template-columns:41px 1fr;height:191px;padding:13px 0;border-bottom:1px solid #caded4;align-items:start}.short .question{height:127px}.line{margin-top:16px;color:#809a8f}.ask{margin-bottom:12px;font-size:14px;color:#61776d}footer{position:absolute;bottom:12mm;left:17mm;right:17mm;padding-top:7px;border-top:1px solid #8eaba0;font-size:13px}.mark{font-weight:700;color:#35435d}.target{font-weight:600;color:#204f40}`;
function buildSample({
  teacher = false,
  after = false,
  footer = false,
  renumber = false,
  omit = false,
} = {}) {
  const card = cards[after ? 1 : 0];
  const q = (index, txt, answer = '') =>
    `<div class="question"><h2>${String(index).padStart(2, '0')}</h2><div>${txt}${answer ? `<p class="line">${answer}</p>` : ''}</div></div>`;
  const item = (index, i) => {
    let x = card.items[i];
    return teacher
      ? q(index, `<p class="target">${x.solution[0]}</p><p>${x.solution[1]}</p><p>${x.solution[2]}</p>`)
      : q(
          index,
          `<p>${x.body}</p><p class="target">${x.display}</p><p>${x.ask}</p>`,
          '答　______________________________________________',
        );
  };
  const head = (
    name,
    first = false,
  ) => `<article class="${first ? 'short' : ''}"><header><span>三年级　/　数学　/　独立示例</span><span>${teacher ? '教师答案' : '学生卷'}　·　验收练习</span></header><h1>${name}</h1>
 <p class="ask">${teacher ? '核对第 7 至 10 题，本页只展示相应的教师解法。' : '姓名 __________________　　　　　日期 __________________'}</p>`;
  const foot = (n, change = false) =>
    `<footer><span>${change ? '课堂练习　·　页脚被误动' : '课堂练习　·　独立思考'}</span><span>第 ${n} 页　/　共 ${teacher || omit ? 1 : 2} 页</span></footer></article>`;
  const first = teacher
    ? ''
    : head('第一部分　计算与推理', true) +
      [
        '一盒彩笔 8 支，7 盒共有多少支？',
        '一本书 54 页，平均每天读 6 页，几天读完？',
        '上午运来 27 箱苹果，下午比上午多运来 8 箱。下午运来几箱？',
        '计算 700 − 276，列式并检查。',
        '把 42 颗糖平均分给 7 人，每人几颗？',
        '一个长方形长 9 厘米、宽 4 厘米。它的周长是多少？',
      ]
        .map((s, i) => q(i + 1, '<p>' + s + '</p>', '答　______________________________________________'))
        .join('') +
      foot(1);
  const tail =
    head(teacher ? '第二部分　参考解法' : '第二部分　观察与应用') +
    q(7, teacher ? '<p>一共 36 本。6 × 6 = 36。</p>' : '<p>书架有 6 层，每层 6 本书。一共多少本书？</p>') +
    item(8, 0) +
    item(renumber ? 11 : 9, 1) +
    q(
      10,
      teacher ? '<p>余 3 支。43 ÷ 5 = 8 …… 3。</p>' : '<p>43 支铅笔每 5 支装一袋，装完后还余几支？</p>',
    ) +
    foot(teacher ? 1 : 2, footer);
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>三年级数学改卷验收样例</title><style>${css}</style><body>${first}${omit ? '' : tail}</body></html>`;
}
module.exports = buildSample;

/* Document routing has no side effects. Dates are Beijing civil dates, never inferred from OS locale. */
const PrintRules = (() => {
  const U = typeof LocalOps === 'undefined' ? require('../shared/local.js') : LocalOps;
  const grades = [
    '一年级',
    '二年级',
    '三年级',
    '四年级',
    '五年级',
    '六年级',
    '初一',
    '初二',
    '初三',
    '高一',
    '高二',
    '高三',
    '其他',
  ];
  const subjects = [
    '数学',
    '语文',
    '英语',
    '物理',
    '化学',
    '生物',
    '历史',
    '地理',
    '道法',
    '科学',
    '综合',
    '其他',
  ];
  const roles = { unknown: '待核对', student: '学生材料', teacher: '教师用' };
  const aliases = {
    七年级: '初一',
    八年级: '初二',
    九年级: '初三',
    初中一年级: '初一',
    初中二年级: '初二',
    初中三年级: '初三',
    小学一年级: '一年级',
    小学二年级: '二年级',
    小学三年级: '三年级',
    小学四年级: '四年级',
    小学五年级: '五年级',
    小学六年级: '六年级',
  };
  const standard = () => Object.fromEntries(grades.map((g) => [g, { students: 1, day: -1 }]));
  const weekday = (s, i) => (i >= 0 ? U.days(U.monday(s), (i + 6) % 7) : '');
  function getGrade(x) {
    const a = x.match(
      /初中[一二三]年级|小学[一二三四五六]年级|[一二三四五六七八九]年级|(?:初|高)[一二三]/,
    )?.[0];
    if (a) return aliases[a] || a;
    const n = x.match(/(?:^|[^0-9])([1-9])\s*年级/)?.[1];
    return n ? grades[Number(n) - 1] : '';
  }
  const subject = (x) =>
    subjects.slice(0, -2).find((s) => x.includes(s)) ||
    (/道德与法治/.test(x)
      ? '道法'
      : /语法填空|English|词汇|英语阅读/i.test(x)
        ? '英语'
        : /分数|百分数|图形|数轴|应用题|周期题|方程|数与|多边形|有理数|代数式|巧算|算术|面积|小数|四则运算/.test(
              x,
            )
          ? '数学'
          : /记叙文|作文|部编|语文阅读|文言文|古诗/.test(x)
            ? '语文'
            : '');
  // Parse complete calendar tokens before stripping whitespace. A compact token needs eight
  // digits. Partial dates or competing dates require an explicit decision, never a guessed week.
  function inspectDate(name) {
    const file = String(name || '').normalize('NFKC');
    const days = new Set();
    const problem = (dateProblem) => ({ dateFound: '', dateProblem });
    const years = /(?:^|[^\d])((?:19|20)\d{2})(?=\d|\s*(?:年|[_.-])\s*\d|\s+\d)/g;
    for (const match of file.matchAll(years)) {
      const tail = file.slice(match.index + match[0].length);
      // A school year or a numeric grade alone is not a lesson date.
      if (/^\s*[-_.年 ]\s*(?:[1-9]年级|(?:19|20)\d\d学年)/.test(tail)) continue;
      const parts =
        tail.match(/^(\d{2})(\d{2})(?!\d)/) ||
        tail.match(/^\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})(?!\d)/) ||
        tail.match(/^(?:\s*[_.-]\s*|\s+)(\d{1,2})(?:\s*[_.-]\s*|\s+)(\d{1,2})(?!\d)/);
      if (!parts || /^\s*年级/.test(tail.slice(parts[0].length)))
        return problem('文件名日期不完整或有歧义，请填写上课日期');
      const date = [match[1], U.two(+parts[1]), U.two(+parts[2])].join('-');
      if (!U.dayOK(date)) return problem('文件名日期不存在，请填写正确日期');
      days.add(date);
    }
    if (days.size > 1) return problem('文件名有多个不同日期，请选择上课日期');
    return { dateFound: [...days][0] || '', dateProblem: '' };
  }
  function inNameDate(file) {
    return inspectDate(file).dateFound;
  }
  const followsWeek = (f) => !f.dateFound && !f.dateProblem && !f.manualDate;
  const sheet = (n, duplex) => (duplex ? Math.ceil(n / 2) : n);
  const compact = (x) =>
    String(x || '')
      .normalize('NFKC')
      .replace(/\s+/g, '');
  function identify(name, path, header, anchor, settings) {
    const filename = compact(name),
      dir = compact(path).split(/[\\/]/).slice(0, -1).reverse().join('／'),
      head = compact(header).slice(0, 85);
    let gf = getGrade(String(name || '').normalize('NFKC')) || getGrade(filename),
      gh = getGrade(head),
      gp = getGrade(dir);
    let sf = subject(filename),
      sh = subject(head),
      sp = subject(dir);
    let grade = gf || gh || gp,
      subject0 = sf || sh || sp;
    const teacherPattern =
      /教师|老师版|解答版|详解版|参考答案|带答案|答案版|答案与|答案和|答案解析|答题要点|教师用|解析版|讲评版|(?:^|[_\-])答案(?:[_.]|$)|(?:^|[_\-])解析(?:[_.]|$)/;
    const studentPattern = /学生版|学生卷|学生练习|学生用|习题卷|无答案|课堂提高卷|试题卷/;
    const handout =
      /复习讲义|课堂讲义|讲义|图解|例题|练习卷|思维训练|回测|计时练习|三步法专题|计算练习|阅读训练|专项训练|随堂测|课堂资料|单元测试|练习单|巩固练习/;
    const t = teacherPattern.test(filename),
      st = studentPattern.test(filename),
      ht = teacherPattern.test(head.slice(0, 46)),
      hs = studentPattern.test(head.slice(0, 55));
    let role = 'unknown',
      why = [];
    if ((t && st) || (st && ht && !t) || (t && hs && !ht)) why.push('学生与教师标记冲突');
    else if (t || ht) role = 'teacher';
    else if (st || hs || handout.test(filename) || handout.test(head.slice(0, 48))) role = 'student';
    else why.push('用途不明确');
    if (!grade) why.push('缺年级');
    if (!subject0) why.push('缺学科');
    if (gf && gh && gf !== gh) why.push('年级标记不一致');
    if (
      sf &&
      sh &&
      sf !== sh &&
      subjects.slice(0, -2).some((x) => filename.includes(x)) &&
      subjects.slice(0, -2).some((x) => head.slice(0, 23).includes(x))
    )
      why.push('学科标记不一致');
    const preset = settings[grade] || { students: 1, day: -1 },
      { dateFound, dateProblem } = inspectDate(name);
    const date = dateProblem ? '' : dateFound || weekday(anchor, preset.day);
    if (dateProblem) why.push(dateProblem);
    else if (!date) why.push('缺上课日期');
    const whyString = (a, b, c) => (a ? '文件名' : b ? '首页' : c ? '目录' : '未识别');
    const source = `年级据${whyString(gf, gh, gp)}，学科据${whyString(sf, sh, sp)}。${role === 'unknown' ? '用途需确认' : role === 'teacher' ? '检测到教师或答案标记' : st || hs ? '检测到学生标记' : '按讲义或练习标题推断为课堂材料'}。${dateProblem ? '请手动确认日期，暂不套用班级星期。' : dateFound ? '日期取自文件名。' : date ? '按所选周与上课星期推算。' : '日期待填。'}`;
    return {
      grade,
      subject: subject0,
      role,
      date,
      dateFound,
      dateProblem,
      why,
      source,
      copies: role === 'teacher' ? 1 : preset.students,
    };
  }
  function issues(f) {
    if (f.error) return [f.error];
    const list = [];
    if (!grades.includes(f.grade)) list.push('年级');
    if (!subjects.includes(f.subject)) list.push('学科');
    if (!['student', 'teacher'].includes(f.role)) list.push('用途');
    if (!U.dayOK(f.date)) list.push('上课日期');
    if (!Number.isInteger(f.copies) || f.copies < 1 || f.copies > 80) list.push('份数');
    if (!f.approved && f.why.length) list.push('人工确认');
    return list;
  }
  const valid = (f) => !issues(f).length;
  const active = (f) => !!f.on && valid(f);
  const defaultCount = (f, settings) => (f.role === 'teacher' ? 1 : settings[f.grade]?.students || 1);
  function stats(files) {
    const selected = files.filter(active);
    let x = {
      documents: 0,
      rawPages: 0,
      copies: 0,
      sides: 0,
      sheets: 0,
      teacher: 0,
      teacherPages: 0,
      student: 0,
      studentPages: 0,
      blanks: 0,
      scans: files.length,
      review: files.filter((f) => !valid(f)).length,
    };
    for (const f of selected) {
      x.documents++;
      x.rawPages += f.pages;
      x.copies += f.copies;
      x.sides += f.pages * f.copies;
      x.sheets += sheet(f.pages, f.duplex) * f.copies;
      x[f.role]++;
      x[f.role + 'Pages'] += f.copies * f.pages;
      if (f.duplex && f.pages % 2) x.blanks += f.copies;
    }
    return x;
  }
  const sort = (a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999') ||
    grades.indexOf(a.grade) - grades.indexOf(b.grade) ||
    subjects.indexOf(a.subject) - subjects.indexOf(b.subject) ||
    a.role.localeCompare(b.role) ||
    Number(b.duplex) - Number(a.duplex) ||
    a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true }) ||
    a.key - b.key;
  function groups(files) {
    const groups = new Map();
    for (const f of files.filter(active).sort(sort)) {
      const label = [
        f.date,
        f.grade,
        f.subject,
        f.role === 'teacher' ? '教师专用' : '学生课堂',
        f.duplex ? '双面' : '单面',
      ].join('_');
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(f);
    }
    return [...groups];
  }
  function layout(files) {
    return groups(files).map(([label, items]) => {
      let plan = [];
      for (const f of items)
        for (let i = 1; i <= f.copies; i++) {
          const start = plan.length + 1;
          for (let j = 0; j < f.pages; j++)
            plan.push({ key: f.key, page: j, copy: i, start, blank: false });
          if (f.duplex && f.pages % 2) plan.push({ key: f.key, page: null, copy: i, start, blank: true });
        }
      return { label, items, plan };
    });
  }
  return {
    grades,
    subjects,
    roles,
    standard,
    weekday,
    getGrade,
    inNameDate,
    followsWeek,
    identify,
    issues,
    valid,
    active,
    defaultCount,
    stats,
    sort,
    groups,
    layout,
    sheet,
  };
})();
if (typeof module !== 'undefined') module.exports = PrintRules;

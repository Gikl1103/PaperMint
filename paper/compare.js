/* PDF comparison is visual, with additional structural checks. Coordinates are normalized in the rotated, cropped viewport. */
const ReviewPDF = (() => {
  const norm = (s) =>
    String(s || '')
      .normalize('NFKC')
      .replace(/[\s\u200b]/g, '');
  const makeBox = (x0, y0, x1, y1) => ({
    x: Math.min(x0, x1),
    y: Math.min(y0, y1),
    w: Math.abs(x1 - x0),
    h: Math.abs(y1 - y0),
  });
  const inside = (p, x, y) => x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h;
  const approx = (v, d = 3) => +v.toFixed(d);
  const mm = (b, page) =>
    [b.x * page.width, b.y * page.height, b.w * page.width, b.h * page.height].map((n) =>
      approx((n * 25.4) / 72, 1),
    );
  function parse(s) {
    let input = String(s ?? '')
      .normalize('NFKC')
      .trim();
    if (!input) return [];
    const requests = [];
    for (const part of input.split(/[,，、;\s；]+/).filter(Boolean)) {
      const hit = part.match(/^(?:(\d{1,3}):)?(?:第)?(\d{1,3})(?:题)?(?:[-~–—至](\d{1,3}))?$/);
      if (!hit) throw Error('题号可写 8,9 或 2:8,2:9。连续题可写 8-10。');
      const pg = hit[1] ? +hit[1] : null,
        a = +hit[2],
        b = hit[3] ? +hit[3] : a;
      if (!a || pg === 0 || b < a || b - a >= 80) throw Error('页码、题号须为正数，每段最多 80 题。');
      for (let q = a; q <= b; q++)
        if (!requests.some((r) => r.page === pg && r.n === q)) requests.push({ page: pg, n: q });
    }
    if (requests.length > 80) throw Error('一次请指定不超过 80 道题。');
    return requests;
  }
  function findMarks(lines, w, h) {
    const candidates = [];
    for (let j = 0; j < lines.length; j++) {
      let t = lines[j],
        raw = t.s.normalize('NFKC').trim(),
        s = norm(t.s);
      if (!s || t.x < 0 || t.y < 0.026 * h || t.y > 0.95 * h || t.x > w * 0.75) continue;
      const explicit = s.match(/^(?:第(\d{1,3})题|(\d{1,3})[、)．:：](?!\d)|(\d{1,3})\.(?!\d))/);
      const alone = s.match(/^(\d{1,3})$/);
      const separated = raw.match(/^(\d{1,3})\s{2,}(?!\d)/);
      if (!explicit && !alone && !separated) continue;
      const n = +(explicit?.slice(1).find(Boolean) || alone?.[1] || separated?.[1]);
      if (!n || n > 999) continue;
      let x = t.x / w,
        y = t.y / h;
      if (x > 0.28 && x < 0.455) continue;
      if (alone && !explicit && !separated && x > 0.235 && !(x >= 0.465 && x <= 0.65)) continue;
      const neighbor = lines.find(
        (a) =>
          a !== t &&
          a.x > t.x + t.width - 2 &&
          a.x < t.x + 0.27 * w &&
          Math.abs(a.y - t.y) < Math.max(3, t.height * 0.54) &&
          norm(a.s).length,
      );
      if (neighbor && /^[\/]/.test(norm(neighbor.s))) continue;
      if (candidates.some((p) => p.n === n && Math.abs(p.y - y) < 0.005 && Math.abs(p.x - x) < 0.025))
        continue;
      candidates.push({
        n,
        x,
        y,
        w: t.width / w,
        h: t.height / h,
        explicit: !!explicit || !!separated,
        neighbor: !!neighbor,
        padded: !!alone && s[0] === '0',
      });
    }
    const keep = candidates.filter((c) => {
      const aligned = candidates.some(
        (o) =>
          o !== c &&
          Math.abs(o.x - c.x) < 0.024 &&
          Math.abs(o.y - c.y) > 0.018 &&
          o.n !== c.n &&
          Math.abs(o.n - c.n) <= 25,
      );
      return c.explicit || (c.padded && c.neighbor) || (aligned && c.neighbor) || (aligned && c.x < 0.15);
    });
    return keep.sort((a, b) => a.y - b.y || a.x - b.x);
  }
  async function inspect(doc, signal) {
    let result = [];
    for (let i = 1; i <= doc.numPages; i++) {
      signal?.(i, doc.numPages);
      const page = await doc.getPage(i),
        v = page.getViewport({ scale: 1 });
      try {
        const text = await page.getTextContent();
        const lines = text.items
          .filter((t) => t.str && t.str.trim())
          .map((t) => {
            const [x, y] = v.convertToViewportPoint(t.transform[4], t.transform[5]);
            return {
              x,
              y,
              width: t.width || 0,
              height: Math.max(2, t.height || Math.abs(t.transform[3])),
              s: t.str,
            };
          });
        const marks = findMarks(lines, v.width, v.height);
        result.push({
          page: i,
          width: v.width,
          height: v.height,
          rotation: v.rotation,
          marks,
          chars: lines.reduce((a, b) => a + norm(b.s).length, 0),
        });
      } finally {
        page.cleanup();
      }
    }
    return result;
  }
  function locate(pages, requests) {
    const boxes = [],
      missing = [];
    for (let { page, n } of requests) {
      const hits = [];
      for (let p of pages) {
        if (page && page !== p.page) continue;
        for (let m of p.marks) if (m.n === n) hits.push({ p, m });
      }
      if (hits.length !== 1) {
        missing.push({
          n,
          page,
          count: hits.length,
          places: hits.map((o) => o.p.page),
          why: hits.length ? '题号重复，请指定页码' : '没有可靠定位，请手动画框',
        });
        continue;
      }
      const { p, m } = hits[0];
      const right = m.x > 0.44,
        split = p.marks.some((e) => e.x > 0.44) && p.marks.some((e) => e.x <= 0.44);
      const column = p.marks
        .filter((q) => q.x > 0.44 === right && q.y > m.y + 0.012)
        .sort((a, b) => a.y - b.y);
      const next = column[0];
      let left = Math.max(0.009, m.x - 0.015),
        top = Math.max(0.004, m.y - 1.38 * m.h);
      let bottom = next ? next.y - 1.45 * next.h : Math.min(0.925, m.y + 0.285);
      if (bottom <= top + 0.014) {
        missing.push({ n, page, count: 0, places: [p.page], why: '题号位置太近，请手动画框' });
        continue;
      }
      let edge =
        split && !right ? Math.min(...p.marks.filter((z) => z.x > 0.44).map((z) => z.x)) - 0.019 : 0.969;
      if (edge < left + 0.065) {
        missing.push({ n, page, count: 0, places: [p.page], why: '分栏位置不明确，请手动画框' });
        continue;
      }
      boxes.push({
        page: p.page,
        n,
        x: left,
        y: top,
        w: edge - left,
        h: bottom - top,
        auto: true,
        uncertain: !next || split,
        label: '第 ' + n + ' 题',
      });
    }
    return { boxes, missing };
  }
  function validRect(b, pages) {
    return (
      b &&
      Number.isInteger(b.page) &&
      b.page >= 1 &&
      b.page <= pages.length &&
      [b.x, b.y, b.w, b.h].every(Number.isFinite) &&
      b.x >= 0 &&
      b.y >= 0 &&
      b.w >= 0.001 &&
      b.h >= 0.001 &&
      b.x + b.w <= 1.000001 &&
      b.y + b.h <= 1.000001 &&
      (!b.n || (Number.isInteger(b.n) && b.n > 0 && b.n < 1000))
    );
  }
  function bucket(b, page) {
    let cx = b.x + b.w * 0.5,
      cy = b.y + b.h * 0.5;
    if (cy >= 0.91) return '页脚';
    if (cy <= 0.09) return '页眉';
    const side = cx < 0.33 ? '左' : cx < 0.67 ? '中' : '右',
      row = cy < 0.35 ? '上' : cy < 0.65 ? '中' : '下';
    return row + '部偏' + side;
  }
  function groupTiles(map, w, h, tile) {
    const result = [],
      cols = Math.ceil(w / tile),
      rows = Math.ceil(h / tile);
    for (const [k, init] of map.entries()) {
      if (init.used) continue;
      let x0 = w,
        y0 = h,
        x1 = 0,
        y1 = 0,
        count = 0,
        queue = [k];
      init.used = true;
      for (let i = 0; i < queue.length; i++) {
        const key = queue[i],
          block = map.get(key);
        x0 = Math.min(x0, block.x0);
        y0 = Math.min(y0, block.y0);
        x1 = Math.max(x1, block.x1);
        y1 = Math.max(y1, block.y1);
        count += block.count;
        const cx = key % cols,
          cy = Math.floor(key / cols);
        for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++)
          for (let x = Math.max(0, cx - 1); x <= Math.min(cols - 1, cx + 1); x++) {
            const p = y * cols + x,
              v = map.get(p);
            if (v && !v.used) {
              v.used = true;
              queue.push(p);
            }
          }
      }
      const obj = { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h, count };
      obj.where = bucket(obj);
      result.push(obj);
    }
    return result.sort((a, b) => a.y - b.y || a.x - b.x);
  }
  function diff(left, right, w, h, regions, threshold = 0, overlay = false) {
    if (left.length !== right.length || left.length !== w * h * 4) throw Error('渲染尺寸不一致。');
    const area = regions.map((b) => ({
      left: Math.max(0, Math.floor(b.x * w)),
      right: Math.min(w, Math.ceil((b.x + b.w) * w)),
      top: Math.max(0, Math.floor(b.y * h)),
      bottom: Math.min(h, Math.ceil((b.y + b.h) * h)),
    }));
    const hits = regions.map(() => 0),
      tile = Math.max(6, Math.round(w / 85)),
      cols = Math.ceil(w / tile);
    const blocked = new Map(),
      safe = new Map(),
      tinted = overlay ? new Uint8ClampedArray(left.length) : null;
    let inside = 0,
      outside = 0,
      ignored = 0,
      maxDelta = 0;
    for (let y = 0; y < h; y++) {
      const indexes = [];
      for (let i = 0; i < area.length; i++) if (y >= area[i].top && y < area[i].bottom) indexes.push(i);
      for (let x = 0, ptr = y * w * 4; x < w; x++, ptr += 4) {
        const delta = Math.max(
          Math.abs(left[ptr] - right[ptr]),
          Math.abs(left[ptr + 1] - right[ptr + 1]),
          Math.abs(left[ptr + 2] - right[ptr + 2]),
        );
        if (tinted) {
          const shade = 171 + 0.11 * right[ptr] + 0.16 * right[ptr + 1] + 0.055 * right[ptr + 2];
          tinted[ptr] = tinted[ptr + 1] = tinted[ptr + 2] = shade;
          tinted[ptr + 3] = 255;
        }
        if (delta === 0) continue;
        if (delta <= threshold) {
          ignored++;
          continue;
        }
        maxDelta = Math.max(maxDelta, delta);
        let allowed = false;
        for (const i of indexes)
          if (x >= area[i].left && x < area[i].right) {
            hits[i]++;
            allowed = true;
          }
        if (allowed) inside++;
        else outside++;
        if (tinted) {
          tinted[ptr] = allowed ? 8 : 216;
          tinted[ptr + 1] = allowed ? 138 : 34;
          tinted[ptr + 2] = allowed ? 103 : 40;
        }
        const k = Math.floor(y / tile) * cols + Math.floor(x / tile),
          map = allowed ? safe : blocked;
        let b = map.get(k);
        if (!b) {
          b = { x0: x, y0: y, x1: x, y1: y, count: 0 };
          map.set(k, b);
        }
        if (x < b.x0) b.x0 = x;
        if (x > b.x1) b.x1 = x;
        b.y1 = y;
        b.count++;
      }
    }
    const bad = groupTiles(blocked, w, h, tile),
      ok = groupTiles(safe, w, h, tile);
    return {
      inside,
      outside,
      hits,
      ignored,
      maxDelta,
      bad: bad.slice(0, 240),
      ok: ok.slice(0, 150),
      badCount: bad.length,
      okCount: ok.length,
      tinted,
    };
  }
  const numbers = (p) => p.marks.map((m) => m.n);
  const sameNumbers = (a, b) => JSON.stringify(numbers(a)) === JSON.stringify(numbers(b));
  function compareSize(a, b) {
    return (
      Math.abs(a.width - b.width) < 0.005 &&
      Math.abs(a.height - b.height) < 0.005 &&
      a.rotation === b.rotation
    );
  }
  function conditional(role, before, after, reg, note) {
    const flags = [],
      warn = [];
    if (before.pages.length !== after.pages.length) flags.push('总页数改变');
    if (before.file.name !== after.file.name) warn.push('原文件名已改变');
    if (note.missing.length) warn.push('有题号没有唯一定位');
    if (reg.some((r) => r.uncertain) && !note.confirmed) warn.push('有末题或分栏范围尚未确认');
    if (reg.length && !note.confirmed) warn.push('请确认所有允许框');
    if (!reg.length && note.requests.length) warn.push('未找到允许范围');
    if (before.pages.some((p) => !p.chars) || after.pages.some((p) => !p.chars))
      warn.push('存在缺少文本层的页面，只能做视觉核对');
    if (!before.pages.some((p) => p.marks.length) || !after.pages.some((p) => p.marks.length))
      warn.push('未提取到可靠题号，请手工核对');
    return { role, flags, warn };
  }
  function annotatedThumbnail(canvas, diff, regions) {
    const w = Math.min(canvas.width, 850),
      h = Math.round((w * canvas.height) / canvas.width);
    let dest = document.createElement('canvas');
    dest.width = w;
    dest.height = h;
    const g = dest.getContext('2d', { alpha: false });
    g.drawImage(canvas, 0, 0, w, h);
    g.save();
    for (const r of regions) {
      g.strokeStyle = '#00855b';
      g.setLineDash([6, 3]);
      g.lineWidth = 1.7;
      g.strokeRect(r.x * w, r.y * h, r.w * w, r.h * h);
    }
    g.setLineDash([]);
    diff.bad.slice(0, 100).forEach((b) => {
      g.strokeStyle = '#e43535';
      g.lineWidth = 2;
      g.strokeRect(b.x * w - 3, b.y * h - 3, b.w * w + 6, b.h * h + 6);
    });
    g.restore();
    const result = dest.toDataURL('image/jpeg', 0.78);
    dest.width = dest.height = 1;
    return result;
  }
  async function renderPair(before, after, no, dpi, boxes, threshold, makeOverlay = false) {
    const a = await before.doc.getPage(no),
      b = await after.doc.getPage(no);
    let ca = null,
      cb = null;
    try {
      ca = await paintPDF(a, dpi / 72);
      cb = await paintPDF(b, dpi / 72);
      let w = ca.width,
        h = ca.height;
      if (w !== cb.width || h !== cb.height) throw Error('页面渲染尺寸不一致。');
      let x = ca.getContext('2d').getImageData(0, 0, w, h),
        y = cb.getContext('2d').getImageData(0, 0, w, h);
      let score = diff(x.data, y.data, w, h, boxes, threshold, makeOverlay);
      if (makeOverlay) {
        const color = document.createElement('canvas');
        color.width = w;
        color.height = h;
        color.getContext('2d').putImageData(new ImageData(score.tinted, w, h), 0, 0);
        return { before: ca, after: cb, delta: color, score };
      }
      delete score.tinted;
      return { score, canvas: cb };
    } finally {
      a.cleanup();
      b.cleanup();
      if (!makeOverlay && ca) ca.width = ca.height = 1;
    }
  }
  async function compareRole(side, dpi, threshold, notify) {
    const { before, after, boxes, role } = side;
    if (!before || !after) throw Error('请同时选择改前与改后的 ' + role + '。');
    const { flags, warn } = conditional(role, before, after, boxes, side);
    const pages = [],
      changed = new Set(),
      missed = [];
    let inside = 0,
      outside = 0,
      ignored = 0,
      thumbnails = 0;
    for (let page = 1; page <= Math.max(before.pages.length, after.pages.length); page++) {
      notify?.(role, page);
      const a = before.pages[page - 1],
        b = after.pages[page - 1];
      let incidents = [],
        regions = boxes.filter((r) => r.page === page);
      if (!a || !b) {
        incidents.push(a ? '缺少页面' : '新增页面');
        flags.push('第 ' + page + ' 页' + incidents[0]);
        pages.push({ page, incidents, regions });
        continue;
      }
      const row = {
        page,
        width: a.width,
        height: a.height,
        oldMarks: numbers(a),
        newMarks: numbers(b),
        incidents,
        regions,
      };
      if (!sameNumbers(a, b)) {
        incidents.push('题号序列改变');
        flags.push('第 ' + page + ' 页题号序列改变');
      }
      if (!compareSize(a, b)) {
        incidents.push('页面尺寸或旋转改变');
        flags.push('第 ' + page + ' 页页面尺寸或旋转改变');
        pages.push(row);
        continue;
      }
      try {
        const { score, canvas } = await renderPair(before, after, page, dpi, regions, threshold, false);
        row.score = score;
        if (score.outside > 0) {
          incidents.push('允许区外变化');
          flags.push('第 ' + page + ' 页有 ' + score.outside + ' 个区外变化像素');
        }
        if ((score.outside > 0 || score.inside > 0) && thumbnails < 12) {
          row.thumbnail = annotatedThumbnail(canvas, score, regions);
          thumbnails++;
        }
        canvas.width = canvas.height = 1;
        inside += score.inside;
        outside += score.outside;
        ignored += score.ignored;
        regions.forEach((r, i) => {
          if (score.hits[i] && r.n) changed.add(r.n);
          if (!score.hits[i] && r.n) missed.push({ page, n: r.n });
        });
      } catch (e) {
        incidents.push('无法完成渲染');
        flags.push('第 ' + page + ' 页渲染中断。' + msg(e));
      }
      pages.push(row);
      await waitFrame();
    }
    const noEdits = inside + outside === 0;
    if (noEdits && boxes.length) warn.push('允许区中未看到改动');
    const noChange = [...new Set([...missed.map((r) => r.n), ...side.requests.map((r) => r.n)])].filter(
      (n) => !changed.has(n),
    );
    if (noChange.length) warn.push('这些题未检测到对应改动　' + noChange.join('、'));
    if (ignored) warn.push('忽略 ' + ignored + ' 个阈值内像素，需复查低对比度变化');
    const describe = (one) => ({ name: one.file.name, sha: one.hash, pages: one.pages.length });
    return {
      role,
      before: describe(before),
      after: describe(after),
      flags,
      warn: [...new Set(warn)],
      pages,
      inside,
      outside,
      ignored,
      changed: [...changed],
      noChange,
      confirmed: side.confirmed,
    };
  }
  function summary(student, teacher, needsTeacher = true) {
    let notes = [],
      status = '通过',
      answer = '';
    const roles = [student, ...(teacher ? [teacher] : [])];
    if (roles.some((r) => r.warn.length)) status = '待核对';
    if (roles.some((r) => r.flags.length)) status = '不通过';
    if (!teacher) {
      answer = needsTeacher
        ? '未提供成对教师版，尚不能判断答案是否跟着更新。'
        : '本次未要求教师版，仅验收学生卷。';
      if (needsTeacher && status === '通过') status = '待核对';
    } else {
      const stale = student.changed.filter((n) => !teacher.changed.includes(n));
      const extra = teacher.changed.filter((n) => !student.changed.includes(n));
      if (stale.length) notes.push('学生卷第 ' + stale.join('、') + ' 题已动，未见对应教师答案区域变化。');
      if (extra.length)
        notes.push('教师版第 ' + extra.join('、') + ' 题发生改动，学生卷未检测到对应改动。');
      if (student.inside && !teacher.inside && !stale.length)
        notes.push('学生卷已修改，教师版未见对应区域更新。');
      if (student.inside && !student.changed.length)
        notes.push('存在没有题号的手动范围，答案需按页人工核对。');
      if (notes.length && status === '通过') status = '待核对';
      answer = notes.length
        ? notes.join(' ')
        : student.changed.length
          ? '题号对应的教师区域也有变化。仍需验算新答案。'
          : '本次没有可按题号确认的题目变化。';
    }
    return {
      status,
      answer,
      roles,
      notes,
      scope:
        '判定范围为页面视觉变化、可识别的题号与对应答案区域。无法自动证明答案语义正确，未检查隐藏脚本或文档元数据。',
    };
  }
  return {
    parse,
    findMarks,
    inspect,
    locate,
    inside,
    makeBox,
    validRect,
    diff,
    mm,
    numbers,
    compareSize,
    renderPair,
    compareRole,
    summary,
    approx,
  };
})();
if (typeof module !== 'undefined') module.exports = ReviewPDF;

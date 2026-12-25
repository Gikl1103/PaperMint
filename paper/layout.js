/* Pure page planning. Every non-blank output slot refers to one source page. */
const MintLayout = (() => {
  const sizes = { a4: [595.276, 841.89], letter: [612, 792] };
  function selection(source, size) {
    if (!Number.isInteger(size) || size < 1) throw Error('请先加入要整理的 PDF。');
    const parts = String(source)
      .normalize('NFKC')
      .replace(/[、，；;]+/g, ',')
      .replace(/[–—~至]/g, '-')
      .split(',');
    const result = new Set();
    for (let part of parts) {
      const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
      if (!m) throw Error('页码写成 1, 3-5, 8，使用页面下方的序号。');
      const a = +m[1],
        b = m[2] ? +m[2] : a;
      if (a < 1 || b > size || a > b || a > size) throw Error('请输入 1 至 ' + size + ' 的递增页码范围。');
      for (let i = a; i <= b; i++) result.add(i - 1);
    }
    return [...result].sort((a, b) => a - b);
  }
  function impose(pages, mode) {
    if (!['original', 'a4', 'two', 'book'].includes(mode)) throw Error('未识别的输出设置。');
    const input = pages.slice();
    if (mode === 'original' || mode === 'a4') return input.map((p) => [p]);
    const sides = [];
    const count = mode === 'book' ? 4 : 2;
    while (input.length % count) input.push(null);
    if (mode === 'two') {
      for (let i = 0; i < input.length; i += 2) sides.push(input.slice(i, i + 2));
    } else {
      let l = 0,
        r = input.length - 1;
      while (l < r) {
        sides.push([input[r--], input[l++]], [input[l++], input[r--]]);
      }
    }
    return sides;
  }
  function counts(pages, mode, double) {
    const rows = impose(pages, mode),
      sides = rows.length;
    return {
      rows,
      sides,
      blanks: rows.flat().filter((p) => !p || p.blank).length,
      auto: rows.flat().filter((p) => !p).length,
      sheets: double || mode === 'book' ? Math.ceil(sides / 2) : sides,
    };
  }
  function fit(width, height, rotation, box) {
    if (
      ![width, height, box.w, box.h].every((x) => Number.isFinite(x) && x > 0) ||
      !Number.isInteger(rotation / 90)
    )
      throw Error('页面尺寸或旋转角度无效。');
    const r = ((rotation % 360) + 360) % 360,
      side = r % 180 !== 0;
    const w = side ? height : width,
      h = side ? width : height;
    const scale = Math.min(box.w / w, box.h / h);
    const x = box.x + (box.w - w * scale) / 2,
      y = box.y + (box.h - h * scale) / 2;
    return {
      x: x + (r === 180 || r === 270 ? w * scale : 0),
      y: y + (r === 90 || r === 180 ? h * scale : 0),
      xScale: scale,
      yScale: scale,
      angle: -r,
    };
  }
  function move(rows, ids, before) {
    const taken = rows.filter((p) => ids.has(p.id)),
      left = rows.filter((p) => !ids.has(p.id));
    if (ids.has(before)) return rows.slice();
    let idx = left.findIndex((p) => p.id === before);
    if (idx < 0) idx = left.length;
    return [...left.slice(0, idx), ...taken, ...left.slice(idx)];
  }
  function shift(rows, ids, dir) {
    const copy = rows.slice();
    const left = dir === -1;
    for (let step = 0; step < rows.length - 1; step++) {
      const i = left ? step + 1 : rows.length - 2 - step;
      if (ids.has(copy[i].id) && !ids.has(copy[i + dir].id))
        [copy[i + dir], copy[i]] = [copy[i], copy[i + dir]];
    }
    return copy;
  }
  return { selection, impose, counts, fit, sizes, shift, move };
})();
if (typeof module !== 'undefined') module.exports = MintLayout;

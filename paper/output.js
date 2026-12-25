/* Create vector PDFs when possible. Paint annotated sheets in print mode to keep ink. */
const MintOutput = (() => {
  const A4 = MintLayout.sizes.a4;
  const pdfType = 'application/pdf';
  const mm = (n) => (n * 72) / 25.4;
  const docOptions = { updateMetadata: false, throwOnInvalidObject: true };
  async function loadFile(file) {
    const doc = await readDoc(file, true);
    try {
      const meta = await doc.getMetadata();
      if (meta.info.IsAcroFormPresent || meta.info.IsXFAPresent)
        throw Error('文件带有表单。请先核对填写内容，在原程序中另存为扁平副本。');
      if (await doc.getPermissions()) throw Error('文件受保护。请改用允许合并的普通 PDF。');
      const sha = await digest(await file.arrayBuffer());
      return { doc, file, sha, name: file.name, count: doc.numPages };
    } catch (e) {
      await doc.destroy();
      throw e;
    }
  }
  async function raster(src, p, kit, dest, rotation) {
    const a = await src.doc.getPage(p);
    try {
      const v = a.getViewport({ scale: 1 });
      const factor = Math.min(
        2.5,
        3250 / Math.max(v.width, v.height),
        Math.sqrt(9600000 / (v.width * v.height)),
      );
      const cv = await paintPDF(a, factor);
      const png = await new Promise((ok, fail) =>
        cv.toBlob((b) => (b ? ok(b) : fail(Error('页面图像未生成。'))), 'image/png'),
      );
      cv.width = cv.height = 1;
      const image = await dest.embedPng(await png.arrayBuffer());
      return { image, rotation, width: v.width, height: v.height };
    } finally {
      a.cleanup();
    }
  }
  function targetBox(mode, i, gutter) {
    const w = mode === 'a4' ? A4[0] : A4[1] / 2,
      h = mode === 'a4' ? A4[1] : A4[0];
    return { x: i * w + gutter, y: gutter, w: w - 2 * gutter, h: h - 2 * gutter };
  }
  async function exportPDF(rows, sources, settings, notice = () => {}, stop = () => {}) {
    if (!rows.length) throw Error('没有可输出的页面。');
    const { mode, margin } = settings;
    if (!Number.isFinite(margin) || margin < 0 || margin > 25) throw Error('页边距应在 0 至 25 毫米之间。');
    const sides = MintLayout.impose(rows, mode);
    const kit = await pdfWriter(),
      doc = await kit.PDFDocument.create(),
      library = new Map(),
      memo = new Map();
    doc.setProducer('PaperMint');
    doc.setCreator('PaperMint');
    const fallback = new Set();
    const sourceFor = async (id) => {
      if (library.has(id)) return library.get(id);
      const src = sources.get(id);
      if (!src) throw Error('找不到原稿，请重新加入 PDF。');
      const data = await src.file.arrayBuffer();
      if ((await digest(data)) !== src.sha) throw Error('原稿变动，请重新选择。');
      const input = await kit.PDFDocument.load(data, docOptions);
      if (input.getPageCount() !== src.count) throw Error('文件页数有变化。');
      const row = { src, input };
      library.set(id, row);
      return row;
    };
    let current = 0;
    for (const blocks of sides) {
      stop();
      notice(++current, sides.length);
      if (current % 4 === 1) await waitFrame();
      const single = mode === 'original';
      let out = single ? null : doc.addPage(mode === 'a4' ? A4.slice() : [A4[1], A4[0]]);
      for (let i = 0; i < blocks.length; i++) {
        const q = blocks[i];
        if (!q || q.blank) {
          if (single) {
            const b = doc.addPage(q?.size?.slice() || A4.slice());
            if (q?.rotate) b.setRotation(kit.degrees(q.rotate));
          }
          continue;
        }
        stop();
        const { src, input } = await sourceFor(q.src),
          p = input.getPage(q.page - 1);
        const angle = (((p.getRotation().angle + q.rotate) % 360) + 360) % 360;
        let { x, y, width, height } = p.getCropBox();
        const media = p.getMediaBox(),
          xmax = Math.min(x + width, media.x + media.width),
          ymax = Math.min(y + height, media.y + media.height);
        x = Math.max(x, media.x);
        y = Math.max(y, media.y);
        width = xmax - x;
        height = ymax - y;
        if (!(width > 0 && height > 0) || angle % 90)
          throw Error('页面边界或原始旋转角度异常，请检查原件。');
        const key = q.src + '-' + q.page;
        const hasMarks = !!p.node.Annots()?.size();
        const special = hasMarks || p.node.has(kit.PDFName.of('UserUnit'));
        if (single && !special) {
          const [direct] = await doc.copyPages(input, [q.page - 1]);
          direct.node.delete(kit.PDFName.of('AA'));
          direct.setRotation(kit.degrees(angle));
          doc.addPage(direct);
          continue;
        }
        if (!special && !p.node.Contents()) continue;
        if (!memo.has(key)) {
          if (special) {
            const painted = await raster(src, q.page, kit, doc, 0);
            fallback.add(key);
            memo.set(key, painted);
          } else {
            const embedded = await doc.embedPage(
              p,
              { left: x, bottom: y, right: x + width, top: y + height },
              [1, 0, 0, 1, -x, -y],
            );
            memo.set(key, { embedded, width, height });
          }
        }
        const tile = memo.get(key);
        if (single) {
          const dim = [tile.width, tile.height];
          if (q.rotate % 180) dim.reverse();
          out = doc.addPage(dim);
        }
        const rect = single
          ? { x: 0, y: 0, w: out.getWidth(), h: out.getHeight() }
          : targetBox(mode, i, mm(margin));
        const pos = MintLayout.fit(tile.width, tile.height, tile.image ? q.rotate : angle, rect);
        const rotate = kit.degrees(pos.angle);
        if (tile.image)
          out.drawImage(tile.image, {
            x: pos.x,
            y: pos.y,
            width: tile.width * pos.xScale,
            height: tile.height * pos.yScale,
            rotate,
          });
        else
          out.drawPage(tile.embedded, {
            x: pos.x,
            y: pos.y,
            xScale: pos.xScale,
            yScale: pos.yScale,
            rotate,
          });
      }
    }
    if (doc.getPageCount() !== sides.length) throw Error('合并页数与预览页序不一致。');
    stop();
    const data = await doc.save({ useObjectStreams: true, addDefaultPage: false, objectsPerTick: 40 });
    if (data.length > MAX_FILE) throw Error('成品超过 110 MB，请减少页数或分批导出。');
    stop();
    const file = new File([data], '预览.pdf', { type: pdfType });
    const proof = await readDoc(file, true);
    if (proof.numPages !== sides.length) {
      await proof.destroy();
      throw Error('导出后读回页数不符合预期。');
    }
    return { pdf: file, doc: proof, fallback: fallback.size, sides };
  }
  return { loadFile, exportPDF, docOptions };
})();

/* Normalize local photos so their original EXIF and location metadata aren't embedded in the output. */
const PhotoPage = (() => {
  const isPhoto = (f) =>
    /\.(png|jpe?g|heic|heif)$/i.test(f.name) || /^image\/(jpeg|png|heic|heif)$/i.test(f.type);
  function dimensions(buffer) {
    const v = new DataView(buffer),
      n = v.byteLength;
    if (
      n >= 24 &&
      v.getUint32(0) === 0x89504e47 &&
      v.getUint32(4) === 0x0d0a1a0a &&
      v.getUint32(12) === 0x49484452
    ) {
      return [v.getUint32(16), v.getUint32(20)];
    }
    if (n >= 4 && v.getUint16(0) === 0xffd8) {
      let off = 2;
      while (off < n - 10 && v.getUint8(off) === 255) {
        while (off < n - 10 && v.getUint8(off) === 255) off++;
        const code = v.getUint8(off++);
        if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(code))
          return [v.getUint16(off + 5), v.getUint16(off + 3)];
        const length = v.getUint16(off);
        if (code === 218 || code === 217 || length < 2) break;
        off += length;
      }
    }
    throw Error('图片格式不支持或损坏。请导出为普通 JPG 或 PNG。');
  }
  function ensureSize(w, h) {
    if (!w || !h || w * h > 51000000 || Math.max(w, h) > 16000)
      throw Error('图片尺寸过大或无效。请先缩小到 5100 万像素以内，最长边不超过 16000 像素。');
  }
  async function load(file) {
    if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type))
      throw Error('暂不读取 HEIC。请先在 iPhone 上将照片导出为 JPEG。');
    if (!file.size || file.size > 30 * 1024 * 1024) throw Error('请使用 30 MB 内的非空 JPG 或 PNG。');
    const data = await file.arrayBuffer();
    ensureSize(...dimensions(data));
    const hash = await digest(data);
    let bitmap;
    try {
      bitmap = await createImageBitmap(new Blob([data]), { imageOrientation: 'from-image' });
    } catch {
      throw Error('无法解码照片，请另存为 JPG 或 PNG。');
    }
    const cv = document.createElement('canvas');
    try {
      const { width: w, height: h } = bitmap;
      ensureSize(w, h);
      const scale = Math.min(1, 3400 / Math.max(w, h));
      cv.width = Math.max(1, Math.round(w * scale));
      cv.height = Math.max(1, Math.round(h * scale));
      const ctx = cv.getContext('2d', { alpha: false });
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, cv.width, cv.height);
      const b = await new Promise((ok, no) =>
        cv.toBlob((r) => (r ? ok(r) : no(Error('图片转换失败。'))), 'image/jpeg', 0.95),
      );
      const kit = await pdfWriter(),
        pdf = await kit.PDFDocument.create();
      const image = await pdf.embedJpg(await b.arrayBuffer());
      const [a, big] = MintLayout.sizes.a4,
        W = w > h ? big : a,
        H = w > h ? a : big;
      const p = pdf.addPage([W, H]),
        s = Math.min((W - 36) / w, (H - 36) / h);
      p.drawImage(image, { x: (W - s * w) / 2, y: (H - s * h) / 2, width: s * w, height: s * h });
      const raw = await pdf.save({ useObjectStreams: true });
      const source = await MintOutput.loadFile(new File([raw], 'Page.pdf', { type: 'application/pdf' }));
      return { ...source, name: file.name, photo: true, originalHash: hash };
    } finally {
      bitmap.close();
      cv.width = cv.height = 1;
    }
  }
  return { isPhoto, load, dimensions };
})();

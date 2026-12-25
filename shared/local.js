/* Browser utilities for file export, Beijing time, and local checksums. */
const LocalOps = (() => {
  const two = (n) => String(n).padStart(2, '0');
  const bj = (n = Date.now()) => new Date(Number(n) + 8 * 3600000).toISOString().slice(0, 10);
  const dayOK = (s) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
  const days = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const dow = (s) => new Date(s + 'T00:00:00Z').getUTCDay();
  const monday = (s) => days(s, -((dow(s) + 6) % 7));
  const stamp = () => new Date(Date.now() + 8 * 3600000).toISOString().replace(/[T:]/g, '').slice(0, 14);
  const cleanName = (s, defaultKey = '未命名') =>
    String(s || '')
      .normalize('NFC')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 98)
      .replace(/[. ]+$/, '') || defaultKey;
  const safeCsv = (x) => {
    if (typeof x === 'number' && Number.isFinite(x)) return String(x);
    let s = String(x ?? '');
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const csv = (rows) => '\uFEFF' + rows.map((r) => r.map(safeCsv).join(',')).join('\r\n');
  const save = (name, data, type = 'text/plain;charset=utf-8') => {
    let file = data instanceof Blob ? data : new Blob([data], { type });
    let anchor = document.createElement('a'),
      url = URL.createObjectURL(file);
    anchor.href = url;
    anchor.download = name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 90000);
  };
  const bytes64 = (s) => {
    const text = atob(s),
      out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
    return out;
  };
  const data64 = (array) => {
    let s = '';
    for (let i = 0; i < array.length; i += 32768)
      s += String.fromCharCode(...array.subarray(i, Math.min(i + 32768, array.length)));
    return btoa(s);
  };
  const digest = async (buf) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('');
  const crcLookup = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let n = 0; n < 8; n++) i = i & 1 ? (i >>> 1) ^ 0xedb88320 : i >>> 1;
    return i >>> 0;
  });
  function crc32(arr) {
    let a = 0xffffffff;
    for (let b of arr) a = crcLookup[(a ^ b) & 255] ^ (a >>> 8);
    return ~a >>> 0;
  }
  function zip(entries) {
    const parts = [],
      headers = [],
      enc = new TextEncoder(),
      seen = new Set();
    let offset = 0,
      length = 0;
    const date = new Date(Date.now() + 28800000),
      time = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1);
    const dateBits =
      ((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
    if (entries.length > 5000) throw Error('文件过多，请按班级分批导出。');
    for (const [filename, content] of entries) {
      if (
        seen.has(filename) ||
        filename.split('/').some((s) => !s || s === '..' || s === '.' || /[\\:\x00-\x1f]/.test(s))
      )
        throw Error('压缩包文件名重复或包含非法路径。');
      seen.add(filename);
      const name = enc.encode(filename),
        bytes =
          typeof content === 'string'
            ? enc.encode(content)
            : new Uint8Array(content.buffer || content, content.byteOffset || 0, content.byteLength);
      if (bytes.length + offset > 750 * 1024 * 1024) throw Error('文件过大，请分批打包。');
      const crc = crc32(bytes);
      const head = new Uint8Array(30 + name.length),
        h = new DataView(head.buffer);
      h.setUint32(0, 0x04034b50, true);
      h.setUint16(4, 20, true);
      h.setUint16(6, 0x800, true);
      h.setUint16(10, time, true);
      h.setUint16(12, dateBits, true);
      h.setUint32(14, crc, true);
      h.setUint32(18, bytes.length, true);
      h.setUint32(22, bytes.length, true);
      h.setUint16(26, name.length, true);
      head.set(name, 30);
      parts.push(head, bytes);
      const central = new Uint8Array(46 + name.length),
        c = new DataView(central.buffer);
      c.setUint32(0, 0x02014b50, true);
      c.setUint16(4, 20, true);
      central.set(head.subarray(4, 30), 6);
      c.setUint32(42, offset, true);
      central.set(name, 46);
      headers.push(central);
      length += central.byteLength;
      offset += head.length + bytes.length;
    }
    const end = new Uint8Array(22),
      e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, entries.length, true);
    e.setUint16(10, entries.length, true);
    e.setUint32(12, length, true);
    e.setUint32(16, offset, true);
    return new Blob([...parts, ...headers, end], { type: 'application/zip' });
  }
  return { two, bj, days, dow, monday, dayOK, stamp, cleanName, csv, save, bytes64, data64, digest, zip };
})();
if (typeof module !== 'undefined') module.exports = LocalOps;

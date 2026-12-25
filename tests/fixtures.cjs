const PDF = require('pdf-lib'),
  assert = require('node:assert/strict');
async function pages(labels, config = {}) {
  const pdf = await PDF.PDFDocument.create();
  pdf.setAuthor('NOT FOR PUBLICATION');
  for (let [i, label] of labels.entries()) {
    const page = pdf.addPage([270, 360]);
    page.setCropBox(20, 40, 200, 300);
    if (config.corners) {
      const cs = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [1, 1, 0],
      ];
      cs.forEach((c, k) =>
        page.drawRectangle({
          x: k % 2 ? 120 : 20,
          y: k > 1 ? 40 : 190,
          width: 100,
          height: 150,
          color: PDF.rgb(...c),
        }),
      );
      page.setRotation(PDF.degrees(i * 90));
    }
    if (label) page.drawText(label, { x: 32, y: 172, size: 12 });
    if (config.link && i === 0) {
      const annot = pdf.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [20, 40, 60, 80],
        Border: [0, 0, 0],
        Contents: PDF.PDFString.of('test-only-note'),
      });
      page.node.addAnnot(pdf.context.register(annot));
    }
    if (config.form && i === 0)
      pdf.getForm().createTextField('name').addToPage(page, { x: 20, y: 250, width: 100, height: 20 });
  }
  return Buffer.from(await pdf.save());
}
function entries(buf) {
  const list = new Map();
  let p = 0;
  const u16 = (n) => buf.readUInt16LE(p + n),
    u32 = (n) => buf.readUInt32LE(p + n);
  while (u32(0) === 0x04034b50) {
    assert.equal(u16(8), 0);
    const len = u32(18),
      name = buf.subarray(p + 30, p + 30 + u16(26)).toString('utf8');
    assert(!list.has(name));
    p += 30 + u16(26) + u16(28);
    list.set(name, buf.subarray(p, p + len));
    p += len;
  }
  assert.equal(u32(0), 0x02014b50);
  assert.equal(buf.readUInt16LE(buf.length - 12), list.size);
  return list;
}
const upload = (name, buffer) => ({ name, mimeType: 'application/pdf', buffer });
module.exports = { pages, entries, upload, PDF };

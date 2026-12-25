// Build a file://-capable offline PDF tool with an embedded PDF renderer and local font/cmap data.
// Bundling accepts only already installed, local JS modules reachable from pdf-lib.
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib'),
  crypto = require('node:crypto');
const rd = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const rel = (file) => path.join(__dirname, file);
const root = path.dirname(require.resolve('pdfjs-dist/package.json'));
const out = path.resolve(__dirname, '../build');
fs.mkdirSync(out, { recursive: true });
const assert = require('node:assert/strict');
assert.equal(require('pdfjs-dist/package.json').version, '5.6.205');
assert.equal(require('pdf-lib/package.json').version, '1.17.1');
function localCjs() {
  const key = require.resolve('pdf-lib');
  require('pdf-lib');
  const items = new Map();
  function take(mod) {
    if (items.has(mod.filename)) return items.get(mod.filename).id;
    const obj = { id: items.size, ids: {}, file: mod.filename };
    items.set(mod.filename, obj);
    for (let m of mod.children) take(m);
    return obj.id;
  }
  const entry = take(require.cache[key]);
  const modules = [...items.values()].map((o) => {
    const file = o.file,
      source = rd(file),
      dir = path.dirname(file);
    let code = file.endsWith('.json')
      ? 'module.exports=' + source
      : source.replace(/\/\/# sourceMappingURL=.*$/gm, '');
    code = code.replace(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g, (s, k) => {
      const sub = require.resolve(k, { paths: [dir] });
      if (!items.has(sub))
        throw Error('Missing static dependency: ' + k + ' (' + path.basename(file) + ')');
      return 'require(' + items.get(sub).id + ')';
    });
    return 'function(module,exports,require){\n' + code + '\n}';
  });
  console.log('pdf-lib modules', items.size);
  return (
    'const modules=[' +
    modules.join(',\n') +
    '],cache=Object.create(null);function from(i){if(cache[i])return cache[i].exports;let obj=cache[i]={exports:{}};modules[i](obj,obj.exports,from);return obj.exports};export default from(' +
    entry +
    ');'
  );
}
const embed = (x) => zlib.gzipSync(x, { level: 8 }).toString('base64');
const bundle = {
  reader: embed(rd(root, 'build', 'pdf.min.mjs').replace(/\/\/# sourceMappingURL=.*$/gm, '')),
  worker: embed(rd(root, 'build', 'pdf.worker.min.mjs').replace(/\/\/# sourceMappingURL=.*$/gm, '')),
  writer: embed(localCjs()),
  resources: {},
};
const notices = [];
for (let [k, p] of Object.entries({
  cMapUrl: 'cmaps',
  standardFontDataUrl: 'standard_fonts',
  wasmUrl: 'wasm',
})) {
  bundle.resources[k] = {};
  for (let file of fs.readdirSync(path.join(root, p))) {
    if (file.startsWith('LICENSE')) {
      notices.push('pdfjs-dist/' + p + '/' + file + '\n' + rd(root, p, file));
      continue;
    }
    bundle.resources[k][file] = embed(fs.readFileSync(path.join(root, p, file)));
  }
}
const top = path.dirname(root);
for (let [pkg, files] of Object.entries({
  'pdfjs-dist': ['LICENSE'],
  'pdf-lib': ['LICENSE.md'],
  '@pdf-lib/standard-fonts': ['LICENSE.md'],
  '@pdf-lib/upng': ['LICENSE'],
  pako: ['LICENSE'],
  tslib: ['LICENSE.txt', 'CopyrightNotice.txt'],
})) {
  const dir = path.join(top, pkg);
  for (let name of files)
    notices.push(
      pkg + ' ' + JSON.parse(rd(dir, 'package.json')).version + ' · ' + name + '\n' + rd(dir, name),
    );
}
const license = notices.join('\n\n-----------------\n\n');
bundle.notices = embed(license);
const input = (filename) => rd(rel(filename));
const js = [
  '../shared/local.js',
  'kit.js',
  'layout.js',
  'output.js',
  'photo.js',
  'organize.js',
  'studio-ui.js',
  'rules.js',
  'batch.js',
  'compare.js',
  'verify-ui.js',
  'examples.js',
  'init.js',
]
  .map(input)
  .join('\n;\n');
const css = ['kit.css', 'verify.css', 'mint.css'].map(input).join('\n');
assert(!js.toLowerCase().includes('</script'));
const html = input('shell.html')
  .replace('<!--LOGO-->', () => input('../assets/logo.svg'))
  .replace('/*STYLE*/', () => css)
  .replace('/*SCRIPT*/', () => 'const BUNDLED=' + JSON.stringify(bundle) + ';\n' + js);
assert(html.length > 1500000);
fs.writeFileSync(path.join(out, 'paper.html'), html);
fs.writeFileSync(path.join(out, 'PDF-LICENSES.txt'), license);
console.log(
  'offline HTML',
  Buffer.byteLength(html),
  crypto.createHash('sha256').update(html).digest('hex').slice(0, 14),
);

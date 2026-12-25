const { chromium } = require('playwright');
const path = require('node:path'),
  { pathToFileURL } = require('node:url'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const work = path.resolve(__dirname, '..'),
  out = path.resolve(work, 'build/test-data');
fs.mkdirSync(out, { recursive: true });
const allSpecs = ['genpairs', 'verifytest', 'organize', 'photo', 'batch'];
const specs = process.argv.length > 2 ? process.argv.slice(2) : allSpecs;
assert(specs.every((name) => allSpecs.includes(name)));
(async () => {
  const client = await chromium.launch({
    channel: 'msedge',
    headless: true,
    chromiumSandbox: true,
    args: ['--disable-sync', '--disable-background-networking', '--disable-component-update'],
  });
  try {
    const ctx = await client.newContext({
      offline: true,
      acceptDownloads: true,
      viewport: { width: 1450, height: 960 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
    });
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (t) => {
            window.mockCopy = t;
          },
        },
      });
    });
    const errors = [],
      track = (page) => {
        page.on('pageerror', (e) => {
          errors.push(e.message);
          console.error(String(e.stack || e).slice(0, 400));
        });
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text().slice(0, 260));
        });
        page.on('request', (req) => {
          if (!/^(file:|data:|blob:|about:|edge:)/.test(req.url())) {
            const r = new URL(req.url());
            errors.push('unexpected request ' + r.protocol + ' ' + r.hostname + ' ' + req.resourceType());
          }
        });
        page.setDefaultTimeout(20000);
      };
    ctx.on('page', track);
    let page;
    const go = async (location) => page.goto(pathToFileURL(path.resolve(work, location)).href);
    const shot = async (name, selector, fullPage = false) => {
      let p = selector ? page.locator(selector).first() : page;
      await p.screenshot({ path: path.join(out, name + '.png'), ...(selector ? {} : { fullPage }) });
    };
    const click = async (selector) => page.locator(selector).first().click();
    const value = async (selector) => page.locator(selector).first().innerText();
    const adjust = async (s, v) =>
      page
        .locator(s)
        .first()
        .evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event('input', { bubbles: true }));
          e.dispatchEvent(new Event('change', { bubbles: true }));
        }, v);
    const sizes = async (width, height = 900) => {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    };
    const download = async (selector, fn) => {
      let [res] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click(selector)]);
      await res.saveAs(path.join(out, fn));
      return res.suggestedFilename();
    };
    for (let s of specs) {
      page = await ctx.newPage();
      if (!/^[a-z0-9_-]+$/.test(s)) throw Error('bad test name');
      await require('./' + s + '.cjs')({
        page,
        ctx,
        work,
        out,
        fs,
        path,
        go,
        click,
        shot,
        value,
        assert,
        adjust,
        sizes,
        download,
        errors,
      });
      await page.close();
    }
    assert.deepEqual([...new Set(errors)].slice(0, 7), []);
    console.log('UI TESTS PASSED', specs.join(' '));
  } finally {
    await client.close();
  }
})().catch((e) => {
  console.error(String(e.stack || e).slice(0, 1300));
  process.exitCode = 1;
});

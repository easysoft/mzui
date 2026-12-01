const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const less = require('less');
const postcss = require('postcss');
const root = path.resolve(__dirname, '..');
function luminance(hex) {
  const rgb = hex.replace('#', '').match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
}
function contrast(a, b) { const values = [luminance(a), luminance(b)].sort((a,b) => b-a); return (values[0] + .05) / (values[1] + .05); }
function declarations(css, selector) {
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(match => match[1].split(',').map(s=>s.trim()).includes(selector));
  assert.ok(rule, `Missing ${selector}`);
  return rule[2];
}
function token(block, name) {
  const value = block.match(new RegExp(`--mzui-${name}:\\s*(#[a-f0-9]+)`, 'i'))?.[1];
  assert.ok(value, `Missing ${name}`);
  return value.length === 4 ? '#' + value.slice(1).split('').map(c=>c+c).join('') : value;
}
test('icon selectors match the font catalog and honor public Less variable overrides', async () => {
  const catalog = require('../src/fonts/icons.json');
  const icons = new Map();
  for (const [name, {code, alias = []}] of Object.entries(catalog)) {
    for (const selector of [name, ...alias]) {
      // The catalog also lists alipay under taobao. Its shipped selector belongs to zhifubao.
      if (name === 'taobao' && selector === 'alipay') continue;
      assert.ok(!icons.has(selector), 'Ambiguous icon alias ' + selector);
      // These two historical aliases share their main glyph's variable. Others are customizable.
      const variable = ['alipay', 'alipay-square'].includes(selector) ? name : selector;
      icons.set(selector, {code, variable});
    }
  }
  for (const customize of [false, true]) {
    const modifyVars = {};
    const expected = new Map();
    for (const [name, {code, variable}] of icons) {
      const key = 'icon-' + variable;
      if (customize) modifyVars[key] ??= "'" + String.fromCodePoint(0xe000 + expected.size) + "'";
      expected.set('.icon-' + name + ':before',
        customize ? modifyVars[key].slice(1, -1) : String.fromCodePoint(parseInt(code, 16)));
    }
    const {css} = await less.render('@import "icons/icons.set.less";', {
      paths: [path.join(root, 'src/less')], modifyVars
    });
    const actual = new Map();
    postcss.parse(css).walkRules(rule => rule.walkDecls('content', decl => {
      const glyph = decl.value.slice(1, -1).replace(/\\([\da-f]{1,6})\s?/gi,
        (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
      for (const selector of rule.selectors) actual.set(selector, glyph);
    }));
    assert.deepEqual(actual, expected);
  }
});
test('the twelve grid spans and nested gutters preserve custom spacing on both axes', async () => {
  const {css} = await less.render('@import "layout/layout.grid.less";', {
    paths: [path.join(root, 'src/less')],
    modifyVars: {space: '32px'},
    math: 'always'
  });
  for (const [axis, dimension] of [['row', 'width'], ['column', 'height']]) {
    for (let span = 1; span <= 12; span++) {
      const size = Number((span / 12 * 100).toFixed(8));
      assert.equal(declarations(css, `.${axis} > .cell-${span}`).trim(), `${dimension}: ${size}%;`);
    }
    for (const [modifier, gap] of [['', 8], ['.gutter-sm', 4], ['.gutter-lg', 16]]) {
      const parent = `.${axis}${modifier}`;
      assert.equal(declarations(css, parent + ':not(:last-child)').trim(), `margin-bottom: ${gap}px;`);
      assert.equal(declarations(css, parent + ' .column').trim(), `margin: -${gap}px;`);
      assert.equal(declarations(css, parent + ' .cell').trim(), `padding: ${gap}px;`);
    }
    assert.match(declarations(css, `.${axis}.gutterless .cell`), /padding: 0\s*!important/);
  }
});
test('the published Less grid preserves !important on custom spacing', async () => {
  const grid = require.resolve('mzui/less/layout/layout.grid.less');
  const {css} = await less.render('@import ' + JSON.stringify(grid) + ';\n@space: 12px !important;', {math: 'always'});
  assert.equal(declarations(css, '.row .cell').trim(), 'padding: 3px !important;');
  assert.equal(declarations(css, '.column.gutter-lg').trim(), 'margin: -6px -6px 0 !important;');
  assert.equal(declarations(css, '.row.gutter-sm .column').trim(), 'margin: -1.5px !important;');
});
test.describe('standard edition CSS', () => {
  let css;
  test.before(async () => {
    const {planBundles} = await import('../scripts/build-manifest.mjs');
    const {lessImports} = await import('../scripts/build-css.mjs');
    // The distributed defaults are independent of a developer's mzui.custom.json.
    const plan = planBundles(require('../mzui.json'), ['standard']);
    const standard = plan.find(bundle => bundle.key === 'standard');
    css = (await less.render(lessImports(standard.sources.less), {math: 'always'})).css;
  });

  test('fixed tables clip each cell unless its row or cell opts out', t => {
    const {JSDOM} = require('jsdom');
    const {window} = new JSDOM(`<style>${css}</style><table class="table table-fixed" style="width:240px">
      <tr><th>A long column heading</th><td>A long cell value</td></tr>
      <tr class="no-table-fixed"><th>Unclipped heading</th><td>Unclipped value</td></tr>
      <tr><td class="no-table-fixed">Unclipped value</td><td>Clipped neighbor</td></tr>
    </table>`);
    t.after(() => window.close());
    const cells = [...window.document.querySelectorAll('th, td')].map(cell => window.getComputedStyle(cell));
    assert.deepEqual(cells.map(style => style.overflow), ['hidden', 'hidden', 'visible', 'visible', 'visible', 'hidden']);
    assert.ok(cells.every(style => style.whiteSpace === 'nowrap'));
  });
  test('semantic text and solid foregrounds meet normal-text contrast in both themes', () => {
    const light = declarations(css, ':root');
    const dark = declarations(css, '[data-mzui-theme="dark"]');
    for (const name of ['primary','success','warning','info','danger','important','special','secondary','accent']) {
      assert.ok(contrast(token(light,name), token(light,`on-${name}`)) >= 4.5, `${name} solid`);
      for (const block of [light, dark]) assert.ok(contrast(token(block,`text-${name}`), token(block,'surface')) >= 4.5, `${name} text`);
    }
    assert.match(css, /\.primary\.outline[\s\S]*?var\(--mzui-text-primary/);
    assert.match(declarations(css, '.arrow-top:before'), /var\(--mzui-surface/);
  });
  test('pale outline hover applies a contrasting foreground over the outline color', () => {
    const outline = declarations(css, '.primary-pale.outline');
    const hover = declarations(css, '.primary-pale.outline.hover-solid:hover');
    const foreground = hover.match(/^\s*color:\s*(#[\da-f]{6})\s*(!important)?;/m);
    const background = hover.match(/^\s*background-color:\s*(#[\da-f]{6})/m);
    assert.ok(foreground && background, 'Hover must set foreground and background colors');
    if (/^\s*color:.*!important;/m.test(outline)) {
      assert.ok(foreground[2], 'The hover foreground must override the important outline color');
    }
    assert.ok(contrast(foreground[1], background[1]) >= 4.5, 'Hover text must remain readable');
  });
  test('comfortable density and safe-area layout are explicit opt-ins', () => {
    assert.match(declarations(css, '.btn'), /min-height: 1\.5rem/);
    assert.doesNotMatch(declarations(css, '.btn'), /(?:^|;)\s*height:/);
    assert.match(css, /\[data-mzui-density="comfortable"\] \.btn/);
    assert.match(css, /--mzui-control-size: 2\.2rem/);
    assert.match(css, /\.safe-area\.with-nav-bottom/);
    assert.match(css, /env\(safe-area-inset-bottom, 0px\)/);
  });
  test('focus, forced-colors and reduced-motion preserve accessible state changes', () => {
    assert.match(css, /:focus-visible/);
    assert.match(declarations(css, '.btn:focus-visible'), /outline: 2px solid var\(--mzui-focus/);
    assert.match(declarations(css, '.input:focus-visible'), /outline: 2px solid var\(--mzui-focus/);
    assert.match(css, /@media \(forced-colors: active\)/);
    assert.match(css, /outline: 2px solid Highlight/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(css, /animation: none\s*!important/);
    assert.doesNotMatch(css, /0\.01ms/);
  });
});
test('documented fields have unique labels and errors are linked', () => {
  const {JSDOM} = require('jsdom');
  const doc = new JSDOM(fs.readFileSync(path.join(root, 'doc/part/form.html'), 'utf8')).window.document;
  const ids = [...doc.querySelectorAll('[id]')].map(el=>el.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const input of doc.querySelectorAll('input, select, textarea')) assert.ok(input.labels.length > 0, `Missing label: ${input.name}`);
  for (const label of doc.querySelectorAll('label[for]')) assert.ok(label.control, `Unmatched label: ${label.htmlFor}`);
  for (const input of doc.querySelectorAll('[aria-invalid="true"]')) assert.ok(doc.getElementById(input.getAttribute('aria-describedby')));
  assert.equal(doc.querySelectorAll('fieldset > legend').length, 2);
});
test('display examples use keyboard reachable action buttons', () => {
  const {JSDOM} = require('jsdom');
  const doc = new JSDOM(fs.readFileSync(path.join(root, 'doc/part/display-examples.html'), 'utf8')).window.document;
  assert.equal(doc.querySelectorAll('a[data-display]:not([href]), a[data-dismiss]:not([href])').length, 0);
  for (const button of doc.querySelectorAll('[data-dismiss="display"]')) assert.ok(button.getAttribute('aria-label') || button.textContent.trim());
  for (const code of doc.querySelectorAll('pre code')) {
    if (!code.textContent.trim().startsWith('<')) continue;
    const example = new JSDOM(code.textContent).window.document;
    assert.equal(example.querySelectorAll('a[data-display]:not([href]), a[data-dismiss]:not([href])').length, 0);
  }
  const dialog = doc.getElementById('target4');
  assert.equal(dialog.getAttribute('role'), 'dialog');
  assert.ok(doc.getElementById(dialog.getAttribute('aria-labelledby')));
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {JSDOM} = require('jsdom');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const page = () => JSDOM.fragment(fs.readFileSync(path.join(root, 'doc/part/support-browsers.html'), 'utf8'));

test('browser support documentation follows the maintained browserslist range', () => {
    const document = page();
    const table = document.querySelector('#browser-targets');
    assert(table, 'The page must identify maintenance targets separately from verified environments');
    const rows = Array.from(table.querySelectorAll('tbody tr'), row => Array.from(row.cells, cell => cell.textContent.trim()));
    const expected = manifest.browserslist.map(query => {
        const match = /^last (\d+) (Chrome|Edge|Firefox|Safari|iOS) (major )?versions$/.exec(query);
        assert(match, `Update the documentation guard for browserslist query: ${query}`);
        return [match[2] === 'iOS' ? 'iOS Safari' : match[2], `最近 ${match[1]} 个${match[3] ? '主' : ''}版本`];
    });
    assert.deepEqual(rows, expected);
});

test('browser support links to current API and verification records using the documentation host paths', () => {
    const document = page();
    const integration = document.querySelector('#browser-integrations');
    assert(integration, 'Native and classic integration requirements must have their own section');
    for (const version of [manifest.devDependencies.jquery, manifest.devDependencies.jquery4.replace(/^npm:jquery@/, '')]) {
        assert(integration.textContent.includes(version), `Missing tested jQuery version ${version}`);
    }
    const evidence = document.querySelector('#browser-verification');
    assert(evidence?.querySelector('a[href="doc/VALIDATION.md"]'), 'Browser verification must link to its dated evidence');
    for (const relative of ['package.json', 'doc/NATIVE.md', 'doc/MIGRATION.md', 'doc/VALIDATION.md']) {
        const link = document.querySelector(`a[href="${relative}"]`);
        assert(link, `Missing authoritative reference: ${relative}`);
        // These fragments render inside the repository-root index.html, not doc/part/.
        const url = new URL(link.getAttribute('href'), 'https://example.test/index.html');
        assert(fs.statSync(path.join(root, url.pathname)).isFile(), `Broken documentation link: ${relative}`);
    }
});

for (const version of [3, 4]) test(`documented scroll callbacks receive the stated values with jQuery ${version}`, async t => {
    const documentation = JSDOM.fragment(fs.readFileSync(path.join(root, 'doc/part/scroll-listener.html'), 'utf8'));
    const examples = Array.from(documentation.querySelectorAll('pre code'), code => code.textContent);
    for (const mode of ['option', 'event']) {
        const dom = new JSDOM('<div id="scrollDiv">Scrollable content</div>', {runScripts: 'outside-only', pretendToBeVisual: true});
        t.after(() => dom.window.close());
        const {window} = dom;
        const $ = window.$ = window.jQuery = version === 4 ? require('jquery4/factory').jQueryFactory(window) : require('jquery')(window);
        for (const name of ['utils', 'scroll-listener']) window.eval(fs.readFileSync(path.join(root, `src/js/${name}.js`), 'utf8'));
        await new Promise(resolve => $(resolve));
        const element = $('#scrollDiv')[0];
        Object.defineProperties(element, {clientHeight: {value: 200}, scrollHeight: {value: 600}});
        const example = examples.find(code => code.includes(mode === 'option' ? '.listenScroll({' : ".on('listenScroll',"));
        assert(example, `Missing ${mode} callback example`);
        // Observe the sample's named parameters without changing its registration or signature.
        const capture = `window.scrollExampleResult = {isInScroll, scrollDirection, scrollTop${mode === 'event' ? ', event' : ''}};`;
        assert(example.includes('// 处理滚动状态变化'), 'The example needs a callback body to observe');
        window.eval(example.replace('// 处理滚动状态变化', capture));
        if (mode === 'event') $('#scrollDiv').listenScroll();
        for (const [top, active, direction] of [[120, true, 'down'], [40, true, 'up'], [0, false, 'up']]) {
            element.scrollTop = top;
            $('#scrollDiv').listenScroll('refresh');
            const actual = window.scrollExampleResult;
            assert.equal(typeof actual.isInScroll, 'boolean', `${mode} isInScroll must be the state, not the jQuery event`);
            assert.deepEqual([actual.isInScroll, actual.scrollDirection, actual.scrollTop], [active, direction, top], `${mode} callback parameter order`);
            if (mode === 'event') {
                assert(actual.event instanceof $.Event);
                assert.equal(actual.event.type, 'listenScroll');
            }
        }
        $('#scrollDiv').listenScroll('destroy');
        $(window).listenScroll('destroy');
    }
});

test('Ajax Form example shows success, then a field error that clears after editing', async t => {
    const html = fs.readFileSync(path.join(root, 'doc/part/ajax-form.html'), 'utf8');
    // Resolve the demo's relative actions against the same root as the documentation host.
    const dom = new JSDOM(html, {url: pathToFileURL(path.join(root, 'index.html')).href, runScripts: 'outside-only'});
    t.after(() => dom.window.close());
    const {window} = dom;
    const $ = window.$ = window.jQuery = require('jquery4/factory').jQueryFactory(window);
    for (const name of ['utils', 'display', 'display.plugs', 'ajax.form']) {
        window.eval(fs.readFileSync(path.join(root, `src/js/${name}.js`), 'utf8'));
    }
    window.eval(window.document.querySelector('script').textContent);
    await new Promise(resolve => $(resolve));

    const form = window.document.querySelector('form');
    const field = form.querySelector('select');
    const [success, failure] = form.querySelectorAll('button[type="submit"]');
    async function submit(button) {
        const complete = new Promise(resolve => $(form).one('onComplete', resolve));
        button.click();
        await complete;
    }
    field.selectedIndex = 0;
    await submit(success);
    assert.ok($('.messager.success .title').text().trim());
    await submit(failure);
    assert.ok($(field).closest('.control').find('.control-message').text().trim());
    field.selectedIndex = 1;
    field.dispatchEvent(new window.Event('change', {bubbles: true}));
    assert.equal(form.querySelector('.control-message'), null);
});

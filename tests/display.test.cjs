const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

async function setup(t, markup = '') {
    const dom = new JSDOM('<!doctype html><html><body>' + markup + '</body></html>', {
        url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true
    });
    const window = dom.window;
    window.jQuery = window.$ = (['4', 'jquery4'].includes(process.env.MZUI_TEST_JQUERY) ? require('jquery4/factory').jQueryFactory : require('jquery'))(window);
    for (const name of ['utils', 'display', 'display.plugs']) {
        window.eval(fs.readFileSync(path.join(__dirname, '../src/js/' + name + '.js'), 'utf8'));
    }
    window.$.Display.DEFAULT.plugSkin = false;
    window.$.messager.options.plugSkin = false;
    await new Promise(resolve => window.$(resolve));
    t.after(() => window.close());
    return {window, document: window.document, $: window.$};
}

function clock(window) {
    let now = 0, nextId = 0;
    const pending = new Map();
    window.setTimeout = (fn, delay = 0) => {
        const id = ++nextId;
        pending.set(id, {fn, at: now + Number(delay)});
        return id;
    };
    window.clearTimeout = id => pending.delete(id);
    return {
        tick(ms) {
            const end = now + ms;
            while (true) {
                const due = [...pending].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
                if (!due) break;
                now = due[1].at;
                pending.delete(due[0]);
                due[1].fn();
            }
            now = end;
        }
    };
}

function mockAjax($) {
    const requests = [];
    $.ajax = options => {
        const xhr = {abort() { options.error?.(xhr, 'abort', 'abort'); options.complete?.(xhr, 'abort'); }};
        requests.push({options, xhr});
        return xhr;
    };
    return requests;
}

function panel($, extra = {}) {
    return new $.Display(Object.assign({target: '#panel', animate: false, duration: 0, plugSkin: false, plugDisplay: false}, extra));
}

test('beside placement uses the anchor and viewport once and preserves side, alignment and clamping', async t => {
    const {window, $} = await setup(t, '<button id="anchor">Open</button><div id="panel"></div>');
    const anchor = $('#anchor')[0], target = $('#panel')[0];
    const display = panel($, {element: anchor, animate: true, arrow: 'accent'});
    let rect, size, reads;
    anchor.getBoundingClientRect = () => { reads.push('anchor'); return rect; };
    for (const [axis, viewport] of [['width', 300], ['height', 200]]) {
        t.mock.method($.fn, axis, function() {
            assert.ok(this[0] === window || this[0] === target);
            reads.push((this[0] === window ? 'viewport-' : 'target-') + axis);
            return this[0] === window ? viewport : size[axis];
        });
    }
    // Every anchor is 40 × 20. End alignment starts at the anchor's far edge.
    for (const [placement, x, y, width, height, expectedLeft, expectedTop, arrow] of [
        ['beside', 50, 30, 100, 60, 20, 50, 'top'],
        ['beside', 50, 150, 100, 60, 20, 90, 'bottom'],
        ['beside', 30, 90, 100, 100, 70, 50, 'left'],
        ['beside-auto-end', 220, 90, 100, 100, 120, 100, 'right'],
        ['beside', 70, 70, 260, 160, 0, 40, 'top'],
        ['beside-bottom-start', 50, 30, 100, 60, 50, 50, 'top'],
        ['beside-top-end', 50, 80, 100, 60, 90, 20, 'bottom']
    ]) {
        rect = {left: x, top: y, width: 40, height: 20};
        size = {width, height};
        reads = [];
        display.show({placement});
        assert.deepEqual(reads, ['anchor', 'target-width', 'target-height', 'viewport-width', 'viewport-height']);
        assert.deepEqual([target.style.position, target.style.left, target.style.top], ['fixed', expectedLeft + 'px', expectedTop + 'px']);
        for (const name of ['accent', 'display-arrow', 'arrow-' + arrow, 'enter-fade', 'scale-from-' + arrow]) {
            assert.ok(target.classList.contains(name), placement + ': ' + name);
        }
    }
    display.destroy();
});

test('overlay, custom and layer placement preserve their distinct CSS and animation contracts', async t => {
    const {$} = await setup(t, '<button id="anchor">Open</button><div id="panel"></div>');
    const anchor = $('#anchor')[0], target = $('#panel')[0];
    const display = panel($, {element: anchor});
    const bounds = t.mock.method(anchor, 'getBoundingClientRect', () => ({left: 7, top: 13, width: 85, height: 24}));
    display.show({placement: 'overlay'});
    assert.deepEqual([target.style.position, target.style.left, target.style.top, target.style.width, target.style.height],
        ['absolute', '7px', '13px', '85px', '24px']);
    display.show({placement: '{"top":27}'});
    assert.equal(target.style.top, '27px');
    display.show({placement(options) {
        assert.equal(this, display);
        assert.equal(options.$target[0], target);
        return {left: 35};
    }});
    assert.equal(target.style.left, '35px');
    display.show({target: '!new', placement: 'bottom-left', animate: 'fade suggest', arrow: true});
    const layer = display.last.layer[0], placed = display.last.$target[0];
    assert.deepEqual([layer.style.justifyContent, layer.style.flexDirection, layer.style.alignItems], ['flex-end', 'column', 'flex-start']);
    for (const name of ['display-arrow', 'arrow-top', 'fade', 'from-bottom']) assert.ok(placed.classList.contains(name), name);
    assert.equal(bounds.mock.callCount(), 1);
    display.destroy();
});

test('new message receives its full auto-hide duration', async t => {
    const {window, $} = await setup(t);
    const time = clock(window);
    $.messager.show('A', {animate: false, duration: 0, autoHide: 5000});
    time.tick(1000);
    $.messager.show('B', {animate: false, duration: 0, autoHide: 5000});
    time.tick(4000);
    assert.equal($('.messager .title').text(), 'B');
    assert.equal($.messager.isShow(), true);
    time.tick(1000);
    assert.equal($.messager.isShow(), false);
});

test('messages treat markup as text unless trusted HTML is explicitly requested', async t => {
    const {$} = await setup(t);
    $.messager.show('<b>unsafe</b>', {animate: false});
    assert.equal($('.messager .title').text(), '<b>unsafe</b>');
    assert.equal($('.messager b').length, 0);
    assert.equal($('.messager [data-dismiss]').attr('aria-label'), '关闭');
    $.messager.show('<b>trusted</b>', {animate: false, contentType: 'html'});
    assert.equal($('.messager b').text(), 'trusted');
});

test('replaced and hidden remote requests cannot update content or emit loaded', async t => {
    const {$} = await setup(t, '<div id="panel"></div>');
    const requests = mockAjax($);
    let loaded = 0;
    const display = panel($, {loaded: () => loaded++});
    display.show({remote: '/a'});
    display.show({remote: '/b'});
    assert.equal(loaded, 0);
    requests[0].options.success('stale');
    requests[0].options.complete(requests[0].xhr, 'success');
    assert.notEqual($('#panel').text(), 'stale');
    assert.equal($('#panel').hasClass('loading'), true);
    display.hide();
    requests[1].options.success('late');
    requests[1].options.complete(requests[1].xhr, 'success');
    assert.equal(loaded, 0);
    assert.equal($('#panel').hasClass('hidden'), true);
    assert.notEqual($('#panel').text(), 'late');
    assert.equal($('body').hasClass('has-display-loading'), false);
});

test('remote errors render the documented fallback without claiming loaded', async t => {
    const {$} = await setup(t, '<div id="panel">old content</div>');
    const requests = mockAjax($);
    let loaded = 0, failed = 0;
    const display = panel($, {loaded: () => loaded++, remoteError: () => { failed++; return 'Please retry'; }});
    display.show({remote: '/broken'});
    requests[0].options.error(requests[0].xhr, 'error', new Error('offline'));
    requests[0].options.complete(requests[0].xhr, 'error');
    assert.equal($('#panel').text(), 'Please retry');
    assert.equal($('#panel').hasClass('loading'), false);
    assert.equal($('#panel').hasClass('in'), true);
    assert.equal(loaded, 0);
    assert.equal(failed, 1);
});

test('concurrent displays preserve the shared loading state', async t => {
    const {$} = await setup(t, '<div id="panel"></div><div id="second"></div>');
    const requests = mockAjax($);
    panel($).show({remote: '/a'});
    panel($, {target: '#second'}).show({remote: '/b'});
    requests[0].options.success('A');
    requests[0].options.complete(requests[0].xhr, 'success');
    assert.equal($('body').hasClass('has-display-loading'), true);
    requests[1].options.success('B');
    requests[1].options.complete(requests[1].xhr, 'success');
    assert.equal($('body').hasClass('has-display-loading'), false);
});

test('destroy cancels work and releases only the instance events and data', async t => {
    const {window, $} = await setup(t, '<button id="trigger">Open</button><div id="panel"></div>');
    const requests = mockAjax($);
    const time = clock(window);
    let otherClicks = 0, loaded = 0;
    $('#trigger').on('click.other', () => otherClicks++).display({target: '#panel', trigger: 'click', animate: false, loaded: () => loaded++});
    const display = $('#trigger').data('mzui.display');
    display.show({remote: '/a'});
    const name = display.options.name;
    display.destroy();
    display.destroy();
    requests[0].options.success('late');
    requests[0].options.complete(requests[0].xhr, 'success');
    time.tick(10000);
    $('#trigger').trigger('click');
    assert.equal(otherClicks, 1);
    assert.equal(loaded, 0);
    assert.equal($.Display.all[name], undefined);
    assert.equal($('#trigger').data('mzui.display'), undefined);
    assert.equal($('#panel').hasClass('hidden'), true);
});

const modalMarkup = '<button id="trigger">Open</button><button id="outside">Outside</button><div id="panel" class="hidden"><h2 id="heading">Settings</h2><button id="first">First</button><input id="last"></div>';

test('modal names itself, enters focus, contains Tab, and restores focus on Escape', async t => {
    const {window, document, $} = await setup(t, modalMarkup);
    document.querySelector('#trigger').focus();
    const display = panel($, {display: 'modal', element: $('#trigger')});
    display.show();
    assert.equal($('#panel').attr('role'), 'dialog');
    assert.equal($('#panel').attr('aria-modal'), 'true');
    assert.equal($('#panel').attr('aria-labelledby'), 'heading');
    assert.equal(document.activeElement.id, 'first');
    document.querySelector('#last').focus();
    const tab = new window.KeyboardEvent('keydown', {key: 'Tab', bubbles: true, cancelable: true});
    document.activeElement.dispatchEvent(tab);
    assert.equal(document.activeElement.id, 'first');
    assert.equal(tab.defaultPrevented, true);
    document.querySelector('#outside').focus();
    assert.equal(document.activeElement.id, 'first');
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    assert.equal(display.isShow(), false);
    assert.equal(document.activeElement.id, 'trigger');
    assert.equal($('#outside').attr('inert'), undefined);
});

test('only the top modal handles Escape and nested focus restores correctly', async t => {
    const {window, document, $} = await setup(t, modalMarkup + '<div id="second" class="hidden"><button id="nested">Nested</button></div>');
    document.querySelector('#trigger').focus();
    const first = panel($, {display: 'modal'});
    const second = panel($, {display: 'modal', target: '#second', ariaLabel: 'Second dialog'});
    first.show();
    second.show();
    assert.equal(document.activeElement.id, 'nested');
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    assert.equal(second.isShow(), false);
    assert.equal(first.isShow(), true);
    assert.equal(document.activeElement.id, 'first');
    first.hide();
    assert.equal(document.activeElement.id, 'trigger');
});

test('delegated close buttons dismiss without changing the window name', async t => {
    const {$} = await setup(t, '<div id="panel"><button data-dismiss="display">Close</button></div>');
    const display = panel($);
    display.show();
    const originalName = $.Display.all[display.options.name].options.name;
    $('#panel button').trigger($.TapName);
    assert.equal(display.isShow(), false);
    assert.notEqual($('#panel')[0].ownerDocument.defaultView.name, originalName);
});


test('an empty modal traps Shift+Tab and keyboard:false only disables Escape', async t => {
    const {window, document, $} = await setup(t, '<button id="trigger">Open</button><div id="panel"></div>');
    const display = panel($, {display: 'modal', keyboard: false, element: $('#trigger')});
    display.show();
    assert.equal(document.activeElement.id, 'panel');
    const tab = new window.KeyboardEvent('keydown', {key: 'Tab', shiftKey: true, bubbles: true, cancelable: true});
    document.activeElement.dispatchEvent(tab);
    assert.equal(tab.defaultPrevented, true);
    assert.equal(document.activeElement.id, 'panel');
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    assert.equal(display.isShow(), true);
    display.destroy();
    assert.equal(document.activeElement.id, 'trigger');
});

test('reopening during the hide animation does not lose the new target', async t => {
    const {window, $} = await setup(t);
    const time = clock(window);
    $.messager.show('first', {duration: 100, autoHide: false});
    time.tick(10);
    $.messager.hide();
    time.tick(20);
    $.messager.show('second', {duration: 100, autoHide: false});
    time.tick(200);
    assert.equal($.messager.isShow(), true);
    assert.equal($('.messager .title').text(), 'second');
});

for (const next of ['destroy', 'show', 'show then hide']) {
    test('finishing an animated hide respects a callback that chooses to ' + next, async t => {
        const {window, $} = await setup(t);
        const time = clock(window);
        const display = panel($, {name: 'initial', target: '!new', backdrop: true, animate: true, duration: 100});
        const callbacks = [];
        display.show();
        time.tick(10);
        display.hide(() => {
            callbacks.push('hidden');
            if (next === 'destroy') display.destroy();
            else {
                display.show({name: 'replacement', content: 'replacement'}, () => callbacks.push('shown'));
                if (next === 'show then hide') display.hide(() => callbacks.push('closed'));
            }
        });
        display.show({name: 'stale'}, () => callbacks.push('stale'));
        time.tick(300);
        assert.equal($('#displayLayer-initial, #backdrop-initial, #displayLayer-stale, #backdrop-stale').length, 0);
        assert.equal($('body').hasClass('display-show-stale'), false);
        if (next === 'show') {
            assert.deepEqual(callbacks, ['hidden', 'shown']);
            assert.equal($.Display.last, 'replacement');
            assert.equal($.Display.all.replacement, display);
            assert.equal(display.isShow(), true);
            display.destroy();
        } else {
            assert.deepEqual(callbacks, next === 'destroy' ? ['hidden'] : ['hidden', 'closed']);
        }
        assert.deepEqual(Object.keys($.Display.all), []);
        assert.equal($('.display-layer, .display-backdrop').length, 0);
    });
}

test('replacing a display releases its previous trigger, layer and dismissal target even if the new show is cancelled', async t => {
    const {$} = await setup(t, '<div id="panel"></div><button id="trigger">Open</button>');
    const remaining = panel($, {name: 'remaining'});
    remaining.show();
    const display = panel($, {
        name: 'replaced', target: '!new', backdrop: true, element: '#trigger', activeClass: 'open'
    });
    display.show();
    assert.equal($.Display.last, 'replaced');
    assert.equal($('#trigger').hasClass('open'), true);
    assert.equal($('#displayLayer-replaced, #backdrop-replaced').length, 2);
    display.show({name: 'cancelled', show() { return false; }});
    assert.equal($('#trigger').hasClass('open'), false);
    assert.equal($('#displayLayer-replaced, #backdrop-replaced, #displayLayer-cancelled').length, 0);
    assert.equal($('body').hasClass('display-show-replaced'), false);
    assert.deepEqual(Object.keys($.Display.all), ['remaining']);
    assert.equal($.Display.last, 'remaining');
    $.Display.dismiss();
    assert.equal(remaining.isShow(), false);
});

test('destroy during an animated hide completes the pending teardown once', async t => {
    const {window, $} = await setup(t);
    const time = clock(window);
    let hidden = 0;
    const display = panel($, {name: 'pending', target: '!new', backdrop: true, animate: true, duration: 100, hidden() { hidden++; }});
    display.show();
    time.tick(10);
    display.hide();
    assert.equal($('#displayLayer-pending, #backdrop-pending').length, 2);
    assert.equal($.Display.all.pending, display);
    display.destroy();
    time.tick(200);
    assert.equal(hidden, 1);
    assert.equal($('#displayLayer-pending, #backdrop-pending').length, 0);
    assert.equal($.Display.all.pending, undefined);
    assert.equal($.Display.last, undefined);
});

test('activeSingle false keeps the other selected triggers on replacement', async t => {
    const {$} = await setup(t, '<div id="panel"></div><button id="first">A</button><button id="second">B</button>');
    const display = panel($, {activeClass: 'selected', activeSingle: false});
    display.show({element: '#first'});
    display.show({element: '#second'});
    assert.equal($('#first, #second').filter('.selected').length, 2);
    display.hide();
    assert.equal($('#first').hasClass('selected'), true);
    assert.equal($('#second').hasClass('selected'), false);
});

test('activeSingle clears selections only among the new trigger siblings', async t => {
    const {$} = await setup(t, '<div id="panel"></div><section><button id="first">A</button></section><section><button id="second">B</button><button id="third" class="selected">C</button></section>');
    const display = panel($, {activeClass: 'selected'});
    display.show({element: '#first'});
    display.show({element: '#second'});
    assert.equal($('#first, #second').filter('.selected').length, 2);
    assert.equal($('#third').hasClass('selected'), false);
});

for (const event of ['show', 'hide']) {
    test('a replacement started by the ' + event + ' callback retains ownership and can be dismissed', async t => {
        const {$} = await setup(t);
        const display = panel($, {name: 'panel', target: '!new', backdrop: true});
        const replace = () => display.show({content: 'replacement'});
        let completed = 0;
        if (event === 'show') {
            display.show({show() { replace(); return false; }}, () => completed++);
        } else {
            display.show({hide: replace});
            display.hide(() => completed++);
        }
        assert.equal(completed, 1);
        assert.equal(display.isShow(), true);
        assert.equal($('#displayTarget-panel').text(), 'replacement');
        assert.equal($('#backdrop-panel').length, 1);
        assert.equal($.Display.all.panel, display);
        $.Display.dismiss();
        assert.equal($('#displayLayer-panel, #backdrop-panel').length, 0);
        assert.equal($.Display.all.panel, undefined);
    });
}

test('modal teardown preserves pre-existing background accessibility attributes', async t => {
    const {$} = await setup(t, '<aside id="unavailable" inert aria-hidden="true">Hidden</aside>' + modalMarkup);
    const display = panel($, {display: 'modal'});
    display.show();
    display.hide();
    assert.equal($('#unavailable').attr('inert'), '');
    assert.equal($('#unavailable').attr('aria-hidden'), 'true');
    assert.equal($('#outside').attr('aria-hidden'), undefined);
});


test('toggle can hide an initially visible target without creating a new one', async t => {
    const {$} = await setup(t, '<div id="panel" class="in">Existing content</div>');
    const display = panel($);
    assert.equal(display.isShow(), true);
    display.toggle();
    assert.equal($('#panel').hasClass('hidden'), true);
    assert.equal($('#panel').hasClass('in'), false);
    display.toggle();
    assert.equal(display.isShow(), true);
    assert.equal($('#panel').text(), 'Existing content');
});

test('shown retries a browser-rejected initial focus without stealing an in-modal focus', async t => {
    const {window, document, $} = await setup(t, modalMarkup);
    const time = clock(window);
    const first = document.querySelector('#first');
    const focus = first.focus.bind(first);
    let attempts = 0;
    first.focus = function() { if(attempts++) focus(); };
    const display = panel($, {display: 'modal', animate: true, duration: 100});
    document.querySelector('#trigger').focus();
    display.show();
    time.tick(10);
    assert.equal(attempts, 1);
    assert.equal(document.activeElement.id, 'trigger');
    time.tick(150);
    assert.equal(document.activeElement.id, 'first');
    display.hide();
    time.tick(150);
    display.show();
    time.tick(10);
    document.querySelector('#last').focus();
    time.tick(150);
    assert.equal(document.activeElement.id, 'last');
});

test('throwing remote success handlers release loading even if jQuery skips complete', async t => {
    const {$} = await setup(t, '<div id="panel"></div>');
    const requests = mockAjax($);
    const display = panel($);
    display.show({remote: {url: '/a', success() { throw new Error('consumer failure'); }}});
    assert.throws(() => requests[0].options.success('Content', 'success', requests[0].xhr), /consumer failure/);
    assert.equal($('#panel').hasClass('loading'), false);
    assert.equal($('#panel').attr('aria-busy'), undefined);
    assert.equal($('body').hasClass('has-display-loading'), false);
    assert.equal(display.xhr, null);
});

test('throwing remote error handlers release only their own loading state', async t => {
    const {$} = await setup(t, '<div id="panel"></div><div id="second"></div>');
    const requests = mockAjax($);
    panel($).show({remote: '/a', remoteError() { throw new Error('error renderer failure'); }});
    panel($, {target: '#second'}).show({remote: '/b'});
    assert.throws(() => requests[0].options.error(requests[0].xhr, 'error', 'offline'), /error renderer failure/);
    assert.equal($('#panel').hasClass('loading'), false);
    assert.equal($('#second').hasClass('loading'), true);
    assert.equal($('body').hasClass('has-display-loading'), true);
    requests[1].options.success('B', 'success', requests[1].xhr);
    requests[1].options.complete(requests[1].xhr, 'success');
    assert.equal($('body').hasClass('has-display-loading'), false);
});

test('a callback that starts a new request cannot clear the new loading state', async t => {
    const {$} = await setup(t, '<div id="panel"></div>');
    const requests = mockAjax($);
    const display = panel($);
    display.show({remote: {url: '/a', success() {
        display.show({remote: '/b'});
        throw new Error('old callback');
    }}});
    assert.throws(() => requests[0].options.success('A', 'success', requests[0].xhr), /old callback/);
    assert.equal($('#panel').hasClass('loading'), true);
    assert.equal(display.xhr, requests[1].xhr);
    requests[1].options.success('B', 'success', requests[1].xhr);
    requests[1].options.complete(requests[1].xhr, 'success');
    assert.equal($('#panel').text(), 'B');
    assert.equal($('body').hasClass('has-display-loading'), false);
});

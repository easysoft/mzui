const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {JSDOM} = require('jsdom');
const jquerySource = fs.readFileSync(require.resolve(process.env.MZUI_TEST_JQUERY || 'jquery'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, '../src/js/ajax.form.js'), 'utf8');

function setup(t, html, options) {
    const dom = new JSDOM(html || '<form method="post"><input name="title" value="hello"><button type="submit">Save</button></form>', {url: 'https://example.test/form', runScripts: 'outside-only'});
    t.after(() => dom.window.close());
    dom.window.eval(jquerySource);
    const $ = dom.window.jQuery;
    const messages = [];
    $.messager = {};
    ['warning', 'success', 'danger'].forEach(type => { $.messager[type] = (message, settings) => messages.push({type, message, settings}); });
    dom.window.CoreLib = $;
    dom.window.eval(source);
    const requests = [];
    $.ajax = settings => {
        const xhr = {abort() { settings.error(xhr, 'abort', 'abort'); settings.complete(xhr, 'abort'); }};
        requests.push({settings, xhr});
        return xhr;
    };
    const form = $('form');
    form.ajaxform(options);
    return {$, window: dom.window, form, requests, messages,
        submit(submitter) {
            const event = $.Event('submit');
            if (submitter) event.originalEvent = {submitter, preventDefault() {}};
            form.triggerHandler(event);
        },
        success(response = {result: 'success'}) {
            const {settings, xhr} = requests.at(-1);
            settings.success(response, 'success', xhr);
            settings.complete(xhr, 'success');
        },
        error(status) {
            const {settings, xhr} = requests.at(-1);
            settings.error(xhr, status, status);
            settings.complete(xhr, status);
        }
    };
}

test('submission stays asynchronous, blocks duplicate requests and restores each button state', t => {
    const h = setup(t, '<form method="post"><input name="title" value="hello"><button id="save">Save</button><button id="disabled" disabled class="disabled loading">Disabled</button></form>');
    h.submit(); h.submit();
    assert.equal(h.requests.length, 1);
    assert.equal(h.requests[0].settings.async, true);
    assert.equal(h.requests[0].settings.timeout, 30000);
    assert.equal(h.$('#save').prop('disabled'), true);
    assert.equal(h.form.attr('aria-busy'), 'true');
    h.success();
    assert.equal(h.$('#save').prop('disabled'), false);
    assert.equal(h.$('#save').hasClass('loading'), false);
    assert.equal(h.$('#disabled').prop('disabled'), true);
    assert.equal(h.$('#disabled').hasClass('loading'), true);
    assert.equal(h.form.attr('aria-busy'), undefined);
    h.submit();
    assert.equal(h.requests.length, 2);
});

test('GET fields, repeated values and the submitter are encoded as query parameters', t => {
    const h = setup(t, '<form action="/search?existing=1"><input name="q" value="中文 & ?"><input name="tag" value="one"><input name="tag" value="two"><button name="intent" value="find">Search</button></form>');
    h.submit(h.form.find('button')[0]);
    const {settings} = h.requests[0];
    assert.equal(settings.type, 'GET');
    const query = new URLSearchParams(settings.data);
    assert.equal(query.get('q'), '中文 & ?');
    assert.deepEqual(query.getAll('tag'), ['one', 'two']);
    assert.equal(query.get('intent'), 'find');
    assert.equal(settings.url, '/search?existing=1');
});

test('special field names survive conversion, as do multiple values and files', t => {
    const h = setup(t);
    const data = new h.window.FormData();
    data.append('hasOwnProperty', 'owned');
    data.append('__proto__', 'value');
    data.append('normal', 'one'); data.append('normal', 'two');
    data.append('file', new h.window.File(['contents'], 'photo.txt', {type: 'text/plain'}));
    const object = h.$.convertFormDataToObject(data);
    assert.equal(object.hasOwnProperty, 'owned');
    assert.equal(object.__proto__, 'value');
    assert.deepEqual(Array.from(object.normal), ['one', 'two']);
    const roundTrip = h.$.convertObjectToFormData(object);
    assert.equal(roundTrip.get('__proto__'), 'value');
    assert.deepEqual(roundTrip.getAll('normal'), ['one', 'two']);
    assert.equal(roundTrip.get('file').name, 'photo.txt');
});

test('onSubmit keeps its mutable object contract and may return FormData', t => {
    const h = setup(t, undefined, {onSubmit(data) { data.extra = 'added'; }});
    h.submit();
    assert.equal(h.requests[0].settings.data.get('title'), 'hello');
    assert.equal(h.requests[0].settings.data.get('extra'), 'added');
    h.success();
    const replacement = new h.window.FormData(); replacement.append('replacement', 'yes');
    h.form.ajaxform({onSubmit() { return replacement; }});
    h.submit();
    assert.equal(h.requests[1].settings.data, replacement);
});

test('submitter action and method override the form defaults', t => {
    const h = setup(t, '<form action="/save" method="post"><input name="q" value="test"><button name="intent" value="preview" formaction="/preview" formmethod="get">Preview</button></form>');
    h.submit(h.form.find('button')[0]);
    assert.equal(h.requests[0].settings.url, '/preview');
    assert.equal(h.requests[0].settings.type, 'GET');
    assert.equal(new URLSearchParams(h.requests[0].settings.data).get('intent'), 'preview');
});

test('server messages and field errors are text by default, including selector-like field names', t => {
    const h = setup(t, '<form method="post"><div class="form-message"><div class="content"></div></div><div class="control"><input name="field[0]"></div><button>Save</button></form>');
    h.submit();
    h.success({result: 'fail', message: {'field[0]': ['<img src=x onerror="alert(1)">', '<b>invalid</b>']}});
    assert.equal(h.form.find('.control img, .control b').length, 0);
    assert.equal(h.form.find('.help-text li').length, 2);
    assert.match(h.form.find('.help-text').text(), /<img/);
    h.submit();
    h.success({result: 'fail', message: '<b>server error</b>'});
    assert.equal(h.form.find('.form-message b').length, 0);
    assert.equal(h.form.find('.form-message .content').text(), '<b>server error</b>');
});

test('trusted HTML messages require explicit opt-in', t => {
    const h = setup(t, '<form method="post"><div class="form-message"></div><button>Save</button></form>', {messageHtml: true});
    h.submit(); h.success({result: 'fail', message: '<strong>Trusted</strong>'});
    assert.equal(h.form.find('.form-message strong').text(), 'Trusted');
});

test('timeout restores controls and completion fires exactly once', t => {
    let completed = 0;
    const h = setup(t, undefined, {timeout: 200, onComplete() { completed++; }});
    h.submit();
    assert.equal(h.requests[0].settings.timeout, 200);
    h.error('timeout');
    assert.equal(completed, 1);
    assert.equal(h.form.find('button').prop('disabled'), false);
    assert.equal(h.messages.length, 1);
    h.submit(); assert.equal(h.requests.length, 2);
});

test('abort and destroy cancel in-flight work and ignore late responses', t => {
    let completed = 0;
    const h = setup(t, undefined, {onComplete() { completed++; }});
    h.submit();
    const stale = h.requests[0];
    h.form.ajaxform('abort');
    assert.equal(completed, 1);
    assert.equal(h.messages.length, 0);
    assert.equal(h.form.find('button').prop('disabled'), false);
    h.submit();
    stale.settings.success({result: 'success', message: 'stale'}, 'success', stale.xhr);
    assert.equal(h.messages.length, 0);
    assert.equal(h.form.find('button').prop('disabled'), true);
    h.form.ajaxform('destroy'); h.form.ajaxform('destroy');
    assert.equal(completed, 2);
    assert.equal(h.form.data('mzui.ajaxform'), undefined);
    assert.equal(h.form.find('button').prop('disabled'), false);
    h.submit(); assert.equal(h.requests.length, 2);
    h.form.ajaxform(); h.submit(); assert.equal(h.requests.length, 3);
});

for (const callback of ['onResponse', 'onSuccess', 'onResult', 'onError', 'onComplete']) {
    test(`${callback} throwing does not leave the form locked`, t => {
        const error = new Error(callback);
        const h = setup(t, undefined, {[callback]() { throw error; }});
        h.submit();
        assert.throws(() => callback === 'onError' ? h.error('timeout') : h.success(), error);
        assert.equal(h.form.find('button').prop('disabled'), false);
        h.form.ajaxform({[callback]: null}); h.submit();
        assert.equal(h.requests.length, 2);
    });
}

test('onSubmit cancellation and failures leave the next submission usable', t => {
    const h = setup(t, undefined, {onSubmit() { return false; }});
    h.submit(); assert.equal(h.requests.length, 0);
    h.form.ajaxform({onSubmit() { throw new Error('conversion'); }});
    assert.throws(() => h.submit(), /conversion/);
    assert.equal(h.form.find('button').prop('disabled'), false);
    h.form.ajaxform({onSubmit: null}); h.submit();
    assert.equal(h.requests.length, 1);
});


test('malformed JSON responses report parser errors and release the form', t => {
    let errorType;
    const h = setup(t, undefined, {onError(error, type) { errorType = type; }});
    h.submit(); h.success('{invalid');
    assert.equal(errorType, 'parsererror');
    assert.equal(h.form.find('button').prop('disabled'), false);
    assert.equal(h.messages[0].message, 'Invalid server response. Please try again.');
});

test('form fields named action or method do not replace the request configuration', t => {
    const h = setup(t, '<form action="/target" method="post"><input name="action" value="wrong"><input name="method" value="wrong"><button>Save</button></form>');
    h.submit();
    assert.equal(h.requests[0].settings.url, '/target');
    assert.equal(h.requests[0].settings.type, 'POST');
    assert.equal(h.requests[0].settings.data.get('action'), 'wrong');
});

test('field errors keep existing help and restore ARIA attributes on change and destroy', t => {
    const h = setup(t, '<form method="post"><span id="mzui-form-error-1"></span><input name="unrelated"><div class="control"><input name="email" aria-describedby="email-help" aria-invalid="false"><div class="help-text" id="email-help">Existing help</div></div><div class="control"><input name="name"></div><button>Save</button></form>');
    h.submit(); h.success({result: 'fail', message: {email: 'Invalid email', name: 'Required'}});
    const email = h.form.find('[name="email"]')[0];
    const name = h.form.find('[name="name"]')[0];
    const errorId = email.getAttribute('aria-describedby').split(' ').find(id => id !== 'email-help');
    assert.ok(errorId);
    assert.notEqual(errorId, 'mzui-form-error-1');
    h.form.find('[name="unrelated"]').trigger('change');
    assert.equal(email.getAttribute('aria-invalid'), 'true');
    assert.equal(h.window.document.getElementById(errorId).textContent, 'Invalid email');
    assert.equal(h.$('#email-help').text(), 'Existing help');
    assert.equal(email.getAttribute('aria-invalid'), 'true');
    assert.equal(name.getAttribute('aria-invalid'), 'true');
    assert.notEqual(name.getAttribute('aria-describedby'), errorId);
    h.$(email).trigger('change');
    assert.equal(email.getAttribute('aria-describedby'), 'email-help');
    assert.equal(email.getAttribute('aria-invalid'), 'false');
    assert.equal(h.window.document.getElementById(errorId), null);
    assert.equal(name.getAttribute('aria-invalid'), 'true');
    h.form.ajaxform('destroy');
    assert.equal(name.hasAttribute('aria-invalid'), false);
    assert.equal(name.hasAttribute('aria-describedby'), false);
    assert.equal(h.form.find('.control-message').length, 0);
    assert.equal(h.$('#email-help').text(), 'Existing help');
});

test('repeated responses replace only generated errors and success clears them', t => {
    const h = setup(t, '<form method="post"><div class="control"><input name="first"><input name="last"><span class="help-text">Both names</span></div><button>Save</button></form>');
    h.submit(); h.success({result: 'fail', message: {first: 'First error', last: 'Last error'}});
    assert.equal(h.form.find('.control-message').length, 2);
    h.submit(); h.success({result: 'fail', message: {first: 'Updated error'}});
    assert.equal(h.form.find('.control-message').length, 1);
    assert.equal(h.form.find('[name="last"]').attr('aria-invalid'), undefined);
    h.submit(); h.success();
    assert.equal(h.form.find('.control-message').length, 0);
    assert.equal(h.form.find('.control').hasClass('has-error'), false);
    assert.equal(h.form.find('.help-text').text(), 'Both names');
});

test('host applications can localize timeout, network and response messages', t => {
    const h = setup(t, undefined, {messages: {timeout: '请求超时，请重试。', error: '网络不可用。', parsererror: '响应格式错误。'}});
    h.submit(); h.error('timeout');
    assert.equal(h.messages.at(-1).message, '请求超时，请重试。');
    h.submit(); h.error('error');
    assert.equal(h.messages.at(-1).message, '网络不可用。');
    h.submit(); h.success('{invalid');
    assert.equal(h.messages.at(-1).message, '响应格式错误。');
});

test('jQuery XMLHttpRequest sends GET query data and multipart POST files to a local server', async t => {
    const http = require('node:http');
    const received = [];
    const server = http.createServer(async (req, res) => {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        received.push({method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString()});
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({result: 'success'}));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}/form`;
    const dom = new JSDOM('<form action="/submit?existing=yes"><input name="q" value="中文 & ?"><input name="tag" value="one"><input name="tag" value="two"><button type="submit">Send</button></form>', {url, runScripts: 'outside-only'});
    t.after(() => dom.window.close());
    dom.window.eval(jquerySource);
    const $ = dom.window.jQuery;
    dom.window.CoreLib = $;
    $.messager = {success() {}, warning() {}, danger() {}};
    dom.window.eval(source);
    const form = $('form');
    async function submit(options) {
        const result = new Promise((resolve, reject) => {
            form.ajaxform({...options, timeout: 2000, onError(error, type) { reject(new Error(`${type}: ${error}`)); }, onComplete: resolve});
        });
        form.triggerHandler('submit');
        const completion = await result;
        assert.equal(completion.status, 'success');
    }
    await submit();
    assert.equal(received[0].method, 'GET');
    const query = new URL(received[0].url, url).searchParams;
    assert.equal(query.get('existing'), 'yes');
    assert.equal(query.get('q'), '中文 & ?');
    assert.deepEqual(query.getAll('tag'), ['one', 'two']);
    assert.equal(received[0].body, '');
    await submit({type: 'POST', onSubmit(data) { data.upload = new dom.window.File(['file payload'], 'note.txt', {type: 'text/plain'}); }});
    assert.equal(received[1].method, 'POST');
    assert.match(received[1].headers['content-type'], /^multipart\/form-data; boundary=/);
    assert.match(received[1].body, /name="upload"; filename="note.txt"/);
    assert.match(received[1].body, /Content-Type: text\/plain/);
    assert.match(received[1].body, /file payload/);
    assert.equal((received[1].body.match(/name="tag"/g) || []).length, 2);
    assert.equal(form.find('button').prop('disabled'), false);
});

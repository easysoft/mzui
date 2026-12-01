const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
for(const version of [3,4])test(`utilities and plugin lifecycle work with jQuery ${version}`,t=>{
 const dom=new JSDOM('<button id="button">Open</button>',{runScripts:'outside-only'});t.after(()=>dom.window.close());
 const w=dom.window;w.$=w.jQuery=version===4?require('jquery4/factory').jQueryFactory(w):require('jquery')(w);
 w.eval(fs.readFileSync('src/js/utils.js','utf8'));
 const $=w.$;assert.equal($.calValue(function(value){return value+1;},null,[4]),5);
 assert.equal($.TapName,'click');
 let created=0;function Plugin(element){created++;this.$=element;}Plugin.prototype.destroy=function(){this.$.removeData('mzui.example');};
 $.bindFn('example',Plugin);$('#button').example('destroy');assert.equal(created,0);
 $('#button').example();$('#button').example('destroy');$('#button').example('destroy');assert.equal(created,1);
});

test('classic collection checks stay bound to the installing jQuery instance after noConflict', t => {
    const dom = new JSDOM('<p>Content</p>', {runScripts: 'outside-only'});
    t.after(() => dom.window.close());
    const window = dom.window;
    const utils = fs.readFileSync('src/js/utils.js', 'utf8');
    const instances = [];
    for (const version of ['jquery', 'jquery4']) {
        window.eval(fs.readFileSync(require.resolve(version), 'utf8'));
        window.eval(utils);
        const $ = window.jQuery.noConflict(true);
        assert.equal(window.jQuery, undefined);
        assert.equal($.is$($('p')), true);
        assert.equal($.is$(window.document.querySelector('p')), false);
        instances.push($);
    }
    const [first, second] = instances;
    assert.equal(first.is$(second('p')), false);
    assert.equal(second.is$(first('p')), false);
});

test('classic Zepto builds recognize Zepto collections', t => {
    const dom = new JSDOM('<p>Content</p>', {runScripts: 'outside-only'});
    t.after(() => dom.window.close());
    const window = dom.window;
    window.eval(fs.readFileSync('assets/zepto/zepto.js', 'utf8'));
    window.eval(fs.readFileSync('src/js/utils.js', 'utf8'));
    assert.equal(window.Zepto.is$(window.Zepto('p')), true);
    assert.equal(window.Zepto.is$(window.document.querySelector('p')), false);
});

function loadFormat(t, version) {
    const {window} = new JSDOM('', {runScripts: 'outside-only'});
    t.after(() => window.close());
    window.jQuery = version === 4 ? require('jquery4/factory').jQueryFactory(window) : require('jquery')(window);
    window.eval(fs.readFileSync('src/js/utils.js', 'utf8'));
    return window.jQuery.format;
}

for (const version of [3, 4]) test(`format matches complete numeric indices with jQuery ${version}`, t => {
    const format = loadFormat(t, version);
    const values = Array.from({length: 12}, (_, i) => 'v' + i);
    const template = '{0} {1} {10} {11} {10} {12}';
    const expected = 'v0 v1 v10 v11 v10 {12}';
    assert.equal(format(template, ...values), expected);
    assert.equal(format(template, values), expected);
});

for (const version of [3, 4]) test(`format inserts dollar signs literally with jQuery ${version}`, t => {
    const format = loadFormat(t, version);
    const value = "$& / $$5 / $1 / $` / $'";
    assert.equal(format('<{0}> {0}', value), '<' + value + '> ' + value);
    assert.equal(format('Cost: {price}', {price: value}), 'Cost: ' + value);
    assert.equal(format('{0}:{1}', '{1}', '$&'), '$&:$&');
    assert.equal(format('A{x}', {x(match, capture, offset, input) {
        assert.deepEqual([match, capture, offset, input], ['{x}', '{x}', 1, 'A{x}']);
        return '$&';
    }}), 'A$&');
});

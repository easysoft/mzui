const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

function setup(t, version) {
    const {window} = new JSDOM('', {runScripts: 'outside-only'});
    t.after(() => window.close());
    window.jQuery = version === 4 ? require('jquery4/factory').jQueryFactory(window) : require('jquery')(window);
    for (const name of ['utils', 'color', 'skin']) {
        window.eval(fs.readFileSync('src/js/' + name + '.js', 'utf8'));
    }
    return window.jQuery;
}

for (const version of [3, 4]) test(`Skin reuses a named zero index with jQuery ${version}`, t => {
    const $ = setup(t, version);
    $.Skin.set('zero', 0);
    const direct = $('<span>').skin({skin: 0});
    const named = $('<span>').skin({skin: 'zero'});
    assert.equal(named[0].style.backgroundColor, direct[0].style.backgroundColor);
    assert.equal(named.data('mzui.skin').color.hexStr(), '#e05151');
});

for (const version of [3, 4]) test(`Skin preserves inline hex colors and numeric indices with jQuery ${version}`, t => {
    const $ = setup(t, version);
    const inline = $('<span>').skin({skin: 'accent:#345264'});
    assert.equal($.Skin.all.accent, '#345264');
    assert.equal(inline.data('mzui.skin').color.hexStr(), '#345264');
    assert.equal($('<span>').skin({skin: 'accent'})[0].style.backgroundColor, inline[0].style.backgroundColor);

    const numbered = $('<span>').skin({skin: 'team:12'});
    assert.equal($.Skin.all.team, 12);
    assert.equal(numbered[0].style.backgroundColor, $('<span>').skin({skin: 12})[0].style.backgroundColor);
});

for (const version of [3, 4]) {
    test(`Color rejects non-hex characters in both entry points with jQuery ${version}`, t => {
        const {Color} = setup(t, version);
        for (const input of ['#___', '#12[abc', '#12', '#ggg']) {
            assert.equal(Color.isColor(input), false, input);
            assert.throws(() => new Color(input), /Wrong hex string/, input);
        }
    });

    test(`Color parses whitespace-padded hex values accepted by validation with jQuery ${version}`, t => {
        const {Color} = setup(t, version);
        for (const [input, expected] of [[' #aBc ', '#aabbcc'], ['\t#A1b2C3\n', '#a1b2c3'], ['TRANSPARENT', 'transparent']]) {
            assert.equal(Color.isColor(input), true, input);
            assert.equal(new Color(input).toCssStr(), expected);
        }
    });
}

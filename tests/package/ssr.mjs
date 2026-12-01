import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
assert.equal(typeof globalThis.window, 'undefined');
assert.equal(typeof globalThis.document, 'undefined');
const expected = {mzui:['AjaxForm','Modal','ScrollObserver','Toast'], 'mzui/modal':['Modal'], 'mzui/toast':['Toast'], 'mzui/ajax-form':['AjaxForm'], 'mzui/scroll-observer':['ScrollObserver'], 'mzui/jquery':['default','install']};
for (const [specifier,names] of Object.entries(expected)) {
  for (const api of [await import(specifier),require(specifier)]) {
    assert.deepEqual(Object.keys(api).sort(), names.slice().sort(), specifier);
    for (const name of names) assert.equal(typeof api[name], 'function', specifier+':'+name);
  }
}
for (const specifier of ['mzui/css','mzui/css/full','mzui/css/icons','mzui/css/animations','mzui/less/forms.less','mzui/dist/fonts/zenicon.woff']) assert(fs.statSync(require.resolve(specifier)).size>0, specifier);
assert.throws(()=>require.resolve('jquery'), {code:'MODULE_NOT_FOUND'});
assert.equal(typeof globalThis.window, 'undefined');
console.log('SSR import/require, component subpaths, assets and optional peer: passed');

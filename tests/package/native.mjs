import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import * as esm from 'mzui';
const require = createRequire(import.meta.url);
const workspaceRequire = createRequire(process.argv[2]);
const {JSDOM} = workspaceRequire('jsdom');
for (const [format,api] of [['esm',esm],['cjs',require('mzui')]]) {
  const dom = new JSDOM('<button id="open">Open</button><dialog><input></dialog><main></main><form method="get"><input name="q" value="a & b"><button>Search</button></form><div id="list"></div>',{url:'https://example.test/',pretendToBeVisual:true});
  try {
    const document = dom.window.document;
    const dialog = document.querySelector('dialog');
    // jsdom has no dialog top layer; real browser focus/Escape checks remain separate.
    dialog.showModal = function(){this.open=true;};
    dialog.close = function(value=''){this.open=false;this.returnValue=value;this.dispatchEvent(new dom.window.Event('close'));};
    document.querySelector('#open').focus();
    const modal = new api.Modal(dialog,{initialFocus:'input'});
    assert.equal(modal.show(),true);
    assert.equal(document.activeElement,dialog.querySelector('input'));
    modal.hide('saved');
    assert.equal(document.activeElement.id,'open');
    modal.destroy();
    const toast = new api.Toast(document.querySelector('main'),{duration:0});
    const notice = toast.show('<b>literal</b>');
    assert.equal(notice.element.querySelector('b'),null);
    assert(notice.element.textContent.includes('<b>literal</b>'));
    toast.destroy();
    assert.equal(document.querySelector('[aria-live]'),null);
    let requested;
    const ajax = new api.AjaxForm(document.querySelector('form'),{fetch:async(url)=>{requested=url;return {ok:true,status:200,json:async()=>({saved:true})};}});
    assert.deepEqual((await ajax.submit()).data,{saved:true});
    assert.equal(new URL(requested).searchParams.get('q'),'a & b');
    ajax.destroy();
    const scroll = new api.ScrollObserver(document.querySelector('#list'));
    assert.equal(scroll.refresh().atStart,true);
    scroll.destroy();
    console.log(format+' native component lifecycle: passed');
  } finally {dom.window.close();}
}
assert.equal(typeof globalThis.window,'undefined');

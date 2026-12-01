import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {install} from 'mzui/jquery';
const require = createRequire(import.meta.url);
const workspaceRequire = createRequire(process.argv[2]);
const {JSDOM} = workspaceRequire('jsdom');
for (const [format,register] of [['esm',install],['cjs',require('mzui/jquery').install]]) {
  for (const dependency of ['jquery','jquery4']) {
    const dom = new JSDOM('<button id="open">Open</button><div id="dialog" class="modal hidden"><h2>Dialog</h2><button>Close</button></div><form method="post"><input name="q" value="hello"><button>Save</button></form>', {url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
    try {
      dom.window.eval(fs.readFileSync(workspaceRequire.resolve(dependency),'utf8'));
      const $ = dom.window.jQuery.noConflict(true);
      assert.equal($.fn.display,undefined);
      assert.equal(register($),$);
      assert.equal(register($),$);
      assert.equal(dom.window.jQuery,undefined);
      assert.equal(dom.window.$,undefined);
      assert.equal(Object.hasOwn(dom.window, 'CoreLib'), false);
      assert.equal($.is$($('form')),true);
      assert.equal($.is$(dom.window.document.querySelector('form')),false);
      await new Promise(resolve=>$(resolve));
      const display = new $.Display({display:'modal',target:'#dialog',element:$('#open'),animate:false,duration:0});
      display.show();
      assert.equal($('#dialog').attr('aria-modal'),'true');
      assert.equal($('#dialog').hasClass('in'),true);
      display.destroy();
      assert.equal($('#dialog').hasClass('hidden'),true);
      $.messager.success('<b>literal</b>',{autoHide:false,animate:false});
      assert.equal($('.messager b').length,0);
      assert($('.messager').text().includes('<b>literal</b>'));
      $.messager.destroy();
      let settings;
      $.ajax = options=>{settings=options;return {abort(){options.complete(null,'abort');}};};
      $('form').ajaxform().triggerHandler('submit');
      assert.equal(settings.async,true);
      assert.equal(settings.data.get('q'),'hello');
      $('form').ajaxform('destroy');
      $(dom.window).listenScroll('destroy');
      console.log(format+' adapter / jQuery '+$.fn.jquery+': passed');
    } finally {dom.window.close();}
  }
}
assert.equal(typeof globalThis.window,'undefined');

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

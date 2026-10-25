const test = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const dom = html => new JSDOM(html, {url:'https://example.test/app', pretendToBeVisual:true});
const tick = () => new Promise(resolve=>setTimeout(resolve,0));
const api = () => import('../src/native/index.mjs');
function dialogStub(dialog) {
  dialog.showModal = function() { this.open = true; };
  dialog.close = function(value='') {
    if (!this.open) return;
    this.open=false; this.returnValue=value;
    const view=this.ownerDocument.defaultView;
    view.setTimeout(()=>this.dispatchEvent(new view.Event('close')),0);
  };
}
test('native entry imports without a browser or jQuery', () => {
  execFileSync(process.execPath,['--input-type=module','-e',`delete globalThis.window; delete globalThis.document; const api = await import('./src/native/index.mjs'); if (Object.keys(api).sort().join(',') !== 'AjaxForm,Modal,ScrollObserver,Toast') throw new Error('Unexpected exports');`],{cwd:path.resolve(__dirname,'..')});
});
test('Modal uses dialog lifecycle and restores the trigger after dismissal', async()=>{
  const {Modal}=await api(); const {window}=dom('<button id="trigger">Open</button><dialog><h2>Details</h2><input id="inside"><button data-mzui-dismiss>Close</button></dialog>');
  const dialog=window.document.querySelector('dialog');dialogStub(dialog);
  window.document.querySelector('#trigger').focus();
  const modal=new Modal(dialog,{initialFocus:'#inside'}); assert.equal(modal.show(),true);
  assert.equal(dialog.open,true);assert.equal(window.document.activeElement.id,'inside');
  dialog.querySelector('button').click();assert.equal(dialog.open,false);assert.equal(window.document.activeElement.id,'trigger');
  modal.show();
  // jsdom does not implement the browser's default Escape/cancel action.
  if (dialog.dispatchEvent(new window.Event('cancel',{cancelable:true}))) dialog.close();
  assert.equal(dialog.open,false);
  await tick();
  modal.destroy();modal.destroy();assert.throws(()=>modal.show(),/destroyed/);
  window.close();
});
test('Modal does not open after destruction from its cancelable show event',async()=>{
  const {Modal}=await api();const {window}=dom('<dialog><button>Close</button></dialog>');
  const dialog=window.document.querySelector('dialog');dialogStub(dialog);
  const modal=new Modal(dialog);let shown=0;
  dialog.addEventListener('mzui:show',()=>modal.destroy());
  dialog.addEventListener('mzui:shown',()=>shown++);
  assert.equal(modal.show(),false);assert.equal(dialog.open,false);assert.equal(shown,0);
  window.close();
});
test('Modal show and hide reject reentrant transitions without duplicate events',async()=>{
  const {Modal}=await api();const {window}=dom('<dialog><button>Close</button></dialog>');
  const dialog=window.document.querySelector('dialog');dialogStub(dialog);
  const modal=new Modal(dialog);let showCount=0,hideCount=0,shown=0,hidden=0,nestedShow,nestedHide;
  dialog.addEventListener('mzui:show',()=>{if(++showCount===1) nestedShow=modal.show();});
  dialog.addEventListener('mzui:hide',()=>{if(++hideCount===1) nestedHide=modal.hide();});
  dialog.addEventListener('mzui:shown',()=>shown++);dialog.addEventListener('mzui:hidden',()=>hidden++);
  assert.equal(modal.show(),true);assert.equal(nestedShow,false);assert.equal(showCount,1);assert.equal(shown,1);
  assert.equal(modal.hide(),true);assert.equal(nestedHide,false);await tick();
  assert.equal(hideCount,1);assert.equal(hidden,1);modal.destroy();window.close();
});
test('Modal closes the previous lifecycle before reopening ahead of a queued native close',async()=>{
  const {Modal}=await api();const {window}=dom('<button id="trigger">Open</button><dialog><button>Close</button></dialog>');
  const dialog=window.document.querySelector('dialog');dialogStub(dialog);window.document.querySelector('#trigger').focus();
  const modal=new Modal(dialog);const hidden=[];
  dialog.addEventListener('mzui:hidden',event=>hidden.push(event.detail.returnValue));
  modal.show();dialog.close('first');assert.equal(modal.show(),true);
  assert.deepEqual(hidden,['first']);await tick();
  assert.equal(dialog.open,true);assert.deepEqual(hidden,['first']);
  modal.hide('second');await tick();assert.deepEqual(hidden,['first','second']);modal.destroy();window.close();
});
test('Modal does not replace a newer focus choice when native close arrives later',async()=>{
  const {Modal}=await api();const {window}=dom('<button id="trigger">Open</button><button id="next">Next task</button><dialog><input></dialog>');
  const dialog=window.document.querySelector('dialog');dialogStub(dialog);window.document.querySelector('#trigger').focus();
  const modal=new Modal(dialog);modal.show();dialog.close();window.document.querySelector('#next').focus();await tick();
  assert.equal(window.document.activeElement.id,'next');modal.destroy();window.close();
});
test('Modal Escape honors both component and native cancellation and emits hidden once',async()=>{
  const {Modal}=await api();const {window}=dom('<dialog><button>Close</button></dialog>');
  const dialog=window.document.querySelector('dialog');dialogStub(dialog);const modal=new Modal(dialog);let hidden=0;
  dialog.addEventListener('mzui:hidden',()=>hidden++);
  const escape=()=>{if(dialog.dispatchEvent(new window.Event('cancel',{cancelable:true}))) dialog.close();};
  const cancel=event=>event.preventDefault();modal.show();dialog.addEventListener('mzui:hide',cancel);
  escape();await tick();assert.equal(dialog.open,true);assert.equal(hidden,0);
  dialog.removeEventListener('mzui:hide',cancel);dialog.addEventListener('cancel',cancel);
  escape();await tick();assert.equal(dialog.open,true);assert.equal(hidden,0);
  dialog.removeEventListener('cancel',cancel);escape();await tick();assert.equal(dialog.open,false);assert.equal(hidden,1);
  modal.destroy();window.close();
});
test('Toast renders text, owns independent timers and removes its live region', async()=>{
  const {Toast}=await api();const {window}=dom('<main></main>');
  const toast=new Toast(window.document.querySelector('main'),{duration:0});
  const one=toast.show('<img src=x onerror=alert(1)>');const two=toast.show('second');
  assert.equal(one.element.querySelector('img'),null);assert.match(one.element.textContent,/<img/);
  assert.equal(toast.region.getAttribute('aria-live'),'polite');
  one.dismiss();assert.ok(two.element.isConnected);toast.clear();assert.equal(toast.region.children.length,0);
  toast.show('timed',{duration:5});await new Promise(r=>setTimeout(r,15));assert.equal(toast.region.children.length,0);
  toast.destroy();toast.destroy();assert.equal(window.document.querySelector('[aria-live]'),null);window.close();
});
test('AjaxForm preserves GET multivalues, special names and the submitter', async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form action="/search?existing=1" method="get"><input name="tag" value="a"><input name="tag" value="b"><input name="hasOwnProperty" value="safe"><button name="intent" value="search">Search</button></form>');
  const form=window.document.querySelector('form');let call;
  const ajax=new AjaxForm(form,{fetch:async(url,options)=>{call={url,options};return {ok:true,status:200,json:async()=>({ok:true})}}});
  let success=0;form.addEventListener('mzui:success',()=>success++);
  await ajax.submit(form.querySelector('button'));const url=new URL(call.url);
  assert.deepEqual(url.searchParams.getAll('tag'),['a','b']);assert.equal(url.searchParams.get('hasOwnProperty'),'safe');assert.equal(url.searchParams.get('intent'),'search');assert.equal(url.searchParams.get('existing'),'1');
  assert.equal(call.options.body,undefined);assert.equal(success,1);assert.equal(form.hasAttribute('aria-busy'),false);ajax.destroy();window.close();
});
test('AjaxForm deduplicates pending submits and restores existing disabled/busy states', async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form method="post" aria-busy="false"><input name="tag" value="a"><button>Send</button><button disabled>Unavailable</button></form>');
  const form=window.document.querySelector('form');let resolve,calls=0;const ajax=new AjaxForm(form,{fetch:()=>{calls++;return new Promise(r=>{resolve=r})}});
  const first=ajax.submit();const second=ajax.submit();assert.equal(first,second);await tick();assert.equal(calls,1);assert.equal(form.querySelector('button').disabled,true);
  resolve({ok:true,status:204});await first;assert.equal(form.querySelector('button').disabled,false);assert.equal(form.querySelectorAll('button')[1].disabled,true);assert.equal(form.getAttribute('aria-busy'),'false');
  ajax.destroy();window.close();
});
test('AjaxForm cancellation, abort, timeout and destroy do not leave locked controls',async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form method="post"><button>Send</button></form>');const form=window.document.querySelector('form');let calls=0;const ajax=new AjaxForm(form,{timeout:10,fetch:()=>{calls++;return new Promise(()=>{})}});
  const cancel=e=>e.preventDefault();form.addEventListener('mzui:submit',cancel);assert.equal(await ajax.submit(),null);assert.equal(calls,0);form.removeEventListener('mzui:submit',cancel);
  const timed=ajax.submit();await assert.rejects(timed,e=>e.name==='TimeoutError');assert.equal(form.querySelector('button').disabled,false);
  const aborted=ajax.submit();await tick();ajax.abort();await assert.rejects(aborted,e=>e.name==='AbortError');assert.equal(form.hasAttribute('aria-busy'),false);
  let lateEvents=0;form.addEventListener('mzui:error',()=>lateEvents++);const destroyed=ajax.submit();await tick();ajax.destroy();assert.equal(form.querySelector('button').disabled,false);await assert.rejects(destroyed,e=>e.name==='AbortError');assert.equal(lateEvents,0);window.close();
});
test('AjaxForm rejects HTTP and JSON failures once, without retrying writes',async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form method="post"><button>Send</button></form>');const form=window.document.querySelector('form');let calls=0,completed=0;
  form.addEventListener('mzui:complete',()=>completed++);const ajax=new AjaxForm(form,{fetch:async()=>{calls++;return {ok:false,status:503}}});
  await assert.rejects(ajax.submit(),e=>e.status===503);assert.equal(calls,1);assert.equal(completed,1);assert.equal(form.querySelector('button').disabled,false);ajax.destroy();
  const invalid=new AjaxForm(form,{fetch:async()=>({ok:true,status:200,json:async()=>{throw new SyntaxError('invalid JSON')}})});await assert.rejects(invalid.submit(),SyntaxError);invalid.destroy();window.close();
});
test('ScrollObserver reports window and element bottom correctly and cancels work on destroy',async()=>{
  const {ScrollObserver}=await api();const {window}=dom('<div id="list"></div>');const element=window.document.querySelector('#list');
  Object.defineProperties(element,{scrollHeight:{value:500,configurable:true},clientHeight:{value:200,configurable:true},scrollTop:{value:300,writable:true}});
  let calls=0;const observer=new ScrollObserver(element,{onChange:()=>calls++});assert.equal(observer.refresh().atEnd,true);element.scrollTop=0;assert.equal(observer.refresh().atStart,true);
  element.dispatchEvent(new window.Event('scroll'));const count=calls;observer.destroy();await new Promise(r=>setTimeout(r,25));assert.equal(calls,count);
  const root=window.document.documentElement;Object.defineProperties(root,{scrollHeight:{value:1000},clientHeight:{value:400},scrollTop:{value:600,writable:true}});
  Object.defineProperty(window,'innerHeight',{value:400});const page=new ScrollObserver(window);assert.equal(page.refresh().atEnd,true);page.destroy();window.close();
});
for(const mode of ['window callback','document event']) test(`ScrollObserver stops unchanged ${mode} feedback while preserving real geometry changes`,async()=>{
  const {ScrollObserver}=await api();const {window}=dom('<output></output><main></main>');const root=window.document.documentElement;
  Object.defineProperties(root,{scrollHeight:{value:500,writable:true},clientHeight:{value:200,writable:true},scrollTop:{value:0,writable:true}});
  let nextFrame=0;const frames=new Map();window.requestAnimationFrame=callback=>{frames.set(++nextFrame,callback);return nextFrame;};window.cancelAnimationFrame=id=>frames.delete(id);
  const flushFrames=async()=>{for(let i=0;i<4;i++){await Promise.resolve();const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback();}await Promise.resolve();};
  const target=mode==='window callback'?window:window.document;const states=[];
  const update=state=>{states.push({...state});window.document.querySelector('output').textContent=`${state.scrollTop}/${state.scrollHeight}`;};
  if(mode==='document event') target.addEventListener('mzui:scroll',event=>update(event.detail));
  const observer=new ScrollObserver(target,mode==='window callback'?{onChange:update}:{});
  try {
    assert.equal(states.length,1);await flushFrames();assert.equal(states.length,1);assert.equal(frames.size,0);
    assert.deepEqual(observer.refresh(),states[0]);assert.equal(states.length,1);
    root.scrollTop=100;window.dispatchEvent(new window.Event('scroll'));await flushFrames();
    assert.ok(states.some(state=>state.direction==='down'));assert.ok(states.length<=3);assert.equal(frames.size,0);
    let count=states.length;root.clientHeight=400;window.dispatchEvent(new window.Event('resize'));await flushFrames();
    assert.equal(states.length,count+1);assert.equal(states.at(-1).atEnd,true);assert.equal(states.at(-1).clientHeight,400);
    count=states.length;root.scrollHeight=900;window.document.querySelector('main').append(window.document.createElement('article'));await flushFrames();
    assert.equal(states.length,count+1);assert.equal(states.at(-1).atEnd,false);assert.equal(states.at(-1).scrollHeight,900);assert.equal(frames.size,0);
    window.dispatchEvent(new window.Event('scroll'));assert.equal(frames.size,1);count=states.length;observer.destroy();
    window.document.querySelector('output').textContent='after destroy';window.dispatchEvent(new window.Event('resize'));await flushFrames();
    assert.equal(frames.size,0);assert.equal(states.length,count);assert.deepEqual(observer.refresh(),states.at(-1));
  } finally {observer.destroy();window.close();}
});
test('Toast expiry never closes another message',async t=>{
  const {Toast}=await api();const {window}=dom('<main></main>');
  t.mock.timers.enable({apis:['setTimeout']});
  const toast=new Toast(window.document.querySelector('main'),{duration:1000});
  const first=toast.show('first');t.mock.timers.tick(500);const second=toast.show('second');
  t.mock.timers.tick(500);assert.equal(first.element.isConnected,false);assert.equal(second.element.isConnected,true);
  t.mock.timers.tick(500);assert.equal(second.element.isConnected,false);toast.destroy();window.close();
});
test('AjaxForm posts files unchanged and allows cancelable data preparation',async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form method="post"><input name="tag" value="a"><input name="tag" value="b"><button name="action" value="save">Save</button></form>');
  const form=window.document.querySelector('form');const file=new window.File(['contents'],'example.txt',{type:'text/plain'});let body;
  form.addEventListener('mzui:submit',e=>e.detail.formData.append('attachment',file));
  const ajax=new AjaxForm(form,{fetch:async(url,options)=>{body=options.body;return {ok:true,status:204}}});
  await ajax.submit(form.querySelector('button'));assert.ok(body instanceof window.FormData);assert.deepEqual(body.getAll('tag'),['a','b']);assert.equal(body.get('attachment'),file);assert.equal(body.get('action'),'save');ajax.destroy();window.close();
});
test('AjaxForm ignores a late successful response after destroy',async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form method="post"><button>Save</button></form>');const form=window.document.querySelector('form');let resolve,success=0,complete=0;
  form.addEventListener('mzui:success',()=>success++);form.addEventListener('mzui:complete',()=>complete++);
  const ajax=new AjaxForm(form,{fetch:()=>new Promise(r=>{resolve=r})});const request=ajax.submit();await tick();ajax.destroy();await assert.rejects(request,e=>e.name==='AbortError');
  resolve({ok:true,status:200,json:async()=>({saved:true})});await tick();assert.equal(success,0);assert.equal(complete,0);assert.equal(form.querySelector('button').disabled,false);window.close();
});
test('AjaxForm validates native constraints and honors submitter overrides',async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form method="post"><input required name="name"><button formnovalidate formaction="/draft" formmethod="get">Draft</button></form>');const form=window.document.querySelector('form');let call;
  const ajax=new AjaxForm(form,{fetch:async(url,init)=>{call={url,init};return {ok:true,status:204}}});assert.equal(await ajax.submit(),null);assert.equal(call,undefined);
  await ajax.submit(form.querySelector('button'));assert.equal(new URL(call.url).pathname,'/draft');assert.equal(call.init.method,'GET');ajax.destroy();window.close();
});
for (const action of ['abort','destroy']) test(`AjaxForm rejects ${action} after its response settles but before the await resumes`,async()=>{
  const {AjaxForm}=await api();const {window}=dom('<form method="post" aria-busy="false"><button>Send</button></form>');
  const form=window.document.querySelector('form');const button=form.querySelector('button');const events=[];
  for(const name of ['success','error','complete']) form.addEventListener(`mzui:${name}`,event=>events.push({name,detail:event.detail}));
  const ajax=new AjaxForm(form,{fetch:async()=>({ok:true,status:200,json(){
    const data=Promise.resolve({ok:true});data.then(()=>queueMicrotask(()=>ajax[action]()));return data;
  }})});
  try {
    await assert.rejects(ajax.submit(),error=>error.name==='AbortError');
    assert.equal(button.disabled,false);assert.equal(form.getAttribute('aria-busy'),'false');
    assert.deepEqual(events.map(event=>event.name),action==='abort'?['error','complete']:[]);
    if(action==='abort') {assert.equal(events[1].detail.result,null);assert.equal(events[1].detail.error.name,'AbortError');}
  } finally {ajax.destroy();window.close();}
});
test('AjaxForm keeps validation and form metadata independent of named controls',async()=>{
  const {AjaxForm}=await api();
  const names=['method','action','noValidate','reportValidity','elements','getAttribute','hasAttribute','setAttribute','removeAttribute'];
  const {window}=dom(`<form method="post" action="/save" aria-busy="false"><input required name="title">${names.map(name=>`<input name="${name}" value="field-${name}">`).join('')}<button name="intent" value="draft" formnovalidate formaction="/draft" formmethod="get">Draft</button><button disabled>Unavailable</button></form>`);
  const form=window.document.querySelector('form');const title=form.querySelector('[name="title"]');const buttons=form.querySelectorAll('button');const calls=[];
  // jsdom omits the browser's named-property shadowing of HTMLFormElement built-ins.
  for(const name of names) Object.defineProperty(form,name,{value:form.querySelector(`[name="${name}"]`),configurable:true});
  const ajax=new AjaxForm(form,{fetch:async(url,init)=>{assert.equal(buttons[0].disabled,true);calls.push({url:new URL(url),init});return {ok:true,status:204};}});
  try {
    assert.equal(await ajax.submit(),null);assert.equal(calls.length,0);
    await ajax.submit(buttons[0]);assert.equal(calls[0].url.pathname,'/draft');assert.equal(calls[0].init.method,'GET');assert.equal(calls[0].url.searchParams.get('intent'),'draft');
    for(const name of names) assert.equal(calls[0].url.searchParams.get(name),`field-${name}`);
    title.value='Ready';await ajax.submit();assert.equal(calls[1].url.pathname,'/save');assert.equal(calls[1].init.method,'POST');
    for(const name of names) assert.equal(calls[1].init.body.get(name),`field-${name}`);
    assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,true);
    assert.equal(window.Element.prototype.getAttribute.call(form,'aria-busy'),'false');
  } finally {ajax.destroy();window.close();}
});

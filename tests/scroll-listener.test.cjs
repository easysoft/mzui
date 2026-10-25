const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
async function setup(t){const dom=new JSDOM('<main id="scroll"><div>Content</div></main>',{runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());const w=dom.window;w.$=w.jQuery=(process.env.MZUI_TEST_JQUERY==='jquery4'?require('jquery4/factory').jQueryFactory:require('jquery'))(w);for(const name of ['utils','scroll-listener'])w.eval(fs.readFileSync(`src/js/${name}.js`,'utf8'));await new Promise(r=>w.$(r));return {w,$:w.$};}
function dimension(element,name,value){Object.defineProperty(element,name,{value,configurable:true});}
function scheduledWork(w){let id=0;const timers=new Map(),frames=new Map();w.setTimeout=callback=>{timers.set(++id,callback);return id;};w.clearTimeout=id=>timers.delete(id);w.requestAnimationFrame=callback=>{frames.set(++id,callback);return id;};w.cancelAnimationFrame=id=>frames.delete(id);return {pending:()=>timers.size+frames.size,flush:async()=>{for(let i=0;i<4;i++){await Promise.resolve();const pendingTimers=[...timers.values()];timers.clear();for(const callback of pendingTimers)callback();const pendingFrames=[...frames.values()];frames.clear();for(const callback of pendingFrames)callback();}await Promise.resolve();}};}
test('window scrolling uses the document root and refreshes after content changes',async t=>{const {w,$}=await setup(t);dimension(w.document,'scrollingElement',w.document.documentElement);dimension(w.document.documentElement,'scrollHeight',1200);dimension(w,'innerHeight',600);dimension(w,'pageYOffset',600);const instance=$(w).data('mzui.scrollListener');instance.onScroll();assert.equal($('body').hasClass('scroll-over'),true);dimension(w.document.documentElement,'scrollHeight',1800);instance.refresh();assert.equal($('body').hasClass('scroll-over'),false);assert.equal($('body').hasClass('can-scroll'),true);});
test('element scrolling observes direction threshold, bottom rounding and zero-scroll content',async t=>{const {w,$}=await setup(t);const el=$('#scroll')[0];dimension(el,'clientHeight',200);dimension(el,'scrollHeight',400);$('#scroll').listenScroll({minDelta:20});const instance=$('#scroll').data('mzui.scrollListener');el.scrollTop=199.5;instance.onScroll();assert.equal($('#scroll').hasClass('scroll-over'),true);assert.equal(instance.scrollDirection,'down');el.scrollTop=195;instance.onScroll();assert.equal(instance.scrollDirection,'down');el.scrollTop=170;instance.onScroll();assert.equal(instance.scrollDirection,'up');dimension(el,'scrollHeight',200);el.scrollTop=0;instance.refresh();assert.equal($('#scroll').hasClass('can-scroll'),false);});
test('destroy removes only owned listeners and cancels scheduled updates',async t=>{const {w,$}=await setup(t);let calls=0,external=0;$('#scroll').on('scroll.external',()=>external++).listenScroll({listenScroll(){calls++;},handleInterval:1});const el=$('#scroll')[0];el.dispatchEvent(new w.Event('scroll'));$('#scroll').listenScroll('destroy');const before=calls;await new Promise(r=>setTimeout(r,40));el.dispatchEvent(new w.Event('scroll'));assert.equal(calls,before);assert.equal(external,2);assert.equal($('#scroll').data('mzui.scrollListener'),undefined);$('#scroll').listenScroll('destroy');assert.equal($('#scroll').data('mzui.scrollListener'),undefined);});
for(const mode of ['callback','event']) test(`unchanged geometry stops ${mode} text feedback while manual refresh still notifies`,async t=>{
    const {w,$}=await setup(t);$(w).listenScroll('destroy');const work=scheduledWork(w);const el=$('#scroll')[0];
    const output=w.document.createElement('output');el.append(output);dimension(el,'clientHeight',200);dimension(el,'scrollHeight',400);
    let calls=0;const update=(inScroll,direction,scrollTop)=>{calls++;output.textContent=String(scrollTop);};
    if(mode==='event') $('#scroll').on('listenScroll.feedback',(event,...args)=>update(...args));
    $('#scroll').listenScroll({listenScroll:mode==='callback'?update:undefined});const instance=$('#scroll').data('mzui.scrollListener');
    assert.equal(calls,1);await work.flush();assert.equal(calls,1);assert.equal(work.pending(),0);
    instance.onScroll();assert.equal(calls,2);await work.flush();assert.equal(calls,2);assert.equal(work.pending(),0);
    el.scrollTop=100;el.dispatchEvent(new w.Event('scroll'));await work.flush();assert.equal(calls,3);assert.equal(instance.scrollDirection,'down');
    dimension(el,'clientHeight',300);w.dispatchEvent(new w.Event('resize'));await work.flush();assert.equal(calls,4);assert.equal($('#scroll').hasClass('scroll-over'),true);
    dimension(el,'scrollHeight',600);el.append(w.document.createElement('article'));await work.flush();assert.equal(calls,5);assert.equal($('#scroll').hasClass('scroll-over'),false);assert.equal(work.pending(),0);
    instance.refresh();assert.equal(calls,6);await work.flush();assert.equal(calls,6);instance.destroy();
});
test('captured loads refresh overflow for later children and the listener is removed on destroy',async t=>{
    const {w,$}=await setup(t);$(w).listenScroll('destroy');const work=scheduledWork(w);const el=$('#scroll')[0];const image=w.document.createElement('img');el.append(image);
    dimension(el,'clientHeight',200);dimension(el,'scrollHeight',200);const observed=[];w.ResizeObserver=class {observe(element){observed.push(element);}disconnect(){}};
    const added=[],removed=[];const add=el.addEventListener.bind(el),remove=el.removeEventListener.bind(el);
    el.addEventListener=(...args)=>{added.push(args);add(...args);};el.removeEventListener=(...args)=>{removed.push(args);remove(...args);};
    let calls=0;$('#scroll').listenScroll({listenScroll(){calls++;}});const instance=$('#scroll').data('mzui.scrollListener');assert.equal(calls,1);assert.equal(observed.includes(image),false);
    dimension(el,'scrollHeight',600);image.dispatchEvent(new w.Event('load'));await work.flush();assert.equal(calls,2);assert.equal($('#scroll').hasClass('can-scroll'),true);assert.equal($('#scroll').hasClass('scroll-over'),false);
    const load=added.find(args=>args[0]==='load');assert.ok(load);assert.equal(load[2],true);instance.destroy();assert.ok(removed.some(args=>args[0]==='load'&&args[1]===load[1]&&args[2]===true));
    dimension(el,'scrollHeight',900);image.dispatchEvent(new w.Event('load'));await work.flush();assert.equal(calls,2);assert.equal(work.pending(),0);
});

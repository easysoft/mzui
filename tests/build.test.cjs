const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');

test('build validates missing modules instead of silently shipping incomplete bundles',async()=>{
  const {resolveSources}=await import('../scripts/build.mjs');
  assert.throws(()=>resolveSources({lib:{}},['missing']),/Unknown module/);
  assert.throws(()=>resolveSources({lib:{a:{dpds:['b']},b:{dpds:['a']}}},['a']),/Circular/);
  assert.throws(()=>resolveSources({lib:{missing:{src:'not-present.js'}}},['missing']),/Missing source/);
});

test('standard build is reproducible, includes dependencies and keeps output isolated',async(t)=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'mzui-build-test-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  const run=()=>spawnSync(process.execPath,['scripts/build.mjs','--outdir',directory],{encoding:'utf8'});
  let result=run(); assert.equal(result.status,0,result.stdout+result.stderr);
  const names=['css/mzui.css','css/mzui.min.css','js/mzui.js','js/mzui.min.js','js/mzui.min.js.map','lib/jquery/jquery.min.js','fonts/zenicon.woff'];
  const before=await Promise.all(names.map(n=>fs.readFile(path.join(directory,n))));
  assert.match(before[0].toString(),/\.btn/);assert.match(before[2].toString(),/MZUI/);
  assert.equal(JSON.parse(before[4]).version,3);
  result=run(); assert.equal(result.status,0,result.stdout+result.stderr);
  const after=await Promise.all(names.map(n=>fs.readFile(path.join(directory,n))));
  after.forEach((value,index)=>assert.deepEqual(value,before[index],names[index]));
});

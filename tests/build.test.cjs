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
  const root=path.resolve(__dirname,'..');
  const first=path.join(directory,'first'),second=path.join(directory,'nested','release','second');
  const run=(outdir,cwd)=>spawnSync(process.execPath,[path.join(root,'scripts/build.mjs'),'--outdir',outdir],{encoding:'utf8',cwd});
  let result=run(first,root); assert.equal(result.status,0,result.stdout+result.stderr);
  const names=['css/mzui.css','css/mzui.min.css','js/mzui.js','js/mzui.min.js','js/mzui.min.js.map','lib/jquery/jquery.min.js','fonts/zenicon.woff'];
  for(const name of ['core','icons','animations'])names.push(`css/mzui.${name}.css`,`css/mzui.${name}.min.css`);
  const native=(await fs.readdir(path.join(root,'src/native'))).filter(name=>name.endsWith('.mjs'));
  for(const format of ['esm','cjs']) {
    const extension=format==='esm'?'mjs':'cjs';
    for(const name of [...native.filter(name=>format==='esm'||name!=='events.mjs').map(name=>name.slice(0,-4)),'jquery']) {
      names.push(`${format}/${name}.${extension}`,`${format}/${name}.${extension}.map`);
    }
  }
  const before=await Promise.all(names.map(n=>fs.readFile(path.join(first,n))));
  assert.match(before[0].toString(),/\.btn/);assert.match(before[2].toString(),/MZUI/);
  assert.equal(JSON.parse(before[4]).version,3);
  result=run(second,directory); assert.equal(result.status,0,result.stdout+result.stderr);
  const after=await Promise.all(names.map(n=>fs.readFile(path.join(second,n))));
  const different=names.filter((name,index)=>!before[index].equals(after[index]));
  assert.deepEqual(different,[],'Build artifacts must not depend on output directory depth or working directory');
  for(let index=0;index<names.length;index++) {
    if(!/^(esm|cjs)\/.+\.map$/.test(names[index])||names[index].includes('/jquery.'))continue;
    const map=JSON.parse(before[index]);
    assert.equal(map.version,3,names[index]);
    assert.equal(map.sourceRoot,'mzui:///',names[index]);
    assert.ok(map.mappings.length>0,names[index]);
    assert.equal(map.sources.length,map.sourcesContent.length,names[index]);
    for(let source=0;source<map.sources.length;source++) {
      assert.match(map.sources[source],/^src\/native\/[^/]+\.mjs$/,names[index]);
      assert.equal(map.sourcesContent[source],await fs.readFile(path.join(root,map.sources[source]),'utf8'),names[index]);
    }
  }
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {spawnSync}=require('node:child_process');

test('build validates missing modules instead of silently shipping incomplete bundles',async()=>{
  const {resolveSources}=await import('../scripts/build.mjs');
  assert.throws(()=>resolveSources({lib:{}},['missing']),/Unknown module/);
  assert.throws(()=>resolveSources({lib:{a:{dpds:['b']},b:{dpds:['a']}}},['a']),/Circular/);
  assert.throws(()=>resolveSources({lib:{missing:{src:'not-present.js'}}},['missing']),/Missing source/);
});

test('bundle planning resolves shared prerequisites once and reports invalid branches before emission', async () => {
  const {planBundles} = await import('../scripts/build-manifest.mjs');
  const config = {
    lib: {plugin: {src: 'utils.js'}},
    builds: {base: {includes: ['plugin']}, left: {bundles: ['base']}, right: {bundles: ['base']}}
  };
  assert.deepEqual(planBundles(config, ['left', 'right', 'plugin']).map(bundle => bundle.key), ['base', 'plugin']);
  config.builds.right.bundles = ['left', 'absent'];
  assert.throws(() => planBundles(config, ['right']), /Unknown build: absent/);
  config.builds.left.bundles = ['right'];
  assert.throws(() => planBundles(config, ['right']), /Circular bundle dependency: right -> left -> right/);
});

test('standard variants share component order while custom build overrides remain independent', async () => {
  const {planBundles, resolveSources} = await import('../scripts/build-manifest.mjs');
  const config = JSON.parse(await fs.readFile(path.join(__dirname, '../mzui.json'), 'utf8'));
  const standard = resolveSources(config, config.builds.standard.includes);
  const withJquery = resolveSources(config, config.builds['dist-jquery'].includes);
  const vendors = resolveSources(config, ['jquery', 'jquery.touch']);
  assert.deepEqual(withJquery, {...standard, js: [...vendors.js, ...standard.js]});
  const custom = resolveSources(config, config.builds.custom.includes, {noZepto: true});
  for (const type of Object.keys(standard)) {
    assert.deepEqual(custom[type].filter(file => standard[type].includes(file)), standard[type]);
  }
  assert(!custom.js.some(file => file.startsWith('assets/zepto/')));
  config.builds.standard = {includes: ['utils.js']};
  const [replaced, independent] = planBundles(config, ['standard', 'dist-jquery']);
  assert.deepEqual(replaced.sources.js, ['src/js/utils.js']);
  assert.deepEqual(independent.sources, withJquery);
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
  const cjsEntries = Object.values(require('../package.json').exports)
    .filter(entry => typeof entry.require === 'string')
    .map(entry => path.basename(entry.require));
  for (const [format, files] of [['esm', [...native, 'jquery.mjs']], ['cjs', [...cjsEntries, 'jquery.cjs']]]) {
    for (const file of files) names.push(`${format}/${file}`, `${format}/${file}.map`);
  }
  const cjsRoot = require(path.join(first, 'cjs/index.cjs'));
  for (const file of cjsEntries.filter(file => file !== 'index.cjs')) {
    const component = require(path.join(first, 'cjs', file));
    for (const [name, constructor] of Object.entries(component)) {
      assert.equal(cjsRoot[name], constructor, `CJS root and ${file} must share ${name}`);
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

test('default builds refresh root doc assets while explicit CLI and API output stays isolated',async(t)=>{
  const root=path.resolve(__dirname,'..');
  const fixture=await fs.mkdtemp(path.join(os.tmpdir(),'mzui-doc-build-test-'));
  t.after(()=>fs.rm(fixture,{recursive:true,force:true}));
  for(const name of ['src','assets','package.json','mzui.json'])await fs.cp(path.join(root,name),path.join(fixture,name),{recursive:true});
  await fs.cp(path.join(root,'scripts'), path.join(fixture,'scripts'), {recursive:true});
  await fs.symlink(path.join(root,'node_modules'),path.join(fixture,'node_modules'),'dir');
  await fs.mkdir(path.join(fixture,'doc/css'),{recursive:true});
  await fs.mkdir(path.join(fixture,'doc/js'),{recursive:true});
  await fs.mkdir(path.join(fixture,'dist'),{recursive:true});
  await fs.writeFile(path.join(fixture,'index.html'),'user index');
  await fs.writeFile(path.join(fixture,'dist/user-file.txt'),'user dist asset');
  await fs.writeFile(path.join(fixture,'doc/css/doc.css'),'stale CSS');
  await fs.writeFile(path.join(fixture,'doc/js/doc.js'),'stale JS');
  const run=(...args)=>spawnSync(process.execPath,['scripts/build.mjs','all',...args],{cwd:fixture,encoding:'utf8'});
  let result=run();assert.equal(result.status,0,result.stdout+result.stderr);
  await t.test('the default classic script and installer register the same public jQuery surface', async () => {
    const {JSDOM} = require('jsdom');
    const script = await fs.readFile(path.join(fixture, 'dist/js/mzui.js'), 'utf8');
    const {install} = require(path.join(fixture, 'dist/cjs/jquery.cjs'));
    function registeredNames(register) {
      const {window} = new JSDOM('', {runScripts: 'outside-only'});
      try {
        const jquery = require('jquery')(window);
        register(window, jquery);
        return {plugins: Object.keys(jquery.fn).sort(), statics: Object.keys(jquery).sort()};
      } finally {
        window.close();
      }
    }
    assert.deepEqual(registeredNames((window, jquery) => install(jquery)),
      registeredNames(window => window.eval(script)));
  });
  const names=['css/doc.css','css/doc.min.css','js/doc.js','js/doc.min.js','js/doc.min.js.map'];
  const expected=await Promise.all(names.map(name=>fs.readFile(path.join(fixture,'doc',name))));
  assert.match(expected[0].toString(),/MZUI/);
  assert.match(expected[2].toString(),/MZUI/);
  await assert.rejects(fs.access(path.join(fixture,'dist/doc')),error=>error.code==='ENOENT');

  // Explicit output must not even rewrite existing local documentation with identical bytes.
  const local=names.map(name=>Buffer.from(`local changes in ${name}`));
  await Promise.all(names.map((name,index)=>fs.writeFile(path.join(fixture,'doc',name),local[index])));
  const stage=path.join(fixture,'stage');
  result=run('--outdir',stage);assert.equal(result.status,0,result.stdout+result.stderr);
  const {build}=await import(pathToFileURL(path.join(fixture,'scripts/build.mjs')).href);
  await build({name:'doc',outdir:path.join(fixture,'dist')});
  for(let index=0;index<names.length;index++) {
    const name=names[index];
    assert.deepEqual(await fs.readFile(path.join(stage,'doc',name)),expected[index],`CLI ${name}`);
    assert.deepEqual(await fs.readFile(path.join(fixture,'dist/doc',name)),expected[index],`API ${name}`);
    assert.deepEqual(await fs.readFile(path.join(fixture,'doc',name)),local[index],`local ${name}`);
  }
  assert.equal(await fs.readFile(path.join(fixture,'index.html'),'utf8'),'user index');
  assert.equal(await fs.readFile(path.join(fixture,'dist/user-file.txt'),'utf8'),'user dist asset');
});

test('core checkbox uses a system glyph even when a custom standard build omits forms', async t => {
  const {buildModuleStyles} = await import('../scripts/build-css.mjs');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'mzui-core-style-test-'));
  t.after(() => fs.rm(directory, {recursive: true, force: true}));
  await buildModuleStyles(directory, ['src/less/colorset.less', 'src/less/variables.less', 'src/less/mixins.less']);
  const css = require('postcss').parse(await fs.readFile(path.join(directory, 'css/mzui.core.css'), 'utf8'));
  const checkmark = {};
  css.walkRules('.checkbox > input + label:after', rule => {
    rule.walkDecls(declaration => { checkmark[declaration.prop] = declaration.value; });
  });
  assert.deepEqual(checkmark, {content: "'✓'", 'font-family': 'system-ui, sans-serif', 'font-weight': '700'});
});

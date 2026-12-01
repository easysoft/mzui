import fs from 'node:fs/promises';
import path from 'node:path';
import {root, pkg} from './build-manifest.mjs';
import {build,transform} from 'esbuild';

export async function buildModules(outdir){
 const entries=(await fs.readdir(path.join(root,'src/native'))).filter(f=>f.endsWith('.mjs')).map(f=>path.join(root,'src/native',f));
 async function nativeModules(options){
  const result=await build({absWorkingDir:root,target:'es2018',sourcemap:true,sourceRoot:'mzui:///',write:false,...options});
  for(const file of result.outputFiles){
   let contents=file.contents;
   if(file.path.endsWith('.map')){
    const map=JSON.parse(file.text);
    // Keep source indexes and embedded text intact; only remove output-directory-dependent paths.
    map.sources=map.sources.map(source=>path.relative(root,path.resolve(path.dirname(file.path),source)).split(path.sep).join('/'));
    contents=JSON.stringify(map,null,2)+'\n';
   }
   await fs.mkdir(path.dirname(file.path),{recursive:true});
   await fs.writeFile(file.path,contents);
  }
 }
 await nativeModules({entryPoints:entries,outdir:path.join(outdir,'esm'),format:'esm',bundle:false,outExtension:{'.js':'.mjs'}});
 // A CJS root import and a component import must load the same constructor.
 const publicFiles = new Set(Object.values(pkg.exports).map(entry => entry.require));
 const cjsEntries = entries.filter(file => publicFiles.has('./dist/cjs/' + path.basename(file, '.mjs') + '.cjs'));
 const publicSources = new Set(cjsEntries);
 const linkPublicEntries = {
  name: 'mzui-cjs-entries',
  setup(build) {
   build.onResolve({filter: /^\.\.?\/.+\.mjs$/}, args => {
    if (publicSources.has(path.resolve(args.resolveDir, args.path))) {
     return {path: args.path.replace(/\.mjs$/, '.cjs'), external: true};
    }
   });
  }
 };
 await nativeModules({
  entryPoints: cjsEntries, outdir: path.join(outdir, 'cjs'), format: 'cjs', bundle: true,
  platform: 'neutral', outExtension: {'.js': '.cjs'}, plugins: [linkPublicEntries]
 });
 // Preserve the adapter's historical plugin registration order.
 const modules = ['utils', 'color', 'skin', 'scroll-listener', 'display', 'display.plugs', 'ajax.form'];
 const plugins = await Promise.all(modules.map(name => fs.readFile(path.join(root, 'src/js', name + '.js'), 'utf8')));
 // Standalone utils.js selects a global library. The explicit installer owns its local CoreLib.
 const globalBootstrap = "window.CoreLib = window['jQuery'] || window['Zepto'];";
 if (!plugins[0].includes(globalBootstrap)) throw new Error('Cannot isolate the classic CoreLib bootstrap in src/js/utils.js');
 plugins[0] = plugins[0].replace(globalBootstrap, '');
 const source = plugins.join('\n;\n');
 const installer=`export function install($) {\nif (!$ || !$.fn) throw new TypeError('Pass a jQuery instance to install().');\nif ($.fn.display && $.fn.display.Constructor && $.fn.display.Constructor.NAME === 'mzui.display') return $;\nvar window=$('<div>')[0].ownerDocument.defaultView, document=window.document, CoreLib=$;\n${source}\nreturn $;\n}\nexport default install;\n`;
 for(const format of ['esm','cjs']){
  const result=await transform(installer,{format,target:'es2018',sourcemap:'external',sourcefile:'jquery-adapter.js'});
  const file=path.join(outdir,format,format==='esm'?'jquery.mjs':'jquery.cjs');
  await fs.writeFile(file,result.code);await fs.writeFile(file+'.map',result.map);
 }
 console.log('Built native modules and jQuery adapter');
}

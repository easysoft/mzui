import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import less from 'less';
import postcss from 'postcss';
import autoprefixer from 'autoprefixer';
import {build,transform} from 'esbuild';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

export async function buildModules(outdir,config,pkg){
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
 await nativeModules({entryPoints:entries.filter(f=>!f.endsWith('/events.mjs')),outdir:path.join(outdir,'cjs'),format:'cjs',bundle:true,platform:'neutral',outExtension:{'.js':'.cjs'}});
 const modules=['utils','color','skin','scroll-listener','display','display.plugs','ajax.form'];
 const source=(await Promise.all(modules.map(f=>fs.readFile(path.join(root,'src/js',f+'.js'),'utf8')))).join('\n;\n').replace("window.CoreLib = window['jQuery'] || window['Zepto'];",'');
 const installer=`export function install($) {\nif (!$ || !$.fn) throw new TypeError('Pass a jQuery instance to install().');\nif ($.fn.display && $.fn.display.Constructor && $.fn.display.Constructor.NAME === 'mzui.display') return $;\nvar window=$('<div>')[0].ownerDocument.defaultView, document=window.document, CoreLib=$, jQuery=$;\n${source}\nreturn $;\n}\nexport default install;\n`;
 for(const format of ['esm','cjs']){
  const result=await transform(installer,{format,target:'es2018',sourcemap:'external',sourcefile:'jquery-adapter.js'});
  const file=path.join(outdir,format,format==='esm'?'jquery.mjs':'jquery.cjs');
  await fs.writeFile(file,result.code);await fs.writeFile(file+'.map',result.map);
 }
 const settings=['colorset','variables','mixins'];
 const standard=config.builds.standard.includes;
 // Resolve source shorthands and mixed modules through the same manifest as classic builds.
 const {resolveSources}=await import('./build.mjs');
 const selected=resolveSources(config,standard.filter(name=>!['icons','animations'].includes(name))).less;
 const imports=selected.map(f=>`@import ${JSON.stringify(path.join(root,f))};`).join('\n');
 const references=`@import ${JSON.stringify(path.join(root,'src/less/animations.base.less'))};\n@import (reference) ${JSON.stringify(path.join(root,'src/less/animations.less'))};\n@import (reference) ${JSON.stringify(path.join(root,'src/less/icons/icons.variables.less'))};\n`;
 const checkbox=`.checkbox>input+label:after{content:'✓';font-family:system-ui,sans-serif;font-weight:700;}`;
 async function css(name,input){
  const compiled=await less.render(input,{filename:path.join(root,'src/less/mzui.less'),math:'always'});
  const result=await postcss([autoprefixer({overrideBrowserslist:pkg.browserslist})]).process(compiled.css,{from:undefined});
  await fs.writeFile(path.join(outdir,'css',name+'.css'),result.css);
  const min=await transform(result.css,{loader:'css',minify:true,target:['safari15.4','chrome108','firefox101']});
  await fs.writeFile(path.join(outdir,'css',name+'.min.css'),min.code);
 }
 await css('mzui.core',references+imports+'\n'+checkbox);
 const base=settings.map(n=>`@import (reference) ${JSON.stringify(path.join(root,'src/less',n+'.less'))};`).join('\n');
 await css('mzui.animations',base+`\n@import ${JSON.stringify(path.join(root,'src/less/animations.less'))};`);
 await css('mzui.icons',base+`\n@import ${JSON.stringify(path.join(root,'src/less/icons/icons.variables.less'))};\n@import ${JSON.stringify(path.join(root,'src/less/icons.less'))};`);
 console.log('Built native modules, jQuery adapter and optional CSS');
}

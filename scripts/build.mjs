import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {transform} from 'esbuild';
import {root, pkg, list, loadConfig, resolveSources} from './build-manifest.mjs';
import {lessImports, writeCss, buildModuleStyles} from './build-css.mjs';
import {buildModules} from './build-modules.mjs';

export {root, loadConfig, resolveSources};
const banner=`/*! ${pkg.title} v${pkg.version} | Copyright cnezsoft.com | MIT License */\n`;

export async function build({name='dist',outdir,noZepto=false}={}) {
  const docdir=path.join(outdir===undefined?root:outdir,'doc');
  if(outdir===undefined)outdir=path.join(root,'dist');
  const config=await loadConfig(),done=new Set();
  // Validate every declared module, including optional-build modules, before writing any output.
  for(const module of Object.keys(config.lib))resolveSources(config,[module],{noZepto});
  async function write(file,content){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,content);}
  async function bundle(key) {
    if(done.has(key))return;done.add(key);
    let definition=config.builds[key];
    if(!definition&&config.lib[key])definition={filename:key,includes:[key],thirdpart:config.lib[key].thirdpart,standalone:true};
    if(!definition)throw new Error(`Unknown build: ${key}`);
    for(const dependency of list(definition.bundles))await bundle(dependency);
    if(!definition.includes)return;
    const sources=resolveSources(config,[...list(definition.settingDpds),...definition.includes],{noZepto});
    const directory=definition.standalone?path.join(outdir,'lib',key):key==='doc'?docdir:key==='custom'?path.join(outdir,'custom'):outdir;
    const filename=definition.filename||key;
    const dest=type=>path.join(directory,definition.subdirectories===false||definition.standalone?'':type,filename);
    if(sources.js.length) {
      const code=banner+(await Promise.all(sources.js.map(f=>fs.readFile(path.join(root,f),'utf8')))).join('\n;\n');
      await write(dest('js')+'.js',code);
      const result=await transform(code,{loader:'js',minify:true,target:'es2018',legalComments:'inline',sourcemap:'external',sourcefile:`${filename}.js`});
      await write(dest('js')+'.min.js',result.code+`\n//# sourceMappingURL=${filename}.min.js.map\n`);
      await write(dest('js')+'.min.js.map',result.map);
    }
    if(sources.less.length) {
      await writeCss(dest('css'), lessImports(sources.less), {banner, legalComments: 'none'});
    }
    for(const source of sources.resource) {
      const marker=source.lastIndexOf('//');
      const relative=marker>=0?source.slice(marker+2):path.basename(source);
      const target=path.resolve(directory,relative);
      if(!target.startsWith(path.resolve(directory)+path.sep))throw new Error(`Resource escapes output: ${source}`);
      await write(target,await fs.readFile(path.join(root,source)));
    }
    console.log(`Built ${key} -> ${path.relative(root,directory)||'.'}`);
  }
  if(name==='all')for(const key of ['dist','dist-jquery','doc'])await bundle(key);
  else await bundle(name);
  if(name === 'dist' || name === 'all') {
    await buildModules(outdir);
    const core = config.builds.standard.includes.filter(name => name !== 'icons' && name !== 'animations');
    await buildModuleStyles(outdir, resolveSources(config, core).less);
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const args=process.argv.slice(2);let name='dist',outdir,noZepto=false;
  for(let i=0;i<args.length;i++) {
    if(args[i]==='--outdir'){if(!args[i+1])throw new Error('--outdir needs a path');outdir=path.resolve(args[++i]);}
    else if(args[i]==='--no-zepto')noZepto=true;
    else if(args[i].startsWith('-'))throw new Error(`Unknown argument: ${args[i]}`);
    else name=args[i];
  }
  build({name,outdir,noZepto}).catch(error=>{console.error(error.message);process.exitCode=1;});
}

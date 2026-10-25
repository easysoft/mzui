import fs from 'node:fs/promises';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import less from 'less';
import postcss from 'postcss';
import autoprefixer from 'autoprefixer';
import {transform} from 'esbuild';

export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const list=value=>value == null ? [] : Array.isArray(value) ? value : [value];
const pkg=JSON.parse(readFileSync(path.join(root,'package.json'),'utf8'));
const banner=`/*! ${pkg.title} v${pkg.version} | Copyright cnezsoft.com | MIT License */\n`;

export function resolveSources(config,includes,{noZepto=false}={}) {
  const sources={js:[],less:[],resource:[]},visited=new Set(),active=new Set();
  function visit(name) {
    if(visited.has(name)||(noZepto&&name.startsWith('zepto'))) return;
    if(active.has(name)) throw new Error(`Circular module dependency: ${[...active,name].join(' -> ')}`);
    const item=config.lib[name];
    if(!item) throw new Error(`Unknown module: ${name}`);
    active.add(name);list(item.dpds).forEach(visit);active.delete(name);visited.add(name);
    const entries=typeof item.src==='object'&&!Array.isArray(item.src)?Object.entries(item.src):[['auto',list(item.src)]];
    for(const [kind,values] of entries) for(let source of list(values)) {
      let type=kind;
      const prefix=/^(js|less|source):/.exec(source);
      if(prefix){type=prefix[1]==='source'?'resource':prefix[1];source=source.slice(prefix[0].length);}
      if(type==='auto') type=/\.(less|css)$/.test(source)?'less':/\.js$/.test(source)?'js':'resource';
      if(!sources[type]) throw new Error(`Unknown source type ${type} in ${name}`);
      source=source.replace(/^~(?=\.|$)/,name);
      if(type!=='resource') {
        if(source.startsWith('~/')) source=`src/${type}/${source.slice(2)}`;
        else if(!source.includes('/')) source=`src/${type}/${source}`;
        if(!/\.(js|less|css)$/.test(source))source+=`.${type}`;
      }
      const absolute=path.resolve(root,source);
      if(!existsSync(absolute)) {
        if(item.optional) continue;
        throw new Error(`Missing source for ${name}: ${source}`);
      }
      if(!sources[type].includes(source)) sources[type].push(source);
    }
  }
  list(includes).forEach(visit);
  return sources;
}

export async function loadConfig() {
  const config=JSON.parse(await fs.readFile(path.join(root,'mzui.json'),'utf8'));
  const custom=path.join(root,'mzui.custom.json');
  if(existsSync(custom)) {
    const overrides=JSON.parse(await fs.readFile(custom,'utf8'));
    config.lib={...config.lib,...overrides.lib};
    config.builds={...config.builds,...overrides.builds};
  }
  return config;
}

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
      const input=sources.less.map(f=>`@import ${JSON.stringify(path.join(root,f))};`).join('\n');
      const result=await less.render(input,{filename:path.join(root,'src/less/mzui.less'),math:'always'});
      const css=await postcss([autoprefixer({overrideBrowserslist:pkg.browserslist})]).process(result.css,{from:undefined,map:false});
      await write(dest('css')+'.css',banner+css.css);
      const min=await transform(css.css,{loader:'css',minify:true,target:['safari15.4','chrome108','firefox101'],legalComments:'none'});
      await write(dest('css')+'.min.css',banner+min.code);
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
    const {buildModules} = await import('./build-modules.mjs');
    await buildModules(outdir,config,pkg);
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

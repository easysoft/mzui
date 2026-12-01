import fs from 'node:fs/promises';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const list=value=>value == null ? [] : Array.isArray(value) ? value : [value];
export const pkg=JSON.parse(readFileSync(path.join(root,'package.json'),'utf8'));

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

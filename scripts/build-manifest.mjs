import fs from 'node:fs/promises';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const list = value => value == null ? [] : Array.isArray(value) ? value : [value];

function walkDependencies(names, kind, collect) {
  const visited = new Set();
  const active = new Set();
  function visit(name) {
    if (visited.has(name)) return;
    if (active.has(name)) throw new Error(`Circular ${kind} dependency: ${[...active, name].join(' -> ')}`);
    active.add(name);
    collect(name, visit);
    active.delete(name);
    visited.add(name);
  }
  list(names).forEach(visit);
}

export function resolveSources(config, includes, {noZepto = false} = {}) {
  const sources = {js: [], less: [], resource: []};
  walkDependencies(includes, 'module', (name, visit) => {
    if (noZepto && name.startsWith('zepto')) return;
    const item = config.lib[name];
    if (!item) throw new Error(`Unknown module: ${name}`);
    list(item.dpds).forEach(visit);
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
  });
  return sources;
}

export function planBundles(config, names, options) {
  // Include optional/custom modules in validation even when this build omits them.
  resolveSources(config, Object.keys(config.lib), options);
  const plan = [];
  walkDependencies(names, 'bundle', (key, visit) => {
    let definition = config.builds[key];
    if (!definition && config.lib[key]) definition = {includes: [key], standalone: true};
    if (!definition) throw new Error(`Unknown build: ${key}`);
    list(definition.bundles).forEach(visit);
    if (definition.includes) {
      const modules = [...list(definition.settingDpds), ...list(definition.includes)];
      plan.push({key, definition, sources: resolveSources(config, modules, options)});
    }
  });
  return plan;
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

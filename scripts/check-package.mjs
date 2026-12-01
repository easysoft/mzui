import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {build as bundle} from 'esbuild';
import less from 'less';
import postcss from 'postcss';
import {JSDOM} from 'jsdom';
import {build as buildLibrary} from './build.mjs';

const runFile = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const measured = data => ({bytes: data.length, gzipBytes: gzipSync(data).length});

function assertSharedStyles(contents) {
    const css = postcss.parse(contents);
    const displays = new Map();
    const rotations = new Set();
    css.walkRules(rule => {
        for (const selector of rule.selectors) {
            if (selector === '.collapse' || selector === '.collapse.in') {
                rule.walkDecls('display', declaration => displays.set(selector, declaration.value));
            }
        }
    });
    css.walkAtRules('font-face', () => assert.fail('Core CSS must not load an icon font'));
    css.walkAtRules(/keyframes$/, rule => {
        if (rule.params === 'spin') rule.walkDecls('transform', declaration => rotations.add(declaration.value));
    });
    assert.equal(displays.get('.collapse'), 'none', 'Collapsed content must be hidden in core CSS');
    assert.equal(displays.get('.collapse.in'), 'block', 'Expanded content must be visible in core CSS');
    assert(rotations.size >= 2, 'Core CSS must retain the loading spinner keyframes');
}

async function run(command, args, cwd, extra = {}) {
    try {
        return await runFile(command, args, {cwd, maxBuffer: 8 * 1024 * 1024, ...extra});
    } catch (error) {
        error.message += `\n${error.stdout || ''}${error.stderr || ''}`;
        throw error;
    }
}

export async function checkPackage({keep = false, reportPath, packOnly = false} = {}) {
    const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'mzui-package-'));
    const stage = path.join(temporary, 'stage');
    const consumer = path.join(temporary, 'consumer');
    let passed = false;
    try {
        await fs.mkdir(stage);
        await fs.mkdir(consumer);
        const manifest = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
        // Pack an isolated release tree; never run root prepack against the user's dist/.
        await buildLibrary({name: 'all', outdir: path.join(stage, 'dist')});
        await fs.writeFile(path.join(stage, 'package.json'), JSON.stringify(manifest, null, 2));
        const releaseInputs = ['types', 'src/less', 'README.md', 'CHANGES.md', 'LICENSE', 'DESIGN.md', 'doc/MIGRATION.md', 'doc/NATIVE.md', 'doc/VALIDATION.md', 'scripts/README.md'];
        for (const relative of releaseInputs) {
            const destination = path.join(stage, relative);
            await fs.mkdir(path.dirname(destination), {recursive: true});
            await fs.cp(path.join(root, relative), destination, {recursive: true});
        }
        const npmEnvironment = {...process.env, npm_config_cache: path.join(temporary, 'npm-cache')};
        const packed = JSON.parse((await run(npm, ['pack', '--json', '--ignore-scripts'], stage, {env: npmEnvironment})).stdout)[0];
        const tarball = path.join(stage, packed.filename);
        assert((await fs.stat(tarball)).isFile(), 'npm pack did not produce a tarball');
        const allowed = relative => relative === 'package.json' || manifest.files.some(entry => relative === entry || relative.startsWith(entry + '/'));
        assert(packed.files.every(file => allowed(file.path)), 'Package contains a file outside the publish allowlist');
        assert(!packed.files.some(file => /^(?:node_modules|assets|test|tests|scripts)\//.test(file.path) && file.path !== 'scripts/README.md'), 'Package includes development-only resources');
        assert(!packed.files.some(file => file.path.endsWith('.zip') || file.path.includes('icomoon')), 'Package includes historical/design archives');
        for (const relative of releaseInputs.filter(name => name.endsWith('.md') || name === 'LICENSE')) {
            assert(packed.files.some(file => file.path === relative), `Package is missing ${relative}`);
        }
        const packageSize = {bytes: packed.size, unpackedBytes: packed.unpackedSize, files: packed.files.length};
        if (packOnly) {
            const destination = path.join(root, 'build/packages', packed.filename);
            await fs.mkdir(path.dirname(destination), {recursive: true});
            await fs.copyFile(tarball, destination);
            const report = {package: packageSize, tarball: destination};
            if (reportPath) {
                await fs.mkdir(path.dirname(path.resolve(reportPath)), {recursive: true});
                await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
            }
            console.log(JSON.stringify(report, null, 2));
            passed = true;
            return report;
        }
        await fs.writeFile(path.join(consumer, 'package.json'), JSON.stringify({name: 'mzui-isolated-consumer', version: '1.0.0', private: true, type: 'module'}));
        await run(npm, ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=false', tarball], consumer, {env: npmEnvironment});
        assert.equal(await fs.stat(path.join(consumer, 'node_modules/jquery')).then(() => true, () => false), false, 'Native consumer unexpectedly installed optional jQuery');

        const ssr = `import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
assert.equal(typeof globalThis.window, 'undefined');
assert.equal(typeof globalThis.document, 'undefined');
const expected = {mzui:['AjaxForm','Modal','ScrollObserver','Toast'], 'mzui/modal':['Modal'], 'mzui/toast':['Toast'], 'mzui/ajax-form':['AjaxForm'], 'mzui/scroll-observer':['ScrollObserver'], 'mzui/jquery':['default','install']};
for (const [specifier,names] of Object.entries(expected)) {
  for (const api of [await import(specifier),require(specifier)]) {
    assert.deepEqual(Object.keys(api).sort(), names.slice().sort(), specifier);
    for (const name of names) assert.equal(typeof api[name], 'function', specifier+':'+name);
  }
}
for (const specifier of ['mzui/css','mzui/css/full','mzui/css/icons','mzui/css/animations','mzui/less/forms.less','mzui/dist/fonts/zenicon.woff']) assert(fs.statSync(require.resolve(specifier)).size>0, specifier);
assert.throws(()=>require.resolve('jquery'), {code:'MODULE_NOT_FOUND'});
assert.equal(typeof globalThis.window, 'undefined');
console.log('SSR import/require, component subpaths, assets and optional peer: passed');`;
        await fs.writeFile(path.join(consumer, 'ssr.mjs'), ssr);
        const childEnvironment = {...process.env};
        delete childEnvironment.NODE_PATH;
        console.log((await run(process.execPath, ['ssr.mjs'], consumer, {env: childEnvironment})).stdout.trim());

        const nativeSmoke = `import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import * as esm from 'mzui';
const require = createRequire(import.meta.url);
const workspaceRequire = createRequire(${JSON.stringify(path.join(root, 'package.json'))});
const {JSDOM} = workspaceRequire('jsdom');
for (const [format,api] of [['esm',esm],['cjs',require('mzui')]]) {
  const dom = new JSDOM('<button id="open">Open</button><dialog><input></dialog><main></main><form method="get"><input name="q" value="a & b"><button>Search</button></form><div id="list"></div>',{url:'https://example.test/',pretendToBeVisual:true});
  try {
    const document = dom.window.document;
    const dialog = document.querySelector('dialog');
    // jsdom has no dialog top layer; real browser focus/Escape checks remain separate.
    dialog.showModal = function(){this.open=true;};
    dialog.close = function(value=''){this.open=false;this.returnValue=value;this.dispatchEvent(new dom.window.Event('close'));};
    document.querySelector('#open').focus();
    const modal = new api.Modal(dialog,{initialFocus:'input'});
    assert.equal(modal.show(),true);
    assert.equal(document.activeElement,dialog.querySelector('input'));
    modal.hide('saved');
    assert.equal(document.activeElement.id,'open');
    modal.destroy();
    const toast = new api.Toast(document.querySelector('main'),{duration:0});
    const notice = toast.show('<b>literal</b>');
    assert.equal(notice.element.querySelector('b'),null);
    assert(notice.element.textContent.includes('<b>literal</b>'));
    toast.destroy();
    assert.equal(document.querySelector('[aria-live]'),null);
    let requested;
    const ajax = new api.AjaxForm(document.querySelector('form'),{fetch:async(url)=>{requested=url;return {ok:true,status:200,json:async()=>({saved:true})};}});
    assert.deepEqual((await ajax.submit()).data,{saved:true});
    assert.equal(new URL(requested).searchParams.get('q'),'a & b');
    ajax.destroy();
    const scroll = new api.ScrollObserver(document.querySelector('#list'));
    assert.equal(scroll.refresh().atStart,true);
    scroll.destroy();
    console.log(format+' native component lifecycle: passed');
  } finally {dom.window.close();}
}
assert.equal(typeof globalThis.window,'undefined');`;
        await fs.writeFile(path.join(consumer, 'native.mjs'), nativeSmoke);
        console.log((await run(process.execPath, ['native.mjs'], consumer, {env: childEnvironment})).stdout.trim());

        const adapter = `import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {install} from 'mzui/jquery';
const require = createRequire(import.meta.url);
const workspaceRequire = createRequire(${JSON.stringify(path.join(root, 'package.json'))});
const {JSDOM} = workspaceRequire('jsdom');
for (const [format,register] of [['esm',install],['cjs',require('mzui/jquery').install]]) {
  for (const dependency of ['jquery','jquery4']) {
    const dom = new JSDOM('<button id="open">Open</button><div id="dialog" class="modal hidden"><h2>Dialog</h2><button>Close</button></div><form method="post"><input name="q" value="hello"><button>Save</button></form>', {url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
    try {
      dom.window.eval(fs.readFileSync(workspaceRequire.resolve(dependency),'utf8'));
      const $ = dom.window.jQuery.noConflict(true);
      assert.equal($.fn.display,undefined);
      assert.equal(register($),$);
      assert.equal(register($),$);
      assert.equal(dom.window.jQuery,undefined);
      assert.equal(dom.window.$,undefined);
      assert.equal($.is$($('form')),true);
      assert.equal($.is$(dom.window.document.querySelector('form')),false);
      await new Promise(resolve=>$(resolve));
      const display = new $.Display({display:'modal',target:'#dialog',element:$('#open'),animate:false,duration:0});
      display.show();
      assert.equal($('#dialog').attr('aria-modal'),'true');
      assert.equal($('#dialog').hasClass('in'),true);
      display.destroy();
      assert.equal($('#dialog').hasClass('hidden'),true);
      $.messager.success('<b>literal</b>',{autoHide:false,animate:false});
      assert.equal($('.messager b').length,0);
      assert($('.messager').text().includes('<b>literal</b>'));
      $.messager.destroy();
      let settings;
      $.ajax = options=>{settings=options;return {abort(){options.complete(null,'abort');}};};
      $('form').ajaxform().triggerHandler('submit');
      assert.equal(settings.async,true);
      assert.equal(settings.data.get('q'),'hello');
      $('form').ajaxform('destroy');
      $(dom.window).listenScroll('destroy');
      console.log(format+' adapter / jQuery '+$.fn.jquery+': passed');
    } finally {dom.window.close();}
  }
}
assert.equal(typeof globalThis.window,'undefined');`;
        await fs.writeFile(path.join(consumer, 'adapter.mjs'), adapter);
        console.log((await run(process.execPath, ['adapter.mjs'], consumer, {env: childEnvironment})).stdout.trim());

        // Resolve declarations through the installed package's exports, not source-relative imports.
        const nativeFixture = await fs.readFile(path.join(root, 'tests/types/native.ts'), 'utf8');
        await fs.writeFile(path.join(consumer, 'native.mts'), nativeFixture);
        await fs.writeFile(path.join(consumer, 'native.cts'), nativeFixture);
        const nativeConfig = {compilerOptions: {strict: true, noEmit: true, target: 'ES2020', module: 'NodeNext', moduleResolution: 'NodeNext', lib: ['ES2020', 'DOM'], types: []}, files: ['native.mts', 'native.cts']};
        await fs.writeFile(path.join(consumer, 'tsconfig.native.json'), JSON.stringify(nativeConfig));
        const tsc = path.join(root, 'node_modules/.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
        await run(tsc, ['-p', 'tsconfig.native.json'], consumer);
        // Types are test tooling only; the installed consumer still has no jQuery runtime dependency.
        await fs.symlink(path.join(root, 'node_modules/@types'), path.join(consumer, 'node_modules/@types'), 'junction');
        const legacyFixture = await fs.readFile(path.join(root, 'tests/types/legacy.ts'), 'utf8');
        await fs.writeFile(path.join(consumer, 'legacy.cts'), legacyFixture);
        await fs.writeFile(path.join(consumer, 'legacy.mts'), legacyFixture);
        await fs.writeFile(path.join(consumer, 'tsconfig.legacy.json'), JSON.stringify({...nativeConfig, files: ['legacy.cts', 'legacy.mts']}));
        await run(tsc, ['-p', 'tsconfig.legacy.json'], consumer);
        console.log('TypeScript native ESM/CJS, subpaths and legacy consumers: passed');

        async function measureEntry(contents) {
            const result = await bundle({stdin: {contents, resolveDir: consumer, sourcefile: 'consumer.mjs'}, bundle: true, minify: true, treeShaking: true, platform: 'browser', format: 'esm', target: 'es2018', write: false, metafile: true, outfile: path.join(temporary, 'consumer-bundle.mjs')});
            const output = result.outputFiles[0];
            const modules = Object.values(result.metafile.outputs).flatMap(info => Object.entries(info.inputs).filter(([, value]) => value.bytesInOutput > 0).map(([name]) => name.replace(/^.*\/node_modules\/mzui\//, 'mzui/')));
            return {...measured(output.contents), modules, code: output.text};
        }
        const modal = await measureEntry("export {Modal} from 'mzui';");
        assert(modal.modules.some(name => name.endsWith('/modal.mjs')), 'Modal code was not retained');
        assert(!modal.modules.some(name => /\/(?:ajax-form|toast|scroll-observer|jquery)\.mjs$/.test(name)), 'Unused components remain in the Modal bundle');
        const modalApi = await import('data:text/javascript;base64,' + Buffer.from(modal.code).toString('base64'));
        assert.deepEqual(Object.keys(modalApi), ['Modal']);
        assert.equal(typeof modalApi.Modal, 'function');
        const native = await measureEntry("export * from 'mzui';");
        const adapterBundle = await measureEntry("export {install} from 'mzui/jquery';");
        delete modal.code; delete native.code; delete adapterBundle.code;
        const css = {};
        for (const name of ['mzui.core', 'mzui', 'mzui.icons', 'mzui.animations']) css[name] = measured(await fs.readFile(path.join(stage, 'dist/css', name + '.min.css')));
        assertSharedStyles(await fs.readFile(path.join(stage, 'dist/css/mzui.core.min.css'), 'utf8'));
        const classic = measured(await fs.readFile(path.join(stage, 'dist/js/mzui.min.js')));
        const withJquery = measured(await fs.readFile(path.join(stage, 'dist/js/mzui.with-jquery.min.js')));
        for (const [name, actual, limit] of [
            ['native', native.gzipBytes, 4608], ['Modal', modal.gzipBytes, 1600],
            ['jQuery adapter', adapterBundle.gzipBytes, 14336], ['core CSS', css['mzui.core'].gzipBytes, 17408],
            ['full CSS', css.mzui.gzipBytes, 21504], ['classic JS', classic.gzipBytes, 14336],
            ['with-jQuery JS', withJquery.gzipBytes, 49152]
        ]) assert(actual <= limit, `${name} gzip budget exceeded: actual ${actual} B / limit ${limit} B`);
        const cssImport = await bundle({stdin: {contents: "import 'mzui/css';export {Modal} from 'mzui/modal';", resolveDir: consumer}, bundle: true, minify: true, platform: 'browser', format: 'esm', write: false, outdir: path.join(temporary, 'with-css')});
        assert(cssImport.outputFiles.some(file => file.path.endsWith('.css') && file.contents.length > 0), 'CSS side effects were discarded');
        const lessImport = await bundle({
            stdin: {contents: "import 'mzui/less/animations.base.less';", resolveDir: consumer},
            bundle: true, minify: true, platform: 'browser', format: 'iife', write: false,
            outdir: path.join(temporary, 'with-less'),
            plugins: [{name: 'consumer-less', setup(build) {
                build.onLoad({filter: /\.less$/}, async ({path: filename}) => {
                    const {css} = await less.render(await fs.readFile(filename, 'utf8'), {filename});
                    // Model style-loader's JS side effect; a CSS loader alone cannot catch its removal.
                    return {contents: `const style=document.createElement('style');style.textContent=${JSON.stringify(css)};document.head.append(style);`, loader: 'js'};
                });
            }}]
        });
        const styled = new JSDOM('<div class="collapse">Content</div>', {runScripts: 'outside-only'});
        try {
            styled.window.eval(lessImport.outputFiles[0].text);
            const content = styled.window.document.querySelector('.collapse');
            assert.equal(styled.window.getComputedStyle(content).display, 'none', 'Bundling removed the Less style injection');
            content.classList.add('in');
            assert.equal(styled.window.getComputedStyle(content).display, 'block');
            assertSharedStyles(styled.window.document.querySelector('style').textContent);
        } finally {styled.window.close();}
        const report = {package: packageSize, modal, native, jqueryAdapter: adapterBundle, classic, withJquery, css};
        if (reportPath) {
            await fs.mkdir(path.dirname(path.resolve(reportPath)), {recursive: true});
            await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
        }
        console.log('Modal tree shaking, shared styles, CSS/Less side effects and gzip budgets: passed');
        console.log(JSON.stringify(report, null, 2));
        passed = true;
        return report;
    } finally {
        if (passed && !keep) await fs.rm(temporary, {recursive: true, force: true});
        else console.log(`Package-check artifacts retained at ${temporary}`);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    const args = process.argv.slice(2);
    let keep = false, reportPath, packOnly = false;
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--keep') keep = true;
        else if (args[i] === '--pack-only') packOnly = true;
        else if (args[i] === '--report' && args[i + 1]) reportPath = args[++i];
        else throw new Error(`Unknown argument: ${args[i]}`);
    }
    checkPackage({keep, reportPath, packOnly}).catch(error => {console.error(error); process.exitCode = 1;});
}

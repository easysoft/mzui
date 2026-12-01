const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const less = require('less');
const {build} = require('esbuild');

const root = path.resolve(__dirname, '..');

// Resolve the same static imports, re-exports and literal dynamic imports as the bundler.
async function importsFor(directory) {
    const {metafile} = await build({
        absWorkingDir: root,
        entryPoints: [directory + '/*.mjs'],
        bundle: true,
        packages: 'external',
        platform: 'node',
        format: 'esm',
        outdir: 'build/architecture',
        metafile: true,
        write: false
    });
    return metafile.inputs;
}

function assertAcyclic(inputs) {
    const checked = new Set();
    const stack = [];
    function visit(name) {
        if (checked.has(name)) return;
        const start = stack.indexOf(name);
        if (start !== -1) assert.fail('Circular import: ' + [...stack.slice(start), name].join(' -> '));
        stack.push(name);
        for (const dependency of inputs[name].imports) {
            if (!dependency.external) visit(dependency.path);
        }
        stack.pop();
        checked.add(name);
    }
    Object.keys(inputs).forEach(visit);
}

test('native entries are acyclic and use only native library modules', async () => {
    const inputs = await importsFor('src/native');
    for (const [name, {imports}] of Object.entries(inputs)) {
        for (const dependency of imports) {
            assert.ok(!dependency.external && dependency.path.startsWith('src/native/'),
                name + ' imports ' + dependency.path + ' outside the dependency-free native runtime');
        }
    }
    assertAcyclic(inputs);
});

test('development and release scripts have an acyclic module graph', async () => {
    assertAcyclic(await importsFor('scripts'));
});

async function lessImportsFor(directory) {
    // The repository reserves *custom.* for local build overrides.
    const files = await Array.fromAsync(fs.glob('**/*.less', {cwd: directory, exclude: ['**/*custom.*']}));
    const inputs = Object.fromEntries(files.map(name => [name, {imports: []}]));
    const manager = new less.FileManager();
    for (const name of files) {
        const filename = path.join(directory, name);
        // Parsing each file without expansion keeps even (multiple) cycles finite.
        const ast = await less.parse(await fs.readFile(filename, 'utf8'), {filename, processImports: false});
        new less.visitors.Visitor({visitImport(node) {
            const target = node.getPath();
            if (typeof target !== 'string' || node.css || node.options.isPlugin) return;
            const relative = path.relative(directory, path.resolve(path.dirname(filename), target));
            const to = manager.tryAppendLessExtension(relative);
            if (inputs[to]) inputs[name].imports.push({path: to});
        }}).visit(ast);
    }
    return inputs;
}

test('library Less imports are acyclic', async () => {
    assertAcyclic(await lessImportsFor(path.join(root, 'src/less')));
});

test('Less cycles through reference and multiple imports are rejected', async t => {
    const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'mzui-less-cycle-'));
    t.after(() => fs.rm(fixture, {recursive: true, force: true}));
    await fs.writeFile(path.join(fixture, 'a.less'), '@import "b"; .a { color: red; }');
    await fs.writeFile(path.join(fixture, 'b.less'), '@import (reference) "a.less";');
    await fs.writeFile(path.join(fixture, 'variables.custom.less'), '@import "application-theme";');
    const {css} = await less.render('@import "a.less";', {paths: [fixture]});
    assert.match(css, /color: red/);
    const cycle = /Circular import: (a\.less -> b\.less -> a\.less|b\.less -> a\.less -> b\.less)/;
    const reference = await lessImportsFor(fixture);
    assert.throws(() => assertAcyclic(reference), cycle);
    await fs.writeFile(path.join(fixture, 'b.less'), '@import (multiple) "a.less";');
    const multiple = await lessImportsFor(fixture);
    assert.throws(() => assertAcyclic(multiple), cycle);
});

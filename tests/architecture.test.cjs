const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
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

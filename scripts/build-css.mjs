import fs from 'node:fs/promises';
import path from 'node:path';
import less from 'less';
import postcss from 'postcss';
import autoprefixer from 'autoprefixer';
import {transform} from 'esbuild';
import {root, pkg} from './build-manifest.mjs';

export function lessImports(files, reference = false) {
    return files.map(file => `@import ${reference ? '(reference) ' : ''}${JSON.stringify(path.join(root, file))};`).join('\n');
}

export async function writeCss(filename, input, {banner = '', legalComments} = {}) {
    const compiled = await less.render(input, {filename: path.join(root, 'src/less/mzui.less'), math: 'always'});
    const css = await postcss([autoprefixer({overrideBrowserslist: pkg.browserslist})]).process(compiled.css, {from: undefined, map: false});
    const min = await transform(css.css, {loader: 'css', minify: true, target: ['safari15.4', 'chrome108', 'firefox101'], legalComments});
    await fs.mkdir(path.dirname(filename), {recursive: true});
    await fs.writeFile(filename + '.css', banner + css.css);
    await fs.writeFile(filename + '.min.css', banner + min.code);
}

export async function buildModuleStyles(outdir, coreSources) {
    const styles = path.join(outdir, 'css');
    const animations = 'src/less/animations.less';
    const icons = 'src/less/icons/icons.variables.less';
    const checkbox = ".checkbox>input+label:after{content:'✓';font-family:system-ui,sans-serif;font-weight:700;}";
    const core = [
        lessImports(['src/less/animations.base.less']),
        lessImports([animations, icons], true),
        lessImports(coreSources),
        checkbox
    ];
    await writeCss(path.join(styles, 'mzui.core'), core.join('\n'));
    const base = lessImports(['src/less/colorset.less', 'src/less/variables.less', 'src/less/mixins.less'], true);
    await writeCss(path.join(styles, 'mzui.animations'), base + '\n' + lessImports([animations]));
    await writeCss(path.join(styles, 'mzui.icons'), base + '\n' + lessImports([icons, 'src/less/icons.less']));
}

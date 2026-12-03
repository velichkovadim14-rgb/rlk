// Bundles the game into a single self-contained HTML file: dist/index.html
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const watch = process.argv.includes('--watch');

async function build() {
  const res = await esbuild.build({
    entryPoints: ['src/main.js'],
    bundle: true,
    format: 'iife',
    minify: true,
    target: 'es2020',
    write: false,
    legalComments: 'none',
  });
  const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const css = readFileSync('src/style.css', 'utf8');
  const html = readFileSync('src/template.html', 'utf8')
    .replace('/*CSS*/', () => css)
    .replace('/*JS*/', () => js);
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/index.html', html);
  console.log(`dist/index.html written (${(html.length / 1024).toFixed(0)} KB)`);
}

await build();
if (watch) {
  const { watch: fsWatch } = await import('node:fs');
  fsWatch('src', { recursive: true }, () => build().catch(e => console.error(e.message)));
  console.log('watching src/ …');
}

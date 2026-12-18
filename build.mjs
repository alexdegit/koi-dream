// 把 src/ 打包成根目录的单文件 index.html。npm run build 打包一次；npm run dev 边改边打包并起本地服务
import { context } from 'esbuild';
import fs from 'node:fs';
const src = new URL('./src/', import.meta.url), read = f => fs.readFileSync(new URL(f, src), 'utf8');
const watch = process.argv.includes('--watch');
const inline = {
  name: 'inline-html',
  setup(b) {
    b.onEnd(r => {
      if (r.errors.length) return;
      const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
      const html = read('index.html').replace('/*FONTS*/', () => read('fonts.css')).replace('<!--MAIN-->', () => `<script>${js}</script>`);
      fs.writeFileSync(new URL('./index.html', import.meta.url), html);
      console.log(`index.html ${(html.length / 1048576).toFixed(2)}MB`);
    });
  },
};
const ctx = await context({ entryPoints: ['src/main.js'], absWorkingDir: import.meta.dirname, bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'inline', plugins: [inline] });
await ctx.rebuild();
if (watch) {
  // src/index.html 和 fonts.css 不经过 esbuild，单独盯着
  let timer; fs.watch(src, { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(() => ctx.rebuild().catch(() => {}), 80); });
  await import('./serve.mjs');
} else await ctx.dispose();

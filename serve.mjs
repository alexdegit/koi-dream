// 本地服务：npm start。不用装任何依赖，默认 http://localhost:5173 ，端口被占用会自动换下一个
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const page = new URL('./index.html', import.meta.url);
let port = Number(process.env.PORT) || 5173, tries = 0;
const server = http.createServer((req, res) => {
  if (!['/', '/index.html'].includes(req.url.split('?')[0])) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(page));
});
server.on('error', e => {
  if (e.code !== 'EADDRINUSE' || ++tries > 20) throw e;
  server.listen(++port, 'localhost');
});
server.on('listening', () => {
  const url = `http://localhost:${port}`;
  console.log(`\n  已启动：${url}\n  按 Ctrl + C 停止\n`);
  if (process.env.NO_OPEN) return;
  const [cmd, args] = { darwin: ['open', [url]], win32: ['cmd', ['/c', 'start', '', url]] }[process.platform] || ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore' }).on('error', () => console.log('  没能自动打开浏览器，请手动打开上面的网址'));
});
server.listen(port, 'localhost');

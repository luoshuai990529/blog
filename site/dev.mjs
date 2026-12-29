import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { watch } from 'node:fs';
import { createServer } from 'node:http';
import sirv from 'sirv';

const port = Number(process.env.PORT ?? 8000);
const server = createServer(sirv('dist', { dev: true }));
let timer;
let building = false;
let pending = false;

async function build() {
  // 构建期间的多次保存合并为一次后续构建，避免同时写入 dist。
  if (building) {
    pending = true;
    return;
  }

  building = true;
  do {
    pending = false;
    try {
      const child = spawn(process.execPath, ['site/build.mjs'], {
        stdio: 'inherit',
        windowsHide: true,
      });
      const [code] = await once(child, 'close');
      if (code !== 0) throw new Error('构建失败');
      if (!server.listening) {
        server.listen(port, '127.0.0.1', () => {
          console.log(`本地博客 http://127.0.0.1:${server.address().port}/`);
        });
      } else {
        console.log('构建完成，请刷新浏览器。');
      }
    } catch (error) {
      console.error(error.message, '修改文件后将自动重试。');
    }
  } while (pending);
  building = false;
}

for (const dir of ['site', 'AI', 'docs']) {
  watch(dir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(build, 150);
  });
}
await build();

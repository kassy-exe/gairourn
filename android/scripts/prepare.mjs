// Webコアを www/ へコピーし、アイコンPNGを復元する（バイナリはリポジトリ外）。
import { cpSync, readFileSync, rmSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const android = join(here, '..');
const repo = join(android, '..');
const dest = join(android, 'www');

rmSync(dest, { recursive: true, force: true });
cpSync(join(repo, 'web'), dest, { recursive: true });
const icon512 = Buffer.from(readFileSync(join(repo, 'assets', 'icon-512.png.b64'), 'utf8'), 'base64');
const icon192 = Buffer.from(readFileSync(join(repo, 'assets', 'icon-192.png.b64'), 'utf8'), 'base64');
writeFileSync(join(dest, 'icon-512.png'), icon512);
writeFileSync(join(dest, 'icon-maskable-512.png'), icon512);
writeFileSync(join(dest, 'icon-192.png'), icon192);
writeFileSync(join(dest, 'apple-touch-icon.png'), icon192);
writeFileSync(join(dest, 'favicon-32.png'), icon192);
writeFileSync(join(dest, 'favicon-16.png'), icon192);
writeFileSync(join(dest, 'favicon.ico'), icon192);
console.log('prepared www, exists:', existsSync(join(dest, 'index.html')));

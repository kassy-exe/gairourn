// Webコアを app-web/ へコピーし、アイコンPNGを復元する。
// バイナリはリポジトリに入れない方針のため、アイコンは assets/*.b64 から戻す。
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, '..');
const repo = join(desktop, '..');
const dest = join(desktop, 'app-web');

rmSync(dest, { recursive: true, force: true });
cpSync(join(repo, 'web'), dest, { recursive: true });

// Webコアが参照するアイコン類（相対パス）を復元
const icon512 = Buffer.from(readFileSync(join(repo, 'assets', 'icon-512.png.b64'), 'utf8'), 'base64');
const icon192 = Buffer.from(readFileSync(join(repo, 'assets', 'icon-192.png.b64'), 'utf8'), 'base64');
writeFileSync(join(dest, 'icon-512.png'), icon512);
writeFileSync(join(dest, 'icon-maskable-512.png'), icon512);
writeFileSync(join(dest, 'icon-192.png'), icon192);
writeFileSync(join(dest, 'apple-touch-icon.png'), icon192);
writeFileSync(join(dest, 'favicon-32.png'), icon192);
writeFileSync(join(dest, 'favicon-16.png'), icon192);
writeFileSync(join(dest, 'favicon.ico'), icon192);

// electron-builder 用アイコン（build/icon.png, 512x512）
mkdirSync(join(desktop, 'build'), { recursive: true });
writeFileSync(join(desktop, 'build', 'icon.png'), icon512);
console.log('prepared app-web + icon, exists:', existsSync(join(dest, 'index.html')));

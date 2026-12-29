// Fails if the JavaScript needed for the first screen is over 200 KB gzipped.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 200 * 1024;
const html = readFileSync('dist/index.html', 'utf8');
const first = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
const size = (file) => gzipSync(readFileSync(`dist/${file}`)).length;
const total = first.reduce((sum, file) => sum + size(file), 0);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

for (const file of readdirSync('dist/assets').filter((f) => f.endsWith('.js'))) {
  console.log(`${first.includes(`assets/${file}`) ? 'first screen' : 'after paint '}  ${kb(size(`assets/${file}`)).padStart(9)}  ${file}`);
}
console.log(`First screen: ${kb(total)} of ${kb(LIMIT)} allowed`);
if (first.length === 0 || total > LIMIT) process.exit(1);

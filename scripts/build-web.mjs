// Kopiuje pliki aplikacji do folderu www/ dla Capacitora i sprawdza, czy numer wersji jest wszędzie ten sam.
import {cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';

const out = 'www';
const items = ['index.html', 'styles', 'src', 'ui', 'fonts'];

rmSync(out, {recursive:true, force:true});
mkdirSync(out);
for (const item of items) {
  if (!existsSync(item)) throw new Error(`Brak ${item} – uruchom skrypt w głównym folderze repozytorium.`);
  cpSync(item, `${out}/${item}`, {recursive:true});
}

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const appVersion = readFileSync('src/app.js', 'utf8').match(/const version = '([^']+)'/)?.[1];
if (appVersion !== version) throw new Error(`Różne numery wersji: package.json ${version}, src/app.js ${appVersion}. Popraw je na ten sam.`);

// Sprawdzanie nowej wersji: repozytorium i numer budowania (w GitHub Actions ustawiane same).
const repo = process.env.GITHUB_REPOSITORY || '';
const build = process.env.VERSION_CODE || process.env.GITHUB_RUN_NUMBER || '';
const nativeJs = `${out}/src/native.js`;
writeFileSync(nativeJs, readFileSync(nativeJs, 'utf8').replaceAll('__GITHUB_REPO__', repo).replaceAll('__BUILD__', build));

console.log('www/ gotowe:', items.join(', '), `wersja ${version}`, repo ? `(aktualizacje z ${repo}, budowanie ${build})` : '(bez sprawdzania aktualizacji)');

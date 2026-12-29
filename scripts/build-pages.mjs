// بناء GitHub Pages: Expo web export ثم نسخ الباندل باسم ثابت
// assets/driver-app.js عشان ما تتراكمش باندلات قديمة، مع كسر
// كاش برقم الهاش. الصفحات بروت هاش فمفيش rewrites مطلوبة.
import { execSync } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
execSync('npx expo export --platform web --output-dir dist', {
  cwd: root, stdio: 'inherit',
});

const distIndex = readFileSync(join(root, 'dist', 'index.html'), 'utf8');
const match = distIndex.match(/src="([^"]+\.js)"/);
if (!match) throw new Error('ما لقيناش باندل الجافاسكريبت في dist/index.html');
const bundleRel = match[1].replace(/^\//, '');
const bundlePath = join(root, 'dist', bundleRel);
mkdirSync(join(root, 'assets'), { recursive: true });
copyFileSync(bundlePath, join(root, 'assets', 'driver-app.js'));
const hash = createHash('sha256')
  .update(readFileSync(join(root, 'assets', 'driver-app.js')))
  .digest('hex').slice(0, 12);

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>جوّه كابتن محافظات</title>
<meta name="description" content="أبلكيشن جوّه كابتن محافظات: رحلتي، كراسي، تنبيهات، عربيتي، فلوسي." />
<meta name="theme-color" content="#0a1f14" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="جوّه كابتن محافظات" />
<link rel="manifest" href="manifest.webmanifest" />
<link rel="icon" href="assets/icon.svg" />
<link rel="apple-touch-icon" href="assets/icon.svg" />
<style>
  html,body,#root{height:100%;margin:0;padding:0;background:#06120c}
  body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;overflow:hidden}
  #root{display:flex;flex-direction:column}
</style>
</head>
<body>
<div id="root"></div>
<script src="assets/driver-app.js?v=${hash}" defer></script>
</body>
</html>
`;
writeFileSync(join(root, 'index.html'), html);
if (!existsSync(join(root, '.nojekyll'))) writeFileSync(join(root, '.nojekyll'), '');
console.log(`Pages build ready · bundle ${hash}`);

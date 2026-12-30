import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { products } from './catalog.mjs';
import { aboutPage, catalogPage, contactPage, faqPage, homePage, notFoundPage, productPage, projectOrdersPage, projectPage, projects, quotationPage } from './pages.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = join(root, 'dist');
const safeSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const routes = new Map([
  ['/', homePage()],
  ['/catalog/', catalogPage()],
  ['/projects/', projectOrdersPage()],
  ['/about/', aboutPage()],
  ['/faq/', faqPage()],
  ['/contact/', contactPage()],
  ['/quotation/', quotationPage()],
  ['/404/', notFoundPage()],
]);

for (const product of products) {
  if (!safeSlug.test(product.id) || routes.has(`/products/${product.id}/`)) {
    throw new Error(`Invalid or duplicate product ID: ${product.id}`);
  }
  routes.set(`/products/${product.id}/`, productPage(product));
}

for (const project of projects) {
  const route = `/portfolio/${project.id}/`;
  if (!safeSlug.test(project.id) || routes.has(route)
    || ![project.name, project.summary, project.description].every(value => typeof value === 'string' && value.trim())
    || !Array.isArray(project.images) || !project.images.length
    || !project.images.every(image => typeof image.file === 'string' && image.file.startsWith('/assets/') && image.alt)
    || !Array.isArray(project.materials) || !project.materials.length
    || !Array.isArray(project.products) || !project.products.every(id => products.some(product => product.id === id))) {
    throw new Error(`Invalid or duplicate project: ${project.id}`);
  }
  routes.set(route, projectPage(project));
}

const motionBundle = await build({
  entryPoints: [join(root, 'motion-effects.mjs')],
  bundle: true,
  minify: true,
  format: 'esm',
  write: false,
});
const generated = new Map([['/motion-effects.js', motionBundle.outputFiles[0].contents]]);
const entryAssets = ['/styles.css', '/site.js', ...generated.keys()];
const assets = new Set(entryAssets);
for (const asset of entryAssets) {
  const content = generated.get(asset) ?? await readFile(join(root, asset.slice(1)));
  const version = createHash('sha256').update(content).digest('hex').slice(0, 12);
  for (const [route, html] of routes) {
    routes.set(route, html.replaceAll(`"${asset}"`, `"${asset}?v=${version}"`));
  }
}
async function collectAssets(folder) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) await collectAssets(path);
    if (entry.isFile() && /\.(avif|gif|jpe?g|png|svg|webp)$/i.test(entry.name)) {
      assets.add('/' + relative(root, path).replaceAll('\\', '/'));
    }
  }
}
await collectAssets(join(root, 'assets'));

for (const [route, html] of routes) {
  for (const [, target] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (/^(?:https:|tel:)/.test(target)) continue;
    const url = new URL(target, new URL(route, 'http://localhost'));
    if (routes.has(url.pathname)) {
      if (url.hash && !routes.get(url.pathname).includes(`id="${url.hash.slice(1)}"`)) {
        throw new Error(`Missing anchor ${target} in ${route}`);
      }
    } else if (!assets.has(url.pathname) || (!generated.has(url.pathname) && !(await stat(resolve(root, '.' + url.pathname))).isFile())) {
      throw new Error(`Missing asset or route ${target} in ${route}`);
    }
  }
}

for (const [route, html] of routes) {
  const path = join(output, route.slice(1), 'index.html');
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, html, 'utf8');
}
for (const asset of assets) {
  const path = join(output, asset.slice(1));
  await mkdir(dirname(path), { recursive: true });
  if (generated.has(asset)) await writeFile(path, generated.get(asset));
  else await cp(join(root, asset.slice(1)), path);
}
await writeFile(join(output, 'manifest.json'), JSON.stringify({ routes: [...routes.keys()], assets: [...assets] }));
console.log(`Production build: ${routes.size} pages and ${assets.size} assets verified.`);

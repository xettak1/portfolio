#!/usr/bin/env node
/**
 * Build script for ntow-portfolio
 * - Optimizes images (WebP/AVIF + compressed JPEG/PNG)
 * - Minifies CSS and JS
 * - Outputs to dist/ folder ready for deployment
 * - Incremental: unchanged sources are skipped, stale dist files are pruned
 */

import { glob } from 'glob';
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, statSync, readdirSync, rmSync } from 'fs';
import { createHash } from 'crypto';
import { dirname, join, basename, extname, relative } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DIST = join(__dirname, 'dist');
const SRC = __dirname;
const CACHE_FILE = join(__dirname, '.build-cache.json');
const VERSION = 3; // bump to invalidate all cached entries

const written = new Set(); // absolute paths intentionally produced this build

function loadCache() {
  if (existsSync(CACHE_FILE)) {
    try {
      const c = JSON.parse(readFileSync(CACHE_FILE, 'utf-8'));
      if (c.version === VERSION) return c;
    } catch { /* ignore corrupt cache */ }
  }
  return { version: VERSION, entries: {} };
}

function saveCache(cache) {
  const live = {};
  for (const [src, entry] of Object.entries(cache.entries)) {
    if (existsSync(src)) live[src] = entry; // drop entries for deleted sources
  }
  writeFileSync(CACHE_FILE, JSON.stringify({ version: VERSION, entries: live }, null, 2));
}

function hashOf(filePath) {
  try { return createHash('sha1').update(readFileSync(filePath)).digest('hex'); } catch { return null; }
}

function sizeOf(filePath) {
  try { return statSync(filePath).size; } catch { return null; }
}

/** True when source hash matches cache and every output still exists at the recorded size. */
function isUpToDate(entry, srcHash, outSizes) {
  if (!entry || entry.srcHash !== srcHash) return false;
  return Object.entries(outSizes).every(([p, size]) => sizeOf(p) === size);
}

function record(rel, entry) {
  cacheRuntime.entries[rel] = entry;
}

const cacheRuntime = loadCache();

async function optimizeImages() {
  console.log('🖼️  Optimizing images...');

  const imageFiles = await glob('**/*.{jpg,jpeg,png}', { cwd: SRC, ignore: ['dist/**', 'node_modules/**', '.git/**'] });
  let skipped = 0, processed = 0;

  // Pre-create all needed directories to avoid race conditions
  for (const file of imageFiles) {
    mkdirSync(join(DIST, dirname(file)), { recursive: true });
  }

  for (const file of imageFiles) {
    const srcPath = join(SRC, file);
    const distDir = join(DIST, dirname(file));
    const name = basename(file, extname(file));

    const isCertificate = file.startsWith('certs/');
    const isThumbnail = file.startsWith('assets/') && file.includes('demo');
    const skipThumbnailAvif = isThumbnail && process.platform === 'win32';
    const isLogo = file.includes('logo') || file.includes('emblem') || file.includes('crest');
    const isPhoto = file === 'photo.jpg';

    // Transparent PNGs (logos) stay PNG so the transparency survives; everything else becomes JPEG.
    const keepPng = extname(file).toLowerCase() === '.png';
    const outputs = [
      join(distDir, `${name}.${keepPng ? 'png' : 'jpg'}`),
      join(distDir, `${name}.webp`),
      ...(skipThumbnailAvif ? [] : [join(distDir, `${name}.avif`)])
    ];
    outputs.forEach(p => written.add(p));

    const srcHash = hashOf(srcPath);
    const cached = cacheRuntime.entries[srcPath];
    if (cached && cached.outSizes && isUpToDate(cached, srcHash, cached.outSizes)) {
      skipped++;
      continue;
    }

    mkdirSync(distDir, { recursive: true });

    // Logos are shown at most ~150px tall: cap them at 480px so retina screens stay sharp.
    const image = isLogo ? sharp(srcPath).resize({ height: 480, width: 480, fit: 'inside', withoutEnlargement: true }) : sharp(srcPath);

    let jpegQuality = 82, webpQuality = 80, avifQuality = 55;
    if (isCertificate) { jpegQuality = 85; webpQuality = 90; avifQuality = 65; }
    else if (isThumbnail) { jpegQuality = 78; webpQuality = 75; avifQuality = 50; }
    else if (isLogo) { jpegQuality = 90; webpQuality = 95; avifQuality = 70; }
    else if (isPhoto) { jpegQuality = 80; webpQuality = 78; avifQuality = 50; }

    if (keepPng) {
      await image.clone().png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(outputs[0]);
    } else {
      await image.clone()
        .jpeg({ quality: jpegQuality, mozjpeg: true, progressive: true })
        .toFile(outputs[0]);
    }

    await image.clone()
      .webp({ quality: webpQuality, effort: 6, nearLossless: isCertificate })
      .toFile(outputs[1]);

    if (!skipThumbnailAvif) {
      await image.clone()
        .avif({ quality: avifQuality, effort: 9 })
        .toFile(outputs[2]);
    }

    const origSize = sizeOf(srcPath);
    const jpgSize = sizeOf(outputs[0]);
    const webpSize = sizeOf(outputs[1]);
    const avifSize = skipThumbnailAvif ? null : sizeOf(outputs[2]);

    const outSizes = {};
    outputs.forEach(p => { outSizes[p] = sizeOf(p); });
    record(srcPath, { srcHash, outSizes });

    console.log(`  ${file}: ${(origSize/1024).toFixed(1)}KB → JPG:${(jpgSize/1024).toFixed(1)}KB WebP:${(webpSize/1024).toFixed(1)}KB AVIF:${skipThumbnailAvif ? 'skipped' : `${(avifSize/1024).toFixed(1)}KB`} (savings: ${((1-webpSize/origSize)*100).toFixed(0)}%)`);
    processed++;
  }

  if (skipped) console.log(`  ⏭️  Skipped ${skipped} unchanged image(s), processed ${processed}`);
}

async function minifyCSS() {
  console.log('🎨 Minifying CSS...');
  const cssnano = (await import('cssnano')).default;
  const postcss = (await import('postcss')).default;

  const cssFiles = await glob('*.css', { cwd: SRC, ignore: ['dist/**'] });
  let skipped = 0;

  for (const file of cssFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    written.add(distPath);

    const srcHash = hashOf(srcPath);
    const cached = cacheRuntime.entries[srcPath];
    if (cached && cached.distPath === distPath && isUpToDate(cached, srcHash, cached.outSizes)) {
      skipped++;
      continue;
    }

    const css = readFileSync(srcPath, 'utf-8');
    const result = await postcss([cssnano({
      reduceIdents: false,
      zindex: false,
      discardComments: { removeAll: true }
    })]).process(css, { from: srcPath, to: distPath });

    mkdirSync(dirname(distPath), { recursive: true });
    writeFileSync(distPath, result.css);
    record(srcPath, { srcHash, distPath, outSizes: { [distPath]: sizeOf(distPath) } });

    console.log(`  ${file}: ${(css.length/1024).toFixed(1)}KB → ${(result.css.length/1024).toFixed(1)}KB (${((1-result.css.length/css.length)*100).toFixed(0)}% reduction)`);
  }

  if (skipped) console.log(`  ⏭️  Skipped ${skipped} unchanged CSS file(s)`);
}

async function minifyJS() {
  console.log('⚙️  Minifying JS...');
  const { minify } = await import('terser');

  const jsFiles = await glob('*.js', { cwd: SRC, ignore: ['dist/**', 'build.js', 'node_modules/**'] });
  let skipped = 0;

  for (const file of jsFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    written.add(distPath);

    const srcHash = hashOf(srcPath);
    const cached = cacheRuntime.entries[srcPath];
    if (cached && cached.distPath === distPath && isUpToDate(cached, srcHash, cached.outSizes)) {
      skipped++;
      continue;
    }

    const code = readFileSync(srcPath, 'utf-8');
    const result = await minify(code, {
      compress: { passes: 2, ecma: 2020 },
      mangle: { toplevel: false },
      format: { comments: false, ecma: 2020 }
    });

    mkdirSync(dirname(distPath), { recursive: true });
    writeFileSync(distPath, result.code);
    record(srcPath, { srcHash, distPath, outSizes: { [distPath]: sizeOf(distPath) } });

    console.log(`  ${file}: ${(code.length/1024).toFixed(1)}KB → ${(result.code.length/1024).toFixed(1)}KB (${((1-result.code.length/code.length)*100).toFixed(0)}% reduction)`);
  }

  if (skipped) console.log(`  ⏭️  Skipped ${skipped} unchanged JS file(s)`);
}

const PRELOADS = `  <link rel="preload" as="image" href="photo.avif" type="image/avif" fetchpriority="high">
  <link rel="preload" as="image" href="photo.webp" type="image/webp" fetchpriority="high">
  <link rel="preload" as="font" href="https://fonts.gstatic.com/s/sourcesans3/v20/naaF-D7rJzw73S4J3PG0aOevHKLVnNChKtoJ.woff2" crossorigin>
  <link rel="preload" as="font" href="https://fonts.gstatic.com/s/lora/v30/0QIvMX1D_JOuGQBt0gvTJPa7877zwKbA7ZslR3o.woff2" crossorigin>`;

async function copyHTML() {
  console.log('📄 Copying HTML...');
  const htmlFiles = await glob('*.html', { cwd: SRC, ignore: ['dist/**'] });
  let skipped = 0;

  for (const file of htmlFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    written.add(distPath);

    const srcHash = hashOf(srcPath);
    const cached = cacheRuntime.entries[srcPath];
    if (cached && cached.distPath === distPath && isUpToDate(cached, srcHash, cached.outSizes)) {
      skipped++;
      continue;
    }

    let html = readFileSync(srcPath, 'utf-8');
    if (file === 'index.html') {
      html = html.replace('</head>', `${PRELOADS}\n</head>`);
    }

    mkdirSync(dirname(distPath), { recursive: true });
    writeFileSync(distPath, html);
    record(srcPath, { srcHash, distPath, outSizes: { [distPath]: sizeOf(distPath) } });
    console.log(`  ${file}`);
  }

  if (skipped) console.log(`  ⏭️  Skipped ${skipped} unchanged HTML file(s)`);
}

async function copyOtherAssets() {
  console.log('📦 Copying other assets...');
  const otherFiles = await glob('**/*.{pdf,json,ico,svg,xml,txt}', { cwd: SRC, ignore: ['dist/**', 'node_modules/**', '.git/**', 'package*.json', 'resume-source/**'] });
  let skipped = 0;

  for (const file of otherFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    written.add(distPath);

    const srcHash = hashOf(srcPath);
    const cached = cacheRuntime.entries[srcPath];
    if (cached && cached.distPath === distPath && isUpToDate(cached, srcHash, cached.outSizes)) {
      skipped++;
      continue;
    }

    mkdirSync(dirname(distPath), { recursive: true });
    cpSync(srcPath, distPath);
    record(srcPath, { srcHash, distPath, outSizes: { [distPath]: sizeOf(distPath) } });
    console.log(`  ${file}`);
  }

  if (skipped) console.log(`  ⏭️  Skipped ${skipped} unchanged asset(s)`);
}

/** Delete anything in dist that this build did not intentionally produce. */
function pruneStale(dir = DIST) {
  if (!existsSync(dir)) return 0;
  let removed = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      removed += pruneStale(full);
      try { if (readdirSync(full).length === 0) rmSync(full, { recursive: true }); } catch { /* ignore */ }
    } else if (!written.has(full)) {
      rmSync(full, { force: true });
      console.log(`  🗑️  Removed stale: ${relative(DIST, full)}`);
      removed++;
    }
  }
  return removed;
}

async function main() {
  console.log('🚀 Building ntow-portfolio...\n');
  mkdirSync(DIST, { recursive: true });

  await Promise.all([
    optimizeImages(),
    minifyCSS(),
    minifyJS(),
    copyHTML(),
    copyOtherAssets()
  ]);

  const removed = pruneStale();
  saveCache(cacheRuntime);
  if (removed) console.log(`\n🧹 Pruned ${removed} stale file(s) from dist/`);

  console.log('\n✅ Build complete! Output in dist/');
  console.log('📝 Deploy the dist/ folder to Vercel');
}

main().catch(err => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});

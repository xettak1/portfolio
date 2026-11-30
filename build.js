#!/usr/bin/env node
/**
 * Build script for ntow-portfolio
 * - Optimizes images (WebP/AVIF + compressed JPEG/PNG)
 * - Minifies CSS and JS
 * - Outputs to dist/ folder ready for deployment
 * - Incremental: skips unchanged files based on mtime/size
 */

import { glob } from 'glob';
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, statSync } from 'fs';
import { dirname, join, basename, extname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DIST = join(__dirname, 'dist');
const SRC = __dirname;
const CACHE_FILE = join(DIST, '.build-cache.json');

function loadCache() {
  if (existsSync(CACHE_FILE)) {
    try { return JSON.parse(readFileSync(CACHE_FILE, 'utf-8')); } catch { return {}; }
  }
  return {};
}

function saveCache(cache) {
  mkdirSync(DIST, { recursive: true });
  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

function getFileSig(filePath) {
  try {
    const s = statSync(filePath);
    return `${s.mtimeMs}:${s.size}`;
  } catch { return null; }
}

function isUpToDate(cache, srcPath, outputPaths) {
  const srcSig = getFileSig(srcPath);
  if (!srcSig) return false;
  const cached = cache[srcPath];
  if (!cached || cached.srcSig !== srcSig) return false;
  return outputPaths.every(p => existsSync(p) && getFileSig(p) === cached.outSig?.[p]);
}

async function optimizeImages() {
  console.log('🖼️  Optimizing images...');

  const imageFiles = await glob('**/*.{jpg,jpeg,png}', { cwd: SRC, ignore: ['dist/**', 'node_modules/**', '.git/**'] });
  const cache = loadCache();
  let skipped = 0, processed = 0;

  // Pre-create all needed directories to avoid race conditions
  const dirs = new Set(imageFiles.map(f => join(DIST, dirname(f))));
  for (const dir of dirs) {
    mkdirSync(dir, { recursive: true });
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

    const outputs = [
      join(distDir, `${name}.jpg`),
      join(distDir, `${name}.webp`),
      ...(skipThumbnailAvif ? [] : [join(distDir, `${name}.avif`)])
    ];

    if (isUpToDate(cache, srcPath, outputs)) {
      skipped++;
      continue;
    }

    // Ensure output directory exists (defense against race conditions on Windows)
    mkdirSync(distDir, { recursive: true });

    const image = sharp(srcPath);
    const metadata = await image.metadata();

    let jpegQuality = 82, webpQuality = 80, avifQuality = 55;
    if (isCertificate) { jpegQuality = 85; webpQuality = 90; avifQuality = 65; }
    else if (isThumbnail) { jpegQuality = 78; webpQuality = 75; avifQuality = 50; }
    else if (isLogo) { jpegQuality = 90; webpQuality = 95; avifQuality = 70; }
    else if (isPhoto) { jpegQuality = 80; webpQuality = 78; avifQuality = 50; }

    // Optimized JPEG
    await image
      .jpeg({ quality: jpegQuality, mozjpeg: true, progressive: true })
      .toFile(outputs[0]);

    // WebP
    await image
      .webp({ quality: webpQuality, effort: 6, nearLossless: isCertificate })
      .toFile(outputs[1]);

    // AVIF
    if (!skipThumbnailAvif) {
      await image
        .avif({ quality: avifQuality, effort: 9 })
        .toFile(outputs[2]);
    }

    const origSize = statSync(srcPath).size;
    const jpgSize = statSync(outputs[0]).size;
    const webpSize = statSync(outputs[1]).size;
    const avifSize = skipThumbnailAvif ? null : statSync(outputs[2]).size;

    // Update cache
    const outSig = {};
    outputs.forEach(p => { outSig[p] = getFileSig(p); });
    cache[srcPath] = { srcSig: getFileSig(srcPath), outSig };

    console.log(`  ${file}: ${(origSize/1024).toFixed(1)}KB → JPG:${(jpgSize/1024).toFixed(1)}KB WebP:${(webpSize/1024).toFixed(1)}KB AVIF:${skipThumbnailAvif ? 'skipped' : `${(avifSize/1024).toFixed(1)}KB`} (savings: ${((1-webpSize/origSize)*100).toFixed(0)}%)`);
    processed++;
  }

  saveCache(cache);
  if (skipped) console.log(`  ⏭️  Skipped ${skipped} unchanged image(s)`);
}

async function minifyCSS() {
  console.log('🎨 Minifying CSS...');
  const cssnano = (await import('cssnano')).default;
  const postcss = (await import('postcss')).default;

  const cssFiles = await glob('*.css', { cwd: SRC, ignore: ['dist/**'] });

  for (const file of cssFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    const css = readFileSync(srcPath, 'utf-8');

    const result = await postcss([cssnano({
      reduceIdents: false,
      zindex: false,
      discardComments: { removeAll: true }
    })]).process(css, { from: srcPath, to: distPath });

    mkdirSync(dirname(distPath), { recursive: true });
    writeFileSync(distPath, result.css);

    const origSize = css.length;
    const minSize = result.css.length;
    console.log(`  ${file}: ${(origSize/1024).toFixed(1)}KB → ${(minSize/1024).toFixed(1)}KB (${((1-minSize/origSize)*100).toFixed(0)}% reduction)`);
  }
}

async function minifyJS() {
  console.log('⚙️  Minifying JS...');
  const { minify } = await import('terser');

  const jsFiles = await glob('*.js', { cwd: SRC, ignore: ['dist/**', 'build.js', 'node_modules/**'] });

  for (const file of jsFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    const code = readFileSync(srcPath, 'utf-8');

    const result = await minify(code, {
      compress: { passes: 2, ecma: 2020 },
      mangle: { toplevel: false },
      format: { comments: false, ecma: 2020 }
    });

    mkdirSync(dirname(distPath), { recursive: true });
    writeFileSync(distPath, result.code);

    const origSize = code.length;
    const minSize = result.code.length;
    console.log(`  ${file}: ${(origSize/1024).toFixed(1)}KB → ${(minSize/1024).toFixed(1)}KB (${((1-minSize/origSize)*100).toFixed(0)}% reduction)`);
  }
}

async function copyHTML() {
  console.log('📄 Copying HTML...');
  const htmlFiles = await glob('*.html', { cwd: SRC, ignore: ['dist/**'] });

  for (const file of htmlFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    let html = readFileSync(srcPath, 'utf-8');

    // Update asset references to use optimized versions
    // Add preload hints for critical assets
    if (file === 'index.html') {
      // Add preload for hero image and fonts
      const preloads = `  <link rel="preload" as="image" href="photo.avif" type="image/avif" fetchpriority="high">
  <link rel="preload" as="image" href="photo.webp" type="image/webp" fetchpriority="high">
  <link rel="preload" as="font" href="https://fonts.gstatic.com/s/sourcesans3/v20/naaF-D7rJzw73S4J3PG0aOevHKLVnNChKtoJ.woff2" crossorigin>
  <link rel="preload" as="font" href="https://fonts.gstatic.com/s/lora/v30/0QIvMX1D_JOuGQBt0gvTJPa7877zwKbA7ZslR3o.woff2" crossorigin>`;
      html = html.replace('</head>', `${preloads}\n</head>`);
    }

    mkdirSync(dirname(distPath), { recursive: true });
    writeFileSync(distPath, html);
    console.log(`  ${file}`);
  }
}

async function copyOtherAssets() {
  console.log('📦 Copying other assets...');
  const otherFiles = await glob('**/*.{pdf,json,ico,svg,xml,txt}', { cwd: SRC, ignore: ['dist/**', 'node_modules/**', '.git/**', 'package*.json'] });

  for (const file of otherFiles) {
    const srcPath = join(SRC, file);
    const distPath = join(DIST, file);
    mkdirSync(dirname(distPath), { recursive: true });
    cpSync(srcPath, distPath);
    console.log(`  ${file}`);
  }
}

async function main() {
  console.log('🚀 Building ntow-portfolio...\n');

  // Clean dist
  if (existsSync(DIST)) {
    await import('fs/promises').then(fs => fs.rm(DIST, { recursive: true }));
  }
  mkdirSync(DIST, { recursive: true });

  await Promise.all([
    optimizeImages(),
    minifyCSS(),
    minifyJS(),
    copyHTML(),
    copyOtherAssets()
  ]);

  console.log('\n✅ Build complete! Output in dist/');
  console.log('📝 Deploy the dist/ folder to Vercel');
}

main().catch(err => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
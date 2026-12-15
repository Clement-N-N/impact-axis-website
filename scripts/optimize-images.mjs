// Pre-builds resized WebP copies of every photo in public/, so the site never
// sends its own images through Vercel's Image Optimization (a metered quota).
//
// Output: public/_img/<hash>-<width>.webp (git-ignored, rebuilt on every build)
// and lib/image-manifest.json (committed), which lib/image-loader.ts reads to
// pick the right file for each width the browser asks for.
//
// Runs before `next dev` and `next build` (see the pre* scripts in package.json).
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const OUT_DIR = path.join(PUBLIC, "_img");
const MANIFEST = path.join(ROOT, "lib", "image-manifest.json");

// Must cover images.deviceSizes and images.imageSizes in next.config.ts.
const WIDTHS = [96, 192, 384, 640, 828, 1080, 1440, 1920, 2560, 3840];
const QUALITY = 80;
// Photos shown full-screen get a little more quality.
const QUALITY_OVERRIDES = { "/images/hero-team-hd.jpg": 90 };
const RASTER = /\.(jpe?g|png|webp)$/i;

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return full === OUT_DIR ? [] : walk(full);
      return RASTER.test(e.name) ? [full] : [];
    }),
  );
  return files.flat();
}

async function processFile(file) {
  const src = "/" + path.relative(PUBLIC, file).split(path.sep).join("/");
  const quality = QUALITY_OVERRIDES[src] ?? QUALITY;
  const buf = await readFile(file);
  const hash = createHash("sha256").update(buf).update(String(quality)).digest("hex").slice(0, 12);
  const { width: original } = await sharp(buf).metadata();
  const widths = WIDTHS.filter((w) => w < original);
  if (original <= WIDTHS.at(-1)) widths.push(original);
  else widths.push(WIDTHS.at(-1));
  const unique = [...new Set(widths)].sort((a, b) => a - b);
  for (const w of unique) {
    const out = path.join(OUT_DIR, `${hash}-${w}.webp`);
    if (existsSync(out)) continue;
    await sharp(buf).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality, effort: 4 }).toFile(out);
  }
  return [src, { h: hash, w: unique }];
}

async function pool(items, size, fn) {
  const results = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const idx = i++;
        results[idx] = await fn(items[idx]);
      }
    }),
  );
  return results;
}

const started = Date.now();
await mkdir(OUT_DIR, { recursive: true });
const files = (await walk(PUBLIC)).sort();
const entries = await pool(files, Math.max(2, os.availableParallelism?.() ?? 4), processFile);
const manifest = Object.fromEntries(entries);

// Drop files from earlier runs that no longer match any source image.
const keep = new Set(entries.flatMap(([, e]) => e.w.map((w) => `${e.h}-${w}.webp`)));
for (const name of await readdir(OUT_DIR)) {
  if (!keep.has(name)) await rm(path.join(OUT_DIR, name));
}

await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`optimize-images: ${files.length} images, ${keep.size} files, ${((Date.now() - started) / 1000).toFixed(1)}s`);

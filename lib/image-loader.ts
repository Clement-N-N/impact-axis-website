"use client";

// Every next/image goes through this loader instead of Vercel's Image
// Optimization, whose free quota the site was using up.
//  - Photos in public/ use the WebP copies built by scripts/optimize-images.mjs.
//  - Sanity images are resized by Sanity's own image CDN, which is free.
//  - Anything else (SVGs, YouTube thumbnails) is served as it is.
import manifest from "./image-manifest.json";

type Entry = { h: string; w: number[] };
const files = manifest as Record<string, Entry>;

type LoaderProps = { src: string; width: number; quality?: number };

function sanity(src: string, width: number, quality: number) {
  const url = new URL(src);
  const p = url.searchParams;
  const oldW = Number(p.get("w"));
  const oldH = Number(p.get("h"));
  // Keep the crop's shape when the URL asked for a fixed width and height.
  if (oldW && oldH) p.set("h", String(Math.round((oldH * width) / oldW)));
  else if (!p.has("fit")) p.set("fit", "max");
  p.set("w", String(width));
  p.set("q", String(quality));
  p.set("auto", "format");
  return url.toString();
}

export default function imageLoader({ src, width, quality }: LoaderProps) {
  if (src.startsWith("https://cdn.sanity.io/images/")) return sanity(src, width, quality ?? 75);
  const entry = src.startsWith("/") ? files[decodeURI(src.split("?")[0])] : undefined;
  if (!entry) return src;
  // The smallest copy at least as wide as asked for, else the largest there is.
  const w = entry.w.find((n) => n >= width) ?? entry.w[entry.w.length - 1];
  return `/_img/${entry.h}-${w}.webp`;
}

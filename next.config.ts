import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { securityHeaders } from "./lib/security-headers";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  turbopack: {
    root: import.meta.dirname,
  },
  // Nothing is gained by advertising the framework and its version.
  poweredByHeader: false,
  // Applied to every response, so there is no route that answers without them.
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders() },
      // Resized photos are named after a hash of their content, so a changed
      // photo gets a new name and browsers can keep these for a year.
      {
        source: "/_img/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  // /programs was a placeholder; its content lives on What We Do.
  async redirects() {
    return [
      {
        source: "/:locale(en|fr)/programs",
        destination: "/:locale/what-we-do",
        permanent: true,
      },
    ];
  },
  images: {
    // Every image is resized by lib/image-loader.ts (pre-built WebP copies of
    // public/ photos, Sanity's CDN for Sanity images), never by Vercel's
    // metered Image Optimization.
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
    // Widths offered to browsers. scripts/optimize-images.mjs builds a copy
    // at each of these, so the two lists must stay in step.
    deviceSizes: [640, 828, 1080, 1440, 1920, 2560, 3840],
    imageSizes: [96, 192, 384],
    // In case anything ever goes back through the default optimiser.
    minimumCacheTTL: 2678400, // 31 days
    // 75 is the default; 90 is for photos shown large, such as the About
    // page "Why we exist" photo. Next 16 only serves listed qualities.
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
      },
      // YouTube thumbnails for testimonial videos without a photo.
      {
        protocol: "https",
        hostname: "i.ytimg.com",
        pathname: "/vi/**",
      },
    ],
  },
};

export default withNextIntl(nextConfig);

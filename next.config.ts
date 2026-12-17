import type { NextConfig } from "next";
import { blockedRobotsHeader, siteIndexing, stagingHostname } from "./events-original/lib/shared/site-indexing";

const eventsOrigin = process.env.EVENTS_ORIGINAL_ORIGIN ?? "http://127.0.0.1:3271";
const { enabled: indexingEnabled } = siteIndexing();

const nextConfig: NextConfig = {
  images: {
    localPatterns: [
      { pathname: "/art/**", search: "" },
      { pathname: "/images/**", search: "" },
      { pathname: "/cms-media/*", search: "" },
    ],
    remotePatterns: [],
    qualities: [75, 82],
    maximumDiskCacheSize: 128 * 1024 * 1024,
    minimumCacheTTL: 300,
  },
  // The CMS saves whole sections, including up to 100 multi-line descriptions.
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  distDir: process.env.EVENTS_MOUNT_LOCAL === "1" ? ".next/mounted" : ".next",
  async headers() {
    const robots = { key: "X-Robots-Tag", value: blockedRobotsHeader };
    const staging = { type: "host" as const, value: stagingHostname.replaceAll(".", "\\.") + "\\.?" };
    return [{
      source: "/art/book/leaves/:file",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
    }, {
      source: "/:path*",
      ...(indexingEnabled ? { has: [staging] } : {}),
      headers: [robots],
    }];
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/meropriyatiya/:path*", destination: eventsOrigin + "/meropriyatiya/:path*" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [{ source: "/admin/meropriyatiya", destination: "/meropriyatiya/admin", permanent: false }];
  },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;

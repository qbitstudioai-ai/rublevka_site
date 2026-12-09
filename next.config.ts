import type { NextConfig } from "next";

const eventsOrigin = process.env.EVENTS_ORIGINAL_ORIGIN ?? "http://127.0.0.1:3271";

const nextConfig: NextConfig = {
  // The CMS saves whole sections, including up to 100 multi-line descriptions.
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  distDir: process.env.EVENTS_MOUNT_LOCAL === "1" ? ".next/mounted" : ".next",
  async headers() {
    return [{
      source: "/art/book/leaves/:file",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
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

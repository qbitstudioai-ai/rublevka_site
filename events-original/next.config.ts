import type { NextConfig } from "next";
import { ticketPrivateHeaders } from "./lib/ticket";
import { eventsIndexing } from "./lib/shared/site-indexing";

eventsIndexing();

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  basePath: "/meropriyatiya",
  // Минимальная сборка для Docker: .next/standalone/server.js с нужными node_modules.
  output: "standalone",
  images: {
    localPatterns: [
      { pathname: "/meropriyatiya/brand/*", search: "" },
      { pathname: "/meropriyatiya/catalog/*", search: "" },
      { pathname: "/meropriyatiya/media/*", search: "" },
    ],
    remotePatterns: [],
    qualities: [75, 85],
    maximumDiskCacheSize: 64 * 1024 * 1024,
    minimumCacheTTL: 300,
  },
  serverExternalPackages: ["exceljs", "pdfkit"],
  async headers() {
    const headers = Object.entries(ticketPrivateHeaders).map(([key, value]) => ({ key, value }));
    return [
      { source: "/ticket/:path*", headers },
      { source: "/admin/events/:id/registrations/:publicId/ticket/:path*", headers },
      { source: "/payment/:path*", headers },
    ];
  },
  experimental: {
    serverActions: {
      // Загрузка фотографий в админпанели: до 10 МБ на файл, до ~28 МБ за одно сохранение.
      bodySizeLimit: "30mb",
    },
  },
};

export default nextConfig;

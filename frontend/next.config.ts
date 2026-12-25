import type { NextConfig } from "next";

// The browser calls /api/*. Next forwards it to the Python backend, so the Sarvam key stays on that server.
const BACKEND = process.env.BACKEND_URL || "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  turbopack: { root: import.meta.dirname, rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  // Online, the pages are built as plain files and the Python server hands them out next to /api.
  ...(process.env.STATIC_SITE
    ? { output: "export" as const }
    : { rewrites: async () => [{ source: "/api/:path*", destination: `${BACKEND}/api/:path*` }] }),
};
export default nextConfig;

import type { NextConfig } from "next";
import packageJson from "./package.json";
import { buildStaticSecurityHeaders } from "./src/features/server-guard/security-headers.ts";

const nextConfig: NextConfig = {
  // Inlined at build time: the sidebar shows the version next to the brand.
  env: { APP_VERSION: packageJson.version },
  // Loaded on demand by render_page; bundling would break its browser lookup.
  serverExternalPackages: ["playwright-core"],
  experimental: {
    optimizePackageImports: ["@heroui/react"],
  },
  // The CSP is per request (nonce), so src/proxy.ts sets it; only the
  // request-independent hardening headers live here.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: buildStaticSecurityHeaders(),
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
      {
        source: "/openbot-icon.svg",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/icon/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

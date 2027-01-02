import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Do not let `next dev` write instructions for AI agents in the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        // No other site may show this one inside a frame.
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
  // The repository has two package-lock files. This one is the site.
  turbopack: { root: import.meta.dirname },
};

export default config;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Invoice scans can be a few MB. Allow a generous but bounded body size.
  experimental: {
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;

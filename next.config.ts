import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  // Sandbox / tunnel preview hosts must be allowed to load dev assets and HMR,
  // otherwise the proxied preview renders a blank page in development.
  allowedDevOrigins: ["*.e2b.app", "*.e2b.dev", "localhost", "127.0.0.1"],
};

export default nextConfig;

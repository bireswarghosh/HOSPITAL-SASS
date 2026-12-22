import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  // Node-only packages used by MRD extraction/storage must not be bundled.
  serverExternalPackages: ['pdfjs-dist', '@napi-rs/canvas', 'tesseract.js', '@aws-sdk/client-s3'],
  // Allow Cloudflare Tunnel dev origin so HMR websocket upgrade isn't blocked.
  // Without this, wss://lords.appstromed.com/_next/hmr fails behind the tunnel.
  allowedDevOrigins: ["lords.appstromed.com", "*.appstromed.com"],
};

export default nextConfig;

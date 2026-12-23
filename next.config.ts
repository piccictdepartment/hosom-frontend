import { networkInterfaces } from 'node:os';
import type { NextConfig } from 'next';

function getLanDevOrigins(): string[] {
  const origins = new Set<string>();

  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      const family = String(address.family);
      if ((family === 'IPv4' || family === '4') && !address.internal) {
        origins.add(address.address);
      }
    }
  }

  return [...origins];
}

const nextConfig: NextConfig = {
  // Next.js 16 blocks /_next assets and HMR unless the browser host is allowlisted.
  // Without this, another PC opening http://<LAN-IP>:3000 gets HTML only: forms never hydrate.
  allowedDevOrigins: getLanDevOrigins(),
  turbopack: {
    root: process.cwd(),
  },
  experimental: {
    useTypeScriptCli: false,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(), display-capture=()' }],
      },
    ];
  },
};

export default nextConfig;

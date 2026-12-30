import { networkInterfaces } from 'node:os';
import type { NextConfig } from 'next';

function getLanDevOrigins(): string[] {
  const origins = new Set<string>();

  // Prefer an explicit value for machines whose network address changes while
  // Next is running (or whose interfaces are hidden from the dev process).
  for (const host of (process.env.HOSOM_LAN_HOSTS ?? '').split(',')) {
    const value = host.trim().toLowerCase();
    if (value) origins.add(value);
  }

  // Some build environments do not allow enumerating network interfaces.
  let interfaces: ReturnType<typeof networkInterfaces> = {};
  try {
    interfaces = networkInterfaces();
  } catch {
    // Explicit HOSOM_LAN_HOSTS values above still work in restricted environments.
  }

  for (const addresses of Object.values(interfaces)) {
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

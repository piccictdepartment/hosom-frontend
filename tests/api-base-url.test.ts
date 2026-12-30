import { afterEach, describe, expect, it, vi } from 'vitest';

describe('getApiBaseUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('rewrites a stale LAN backend host to the page host', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://192.168.164.76:4000');
    vi.resetModules();
    const { getApiBaseUrl } = await import('@/lib/api');

    expect(window.location.hostname).toBe('localhost');
    expect(getApiBaseUrl()).toBe('http://localhost:4000');
  });

  it('uses the page origin on the local HTTPS gateway', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://192.168.164.76:4000');
    vi.resetModules();
    const { getApiBaseUrl } = await import('@/lib/api');
    const original = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...original, protocol: 'https:', hostname: '192.168.180.76', origin: 'https://192.168.180.76:3443' },
    });

    expect(getApiBaseUrl()).toBe('https://192.168.180.76:3443');

    Object.defineProperty(window, 'location', { configurable: true, value: original });
  });

  it('uses the configured backend on a hosted HTTPS page', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.org');
    vi.resetModules();
    const { getApiBaseUrl } = await import('@/lib/api');
    const original = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...original, protocol: 'https:', hostname: 'www.example.org', origin: 'https://www.example.org' },
    });

    expect(getApiBaseUrl()).toBe('https://api.example.org');

    Object.defineProperty(window, 'location', { configurable: true, value: original });
  });
});

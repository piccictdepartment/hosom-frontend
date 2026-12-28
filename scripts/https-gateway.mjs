#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const certDir = path.join(root, 'certificates');
const frontendPort = Number(process.env.HOSOM_FRONTEND_PORT || 3000);
const apiPort = Number(process.env.HOSOM_API_PORT || 4000);
const httpsPort = Number(process.env.HOSOM_HTTPS_PORT || 3443);
const host = process.env.HOSOM_HTTPS_HOST || '0.0.0.0';

function lanAddresses() {
  const addresses = new Set(['127.0.0.1']);
  for (const list of Object.values(networkInterfaces())) {
    for (const address of list ?? []) {
      const family = String(address.family);
      if ((family === 'IPv4' || family === '4') && !address.internal) addresses.add(address.address);
    }
  }
  return [...addresses];
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr || result.stdout || result.error}`);
  }
  return result;
}

function sanConfig(addresses) {
  const lines = [
    '[req]',
    'distinguished_name = req_distinguished_name',
    'x509_extensions = v3_req',
    'prompt = no',
    '[req_distinguished_name]',
    'CN = HOSOM local',
    '[v3_req]',
    'basicConstraints = CA:FALSE',
    'keyUsage = digitalSignature, keyEncipherment',
    'extendedKeyUsage = serverAuth',
    'subjectAltName = @alt_names',
    '[alt_names]',
    'DNS.1 = localhost',
  ];
  addresses.forEach((address, index) => {
    lines.push(`IP.${index + 1} = ${address}`);
  });
  return `${lines.join('\n')}\n`;
}

function ensureCertificates() {
  mkdirSync(certDir, { recursive: true });
  const addresses = lanAddresses();
  const marker = path.join(certDir, 'hosts.txt');
  const needed = ['localhost', ...addresses].join(',');
  const caKey = path.join(certDir, 'ca-key.pem');
  const caCert = path.join(certDir, 'ca.pem');
  const serverKey = path.join(certDir, 'server-key.pem');
  const serverCert = path.join(certDir, 'server.pem');
  const current = existsSync(marker) ? readFileSync(marker, 'utf8').trim() : '';
  if (current === needed && existsSync(caCert) && existsSync(serverCert) && existsSync(serverKey)) {
    return { caCert, serverKey, serverCert, addresses };
  }

  if (!existsSync(caKey) || !existsSync(caCert)) {
    run('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
      '-keyout', caKey, '-out', caCert, '-days', '825',
      '-subj', '/CN=HOSOM Local Development CA',
      '-addext', 'basicConstraints=critical,CA:TRUE',
      '-addext', 'keyUsage=critical,keyCertSign,cRLSign',
    ]);
  }

  const cnf = path.join(certDir, 'server.cnf');
  const csr = path.join(certDir, 'server.csr');
  writeFileSync(cnf, sanConfig(addresses));
  run('openssl', ['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-keyout', serverKey, '-out', csr, '-config', cnf]);
  run('openssl', [
    'x509', '-req', '-in', csr, '-CA', caCert, '-CAkey', caKey, '-CAcreateserial',
    '-out', serverCert, '-days', '825', '-extfile', cnf, '-extensions', 'v3_req',
  ]);
  writeFileSync(marker, `${needed}\n`);
  return { caCert, serverKey, serverCert, addresses };
}

async function downloadPackage(dest) {
  const downloaded = spawnSync('apt-get', ['download', 'libnss3-tools'], { cwd: path.dirname(dest), encoding: 'utf8' });
  if (downloaded.status === 0) {
    const match = downloaded.stdout.match(/libnss3-tools_.*\.deb/);
    const files = spawnSync('bash', ['-lc', 'ls libnss3-tools_*.deb'], { cwd: path.dirname(dest), encoding: 'utf8' });
    const name = (files.stdout || '').trim().split('\n')[0];
    if (name) return path.join(path.dirname(dest), name);
  }

  const list = spawnSync('apt-cache', ['show', 'libnss3-tools'], { encoding: 'utf8' });
  const version = list.stdout?.match(/^Version: (.+)$/m)?.[1];
  const arch = spawnSync('dpkg', ['--print-architecture'], { encoding: 'utf8' }).stdout.trim() || 'amd64';
  if (!version) throw new Error('libnss3-tools package was not found');
  const url = `http://archive.ubuntu.com/ubuntu/pool/main/n/nss/libnss3-tools_${version}_${arch}.deb`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download ${url}`);
  writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
  return dest;
}

async function localCertutil() {
  const found = spawnSync('bash', ['-lc', 'command -v certutil'], { encoding: 'utf8' });
  if (found.status === 0 && found.stdout.trim()) return found.stdout.trim();

  const toolsDir = path.join(root, '.local-certutil');
  const binary = path.join(toolsDir, 'usr/bin/certutil');
  if (existsSync(binary)) return binary;

  mkdirSync(toolsDir, { recursive: true });
  try {
    const deb = await downloadPackage(path.join(toolsDir, 'libnss3-tools.deb'));
    run('dpkg-deb', ['-x', deb, toolsDir]);
    return existsSync(binary) ? binary : null;
  } catch (error) {
    console.warn('Could not fetch a local certutil binary.', error);
    return null;
  }
}

async function trustCa(caCert) {
  const nssdb = path.join(process.env.HOME || '', '.pki/nssdb');
  if (!nssdb.startsWith('/') || !existsSync(path.dirname(nssdb))) return false;
  mkdirSync(nssdb, { recursive: true });
  const certutil = await localCertutil();
  if (!certutil) return false;
  spawnSync(certutil, ['-d', `sql:${nssdb}`, '-N', '--empty-password'], { encoding: 'utf8' });
  spawnSync(certutil, ['-d', `sql:${nssdb}`, '-D', '-n', 'HOSOM Local Development CA'], { encoding: 'utf8' });
  const added = spawnSync(certutil, ['-d', `sql:${nssdb}`, '-A', '-t', 'C,,', '-n', 'HOSOM Local Development CA', '-i', caCert], { encoding: 'utf8' });
  return added.status === 0;
}

function targetPort(url = '/') {
  return url.startsWith('/api') || url.startsWith('/health') || url.startsWith('/ready') ? apiPort : frontendPort;
}

function proxyHttp(req, res) {
  const port = targetPort(req.url);
  const headers = { ...req.headers, host: req.headers.host };
  const upstream = http.request(
    { hostname: '127.0.0.1', port, path: req.url, method: req.method, headers },
    (incoming) => {
      res.writeHead(incoming.statusCode ?? 502, incoming.headers);
      incoming.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('HOSOM HTTPS gateway could not reach the local app.');
  });
  req.pipe(upstream);
}

function proxyUpgrade(req, socket, head) {
  const port = targetPort(req.url);
  const upstream = net.connect(port, '127.0.0.1', () => {
    const lines = [`${req.method} ${req.url} HTTP/1.1`];
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      lines.push(`${key}: ${Array.isArray(value) ? value.join(', ') : value}`);
    }
    upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
}

const certs = ensureCertificates();
const trusted = await trustCa(certs.caCert);
const server = https.createServer(
  { key: readFileSync(certs.serverKey), cert: readFileSync(certs.serverCert) },
  proxyHttp,
);
server.on('upgrade', proxyUpgrade);
server.listen(httpsPort, host, () => {
  const urls = ['localhost', ...certs.addresses.filter((address) => address !== '127.0.0.1')].map(
    (name) => `https://${name}:${httpsPort}`,
  );
  console.info(`HOSOM HTTPS gateway listening on ${host}:${httpsPort}`);
  for (const url of urls) console.info(`  ${url}`);
  console.info(trusted ? 'Local CA trusted in the browser certificate store.' : 'Open the HTTPS URL and accept the local certificate if the browser asks.');
});

import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, readFileSync, renameSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';

const root = resolve(import.meta.dirname, '..');
const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, i, list) => {
  if (value.startsWith('--')) pairs.push([value.slice(2), list[i + 1]?.startsWith('--') ? true : list[i + 1]]);
  return pairs;
}, []));
const fail = (message) => { console.error(message); process.exit(1); };
const gameId = args.game;
const packageId = args.id;
const version = args.version;
const source = args.source;
const target = args.target;
const standalone = args.standalone === true;
if (![gameId, packageId].every(v => typeof v === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(v))) fail('Use lowercase game and package IDs (letters, numbers, hyphens).');
if (typeof version !== 'string' || !/^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z0-9.-]+)?$/.test(version)) fail('Use a semantic version such as 1.0.0.');
if (typeof source !== 'string' || !existsSync(source)) fail('Source file does not exist.');
if (typeof target !== 'string' || target.includes('\\') || target.startsWith('/') || !target.split('/').every(p => p && p !== '.' && p !== '..' && /^[A-Za-z0-9._ -]+$/.test(p))) fail('Target must be a safe relative path.');
const catalogPath = join(root, 'catalog.json');
const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.packages)) fail('Unsupported catalog format.');
if (catalog.packages.some(p => p.gameId === gameId && p.packageId === packageId && p.version === version)) fail('This package version already exists.');
const key = randomBytes(32);
const nonce = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm', key, nonce);
const plainHash = createHash('sha256');
const cipherHash = createHash('sha256');
let plainBytes = 0;
let cipherBytes = 0;
const tmp = join(root, `.${process.pid}.${Date.now()}.tmp`);
const counter = new Transform({ transform(chunk, _encoding, cb) { plainHash.update(chunk); plainBytes += chunk.length; cb(null, chunk); } });
const encrypted = new Transform({ transform(chunk, _encoding, cb) { cipherHash.update(chunk); cipherBytes += chunk.length; cb(null, chunk); } });
try {
  await pipeline(createReadStream(source), counter, cipher, encrypted, createWriteStream(tmp, { flags: 'wx' }));
  const tag = cipher.getAuthTag();
  const sha = cipherHash.digest('hex');
  const objectPath = join(root, 'objects', sha.slice(0, 2), `${sha}.enc`);
  mkdirSync(dirname(objectPath), { recursive: true });
  renameSync(tmp, objectPath);
  const entry = { gameId, packageId, version, target, launch: standalone ? 'standalone' : 'managed', cipherSha256: sha, cipherBytes, plainSha256: plainHash.digest('hex'), plainBytes, nonce: nonce.toString('hex'), tag: tag.toString('hex') };
  catalog.packages.push(entry);
  catalog.packages.sort((a, b) => `${a.gameId}/${a.packageId}/${a.version}`.localeCompare(`${b.gameId}/${b.packageId}/${b.version}`));
  const keysPath = join(root, 'keys.local.json');
  const keys = existsSync(keysPath) ? JSON.parse(readFileSync(keysPath, 'utf8')) : {};
  keys[sha] = key.toString('hex');
  writeFileSync(keysPath, JSON.stringify(keys, null, 2) + '\n', { flag: 'w', mode: 0o600 });
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
  console.log(`Packed ${gameId}/${packageId}@${version} as ${sha}.enc`);
  console.log(`Key saved only in ignored ${keysPath}. Back it up before publishing.`);
} catch (error) {
  rmSync(tmp, { force: true });
  fail(error instanceof Error ? error.message : String(error));
}

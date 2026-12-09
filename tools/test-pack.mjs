import assert from 'node:assert/strict';
import { createDecipheriv, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const temp = mkdtempSync(join(tmpdir(), 'splitsync-pack-'));
try {
  const tools = join(temp, 'tools');
  mkdirSync(tools);
  const packer = resolve(import.meta.dirname, 'pack.mjs');
  writeFileSync(join(tools, 'pack.mjs'), readFileSync(packer));
  writeFileSync(join(temp, 'catalog.json'), JSON.stringify({ schemaVersion: 1, packages: [] }));
  const source = join(temp, 'mod.bps');
  const content = Buffer.from('BPS1sample mod payload');
  writeFileSync(source, content);
  const base = createHash('sha256').update('base ROM').digest('hex');
  execFileSync(process.execPath, [join(tools, 'pack.mjs'), '--game', 'yoshis-island', '--id', 'sample', '--version', '1.0.0', '--source', source, '--target', 'patched/game.sfc', '--patch-base-sha256', base], { stdio: 'ignore' });
  const catalog = JSON.parse(readFileSync(join(temp, 'catalog.json'), 'utf8'));
  assert.equal(catalog.packages.length, 1);
  const p = catalog.packages[0];
  assert.equal(p.installKind, 'bps-patch');
  assert.equal(p.baseSha256, base);
  const encrypted = readFileSync(join(temp, 'objects', p.cipherSha256.slice(0, 2), `${p.cipherSha256}.enc`));
  assert.equal(createHash('sha256').update(encrypted).digest('hex'), p.cipherSha256);
  const key = JSON.parse(readFileSync(join(temp, 'keys.local.json'), 'utf8'))[p.cipherSha256];
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(p.nonce, 'hex'));
  decipher.setAuthTag(Buffer.from(p.tag, 'hex'));
  assert.deepEqual(Buffer.concat([decipher.update(encrypted), decipher.final()]), content);
  const rom = join(temp, 'game.sfc');
  writeFileSync(rom, content);
  assert.throws(() => execFileSync(process.execPath, [join(tools, 'pack.mjs'), '--game', 'yoshis-island', '--id', 'bad', '--version', '1.0.0', '--source', rom, '--target', 'game.sfc'], { stdio: 'ignore' }));
  console.log('Package encryption, catalog metadata, decryption and ROM rejection passed.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}

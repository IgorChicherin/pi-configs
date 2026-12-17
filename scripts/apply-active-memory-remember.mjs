// Local, version- and source-guarded patch; no package download or provider calls.
import { readFile, copyFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = process.argv[2] ?? join(homedir(), '.pi/agent/npm/node_modules/pi-active-memory');
const patch = JSON.parse(await readFile(new URL('../patches/pi-active-memory-1.9.0-remember.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
if (pkg.name !== 'pi-active-memory' || pkg.version !== patch.version) {
  throw new Error('This patch requires pi-active-memory 1.9.0; review it before upgrading.');
}
const path = join(root, 'src/index.ts');
const source = await readFile(path, 'utf8');
const hash = text => createHash('sha256').update(text).digest('hex');
if (hash(source) === patch.afterSha256) {
  console.log('/remember patch already applied');
} else {
  if (hash(source) !== patch.beforeSha256) throw new Error('Unexpected index.ts contents; refusing to overwrite local changes.');
  const updated = source.replace(patch.oldText, patch.newText);
  if (hash(updated) !== patch.afterSha256) throw new Error('Patch output checksum mismatch');
  const backup = `${path}.remember-1.9.0.bak`;
  try {
    await copyFile(path, backup, constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (hash(await readFile(backup, 'utf8')) !== patch.beforeSha256) throw new Error('Existing backup differs; refusing to overwrite it.');
  }
  await writeFile(path, updated);
  console.log('Applied /remember patch; run /reload or restart Pi.');
}

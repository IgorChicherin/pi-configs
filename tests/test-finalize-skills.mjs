import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const home = await mkdtemp(join(tmpdir(), 'pi-skill-check-'));
try {
  const names = ['lplan', 'grill-me', 'grill-with-docs', 'grilling', 'domain-modeling'];
  for (const name of names) {
    const path = join(home, '.agents/skills', name);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, 'SKILL.md'), `---\nname: ${name}\ndescription: test\n${name.startsWith('grill-') ? 'disable-model-invocation: true\n' : ''}---\n`);
  }
  await writeFile(join(home, '.agents/.skill-lock.json'), JSON.stringify({ skills: {
    ...Object.fromEntries(names.filter(name => name !== 'lplan').map(name => [name, { source: 'mattpocock/skills' }])),
    'ask-matt': { source: 'mattpocock/skills' },
    'find-skills': { source: 'vercel-labs/skills' },
    lplan: { source: 'lucasmeijer/lucas-skills' },
  }}));
  const bin = join(home, 'bin');
  await mkdir(bin);
  const mock = join(bin, process.platform === 'win32' ? 'npx.cmd' : 'npx');
  await writeFile(mock, process.platform === 'win32'
    ? '@echo off\necho %* > "%~dp0calls.txt"\n'
    : '#!/bin/sh\nprintf "%s" "$*" > "$(dirname "$0")/calls.txt"\n');
  if (process.platform !== 'win32') {
    const { chmod } = await import('node:fs/promises');
    await chmod(mock, 0o755);
  }
  const script = fileURLToPath(new URL('../scripts/finalize-skills.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, home],
    { encoding: 'utf8', env: { ...process.env, PATH: `${bin}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH}` } });
  assert.equal(result.status, 0, result.stderr);
  const args = await readFile(join(bin, 'calls.txt'), 'utf8');
  assert.match(args, /skills remove ask-matt --global --agent pi --yes/);
  assert.doesNotMatch(args, /find-skills|grilling|domain-modeling/);
  for (const name of ['lplan', 'grilling', 'domain-modeling']) {
    assert.match(await readFile(join(home, '.agents/skills', name, 'SKILL.md'), 'utf8'), /disable-model-invocation: true/);
  }
  console.log('PASS: only Matt extras pruned; support skills and lplan command-only');
} finally {
  await rm(home, { recursive: true, force: true });
}

// Run after selective installs. Removes only lock-tracked Matt Pocock extras.
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

const home = process.argv[2] ?? homedir();
const skill = join(home, '.agents/skills/lplan/SKILL.md');
const content = await readFile(skill, 'utf8');
if (!content.startsWith('---\nname: lplan\n') || !content.includes('\n---\n')) throw new Error('Unexpected lplan skill; refusing to edit');
if (!/^disable-model-invocation: true$/m.test(content)) {
  await writeFile(skill, content.replace(/^name: lplan$/m, 'name: lplan\ndisable-model-invocation: true'));
}
for (const name of ['grilling', 'domain-modeling']) {
  const path = join(home, '.agents/skills', name, 'SKILL.md');
  const text = await readFile(path, 'utf8');
  if (!text.startsWith(`---\nname: ${name}\n`)) throw new Error(`Unexpected ${name} skill; refusing to edit`);
  if (!/^disable-model-invocation: true$/m.test(text)) {
    await writeFile(path, text.replace(`name: ${name}\n`, `name: ${name}\ndisable-model-invocation: true\n`));
  }
}
const lock = JSON.parse(await readFile(join(home, '.agents/.skill-lock.json'), 'utf8'));
const keep = new Set(['grill-me', 'grill-with-docs', 'grilling', 'domain-modeling']);
for (const name of keep) {
  if (lock.skills?.[name]?.source !== 'mattpocock/skills') throw new Error(`Missing Matt Pocock dependency: ${name}`);
}
const extras = Object.entries(lock.skills)
  .filter(([name, entry]) => entry.source === 'mattpocock/skills' && !keep.has(name))
  .map(([name]) => name);
if (extras.some(name => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))) throw new Error('Unsafe skill name in lock');
if (extras.length) {
  const args = ['--yes', 'skills', 'remove', ...extras, '--global', '--agent', 'pi', '--yes'];
  const result = process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `npx ${args.join(' ')}`], { stdio: 'inherit' })
    : spawnSync('npx', args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Skills removal failed (exit ${result.status})`);
}
console.log(`lplan command-only; removed ${extras.length} Matt Pocock extras; kept four grilling skills.`);

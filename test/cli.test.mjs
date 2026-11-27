import { deepEqual, doesNotMatch, equal, match } from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

function cli(args, input) {
  return spawnSync(process.execPath, [entry, ...args], { input, encoding: 'utf8' });
}

test('keeps JSON stdout separate from the report', () => {
  const result = cli(['-', '--report'], '[{"name":"fake"},{"name":"demo"}]');
  equal(result.status, 0, result.stderr);
  deepEqual(JSON.parse(result.stdout), [{ name: '[string]' }]);
  equal(JSON.parse(result.stderr).removedArrayItems, 1);
});

test('invalid JSON does not echo the captured payload', () => {
  const result = cli(['-'], '{"identifier":"private-example-value", invalid}');
  equal(result.status, 1);
  equal(result.stdout, '');
  match(result.stderr, /valid UTF-8 JSON/);
  doesNotMatch(result.stderr, /private-example-value/);
});

test('reports the requested filename when the input is missing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fixture-press-test-'));
  try {
    const result = cli([join(dir, 'missing.json')]);
    equal(result.status, 1);
    equal(result.stdout, '');
    match(result.stderr, /Input file not found: .*missing\.json/);
    match(result.stderr, /Check the filename or pass an absolute path/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('rejects invalid UTF-8', () => {
  const result = cli(['-'], Buffer.from([0x22, 0xa0, 0x22]));
  equal(result.status, 1);
  match(result.stderr, /valid UTF-8 JSON/);
});

test('writes a new file and refuses to overwrite a fixture', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fixture-press-test-'));

  try {
    const input = join(dir, 'input.json');
    const path = join(dir, 'output.json');
    await writeFile(input, '[1, 2, 3]');

    const create = cli([input, '-o', path]);
    equal(create.status, 0, create.stderr);
    equal(create.stdout, '');
    equal(await readFile(path, 'utf8'), '[\n  0\n]\n');

    const existing = cli(['-', '-o', path], '[null]');
    equal(existing.status, 1);
    match(existing.stderr, /already exists/);
    equal(await readFile(path, 'utf8'), '[\n  0\n]\n');
    deepEqual((await readdir(dir)).sort(), ['input.json', 'output.json']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

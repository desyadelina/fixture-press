#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { link, open, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { FixtureError, press } from './index.ts';
import type { JsonValue } from './index.ts';

const MAX_BYTES = 8 * 1024 * 1024;

const HELP = [
  'Usage: fixture-press <file.json | -> [options]',
  '',
  'Keep representative JSON rows and scrub scalar values.',
  'Use - to read from stdin.',
  '',
  '  --keep <pointer>     Preserve a scalar and group rows by its value. Repeatable.',
  '  --samples <n>       Keep up to n items of each shape in an array. Default: 1.',
  '  --preserve-values   Copy scalar values from chosen rows without scrubbing.',
  '  --report            Write JSON statistics to stderr.',
  '  --output, -o <path> Write the fixture to a new file. Default: stdout.',
  '  --help, -h          Show this help.',
  '',
].join('\n');

async function readInput(file: string): Promise<JsonValue> {
  const stream = file === '-' ? process.stdin : createReadStream(file);
  const chunks: Buffer[] = [];
  let bytes = 0;

  try {
    for await (const chunk of stream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > MAX_BYTES) throw new FixtureError('Input exceeds the 8 MiB limit.');
      chunks.push(buffer);
    }
  } catch (error) {
    if (error instanceof FixtureError) throw error;
    if (file === '-') throw new FixtureError('Could not read standard input.');
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      throw new FixtureError(`Input file not found: ${JSON.stringify(file)}. Check the filename or pass an absolute path.`);
    }
    throw new FixtureError(`Could not read input file: ${JSON.stringify(file)}.`);
  }

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    return JSON.parse(text) as JsonValue;
  } catch {
    // V8 parse errors can contain excerpts of the original input.
    throw new FixtureError('Input must be a valid UTF-8 JSON document.');
  }
}

async function writeOutput(path: string, contents: string): Promise<void> {
  const temporary = join(dirname(path), '.fixture-press-' + randomUUID() + '.tmp');
  let ownsTemporary = false;
  try {
    const handle = await open(temporary, 'wx', 0o600);
    ownsTemporary = true;
    try {
      await handle.writeFile(contents);
    } finally {
      await handle.close();
    }
    await link(temporary, path);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST') {
      throw new FixtureError('Output already exists. Choose a new filename.');
    }
    throw new FixtureError('Could not write the output file. Check the directory and filesystem permissions.');
  } finally {
    if (ownsTemporary) await unlink(temporary).catch(() => {});
  }
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      keep: { type: 'string', multiple: true },
      samples: { type: 'string' },
      'preserve-values': { type: 'boolean' },
      report: { type: 'boolean' },
      output: { type: 'string', short: 'o' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) {
    process.stdout.write(HELP);
    return;
  }

  if (positionals.length !== 1) {
    throw new FixtureError('Pass one JSON file or - for stdin. See --help.');
  }

  if (values.samples !== undefined && !/^[1-9]\d?$/.test(values.samples)) {
    throw new FixtureError('Samples must be an integer from 1 to 20.');
  }

  const input = await readInput(positionals[0]!);
  const { fixture, report } = press(input, {
    keep: values.keep ?? [],
    samples: values.samples === undefined ? 1 : Number(values.samples),
    preserveValues: values['preserve-values'] ?? false,
  });

  const contents = JSON.stringify(fixture, null, 2) + '\n';
  if (values.output === undefined) {
    process.stdout.write(contents);
  } else {
    await writeOutput(values.output, contents);
  }

  if (values.report) process.stderr.write(JSON.stringify(report, null, 2) + '\n');
}

process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  process.stderr.write('fixture-press: could not write to stdout.\n');
  process.exitCode = 1;
});

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unexpected failure.';
  process.stderr.write('fixture-press: ' + message + '\n');
  process.exitCode = 1;
});

# Fixture Press

Turn large JSON responses into small test fixtures while keeping distinct cases. Use it when a captured API response has enough variety for your tests but too many rows to keep in the repo.

The built-in demo reduces **61 orders to 3**. It keeps one paid, one refunded, and one failed order. Paid and refunded orders have the same fields, so the demo uses `--keep` to preserve both statuses.

## Quick start

From a checkout with Node.js 22.18 or newer, run the demo:

```sh
npm run demo
```

To write a fixture from a JSON file, try the included [sample orders](examples/orders.json):

```sh
node src/cli.ts examples/orders.json --keep "/orders/*/status" --output orders.fixture.json --report
```

The command creates `orders.fixture.json` in the current directory. Choose a new output path for a second run, or omit `--output` to print the fixture. The report goes to stderr, so stdout stays valid JSON.

To use your own data, replace `examples/orders.json` with the path to your JSON file. If your input is a top-level array, use `"/*/status"`. Omit `--keep` if structure alone is enough for your test.

## What stays in the fixture

By default, Fixture Press keeps the first item of each shape in every array. Different object keys or field types count as different shapes. It replaces strings, numbers, and booleans with `"[string]"`, `0`, and `false`, respectively. Null stays null.

| Option | What it does |
| --- | --- |
| `--keep <pointer>` | Preserves a scalar and groups matching rows by its value. Repeat for multiple fields. |
| `--samples <n>` | Keeps up to `n` items per shape, in input order. Defaults to 1, with a maximum of 20. |
| `--preserve-values` | Keeps the original scalar values in the selected rows. |
| `--output <path>` | Writes a new file. The destination filesystem must support hard links. |
| `--report` | Prints counts and selector matches to stderr. |

Object keys are copied as written. Review keys and preserved values before sharing a fixture. If your tests rely on unique IDs, totals, or relationships between fields, check those after reduction.

See [the usage guide](docs/usage.md) for selector syntax, limits, and an MSW example.

## Build and test

```sh
npm ci
npm run check
npm test
npm run build
```

Run `npm pack` to build a local tarball. The package provides the `fixture-press` command and an ESM API. After installing the tarball, you can call `press` from JavaScript or TypeScript:

```ts
import { press } from '@desyadelina/fixture-press';

const { fixture } = press(
  [{ status: 'paid', id: 'order-101' }, { status: 'refunded', id: 'order-102' }],
  { keep: ['/*/status'] },
);
```

[MIT License](LICENSE)

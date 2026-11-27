# Working with fixtures

## Keep values your tests depend on

Keep a field when your app behaves differently depending on its value. For example, a paid order and a refunded order may have the same keys but appear differently in the UI.

| Input path | Selector |
| --- | --- |
| Status in a top-level array of orders | `/*/status` |
| Status in an array under an `orders` property | `/orders/*/status` |
| Type of each message in each conversation | `/conversations/*/messages/*/type` |
| Literal `team/name` property | `/team~1name` |

The wildcard applies to array items. It never matches an object key. Use `~2` to address a property literally named `*`. Positional indexes inside arrays are intentionally absent from the selector language because reduction can shift them.

For values that need to stay the same across references, add explicit fixture data after reduction or supply the reference fields as keep selectors when the source values are suitable to share.

## Generate and use a mock fixture

```sh
node src/cli.ts examples/orders.json --keep "/orders/*/status" --output orders.fixture.json
```

For example, an app using MSW can import the generated fixture:

```ts
import { http, HttpResponse } from 'msw';
import orders from './orders.fixture.json';

export const handlers = [
  http.get('/api/orders', () => HttpResponse.json(orders)),
];
```

Replace synthetic IDs or quantities if downstream code requires them to be meaningful. Prefer input with fictional values if the fixture needs to retain realistic examples.

## Inspect the report

`inputArrayItems` and `outputArrayItems` count all array entries across the corresponding trees. `replacedInputScalars` counts values that were changed during the input traversal, including rows later removed. Each entry in `selectors` counts matched input leaves.

## Limits

The CLI accepts a single UTF-8 JSON document of up to 8 MiB. The engine accepts up to 300,000 JSON nodes and a nesting depth of 200. It uses JavaScript JSON number semantics, so represent identifiers and integers outside the safe range as JSON strings.

The output is reproducible for the same input and options. Fixture Press chooses the earliest witnesses for each group. Rearranging input rows can therefore change the chosen witnesses.

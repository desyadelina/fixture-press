import { FixtureError } from './errors.ts';
import { compileSelectors } from './selectors.ts';
import type { Selection } from './selectors.ts';

export { FixtureError } from './errors.ts';

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface PressOptions {
  keep?: readonly string[];
  samples?: number;
  preserveValues?: boolean;
}

export interface PressReport {
  inputNodes: number;
  outputNodes: number;
  inputArrayItems: number;
  outputArrayItems: number;
  removedArrayItems: number;
  replacedInputScalars: number;
  selectors: ReadonlyArray<{ selector: string; matches: number }>;
}

const MAX_DEPTH = 200;
const MAX_NODES = 300_000;

interface Witness {
  value: JsonValue;
  shape: number;
  nodes: number;
  arrayItems: number;
}

export function press(
  input: JsonValue,
  options: PressOptions = {},
): { fixture: JsonValue; report: PressReport } {
  const samples = options.samples ?? 1;
  if (!Number.isInteger(samples) || samples < 1 || samples > 20) {
    throw new FixtureError('Samples must be an integer from 1 to 20.');
  }

  const { root, rules } = compileSelectors(options.keep ?? []);
  const shapes = new Map<string, number>();
  let inputNodes = 0;
  let inputArrayItems = 0;
  let replacedInputScalars = 0;

  function intern(parts: unknown[]): number {
    const key = JSON.stringify(parts);
    const previous = shapes.get(key);
    if (previous !== undefined) return previous;

    const id = shapes.size;
    shapes.set(key, id);
    return id;
  }

  function visit(value: JsonValue, selection: Selection | undefined, depth: number): Witness {
    if (++inputNodes > MAX_NODES || depth > MAX_DEPTH) {
      throw new FixtureError('Input exceeds 300,000 nodes or a nesting depth of 200.');
    }

    if (value === null || typeof value !== 'object') {
      const scalarType = typeof value;
      if (value !== null && scalarType !== 'string' && scalarType !== 'boolean'
          && (scalarType !== 'number' || !Number.isFinite(value))) {
        throw new FixtureError('Input contains a value outside the JSON data model.');
      }

      if (selection?.rule) selection.rule.matches += 1;
      const shape = selection?.rule
        ? intern(['literal', value])
        : intern(['scalar', value === null ? 'null' : scalarType]);

      if (value === null || selection?.rule || options.preserveValues) {
        return { value, shape, nodes: 1, arrayItems: 0 };
      }

      const replacement = typeof value === 'string' ? '[string]' : typeof value === 'number' ? 0 : false;
      if (value !== replacement) replacedInputScalars += 1;
      return { value: replacement, shape, nodes: 1, arrayItems: 0 };
    }

    if (selection?.rule) {
      throw new FixtureError('A keep selector matched an object or array. Select a scalar leaf.');
    }

    let nodes = 1;
    let arrayItems = 0;

    if (Array.isArray(value)) {
      const groups = new Map<number, number>();
      const kept: JsonValue[] = [];
      inputArrayItems += value.length;

      for (const item of value) {
        const child = visit(item, selection?.items, depth + 1);
        const count = groups.get(child.shape) ?? 0;
        if (count < samples) {
          groups.set(child.shape, count + 1);
          kept.push(child.value);
          nodes += child.nodes;
          arrayItems += child.arrayItems + 1;
        }
      }

      const variants = [...groups.keys()].sort((a, b) => a - b);
      return { value: kept, shape: intern(['array', variants]), nodes, arrayItems };
    }

    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new FixtureError('Input contains a value outside the JSON data model.');
    }

    const children = Object.entries(value).map(([key, child]) => {
      const witness = visit(child, selection?.keys.get(key), depth + 1);
      nodes += witness.nodes;
      arrayItems += witness.arrayItems;
      return { key, ...witness };
    });

    // JSON object key order is irrelevant to a shape. Keep it in the output for review.
    const keys = children.map(({ key, shape }) => [key, shape] as const);
    keys.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return {
      value: Object.fromEntries(children.map(({ key, value }) => [key, value])),
      shape: intern(['object', keys]),
      nodes,
      arrayItems,
    };
  }

  const result = visit(input, root, 0);
  if (rules.some(({ matches }) => matches === 0)) {
    const missing = rules.filter(({ matches }) => matches === 0)
      .map(({ selector }) => JSON.stringify(selector)).join(', ');
    throw new FixtureError('No scalar matched keep selector(s): ' + missing);
  }

  return {
    fixture: result.value,
    report: {
      inputNodes,
      outputNodes: result.nodes,
      inputArrayItems,
      outputArrayItems: result.arrayItems,
      removedArrayItems: inputArrayItems - result.arrayItems,
      replacedInputScalars,
      selectors: rules,
    },
  };
}

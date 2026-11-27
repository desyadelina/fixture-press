import { FixtureError } from './errors.ts';

export interface Selection {
  keys: Map<string, Selection>;
  items?: Selection;
  rule?: { selector: string; matches: number };
}

export function compileSelectors(selectors: readonly string[]) {
  const root: Selection = { keys: new Map() };
  const rules: NonNullable<Selection['rule']>[] = [];

  if (selectors.length > 64) {
    throw new FixtureError('Pass at most 64 keep selectors.');
  }

  for (const selector of selectors) {
    if (selector.length > 512 || (selector !== '' && !selector.startsWith('/'))) {
      throw new FixtureError('Keep selectors must be JSON pointers of at most 512 characters.');
    }

    let cursor = root;
    const segments = selector === '' ? [] : selector.slice(1).split('/');
    for (const segment of segments) {
      if (segment === '*') {
        cursor.items ??= { keys: new Map() };
        cursor = cursor.items;
        continue;
      }

      if (/~(?![01])/.test(segment) && segment !== '~2') {
        throw new FixtureError('Use ~0 for ~, ~1 for /, and ~2 for a literal * key.');
      }

      const key = segment === '~2'
        ? '*'
        : segment.replace(/~1/g, '/').replace(/~0/g, '~');
      let next = cursor.keys.get(key);
      if (!next) {
        next = { keys: new Map() };
        cursor.keys.set(key, next);
      }
      cursor = next;
    }

    if (!cursor.rule) {
      cursor.rule = { selector, matches: 0 };
      rules.push(cursor.rule);
    }
  }

  return { root, rules };
}

import { describe, expect, it } from 'vitest';
import { collectRootColorVars } from './root-vars';

describe('collectRootColorVars', () => {
  it('maps :root and html colour variables to their first name', () => {
    document.head.innerHTML =
      '<style>:root { --brand: #2563eb; --space: 8px; --brand-2: #2563EB; } html, body { --ink: rgb(17 24 39); } .card { --nope: #ff0000; }</style>';
    const values: Record<string, string> = {
      '--brand': '#2563eb',
      '--space': '8px',
      '--brand-2': '#2563EB',
      '--ink': 'rgb(17 24 39)',
      '--nope': '#ff0000',
    };
    const map = collectRootColorVars(document, (name) => values[name] ?? '');
    expect([...map.entries()]).toEqual([
      ['#2563eb', '--brand'],
      ['#111827', '--ink'],
    ]);
  });
});

// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeNode, sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { renderCssModule } from './css-module';
import { renderJsx } from './jsx';

// Inside node_modules so "react" resolves to the repo's own @types/react; outside src so `npm run compile` never sees it.
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const cacheRoot = join(repoRoot, 'node_modules/.cache/pixel-lens-jsx-check');
beforeAll(() => mkdirSync(cacheRoot, { recursive: true }));
const dirs: string[] = [];
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** Type-checks generated JSX as a .tsx file with the repo's TypeScript compiler. Returns '' when clean, else tsc's output. */
function typeCheck(jsx: string, css: string): string {
  const dir = mkdtempSync(join(cacheRoot, 'case-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'Component.tsx'), jsx);
  writeFileSync(join(dir, 'Component.module.css'), css);
  writeFileSync(
    join(dir, 'css-modules.d.ts'),
    "declare module '*.module.css' {\n  const classes: Record<string, string>;\n  export default classes;\n}\n",
  );
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        jsx: 'react-jsx',
        noEmit: true,
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['ES2022', 'DOM'],
        types: [],
        skipLibCheck: true,
      },
      files: ['Component.tsx', 'css-modules.d.ts'],
    }),
  );
  try {
    execFileSync(process.execPath, [join(repoRoot, 'node_modules/typescript/bin/tsc'), '-p', join(dir, 'tsconfig.json')], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return '';
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string };
    return `${e.stdout ?? ''}${e.stderr ?? ''}` || 'tsc failed';
  }
}

describe('generated React code compiles', () => {
  it('element capture', () => {
    const capture = sampleCapture();
    expect(typeCheck(renderJsx(capture), renderCssModule(capture))).toBe('');
  }, 60_000);

  it('whole-page capture', () => {
    const capture = samplePageCapture();
    expect(typeCheck(renderJsx(capture), renderCssModule(capture))).toBe('');
  }, 60_000);

  it('SVG editor markup and odd attribute names', () => {
    const capture = sampleCapture();
    const hostile = makeNode({
      tag: 'svg',
      kind: 'svg',
      className: 'c1',
      attrs: [['data-a.b', '1']],
      svg: {
        tag: 'svg',
        attrs: [['tabindex', '0'], ['crossorigin', 'anonymous'], ['data-ns:x', '1'], ['xmlns:xlink', 'http://www.w3.org/1999/xlink']],
        children: [
          { tag: 'sodipodi:namedview', attrs: [['inkscape:zoom', '2']], children: [] },
          { tag: 'metadata', attrs: [], children: [{ tag: 'rdf:RDF', attrs: [], children: [{ tag: 'cc:Work', attrs: [], children: [] }] }] },
          { tag: 'text', attrs: [['x', '1']], children: ['Hi {x} > ', { tag: 'tspan', attrs: [['xlink:href', '#a']], children: ['there'] }] },
        ],
      },
    });
    const root = capture.parts[0];
    if (!root) throw new Error('sample capture has no part');
    root.root = hostile;
    expect(typeCheck(renderJsx(capture), renderCssModule(capture))).toBe('');
  }, 60_000);

  it('custom elements and attributes that JSX does not allow on a tag', () => {
    const capture = sampleCapture();
    const root = capture.parts[0];
    if (!root) throw new Error('sample capture has no part');
    root.root = makeNode({
      tag: 'div',
      className: 'c1',
      attrs: [['placeholder', 'Name'], ['alt', 'x'], ['src', 'https://example.com/a.png'], ['role', 'group'], ['title', 'T']],
      children: [
        { type: 'element', node: makeNode({ tag: 'my-widget', className: 'c2', attrs: [['type', 'x']] }) },
        { type: 'element', node: makeNode({ tag: 'input', attrs: [['placeholder', 'Name'], ['type', 'text']] }) },
        { type: 'element', node: makeNode({ tag: 'a', attrs: [['href', 'https://example.com/']], children: [{ type: 'text', text: 'go' }] }) },
      ],
    });
    const jsx = renderJsx(capture);
    expect(jsx).not.toContain('<my-widget');
    expect(jsx).toContain('<span className={styles.c2} data-element="my-widget" />');
    expect(jsx).not.toMatch(/<div[^>]*data-element/);
    expect(jsx).not.toMatch(/<div[^>]*placeholder/);
    expect(typeCheck(jsx, renderCssModule(capture))).toBe('');
  }, 60_000);

  it('control: the check fails on JSX that does not compile', () => {
    const broken = 'export default function Component() {\n  return <div class="x">{\'a\'</div>;\n}\n';
    expect(typeCheck(broken, '')).not.toBe('');
  }, 60_000);
});

// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { sampleCapture, samplePageCapture } from '../capture/test-fixtures';
import { renderCssModule } from './css-module';
import { renderJsx } from './jsx';

// Inside node_modules so "react" resolves to the repo's own @types/react; outside src so `npm run compile` never sees it.
const cacheRoot = resolve('node_modules/.cache/pixel-lens-jsx-check');
mkdirSync(cacheRoot, { recursive: true });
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
    execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '-p', join(dir, 'tsconfig.json')], {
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

  it('control: the check fails on JSX that does not compile', () => {
    const broken = 'export default function Component() {\n  return <div class="x">{\'a\'</div>;\n}\n';
    expect(typeCheck(broken, '')).not.toBe('');
  }, 60_000);
});

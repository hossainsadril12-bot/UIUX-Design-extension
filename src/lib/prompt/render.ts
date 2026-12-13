import { walkNodes } from '../capture/classes';
import type { Capture } from '../capture/types';
import {
  assetsBlock,
  fidelityBlock,
  fontsBlock,
  formatNumber,
  formatSize,
  goalBlock,
  inline,
  overviewBlock,
  pageOverviewBlock,
  statesBlock,
  structureBlock,
  stylesBlock,
  tokensBlock,
} from './blocks';
import type { PromptTarget } from './targets';

function elementPrompt(capture: Capture, target: PromptTarget): string {
  const part = capture.parts[0];
  return [
    `# Recreate a \`<${capture.rootTag}>\` component`,
    goalBlock(capture, target, '## 1. Goal'),
    overviewBlock(capture, '## 2. Overview'),
    tokensBlock(capture.tokens, '## 3. Design tokens'),
    fontsBlock(capture.tokens.fonts, '## 4. Fonts'),
    part ? structureBlock(part, '## 5. Structure') : '## 5. Structure\n\nNothing was captured.',
    stylesBlock(capture.classes, '## 6. Styles'),
    statesBlock(capture.classes, '## 7. States'),
    part ? assetsBlock(part, '## 8. Assets') : '## 8. Assets\n\nNo SVGs or images.',
    fidelityBlock(capture, '## 9. Fidelity checklist and limits'),
  ].join('\n\n');
}

function pagePrompt(capture: Capture, target: PromptTarget): string {
  const sections = capture.parts.map((part, i) => {
    const own = capture.classes.filter((c) => c.part === i);
    const used = new Set<string>();
    walkNodes(part.root, (node) => {
      if (node.className) used.add(node.className);
    });
    const reused = Array.from(used).filter((name) => !own.some((c) => c.name === name));
    const intro = [
      `Elements: ${formatNumber(part.count)}. Size: ${formatSize(part.root.geometry.width, part.root.geometry.height)}.`,
      ...(reused.length > 0 ? [`Also uses classes defined in earlier sections: ${reused.map((n) => `\`.${n}\``).join(', ')}.`] : []),
    ].join(' ');
    return [
      `## ${i + 5}. Section ${i + 1}: ${inline(part.name)}`,
      intro,
      structureBlock(part, '### Structure'),
      stylesBlock(own, '### Styles'),
      statesBlock(own, '### States'),
      assetsBlock(part, '### Assets'),
    ].join('\n\n');
  });
  return [
    '# Recreate a page',
    goalBlock(capture, target, '## 1. Goal'),
    pageOverviewBlock(capture, '## 2. Page overview'),
    tokensBlock(capture.tokens, '## 3. Design tokens'),
    fontsBlock(capture.tokens.fonts, '## 4. Fonts'),
    ...sections,
    fidelityBlock(capture, `## ${capture.parts.length + 5}. Fidelity checklist and limits`),
  ].join('\n\n');
}

/** The component prompt as markdown. One detail level: the most detailed. */
export function renderPrompt(capture: Capture, target: PromptTarget): string {
  return `${capture.scope === 'page' ? pagePrompt(capture, target) : elementPrompt(capture, target)}\n`;
}

import { walkNodes } from '../capture/classes';
import type { Capture, CaptureNode, CapturePart, DesignTokens, FontToken, ImageInfo, StyleClass, SvgNode } from '../capture/types';
import { classRules, stateRules } from '../codegen/css';
import { renderHtmlTree, svgMarkup } from '../codegen/html';
import { PROMPT_TARGET_LABELS, type PromptTarget } from './targets';

export const formatNumber = (n: number): string => n.toLocaleString('en-US');
export const formatSize = (width: number, height: number): string => `${formatNumber(width)} × ${formatNumber(height)} px`;
/** Untrusted text on one line: every whitespace run (newlines included) becomes one space. */
/** One line of prose: whitespace collapsed and angle brackets escaped so page text cannot add markup. */
export const inline = (text: string): string =>
  text.replace(/\s+/g, ' ').trim().replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cell = (text: string) => inline(text).replace(/\|/g, '\\|');
const list = (values: readonly string[]) => (values.length === 0 ? 'None.' : values.map((v) => `\`${v}\``).join(', '));

/** A fenced code block whose fence is longer than any backtick run inside. */
export function fence(content: string, lang: string): string {
  const runs = Array.from(content.matchAll(/`+/g), (m) => m[0].length + 1);
  const ticks = '`'.repeat(Math.max(3, ...runs));
  return `${ticks}${lang}\n${content}\n${ticks}`;
}

export const TARGET_RULES: Record<PromptTarget, readonly string[]> = {
  'html-css': ['Write one HTML file and one CSS file.', 'Use the class names given below (c1, c2, …) exactly as written.'],
  'react-tailwind': [
    'Write one React function component styled with Tailwind CSS utility classes.',
    'Use exact arbitrary values, for example `p-[13px]` and `text-[#1A1A1A]`. Never round a value to the nearest Tailwind scale step.',
    'The class names below (c1, c2, …) only group the styles. Turn each one into Tailwind utilities on the matching elements.',
  ],
  'react-css-modules': [
    'Write one React function component and one `.module.css` file.',
    'Use the class names given below (c1, c2, …) as the CSS module class names (`className={styles.c1}`).',
  ],
};

const PAGE_RULE: Record<PromptTarget, string> = {
  'html-css': 'Build each section as its own block in the HTML file, in the order given.',
  'react-tailwind': 'Build each section as its own React component, then a `Page` component that renders them in order.',
  'react-css-modules':
    'Build each section as its own React component, then a `Page` component that renders them in order. All sections share one `.module.css` file.',
};

export function goalBlock(capture: Capture, target: PromptTarget, heading: string): string {
  const label = PROMPT_TARGET_LABELS[target];
  const page = capture.scope === 'page';
  const goal = page
    ? `Recreate this page pixel-perfect in ${label}, section by section.`
    : `Recreate this component pixel-perfect in ${label}.`;
  const rules = page ? [...TARGET_RULES[target], PAGE_RULE[target]] : TARGET_RULES[target];
  return [heading, '', goal, '', ...rules.map((r) => `- ${r}`)].join('\n');
}

export function overviewBlock(capture: Capture, heading: string): string {
  const root = capture.parts[0]?.root;
  return [
    heading,
    '',
    `- Root element: \`<${capture.rootTag}>\``,
    `- Root size: ${root ? formatSize(root.geometry.width, root.geometry.height) : 'unknown'}`,
    `- Viewport width at capture: ${formatNumber(capture.meta.viewportWidth)} px`,
    `- Elements: ${formatNumber(capture.count)}`,
    `- Page: ${capture.meta.origin}`,
  ].join('\n');
}

export function pageOverviewBlock(capture: Capture, heading: string): string {
  return [
    heading,
    '',
    `- Viewport width at capture: ${formatNumber(capture.meta.viewportWidth)} px`,
    `- Page size: ${formatSize(capture.meta.pageWidth, capture.meta.pageHeight)}`,
    `- Page background: ${capture.meta.pageBackground}`,
    `- Page: ${capture.meta.origin}`,
    `- Elements: ${formatNumber(capture.count)} in ${capture.parts.length} sections`,
    '',
    '| # | Section | Size | Elements |',
    '| --- | --- | --- | --- |',
    ...capture.parts.map(
      (p, i) => `| ${i + 1} | ${cell(p.name)} | ${formatSize(p.root.geometry.width, p.root.geometry.height)} | ${formatNumber(p.count)} |`,
    ),
  ].join('\n');
}

export function tokensBlock(tokens: DesignTokens, heading: string): string {
  const colors =
    tokens.colors.length === 0
      ? ['None.']
      : [
          '| HEX | OKLCH | CSS variable | Uses |',
          '| --- | --- | --- | --- |',
          ...tokens.colors.map(
            (c) => `| \`${c.hex}\` | \`${c.oklch}\` | ${c.variable ? `\`${c.variable}\`` : '—'} | ${c.uses} |`,
          ),
        ];
  const fonts = tokens.fonts.length === 0 ? ['None.'] : tokens.fonts.map((f) => `- ${inline(f.family)}: ${f.weights.join(', ')}`);
  return [
    heading, '', '### Colors', '', ...colors, '', '### Fonts', '', ...fonts, '',
    '### Spacing', '', list(tokens.spacing), '', '### Radii', '', list(tokens.radii), '', '### Shadows', '', list(tokens.shadows),
  ].join('\n');
}

const SOURCE_LABELS: Record<FontToken['source'], string> = {
  google: 'Google Fonts',
  local: 'Local (installed on the device)',
  other: 'Other (self-hosted or a font service)',
};

export function fontsBlock(fonts: readonly FontToken[], heading: string): string {
  if (fonts.length === 0) return [heading, '', 'No text in this capture.'].join('\n');
  return [
    heading,
    '',
    ...fonts.flatMap((f) => [
      `- **${inline(f.family)}**: weights ${f.weights.join(', ')}; source: ${SOURCE_LABELS[f.source]}`,
      ...(f.googleHref ? [`  - Google Fonts: \`<link rel="stylesheet" href="${f.googleHref}">\``] : []),
    ]),
  ].join('\n');
}

export function svgAssets(root: CaptureNode): { node: CaptureNode; svg: SvgNode }[] {
  const out: { node: CaptureNode; svg: SvgNode }[] = [];
  walkNodes(root, (node) => {
    if (node.kind === 'svg' && node.svg) out.push({ node, svg: node.svg });
  });
  return out;
}

export function structureBlock(part: CapturePart, heading: string): string {
  const svgs = svgAssets(part.root).map((a) => a.node);
  const html = renderHtmlTree(part.root, {
    annotate: true,
    svgLabel: (node) => `SVG ${svgs.indexOf(node) + 1}, see Assets`,
  });
  return [
    heading,
    '',
    "Each comment gives the element's size and position relative to the root: `<!-- width×height @ x,y -->`.",
    '',
    fence(html, 'html'),
  ].join('\n');
}

export function stylesBlock(classes: readonly StyleClass[], heading: string): string {
  const css = classes.flatMap(classRules).join('\n\n');
  return [heading, '', css === '' ? 'No styles.' : fence(css, 'css')].join('\n');
}

export function statesBlock(classes: readonly StyleClass[], heading: string): string {
  const css = classes.flatMap(stateRules).join('\n\n');
  return [
    heading,
    '',
    css === '' ? 'No hover, focus, focus-visible or active rules apply to these elements in the readable stylesheets.' : fence(css, 'css'),
  ].join('\n');
}

export function assetsBlock(part: CapturePart, heading: string): string {
  const svgs = svgAssets(part.root);
  const images: { node: CaptureNode; image: ImageInfo }[] = [];
  const backgrounds = new Set<string>();
  walkNodes(part.root, (node) => {
    if (node.image) images.push({ node, image: node.image });
    for (const url of node.backgroundUrls) backgrounds.add(inline(url));
  });
  if (svgs.length + images.length + backgrounds.size === 0) return [heading, '', 'No SVGs or images.'].join('\n');
  const lines = [heading, ''];
  svgs.forEach(({ node, svg }, i) => {
    const where = node.className ? `.${node.className}` : node.tag;
    lines.push(
      `### SVG ${i + 1}`,
      '',
      `Inline SVG on \`${where}\`, ${formatSize(node.geometry.width, node.geometry.height)}.`,
      '',
      fence(svgMarkup(svg, node.className), 'svg'),
      '',
    );
  });
  if (images.length > 0) {
    lines.push('### Images', '');
    for (const { node, image } of images) {
      const alt = node.attrs.find(([name]) => name === 'alt')?.[1];
      const where = node.className ? ` (\`.${node.className}\`)` : '';
      lines.push(
        `- ${inline(image.src)}: natural ${formatSize(image.naturalWidth, image.naturalHeight)}, shown at ${formatSize(image.width, image.height)}${where}${alt ? `, alt "${inline(alt).replace(/"/g, '\\"')}"` : ''}`,
      );
    }
    lines.push('');
  }
  if (backgrounds.size > 0) lines.push('### Background images', '', ...Array.from(backgrounds, (url) => `- ${url}`), '');
  lines.push('If an image URL cannot be loaded, use a placeholder of the same size.');
  return lines.join('\n');
}

export function fidelityBlock(capture: Capture, heading: string): string {
  const lines = [
    heading,
    '',
    '- Match every value exactly. Do not approximate, round, or swap in a "close enough" value.',
    `- The capture was taken at a viewport width of ${formatNumber(capture.meta.viewportWidth)} px. Responsive (media query) rules were not captured.`,
    '- Sizes and spacing are computed px values; colours are computed sRGB values.',
    '- JavaScript behaviour (menus, sliders, script-driven animation) was not captured, only HTML structure, CSS and CSS states.',
  ];
  if (capture.blockedSheets.length > 0) {
    lines.push(
      '- These stylesheets could not be read (cross-origin). Their hover and focus states are missing and must be inferred from the design:',
      ...capture.blockedSheets.map((href) => `  - ${inline(href)}`),
    );
  } else {
    lines.push('- Every stylesheet was readable.');
  }
  return lines.join('\n');
}

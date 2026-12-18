import { parseCssColor, toHex } from '../color';
import { walkRules } from '../css-rules';

const STYLE_RULE = 1;
const ROOT_SELECTORS = new Set([':root', 'html']);

export function collectRootColorVars(doc: Document, read: (name: string) => string): Map<string, string> {
  const map = new Map<string, string>();
  walkRules(doc, (rule) => {
    if (rule.type !== STYLE_RULE) return;
    const styleRule = rule as CSSStyleRule;
    const selectors = styleRule.selectorText.split(',').map((s) => s.trim().toLowerCase());
    if (!selectors.some((s) => ROOT_SELECTORS.has(s))) return;
    for (let i = 0; i < styleRule.style.length; i++) {
      const name = styleRule.style.item(i);
      if (!name.startsWith('--')) continue;
      const color = parseCssColor(read(name));
      if (!color) continue;
      const key = toHex(color).toLowerCase();
      if (!map.has(key)) map.set(key, name);
    }
  });
  return map;
}

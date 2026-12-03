const INHERITED = new Set(['color', 'fill', 'stroke']);

export function extractVarName(value: string): string | null {
  const match = /var\(\s*(--[\w-]+)/.exec(value);
  return match?.[1] ?? null;
}

export function candidateProperties(property: string): string[] {
  if (property === 'background-color') return ['background-color', 'background'];
  if (property === 'outline-color') return ['outline-color', 'outline'];
  const border = /^border-(top|right|bottom|left)-color$/.exec(property);
  if (border) return [property, 'border-color', `border-${border[1]}`, 'border'];
  return [property];
}

/** undefined = not declared here. null = declared without a variable. */
function readDeclaration(style: CSSStyleDeclaration, properties: string[]): string | null | undefined {
  for (const p of properties) {
    const value = style.getPropertyValue(p);
    if (value.trim() !== '') return extractVarName(value);
  }
  return undefined;
}

function declaredVariable(
  el: Element,
  properties: string[],
  rules: CSSStyleRule[],
): string | null | undefined {
  const inline = (el as HTMLElement).style as CSSStyleDeclaration | undefined;
  if (inline) {
    const fromInline = readDeclaration(inline, properties);
    if (fromInline !== undefined) return fromInline;
  }
  let found: string | null | undefined;
  for (const rule of rules) {
    let matches = false;
    try {
      matches = el.matches(rule.selectorText);
    } catch {
      matches = false;
    }
    if (!matches) continue;
    const result = readDeclaration(rule.style, properties);
    if (result !== undefined) found = result;
  }
  return found;
}

export function findColorVariable(
  el: Element,
  property: string,
  rules: CSSStyleRule[],
): string | null {
  const properties = candidateProperties(property);
  let current: Element | null = el;
  while (current) {
    const result = declaredVariable(current, properties, rules);
    if (result !== undefined) return result;
    if (!INHERITED.has(property)) return null;
    current = current.parentElement;
  }
  return null;
}

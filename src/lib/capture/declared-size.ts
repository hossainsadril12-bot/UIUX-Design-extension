const WIDTH = ['width', 'inline-size'];
const HEIGHT = ['height', 'block-size'];

type Readable = { getPropertyValue(property: string): string };

const isSet = (style: Readable, properties: readonly string[]) =>
  properties.some((p) => {
    const value = style.getPropertyValue(p).trim();
    return value !== '' && value !== 'auto';
  });

/**
 * Whether the page's readable CSS (or the inline style) sets the element's width or height.
 * Computed width is always a px value, so this is how a fixed size is told apart from "auto".
 */
export function createDeclaredSize(
  rules: readonly CSSStyleRule[],
): (el: Element) => { width: boolean; height: boolean } {
  const sized = rules.filter((r) => isSet(r.style, WIDTH) || isSet(r.style, HEIGHT));
  return (el) => {
    let width = false;
    let height = false;
    const inline = (el as HTMLElement).style as CSSStyleDeclaration | undefined;
    if (inline) {
      width = isSet(inline, WIDTH);
      height = isSet(inline, HEIGHT);
    }
    for (const rule of sized) {
      if (width && height) break;
      let matches = false;
      try {
        matches = el.matches(rule.selectorText);
      } catch {
        matches = false;
      }
      if (!matches) continue;
      width ||= isSet(rule.style, WIDTH);
      height ||= isSet(rule.style, HEIGHT);
    }
    return { width, height };
  };
}

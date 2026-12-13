import { STATE_NAMES, type Declarations, type StyleClass } from '../capture/types';

export function cssRule(selector: string, decl: Declarations, first: [string, string][] = []): string {
  const lines = [...first, ...Object.entries(decl)].map(([property, value]) => `  ${property}: ${value};`);
  return [`${selector} {`, ...lines, '}'].join('\n');
}

/** The class rule (when it has styles) and its ::before / ::after rules, content first. */
export function classRules(cls: StyleClass): string[] {
  const out: string[] = [];
  if (Object.keys(cls.styles).length > 0) out.push(cssRule(`.${cls.name}`, cls.styles));
  for (const p of cls.pseudo) out.push(cssRule(`.${cls.name}::${p.kind}`, p.styles, [['content', p.content]]));
  return out;
}

export function stateRules(cls: StyleClass): string[] {
  return STATE_NAMES.flatMap((state) => {
    const decl = cls.states[state];
    return decl && Object.keys(decl).length > 0 ? [cssRule(`.${cls.name}:${state}`, decl)] : [];
  });
}

/** All class rules, then all state rules (so states win at equal specificity). */
export function renderCss(classes: readonly StyleClass[]): string {
  return [...classes.flatMap(classRules), ...classes.flatMap(stateRules)].join('\n\n');
}

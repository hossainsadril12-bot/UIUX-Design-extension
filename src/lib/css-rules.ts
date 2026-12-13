const STYLE_RULE = 1;
const IMPORT_RULE = 3;
const MEDIA_RULE = 4;

export function walkRules(
  doc: Document,
  visit: (rule: CSSRule) => void,
  onBlocked?: (sheet: CSSStyleSheet) => void,
): void {
  const view = doc.defaultView;
  const mediaMatches = (mediaText: string) =>
    !mediaText || !view || view.matchMedia(mediaText).matches;

  const readSheet = (sheet: CSSStyleSheet): void => {
    if (sheet.disabled) return;
    if (sheet.media && !mediaMatches(sheet.media.mediaText)) return;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      onBlocked?.(sheet); // cross-origin stylesheet
      return;
    }
    walk(rules);
  };

  const walk = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      visit(rule);
      if (rule.type === IMPORT_RULE) {
        const sheet = (rule as CSSImportRule).styleSheet;
        if (sheet) readSheet(sheet);
        continue;
      }
      if (rule.type === MEDIA_RULE && !mediaMatches((rule as CSSMediaRule).media.mediaText)) {
        continue;
      }
      if (rule.type !== STYLE_RULE && 'cssRules' in rule) {
        walk((rule as CSSGroupingRule).cssRules);
      }
    }
  };

  for (const sheet of Array.from(doc.styleSheets)) readSheet(sheet);
}

export function collectStyleRules(doc: Document): CSSStyleRule[] {
  const out: CSSStyleRule[] = [];
  walkRules(doc, (rule) => {
    if (rule.type === STYLE_RULE) out.push(rule as CSSStyleRule);
  });
  return out;
}

/** Stylesheets whose rules cannot be read (cross-origin), by href, once each, in document order. */
export function findBlockedSheets(doc: Document): string[] {
  const hrefs = new Set<string>();
  walkRules(
    doc,
    () => {},
    (sheet) => hrefs.add(sheet.href ?? 'inline stylesheet'),
  );
  return Array.from(hrefs);
}

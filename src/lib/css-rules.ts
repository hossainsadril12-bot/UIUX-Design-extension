const STYLE_RULE = 1;
const IMPORT_RULE = 3;
const MEDIA_RULE = 4;

export function walkRules(doc: Document, visit: (rule: CSSRule) => void): void {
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
      return; // cross-origin stylesheet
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

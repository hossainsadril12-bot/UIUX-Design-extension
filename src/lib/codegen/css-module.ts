import type { Capture } from '../capture/types';
import { renderCss } from './css';

export function renderCssModule(capture: Capture): string {
  const fonts = capture.tokens.fonts.filter((f) => f.googleHref !== null);
  const header =
    fonts.length === 0
      ? ''
      : [
          '/*',
          '  Google fonts used here. Add these lines to your global CSS:',
          ...fonts.map((f) => `  @import url('${f.googleHref}');`),
          '*/',
          '',
          '',
        ].join('\n');
  return `${header}${renderCss(capture.classes)}\n`;
}

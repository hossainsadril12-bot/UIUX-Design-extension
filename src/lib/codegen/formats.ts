export type CodeFormat = 'html-css' | 'react-css-modules';

export const CODE_FORMATS: readonly CodeFormat[] = ['html-css', 'react-css-modules'];

export const CODE_FORMAT_LABELS: Record<CodeFormat, string> = {
  'html-css': 'HTML + CSS',
  'react-css-modules': 'React + CSS modules',
};

export const isCodeFormat = (v: unknown): v is CodeFormat =>
  typeof v === 'string' && (CODE_FORMATS as readonly string[]).includes(v);

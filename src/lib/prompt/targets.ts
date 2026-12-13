export type PromptTarget = 'html-css' | 'react-tailwind' | 'react-css-modules';

export const PROMPT_TARGETS: readonly PromptTarget[] = ['html-css', 'react-tailwind', 'react-css-modules'];

export const PROMPT_TARGET_LABELS: Record<PromptTarget, string> = {
  'html-css': 'HTML + CSS',
  'react-tailwind': 'React + Tailwind',
  'react-css-modules': 'React + CSS modules',
};

/** Guards values read back from storage. */
export const isPromptTarget = (v: unknown): v is PromptTarget =>
  typeof v === 'string' && (PROMPT_TARGETS as readonly string[]).includes(v);

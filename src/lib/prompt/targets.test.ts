import { describe, expect, it } from 'vitest';
import { isPromptTarget, PROMPT_TARGET_LABELS, PROMPT_TARGETS } from './targets';

describe('prompt targets', () => {
  it('lists the three targets with labels and validates stored values', () => {
    expect(PROMPT_TARGETS).toEqual(['html-css', 'react-tailwind', 'react-css-modules']);
    expect(PROMPT_TARGETS.map((t) => PROMPT_TARGET_LABELS[t])).toEqual(['HTML + CSS', 'React + Tailwind', 'React + CSS modules']);
    expect(isPromptTarget('react-tailwind')).toBe(true);
    expect(isPromptTarget('vue')).toBe(false);
    expect(isPromptTarget(undefined)).toBe(false);
  });
});

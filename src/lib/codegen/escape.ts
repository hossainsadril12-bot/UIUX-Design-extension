export const escapeText = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const escapeAttr = (text: string): string => escapeText(text).replace(/"/g, '&quot;');

/** Text that is safe inside an HTML comment: no "--" and no angle brackets. */
export const commentText = (text: string): string => text.replace(/-{2,}/g, '-').replace(/[<>]/g, '');

/** CSS that cannot close the <style> element it sits in ("<\/style" means the same inside a CSS string). */
export const styleBlockSafe = (css: string): string => css.replace(/<\/(style)/gi, '<\\/$1');

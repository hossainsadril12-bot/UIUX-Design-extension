const remToPx = () => ({
  postcssPlugin: 'pixel-lens-rem-to-px',
  Declaration(decl) {
    if (decl.value.includes('rem')) {
      decl.value = decl.value.replace(/(-?\d*\.?\d+)rem\b/g, (_, n) => `${parseFloat(n) * 16}px`);
    }
  },
});
remToPx.postcss = true;

module.exports = {
  plugins: [require('tailwindcss'), remToPx()],
};

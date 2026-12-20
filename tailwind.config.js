/** @type {import('tailwindcss').Config} */
export default {
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          base: '#F4F6F2',
          subtle: '#EAF0EC',
          card: '#FFFEFA',
          dark: '#163F42',
        },
        ink: {
          DEFAULT: '#17363A',
          soft: '#24454A',
          secondary: '#304B4D',
          muted: '#465E60',
          subtle: '#53696A',
        },
        brand: {
          orange: '#D85A28',
          'orange-ink': '#A83C16',
          'orange-soft': '#FCECE1',
          amber: '#F59E0B',
          'amber-light': '#FEF3C7',
          teal: '#176E70',
          'teal-soft': '#E2F0EB',
        },
        border: {
          subtle: '#DCE6DF',
          strong: '#B9CCC2',
        },
      },
      fontFamily: {
        sans: ['"Manrope Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', '"Manrope Variable"', 'ui-sans-serif', 'sans-serif'],
        serif: ['"Bricolage Grotesque Variable"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(17, 18, 21, 0.04), 0 4px 12px rgba(17, 18, 21, 0.03)',
        elevated: '0 8px 28px rgba(17, 18, 21, 0.08), 0 2px 6px rgba(17, 18, 21, 0.04)',
      },
    },
  },
  plugins: [],
};

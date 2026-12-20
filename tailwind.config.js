/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          base: '#FAF7F2',
          subtle: '#F4EFE6',
          card: '#FFFFFF',
          dark: '#1C353B',
        },
        ink: {
          DEFAULT: '#111215',
          soft: '#1C1E22',
          secondary: '#2D3139',
          muted: '#4A4E57',
          subtle: '#5D626D',
        },
        brand: {
          orange: '#EA580C',
          'orange-ink': '#B93800',
          'orange-soft': '#FFF1E8',
          amber: '#F59E0B',
          'amber-light': '#FEF3C7',
          teal: '#087986',
          'teal-soft': '#E6F4F6',
        },
        border: {
          subtle: '#E8E3DA',
          strong: '#D4CDC2',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Inter', 'ui-sans-serif', 'sans-serif'],
        serif: ['Fraunces', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(17, 18, 21, 0.04), 0 4px 12px rgba(17, 18, 21, 0.03)',
        elevated: '0 8px 28px rgba(17, 18, 21, 0.08), 0 2px 6px rgba(17, 18, 21, 0.04)',
      },
    },
  },
  plugins: [],
};

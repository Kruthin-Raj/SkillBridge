/** @type {import('tailwindcss').Config} */

/** Colours are stored as "R G B" so that shades like `bg-cw-accent/10` work. */
const token = (name) => `rgb(var(--cw-${name}) / <alpha-value>)`;

const cw = {
  bg: token('bg'),
  'bg-alt': token('bg-alt'),
  surface: token('surface'),
  'surface-2': token('surface-2'),
  accent: token('accent'),
  'accent-mid': token('accent-mid'),
  'accent-light': token('accent-light'),
  'text-1': token('text-1'),
  'text-2': token('text-2'),
  'text-3': token('text-3'),
  border: token('border'),
  line: token('line'),
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cw,
        ink: { DEFAULT: '#0d1614', lift: '#172320', soft: '#24332f' },
        sun: { DEFAULT: '#ffd84d', soft: '#fff4c9' },
        freelance: '#0f766e',
        exchange: '#6d28d9',
        team: '#c2410c',
      },
      // Text needs a lighter shade than fills to stay readable on dark surfaces
      textColor: {
        cw: { ...cw, accent: token('accent-text') },
        freelance: token('freelance-text'),
        exchange: token('exchange-text'),
        team: token('team-text'),
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', '"Plus Jakarta Sans Variable"', 'sans-serif'],
        serif: ['"Bricolage Grotesque Variable"', '"Plus Jakarta Sans Variable"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgb(13 22 20 / 0.05)',
        lift: '0 10px 28px rgb(13 22 20 / 0.12)',
        stamp: '4px 4px 0 rgb(var(--cw-line))',
        'stamp-sm': '2px 2px 0 rgb(var(--cw-line))',
      },
    },
  },
  plugins: [],
};

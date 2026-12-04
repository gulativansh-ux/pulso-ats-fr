/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // pulsopeople.com uses IBM Plex Sans throughout, Plex Mono for labels.
      fontFamily: {
        sans: ['IBM Plex Sans', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
      },
      // The brand is a flat 2px radius; large containers get 3px. Pills stay round.
      borderRadius: {
        none: '0',
        sm: '2px',
        DEFAULT: '2px',
        md: '2px',
        lg: '2px',
        xl: '2px',
        '2xl': '3px',
        '3xl': '3px',
        full: '9999px',
      },
      // pulsopeople.com sets headings at -0.02em; `tracking-tight` is the only key in use.
      letterSpacing: {
        tight: '-0.02em',
      },
    },
  },
  plugins: [],
}

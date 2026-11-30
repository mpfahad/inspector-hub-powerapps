/** @type {import('tailwindcss').Config} */
/** Applus / Contracts / Asset Manager aligned palette (CSS vars for light+dark) */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        /** Headings / strong text — flips in dark theme */
        navy: 'var(--navy)',
        /** Muted warm steel for gradients */
        steel: 'var(--steel)',
        /** Applus accent — amber-500 CTAs */
        teal: 'var(--teal)',
        applus: 'var(--applus)',
        cream: 'var(--cream)',
        parchment: 'var(--parchment)',
      },
      fontFamily: {
        display: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
};

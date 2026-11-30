/** @type {import('tailwindcss').Config} */
/** Applus / Contracts App aligned palette */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        /** Headings / strong text (Contracts slate-700) */
        navy: '#334155',
        /** Muted warm steel for gradients */
        steel: '#a8a29e',
        /** Applus accent — matches Contracts amber-500 CTAs; brand blaze ≈ #FF6900 */
        teal: '#f59e0b',
        applus: '#FF6900',
        cream: '#f7f6ef',
        parchment: '#f7f5ec',
      },
      fontFamily: {
        display: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
    },
  },
  plugins: [],
};

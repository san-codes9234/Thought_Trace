/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        amber: {
          deep: 'var(--amber-deep)',
          burnt: 'var(--amber-burnt)',
          glow: 'var(--amber-glow)',
          highlight: 'var(--amber-highlight)',
        },
      },
      boxShadow: {
        'amber-sm': 'var(--shadow-amber-sm)',
        'amber-md': 'var(--shadow-amber-md)',
        'amber-lg': 'var(--shadow-amber-lg)',
        'amber-xl': 'var(--shadow-amber-xl)',
        'amber-inset': 'var(--shadow-amber-inset)',
        'amber-button': 'var(--shadow-amber-button)',
        'amber-button-hover': 'var(--shadow-amber-button-hover)',
      },
    },
  },
  plugins: [],
};

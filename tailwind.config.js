/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#0B0B0B',
        teal: { DEFAULT: '#1C1A16', deep: '#141414' },
        soft: '#FFFFFF',
        // Keep the existing utility names while mapping the storefront to D.A Store gold.
        lime: { 300: '#F3D77A', 400: '#E6C75A', 500: '#C9A227', 600: '#8A6A12' },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        lime: '0 0 32px -4px rgba(201, 162, 39, 0.32)',
        float: '0 40px 80px -20px rgba(0, 0, 0, 0.9), 0 0 120px -30px rgba(201, 162, 39, 0.12)',
      },
      keyframes: {
        drift: { '0%,100%': { transform: 'translate3d(0,0,0)' }, '50%': { transform: 'translate3d(0,-12px,0)' } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
      animation: {
        drift: 'drift 7s ease-in-out infinite',
        shimmer: 'shimmer 2.4s linear infinite',
      },
    },
  },
  plugins: [],
};

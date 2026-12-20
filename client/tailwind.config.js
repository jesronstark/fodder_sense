/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },
        earth: {
          50: '#faf8f3',
          100: '#f3eee2',
          200: '#e5dac3',
          300: '#d3bf9a',
          400: '#be9f6f',
          500: '#a98451',
          600: '#8d693f',
          700: '#715335',
          800: '#5d452f',
          900: '#4d3a29',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Tamil', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(20, 83, 45, 0.08), 0 1px 4px -1px rgba(0,0,0,0.04)',
        glow: '0 0 24px -4px rgba(34, 197, 94, 0.45)',
      },
      keyframes: {
        wave: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        pulseRing: {
          '0%': { transform: 'scale(0.95)', opacity: '0.75' },
          '70%': { transform: 'scale(1.22)', opacity: '0' },
          '100%': { transform: 'scale(1.22)', opacity: '0' },
        },
        flowDot: {
          '0%': { transform: 'translateX(-100%)', opacity: '0' },
          '30%': { opacity: '1' },
          '70%': { opacity: '1' },
          '100%': { transform: 'translateX(100%)', opacity: '0' },
        },
      },
      animation: {
        wave: 'wave 6s linear infinite',
        pulseRing: 'pulseRing 1.8s cubic-bezier(0.24, 0, 0.38, 1) infinite',
        flowDot: 'flowDot 2.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

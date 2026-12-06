/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Core dark purple/indigo Evently palette
        surface: {
          950: '#090514',
          900: '#100a24',
          850: '#160f30',
          800: '#1e1540',
          700: '#2b1f57',
        },
        brand: {
          violet: '#8b5cf6',
          purple: '#7c3aed',
          magenta: '#ec4899',
          crimson: '#e11d48',
          fuchsia: '#d946ef',
          indigo: '#6366f1',
        },
        seat: {
          vip: '#f43f5e',
          premium: '#8b5cf6',
          general: '#06b6d4',
          booked: '#31294f',
          held: '#f59e0b',
          selected: '#10b981',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      boxShadow: {
        glow: '0 0 32px -4px rgba(139, 92, 246, 0.35)',
        'glow-magenta': '0 0 32px -4px rgba(236, 72, 153, 0.45)',
        glass: '0 8px 32px rgba(5, 2, 18, 0.55)',
      },
      backgroundImage: {
        'evently-radial':
          'radial-gradient(circle at 15% 15%, rgba(139, 92, 246, 0.22), transparent 45%), radial-gradient(circle at 85% 20%, rgba(236, 72, 153, 0.18), transparent 40%), radial-gradient(circle at 50% 90%, rgba(99, 102, 241, 0.14), transparent 50%)',
        'brand-gradient': 'linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)',
        'magenta-panel': 'linear-gradient(145deg, #be185d 0%, #db2777 50%, #9333ea 100%)',
      },
      keyframes: {
        'seat-pop': {
          '0%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.22)' },
          '100%': { transform: 'scale(1.06)' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'seat-pop': 'seat-pop 220ms ease-out forwards',
        'fade-up': 'fade-up 260ms ease-out forwards',
      },
    },
  },
  plugins: [],
};

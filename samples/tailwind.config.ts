import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  important: true,
  content: [
    '**/*',
    './src/**/*.{js,ts,jsx,tsx}',
    './node_modules/@acme/ui/**/*.js',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#0EA5E9',
          dark: '#0369A1',
          accent: '#6366F1',
        },
        surface: '#0F172A',
      },
      spacing: {
        '18': '4.5rem',
        '128': '32rem',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      screens: {
        xs: '480px',
        '3xl': '1920px',
      },
    },
  },
  safelist: [
    'bg-brand',
    {
      pattern: /.*/,
      variants: ['sm', 'md', 'lg', 'hover'],
    },
  ],
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/typography'),
  ],
};

export default config;

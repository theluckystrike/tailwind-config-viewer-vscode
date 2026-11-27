/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'selector',
  content: [
    './src/**/*.{ts,tsx,mdx}',
    './app/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: '#0EA5E9',
        ink: '#0F172A',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      screens: {
        tablet: '768px',
        desktop: '1280px',
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};

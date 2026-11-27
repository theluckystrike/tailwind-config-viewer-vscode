/** @type {import('tailwindcss').Config} */
module.exports = {
  purge: ['./src/**/*.html', './src/**/*.js'],
  darkMode: 'media',
  theme: {
    colors: {
      primary: '#2563EB',
      danger: '#DC2626',
    },
  },
  safelist: [
    { pattern: /^bg-/ },
  ],
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0f172a',
          indigo: '#3730a3',
          primary: '#4338ca',
          'primary-hover': '#3730a3',
          accent: '#ea580c',
          'accent-soft': '#fff7ed'
        }
      },
      fontFamily: {
        sans: [
          'Nunito Sans',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif'
        ]
      }
    }
  },
  plugins: []
};

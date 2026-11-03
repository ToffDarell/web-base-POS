/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,ts,jsx,tsx}',
    '../app/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        cream: '#FAF6EE',
        pandan: '#14532D',
        calamansi: '#F59E0B',
      },
    },
  },
  plugins: [],
};

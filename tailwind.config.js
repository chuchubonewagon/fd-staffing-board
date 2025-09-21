/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./client/index.html",
    "./client/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'availability-25': '#ef4444',  // red
        'availability-50': '#f97316',  // orange  
        'availability-75': '#3b82f6',  // blue
        'availability-100': '#10b981', // green
      }
    },
  },
  plugins: [],
}
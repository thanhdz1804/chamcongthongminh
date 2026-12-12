/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        paper: "#FAF7F0",
        "paper-warm": "#F3EDE1",
        ink: "#1E293B",
        "ink-muted": "#5C6470",
        notebook: {
          green: "#166534",
          "green-light": "#DCFCE7",
          amber: "#B45309",
          "amber-light": "#FEF3C7",
          red: "#B91C1C",
          "red-light": "#FEE2E2",
          border: "#E5DDD0",
        },
      },
    },
  },
  plugins: [],
};

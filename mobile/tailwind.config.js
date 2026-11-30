/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./app/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Main Backgrounds
        background: {
          DEFAULT: "#171A20", // Dark mode modal-matched background
          light: "#F1F3F6",   // Light mode eye-comfort neutral
        },
        // Surfaces & Cards
        surface: {
          DEFAULT: "#1F232B", // Dark mode surface
          light: "#F6F7FA",   // Light mode surface (soft off-white, no eye strain)
          elevated: "#282D37", // Dark mode elevated
          "elevated-light": "#E8EBEF", // Light mode elevated
        },
        // Borders
        border: {
          DEFAULT: "#2E3440", // Dark mode subtle border
          light: "#D1D6DE",   // Light mode subtle border
          subtle: "#242934",
          "subtle-light": "#DFE3EA",
        },
        // Typography
        textPrimary: {
          DEFAULT: "#E6E9EE", // Dark mode text (soft near-white, no eye strain)
          light: "#1A1D24",   // Light mode text (deep charcoal)
        },
        textSecondary: {
          DEFAULT: "#9DA3AF", // Dark mode muted
          light: "#5A616D",   // Light mode muted
        },
        textTertiary: {
          DEFAULT: "#6F7582",
          light: "#7F8794",
        },
        iconPrimary: {
          DEFAULT: "#E6E9EE",
          light: "#1A1D24",
        },
        iconSecondary: {
          DEFAULT: "#9DA3AF",
          light: "#5A616D",
        },
        // Interaction / Selected (Used across both modes)
        active: {
          DEFAULT: "#353A44", // Dark mode neutral slate
          light: "#E2E5EA",   // Light mode neutral gray
          text: "#E6E9EE",    // Dark mode active text
          "text-light": "#1A1D24", // Light mode active text
        },
        // Badges & Status
        danger: {
          DEFAULT: "#E53935", // Red only
        },
        unread: {
          DEFAULT: "#E53935", // Red only
        },
        verification: {
          DEFAULT: "#E6E9EE", // Dark mode
          light: "#1A1D24",   // Light mode
        },
      },
      borderRadius: {
        small: "6px",
        medium: "10px",
        large: "14px",
        card: "12px",
        pill: "9999px",
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
        xxl: "48px",
      },
    },
  },
  plugins: [],
};

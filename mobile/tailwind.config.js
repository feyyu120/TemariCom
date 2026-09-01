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
          DEFAULT: "#0B0D10", // Dark mode near-black (default)
          light: "#F7F8FA",   // Light mode near-white
        },
        // Surfaces & Cards
        surface: {
          DEFAULT: "#111419", // Dark mode surface
          light: "#FFFFFF",   // Light mode surface (pure white card)
          elevated: "#171A20", // Dark mode elevated
          "elevated-light": "#F1F3F6", // Light mode elevated
        },
        // Borders
        border: {
          DEFAULT: "#242830", // Dark mode subtle border
          light: "#D9DDE3",   // Light mode subtle border
          subtle: "#1A1D24",
          "subtle-light": "#E8EBEF",
        },
        // Typography
        textPrimary: {
          DEFAULT: "#F2F3F5", // Dark mode text (near-white)
          light: "#17191D",   // Light mode text (near-black)
        },
        textSecondary: {
          DEFAULT: "#A7ABB3", // Dark mode muted
          light: "#5F636B",   // Light mode muted
        },
        textTertiary: {
          DEFAULT: "#737780",
          light: "#8A8F98",
        },
        // Interaction / Selected (Used across both modes)
        active: {
          DEFAULT: "#1D2B53", // Primary interaction accent
          text: "#F2F3F5",    // Always near-white inside active buttons
        },
        // Badges & Status
        danger: {
          DEFAULT: "#E53935", // Red only
        },
        unread: {
          DEFAULT: "#E53935", // Red only
        },
        verification: {
          DEFAULT: "#F2F3F5", // Dark mode
          light: "#17191D",   // Light mode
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
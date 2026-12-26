import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Standard shadcn/ui CSS variable mappings
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        border: {
          DEFAULT: "var(--border)",
          strong: "var(--border-strong)",
          hover: "var(--border-hover)",
          focus: "var(--border-focus)",
        },
        input: "var(--input)",
        ring: "var(--ring)",

        // Design System Colors from Vite
        canvas: "var(--color-surface-base)",
        surface: {
          DEFAULT: "var(--color-surface-raised)",
          base: "var(--color-surface-base)",
          raised: "var(--color-surface-raised)",
          sunken: "var(--color-surface-sunken)",
          inverse: "var(--color-surface-inverse)",
          2: "#F0F4F1",
          3: "#E8EDE9",
        },
        ink: {
          DEFAULT: "var(--color-ink-primary)",
          primary: "var(--color-ink-primary)",
          secondary: "var(--color-ink-secondary)",
          tertiary: "var(--color-ink-tertiary)",
          inverse: "var(--color-ink-inverse)",
          2: "#66716C",
          3: "#90A099",
        },
        edge: {
          DEFAULT: "var(--color-edge-default)",
          default: "var(--color-edge-default)",
          strong: "var(--color-edge-strong)",
          hover: "var(--color-edge-hover)",
          focus: "var(--color-edge-focus)",
        },
        line: {
          DEFAULT: "var(--color-edge-default)",
          2: "#C4CCC7",
        },
        navy: {
          DEFAULT: "#173F35",
          mid: "#285C4D",
          light: "#DCEBE4",
        },
        sage: {
          DEFAULT: "#1D5C3E",
          light: "#DCF0E6",
        },
        amber: {
          DEFAULT: "#7A5210",
          light: "#FEF3E7",
        },
        crimson: {
          DEFAULT: "#8B1D1D",
          light: "#FEF2F2",
        },
        iris: {
          DEFAULT: "#2E4A6B",
          light: "#E8EFF6",
        },
        moss: {
          50: "var(--color-moss-050)",
          "050": "var(--color-moss-050)",
          100: "var(--color-moss-100)",
          200: "var(--color-moss-200)",
          300: "var(--color-moss-300)",
          500: "var(--color-moss-500)",
          600: "var(--color-moss-600)",
          700: "var(--color-moss-700)",
        },
        // Semantic shorthand colors (used by ui/badge.tsx, Navbar.tsx)
        success: "var(--color-semantic-success)",
        warning: "var(--color-semantic-warning)",
        error: "var(--color-semantic-error)",
        info: "var(--color-semantic-info)",
        "parchment-200": "var(--color-surface-sunken)",
        "ink-muted": "var(--color-ink-secondary)",

        semantic: {
          success: "var(--color-semantic-success)",
          warning: "var(--color-semantic-warning)",
          error: "var(--color-semantic-error)",
          info: "var(--color-semantic-info)",
        },

        // Luxury Editorial Tokens
        brand: {
          void: "#0A0C10",
          cream: "#F9F6F0",
          moss: "#1B3B2B",
          clay: "#E2DCD2",
        },

        // Legacy Cambium mappings (kept for backward compatibility with shadcn)
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
          light: "var(--color-moss-050)",
          dark: "var(--color-moss-700)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
          moss: "#3E6248",
          mossHover: "#293E30",
          crimson: "#B33D35",
        },
        "background-alt": "var(--color-surface-raised)",

        // Cambium Master Living Materials Tokens
        parchment: "#FAF7F0",
        "mineral-sand": "#F2EBDD",
        limestone: "#E4DCCB",
        "sage-mist": "#DCE6D7",
        "living-algae": "#66866A",
        "living-algae-accessible": "#365F42",
        "text-accent": "#3E6248",
        "text-accent-hover": "#293E30",
        canopy: "#3E6248",
        "deep-moss": "#293E30",
        rootwood: "#805B43",
        loam: "#B89A78",
        "forest-ink": "#202920",
        "bark-grey": "#62685E",
        "quiet-stone": "#85877B",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Plus Jakarta Sans", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Newsreader", "Georgia", "serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "monospace"],
        brand: ["var(--font-brand)", "Manrope", "sans-serif"],
        manrope: ["var(--font-brand)", "Manrope", "sans-serif"],
        editorial: ["var(--font-serif)", "Newsreader", "Georgia", "serif"],
        interface: ["var(--font-sans)", "Plus Jakarta Sans", "system-ui", "sans-serif"],
        data: ["var(--font-mono)", "JetBrains Mono", "monospace"],
      },
      borderRadius: {
        none: "0px",
        sm: "4px",
        DEFAULT: "8px",
        md: "8px",
        lg: "12px",
        xl: "16px",
        full: "9999px",
      },
      boxShadow: {
        none: "none",
        elevation0: "var(--shadow-elevation-0)",
        elevation1: "var(--shadow-elevation-1)",
        elevation2: "var(--shadow-elevation-2)",
        elevation3: "var(--shadow-elevation-3)",
        premium: "0 4px 20px -2px rgba(10, 12, 16, 0.03), 0 12px 40px -6px rgba(10, 12, 16, 0.05)",
        elevated: "0 20px 80px -10px rgba(27, 59, 43, 0.08)",
      },
      spacing: {
        "0.5": "2px",
        "1": "4px",
        "1.5": "6px",
        "2": "8px",
        "3": "12px",
        "4": "16px",
        "5": "20px",
        "6": "24px",
        "7": "28px",
        "8": "32px",
        "10": "40px",
        "12": "48px",
        "16": "64px",
        "20": "80px",
        "24": "96px",
      },
      fontSize: {
        "display-xl": ["64px", { lineHeight: "70px", letterSpacing: "-0.025em", fontWeight: "400" }],
        "display-lg": ["52px", { lineHeight: "58px", letterSpacing: "-0.02em", fontWeight: "400" }],
        "heading-1": ["44px", { lineHeight: "50px", letterSpacing: "-0.015em", fontWeight: "500" }],
        "heading-2": ["34px", { lineHeight: "41px", letterSpacing: "-0.01em", fontWeight: "500" }],
        "heading-3": ["26px", { lineHeight: "33px", fontWeight: "600" }],
        "heading-4": ["20px", { lineHeight: "27px", fontWeight: "600" }],
        "body-lg": ["19px", { lineHeight: "30px", fontWeight: "400" }],
        "body-default": ["16px", { lineHeight: "25px", fontWeight: "400" }],
        "body-sm": ["14px", { lineHeight: "21px", fontWeight: "400" }],
        "label-meta": ["12px", { lineHeight: "17px", letterSpacing: "0.06em", fontWeight: "600" }],
      },
      zIndex: {
        base: "0",
        sticky: "20",
        dropdown: "40",
        modal: "50",
        toast: "70",
        "skip-link": "100",
      },
      keyframes: {
        "float-a": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-10px)" },
        },
        "float-b": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(8px)" },
        },
        "float-c": {
          "0%, 100%": { transform: "translateY(0px) translateX(0px)" },
          "50%": { transform: "translateY(-6px) translateX(4px)" },
        },
      },
      animation: {
        "float-a": "float-a 6s ease-in-out infinite",
        "float-b": "float-b 8s ease-in-out infinite",
        "float-c": "float-c 7s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;

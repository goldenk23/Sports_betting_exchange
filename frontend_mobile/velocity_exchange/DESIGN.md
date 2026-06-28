---
name: Velocity Exchange
colors:
  surface: '#131315'
  surface-dim: '#131315'
  surface-bright: '#39393b'
  surface-container-lowest: '#0e0e10'
  surface-container-low: '#1c1b1d'
  surface-container: '#201f22'
  surface-container-high: '#2a2a2c'
  surface-container-highest: '#353437'
  on-surface: '#e5e1e4'
  on-surface-variant: '#bbcabf'
  inverse-surface: '#e5e1e4'
  inverse-on-surface: '#313032'
  outline: '#86948a'
  outline-variant: '#3c4a42'
  surface-tint: '#4edea3'
  primary: '#4edea3'
  on-primary: '#003824'
  primary-container: '#10b981'
  on-primary-container: '#00422b'
  inverse-primary: '#006c49'
  secondary: '#ffb2b7'
  on-secondary: '#67001b'
  secondary-container: '#b50036'
  on-secondary-container: '#ffc2c4'
  tertiary: '#adc6ff'
  on-tertiary: '#002e6a'
  tertiary-container: '#71a1ff'
  on-tertiary-container: '#00367a'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#6ffbbe'
  primary-fixed-dim: '#4edea3'
  on-primary-fixed: '#002113'
  on-primary-fixed-variant: '#005236'
  secondary-fixed: '#ffdadb'
  secondary-fixed-dim: '#ffb2b7'
  on-secondary-fixed: '#40000d'
  on-secondary-fixed-variant: '#92002a'
  tertiary-fixed: '#d8e2ff'
  tertiary-fixed-dim: '#adc6ff'
  on-tertiary-fixed: '#001a42'
  on-tertiary-fixed-variant: '#004395'
  background: '#131315'
  on-background: '#e5e1e4'
  surface-variant: '#353437'
typography:
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  data-lg:
    fontFamily: JetBrains Mono
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  data-md:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  data-sm:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '700'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 12px
  margin-mobile: 16px
---

## Brand & Style
The design system is engineered for high-stakes, real-time decision-making in sports betting and prediction markets. It targets a sophisticated user base that values speed, precision, and financial-grade reliability. The aesthetic is inspired by professional trading terminals and modern fintech platforms.

The style is **Glassmorphism**, utilized strategically to create a sense of depth and focus without sacrificing performance. Surfaces use semi-transparent backdrops with subtle `backdrop-blur` to maintain legibility against dynamic live data. The interface feels lightweight yet substantial, prioritizing data density and clarity over decorative elements. The emotional response is one of calm, professional authority, allowing the volatility of the markets to take center stage.

## Colors
The color palette is anchored in a "Deep Dark" theme using a Zinc-based grayscale to provide maximum contrast for critical data points.

- **Primary (Emerald-500):** Represents "Buy," "Yes," and positive market movement. It is the primary action color for optimistic positions.
- **Secondary (Rose-500):** Represents "Sell," "No," and negative market movement. It serves as the primary action color for pessimistic positions.
- **Neutral (Zinc-950/900):** Used for the core structural surfaces to minimize eye strain during long trading sessions.
- **Tertiary (Blue-500):** Reserved for informational cues, navigation highlights, and neutral market states.

All interactive elements utilize semi-transparent overlays in their hover and active states to maintain the glass effect. Status colors (Success, Warning, Error) follow standard financial conventions but are tuned for high visibility against the dark background.

## Typography
The typography system is a dual-font approach designed for maximum legibility in data-heavy environments.

- **Inter:** Used for all UI labels, navigation, and instructional text. Its neutral, humanist qualities ensure clarity at small sizes.
- **JetBrains Mono:** Used exclusively for numeric data, currency (₹), and market prices. The monospaced nature ensures that columns of numbers remain aligned as values change in real-time, preventing "jumping" text and aiding rapid scanning.

All typography in this design system uses `antialiased` rendering. Large headlines are kept compact for mobile efficiency, while `label-caps` are used for secondary metadata to create clear hierarchical separation from primary data points.

## Layout & Spacing
This design system utilizes a **fluid grid** optimized for high-density mobile displays. A 4px baseline shift is used to maintain rigorous alignment.

- **Mobile Layout:** Employs a 4-column grid with 12px gutters and 16px side margins. 
- **Density:** Components are designed with "compact" and "standard" padding variants. Compact padding is used within data tables and order books to maximize information on screen.
- **Safe Areas:** Strict adherence to bottom-sheet safe areas for mobile gesture navigation. 

Spacing is used to group related financial data (e.g., price and volume) while larger gaps separate distinct market categories.

## Elevation & Depth
Depth is communicated through **Glassmorphism and Tonal Layering** rather than traditional drop shadows.

- **Layer 0 (Background):** Pure Zinc-950.
- **Layer 1 (Cards/Sections):** Zinc-900 with a 1px border at 10% white opacity.
- **Layer 2 (Modals/Popovers):** Zinc-900 with a 40% opacity, `backdrop-blur-md`, and a 1px border at 20% white opacity to simulate a glass edge.
- **Interaction Depth:** Active states do not use elevation; instead, they use an inner glow or a subtle increase in border opacity to signify a "pressed" glass effect.

## Shapes
The shape language is **Soft (0.25rem)**, leaning towards a technical and precise aesthetic. 

- **Standard Elements:** 4px (0.25rem) corner radius for buttons and input fields to maintain a professional, "sharper" feel.
- **Large Containers:** 8px (0.5rem) for main market cards and bottom sheets.
- **Pills:** Used only for status indicators (e.g., "Live," "Closed") to distinguish them from actionable buttons.

## Components
- **Buttons:** 
  - *Buy/Yes:* Solid Emerald-500 with white text. 
  - *Sell/No:* Solid Rose-500 with white text.
  - *Secondary:* Ghost style with 1px semi-transparent borders.
- **Data Tables (Order Books):** Rows should alternate with a very subtle Zinc-900/Zinc-950 zebra stripe. Use JetBrains Mono for all price points.
- **Input Fields:** Background set to Zinc-950 (darker than the surface) with a 1px Zinc-800 border. Focused state uses an Emerald-500 border glow.
- **Chips:** Small, low-profile indicators for categories (e.g., "Cricket," "Politics"). Use a Zinc-800 background with Inter Medium 12px text.
- **Cards:** Market cards should feature a subtle gradient background (Zinc-900 to Zinc-950) to guide the eye toward the "Buy/Sell" action area.
- **Currency Display:** The ₹ symbol should always precede the value in JetBrains Mono. Use `text-zinc-400` for the symbol and `text-white` for the value to create visual hierarchy within the price.
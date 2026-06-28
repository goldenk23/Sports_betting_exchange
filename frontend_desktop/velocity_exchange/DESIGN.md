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
  tertiary: '#89ceff'
  on-tertiary: '#00344d'
  tertiary-container: '#23acf1'
  on-tertiary-container: '#003d59'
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
  tertiary-fixed: '#c9e6ff'
  tertiary-fixed-dim: '#89ceff'
  on-tertiary-fixed: '#001e2f'
  on-tertiary-fixed-variant: '#004c6e'
  background: '#131315'
  on-background: '#e5e1e4'
  surface-variant: '#353437'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: '1.4'
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  data-lg:
    fontFamily: JetBrains Mono
    fontSize: 18px
    fontWeight: '600'
    lineHeight: '1'
  data-md:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '500'
    lineHeight: '1'
  label-xs:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: '1'
    letterSpacing: 0.05em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 4px
  container-margin: 16px
  gutter: 12px
  component-padding-x: 12px
  component-padding-y: 8px
---

## Brand & Style
The brand personality is professional, high-performance, and analytically focused. Designed for high-frequency sports betting and prediction markets, the system prioritizes speed of comprehension and transactional trust. 

The design style utilizes a **Refined Glassmorphism** approach within a deep dark-mode environment. This involves stacked translucent layers that maintain legibility while providing a sense of depth and modern sophistication. The visual language is "Technical-Premium," borrowing cues from high-end trading terminals to empower users with a sense of control and precision.

## Colors
The palette is centered on a "Midnight Zinc" foundation to minimize eye strain during extended sessions. 
- **Core Background:** Zinc-950 (#09090b) provides the base canvas.
- **Action Emerald (Buy/Yes):** Emerald-500 (#10b981) signifies growth, positive sentiment, and active "Buy" positions.
- **Action Rose (Sell/No):** Rose-500 (#f43f5e) signifies risk, negative sentiment, and "Sell" positions.
- **Surface Strategy:** Elements use Zinc-900 with 50% opacity and a 12px backdrop blur to create a high-tech glass aesthetic.
- **Typography:** Zinc-100 for primary headings and data; Zinc-400 for metadata and inactive states.

## Typography
The typography system is split between **Inter** for structural UI components (menus, labels, headers) and **JetBrains Mono** for all numerical and financial data. 

All price points, volume figures, and odds must use JetBrains Mono with `tabular-nums` enabled to ensure that numbers align vertically in order books and data tables, preventing "shimmering" layouts during real-time updates. Large headlines use tight tracking for a modern feel, while small labels use increased tracking and uppercase styling for maximum legibility in dense layouts.

## Layout & Spacing
This design system utilizes a **Dense Fluid Grid** optimized for information-rich environments. The layout is built on a 4px base unit. 

- **Desktop:** 12-column grid with 12px gutters. Sidebars (Navigation/Order Slip) are fixed width (280px-320px) while the central trading view is fluid.
- **Mobile:** 4-column grid with 16px margins.
- **Density:** High density is preferred. Vertical spacing between line items in lists and tables is kept minimal (8px) to maximize the amount of visible data above the fold.

## Elevation & Depth
Depth is communicated through **Z-index Tonal Stacking** rather than traditional heavy shadows.

1.  **Level 0 (Background):** Zinc-950.
2.  **Level 1 (Cards/Sections):** Zinc-900 at 50% opacity with 12px Backdrop Blur and a 1px border of Zinc-800 at 50% opacity.
3.  **Level 2 (Modals/Popovers):** Zinc-800 at 80% opacity with a subtle 24px blur shadow (Black #000 at 40% opacity).

Avoid large, soft shadows. Interaction feedback is provided by border-color shifts (e.g., a Zinc-800 border changing to Zinc-600 on hover).

## Shapes
The design uses a **Soft (0.25rem)** rounding system. This slight radius maintains a precise, engineered appearance while feeling modern. 

- **Buttons/Inputs:** 4px (0.25rem) radius.
- **Cards/Modules:** 8px (0.5rem) radius.
- **Selection Indicators:** 2px radius for sharp, tab-like highlights.
- **Badges/Chips:** Full pill-shape for status indicators only.

## Components
### Buttons & Actions
- **YES/BUY:** Background Emerald-500, Text Zinc-950 (Bold). High contrast for primary conversion.
- **NO/SELL:** Background Rose-500, Text White.
- **Secondary:** Ghost style with Zinc-800 borders and Zinc-100 text.

### Order Book (Depth Ladder)
- Rows must be tight (24px-28px height).
- Background visualization: Use a horizontal "bar" (Emerald or Rose at 10% opacity) behind the text to represent volume depth.

### Financial Inputs
- **Currency Prefix:** Fixed "₹" symbol in Zinc-400.
- **Numerical Entry:** Always JetBrains Mono.
- **Incremental Steps:** Use small + / - steppers on the right side of the input for quick price adjustments.

### Segmented Controls (YES/NO Toggle)
- A single component split 50/50. The active side takes the full brand color (Emerald or Rose), the inactive side is Zinc-900.

### Contract Cards
- Payout info ("Payout ₹100") should always be anchored to the bottom right in `label-xs` using Zinc-400.
- Live price updates should trigger a brief background flash (Emerald-500/20 for up, Rose-500/20 for down).
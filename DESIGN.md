# DESIGN.md — AnTín (An toàn & Tín nhiệm) Design System Specification

## 1. Design Read
Dual-surface flagship Vietnamese Fintech & Security platform for competition judges, everyday consumers, and SecOps analysts, with a crisp sunlit Trust-First Modern Fintech aesthetic (Pearl White + Deep Forest Emerald + Carbon Ink), zero AI-purple/dark-card-soup clichés, flawless Vietnamese diacritics, and disciplined calm motion.

## 2. Dials
- `DESIGN_VARIANCE: 7` (Landing & Consumer asymmetric split layouts; clear visual rhythm)
- `MOTION_INTENSITY: 5` (Fluid Motion via `motion/react`, isolated `'use client'` leaves, strict `useReducedMotion()` support)
- `VISUAL_DENSITY: 5` (Consumer Workspace) / `7` (SecOps Operations Cockpit)

## 3. Color Palette (Locked Single Accent + Semantic Risk Only)
### Light Mode (Default — Sunlit Trust)
- `--bg-canvas`: `#F8FAFC` (Sunlit Pearl)
- `--bg-surface`: `#FFFFFF` (Crisp Card / Workspace Surface)
- `--bg-subtle`: `#F1F5F9` (Secondary Recessed Panel)
- `--border-hairline`: `#E2E8F0`
- `--text-primary`: `#0F172A` (Carbon Ink)
- `--text-secondary`: `#475569` (Muted Slate)
- `--accent-primary`: `#047857` (Deep Forest Emerald — sole brand accent)
- `--accent-hover`: `#065F46`
- `--accent-soft`: `#ECFDF5`
- `--risk-critical`: `#DC2626` / soft `#FEF2F2` (strictly for real security/scam alerts)
- `--risk-caution`: `#D97706` / soft `#FFFBEB` (strictly for medium caution alerts)

### Dark Mode (Manual Toggle + System Support — Deep Pine-Charcoal)
- `--bg-canvas`: `#0B1110`
- `--bg-surface`: `#121C1A`
- `--bg-subtle`: `#182623`
- `--border-hairline`: `#233632`
- `--text-primary`: `#F1F5F9`
- `--text-secondary`: `#94A3B8`
- `--accent-primary`: `#10B981`
- `--accent-hover`: `#059669`
- `--accent-soft`: `#064E3B`

## 4. Typography
- **Display & UI Body:** `Be Vietnam Pro` (`next/font/google`, weights 400, 500, 600, 700, `subsets: ["vietnamese", "latin"]`) — engineered specifically for stacked Vietnamese diacritics.
- **Financial & Telemetry Mono:** `JetBrains Mono` (`next/font/google`, weights 400, 500, 600) with `tabular-nums` for VND currency, bank accounts, risk scores, IP addresses, SHA-256 fingerprints, and journal IDs.

## 5. Shape, Spacing & Iconography
- **Shape Consistency Lock:** Cards `rounded-2xl` (16px), Inputs & Buttons `rounded-xl` (12px), Badges `rounded-lg` (8px). No conflicting pill vs. square mixes.
- **Icons:** Exclusively `@phosphor-icons/react` (weight `regular` or `duotone`, uniform sizing). Never hand-roll decorative SVG icon paths.
- **Navigation:** Single-line desktop header `h-16` (64px).

## 6. Hard Anti-Slop Rules (Pre-Flight Non-Negotiable)
1. **ZERO em-dashes (`—`) or en-dashes (`–`) anywhere in visible UI copy.** Use commas, periods, colons, or regular hyphens `-`.
2. **NO AI-purple gradients, neon outer glows, or dark-slate card-soup.**
3. **NO 3-equal-feature-card grids.** Use asymmetric bento splits (e.g., 7/5 or 8/4) and clean hairline-separated operational feeds.
4. **NO div-based fake product screenshots.** Use real generated artwork (`public/images/hero-workspace.png`) and live interactive components.
5. **NO generic placeholder names** ("John Doe", "Acme"). Use natural Vietnamese names (*Nguyễn Minh Anh*, *Trần Quốc Bảo*, *Cửa hàng Âm Thanh Minh Châu*).
6. **NO decorative colored status dots** (dots allowed ONLY for real semantic status: live threat severity or active rule state).
7. **NO version stamps (`v1.0 BETA`), scroll cues (`Scroll down`), or section-number eyebrows (`01 / CAPABILITIES`).**
8. **All primary CTA buttons** fit on 1 line at desktop and meet WCAG AA contrast (>= 4.5:1).

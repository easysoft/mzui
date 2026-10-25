---
version: alpha
name: MZUI
colors:
  primary: "#3280fc"
  surface: "#ffffff"
  page: "#f1f1f1"
  text: "#333333"
  textMuted: "#666666"
  focus: "#1b5fc6"
  darkSurface: "#222831"
  darkPage: "#15191f"
  darkText: "#f0f3f7"
typography:
  body:
    fontFamily: "Helvetica Neue, Helvetica, Microsoft Yahei, PingFang SC, Hiragino Sans GB, WenQuanYi Micro Hei, sans-serif"
    fontSize: "14px"
    lineHeight: "1.428571429"
  heading:
    fontFamily: "inherit"
    fontSize: "16px"
    lineHeight: "1.1"
rounded:
  control: "3px"
  small: "2px"
spacing:
  small: "10px"
  base: "20px"
components:
  button:
    minHeight: "30px"
  comfortableButton:
    minHeight: "44px"
---

# MZUI design context

## Overview

MZUI is a CSS-first mobile UI library for forms, navigation, lists, panels and feedback. Its identity is compact Chinese-friendly typography, composable semantic colors, subtle elevation and Flex layouts. Retain this practical application language; avoid importing a new marketing-site aesthetic or a large component framework.

This file records the accepted design contract. Existing Less files remain the canonical implementation: `colorset.less` and `variables.less` → `theme.less` CSS custom properties → shared component rules. DESIGN.md mirrors and explains those values; it does not generate them.

## Colors

The existing brand and status fills stay intact. Solid foregrounds are separate tokens and choose black or white for normal-text contrast. Bright primary, success, warning, danger and info fills therefore no longer assume white text. Text and outline colors use darker semantic colors on light surfaces, lighter colors on dark surfaces.

Runtime theme is selected using `data-mzui-theme="light|dark|system"`, normally on `<html>` so dynamically mounted overlays inherit it. No attribute keeps the light default. System mode follows `prefers-color-scheme`; an explicit light or dark value wins.

| Role | Light default | Dark default | CSS owner / consumers |
|---|---|---|---|
| Page | `#f1f1f1` | `#15191f` | `--mzui-page`: body, page shell |
| Surface | `#ffffff` | `#222831` | `--mzui-surface`: canvas, layer, forms, nav, modal arrows |
| Muted surface | `#f1f1f1` | `#303844` | `--mzui-surface-muted`: disabled fields, gray surfaces, scrollbar track |
| Text | `#333333` | `#f0f3f7` | `--mzui-text`: inherited content |
| Muted text | `#666666` | `#bbc4d0` | `--mzui-text-muted`: help text, text-gray |
| Control border | `#767676` | `#8b96a5` | `--mzui-border`: input boundary |
| Divider | `#dddddd` | `#4f5b6b` | `--mzui-divider`: divider utilities |
| Focus | `#1b5fc6` | `#9bc1ff` | `--mzui-focus`: visible keyboard focus |

Semantic roles use `--mzui-primary`, `--mzui-on-primary`, `--mzui-text-primary` and the same names for secondary, accent, success, warning, danger, info, important and special. Custom brand overrides must supply and verify the fill/foreground pair as well as text color; runtime CSS cannot infer an accessible foreground from an arbitrary overridden fill.

Literal `.white`, `.black` and pale-color surfaces retain their explicit palette meaning. Pale surfaces carry their own dark text so dark theme inheritance cannot put light text on a light fill. Decorative opacity utilities remain caller-controlled and need contextual contrast review.

## Typography

Keep `html` at 20px and the existing `@rem` conversion. Changing the root to 16px would resize legacy layouts. The compact body remains 14px with Chinese system font fallbacks. Comfort density raises fields/buttons to 16px and allows labels and buttons to wrap without clipping. Preserve readable line height and meaningful accessible names when icon labels are used.

## Layout

Keep the existing Flex grid and class names. Flexible content uses zero minimum inline size only at known grid, list, heading and form boundaries. Do not apply `word-break: break-all` globally.

`data-mzui-density="comfortable"` on a root/container opts into at least 44px controls. Existing compact sizing remains the default. Buttons use minimum height rather than fixed height so text enlargement and wrapping can grow the control.

`safe-area` on the page shell opts into device insets. Existing `with-nav-*` and `with-heading-*` compensation uses `--mzui-bar-size` (48px default) plus the matching inset. `viewport-fit=cover` is an application decision. Fixed bars and display layers in that shell receive matching padding. A custom bar height must also update `--mzui-bar-size`.

Safe-area padding does not solve software keyboard resizing. Applications must verify their actual input/overlay flow on iOS Safari, Android Chrome and target embedded browsers. The shell should remain scrollable so focused controls and actions can be reached.

## Elevation & Depth

Preserve existing shadow utilities and layer hierarchy. Elevation separates sections and overlays, rather than decorating every element. Dialog stacking, focus ownership and dismissal are owned by Display JavaScript; visual styles do not replace these behaviors.

Scrollbars remain visible and receive shared theme colors with a 12px WebKit fallback. Forced-color mode returns scrollbar colors to system control.

## Shapes

Keep the established 3px control radius and explicit rounded/circle utilities. Geometry changes use named opt-ins, not unannounced global enlargement. A wrapping circle button may become pill-like; icon-only controls should have a short accessible label and enough hit area.

## Components

| Capability | Canonical owner | Contract / verification |
|---|---|---|
| Form control | `forms.less`, `doc/part/form.html` | Native inputs/selects; unique id/label; linked errors; fieldsets for radio groups |
| Button | `buttons.less`, `mixins/buttons.less` | Native button for actions, minimum height, visible focus |
| Status colors | `colorset.less`, color mixins | Solid and text contrast checked in `tests/css-contract.test.cjs` |
| Theme | `theme.less` | Semantic variables; explicit/system modes; layered surfaces follow theme |
| Overlay | `display.less`, `display.plugs.less`, Display JS | Theme inheritance, bounded scroll area, named dialog and focus lifecycle |
| Density / safety | `accessibility.less` | Explicit comfortable/safe-area options; no global fixed-element offsets |

`prefers-reduced-motion` removes scale/slide transitions and spinning while preserving the visible shown/hidden and loading states. Do not use tiny nonzero animation durations as a blanket workaround. `:focus-visible` has a visible outline; forced-color mode restores system outlines and native radio/checkbox presentation.

## Do's and Don'ts

- Extend existing shared primitives and retain legacy class names.
- Pair every meaningful color with readable text and non-color state information.
- Use labels for fields, names for icon buttons, and native action semantics.
- Test narrow layouts, long text, keyboard use, increased text size, both themes and reduced motion.
- Keep application routing, offline storage and business state outside the styling library.
- Do not claim safe-area, dark mode or a static accessibility scan proves full mobile or assistive-technology acceptance.

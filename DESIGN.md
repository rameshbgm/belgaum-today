---
name: "Belgaum Today"
description: "White editorial surfaces, mineral teal actions, and translucent navigation for readers and the editorial desk."
colors:
  background: "#f3f7f7"
  surface: "#fff"
  ink: "#182528"
  muted: "#4a5c60"
  primary: "#006467"
  primary-hover: "#004c50"
  on-primary: "#fff"
  hairline: "#dce5e6"
  outline: "#758789"
  soft: "#e2f1f0"
  glass: "rgb(255 255 255 / 79%)"
  invalid: "#b42332"
  danger: "oklch(58.6% 0.253 17.585)"
  danger-hover: "oklch(51.4% 0.222 16.935)"
typography:
  display:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "clamp(2.25rem, 4.5vw, 3.75rem)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-.035em"
  lead:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "clamp(1.65rem, 3.3vw, 3.125rem)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-.03em"
  section:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "clamp(1.6rem, 2.8vw, 2.3rem)"
    fontWeight: 700
    lineHeight: 1.13
  brand:
    fontFamily: "Sora, sans-serif"
    fontSize: "clamp(.95rem, 2vw, 1.25rem)"
    fontWeight: 750
    lineHeight: 1.15
    letterSpacing: "-.035em"
  body:
    fontFamily: "Source Sans 3, Arial, sans-serif"
    fontSize: "17px"
    lineHeight: 1.5
  label:
    fontFamily: "Source Sans 3, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    letterSpacing: ".035em"
rounded:
  panel: "16px"
  field: "12px"
  glass: "24px"
  pill: "999px"
spacing:
  gutter: "clamp(16px, 4vw, 40px)"
  target: "48px"
  card-inset: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
    height: "{spacing.target}"
  button-secondary:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
    height: "{spacing.target}"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
    height: "{spacing.target}"
  button-ghost:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
    height: "{spacing.target}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
    height: "{spacing.target}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "10px 14px"
    height: "{spacing.target}"
  navigation:
    backgroundColor: "{colors.glass}"
    textColor: "{colors.ink}"
    rounded: "{rounded.glass}"
  recent-search:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "{spacing.card-inset}"
  carousel-controls:
    backgroundColor: "{colors.glass}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "2px"
---

# Design System: Belgaum Today

## Overview

**Creative North Star: "White editorial desk"**

The BT monogram and Belgaum Today wordmark anchor the public site and editorial desk. White reading surfaces, serif headlines, and original publisher photography give readers a clear route from headline to source.

The navigation and photo controls use Apple Liquid Glass-inspired translucent material. Shared controls apply Material 3 guidance through semantic color roles, visible focus, and generous targets.

**Key Characteristics**

- White reading surfaces with charcoal ink and mineral teal actions.
- Publisher attribution, dates, and stored view counts visible beside stories.
- A floating masthead and carousel controls with opaque fallbacks.

## Colors

### Primary

Mineral teal identifies primary actions, links, focus, and the current section. Deep teal anchors the primary hover state. The soft teal tone provides a quieter fill for secondary buttons, hover states, and unavailable photos. White carries text and icons on solid primary actions.

### Neutral

White is the reading and form surface. Cool off-white marks supporting regions. Charcoal ink carries headlines and main text, with slate for metadata and placeholders. Pale rules divide content and a stronger outline defines fields.

### Status

Invalid fields use a red border alongside an associated error message. Destructive actions use the shared rose button variant.

## Typography

Georgia gives public page titles, section headings, and news headlines an editorial hierarchy. Sora identifies the wordmark and editorial interface headings. Source Sans 3 sets the body, controls, and metadata.

- Public page titles and the home lead use compact serif line heights. Section headings use a smaller serif scale.
- Body copy runs at 17px with a 1.5 line height, stepping to 16px on phones. Long-form prose has a 72-character measure and a looser line height.
- Publisher metadata uses 13px, stepping to 12px on phones. Category labels use teal uppercase. Editorial tables and the carousel counter use tabular figures.

## Layout

The public container reaches 1352px, with reading gutters that grow from 16px to 40px. The floating masthead and editorial shell reach 1312px. Category navigation scrolls horizontally, and wide editorial tables scroll within their containers.

The home lead and briefing rail stack at 799px and below. The browse index moves from three to two columns at that breakpoint, then to one at 440px. The masthead changes from an inline search field to a search icon below 1024px. Story grids become single-column story rows below 640px.

## Elevation & Depth

A soft shadow and inset edges define the masthead, its open menu, the editorial chrome, and the photo controls. Where browser support allows, their translucent white surface uses a 22px backdrop blur and 140% saturation. Opaque white supplies the baseline and the fallback for reduced transparency, higher contrast, and forced colors.

Reading surfaces, forms, and tables use solid fills with hairline separation. The reader detail panel uses an opaque surface above a dim backdrop.

## Shapes

Use gently rounded panels and images (16px), rounded fields (12px), and softened glass containers (24px). Primary actions, navigation hit areas, search history chips, and carousel controls use pill geometry. Thin dividers carry grouping throughout reading layouts and dense data.

## Components

### Buttons

Primary buttons pair a solid teal fill with white content. Secondary buttons fill with soft teal and darken to primary on hover. Outlined and ghost actions use ink with a soft hover fill. Destructive actions use rose. Shared buttons have a minimum 48px height, a visible keyboard outline, and muted disabled states. The public briefing link uses the same primary color and pill shape with 10px vertical and 20px horizontal padding.

### Fields and Search Chips

Labeled fields have an opaque background, a full boundary, and a visible focus outline. The input links an invalid state to its error text. Desktop masthead search uses an outlined white pill and a focus ring around its form. Search history uses compact outlined links with the original search term as the label.

### Navigation

The public and editorial shells use a floating, sticky frame. The active link has a heavier weight, teal text, and a 2px underline. The menu stays close to the masthead and dismisses on Escape or an outside click. Escape returns focus to the menu button.

### Cards and Story Rows

Shared cards use an opaque white surface, hairline border, and optional hover border. Header and footer sections use separate hairline edges. Story rows keep the headline and publisher together and reserve a compact right-hand thumbnail column where a photograph is available.

### Story Carousel

A 16:9 publisher photograph sits above the headline and attribution. A glass pill holds pause and play, previous and next, and the current slide count. Stories advance every three seconds. Hover pauses rotation, and keyboard focus or manual navigation pauses it until the reader restarts it. Autoplay starts paused for reduced-motion users. The polite live region announces manual changes and stays quiet during autoplay.

## Do's and Don'ts

### Do

- **Do** keep publisher attribution, publication information, and stored view counts visible.
- **Do** use opaque backgrounds for prose and dense data.
- **Do** give the current navigation link an underline and retain a visible keyboard focus outline.

### Don't

- **Don't** put translucent material behind long-form text.
- **Don't** convey selection or validation through color alone.

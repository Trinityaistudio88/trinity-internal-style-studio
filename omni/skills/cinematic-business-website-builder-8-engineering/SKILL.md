---
name: cinematic-business-website-builder-8-engineering
description: "## 8. Engineering - Static site, no framework needed: `index.html`, `css/tokens.css`, `css/main.css`, `js/content.js`, `js/site.js`, `js/signature.js`, `img/`. - All text, prices and links live only in `content.js`. - Im"
---

# Cinematic business website builder: 8. Engineering

Version 1. Kind: reference. Source: /mnt/project-files/Cinematic business website prompt (1).md (section "8. Engineering").

## 8. Engineering

- Static site, no framework needed: `index.html`, `css/tokens.css`, `css/main.css`, `js/content.js`, `js/site.js`, `js/signature.js`, `img/`.
- All text, prices and links live only in `content.js`.
- Images in AVIF or WebP with responsive sizes and explicit dimensions. Hero preloaded, the rest lazy.
- Budget: first load under 1.5 MB, LCP under 2.5 s on mobile, 60 fps target, canvas pixel ratio capped at 2.
- Pause animation when off screen or the tab is hidden.
- Semantic HTML, alt text, keyboard focus, title, description, Open Graph image, LocalBusiness structured data from real facts.
- Online payments need a shop backend (WooCommerce, Shopify or Stripe). Never handle card data in this site; ask before adding payments.

## Do not use for

Not stated in the source.

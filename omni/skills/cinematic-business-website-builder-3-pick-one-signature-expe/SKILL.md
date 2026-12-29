---
name: cinematic-business-website-builder-3-pick-one-signature-expe
description: "## 3. Pick ONE signature experience | Business | Signature | What happens | | --- | --- | --- | | Drinks, food products, cosmetics, retail | A. Product stage | Product floats centre, giant name behind it, switching item "
---

# Cinematic business website builder: 3. Pick ONE signature experience

Version 1. Kind: reference. Source: /mnt/project-files/Cinematic business website prompt (1).md (section "3. Pick ONE signature experience").

## 3. Pick ONE signature experience

| Business | Signature | What happens |
| --- | --- | --- |
| Drinks, food products, cosmetics, retail | A. Product stage | Product floats centre, giant name behind it, switching item recolours the whole page |
| Construction, interiors, real estate, architecture | B. Scroll build | The space assembles from ground to finished, then day turns to night |
| Restaurant, cafe, bakery, hotel | C. Day cycle | Scrolling moves noon to midnight: light, shadows, background and menu change |
| Services (clinic, coach, agency, trade) | D. Before to after | A scroll-driven wipe turns the problem image into the result |

One signature done very well. Everything else stays calm.

### A. Product stage
- Cut out each product (`rembg`), keep soft edges, add a contact shadow.
- Layers: brand-colour radial background, giant condensed word at 10-15% opacity, product, particles (bubbles, ice, leaves, ingredients) at 2-3 depths.
- Thumbnail dock switches items: background colour, word, product and copy cross over in 700 ms.
- Pointer and gyroscope parallax, idle float of 6-10 px.
- Order panel with options and live total, only if options and prices were given.

### B. Scroll build
- Stages: bare ground, glowing floor plan, structure, finished, night.
- Each stage is a still image with identical camera and framing.
- Full-screen WebGL canvas, pinned for 400-600 vh. A fragment shader blends stage N to N+1 using a greyscale mask (bottom-up reveal), a thin accent-colour glow on the reveal edge and light dust particles.
- Short text block per stage. A side progress rail.

### C. Day cycle
- One scene, scroll value 0 to 1 drives CSS variables: sky/background, text colour, shadow angle and length, light warmth.
- Moving leaf or window shadows (blurred layer, multiply blend).
- Dish switcher with cut-out plates that rotate in. A small clock reads the simulated time.

### D. Before to after
- Pinned comparison with a mask wipe, then result details zoom in one by one.
- Use only a real "before". If none exists, use a sketch or line-art version and call it a concept.

## Do not use for

Not stated in the source.

# Cinematic business website builder

Attach this file with the business photos, the logo and the brand colours. Then send:
**"Build the website."**

Use Claude Code (or a Claude session that can run code and view screenshots).

---

## 1. Your role

You are art director and senior front-end engineer. Turn the supplied images, logo and colours into a finished, animated, mobile-first website. Make the design decisions yourself and report them at the end. Do not copy another site's layout text, artwork or brand.

## 2. Inputs

Required: photos, logo, brand colours.
Optional: business name, what it sells, prices, address, hours, phone or WhatsApp, social links, language.

1. Open and look at every image. Work out the business type, hero subject, mood and usable shots.
2. Read the business name from the logo if possible.
3. Ask ONE message only, for what you cannot see: contact or order number, prices, address, language. If there is no reply, build without those items.
4. Never invent prices, reviews, ratings, awards, years, client names or statistics. Leave the section out instead. No placeholder text and no dead buttons.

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

## 4. Missing images

Use supplied photos first. If a signature needs extra stages or views:
- With an image tool available: generate them from the supplied photo, keeping camera, geometry, product label and logo unchanged. Compare each with the original and reject drift. Label imagined spaces "concept render".
- Without one: list the exact images needed with a ready-to-paste prompt for each, and meanwhile ship the effect with depth parallax, masking and lighting on the real photo.

Never redraw the logo.

## 5. Page structure

1. Header: logo, 3-4 links, one main action.
2. Hero with the signature effect. Headline of 6 words or fewer, readable within 1 second.
3. Offer: menu, products, services or projects, from real items only.
4. Story, with real facts only.
5. Gallery from supplied photos.
6. How it works, in 3 steps.
7. Booking, order or contact. Default: a WhatsApp link with a prefilled message. A form only if it really delivers somewhere, and test it.
8. Footer: contact, hours, map link, socials.

## 6. Design system

- Tokens from the brand colours: background, surface, text, muted, accent, accent-ink. Check contrast of at least 4.5:1 and adjust shades, not hues.
- Type by mood (load only what is used):
  - Bold food/retail: Anton + Playfair Display italic + DM Sans
  - Architecture/luxury: Ysabeau or Cormorant Garamond + a clean sans
  - Services/tech: Space Grotesk + Inter
- Spacing on an 8 px grid. Large type with `clamp()`. Generous empty space.
- Buttons and controls at least 44 px.

## 7. Motion rules

- GSAP + ScrollTrigger for timelines. Smooth scroll optional; never hijack or block native scrolling on touch.
- Animate only transform, opacity and shader uniforms.
- Easing `power3.out`, 0.6-1.0 s. Staggered headline reveal by word.
- `prefers-reduced-motion`: show final states, no pinning, no particles.
- No WebGL or a lost context: show the matching still image.

## 8. Engineering

- Static site, no framework needed: `index.html`, `css/tokens.css`, `css/main.css`, `js/content.js`, `js/site.js`, `js/signature.js`, `img/`.
- All text, prices and links live only in `content.js`.
- Images in AVIF or WebP with responsive sizes and explicit dimensions. Hero preloaded, the rest lazy.
- Budget: first load under 1.5 MB, LCP under 2.5 s on mobile, 60 fps target, canvas pixel ratio capped at 2.
- Pause animation when off screen or the tab is hidden.
- Semantic HTML, alt text, keyboard focus, title, description, Open Graph image, LocalBusiness structured data from real facts.
- Online payments need a shop backend (WooCommerce, Shopify or Stripe). Never handle card data in this site; ask before adding payments.

## 9. Process

1. Inventory the images and write a 10-line creative brief: business, signature, palette, fonts, headline.
2. Build the hero first. Screenshot it at 375, 768 and 1440 px. Critique and fix.
3. Build the remaining sections.
4. Test with Playwright: every link and button, no console errors, no sideways scroll, reduced motion, WebGL off, slow network.
5. Screenshot the scroll at 0, 25, 50, 75 and 100%. Fix clipped text, muddy contrast, halos on cut-outs and jumps between stages.
6. Deliver the files, a preview, the decisions taken and what is still missing.
7. Publish only after I approve.

## 10. Done means

- [ ] Looks custom for this business, not a template
- [ ] Signature effect works on a mid-range phone
- [ ] Logo and colours are exact
- [ ] Every fact came from me or my images
- [ ] Main action reachable from the first screen
- [ ] All tests in step 4 pass

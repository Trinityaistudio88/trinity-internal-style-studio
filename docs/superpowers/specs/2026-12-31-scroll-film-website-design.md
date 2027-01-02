# Scroll-film website maker: design

Approved by the owner in conversation on 2026-12-31 ("Go with this design").

**Why:** the studio accepts a 3D website order but builds plain text sections. The owner wants the scroll websites seen in 12 Instagram references (product transforms while you scroll), made automatically, to sell to client businesses.

**What it does.** Input: a niche or idea, 1 to 5 pictures, optionally a logo, brand colours, business name, WhatsApp, booking link, email, address, hours. Output: a finished website folder, a private preview and a download.
1. Claude plans ONE physical transformation in four stages, the words, palette and type.
2. ChatGPT makes four matching 16:9 pictures; each derives from the first. The picture inspector refuses weak ones.
3. LTX makes three 6-second shots, each from one picture to the next (`last_frame_uri`). A refused, failed or unaffordable shot becomes a slow dissolve between its two pictures.
4. The studio builds a static site: pinned film, real HTML words, offer, steps, the owner's untouched photos, contact.
5. It is measured at 390, 820 and 1440 px and reviewed. Below 95 it is corrected and rebuilt, at most twice.
6. The owner opens a private preview, may ask for changes, and downloads it. The studio never puts it online.

**Rules.** No invented prices, figures, reviews, awards or contact details. Contact comes only from the order. No business name means an invented brand, labelled as a concept on the page. No dead buttons. Reduced motion shows four stills. The client's colours are used, not Trinity's. Paid use stays inside the existing $25 monthly limit; three shots cost $2.34 with ltx-2-5-fast.

**Approaches.** (a) Scroll film from pictures and shots: most realistic, automatic. Chosen. (b) Live 3D models: visitors can rotate them, but realism is weak without model work. (c) No-code builder: quick, hard to repeat or check. Product stage and playful tools come later.

**Left to the builder / my calls.** The format is the existing `website3d`, shown as "Cinematic website"; plain `website` is unchanged. Frames (48 per shot, WebP, landscape and 3:4 portrait sets) are drawn on a canvas. Printed labels on a client's product are not generated, because the picture tool may not make text: the film shows the object unlabelled and the real photos appear below it.

**Not included:** domains, hosting, payments, forms, changes to pictures of a finished site.

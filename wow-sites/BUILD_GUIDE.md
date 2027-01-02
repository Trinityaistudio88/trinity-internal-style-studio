# How to build these sites

## What the reference profile posts
Reels of food and drink landing pages shown on a laptop: coffee, iced drinks, ice cream,
chocolate, wraps and grills. Common ingredients: one oversized hero product, warm dark
colours, very large headlines, flying ingredients, flavour cards and a builder or add-to-cart.
The reel checked was labelled "AI content", so treat the videos as concepts, not proof
of a working site. These templates use their own brands, code and drawings.

## See them on your computer
1. Open the repo on GitHub.
2. Choose Code, then Download ZIP, and unzip it.
3. Open `wow-sites/index.html` in your browser. No install or server is needed.

## Make one your own
Open the page's file in any text editor, save, then refresh the browser.

| Change | Where |
|---|---|
| Colours and fonts | `:root{...}` near the top of the file |
| Headlines and prices | The text between the HTML tags |
| Gelato flavours | The `menu` list near the bottom of `scoops.html` |
| Coffee flavour colours | `flavour('#milk','#foam')` on each Preview button |

## Add real product photos (the biggest upgrade)
1. Photograph or generate your product on a plain background and remove the background.
2. Save it as `product.png` in `wow-sites/`.
3. Replace the `<svg ...>...</svg>` drawing with `<img src="product.png" alt="Describe it">`.
   In the coffee and gelato pages, also delete the script lines that update the drawing.

## Build a new one in five steps
1. Pick one product and one thing the visitor can do (pour, stoke, stack).
2. Choose two fonts and four colours.
3. Copy the closest template and replace its words.
4. Swap in your drawing or photo.
5. Check it on a phone, and with "reduce motion" turned on.

## Before a real launch
- The order button only counts on screen. Real orders need a checkout such as Shopify or Stripe.
- Replace the made-up brand names and footer note.
- Use only photos, fonts and logos you have the right to use.

## The cinematic templates
`abyss.html` (canvas underwater scene), `villa.html` (drag comparison and booking calendar) and
`chrome.html` (WebGL liquid metal) follow the dark, single-scene style of @guigrigoletto_.
All code and brands here are original.

## The workflow that creator describes
His caption for one project lists: design in Figma, images in ChatGPT, video in Google Flow,
code with Claude Code. You can follow the same order.

1. **Design:** sketch the first screen in Figma, or on paper.
2. **Images:** generate the main scene. Example prompt:
   `Wide cinematic photo of [subject], single soft light from above, dark background, empty space on the left for a headline, no text, no logos.`
3. **Video (optional):** turn the image into a 5 second loop. Example prompt:
   `Slow camera push towards the subject, gentle movement, seamless loop, no cuts.`
4. **Code:** give Claude Code the closest template and this prompt:
   `Copy wow-sites/villa.html to a new file for [business]. Use my image hero.jpg as the hero, keep it working on phones, respect reduced motion, and change the words to: [your text].`
5. **Check:** open it on a phone and try every button.

To use a video as a hero background:
`<video src="loop.mp4" autoplay muted loop playsinline></video>`

## Add-on 3D skills
See [SKILLS.md](SKILLS.md) for ready-made effects you can add with a coding agent.

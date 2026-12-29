---
name: reel-studio
description: "Edit vertical short-form reels in code: captions, motion graphics, named styles. Use for any clip, script or product to turn into a reel. Picks style and effects automatically."
---

# reel-studio

Version 1. Kind: reference. Source: /mnt/project-files/reel-studio.skill (reel-studio/SKILL.md).

# Reel Studio

Turn a raw clip, script or product into a finished 1080x1920 MP4. Choose the style yourself; do not ask which one.

## 1. Pick exactly one style (first match wins)
| Signal in the request or footage | Style | Read |
|---|---|---|
| Voiceover, quote or idea with no presenter footage; storytelling, education, opinion | Collage Kinetic | references/collage-kinetic.md |
| Brand promo, hiring, launch, offer, agency or personal brand with a presenter | Brand 3D | references/brand-3d.md |
| Art, culture, luxury, history, design, portfolio, "a world to walk through" | Gallery World | references/gallery-world.md |
| Talking head explaining money, a product, an app, a problem and fix, steps | Presenter Explainer | references/presenter-explainer.md |
| Casual creator talking head listing tricks or tools | Effect Mix | references/effects-17.md |

If two match, choose the one that fits the footage available. A style that needs a presenter is invalid without presenter footage. State the choice and one-line reason in the edit plan.

User overrides: "use collage / brand / gallery / explainer / mix" wins over the table.

## 2. Follow the pipeline
Read references/pipeline.md before writing any code.

## 3. Rules for every style
- One accent color per video. One busy layer at a time. A visual change every 1.5 to 3 seconds.
- Text stays out of the top 12% and bottom 20%, and off eyes and mouth.
- Never invent numbers, reviews, headlines, endorsements or screenshots of real people or companies.
- Use only assets the user owns, has licensed, or that you generate. Do not copy another creator's footage, logo or brand.
- Not finished until you have looked at rendered frames from every scene and fixed what is wrong.

## 4. Commands
- "Edit this": choose everything.
- "Edit this, premium|fun|tech|sales": bias the choice.
- "Three versions": same script, three different styles, 6-second samples.
- "Again, different": same style family rules, new layouts and effects.

## Do not use for

Not stated in the source.

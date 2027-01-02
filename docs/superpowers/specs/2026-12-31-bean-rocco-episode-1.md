# BEAN & ROCCO — Episode 1: "The Hot Coffee" production package

Status: a first cut is rendered by `omni/episodes/hot_coffee.py`. It has been checked on still frames only, not watched or heard by a person.

## Route chosen

- **Built (free):** `omni/episodes/hot_coffee.py` animates the three-panel storyboard: soft masks for ears, brows and bodies, painted eyelids, camera moves and synthesized sound.
  `python3 omni/episodes/hot_coffee.py storyboard.jpg episode.mp4` (needs numpy, Pillow and ffmpeg).
- **LTX decision:** worth it for sequence 2 only (Bean climbing and tipping the basket, which masks cannot do).
  One 10-second clip is about $0.60 on ltx-2-3-fast or $1.30 on ltx-2-5-fast. (An earlier version of this file wrongly said $1.80, the price of 30 seconds.)
- **Before publishing:** draw each sequence as its own 1080x1920 picture; the storyboard panels are upscaled about 2.3 times.

## Three comedy versions, then the choice

| Version | Mechanism | Strength | Weakness |
|---|---|---|---|
| A. Dry-mug spa | Bean turns a dry mug into a spa while Rocco fights for his coffee. | Clear payoff: Bean gets the peace first. Readable silent. | Needs a close-up for the last beat. |
| B. Swapped mug | Bean swaps Rocco's cup for a cold tea she is sure is "better". | Simple gag. | Weaker ending; no visual surprise. |
| C. Jacket hideout | Bean climbs into Rocco's collar as he lifts the cup. | Uses his anatomy well. | Fiddly motion; lower readability at phone size. |

**Selected: A.** It has the strongest unpredictable payoff and it reads without sound. Its ending matches "Dad gets five minutes, Bean gets them first."

## Shot plan (3 × 10 s, 1080×1920)

**Sequence 1 (0–10 s): the freeze.** Rocco in the armchair, mug raised, Bean asleep on a knitted cushion. Bean's eye opens, her floppy ear lifts, she squeaks. Rocco freezes one inch from the cup. Eyebrows move first. Hold the realisation.
- Start frame: Rocco reclined, mug at chest height, morning light from the left, Bean on the cushion at the lower right.
- Motion: slow push-in, Bean's ear lift first, squeak, Rocco's brows then eyelids, 0.8 s hold.
- Layer plan: Rocco body static, brows and eyelids separate layers; Bean ear separate layer. 

**Sequence 2 (10–20 s): the escalation.** Bean presents a toy, Rocco picks up socks, Bean tips a laundry basket and climbs it holding the yellow duck. Rocco returns to the cup: the steam is gone. He stares, exhausted.
- Rule of three: toy, socks, basket. Each is bigger than the last.
- Layer plan: socks and basket as separate movable objects; the cup is a static prop.

**Sequence 3 (20–30 s): the payoff.** Rocco reheats the coffee and raises it. A rubber-duck squeak. Rack-focus reveal: Bean in the dry oversized mug with pom-pom spa, eyes closed. Rocco looks at her, then at his cup, and raises one eyebrow. Bean opens one eye with a satisfied smile. Hold.
- Static medium shot for the deadpan beat. No camera move on the final eyebrow.
- Loop: the final frame returns to the armchair framing of sequence 1.

## Prompts and checks (per sequence)

- **Negative prompt (all sequences):** no morphing, no facial drift, no extra limbs, no horn changes (horns on the nose only, one large and one small), no fur or jacket changes, no duplicated characters, no floating objects, no unstable backgrounds, no text, no hot coffee near Bean.
- **Continuity:** Bean's eye colour and ear shapes, Rocco's jacket and brass zip, the cream muzzle and belly, the armchair and cushion placement, and the lighting direction (warm light from the left).
- **Scale:** Bean stays palm-sized next to Rocco in every frame.

## Gate before any approval

Each sequence is accepted only if a person has inspected the actual frames for:
1. Identity: ears, eyes, horns, markings, jacket, scale.
2. Continuity between sequences (start and end frames match).
3. The gag reads with the sound off.
4. Sound: squeak, socks, duck squeak, no constant background.
5. Mobile readability at phone size.

Scores are recorded only after inspection. No score is recorded in this package.

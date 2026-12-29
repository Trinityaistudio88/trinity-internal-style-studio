---
name: automatic-websites-and-ad-reels-playbook
description: "Automatic websites and ad reels playbook Dec 29, 2026 · Daniela What @enkywebstudio actually does The account shows 271 posts and about 58K followers, and sells custom sites plus a course. I scanned 178 reels in the grid"
---

# Automatic websites and ad reels playbook

Version 1. Kind: reference. Source: /mnt/project-files/Automatic websites and ad reels playbook.pdf (whole document).

Automatic websites and ad reels playbook
 Dec 29, 2026 · Daniela



What @enkywebstudio actually does
The account shows 271 posts and about 58K followers, and sells custom sites plus a course.
I scanned 178 reels in the grid, read page data for about 80, and checked three top reels
frame by frame (audio not heard).


 Reel                   Views      What happens

 Coffee beans           1M         Beans split, fall into a grinder, pour, become a latte, as one 8
                                   s scroll

 Grind, pour, sip       721K       Three steps, the liquid carries you into the next section

 Chocolate sundae       447K       Hook “Client: I want a website”, then a scoop turns into a
                                   full sundae



The formula
 • 8 to 9 seconds, vertical, no talking head visible.
 • A laptop on a wood table, soft side light, the camera slowly pushing in.
 • One product, one continuous transformation, huge serif headline, two or three colors.
 • Every section is a step of a process, and an object connects each step to the next.
 • Sometimes a one-line hook on top.

Important: the previews are AI video
Instagram labels the reel I checked for comments as AI content, and one commenter says
the previews are AI and nothing is coded. Their course page describes making hero visuals
with AI, turning them into short videos, planning scroll sections and having AI build the page.
It names Google AI Studio, ezgif and ChatGPT, lists $29, and does not mention Claude.

So there are two different products: a concept video that looks like a website, and a
working website that behaves like it. The next two sections build both.




                                                                                                      1/6
Fully automatic website: one prompt
Save the block below once as ~/.claude/skills/scroll-site/SKILL.md . After that, the
whole request is /scroll-site specialty coffee . Claude writes code but cannot
generate video by itself: connect Higgsfield (paid credits) with claude mcp add --
transport http higgsfield https://mcp.higgsfield.ai/mcp , or make the clips
yourself in Google Flow and drop them in the folder.

 ---
 name: scroll-site
 description: Build a cinematic scroll-story website from a theme, with
 optional logo, colors or description.
 ---
 INPUT: $ARGUMENTS. Only the theme is required. If a logo or colors exist,
 derive the palette from them.
 Do not ask questions unless the theme is missing. State your assumptions at
 the end.

 1 CONCEPT. Pick one hero object and a 3-step transformation (raw -> process -
 > reward).
   Write brand name, 3 short serif headlines, subcopy, palette (3 colors), 2
 fonts.
 2 KEYFRAMES. Make 4 still images, 16:9, same camera, lens, light and
 background:
   K1 raw, K2 process, K3 near result, K4 reward. Keep empty space for
 headlines.
   No text, logos or UI inside the images.
 3 CLIPS. Make 3 clips with first and last frame: K1->K2, K2->K3, K3->K4.
   Locked camera, one continuous physical motion, no cuts, no morphing of
 solid objects.
   Quote the credit cost and wait for yes. Retry a bad clip at most twice.
   If no video tool is connected, write the 4 image prompts and 3 motion
 prompts to
   prompts.md, then stop until the files are in assets/.
 4 FRAMES. ffmpeg: join the clips, export WebP frames (about 150 desktop at
 1600 px,
   about 75 mobile at 800 px).
 5 BUILD. Next.js, TypeScript, Tailwind, GSAP ScrollTrigger, Lenis. One pinned
 canvas
   draws the frame for the scroll position. Headlines, nav and buttons are
 real HTML.
   All brand content lives in site.config.ts.




                                                                                       2/6
 6 SAFEGUARDS. Preload first frame, load the rest progressively, keep a poster
 if loading
   fails, respect prefers-reduced-motion with 4 stills, mobile frame set, AA
 contrast.
 7 VERIFY. Production build, then Playwright at 390 px and 1440 px: screenshot
 at 0, 25,
   50, 75 and 100 percent scroll, check the console, fix, repeat. Report what
 failed.
 8 FINISH. Give the local URL and screenshots. Deploy only if I ask.
 Never invent testimonials, statistics, prices or contact details.



Why frames instead of real 3D
A frame sequence can look photographic (liquid, food, steam) and behaves predictably on
scroll. The cost is page weight and no free camera rotation. Use React Three Fiber only
when visitors must spin or configure a product.


Still-image prompt pattern
 Studio product photo of [object, state]. Centered right, locked eye-level camera, 85mm,
 soft window light from the left, seamless [color] background, photoreal, empty space on
 the left third. No text, no logo, no hands.



Motion prompt pattern
 Locked camera. [One action, for example: the beans crack open and pour into the grinder].
 Smooth, continuous, constant light and background. No cuts, no zoom, no new objects.


Google’s Veo 3.1 supports first and last frame generation in 16:9 or 9:16.


The ad reels

Route A: real website, rendered by script (free, exact, tested)
This records your actual site and places it in a laptop on a desk, 1080x1920, with a slow
push-in and an optional hook. The mockup is drawn in code, so it is cleaner and less
photographic than theirs.




                                                                                             3/6
 pip install playwright && playwright install chromium     (ffmpeg must be
 installed)
 python reel.py http://localhost:3000 reel.mp4 --hook "Client: \"I want a
 website\"\nThe website:"
 python -m unittest test_reel


The hook syntax above is for a macOS or Linux terminal; in PowerShell, pass a one-line hook.
The script and test file are attached to the chat as reel.py and test_reel.py . Limits: it
captures frame by frame, so autoplaying loops may not look smooth, and scroll animations
with long smoothing can lag. There is no music; add it in Instagram or CapCut.


Route B: photographic concept, AI video (their look)
 1. Make one still of an empty-screen laptop: Vertical 9:16 photo, open laptop on a
    walnut table, soft side window light, blurred cafe, screen facing camera
    and plain black.
 2. Make two screen designs from your keyframes (start section and end section).
 3. Put each design on the laptop screen with an image editor, keeping the same table and
    camera. These are your first and last frames.
 4. Animate: The website on the laptop scrolls smoothly from the first section
    to the second; [object] pours down and becomes [result]. Camera slowly
    pushes in. The laptop and table stay still. No cuts.
 5. Generate 8 seconds at 9:16. Reject clips with warped text or a bending laptop.
 6. Add the hook text and audio in an editor, not in the video model.

Label it as AI and call it a concept. Do not present it to a client as a working site you built.


One prompt for the whole reel

 /ad-reel [theme or site URL]
 Decide the route: a URL means Route A (run reel.py on the real site); only a
 theme
 means Route B (concept video, quote credits first, wait for yes).
 Deliver: the mp4, 5 hooks, a caption, a cover frame, and 3 variations of the
 first 2 seconds.
 Length 8 to 9 s, 1080x1920, hook inside the middle safe area, first frame
 already moving.
 Label AI footage as AI. No fake client quotes or numbers. Never post; I post.




                                                                                                   4/6
To make /ad-reel work, save those lines with reel.py as ~/.claude/skills/ad-
reel/SKILL.md , with a name and description on top like the website skill.


Hooks to test

 Hook                                                  Use it for

 Client: “I want a website” / The website:             Selling the service

 Your coffee deserves better than a template           One niche

 Scroll this and tell me you’re not hungry             Food brands

 We built this for a [niche]. Yours is next            Portfolio, only if you really built it

 POV: your website sells before you speak              Broad reach



Posting plan to test
The account posts the same niche repeatedly, often two reels a day, and a few take off. Try
14 reels in 7 days: 2 niches, 7 transformations, 2 hooks. Keep the niche and hook with the
best watch-through and saves, then remake that one.


Setup and run order
 1. Install Claude Code, Node.js, Python and ffmpeg.
 2. Save the scroll-site skill. Connect a video tool or plan to make clips by hand.
 3. Run /scroll-site [theme] . Approve the keyframes before paying for video; most
    quality problems start there.
 4. Open the local site on your phone and computer.
 5. Run reel.py on it, or make a Route B concept.
 6. Post it yourself.




                                                                                                5/6
Full request you can paste without saving any skill
 Build me a cinematic scroll-story website for [theme]. Logo/colors: [optional].
 Pick the hero object and a 3-step transformation yourself. Write 4 keyframe prompts and
 3 motion prompts, or generate them if a video tool is connected (quote cost first).
 Build it with Next.js, GSAP ScrollTrigger and Lenis using a canvas frame sequence, real
 HTML text, mobile frames and reduced-motion support. Test at 390 and 1440 px, show
 screenshots, then give me an 8-second vertical reel of it. Do not deploy or post.



What is not automatic
 • Claude cannot create video or images without a connected tool or your files.
 • AI clips sometimes warp objects. Expect retries and pay for them.
 • Product claims, prices, photos of the client’s real items and legal pages come from the
   client.
 • The scroll-site skill is a specification: I have not run a full build with it. reel.py was
   run and passed its 4 tests on a simple test page, not on a finished 3D site.




                                                                                                6/6

## Do not use for

Not stated in the source.

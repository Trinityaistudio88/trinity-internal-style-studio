---
name: reel-studio-setup-and-style-guide
description: "Reel Studio: setup and style guide This guide goes with the reel-studio.skill file. It gives Claude four reel styles, the 17 effects from the first reel, one build process and rules for choosing between them automaticall"
---

# Reel Studio setup and style guide

Version 1. Kind: reference. Source: /mnt/project-files/Reel Studio setup and style guide.pdf (whole document).

Reel Studio: setup and style guide
This guide goes with the reel-studio.skill file. It gives Claude four reel styles, the 17 effects
from the first reel, one build process and rules for choosing between them automatically.


Add the skill

Claude Code (recommended for rendering)
 1. Download reel-studio.skill and rename it to reel-studio.zip.
 2. Unzip it into your personal skills folder, so that you have ~/.claude/skills/reel-
    studio/SKILL.md (on Windows, %USERPROFILE%\.claude\skills\reel-
    studio\SKILL.md ). For one project only, use .claude/skills/reel-studio/ inside
    that project.
 3. Start Claude Code and type /reel-studio , or just ask for a reel.


Claude app or claude.ai
 1. In Settings > Capabilities, turn on Code execution and file creation (it may be named
    Create and edit files).
 2. Click Plugins in the sidebar, then Add > Upload plugin, and pick reel-studio.zip. If your
    sidebar says Customize instead: Customize > Skills > + > Create skill > Upload a skill.
 3. Turn the skill on in your skills list.

Menu steps are from Anthropic’s skills help page. Team and Enterprise admins can disable
uploads. Skills added only to the Claude Code folder stay on that computer.


First run
Send a 20 to 30 second clip with: “Use reel-studio. Set up the project, then give me three
6-second style samples.” Fix what you dislike before editing full reels.




                                                                                                    1/3
Which style for which reel

 Your reel                          Style             What you film or send          Length to
                                                                                     aim for

 Motivation, lesson, story,         Collage Kinetic   voiceover or script            12 to 20 s
 quote, faceless page

 Hiring, launch, offer, agency      Brand 3D          you, mid or full body, space   15 to 30 s
 or coaching intro                                    above your head

 Design, art, luxury, history,      Gallery World     script and your images         15 to 25 s
 portfolio, course reveal

 Finance, real estate, SaaS,        Presenter         talking head to camera, real   20 to 45 s
 product or problem and fix         Explainer         figures, screenshots

 Creator tips, tool lists, behind   Effect Mix (17    talking head with gestures     20 to 40 s
 the scenes                         effects)


The lengths are my suggestions, not measured results.


The styles in detail

Collage Kinetic
Off-white poster backgrounds, black-and-white cut-outs, one accent color, giant words,
black space scenes and an occasional 3D mascot. Strongest without a presenter.

  “Use reel-studio, collage style, cobalt accent. Voiceover attached. Topic: why most
  people quit in week two.”


Brand 3D
Real presenter in a bright room, heavy italic 3D words behind them, floating cards, clouds,
springy motion, ending on a grid of scenes.

  “Use reel-studio, brand style, royal blue. We are hiring two editors. CTA: comment
  APPLY.”




                                                                                                  2/3
Gallery World
A camera gliding through columns, gold frames and painted walls, with serif headlines. Your
work appears inside the frames.

  “Use reel-studio, gallery style. Show my six interior projects and end on the word
  Portfolio.”


Presenter Explainer
Talking head with a giant word behind, prop cards, a phone mockup, a score dial and a
checklist. It has five color variants: orange, violet glass, cream serif, red poster and bright
blue.

  “Use reel-studio, explainer style, orange. Audience: first-time home buyers. Use only
  the numbers in the attached sheet.”


Effect Mix
The 17 effects, 6 to 10 per 30 seconds, chosen from what you say in each line.

  “Edit this, fun.”


Getting closer to that quality
 • Images matter. The mascots, robot, museum rooms and cut-outs look like separately
    generated or licensed artwork (my inference). Supply an image generator or your own
    assets, or Claude will fall back to type and shapes.
 • Film for cut-outs. Even light, plain background, stand away from the wall.
 • Give feedback in scene terms. For example: “Scene 3: bigger word, slower camera.”
    Ask Claude to save repeated corrections into the skill.
 • Start with Collage or Explainer. Gallery World and 3D scenes are the hardest to get
    right.


What this is based on
I watched sampled frames from nine reels on @edita.clubb. These styles and specs are my
own reconstruction, not their prompts, which they offer through their community. Their
FREE GUIDES highlight points to a Telegram group for free guides; I did not join it. The skill
has not been test-rendered, so expect to tune the first few edits.



                                                                                                  3/3

## Do not use for

Not stated in the source.

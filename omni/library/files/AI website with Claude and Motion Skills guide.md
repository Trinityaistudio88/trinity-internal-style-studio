# Building AI-powered websites with Claude and Motion Skills

Guide by Alex Nexford (instagram.com/alex.nex.tech), added to the studio with corrections checked against the repository on 2027-01-02.

### Before you start
- Claude. Plans and limits: https://claude.com/pricing
- Motion Skills: https://github.com/DigitalRavagers/claude-motion-skills (MIT). It is an index: it listed 53 skills in 16 packs, and each pack is its own repository under github.com/iart-ai. Cloning the index installs no skills.

### 1. Install Claude and Motion Skills
1. Install Claude Code, which runs the skills.
2. Install only the pack you need. For websites:

```bash
npx skills add iart-ai/web-animation-skills
```

3. Before installing a pack, read its SKILL.md files and scripts: they are third-party instructions and code that run with your access. The studio has not reviewed or installed any pack.
4. Check it works: ask Claude for a short sample animation.

### 2. Generate the website design
Prompt, with your industry filled in (restaurant, fitness center, online store):

```
Create a cinematic animated website with real hero videos for a [Your Industry] business.
```

Review the result and say what to change. Be specific: business name, offer, colours, pictures you own.

The skills animate with code. Filmed-looking hero video comes from a video generator or your own footage, and a generator may charge for it.

In this studio: on Create, choose Cinematic website and give the business, a few pictures and the contact details. The studio films the hero and stays inside its monthly spending limit.

### 3. Finalize and deploy
1. Get the files: ask Claude for HTML, CSS and JavaScript, or use Download on a studio website.
2. Check and edit words, prices, contact details and links.
3. Pick a host: GitHub Pages, Netlify or Vercel.
4. Upload the files as the host describes.
5. Verify (the original left this step empty, so this is the studio's suggestion): open the live address on a phone and a computer, press every button and link, and check the videos play.

The studio never puts a website online by itself.

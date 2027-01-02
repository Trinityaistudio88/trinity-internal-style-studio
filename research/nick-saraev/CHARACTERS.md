# Characters: what he teaches

## Keeping an AI character the same in every shot
[Source post](https://www.instagram.com/reel/Dg7zB_IhUOJ/)
1. Make **one character sheet** with three panels: face close-up, front of body cropped at the neck, back view.
2. Plain white background and flat light, so only the character is learned.
3. Use that sheet as the **image reference for every shot**.
4. Animate each shot (he uses Seedance 2.5 in Higgsfield), vary camera angles, then join the scenes.

Our prompt for the sheet (written by us, not his):
> Character reference sheet, three panels side by side. Panel 1: close-up of the face of [CHARACTER].
> Panel 2: front view of the body in [OUTFIT], cropped at the neck. Panel 3: back view, same outfit.
> Plain white background, flat even lighting, no shadows, no text.

Another route he shows: train a likeness model from 10+ photos (Higgsfield Soul ID). Only use
photos of yourself or of people who agreed.

## 3D characters
[Source post](https://www.instagram.com/reel/DhqHJt3vBb_/). He says 12 repos; the caption names these five.

| Step | Tool |
|---|---|
| Image to starting 3D model | Trellis (Microsoft) |
| Build, texture, render, export | Blender MCP |
| Clothes with physics | GarmentCode |
| Skeleton for posing | UniRig |
| Compare render with reference and repeat | OpenCV |

## Stories and ads with one character
Agree the script, make the character sheet, approve a storyboard, then generate shots, voice and edit.
Use original characters only, and label AI content.

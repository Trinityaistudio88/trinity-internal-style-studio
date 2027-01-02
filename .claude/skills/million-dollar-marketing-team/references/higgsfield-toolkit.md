# Higgsfield toolkit

Read this before the first generation in a chat. It maps jobs to tool families. Exact parameters, model lists and prices live in the tool descriptions and change over time: read the description of a tool before its first use and trust it over this file.

## Ground rules from the connector

- Call `get_memory` once per chat before the first generation and apply what it returns as the user's defaults.
- With no model named by the user, pass `model: "auto"`. Pick another model only when its listed purpose fits the task (`models_explore`).
- Price a request with `estimate_image_cost`, `estimate_video_cost` or `estimate_audio_cost`, using the same parameters you will generate with. Quote the full quantity in one call; do not multiply a single quote yourself.
- After a submission, follow the result's own instructions (open the generations panel when it asks). Wait for results with `jobs_wait` only when the next step needs the output.
- Pass files as media ids or job ids, never as raw web links.
- If a tool returns a recovery instruction, follow it before explaining or asking.
- For a slash command, a named recipe or a multi-step video recipe, call `get_preset_instructions` first and follow what it returns.

## Which tool for which job

| Job | Tool family |
|---|---|
| Product photos, posts, banners, thumbnails, keyframes | `generate_image` (pass `use_case`: `product`, `ads_social`, `ugc`, `portrait_fashion` and so on), `generate_image_batch` for independent prompts |
| Shots, product motion, title animation | `generate_video`, `generate_video_batch` for independent shots; a still becomes the first frame with the `start_image` role |
| A person who stays the same | Soul training (`soul_train_wizard`, `show_characters`); a character sheet through `get_preset_instructions` with `/character-sheet` |
| Talking host, UGC-style ads with a product | `ads_studio_*`, `ai_influencer_*`, Marketing Studio; voices through `list_voices`, `create_voice` |
| Music, voice-over | `generate_audio`, `list_voices`, `create_voice` |
| Sound effects | `search_sound_effects`, `preview_sound_effect`, `download_sound_effect` (Epidemic Sound library) |
| Cutting, assembling, captions, soundtrack | Editing Room tools (`editing_room_*`, `open_editing_room`); for assembling finished clips call `get_preset_instructions` with `/video-montage` first |
| Other sizes and fixes | `reframe` (new aspect ratio), `outpaint_image`, `upscale_image`, `upscale_video`, `remove_background` |
| Strategy boards, maps, storyboards on a board | `canvas_create`, `canvas_add`, `canvas_read`, `canvas_update`; `open_canvas` to show it |
| Reference breakdown | `video_analysis_create`, `virality_predictor` |
| Credits and plan | `balance`, `show_plans_and_credits` |
| Keeping a project tidy | `create_project`, folders; check `get_preferences` before the first generation without a destination |
| Anything the dedicated tools do not cover | `sandbox_exec`: a cloud Linux box with ffmpeg, ImageMagick and Python |

If a tool named here is missing from your list, the user's account or client may not offer it: use the nearest tool that is listed and say what you changed.

## Bringing the user's files in

A product photo, a logo or raw footage has to reach Higgsfield before a model can use it.

1. If you can read the attached file in your own environment, upload it yourself: `media_upload` → upload the bytes to the address it returns → `media_confirm`.
2. If you cannot, call `media_upload_widget` alone in that turn so the user can drop the file in.
3. A public web link goes through `media_import_url`.

Use the returned media id as the reference in every later call. Keep one list of the ids in the Producer's log so later roles reuse the same product photo and the same face.

## Looking at results (for the Reviewer)

The generation panel shows results to the user, not to you. To inspect a result yourself, pull it into the sandbox and have the frames returned as images:

Video, ten frames on one sheet:
```
mkdir -p review && cd review && curl -sS -o clip.mp4 '<result_url>' && ffmpeg -v error -y -i clip.mp4 -vf "fps=2,scale=320:-1,tile=5x2" -frames:v 1 -update 1 sheet.jpg
```
then call `sandbox_exec` with `image_paths: ["review/sheet.jpg"]`.

Image:
```
mkdir -p review && cd review && curl -sS -o shot.png '<result_url>' && ffmpeg -v error -y -i shot.png -vf "scale=900:-1" -update 1 shot.jpg
```
then `image_paths: ["review/shot.jpg"]`.

Match the sampling to the length so the sheet fills: roughly ten frames in total. A 2-second clip needs `fps=4`, a 20-second video `fps=0.5`. Keep returned images small (the tool states its size limit). Audio cannot be heard this way: check duration and that the file exists, and ask the user to listen.

If the sandbox is unavailable, say that you could not inspect the result and give the user the two or three things to look at.

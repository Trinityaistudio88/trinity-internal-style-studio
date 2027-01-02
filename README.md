<p align="center"><img src="docs/banner.svg" alt="Trinity Internal Style Studio" width="100%"></p>

<p align="center"><b>One home for everything Trinity designs.</b><br>Internal only. Not for selling. See <a href="LICENSE">LICENSE</a>.</p>

## Explore

<table>
<tr>
<td width="50%" valign="top"><a href="omni/"><img src="docs/preview/studio.webp" alt="Omni studio"></a><h3>🎬 Omni creative studio</h3>Write one idea. It plans, films and checks reels, carousels, posts, cinematic websites and cartoon shorts.<br><a href="omni/README.md"><b>Open the guide →</b></a></td>
<td width="50%" valign="top"><a href="studio/"><img src="docs/preview/style-studio.webp" alt="Style studio"></a><h3>🎨 Style studio</h3>27 reel and carousel styles. Pick one and build the production packet, offline.<br><a href="studio/README.md"><b>About it →</b></a></td>
</tr>
<tr>
<td width="50%" valign="top"><a href="wow-sites/"><img src="docs/preview/websites.webp" alt="Website templates"></a><h3>🌐 Website templates</h3>Six animated landing pages with a build guide.<br><a href="wow-sites/BUILD_GUIDE.md"><b>Build guide →</b></a></td>
<td width="50%" valign="top"><a href="demos/aura/"><img src="docs/preview/aura.webp" alt="AURA demo"></a><h3>✨ AURA 3D demo</h3>A scroll-driven 3D product page for a fictional brand.<br><a href="demos/aura/index.html"><b>The page →</b></a></td>
</tr>
</table>

## How a piece gets made

```mermaid
flowchart LR
    A([💡 Your idea]) --> B[Plan<br><sub>Claude</sub>]
    B --> C[Pictures<br><sub>ChatGPT or Gemini</sub>]
    C --> D[Film and design<br><sub>studio renderer</sub>]
    D --> E{Independent check<br><sub>≥ 99 to publish</sub>}
    E -- needs work --> B
    E -- passes --> F([✅ Your yes])
    F --> G[GoHighLevel<br><sub>Instagram · TikTok · Facebook</sub>]
    style A fill:#0A0A0A,stroke:#C9A24B,color:#F5EFE3
    style F fill:#FF6A00,stroke:#FF6A00,color:#0A0A0A
```

Paid AI services share one monthly limit. The cartoon studio can post by itself after five approvals; everything else waits for your yes.

## Where everything lives

| Folder | What is in it |
|---|---|
| [`omni/`](omni/) | The studio that runs on the server: app, renderer, publishing, skills and brand library |
| [`studio/`](studio/) | The offline style studio (27 styles) |
| [`wow-sites/`](wow-sites/) | Website templates; eight editable 3D templates in [`cinematic/`](wow-sites/cinematic/) |
| [`reel-templates/`](reel-templates/) | Six editable 9:16 reels with ready-made videos |
| [`demos/`](demos/) | Finished concept pages |
| [`viral-reels/`](viral-reels/) | Viral reels system (planning pages only) |
| [`research/`](research/) | Study notes on reference profiles |
| [`docs/`](docs/) | Plans, banner and screenshots |

## Work on it

```bash
cd omni && npm ci && npm test && npm run typecheck
```

`index.html` at the top links to the web pages. They open by double-clicking.

## Internal use — public repository warning

This repository is public only so GitHub Pages can serve the studio. It is
internal Trinity material — not a product, template, or open-source release.
No licence is granted to use, copy, change, share, publish, or sell any part
of it (see [LICENSE](LICENSE)).

Never commit secrets, credentials, client material, personal data, strategy,
or analytics here: anything committed is visible to anyone, and deleting a
file later does not remove it from history. Keep real values only in the
server's private environment file; `omni/deploy/env.example` stays empty.
If a secret is ever committed by mistake, rotate it immediately in the
owning account first, then clean the repository.

# Main menu title

| File | What it is |
|---|---|
| `claw-survival-title-source.jpeg` | The generated art, as delivered (2064 x 512, white background). |
| `claw-survival-title.png` | Transparent, 384 x 95: drawn inside the 480 x 270 game canvas (fallback). |
| `claw-survival-title-hd.png` | Transparent, full 2064 x 512: shown over the canvas at screen resolution (`src/client/ui/TitleOverlay.js`). |

- **Generator:** Google Gemini (image generation). Prompt: TODO, see `docs/prompt-log.md`.
- **Terms of use:** TODO, check Google's terms for Gemini-generated images before publishing the game.
- **Rebuild the PNGs** after changing the source (needs ffmpeg): `node tools/make-title.js` and
  `node tools/make-title.js assets/title/claw-survival-title-source.jpeg assets/title/claw-survival-title-hd.png 2064`. It removes the white
  background (flood fill from the border, plus enclosed pure-white gaps), strips the JPEG's white fringe and shrinks it.

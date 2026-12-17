<img src="web/assets/icons/favicon.svg" alt="Hibuno" width="72" height="72">

# Visualizer Studio by Hibuno

**Give your track a visual identity.** Visualizer Studio turns a song into a beat-reactive video with layered spectra, custom artwork, and lyrics timed to the music.

Want to go further? [**Muvize**](https://muvize.com/), also built by Hibuno, is a browser-based music video studio with a timeline editor, automatic lyric syncing, and MP4 export up to 4K. It is free to start.

Visualizer Studio runs in your browser with no account. Audio analysis, rendering, and recording all happen locally on your machine.

[**Open Visualizer Studio**](https://viz.hibuno.com/)

## Want more? Try Muvize

[Muvize](https://muvize.com/) is a browser-based music video studio for musicians, also built by Hibuno. It goes further than Visualizer Studio, with no editing skills needed:

- **Visualizer Studio:** a timeline editor with spectrum visualizers, text overlays, and effects.
- **Lyric Studio:** automatic lyric transcription and syncing for lyric and karaoke videos.
- **Audio and image tools:** vocal removal, stem splitting, and depth animation that gives still images a 3D parallax effect.
- **Export:** MP4 at up to 4K and 60 fps.

Muvize is free to start, with 30 coins every month and no credit card required. See [pricing](https://muvize.com/pricing) for paid plans.

[![Muvize 2.0 teaser showing audio-reactive spectra, animated waveforms, and countdowns](docs/media/muvize-2-teaser.gif)](https://muvize.com/)

[**Try Muvize Studio**](https://muvize.com/studio)

## About the project

A song often needs something to look at before it can be shared on a video platform. Visualizer Studio covers that step: load a track, shape how it moves, and record the result.

It is a static web app. The renderer and motion code are written in Rust, compiled to WebAssembly, and drawn with GLSL shaders. The editor around it is HTML, CSS, and JavaScript.

## Make your first video

1. Open [viz.hibuno.com](https://viz.hibuno.com/) and play the built-in demo to see it in motion.
2. Drop in your own track.
3. Pick a preset, then adjust the layout, spectrum, artwork, and particles.
4. Add text or timed lyrics and check the timing by scrubbing the waveform.
5. Choose an aspect ratio and resolution, then record.

Recording runs in real time, so a three-minute song takes about three minutes to record.

## What you can do

### Visualizer

- Start from 12 presets.
- Choose radial or flat layouts drawn as solid waves, bars, points, or lines.
- Customize mirroring, motion, glow, and up to seven spectrum layers.

### Artwork and particles

- Upload a logo or backdrop, or use a solid color or gradient.
- Set the particle origin, direction, and effect.
- Tune how strongly bass hits push the particles.

### Editing

- Scrub the audio waveform.
- Place text and timed lyrics.
- Undo and redo changes.
- Save and reopen project JSON files with your imported media included.

### Video export

- Record landscape, portrait, or square video at 720p or 1080p.
- The output format depends on your browser's `MediaRecorder` support.

## Development

### Run locally

Install [Rust](https://rustup.rs/), [wasm-pack](https://drager.github.io/wasm-pack/installer/), and Python 3. Then run the following from the repository root:

```sh
rustup target add wasm32-unknown-unknown
wasm-pack build --target web --release --no-pack --no-typescript --out-dir web/pkg --locked
python3 -m http.server 8105 --bind 127.0.0.1 --directory web
```

Open [http://localhost:8105](http://localhost:8105/) in a browser with WebGL 2 and Web Audio support. Serve the app over HTTP instead of opening `index.html` directly, so the browser can load the WebAssembly module and presets.

### Project layout

| Path | Contents |
| --- | --- |
| `src/` | Rust renderer and motion code. GLSL lives in `src/shaders/`. |
| `web/` | Static site: HTML entry point, `js/` editor modules, `css/` styles, `data/` presets, and `assets/` for media and fonts. |
| `web/pkg/` | Generated WebAssembly module and JavaScript bindings. |
| `docs/media/` | README media. |

## Deployment

The [Pages workflow](.github/workflows/pages.yml) builds Rust to WebAssembly and publishes `web/` on pushes to `main`. You can also run it from the repository's **Actions** tab. Generated `web/pkg/` files do not need to be committed.

1. In **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**.
2. At your DNS provider, set a `CNAME` record for `viz` pointing to `<owner>.github.io`, where `<owner>` is the GitHub user or organization that owns the repository.
3. In **Settings → Pages**, set **Custom domain** to `viz.hibuno.com`. Once GitHub verifies DNS and provisions the certificate, enable **Enforce HTTPS**.
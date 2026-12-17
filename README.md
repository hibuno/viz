<img src="favicon.svg" alt="Hibuno" width="72" height="72">

# Visualizer Studio by Hibuno

A browser-based audio visualizer and video editor built with Rust, WebAssembly, and WebGL 2.

**Website:** [viz.hibuno.com](https://viz.hibuno.com/)

Start with the built-in demo track or upload your own audio. Choose a preset, customize the visuals, and export a video. Audio analysis, rendering, and recording run locally in your browser without an account.

## Features

- **Live visualizer:** 12 presets, radial and flat layouts, solid waves, bars, points, and lines. Customize mirroring, motion, glow, and up to seven spectrum layers.
- **Artwork and particles:** Upload a logo or backdrop, or use a solid color or gradient. Set the particle origin, direction, and effect, and tune how strongly bass hits push the particles.
- **Editing:** Scrub the audio waveform, place text and timed lyrics, undo or redo changes, and save or reopen project JSON files with your imported media included.
- **Video export:** Record landscape, portrait, or square video at 720p or 1080p. Recording runs in real time. The output format depends on your browser's `MediaRecorder` support.

For a visualizer studio with more customization options, [try Muvize for free](https://muvize.com/).

## Run locally

Install [Rust](https://rustup.rs/) and [wasm-pack](https://drager.github.io/wasm-pack/installer/). With Python 3 installed, run the following from the repository root:

```sh
rustup target add wasm32-unknown-unknown
wasm-pack build --target web --release
python3 -m http.server 8105 --bind 127.0.0.1
```

Open [http://localhost:8105](http://localhost:8105/) in a browser with WebGL 2 and Web Audio support. Serve the app over HTTP instead of opening `index.html` directly, so the browser can load the WebAssembly module and presets.

## Deploy to GitHub Pages

The [Pages workflow](.github/workflows/pages.yml) builds Rust to WebAssembly and deploys the static site on pushes to `main`. You can also run it from the repository's **Actions** tab. Generated `pkg/` files do not need to be committed.

1. In **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**.
2. At your DNS provider, set a `CNAME` record for `viz` pointing to `<owner>.github.io`, where `<owner>` is the GitHub user or organization that owns the repository.
3. In **Settings → Pages**, set **Custom domain** to `viz.hibuno.com`. Once GitHub verifies DNS and provisions the certificate, enable **Enforce HTTPS**.

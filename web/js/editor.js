import { dust_motion } from "../pkg/viz.js";
export const $ = (id) => document.getElementById(id);
export const backdropURL = (name) => `assets/backgrounds/${name}`;
export const icon = (name) =>
  `<svg aria-hidden="true"><use href="assets/icons/icons.svg#${name}"/></svg>`;
export function icons(root = document) {
  for (const el of root.querySelectorAll("[data-icon]")) {
    el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
    if (el.title) el.setAttribute("aria-label", el.title);
    delete el.dataset.icon;
  }
}
export const defaults = {
  image: "bg.jpg",
  style: 0,
  flatShape: false,
  mirrorCount: 2,
  variation: 0.78,
  inward: false,
  resolution: 96,
  intensity: 1,
  diameter: 1,
  rotation: 0,
  posX: 0,
  posY: 0,
  wide: false,
  bounce: 1,
  shake: 1,
  drift: 0,
  spin: 0,
  glow: 1,
  zoom: 1,
  blur: 2,
  darkness: 0.88,
  bgMode: 0,
  reflection: 0,
  showLogo: true,
  smoothing: 0.55,
  particleCount: 0.41,
  particleSize: 1,
  particleSpeed: 1,
  wind: 1,
  particleOrigin: 0,
  particleX: 50,
  particleY: 50,
  particleSpread: 0.25,
  particleDirection: 0,
  particleAngle: 0,
  particleEffect: 0,
  turbulence: 1,
  particleAlpha: 1,
  spacing: 1,
  layerCount: 7,
  palette: [
    "#ffffff",
    "#ffcf0a",
    "#ff160a",
    "#f50091",
    "#4b09ff",
    "#047dff",
    "#05ff94",
  ],
  opacity: [1, 1, 1, 1, 1, 1, 1],
  sky: "#352157",
  ground: "#111428",
  tint: "#ffdfff",
};
export const initial = {
  ...defaults,
  preset: 0,
  name: "Afterglow",
  format: 0,
  art: "favicon.svg",
  song: "demo.mp3",
  track: "Afterglow",
  text: "",
  font: "Inter",
  fontSize: 5,
  textX: 50,
  textY: 84,
  textColor: "#ffffff",
  shadow: true,
  lyrics: [],
};
export const particlePlacement = [
  "particleOrigin",
  "particleX",
  "particleY",
  "particleSpread",
  "particleDirection",
  "particleAngle",
  "particleEffect",
  "turbulence",
];
const rgb = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export function renderer(program, analyser) {
  const canvas = $("c"),
    gl = canvas.getContext("webgl2");
  const loc = (key) => gl.getUniformLocation(program, key);
  const overlay = document.createElement("canvas"),
    ctx = overlay.getContext("2d");
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  let last;
  function text(s, time) {
    const line = s.lyrics.findLast((row) => row.time <= time)?.text || "";
    const key = [
      line,
      s.text,
      s.font,
      s.fontSize,
      s.textX,
      s.textY,
      s.textColor,
      s.shadow,
      canvas.width,
      canvas.height,
    ].join("|");
    if (key === last) return;
    last = key;
    const w = (overlay.width = canvas.width),
      h = (overlay.height = canvas.height);
    const unit = Math.min(w, h) / 100;
    ctx.fillStyle = s.textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = s.shadow ? unit : 0;
    ctx.font = `700 ${s.fontSize * unit}px ${s.font}`;
    s.text
      .split("\n")
      .forEach((str, i) =>
        ctx.fillText(
          str,
          (w * s.textX) / 100,
          (h * s.textY) / 100 + i * unit * s.fontSize * 1.2,
          w * 0.94,
        ),
      );
    ctx.font = `600 ${unit * 4}px ${s.font}`;
    ctx.fillText(line, w * 0.5, h * 0.94, w * 0.94);
    gl.activeTexture(gl.TEXTURE3);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      overlay,
    );
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  function apply(s, quality) {
    const [w, h] = [
      [16, 9],
      [9, 16],
      [1, 1],
    ][s.format];
    const width = Math.round((w * quality) / Math.min(w, h)),
      height = Math.round((h * quality) / Math.min(w, h));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      canvas.style.setProperty("--ratio", w / h);
    }
    analyser.smoothingTimeConstant = s.smoothing;
    dust_motion(s.particleSpeed, s.wind);
    for (const key of Object.keys(defaults)) {
      if (["image", "palette", "opacity", "smoothing", "wind"].includes(key))
        continue;
      if (typeof s[key] === "string") gl.uniform3fv(loc(key), rgb(s[key]));
      else
        gl.uniform1f(
          loc(key),
          key === "rotation" ? (s[key] * Math.PI) / 180 : Number(s[key]),
        );
    }
    gl.uniform4fv(
      loc("layers[0]"),
      s.palette.flatMap((color, i) => [...rgb(color), s.opacity[i]]),
    );
    text(s, $("audio").currentTime);
  }
  return { apply, text };
}

export const tools = {
  Presets: "layout-grid",
  Audio: "music-2",
  Visualizer: "audio-lines",
  Backdrop: "image",
  Text: "type",
  Lyrics: "captions",
  Particles: "sparkles",
};
export function fill(el) {
  el.style.setProperty(
    "--pos",
    `${(100 * (el.value - Number(el.min))) / ((el.max || 100) - Number(el.min))}%`,
  );
}
export function fields(s, tool, presets, filter) {
  const range = (name, key, min = 0, max = 2, step = 0.01) =>
    `<label>${name}<input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"></label>`;
  const color = (name, key) =>
    `<label>${name}<input type="color" data-key="${key}" value="${s[key]}"></label>`;
  const toggle = (name, key) =>
    `<label>${name}<input type="checkbox" data-key="${key}" ${s[key] ? "checked" : ""}></label>`;
  const select = (name, key, labels, values = labels.map((_, i) => i)) =>
    `<label>${name}<select data-key="${key}">${labels.map((label, i) => `<option value="${values[i]}" ${s[key] === values[i] ? "selected" : ""}>${label}</option>`).join("")}</select></label>`;
  const upload = (name, key) =>
    `<button class="secondary" data-upload="${key}">${icon("upload")}${name}</button>`;
  switch (tool) {
    case "Presets":
      return `<div class="filters">${["All", "Circle", "Flat", "Saved"].map((f, i) => `<button data-filter="${i}" aria-pressed="${filter === i}">${f}</button>`).join("")}</div><div class="grid">${presets
        .map((p, i) => {
          if (
            (filter === 1 && p.flatShape) ||
            (filter === 2 && !p.flatShape) ||
            (filter === 3 && !p.saved)
          )
            return "";
          return `<div class="card"><button class="preset" data-index="${i}" aria-pressed="${s.preset === i}"><img alt="" src="assets/thumbs/${i}.jpg">${icon("check")}${p.name}</button><button class="favorite" title="${p.saved ? "Unsave" : "Save"} ${p.name}" data-heart="${i}" aria-pressed="${!!p.saved}">${icon("heart")}</button></div>`;
        })
        .join(
          "",
        )}</div>${filter === 3 && !presets.some((p) => p.saved) ? "<p>Use the heart on a preset to save it here.</p>" : ""}`;
    case "Audio":
      return (
        upload("Upload audio", "song") +
        "<p>Drop an MP3, WAV or AAC file into the editor.</p><h2>Audio response</h2>" +
        select(
          "Motion source",
          "wide",
          ["Bass", "Full spectrum"],
          [false, true],
        ) +
        range("Intensity", "intensity", 0.1, 2) +
        range("Smoothing", "smoothing", 0, 0.95) +
        '<button class="secondary" id="demo">Use demo track</button>'
      );
    case "Visualizer":
      return (
        select("Shape", "flatShape", ["Circle", "Flat"], [false, true]) +
        select("Style", "style", ["Solid", "Bars", "Points", "Line"]) +
        select(
          "Direction",
          "inward",
          s.flatShape ? ["Up", "Down"] : ["Outward", "Inward"],
          [false, true],
        ) +
        select(
          "Mirroring",
          "mirrorCount",
          ["None", "2-way", "3-way", "4-way"],
          [1, 2, 3, 4],
        ) +
        (s.style === 1 || s.style === 2
          ? range("Resolution", "resolution", 20, 160, 1)
          : "") +
        range("Size", "diameter", 0.3, s.flatShape ? 1.18 : 1.6) +
        range("Wave height", "intensity", 0.1, 2) +
        range("Peak variation", "variation", 0, 1) +
        range("Rotation", "rotation", -180, 180, 1) +
        range("Horizontal", "posX", -0.5, 0.5) +
        range("Vertical", "posY", -0.5, 0.5) +
        (!s.flatShape
          ? toggle("Center logo", "showLogo") + upload("Upload logo", "logo")
          : "") +
        "<h2>Motion & effects</h2>" +
        range("Bounce", "bounce") +
        range("Rumble", "shake") +
        range("Drift", "drift") +
        range("Spin", "spin", -1, 1) +
        range("Glow", "glow") +
        "<h2>Layers</h2>" +
        select(
          "Layer count",
          "layerCount",
          [1, 2, 3, 4, 5, 6, 7],
          [1, 2, 3, 4, 5, 6, 7],
        ) +
        range("Spacing", "spacing") +
        s.palette
          .slice(0, s.layerCount)
          .map(
            (c, i) =>
              `<div class="row">Layer ${i + 1}<input type="color" aria-label="Layer ${i + 1} color" data-key="palette" data-i="${i}" value="${c}"><input type="range" aria-label="Layer ${i + 1} opacity" data-key="opacity" data-i="${i}" min="0" max="1" step=".01" value="${s.opacity[i]}"></div>`,
          )
          .join("")
      );
    case "Backdrop":
      return (
        select("Background", "bgMode", ["Image", "Solid", "Gradient"]) +
        (s.bgMode === 0
          ? upload("Upload image", "bg") +
            range("Blur", "blur", 0, 7) +
            select("Mirror", "reflection", ["Off", "2-way", "4-way"]) +
            range("Zoom", "zoom")
          : color("Color", "sky") +
            (s.bgMode === 2 ? color("Second color", "ground") : "")) +
        range("Brightness", "darkness", 0.1, 1.4) +
        (s.bgMode === 0
          ? '<div class="grid">' +
            [...new Set(presets.map((p) => p.image || "bg.jpg"))]
              .map(
                (img) =>
                  `<button class="preset" data-image="${img}" aria-label="${img.split(".")[0]}" aria-pressed="${img === s.image}"><img src="${backdropURL(img)}" alt=""></button>`,
              )
              .join("") +
            "</div>"
          : "")
      );
    case "Text":
      return (
        '<textarea data-key="text" aria-label="Text" placeholder="Add a title or artist name" rows="3"></textarea>' +
        select(
          "Font",
          "font",
          ["Inter", "Serif", "Monospace", "Cursive"],
          ["Inter", "serif", "monospace", "cursive"],
        ) +
        color("Color", "textColor") +
        range("Size", "fontSize", 2, 15, 0.1) +
        range("Horizontal", "textX", 0, 100, 1) +
        range("Vertical", "textY", 0, 100, 1) +
        toggle("Shadow", "shadow")
      );
    case "Lyrics":
      return (
        `<p>Press Enter to add a line at the playhead. A blank line clears the caption.</p><textarea id="line" rows="2" placeholder="Type a lyric"></textarea><button id="addLine" class="secondary">${icon("plus")} Add at current time</button>` +
        s.lyrics
          .map(
            (line, i) =>
              `<div class="row"><button data-jump="${i}">${line.time.toFixed(1)}s</button><input aria-label="Lyric ${i + 1}" data-key="lyrics" data-i="${i}"><button title="Delete lyric" data-remove="${i}">${icon("trash-2")}</button></div>`,
          )
          .join("")
      );
    case "Particles":
      return (
        select("Origin", "particleOrigin", [
          "Across the frame",
          "Emitter",
          "Around the logo",
        ]) +
        (s.particleOrigin === 1
          ? range("Emitter X", "particleX", 0, 100, 1) +
            range("Emitter Y", "particleY", 0, 100, 1) +
            `<button class="secondary" id="placeEmitter" aria-pressed="false">${icon("plus")} Place in preview</button>`
          : "") +
        (s.particleOrigin !== 0
          ? range("Spread", "particleSpread", 0, 1)
          : "") +
        select("Direction", "particleDirection", [
          "Free drift",
          "Fixed angle",
          "Outward",
          "Inward",
          "Orbit",
        ]) +
        (s.particleDirection === 1
          ? range("Angle (°)", "particleAngle", -180, 180, 1)
          : "") +
        range("Turbulence", "turbulence", 0, 2) +
        range("Speed", "particleSpeed", 0, 4) +
        range("Bass wind", "wind") +
        "<h2>Appearance</h2>" +
        select("Effect", "particleEffect", [
          "Soft dust",
          "Glow",
          "Sparks",
          "Stars",
        ]) +
        range("Density", "particleCount", 0, 1) +
        range("Size", "particleSize", 0.2, 3) +
        range("Opacity", "particleAlpha", 0, 1) +
        color("Tint", "tint")
      );
  }
}

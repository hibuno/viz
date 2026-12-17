import init, { start } from "../pkg/viz.js";
import {
  $,
  backdropURL,
  icon,
  icons,
  initial,
  defaults,
  particlePlacement,
  renderer,
  fields,
  tools,
  fill,
} from "./editor.js";
const audio = $("audio"),
  seek = $("seek"),
  nav = document.querySelector("nav"),
  panel = $("fields");
const presets = await fetch("data/presets.json").then((r) => r.json());
// Version 1 project files store built-in media by filename.
const builtInMedia = new Map([
  ["demo.mp3", "assets/audio/demo.mp3"],
  ["mark.svg", "assets/icons/mark.svg"],
  ["favicon.svg", "assets/icons/favicon.svg"],
  ...[defaults.image, ...presets.map((p) => p.image).filter(Boolean)].map(
    (name) => [name, backdropURL(name)],
  ),
]);
let state = structuredClone(initial),
  tool = "Presets",
  filter = 0,
  exportSize = 0;
let notice;
function message(text) {
  $("msg").textContent = text;
  clearTimeout(notice);
  notice = setTimeout(() => ($("msg").textContent = ""), 4000);
}
const ctx = new AudioContext(),
  analyser = ctx.createAnalyser(),
  output = ctx.createGain();
ctx
  .createMediaElementSource(audio)
  .connect(analyser)
  .connect(output)
  .connect(ctx.destination);
let render;
try {
  await init();
  render = renderer(start(analyser, ctx.sampleRate), analyser);
} catch (e) {
  $("msg").textContent = `Visualizer unavailable: ${e.message || e}`;
  throw e;
}
icons();
$("dismiss").onclick = () => (document.querySelector(".notice").hidden = true);
nav.innerHTML = Object.entries(tools)
  .map(
    ([label, id]) =>
      `<button data-tool="${label}">${icon(id)}${label}</button>`,
  )
  .join("");
const mobile = matchMedia("(max-width:820px)");
document.body.classList.toggle("collapsed", mobile.matches);
const undo = [],
  redo = [];
function remember() {
  undo.push(state);
  if (undo.length > 60) undo.shift();
  redo.length = 0;
  state = structuredClone(state);
}
function change(patch) {
  remember();
  Object.assign(state, patch);
  sync(true);
}
function history(from, to) {
  if (!from.length) return;
  to.push(state);
  state = from.pop();
  sync(true);
}
$("undo").onclick = () => history(undo, redo);
$("redo").onclick = () => history(redo, undo);
function refresh() {
  $("c").classList.remove("placing-emitter");
  const scroll = document.querySelector("aside").scrollTop;
  document.querySelector("aside h1").textContent = tool;
  for (const b of nav.children)
    b.setAttribute(
      "aria-pressed",
      b.dataset.tool === tool && !document.body.classList.contains("collapsed"),
    );
  panel.innerHTML = fields(state, tool, presets, filter);
  if (tool === "Text") panel.querySelector("textarea").value = state.text;
  panel
    .querySelectorAll("[data-key=lyrics]")
    .forEach((el, i) => (el.value = state.lyrics[i].text));
  panel.querySelectorAll("[type=range]").forEach(fill);
  document.querySelector("aside").scrollTop = scroll;
}
function togglePanel(close) {
  document.body.classList.toggle("collapsed", close);
  refresh();
}
$("closePanel").onclick = () => togglePanel(true);
nav.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const active = b.getAttribute("aria-pressed") === "true";
  tool = b.dataset.tool;
  togglePanel(active);
  document.querySelector("aside").scrollTop = 0;
};
$("c").onclick = (event) => {
  if ($("c").classList.contains("placing-emitter")) {
    const { left, top, width, height } = $("c").getBoundingClientRect();
    change({
      particleX: Math.round((100 * (event.clientX - left)) / width),
      particleY: Math.round((100 * (event.clientY - top)) / height),
    });
    return;
  }
  if (mobile.matches) togglePanel(true);
};
function sync(redraw = false) {
  for (const url of assets.keys()) {
    if (
      ![state, ...undo, ...redo].some((s) =>
        [s.song, s.image, s.art].includes(url),
      )
    ) {
      URL.revokeObjectURL(url);
      assets.delete(url);
    }
  }
  $("undo").disabled = !undo.length;
  $("redo").disabled = !redo.length;
  $("name").value = state.name;
  $("name").style.width = `${Math.max(4, state.name.length + 1)}ch`;
  $("format").selectedIndex = state.format;
  $("formatLabel").textContent = $("format").value;
  $("ratio").textContent = ["16:9", "9:16", "1:1"][state.format];
  $("formatIcon").innerHTML = icon(
    ["monitor", "smartphone", "square"][state.format],
  );
  $("qualityLabel").textContent = $("quality").value;
  for (const [id, key] of [
    ["backdrop", "image"],
    ["art", "art"],
    ["audio", "song"],
  ]) {
    const src = builtInMedia.get(state[key]) ?? state[key];
    if ($(id).getAttribute("src") !== src) $(id).src = src;
  }
  $("title").textContent = state.track;
  $("source").textContent =
    state.song === "demo.mp3" ? "Demo track" : "Local track";
  render.apply(state, exportSize || parseInt($("quality").value));
  if (redraw) refresh();
}
$("format").onchange = (e) => change({ format: e.target.selectedIndex });
$("quality").onchange = () => sync();
$("name").onchange = (e) =>
  change({ name: e.target.value.trim() || "Untitled" });
$("name").oninput = (e) =>
  (e.target.style.width = `${e.target.value.length + 1}ch`);
let editing;
panel.oninput = (e) => {
  const el = e.target,
    { key, i } = el.dataset;
  if (!key) return;
  if (editing !== el) {
    remember();
    editing = el;
  }
  const value =
    el.type === "checkbox"
      ? el.checked
      : el.type === "range"
        ? el.valueAsNumber
        : el.tagName === "SELECT" && key !== "font"
          ? JSON.parse(el.value)
          : el.value;
  if (key === "lyrics") state.lyrics[i].text = value;
  else if (i !== undefined) state[key][i] = value;
  else state[key] = value;
  if (el.type === "range") fill(el);
  sync();
};
panel.onchange = (e) => {
  editing = null;
  if (e.target.tagName === "SELECT") refresh();
};
panel.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { index, heart, filter: f, upload, image, jump, remove } = b.dataset;
  if (b.id === "placeEmitter") {
    const placing = $("c").classList.toggle("placing-emitter");
    b.setAttribute("aria-pressed", placing);
    if (placing) message("Click the preview to place the emitter.");
  }
  if (index !== undefined) {
    const p = presets[index];
    const design = {};
    for (const key of Object.keys(defaults))
      design[key] = p[key] ?? defaults[key];
    design.palette = defaults.palette.map((c, i) => p.palette?.[i] || c);
    change({ ...design, preset: Number(index) });
  }
  if (heart !== undefined) {
    const p = presets[heart];
    p.saved = !p.saved;
    refresh();
    try {
      localStorage.setItem(
        "favorites",
        JSON.stringify(presets.map((p) => !!p.saved)),
      );
    } catch {
      message("Favorites stored for this session");
    }
  }
  if (f !== undefined) {
    filter = Number(f);
    refresh();
  }
  if (upload) $(upload).click();
  if (image) change({ image });
  if (b.id === "demo")
    change({ song: "demo.mp3", track: "Afterglow", lyrics: [] });
  if (b.id === "addLine") {
    const line = { time: audio.currentTime, text: $("line").value };
    change({ lyrics: [...state.lyrics, line].sort((a, b) => a.time - b.time) });
    $("line").focus();
  }
  if (jump !== undefined) audio.currentTime = state.lyrics[jump].time;
  if (remove !== undefined)
    change({ lyrics: state.lyrics.filter((_, i) => i !== Number(remove)) });
};
try {
  JSON.parse(localStorage.getItem("favorites") || "[]").forEach(
    (v, i) => (presets[i].saved = v),
  );
} catch {}
$("art").onerror = $("backdrop").onerror = () =>
  message("Could not read the image.");
audio.onerror = () => message("Cannot play this audio file. Try MP3 or WAV.");
const assets = new Map();
async function load(file, slot) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  assets.set(url, file);
  if (slot === "song") {
    change({ song: url, track: file.name.replace(/\.[^.]+$/, ""), lyrics: [] });
    play();
  } else if (slot === "logo")
    change({ art: url, showLogo: true, flatShape: false });
  else change({ image: url, bgMode: 0 });
}
for (const id of ["song", "bg", "logo"])
  $(id).onchange = (e) => {
    load(e.target.files[0], id);
    e.target.value = "";
  };
$("upload").onclick = () => $("song").click();
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  if (!exportSize)
    for (const file of e.dataTransfer.files)
      load(file, file.type.startsWith("image/") ? "bg" : "song");
};
function download(blob, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
function dataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
$("save").onclick = async () => {
  const project = structuredClone(state);
  try {
    for (const k of ["image", "art", "song"])
      if (assets.has(project[k]))
        project[k] = await dataURL(assets.get(project[k]));
    download(
      new Blob([JSON.stringify({ version: 1, project })], {
        type: "application/json",
      }),
      `${project.name}.hibuno.json`,
    );
  } catch {
    message("Could not save this project.");
  }
};
$("open").onclick = () => $("project").click();
$("project").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const { version, project: p } = JSON.parse(await file.text());
    p.variation ??= defaults.variation;
    p.wind ??= defaults.wind;
    for (const key of particlePlacement) p[key] ??= defaults[key];
    if (
      version !== 1 ||
      !p ||
      Object.keys(initial).some((k) => typeof initial[k] !== typeof p[k])
    )
      throw Error();
    for (const key of ["art", "image", "song"]) {
      if (/^data:(image|audio|application\/octet-stream)/.test(p[key])) {
        const blob = await fetch(p[key]).then((r) => r.blob());
        p[key] = URL.createObjectURL(blob);
        assets.set(p[key], blob);
      } else if (!builtInMedia.has(p[key]))
        throw Error();
    }
    if (
      !Array.isArray(p.lyrics) ||
      p.lyrics.some(
        (l) => !Number.isFinite(l.time) || typeof l.text !== "string",
      ) ||
      ![0, 1, 2].includes(p.format) ||
      p.smoothing < 0 ||
      p.smoothing > 1 ||
      !Array.isArray(p.palette) ||
      p.palette.length !== 7 ||
      ![...p.palette, p.sky, p.ground, p.tint, p.textColor].every((c) =>
        /^#[0-9a-f]{6}$/i.test(c),
      ) ||
      !Array.isArray(p.opacity) ||
      p.opacity.length !== 7 ||
      !p.opacity.every(Number.isFinite)
    )
      throw Error();
    remember();
    state = p;
    sync(true);
  } catch {
    message("Choose a valid Visualizer Studio project file.");
  }
};
async function play() {
  try {
    await ctx.resume();
    await audio.play();
  } catch {
    message("Could not play this audio.");
  }
}
const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
function timeline() {
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  seek.max = duration;
  seek.value = audio.currentTime;
  $("current").textContent = clock(audio.currentTime);
  $("duration").textContent = clock(duration);
  $("head").style.left = `${(100 * audio.currentTime) / (duration || 1)}%`;
  if (exportSize)
    $("elapsed").textContent =
      `Exporting ${clock(audio.currentTime)} / ${clock(duration)}`;
  if (state.lyrics.length) render.text(state, audio.currentTime);
}
// Media timeupdate may fire only four times per second. Follow the playhead
// on every rendered frame for captions, including during capture.
let captionFrame;
audio.addEventListener("playing", function follow() {
  cancelAnimationFrame(captionFrame);
  if (audio.paused) return;
  if (state.lyrics.length) render.text(state, audio.currentTime);
  captionFrame = requestAnimationFrame(follow);
});
let peaks = [];
function drawWave() {
  const wave = $("wave"),
    g = wave.getContext("2d");
  const w = (wave.width = wave.clientWidth * 2),
    h = (wave.height = wave.clientHeight * 2);
  const ticks = Math.max(3, Math.floor(w / 170)),
    duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  $("ruler").innerHTML = Array.from(
    { length: ticks + 1 },
    (_, i) => `<span>${clock(Math.round((i * duration) / ticks))}</span>`,
  ).join("");
  g.fillStyle = "#af90ff";
  for (let x = 0; x < w; x += 6) {
    const size = Math.max(
      3,
      h * 0.88 * (peaks[Math.floor((x / w) * peaks.length)] || 0),
    );
    g.fillRect(x, (h - size) / 2, 3.8, size);
  }
}
async function waveform() {
  const src = audio.src;
  peaks = [];
  drawWave();
  try {
    const data = await fetch(src).then((r) => r.arrayBuffer());
    const buffer = await ctx.decodeAudioData(data);
    if (audio.src !== src) return;
    const samples = buffer.getChannelData(0),
      step = Math.max(1, Math.floor(samples.length / 2000));
    for (let i = 0; i < samples.length; i += step) {
      let sum = 0;
      for (let j = i; j < Math.min(i + step, samples.length); j += 4)
        sum += samples[j] * samples[j];
      peaks.push(Math.sqrt(sum / step));
    }
    const max = Math.max(...peaks) || 1;
    peaks = peaks.map((v) => v / max);
    drawWave();
  } catch {
    if (audio.src === src) message("Waveform preview unavailable.");
  }
}
new ResizeObserver(drawWave).observe($("wave"));
audio.onloadedmetadata = () => {
  timeline();
  waveform();
};
audio.ontimeupdate = timeline;
seek.oninput = () => {
  audio.currentTime = +seek.value;
  timeline();
};
$("back").onclick = () => (audio.currentTime -= 10);
$("next").onclick = () => (audio.currentTime += 10);
$("play").onclick = () => (audio.paused ? play() : audio.pause());
function setButton(id, name, title) {
  $(id).innerHTML = icon(name);
  $(id).title = title;
  $(id).setAttribute("aria-label", title);
}
audio.onplay = audio.onpause = () =>
  setButton(
    "play",
    audio.paused ? "play" : "pause",
    audio.paused ? "Play" : "Pause",
  );
$("repeat").onclick = () => {
  audio.loop = !audio.loop;
  $("repeat").setAttribute("aria-pressed", audio.loop);
};
let muted = false;
function volume() {
  output.gain.value = muted ? 0 : $("volume").value / 100;
  setButton(
    "mute",
    output.gain.value ? "volume-2" : "volume-x",
    output.gain.value ? "Mute" : "Unmute",
  );
  fill($("volume"));
}
$("volume").oninput = () => {
  muted = false;
  volume();
};
$("mute").onclick = () => {
  muted = !!output.gain.value;
  if (!$("volume").valueAsNumber) $("volume").value = 75;
  volume();
};
volume();
$("full").onclick = async () => {
  try {
    await $("c").requestFullscreen();
  } catch {
    message("Fullscreen unavailable.");
  }
};
window.onkeydown = (e) => {
  if (exportSize || $("dialog").open) return;
  if (e.target.id === "line" && e.key === "Enter") {
    e.preventDefault();
    $("addLine").click();
    return;
  }
  if (e.target.closest("input,textarea,select")) return;
  if (e.code === "Space") {
    e.preventDefault();
    $("play").click();
  }
  if (e.key === "Escape") togglePanel(true);
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") {
    e.preventDefault();
    $(e.shiftKey ? "redo" : "undo").click();
  }
};
sync(true);
timeline();
if (audio.readyState >= 1) waveform();
$("export").onclick = () => {
  $("exportInfo").textContent =
    `${state.name} · ${$("format").value} · ${$("duration").textContent}`;
  $("dialog").showModal();
};
$("record").onclick = async () => {
  $("dialog").close();
  if (!window.MediaRecorder || !$("c").captureStream)
    return message("Recording unavailable in this browser.");
  const controls = document.querySelectorAll("header,nav,aside,main");
  const loop = audio.loop;
  const dest = ctx.createMediaStreamDestination();
  let stream,
    cancelled = false;
  function cleanup() {
    stream?.getTracks().forEach((t) => t.stop());
    analyser.disconnect(dest);
    audio.pause();
    audio.loop = loop;
    audio.onended = audio.onerror = undefined;
    audio.onerror = () => message("Cannot play this audio file.");
    $("recording").hidden = true;
    controls.forEach((el) => (el.inert = false));
    exportSize = 0;
    sync();
  }
  analyser.connect(dest);
  try {
    exportSize = parseInt($("size").value);
    controls.forEach((el) => (el.inert = true));
    audio.pause();
    audio.loop = false;
    audio.currentTime = 0;
    sync();
    timeline();
    await ctx.resume();
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
    stream = $("c").captureStream(30);
    stream.addTrack(dest.stream.getAudioTracks()[0]);
    const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 8000000 }),
      chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      cleanup();
      if (!cancelled && chunks.length)
        download(
          new Blob(chunks, { type: recorder.mimeType }),
          `${state.name}.${recorder.mimeType.includes("mp4") ? "mp4" : "webm"}`,
        );
    };
    const stop = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    recorder.onerror = () => {
      cancelled = true;
      message("Video recording failed.");
      stop();
    };
    $("stop").onclick = audio.onended = stop;
    $("cancel").onclick = () => {
      cancelled = true;
      stop();
    };
    await audio.play();
    recorder.start(1000);
    audio.onerror = () => {
      cancelled = true;
      stop();
      message("Audio playback failed.");
    };
    $("recording").hidden = false;
  } catch {
    cleanup();
    message("Could not start export.");
  }
};

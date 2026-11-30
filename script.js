/* =========================================================
   EDIT THIS SECTION ONLY
   1. Paste each YouTube video ID between the quotation marks.
      For https://youtu.be/AbC123xYz the ID is AbC123xYz
      A clip with an empty ID plays as a placeholder.
   2. Change any wording in "text".
   3. Put still images in the images folder and write their
      file names in "images". Leave "" to show a plain card.
   ========================================================= */
const CONFIG = {
  clips: {
    intro:     { youtube: "4tYs_eJoZtI", label: "Intro" },
    backstage: { youtube: "", label: "Backstage opening" },
    onstage:   { youtube: "", label: "Onstage opening" },
    A1:        { youtube: "", label: "A1 Backstage, Hear Pan" },
    A2:        { youtube: "", label: "A2 Backstage, Watch Pan" },
    B1:        { youtube: "", label: "B1 Onstage, Hear Pan" },
    B2:        { youtube: "", label: "B2 Onstage, Watch Pan" },
    ending:    { youtube: "5xZnbJQIA7I", label: "Shared ending" }
  },

  useOpeningClips: true,

  images: {
    backstage: "",
    onstage: "",
    A1: "",
    A2: "",
    B1: "",
    B2: "",
    ending: ""
  },

  linearVersionUrl: "",

  placeholderSeconds: 4,
  showSkipButton: true,

  text: {
    titleTop: "A Story about",
    titleName: "Pan",
    subtitle: "Branching interactive documentary",
    start: "Raise the curtain",
    startHint: "",
    credit: "",

    act1Label: "Act I",
    act1Question: "What do you want to see?",
    backstage: "Backstage",
    backstageSub: "Before the show",
    onstage: "Onstage",
    onstageSub: "Under the lights",

    act2Label: "Act II",
    act2Question: "How do you want to see it?",
    hear: "Hear Pan",
    hearSub: "Pan tells you",
    watch: "Watch Pan",
    watchSub: "You watch the room",

    act3Label: "Act III",
    act3Question: "One last scene",
    endingCard: "The ending",
    endingSub: "Every path leads here",

    playbillLabel: "Tonight's playbill",
    playbillQuote: "“I'm a storyteller, and what I am presenting is art.”",
    playbillBy: "Pan",
    playbillNote: "You saw one version. Three others are waiting.",
    playbillNoteTwo: "You saw two versions. Two others are waiting.",
    playbillNoteThree: "You saw three versions. One other is waiting.",
    playbillNoteFour: "You saw all four versions.",
    yourPath: "Your path",
    seen: "Seen",
    unseen: "Unseen",
    restart: "Try another path",
    linear: "Watch the linear version",

    back: "Back",
    skip: "Skip",
    trackerWord: "Your path",
    playEnding: "Play the ending",
    about: "About this project",
    aboutText: "A creative project for CLIT7007 Art and Politics of Narrative. The same footage of Pan is told in two documentary modes, and the viewer's choices decide which story appears.",
    aboutCredit: "By Amanda"
  }
};

/* =========================================================
   PAGE LOGIC BELOW. No need to edit.
   ========================================================= */
const T = CONFIG.text;
const $ = (id) => document.getElementById(id);
const mirror = $("mirror");
const screen = $("screen");
const panel = $("panel");
const playerLayer = $("playerLayer");
const phLayer = $("placeholderLayer");
const backBtn = $("backBtn");
const skipBtn = $("skipBtn");
const aboutBtn = $("aboutBtn");
const tracker = $("pathTracker");

backBtn.textContent = T.back;
skipBtn.textContent = T.skip;
aboutBtn.textContent = T.about;
document.title = T.titleTop + " " + T.titleName;

let state = { stage: "", place: "", mode: "" };
let backTarget = null;
let beforeAbout = null;
let phTimer = null;
let phTicker = null;
let onClipEnd = null;
let ytPlayer = null;
let ytReady = false;
let ytQueue = null;

/* ---------- small helpers ---------- */
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(any-hover: hover) and (any-pointer: fine)");

function show(el, on) {
  el.classList.toggle("show", on);
  el.inert = !on;
}

function setCorners({ back = null, about = false, skip = false, path = false }) {
  backTarget = back;
  show(backBtn, !!back);
  show(aboutBtn, about && !skip);
  show(skipBtn, skip && CONFIG.showSkipButton);
  if (path && state.place) {
    tracker.innerHTML = '<span class="tk-word">' + esc(T.trackerWord) + "</span>" + esc(state.place) +
      (state.mode ? ' / <span class="tk-mode">' + esc(state.mode) + "</span>" : "");
    show(tracker, true);
  } else {
    show(tracker, false);
  }
}

function setPanel(html, view = state.stage) {
  resetPointer();
  screen.dataset.view = view;
  panel.innerHTML = html;
  show(panel, true);
  window.scrollTo(0, 0);
  panel.focus({ preventScroll: true });
}

function hidePanel() { show(panel, false); }

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/* ---------- screens ---------- */
function titleScreen() {
  stopClip();
  state = { stage: "title", place: "", mode: "" };
  screen.classList.remove("open");
  mirror.classList.remove("playing");
  setPanel(
    '<h1 class="title"><span class="title-top">' + esc(T.titleTop) + "</span>" +
    '<span class="title-name">' + esc(T.titleName) + "</span></h1>" +
    '<div class="title-footer"><p class="label">' + esc(T.subtitle) + "</p>" +
    '<button class="cue" id="startBtn" type="button">' + esc(T.start) + "</button></div>"
  );
  setCorners({ about: true });
  $("startBtn").addEventListener("click", raiseCurtain);
}

/* The curtain keeps its proximity cue. Each film frame has its own spring,
   so the previous frame settles even after the pointer enters another choice. */
let pointerFrame = 0;
let pointerCard = null;
let previousSample = null;
let previousFrame = 0;
let near = 0;
let targetNear = 0;
const frameMotion = new Map();
const frameProperties = ["--x", "--y", "--reveal"];

function clearFrameMotion(card) {
  for (const property of frameProperties) card.style.removeProperty(property);
  frameMotion.delete(card);
}

function resetPointer() {
  cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
  for (const card of frameMotion.keys()) clearFrameMotion(card);
  pointerCard = null;
  near = targetNear = previousFrame = 0;
  previousSample = null;
  screen.style.removeProperty("--near");
}

function queuePointerFrame() {
  if (!pointerFrame) pointerFrame = requestAnimationFrame(drawPointer);
}

function drawPointer(time) {
  pointerFrame = 0;
  const elapsed = previousFrame ? Math.min(32, time - previousFrame) : 16;
  previousFrame = time;
  const dt = elapsed / 1000;
  near += (targetNear - near) * (1 - Math.exp(-elapsed / 66));
  screen.style.setProperty("--near", near.toFixed(3));
  let moving = Math.abs(targetNear - near) > 0.003;
  for (const [card, motion] of frameMotion) {
    const active = card === pointerCard;
    const tx = active ? motion.tx : 0;
    const ty = active ? motion.ty : 0;
    const damping = Math.exp(-13 * dt);
    motion.vx = (motion.vx + (tx - motion.x) * 126 * dt) * damping;
    motion.vy = (motion.vy + (ty - motion.y) * 126 * dt) * damping;
    motion.x += motion.vx * dt;
    motion.y += motion.vy * dt;
    motion.reveal += (Number(active) - motion.reveal) * (1 - Math.exp(-elapsed / 105));
    const settling = Math.abs(tx - motion.x) + Math.abs(ty - motion.y) +
      (Math.abs(motion.vx) + Math.abs(motion.vy)) / 15 + Math.abs(Number(active) - motion.reveal) > 0.13;
    if (!active && !settling) {
      clearFrameMotion(card);
      continue;
    }
    card.style.setProperty("--x", motion.x.toFixed(2) + "px");
    card.style.setProperty("--y", motion.y.toFixed(2) + "px");
    card.style.setProperty("--reveal", motion.reveal.toFixed(3));
    moving ||= settling;
  }
  if (moving) queuePointerFrame();
  else previousFrame = 0;
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
screen.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse" || !finePointer.matches || reducedMotion.matches || !panel.classList.contains("show")) return;
  const cue = $("startBtn");
  if (cue) {
    const bounds = cue.getBoundingClientRect();
    const dx = event.clientX - clamp(event.clientX, bounds.left, bounds.right);
    const dy = event.clientY - clamp(event.clientY, bounds.top, bounds.bottom);
    targetNear = Math.max(0, 1 - Math.hypot(dx, dy) / 220);
    queuePointerFrame();
    return;
  }

  const card = event.target.closest(".still");
  if (card !== pointerCard) {
    previousSample = null;
    pointerCard = card;
  }
  if (card) {
    const motion = frameMotion.get(card) ?? { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, reveal: 0 };
    const bounds = card.getBoundingClientRect();
    motion.tx = ((event.clientX - bounds.left) / bounds.width - 0.5) * 100;
    motion.ty = ((event.clientY - bounds.top) / bounds.height - 0.5) * 74;
    if (previousSample) {
      const elapsed = event.timeStamp - previousSample.time;
      if (elapsed > 0 && elapsed < 90) {
        motion.vx += clamp((event.clientX - previousSample.x) * 34 / elapsed, -100, 100);
        motion.vy += clamp((event.clientY - previousSample.y) * 34 / elapsed, -100, 100);
      }
    }
    previousSample = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    frameMotion.set(card, motion);
  }
  if (card || frameMotion.size) queuePointerFrame();
});
screen.addEventListener("pointerleave", () => {
  pointerCard = previousSample = null;
  targetNear = 0;
  if (near || frameMotion.size) queuePointerFrame();
});
reducedMotion.addEventListener("change", resetPointer);
finePointer.addEventListener("change", resetPointer);

function raiseCurtain() {
  resetPointer();
  hidePanel();
  screen.classList.add("open");
  setCorners({});
  setTimeout(() => playClip("intro", act1Screen), reducedMotion.matches ? 0 : 1050);
}

function closeCurtainToTitle() {
  stopClip();
  resetPointer();
  hidePanel();
  screen.classList.remove("open");
  setCorners({});
  setTimeout(titleScreen, reducedMotion.matches ? 0 : 1050);
}

function stillHTML(id, name, sub, imageKey, playPrompt) {
  const img = CONFIG.images[imageKey];
  const overlay = playPrompt
    ? '<span class="play"><span class="disc" aria-hidden="true"></span><span class="prompt">' + esc(playPrompt) + "</span></span>"
    : "";
  const art = img
    ? '<span class="frame-art" aria-hidden="true" style="background-image:url(\'' + esc(img) + '\')"></span>'
    : '<span class="frame-art" aria-hidden="true"><span></span></span>';
  const frame = '<span class="frame' + (img ? '' : ' empty') + '">' + art + '</span>';
  const stillKey = img || playPrompt ? "" : '<span class="frame-key" aria-hidden="true">still image</span>';
  return '<button class="still" type="button" id="' + id + '" data-still="' + imageKey + '"' +
    (playPrompt ? ' aria-label="' + esc(playPrompt) + '"' : "") + ">" + frame +
    '<span class="cap"><span class="name">' + esc(name) + '</span><span class="sub">' + esc(sub) + "</span></span>" +
    (overlay || stillKey) + "</button>";
}

function actHead(label, question) {
  return '<header class="act-head"><p class="word">' + esc(label) + '</p><h2 class="question">' +
    esc(question) + '</h2></header>';
}

function act1Screen() {
  stopClip();
  state = { stage: "act1", place: "", mode: "" };
  mirror.classList.remove("playing");
  setPanel(
    actHead(T.act1Label, T.act1Question) +
    '<div class="stills">' +
      stillHTML("goBackstage", T.backstage, T.backstageSub, "backstage") +
      stillHTML("goOnstage", T.onstage, T.onstageSub, "onstage") +
    "</div>"
  );
  setCorners({ back: closeCurtainToTitle, about: true });
  $("goBackstage").addEventListener("click", () => choosePlace("backstage"));
  $("goOnstage").addEventListener("click", () => choosePlace("onstage"));
}

function choosePlace(key) {
  state.place = key === "backstage" ? T.backstage : T.onstage;
  state.placeKey = key;
  state.mode = "";
  if (CONFIG.useOpeningClips) playClip(key, act2Screen);
  else act2Screen();
}

function act2Screen() {
  stopClip();
  state.stage = "act2";
  state.mode = "";
  mirror.classList.remove("playing");
  const isBack = state.placeKey === "backstage";
  setPanel(
    actHead(T.act2Label, T.act2Question) +
    '<div class="stills">' +
      stillHTML("goHear", T.hear, T.hearSub, isBack ? "A1" : "B1") +
      stillHTML("goWatch", T.watch, T.watchSub, isBack ? "A2" : "B2") +
    "</div>"
  );
  setCorners({ back: act1Screen, about: true, path: true });
  $("goHear").addEventListener("click", () => chooseMode("hear"));
  $("goWatch").addEventListener("click", () => chooseMode("watch"));
}

function chooseMode(mode) {
  state.mode = mode === "hear" ? T.hear : T.watch;
  state.modeKey = mode;
  const isBack = state.placeKey === "backstage";
  const clip = isBack ? (mode === "hear" ? "A1" : "A2") : (mode === "hear" ? "B1" : "B2");
  playClip(clip, act3Screen);
}

function act3Screen() {
  stopClip();
  state.stage = "act3";
  mirror.classList.remove("playing");
  setPanel(
    actHead(T.act3Label, T.act3Question) +
    '<div class="stills single">' +
      stillHTML("goEnding", T.endingCard, T.endingSub, "ending", T.playEnding) +
    "</div>"
  );
  setCorners({ back: act2Screen, about: true, path: true });
  $("goEnding").addEventListener("click", () => playClip("ending", completePlaybillPath));
}

const playbillPaths = [
  { key: "backstage/hear", place: T.backstage, mode: T.hear },
  { key: "backstage/watch", place: T.backstage, mode: T.watch },
  { key: "onstage/hear", place: T.onstage, mode: T.hear },
  { key: "onstage/watch", place: T.onstage, mode: T.watch }
];
const completedPaths = new Set();
const historyPrefix = "pan-interactive:seen:";

function currentPathKey() {
  return state.placeKey + "/" + state.modeKey;
}

function completePlaybillPath() {
  const key = currentPathKey();
  completedPaths.add(key);
  try {
    // Each path has its own entry so that two tabs can save different paths.
    localStorage.setItem(historyPrefix + key, "1");
  } catch {
    // The current session still retains its history when storage is blocked.
  }
  playbillScreen();
}

function playbillScreen() {
  stopClip();
  state.stage = "playbill";
  mirror.classList.remove("playing");
  const activePath = currentPathKey();
  let watched = 0;
  const rows = playbillPaths.map(({ key, place, mode }) => {
    const current = key === activePath;
    let seen = completedPaths.has(key);
    try {
      seen ||= localStorage.getItem(historyPrefix + key) === "1";
    } catch {
      // Use the in-memory history.
    }
    if (seen) watched++;
    const appearance = current ? "on" : seen ? "seen" : "";
    const status = current ? T.yourPath : seen ? T.seen : T.unseen;
    return '<li class="' + appearance + '"><span>' + esc(place) + " / " + esc(mode) +
      '</span><span class="st">' + esc(status) + "</span></li>";
  }).join("");
  const progress = [T.playbillNote, T.playbillNoteTwo, T.playbillNoteThree, T.playbillNoteFour];
  const progressNote = progress[Math.max(watched, 1) - 1];
  const linear = CONFIG.linearVersionUrl
    ? '<a class="quiet-link" href="' + esc(CONFIG.linearVersionUrl) + '" target="_blank" rel="noopener">' + esc(T.linear) + "</a>"
    : "";
  setPanel(
    '<section class="playbill" aria-label="' + esc(T.playbillLabel) + '">' +
      '<div class="pb-intro"><blockquote class="pb-quote">' + esc(T.playbillQuote) + "</blockquote></div>" +
      '<ul class="pb-list">' + rows + "</ul>" +
    "</section>" +
    '<div class="after-bill">' +
      '<p class="note">' + esc(progressNote) + "</p>" +
      '<button class="plaque" type="button" id="restartBtn">' + esc(T.restart) + "</button>" +
      linear +
    "</div>"
  );
  setCorners({ back: act3Screen, about: true, path: true });
  $("restartBtn").addEventListener("click", act1Screen);
}

function aboutScreen() {
  beforeAbout = { stage: state.stage };
  stopClip();
  mirror.classList.remove("playing");
  setPanel(
    '<section class="about-card"><h2 class="section-word">' + esc(T.about) + "</h2>" +
    '<p class="about-text">' + esc(T.aboutText) + "</p>" +
    '<p class="label">' + esc(T.aboutCredit) + "</p></section>",
    "about"
  );
  setCorners({ back: returnFromAbout });
}

function returnFromAbout() {
  const s = beforeAbout ? beforeAbout.stage : "act1";
  if (s === "title") titleScreen();
  else if (s === "act2") act2Screen();
  else if (s === "act3") act3Screen();
  else if (s === "playbill") playbillScreen();
  else act1Screen();
  aboutBtn.focus({ preventScroll: true });
}

/* ---------- clip playback ---------- */
function playClip(key, next) {
  resetPointer();
  screen.dataset.view = "playback";
  phLayer.dataset.clip = key;
  hidePanel();
  mirror.classList.add("playing");
  setCorners({ skip: true, path: true });
  onClipEnd = next;
  const clip = CONFIG.clips[key];
  if (clip && clip.youtube) {
    playYouTube(clip.youtube);
  } else {
    playPlaceholder(clip ? clip.label : key);
  }
  window.scrollTo(0, 0);
  if (CONFIG.showSkipButton) skipBtn.focus({ preventScroll: true });
  else if (!clip?.youtube) $("phLabel").focus({ preventScroll: true });
}

function finishClip() {
  const next = onClipEnd;
  stopClip();
  if (next) next();
}

function stopClip() {
  onClipEnd = null;
  ytQueue = null;
  clearTimeout(phTimer);
  clearInterval(phTicker);
  show(phLayer, false);
  show(playerLayer, false);
  if (ytPlayer && ytReady && ytPlayer.stopVideo) ytPlayer.stopVideo();
}

function playPlaceholder(label) {
  $("phLabel").textContent = label;
  $("phNote").textContent = "Placeholder clip. Paste a YouTube ID in script.js to replace it.";
  const fill = $("phFill");
  fill.style.width = "0%";
  show(phLayer, true);
  const total = CONFIG.placeholderSeconds * 1000;
  const startTime = Date.now();
  phTicker = setInterval(() => {
    fill.style.width = Math.min(100, ((Date.now() - startTime) / total) * 100) + "%";
  }, 50);
  phTimer = setTimeout(finishClip, total);
}

function needsYouTube() {
  return Object.values(CONFIG.clips).some((c) => c.youtube);
}

function loadYouTubeAPI() {
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  document.head.appendChild(tag);
}

window.onYouTubeIframeAPIReady = function () {
  ytPlayer = new YT.Player("ytPlayer", {
    width: "100%",
    height: "100%",
    playerVars: { rel: 0, playsinline: 1, modestbranding: 1, controls: 1 },
    events: {
      onReady: () => {
        ytReady = true;
        if (ytQueue) {
          ytPlayer.loadVideoById(ytQueue);
          ytQueue = null;
        }
      },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.ENDED && onClipEnd) finishClip();
      }
    }
  });
};

function playYouTube(id) {
  show(playerLayer, true);
  if (ytReady) {
    ytPlayer.loadVideoById(id);
  } else {
    ytQueue = id;
  }
}

/* ---------- corner buttons ---------- */
backBtn.addEventListener("click", () => { if (backTarget) backTarget(); });
skipBtn.addEventListener("click", finishClip);
aboutBtn.addEventListener("click", aboutScreen);

/* ---------- start ---------- */
if (needsYouTube()) loadYouTubeAPI();
titleScreen();

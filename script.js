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
    intro:     { youtube: "ZtzK1pFqs_g", label: "Intro" },
    backstage: { youtube: "rs2Tk2TDUIk", label: "Backstage opening" },
    onstage:   { youtube: "1Y0m_quxRts", label: "Onstage opening" },
    A1:        { youtube: "ZESINMbwtmw", label: "Backstage, Hear Pan" },
    A2:        { youtube: "FhMT9AqXvHQ", label: "Backstage, Watch Pan" },
    B1:        { youtube: "Fl3euCcKNBc", label: "Onstage, Hear Pan" },
    B2:        { youtube: "_QaVK6R92sM", label: "Onstage, Watch Pan" },
    ending:    { youtube: "b4FRrNG3TGU", label: "Shared ending" }
  },

  useOpeningClips: true,

  images: {
    backstage: "images/stills/B0.webp",
    onstage: "images/stills/A0.webp",
    A1: "images/stills/A1.webp",
    A2: "images/stills/A2.webp",
    B1: "images/stills/B1.webp",
    B2: "images/stills/B2.webp",
    ending: "images/stills/ENDING.webp"
  },
  endingMobileImage: "images/stills/ENDING_mobile.webp",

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
    act1Question: "Where do you want to begin?",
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
    act3Question: "How do you want to see it?",
    goOnstage: "Go Onstage",
    goBackstage: "Go Backstage",
    lastScene: "One last scene",
    placeholderNote: "Video coming soon.",
    endingCard: "The ending",
    endingSub: "Every path leads here",

    playbillLabel: "Tonight's playbill",
    playbillQuote: "“I'm a storyteller, and what I am presenting is art.”",
    playbillBy: "Pan",
    playbillProgress: "{count} of {total} paths explored",
    first: "First",
    second: "Second",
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
let ytApiScript = null;
let ytVideoId = null;
let ytStarted = false;
let ytLoadTimer = null;
const youtubeLoadTimeout = 20000;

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
const frameProperties = ["--x", "--y", "--reveal", "--spot-x", "--spot-y"];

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
      (Math.abs(motion.vx) + Math.abs(motion.vy)) / 15 > 0.13 ||
      Math.abs(Number(active) - motion.reveal) > 0.012;
    if (!active && !settling) {
      clearFrameMotion(card);
      continue;
    }
    card.style.setProperty("--x", motion.x.toFixed(2) + "px");
    card.style.setProperty("--y", motion.y.toFixed(2) + "px");
    card.style.setProperty("--reveal", motion.reveal.toFixed(3));
    card.style.setProperty("--spot-x", clamp(50 + motion.x, 5, 95).toFixed(2) + "%");
    card.style.setProperty("--spot-y", clamp(50 + motion.y * (100 / 74), 5, 95).toFixed(2) + "%");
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
  const mobileSource = imageKey === "ending" && CONFIG.endingMobileImage
    ? '<source media="(max-width: 620px)" srcset="' + esc(CONFIG.endingMobileImage) + '">'
    : "";
  const overlay = playPrompt
    ? '<span class="play"><span class="disc" aria-hidden="true"></span><span class="prompt">' + esc(playPrompt) + "</span></span>"
    : "";
  const art = img
    ? '<span class="frame-art" aria-hidden="true"><picture>' + mobileSource +
      '<img class="frame-photo" src="' + esc(img) + '" alt="" draggable="false"></picture></span>'
    : '<span class="frame-art" aria-hidden="true"><span></span></span>';
  const frame = '<span class="frame' + (img ? '' : ' empty') + '">' + art + '</span>';
  const stillKey = img || playPrompt ? "" : '<span class="frame-key" aria-hidden="true">still image</span>';
  return '<button class="still" type="button" id="' + id + '" data-still="' + imageKey + '"' +
    (playPrompt ? ' aria-label="' + esc(playPrompt) + '"' : "") + ">" + frame +
    '<span class="cap"><span class="name">' + esc(name) + '</span><span class="sub">' + esc(sub) + "</span></span>" +
    (overlay || stillKey) + "</button>";
}

function actHead(label, question) {
  const act = label ? '<p class="word">' + esc(label) + '</p>' : "";
  return '<header class="act-head">' + act + '<h2 class="question">' +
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

const places = {
  backstage: { name: T.backstage, sub: T.backstageSub, cue: T.goBackstage, hear: "A1", watch: "A2" },
  onstage: { name: T.onstage, sub: T.onstageSub, cue: T.goOnstage, hear: "B1", watch: "B2" }
};
const modes = {
  hear: { name: T.hear, sub: T.hearSub },
  watch: { name: T.watch, sub: T.watchSub }
};

function choosePlace(key) {
  const other = key === "backstage" ? "onstage" : "backstage";
  state.sections = [{ placeKey: key }, { placeKey: other }];
  openSection(0);
}

function selectSection(index) {
  state.sectionIndex = index;
  const section = state.sections[index];
  state.place = places[section.placeKey].name;
  state.mode = section.modeKey ? modes[section.modeKey].name : "";
  return section;
}

function openSection(index) {
  const { placeKey } = selectSection(index);
  const next = () => modeScreen(index);
  if (CONFIG.useOpeningClips) playClip(placeKey, next);
  else next();
}

function modeScreen(index) {
  stopClip();
  const { placeKey } = selectSection(index);
  const place = places[placeKey];
  state.stage = index === 0 ? "act2" : "act3";
  mirror.classList.remove("playing");
  setPanel(
    (index === 0 ? actHead(T.act2Label, T.act2Question) : actHead(T.act3Label, T.act3Question)) +
    '<div class="stills">' +
      stillHTML("goHear", T.hear, T.hearSub, place.hear) +
      stillHTML("goWatch", T.watch, T.watchSub, place.watch) +
    "</div>"
  );
  setCorners({ back: index === 0 ? act1Screen : transitionScreen, about: true, path: true });
  $("goHear").addEventListener("click", () => chooseMode("hear"));
  $("goWatch").addEventListener("click", () => chooseMode("watch"));
}

function chooseMode(modeKey) {
  const index = state.sectionIndex;
  const section = state.sections[index];
  section.modeKey = modeKey;
  state.mode = modes[modeKey].name;
  if (index === 0) {
    delete state.sections[1].modeKey;
  } else if (index === 1) {
    const [first, second] = state.sections;
    if (first && second) {
      const key = routeKey(sceneKey(first), sceneKey(second));
      if (routeKeys.includes(key) && !remembered(key)) remember(key);
    }
  }
  playClip(places[section.placeKey][modeKey], () => {
    remember(sceneHistoryPrefix + sceneKey(section));
    if (index === 0) transitionScreen();
    else endingScreen();
  });
}

function transitionScreen() {
  stopClip();
  selectSection(0);
  state.stage = "transition";
  mirror.classList.remove("playing");
  const nextKey = state.sections[1].placeKey;
  const nextPlace = places[nextKey];
  setPanel(
    '<div class="stills single">' +
      stillHTML("goNextSection", nextPlace.name, nextPlace.sub, nextKey, nextPlace.cue) +
    "</div>"
  );
  setCorners({ back: () => modeScreen(0), about: true, path: true });
  $("goNextSection").addEventListener("click", () => openSection(1));
}

function endingScreen() {
  stopClip();
  selectSection(1);
  state.stage = "ending";
  mirror.classList.remove("playing");
  setPanel(
    actHead("", T.lastScene) +
    '<div class="stills single">' +
      stillHTML("goEnding", T.endingCard, T.endingSub, "ending", T.playEnding) +
    "</div>"
  );
  setCorners({ back: () => modeScreen(1), about: true, path: true });
  $("goEnding").addEventListener("click", () => playClip("ending", playbillScreen));
}

/* Keep selection-based progress separate from the previous completion history. */
const sceneHistoryPrefix = "pan-interactive:selection-v1:seen:";
const routeHistoryPrefix = "pan-interactive:selection-v1:route:";
const sessionHistory = new Set();

function sceneKey({ placeKey, modeKey }) {
  return placeKey + "/" + modeKey;
}

function remember(key) {
  sessionHistory.add(key);
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Keep progress in this session when browser storage is unavailable.
  }
}

function remembered(key) {
  if (sessionHistory.has(key)) return true;
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function routeKey(first, second) {
  return routeHistoryPrefix + first + ">" + second;
}

const modeKeys = Object.keys(modes);
const routeKeys = modeKeys.flatMap((backMode) => modeKeys.flatMap((onMode) => {
  const back = sceneKey({ placeKey: "backstage", modeKey: backMode });
  const on = sceneKey({ placeKey: "onstage", modeKey: onMode });
  return [routeKey(back, on), routeKey(on, back)];
}));

function playbillScreen() {
  stopClip();
  state.stage = "playbill";
  mirror.classList.remove("playing");
  const [first, second] = state.sections.map(sceneKey);
  const rows = Object.entries(places).flatMap(([placeKey, place]) => modeKeys.map((modeKey) => {
    const key = sceneKey({ placeKey, modeKey });
    const seen = remembered(sceneHistoryPrefix + key);
    const position = key === first ? "first" : key === second ? "second" : "";
    const appearance = position ? "on " + position : seen ? "seen" : "";
    const status = position ? T[position] : seen ? T.seen : T.unseen;
    return '<li class="' + appearance + '"><span>' + esc(place.name) + " / " + esc(modes[modeKey].name) +
      '</span><span class="st">' + esc(status) + "</span></li>";
  })).join("");
  const progressNote = T.playbillProgress.replace("{count}", routeKeys.filter(remembered).length)
    .replace("{total}", routeKeys.length);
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
  setCorners({ back: endingScreen, about: true, path: true });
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
  else if (s === "act2") modeScreen(0);
  else if (s === "transition") transitionScreen();
  else if (s === "act3") modeScreen(1);
  else if (s === "ending") endingScreen();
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
  clearTimeout(phTimer);
  clearInterval(phTicker);
  show(phLayer, false);
  show(playerLayer, false);
  stopYouTube();
}

function playPlaceholder(label) {
  $("phLabel").textContent = label;
  $("phNote").textContent = T.placeholderNote;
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
  if (ytApiScript) return;
  ytApiScript = document.createElement("script");
  ytApiScript.src = "https://www.youtube.com/iframe_api";
  ytApiScript.onerror = () => {
    ytApiScript.remove();
    ytApiScript = null;
    if (ytVideoId) showVideoUnavailable();
  };
  document.head.appendChild(ytApiScript);
}

function initYouTubePlayer() {
  if (ytPlayer) return;
  ytPlayer = new YT.Player("ytPlayer", {
    width: "100%",
    height: "100%",
    playerVars: { rel: 0, playsinline: 1, controls: 1, origin: window.location.origin },
    events: {
      onReady: ({ target }) => {
        if (target !== ytPlayer) return;
        ytReady = true;
        if (ytVideoId) target.loadVideoById(ytVideoId);
      },
      onStateChange: ({ target, data }) => {
        if (target !== ytPlayer || !ytVideoId || currentYouTubeId(target) !== ytVideoId) return;
        const playerState = YT.PlayerState;
        if (data === playerState.BUFFERING) {
          watchYouTubeLoad();
        } else if (data === playerState.PLAYING) {
          ytStarted = true;
          clearTimeout(ytLoadTimer);
        } else if (data === playerState.PAUSED || data === playerState.CUED) {
          clearTimeout(ytLoadTimer);
        } else if (data === playerState.ENDED && ytStarted && onClipEnd) {
          finishClip();
        }
      },
      onAutoplayBlocked: ({ target }) => {
        // Keep YouTube's Play control available for a direct click or tap.
        if (target === ytPlayer && ytVideoId && currentYouTubeId(target) === ytVideoId) clearTimeout(ytLoadTimer);
      },
      onError: ({ target, data }) => {
        if (target !== ytPlayer || !ytVideoId) return;
        const eventVideo = currentYouTubeId(target);
        if (eventVideo && eventVideo !== ytVideoId) return;
        // Keep YouTube's error and the existing Skip action visible.
        clearTimeout(ytLoadTimer);
        console.warn("YouTube playback error", data, ytVideoId);
      }
    }
  });
}

window.onYouTubeIframeAPIReady = initYouTubePlayer;

function currentYouTubeId(player) {
  return new URL(player.getVideoUrl(), window.location.href).searchParams.get("v");
}

function watchYouTubeLoad() {
  clearTimeout(ytLoadTimer);
  ytLoadTimer = setTimeout(showVideoUnavailable, youtubeLoadTimeout);
}

function stopYouTube() {
  const hadVideo = Boolean(ytVideoId);
  ytVideoId = null;
  ytStarted = false;
  clearTimeout(ytLoadTimer);
  if (hadVideo && ytReady) ytPlayer.stopVideo();
}

function showVideoUnavailable() {
  if (!ytVideoId) return;
  stopYouTube();
  if (ytPlayer && !ytReady) {
    ytPlayer.destroy();
    ytPlayer = null;
    const slot = document.createElement("div");
    slot.id = "ytPlayer";
    playerLayer.replaceChildren(slot);
  }
  $("phLabel").textContent = CONFIG.clips[phLayer.dataset.clip].label;
  $("phNote").textContent = T.placeholderNote;
  $("phFill").style.width = "0%";
  show(playerLayer, false);
  show(phLayer, true);
}

function playYouTube(id) {
  ytVideoId = id;
  show(playerLayer, true);
  watchYouTubeLoad();
  if (ytReady) {
    ytPlayer.loadVideoById(id);
  } else if (typeof window.YT?.Player === "function") {
    initYouTubePlayer();
  } else {
    loadYouTubeAPI();
  }
}

/* ---------- corner buttons ---------- */
backBtn.addEventListener("click", () => { if (backTarget) backTarget(); });
skipBtn.addEventListener("click", finishClip);
aboutBtn.addEventListener("click", aboutScreen);

/* ---------- start ---------- */
if (needsYouTube()) loadYouTubeAPI();
titleScreen();

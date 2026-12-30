import { getState, updateState, xpProgress, OUTFITS } from "../src/state.js";
import { buildPet } from "../src/pet-three.js";

const petStage = document.getElementById("petStage");
const pet = buildPet({ outfitDefs: OUTFITS, width: 160, height: 140 });
petStage.appendChild(pet.el);

const petName = document.getElementById("petName");
const levelLabel = document.getElementById("levelLabel");
const xpFill = document.getElementById("xpFill");
const xpLabel = document.getElementById("xpLabel");
const phaseLabel = document.getElementById("phaseLabel");
const timeLabel = document.getElementById("timeLabel");
const startFocusBtn = document.getElementById("startFocusBtn");
const startBreakBtn = document.getElementById("startBreakBtn");
const pauseResumeBtn = document.getElementById("pauseResumeBtn");
const resetBtn = document.getElementById("resetBtn");
const outfitList = document.getElementById("outfitList");
const statsSessions = document.getElementById("statsSessions");
const statsMinutes = document.getElementById("statsMinutes");
const statsCaught = document.getElementById("statsCaught");

let lastDistractionsCaught = null;

function sendToBackground(type) {
  return chrome.runtime.sendMessage({ type });
}

function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function renderOutfits(state) {
  const level = xpProgress(state.pet.xp).level;
  outfitList.innerHTML = "";
  OUTFITS.forEach((outfit) => {
    const unlocked = outfit.unlockLevel <= level;
    const equipped = state.pet.equipped.includes(outfit.id);
    const chip = document.createElement("span");
    chip.className = `outfit-chip ${equipped ? "equipped" : ""} ${unlocked ? "" : "locked"}`;
    chip.textContent = unlocked ? outfit.name : `${outfit.name} (Lv ${outfit.unlockLevel})`;
    if (unlocked) {
      chip.addEventListener("click", async () => {
        const next = await updateState((s) => {
          const set = new Set(s.pet.equipped);
          set.has(outfit.id) ? set.delete(outfit.id) : set.add(outfit.id);
          s.pet.equipped = [...set];
          return s;
        });
        pet.setOutfits(next.pet.equipped);
      });
    }
    outfitList.appendChild(chip);
  });
}

let currentState = null;

function applyState(state) {
  currentState = state;
  const { level, intoLevel, needed, pct } = xpProgress(state.pet.xp);

  petName.textContent = state.pet.name;
  levelLabel.textContent = `Lv ${level}`;
  xpFill.style.width = `${pct}%`;
  xpLabel.textContent = `${intoLevel} / ${needed} XP`;

  statsSessions.textContent = state.stats.sessionsCompleted;
  statsMinutes.textContent = state.stats.totalFocusMinutes;
  statsCaught.textContent = state.stats.distractionsCaught;

  const { phase, running, endAt, remainingMs } = state.timer;
  phaseLabel.textContent = phase === "idle" ? "Idle" : phase === "focus" ? "Focusing" : "Break";

  if (phase === "idle") {
    timeLabel.textContent = formatTime(state.settings.focusMinutes * 60 * 1000);
  } else if (running) {
    timeLabel.textContent = formatTime(endAt - Date.now());
  } else {
    timeLabel.textContent = formatTime(remainingMs ?? 0);
  }

  startFocusBtn.disabled = phase !== "idle";
  startBreakBtn.disabled = phase !== "idle";
  pauseResumeBtn.disabled = phase === "idle";
  pauseResumeBtn.textContent = running ? "Pause" : "Resume";
  resetBtn.disabled = phase === "idle";

  if (lastDistractionsCaught !== null && state.stats.distractionsCaught > lastDistractionsCaught) {
    flash("shake");
  }
  lastDistractionsCaught = state.stats.distractionsCaught;

  renderOutfits(state);
  pet.setOutfits(state.pet.equipped);
}

function flash(cls) {
  petStage.classList.remove("bounce", "shake");
  // force reflow so the animation can restart if the same class is added again
  void petStage.offsetWidth;
  petStage.classList.add(cls);
}

async function refresh() {
  const state = await getState();
  applyState(state);
}

startFocusBtn.addEventListener("click", async () => {
  await sendToBackground("START_FOCUS");
  flash("bounce");
  refresh();
});
startBreakBtn.addEventListener("click", async () => {
  await sendToBackground("START_BREAK");
  refresh();
});
pauseResumeBtn.addEventListener("click", async () => {
  const isRunning = currentState?.timer?.running;
  await sendToBackground(isRunning ? "PAUSE" : "RESUME");
  refresh();
});
resetBtn.addEventListener("click", async () => {
  await sendToBackground("RESET");
  refresh();
});
document.getElementById("openOptions").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.focusPetState) {
    applyState(changes.focusPetState.newValue);
  }
});

// Smooth per-second countdown without re-reading storage.
setInterval(() => {
  if (currentState) applyState(currentState);
}, 1000);

// Idle blink animation.
setInterval(() => {
  const blink = Math.random() <= 0.15;
  if (blink) {
    pet.setEyes(false);
    setTimeout(() => pet.setEyes(true), 150);
  }
}, 2500);

refresh();

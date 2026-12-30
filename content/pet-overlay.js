// Floating companion pet, injected into every page. Handles idle animation,
// petting, dragging, and the "caught you" reactive sequence on blocklisted sites.
(async () => {
  if (window.__focusPetInjected) return;
  window.__focusPetInjected = true;

  const { getState, hostMatchesBlocklist, OUTFITS } = await import(
    chrome.runtime.getURL("src/state.js")
  );
  const { buildPet } = await import(chrome.runtime.getURL("src/pet-three.js"));

  const CATCH_LINES = [
    "I see you. 👀",
    "Mid-focus-session browsing? Bold.",
    "That tab is not the Pomodoro.",
    "We both know what this is.",
    "Caught red-pawed."
  ];

  const POSITION_KEY = "focusPetOverlayPos";

  // ---- Build DOM --------------------------------------------------------

  const root = document.createElement("div");
  root.id = "focus-pet-root";

  const badge = document.createElement("div");
  badge.id = "focus-pet-badge";
  badge.textContent = "Idle";

  const pet3d = buildPet({ outfitDefs: OUTFITS, width: 110, height: 95 });
  pet3d.el.id = "focus-pet-stage";

  root.append(badge, pet3d.el);
  document.documentElement.appendChild(root);

  const { [POSITION_KEY]: savedPos } = await chrome.storage.local.get(POSITION_KEY);
  if (savedPos) {
    root.style.right = "auto";
    root.style.bottom = "auto";
    root.style.left = `${savedPos.left}px`;
    root.style.top = `${savedPos.top}px`;
  }

  // ---- Render loop -------------------------------------------------------

  let currentState = null;

  function syncOutfits() {
    if (currentState) pet3d.setOutfits(currentState.pet.equipped);
  }

  async function refresh() {
    currentState = await getState();
    updateBadge();
    updateVisibility();
    syncOutfits();
    checkCatch();
  }

  function updateVisibility() {
    const idle = currentState.timer.phase === "idle";
    root.classList.toggle("idle-hidden", idle && currentState.settings.hidePetWhenIdle);
  }

  function updateBadge() {
    const { phase, running, endAt, remainingMs } = currentState.timer;
    if (phase === "idle") {
      badge.textContent = "Idle";
      return;
    }
    const label = phase === "focus" ? "Focus" : "Break";
    const ms = running ? endAt - Date.now() : remainingMs ?? 0;
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const m = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const s = String(totalSeconds % 60).padStart(2, "0");
    badge.textContent = `${label} ${m}:${s}`;
  }

  setInterval(() => {
    if (currentState?.timer?.running) updateBadge();
  }, 1000);

  // Idle blink + occasional self-groom animation.
  setInterval(() => {
    const blink = Math.random() <= 0.15;
    if (blink) {
      pet3d.setEyes(false);
      setTimeout(() => pet3d.setEyes(true), 150);
    }
  }, 2800);

  setInterval(() => {
    if (root.classList.contains("caught")) return;
    root.classList.add("lick");
    setTimeout(() => root.classList.remove("lick"), 900);
  }, 11000 + Math.random() * 6000);

  // ---- Petting -----------------------------------------------------------

  function spawnHeart() {
    const heart = document.createElement("span");
    heart.className = "focus-pet-heart";
    heart.textContent = "❤";
    heart.style.left = `${40 + Math.random() * 20 - 10}%`;
    heart.style.top = "0";
    heart.style.color = ["#e63946", "#e8954a", "#ff8fa3"][Math.floor(Math.random() * 3)];
    root.appendChild(heart);
    setTimeout(() => heart.remove(), 1000);
  }

  function pet() {
    root.classList.remove("bounce");
    void root.offsetWidth;
    root.classList.add("bounce");
    spawnHeart();
    setTimeout(spawnHeart, 120);
  }

  // ---- Dragging ------------------------------------------------------------

  let dragging = false;
  let moved = false;
  let dragOffset = { x: 0, y: 0 };

  pet3d.el.addEventListener("mousedown", (e) => {
    dragging = true;
    moved = false;
    const rect = root.getBoundingClientRect();
    dragOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    root.classList.add("dragging");
    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    moved = true;
    const left = Math.min(Math.max(0, e.clientX - dragOffset.x), window.innerWidth - root.offsetWidth);
    const top = Math.min(Math.max(0, e.clientY - dragOffset.y), window.innerHeight - root.offsetHeight);
    root.style.right = "auto";
    root.style.bottom = "auto";
    root.style.left = `${left}px`;
    root.style.top = `${top}px`;
  });

  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    root.classList.remove("dragging");
    if (moved) {
      chrome.storage.local.set({
        [POSITION_KEY]: { left: root.offsetLeft, top: root.offsetTop }
      });
    } else if (!root.classList.contains("caught")) {
      pet();
    }
  });

  // ---- Catch sequence --------------------------------------------------

  let caught = false;
  let dim, bubble;

  function ensureCatchElements() {
    if (!dim) {
      dim = document.createElement("div");
      dim.id = "focus-pet-dim";
      document.documentElement.appendChild(dim);
    }
    if (!bubble) {
      bubble = document.createElement("div");
      bubble.id = "focus-pet-bubble";
      const text = document.createElement("div");
      text.id = "focus-pet-bubble-text";
      const btn = document.createElement("button");
      btn.textContent = "Back to focus";
      btn.addEventListener("click", dismissCatch);
      bubble.append(text, btn);
      document.documentElement.appendChild(bubble);
    }
  }

  function runCatchSequence() {
    ensureCatchElements();
    root.classList.add("caught");
    dim.classList.add("visible");
    bubble.querySelector("#focus-pet-bubble-text").textContent =
      CATCH_LINES[Math.floor(Math.random() * CATCH_LINES.length)];
    // The pet animates to a fixed center position (see .caught in CSS), so the
    // bubble's spot is fixed too — no need to measure root's rect mid-transition.
    bubble.style.left = "50%";
    bubble.style.top = "64%";
    bubble.style.transform = "translateX(-50%)";
    requestAnimationFrame(() => bubble.classList.add("visible"));
    chrome.runtime.sendMessage({ type: "DISTRACTION_CAUGHT" }).catch(() => {});
  }

  function dismissCatch() {
    bubble.classList.remove("visible");
    dim.classList.remove("visible");
    root.classList.remove("caught");
    if (history.length > 1) {
      history.back();
    } else {
      location.href = "https://www.google.com";
    }
  }

  function checkCatch() {
    if (!currentState) return;
    const { phase, running } = currentState.timer;
    const shouldCatch =
      phase === "focus" &&
      running &&
      hostMatchesBlocklist(location.hostname, currentState.settings.blocklist);

    if (shouldCatch && !caught) {
      caught = true;
      runCatchSequence();
    } else if (!shouldCatch && caught) {
      caught = false;
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.focusPetState) {
      currentState = changes.focusPetState.newValue;
      updateBadge();
      updateVisibility();
      syncOutfits();
      checkCatch();
    }
  });

  refresh();
})();

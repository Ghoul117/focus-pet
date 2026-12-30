// Shared state schema + helpers. Imported by the service worker, popup and options page.
// Pure chrome.storage.local wrapper — no build step, works as a plain ES module.

export const OUTFITS = [
  { id: "bandana", name: "Bandana", unlockLevel: 2, color: "#e63946" },
  { id: "shades", name: "Sunglasses", unlockLevel: 4, color: "#1a1a1a" },
  { id: "crown", name: "Crown", unlockLevel: 7, color: "#ffd166" },
  { id: "cape", name: "Cape", unlockLevel: 10, color: "#4361ee" }
];

export const DEFAULT_BLOCKLIST = [
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "tiktok.com",
  "reddit.com",
  "youtube.com"
];

export const XP_PER_LEVEL = 100; // flat XP needed per level, simplest curve for v1
export const XP_PER_FOCUS_MINUTE = 2; // completing a 25 min session = 50 XP

const DEFAULT_STATE = {
  pet: {
    name: "Pip",
    xp: 0,
    equipped: [] // outfit ids currently worn
  },
  timer: {
    phase: "idle", // idle | focus | break
    endAt: null, // epoch ms when current phase ends
    running: false
  },
  settings: {
    focusMinutes: 25,
    breakMinutes: 5,
    blocklist: DEFAULT_BLOCKLIST,
    hidePetWhenIdle: true
  },
  stats: {
    totalFocusMinutes: 0,
    sessionsCompleted: 0,
    distractionsCaught: 0
  }
};

export async function getState() {
  const stored = await chrome.storage.local.get("focusPetState");
  const state = stored.focusPetState;
  if (!state) return structuredClone(DEFAULT_STATE);
  // shallow-merge in any new default keys added by later versions
  return {
    pet: { ...DEFAULT_STATE.pet, ...state.pet },
    timer: { ...DEFAULT_STATE.timer, ...state.timer },
    settings: { ...DEFAULT_STATE.settings, ...state.settings },
    stats: { ...DEFAULT_STATE.stats, ...state.stats }
  };
}

export async function setState(state) {
  await chrome.storage.local.set({ focusPetState: state });
  return state;
}

export async function updateState(mutator) {
  const state = await getState();
  const next = mutator(state) || state;
  await setState(next);
  return next;
}

export function levelFromXp(xp) {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

export function xpProgress(xp) {
  const level = levelFromXp(xp);
  const intoLevel = xp % XP_PER_LEVEL;
  return { level, intoLevel, needed: XP_PER_LEVEL, pct: Math.round((intoLevel / XP_PER_LEVEL) * 100) };
}

export function unlockedOutfits(xp) {
  const level = levelFromXp(xp);
  return OUTFITS.filter((o) => o.unlockLevel <= level);
}

export function normalizeDomain(input) {
  try {
    const url = input.includes("://") ? input : `https://${input}`;
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return input.trim().replace(/^www\./, "").toLowerCase();
  }
}

export function hostMatchesBlocklist(hostname, blocklist) {
  const host = hostname.replace(/^www\./, "").toLowerCase();
  return blocklist.some((entry) => {
    const d = normalizeDomain(entry);
    return host === d || host.endsWith(`.${d}`);
  });
}

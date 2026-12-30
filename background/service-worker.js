import { getState, updateState, XP_PER_FOCUS_MINUTE } from "../src/state.js";

const ALARM_NAME = "focusPetPhaseEnd";

// ---- Timer control -------------------------------------------------------

async function startPhase(phase, minutes) {
  const endAt = Date.now() + minutes * 60 * 1000;
  await updateState((s) => {
    s.timer = { phase, endAt, running: true };
    return s;
  });
  chrome.alarms.create(ALARM_NAME, { when: endAt });
  updateBadge(phase, true);
}

async function pauseTimer() {
  const state = await getState();
  if (state.timer.phase === "idle" || !state.timer.running) return;
  const remainingMs = Math.max(0, state.timer.endAt - Date.now());
  await updateState((s) => {
    s.timer.running = false;
    s.timer.remainingMs = remainingMs; // stash remaining time while paused
    return s;
  });
  chrome.alarms.clear(ALARM_NAME);
  updateBadge(state.timer.phase, false);
}

async function resumeTimer() {
  const state = await getState();
  if (state.timer.phase === "idle" || state.timer.running) return;
  const remainingMs = state.timer.remainingMs ?? 0;
  const endAt = Date.now() + remainingMs;
  await updateState((s) => {
    s.timer.endAt = endAt;
    s.timer.running = true;
    delete s.timer.remainingMs;
    return s;
  });
  chrome.alarms.create(ALARM_NAME, { when: endAt });
  updateBadge(state.timer.phase, true);
}

async function resetTimer() {
  await updateState((s) => {
    s.timer = { phase: "idle", endAt: null, running: false };
    return s;
  });
  chrome.alarms.clear(ALARM_NAME);
  chrome.action.setBadgeText({ text: "" });
}

async function updateBadge(phase, running) {
  if (!running) {
    chrome.action.setBadgeText({ text: "||" });
    chrome.action.setBadgeBackgroundColor({ color: "#888888" });
    return;
  }
  chrome.action.setBadgeText({ text: phase === "focus" ? "F" : "B" });
  chrome.action.setBadgeBackgroundColor({
    color: phase === "focus" ? "#e8954a" : "#4361ee"
  });
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return;
  const state = await getState();
  const finishedPhase = state.timer.phase;

  if (finishedPhase === "focus") {
    const xpGain = state.settings.focusMinutes * XP_PER_FOCUS_MINUTE;
    await updateState((s) => {
      s.pet.xp += xpGain;
      s.stats.totalFocusMinutes += s.settings.focusMinutes;
      s.stats.sessionsCompleted += 1;
      return s;
    });
    notify("Focus session complete! 🎉", `+${xpGain} XP. Time for a break.`);
    await startPhase("break", (await getState()).settings.breakMinutes);
  } else if (finishedPhase === "break") {
    notify("Break's over", "Ready for another focus session?");
    await resetTimer();
  }
});

function notify(title, message) {
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon128.png",
    title,
    message
  }).catch?.(() => {});
}

// ---- Messaging with popup/options/content script --------------------------

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case "START_FOCUS": {
        const state = await getState();
        await startPhase("focus", state.settings.focusMinutes);
        break;
      }
      case "START_BREAK": {
        const state = await getState();
        await startPhase("break", state.settings.breakMinutes);
        break;
      }
      case "PAUSE":
        await pauseTimer();
        break;
      case "RESUME":
        await resumeTimer();
        break;
      case "RESET":
        await resetTimer();
        break;
      case "DISTRACTION_CAUGHT":
        await updateState((s) => {
          s.stats.distractionsCaught += 1;
          return s;
        });
        break;
    }
    sendResponse({ ok: true, state: await getState() });
  })();
  return true; // keep the message channel open for the async response
});

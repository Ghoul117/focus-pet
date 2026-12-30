import { getState, updateState, normalizeDomain } from "../src/state.js";

const petNameInput = document.getElementById("petNameInput");
const hideWhenIdleInput = document.getElementById("hideWhenIdleInput");
const focusMinutesInput = document.getElementById("focusMinutesInput");
const breakMinutesInput = document.getElementById("breakMinutesInput");
const saveSessionBtn = document.getElementById("saveSessionBtn");
const newDomainInput = document.getElementById("newDomainInput");
const addDomainBtn = document.getElementById("addDomainBtn");
const blocklistItems = document.getElementById("blocklistItems");
const statsSummary = document.getElementById("statsSummary");
const resetStatsBtn = document.getElementById("resetStatsBtn");

async function refresh() {
  const state = await getState();
  petNameInput.value = state.pet.name;
  hideWhenIdleInput.checked = state.settings.hidePetWhenIdle;
  focusMinutesInput.value = state.settings.focusMinutes;
  breakMinutesInput.value = state.settings.breakMinutes;

  blocklistItems.innerHTML = "";
  state.settings.blocklist.forEach((domain) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = domain;
    const removeBtn = document.createElement("button");
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", async () => {
      await updateState((s) => {
        s.settings.blocklist = s.settings.blocklist.filter((d) => d !== domain);
        return s;
      });
      refresh();
    });
    li.append(span, removeBtn);
    blocklistItems.appendChild(li);
  });

  statsSummary.textContent =
    `${state.stats.sessionsCompleted} sessions completed, ` +
    `${state.stats.totalFocusMinutes} focus minutes, ` +
    `${state.stats.distractionsCaught} distractions caught.`;
}

petNameInput.addEventListener("change", async () => {
  await updateState((s) => {
    s.pet.name = petNameInput.value.trim() || "Pip";
    return s;
  });
});

hideWhenIdleInput.addEventListener("change", async () => {
  await updateState((s) => {
    s.settings.hidePetWhenIdle = hideWhenIdleInput.checked;
    return s;
  });
});

saveSessionBtn.addEventListener("click", async () => {
  const focusMinutes = Math.max(1, Math.min(180, Number(focusMinutesInput.value) || 25));
  const breakMinutes = Math.max(1, Math.min(60, Number(breakMinutesInput.value) || 5));
  await updateState((s) => {
    s.settings.focusMinutes = focusMinutes;
    s.settings.breakMinutes = breakMinutes;
    return s;
  });
  refresh();
});

addDomainBtn.addEventListener("click", async () => {
  const raw = newDomainInput.value.trim();
  if (!raw) return;
  const domain = normalizeDomain(raw);
  await updateState((s) => {
    if (!s.settings.blocklist.includes(domain)) s.settings.blocklist.push(domain);
    return s;
  });
  newDomainInput.value = "";
  refresh();
});

resetStatsBtn.addEventListener("click", async () => {
  await updateState((s) => {
    s.stats = { totalFocusMinutes: 0, sessionsCompleted: 0, distractionsCaught: 0 };
    return s;
  });
  refresh();
});

refresh();

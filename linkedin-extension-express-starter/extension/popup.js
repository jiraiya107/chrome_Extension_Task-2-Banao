
const apiBaseInput = document.getElementById("apiBase");
const linksTextarea = document.getElementById("links");
const startBtn = document.getElementById("startBtn");
const statusEl = document.getElementById("status");

// Load saved values
chrome.storage.local.get(["apiBase", "links"], (res) => {
  if (res.apiBase) apiBaseInput.value = res.apiBase;
  if (res.links) linksTextarea.value = res.links.join("\n");
});

startBtn.addEventListener("click", async () => {
  const apiBase = apiBaseInput.value.trim() || "http://localhost:3000";
  const links = linksTextarea.value.split("\n").map(s => s.trim()).filter(Boolean);

  statusEl.textContent = "";
  if (links.length < 3) {
    statusEl.textContent = "Please provide at least 3 LinkedIn profile URLs.";
    return;
  }

  await chrome.storage.local.set({ apiBase, links });
  statusEl.textContent = "Queue sent to background. It will open tabs one-by-one.\nYou can close this popup.";

  chrome.runtime.sendMessage({ type: "START_QUEUE", apiBase, links });
});


// Background service worker (MV3).
// Opens each profile URL, waits for load, scrapes, then POSTs to local API.
let queue = [];
let running = false;
let apiBase = "http://localhost:3000";

chrome.runtime.onMessage.addListener((msg, _sender, _sendResponse) => {
  if (msg?.type === "START_QUEUE") {
    apiBase = msg.apiBase || "http://localhost:3000";
    queue = msg.links || [];
    if (!running) {
      running = true;
      processNext();
    }
  }
});

async function processNext() {
  if (queue.length === 0) {
    running = false;
    return;
  }
  const url = queue.shift();
  try {
    const tab = await chrome.tabs.create({ url, active: false });
    await waitForTabComplete(tab.id);
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapeProfile,
    });
    const data = result || {};

    // ensure url included
    data.url = url;

    // POST to API
    await fetch(`${apiBase}/api/profiles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(err => console.error("POST failed", err));

    // Close the tab to be polite
    await chrome.tabs.remove(tab.id);
  } catch (e) {
    console.error("Error processing", url, e);
  } finally {
    // proceed with next after small delay
    setTimeout(processNext, 1000);
  }
}

function waitForTabComplete(tabId) {
  return new Promise(resolve => {
    const listener = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        chrome.tabs.onUpdated.removeListener(listener);
        resolve(true);
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

// This function runs IN THE TAB. Keep dependencies inline.
function scrapeProfile() {
  // Helper to get text safely
  const txt = (el) => (el && el.innerText ? el.innerText.trim() : null);

  // Try multiple selectors because LinkedIn changes frequently
  const name =
    txt(document.querySelector("h1.text-heading-xlarge")) ||
    txt(document.querySelector(".pv-text-details__left-panel h1")) ||
    txt(document.querySelector(".top-card-layout__title")) ||
    txt(document.querySelector("h1"));

  const headline =
    txt(document.querySelector(".text-body-medium.break-words")) ||
    txt(document.querySelector(".pv-text-details__left-panel .text-body-medium")) ||
    txt(document.querySelector(".top-card-layout__headline"));

  const location =
    txt(document.querySelector(".text-body-small.inline.t-black--light.break-words")) ||
    txt(document.querySelector(".pv-text-details__left-panel div.text-body-small")) ||
    txt(document.querySelector(".top-card__subline-item")) ||
    // sometimes in aria labels
    txt(document.querySelector("[aria-label*='Location']")) ||
    null;

  // "About" section (long text). Heuristic: grab container near an element with id 'about'
  let about = null;
  const aboutAnchor = document.querySelector("a[href*='about'], #about");
  if (aboutAnchor) {
    const sec = aboutAnchor.closest("section");
    if (sec) {
      about =
        txt(sec.querySelector(".inline-show-more-text")) ||
        txt(sec.querySelector(".pv-shared-text-with-see-more")) ||
        txt(sec);
    }
  }
  // Fallback: search sections that contain 'About'
  if (!about) {
    const sections = Array.from(document.querySelectorAll("section"));
    for (const s of sections) {
      if (s.innerText && /About/i.test(s.innerText)) {
        const textEl =
          s.querySelector(".inline-show-more-text, .pv-shared-text-with-see-more, .break-words");
        if (textEl?.innerText && textEl.innerText.trim().length > 50) {
          about = textEl.innerText.trim();
          break;
        }
      }
    }
  }

  // Another "bio" long-form fallback (summary-like) – scan top card area
  const bio =
    txt(document.querySelector(".pv-about__summary-text")) ||
    txt(document.querySelector("section.pv-about-section")) ||
    about || null;

  // Count extraction via regex from page text
  const pageText = document.body.innerText || "";
  const followersMatch = pageText.match(/([\d,\.]+)\s*followers/i);
  const connectionsMatch = pageText.match(/([\d,\.]+)\s*connections/i);
  const parseNum = (s) => {
    if (!s) return null;
    const n = Number(String(s).replace(/[^\d]/g, ""));
    return Number.isFinite(n) ? n : null;
  };

  const followerCount = parseNum(followersMatch && followersMatch[1]);
  const connectionCount = parseNum(connectionsMatch && connectionsMatch[1]);

  return {
    name,
    location,
    about,
    bio,
    bioLine: headline,
    followerCount,
    connectionCount,
    capturedAt: new Date().toISOString(),
  };
}

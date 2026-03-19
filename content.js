// content.js
console.log("YouTube Suggestion History: Content script active.");

// --- UTILS ---

function querySelectorAllShadow(selector, root = document) {
  const elements = Array.from(root.querySelectorAll(selector));
  const shadowRoots = Array.from(root.querySelectorAll('*'))
    .map(el => el.shadowRoot)
    .filter(sr => sr);

  shadowRoots.forEach(sr => {
    elements.push(...querySelectorAllShadow(selector, sr));
  });

  return elements;
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

function isContextValid() {
  return !!(chrome.runtime && chrome.runtime.id);
}

function safeSendMessage(message) {
  if (!isContextValid()) return;
  try {
    chrome.runtime.sendMessage(message);
  } catch (e) {
    console.warn("YouTube Suggestion History: Communication broken (reload extension)");
  }
}

function getVideoId(href) {
  if (!href) return null;
  const match = href.match(/(?:v=|shorts\/|embed\/)([0-9A-Za-z_-]{11})/);
  return match ? match[1] : null;
}

// --- SCRAPING LOGIC ---

function scrapeSuggestions() {
  if (!isContextValid()) return;

  const suggestions = [];
  const processedIds = new Set();

  // GREEDY SEARCH: Look for all links that look like videos
  // This is more robust than looking for specific renderer tags
  const allLinks = querySelectorAllShadow('a[href*="watch?v="], a[href*="/shorts/"]');
  
  allLinks.forEach(link => {
    const videoId = getVideoId(link.getAttribute('href'));
    if (!videoId || processedIds.has(videoId)) return;

    // Now try to find the "context" for this video (title/channel)
    // We look for the nearest common container or use siblings
    let container = link.closest('ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-video-renderer, .ytp-ce-element');
    
    // If no specific renderer found, use the link itself or its parent
    container = container || link.parentElement;

    let title = link.getAttribute('title') || link.getAttribute('aria-label');
    if (!title || title.length < 5) {
      const titleEl = container.querySelector('#video-title, #video-title-link, .ytp-ce-video-title');
      title = titleEl ? titleEl.innerText.trim() : null;
    }

    let channel = 'Unknown Channel';
    const channelEl = container.querySelector('ytd-channel-name #text, #byline-container #text, .ytd-channel-name, #metadata-line span, #text-container.ytd-channel-name');
    if (channelEl) {
      const text = channelEl.innerText.split('•')[0].trim();
      if (text) channel = text;
    }

    if (videoId && title && title.length > 2) {
      processedIds.add(videoId);
      suggestions.push({
        id: videoId,
        title: title,
        channel: channel,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`
      });
    }
  });

  if (suggestions.length > 0) {
    console.log(`YouTube Suggestion History: Found ${suggestions.length} items.`);
    updateIndicator(suggestions.length);
    safeSendMessage({
      action: "saveSuggestions",
      suggestions: suggestions
    });
  } else {
    updateIndicator(0);
  }
}

// --- UI INJECTION LOGIC ---

function injectSidebarLink() {
  if (!isContextValid()) return;
  if (document.getElementById('recent-suggestions-link')) return;

  // Attempt to inject into the FIRST guide section (usually Home/Shorts/Subscriptions)
  const sections = querySelectorAllShadow('ytd-guide-section-renderer');
  if (sections.length === 0) return;

  const firstSectionItems = sections[0].querySelector('#items');
  if (!firstSectionItems) return;

  const newItem = document.createElement('ytd-guide-entry-renderer');
  newItem.id = 'recent-suggestions-link';
  newItem.setAttribute('line-end-style', 'none');
  newItem.className = 'style-scope ytd-guide-section-renderer';

  newItem.innerHTML = `
    <a id="endpoint" class="yt-simple-endpoint style-scope ytd-guide-entry-renderer" href="#" title="Recent Suggestions">
      <tp-yt-paper-item role="link" class="style-scope ytd-guide-entry-renderer" tabindex="0">
        <yt-icon class="guide-icon style-scope ytd-guide-entry-renderer">
          <span class="yt-icon-shape style-scope yt-icon ytSpecIconShapeHost">
            <div style="width: 100%; height: 100%; display: block; fill: currentcolor;">
              <svg viewBox="0 0 24 24" focusable="false" style="pointer-events: none; display: inherit; width: 100%; height: 100%;">
                <path d="M14.97,16.95L12,15.1l-2.97,1.85l0.71-3.35L7.2,11.33l3.41-0.29L12,7.92l1.39,3.12l3.41,0.29l-2.54,2.27L14.97,16.95z M12,3 C6.1,3,1.4,7.7,1.4,13.5S6.1,24,11.9,24s10.5-4.7,10.5-10.5S17.7,3,11.9,3 M12,2c6.08,0,11,4.92,11,11s-4.92,11-11,11 S1,19.08,1,13S5.92,2,12,2L12,2z" fill="currentColor"></path>
              </svg>
            </div>
          </span>
        </yt-icon>
        <yt-formatted-string class="title style-scope ytd-guide-entry-renderer">Recent Suggestions</yt-formatted-string>
      </tp-yt-paper-item>
    </a>
  `;

  newItem.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    safeSendMessage({ action: "openHistory" });
  });

  // Put it after Subscriptions (usually the 3rd item)
  firstSectionItems.appendChild(newItem);
  console.log("YouTube Suggestion History: Injected into sidebar.");
}

// --- INITIALIZATION ---

const debounceScrape = debounce(scrapeSuggestions, 2000);

const mainObserver = new MutationObserver(() => {
  if (isContextValid()) {
    debounceScrape();
  }
});

mainObserver.observe(document.body, { childList: true, subtree: true });

window.addEventListener('scroll', debounceScrape);
window.addEventListener('yt-navigate-finish', () => {
  setTimeout(scrapeSuggestions, 2000);
});

// Robust Sidebar Injection Loop
// YouTube is a heavy SPA; we need to keep checking if our link is there
setInterval(() => {
  if (isContextValid() && !document.getElementById('recent-suggestions-link')) {
    injectSidebarLink();
  }
}, 2000);

// Indicator UI
const indicator = document.createElement('div');
indicator.id = 'yt-history-indicator';
indicator.style.cssText = `
  position:fixed; bottom:15px; right:15px; width:24px; height:24px; 
  background:red; z-index:99999; border-radius:50%; border:2px solid white;
  display:flex; align-items:center; justify-content:center;
  color:white; font-size:10px; font-weight:bold; cursor:pointer; font-family:sans-serif;
`;
indicator.innerText = "0";
indicator.title = "Click to open Suggestion History";
document.body.appendChild(indicator);

function updateIndicator(count) {
  if (count > 0) {
    indicator.style.background = "green";
    indicator.innerText = count;
  } else {
    indicator.style.background = isContextValid() ? "orange" : "red";
    indicator.innerText = "0";
  }
}

indicator.addEventListener('click', () => {
  safeSendMessage({ action: "openHistory" });
});

// Start up
setTimeout(() => {
  scrapeSuggestions();
  injectSidebarLink();
}, 2000);

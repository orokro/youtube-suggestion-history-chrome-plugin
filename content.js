// content.js

/**
 * YouTube Suggestion Scraper and UI Injector
 */

// --- SCRAPING LOGIC ---

// Debounce function to limit frequent calls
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

// Scrape YouTube video suggestions from the current page
function scrapeSuggestions() {
  const suggestions = [];

  // Home Page: ytd-rich-grid-media
  // Sidebar: ytd-compact-video-renderer
  // End Screen: .ytp-ce-video, .ytp-ce-playlist
  const selectors = [
    'ytd-rich-grid-media',
    'ytd-compact-video-renderer',
    '.ytp-ce-video',
    '.ytp-ce-playlist'
  ];

  selectors.forEach(selector => {
    const elements = document.querySelectorAll(selector);
    elements.forEach(el => {
      let videoId = null;
      let title = null;
      let channel = 'Unknown Channel';

      if (selector === '.ytp-ce-video' || selector === '.ytp-ce-playlist') {
        // End screen elements have a different structure
        const link = el.querySelector('a');
        if (!link) return;
        const href = link.getAttribute('href');
        if (href) {
          const urlParams = new URLSearchParams(href.split('?')[1]);
          videoId = urlParams.get('v');
        }
        const titleEl = el.querySelector('.ytp-ce-video-title, .ytp-ce-playlist-title');
        title = titleEl ? titleEl.innerText.trim() : null;
        // Channel name is often not easily available in end screens without further hovering
      } else {
        // Home and Sidebar
        const link = el.querySelector('a#thumbnail');
        if (!link) return;
        const href = link.getAttribute('href');
        if (href) {
          const urlParams = new URLSearchParams(href.split('?')[1]);
          videoId = urlParams.get('v');
        }
        const titleEl = el.querySelector('#video-title');
        title = titleEl ? titleEl.innerText.trim() : null;
        const channelEl = el.querySelector('ytd-channel-name #text, #byline-container #text, .ytd-channel-name');
        channel = channelEl ? channelEl.innerText.trim() : 'Unknown Channel';
      }

      if (videoId && title) {
        suggestions.push({
          id: videoId,
          title: title,
          channel: channel,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          url: `https://www.youtube.com/watch?v=${videoId}`
        });
      }
    });
  });

  if (suggestions.length > 0) {
    chrome.runtime.sendMessage({
      action: "saveSuggestions",
      suggestions: suggestions
    });
  }
}

// Set up a MutationObserver to watch for newly loaded suggestions
const observer = new MutationObserver(debounce(() => {
  scrapeSuggestions();
  injectSidebarLink(); // Also ensure link is injected
}, 1000));

observer.observe(document.body, {
  childList: true,
  subtree: true
});

// Run initially
scrapeSuggestions();

// --- UI INJECTION LOGIC ---

function injectSidebarLink() {
  // Check if link already exists
  if (document.getElementById('recent-suggestions-link')) return;

  // Target the first section of the left guide (containing Home, Shorts, Subscriptions)
  const guideSections = document.querySelectorAll('ytd-guide-section-renderer #items');
  if (!guideSections || guideSections.length === 0) return;

  const firstSection = guideSections[0];

  // Create the new sidebar item
  const newItem = document.createElement('ytd-guide-entry-renderer');
  newItem.id = 'recent-suggestions-link';
  newItem.setAttribute('role', 'link');
  newItem.setAttribute('line-end-style', 'none');

  // Copy HTML structure from an existing item for consistency
  const existingItem = firstSection.querySelector('ytd-guide-entry-renderer');
  if (!existingItem) return;

  newItem.innerHTML = `
    <a id="endpoint" class="yt-simple-endpoint style-scope ytd-guide-entry-renderer" href="#">
      <tp-yt-paper-item class="style-scope ytd-guide-entry-renderer" role="link" tabindex="0" aria-disabled="false">
        <yt-icon class="guide-icon style-scope ytd-guide-entry-renderer">
          <svg viewBox="0 0 24 24" preserveAspectRatio="x1dMidYMid meet" focusable="false" class="style-scope yt-icon" style="pointer-events: none; display: block; width: 100%; height: 100%; fill: currentColor;">
            <g class="style-scope yt-icon"><path d="M11.9,3.75c5.44,0,9.85,4.41,9.85,9.85s-4.41,9.85-9.85,9.85s-9.85-4.41-9.85-9.85S6.46,3.75,11.9,3.75 M11.9,3 C6.1,3,1.4,7.7,1.4,13.5S6.1,24,11.9,24s10.5-4.7,10.5-10.5S17.7,3,11.9,3L11.9,3z M12.65,13.07l3.12,1.8l-0.38,0.65l-3.5-2.02V7.5h0.75 V13.07z" class="style-scope yt-icon"></path></g>
          </svg>
        </yt-icon>
        <yt-formatted-string class="title style-scope ytd-guide-entry-renderer">Recent Suggestions</yt-formatted-string>
      </tp-yt-paper-item>
    </a>
  `;

  // Add click handler to open the history page
  newItem.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.sendMessage({ action: "openHistory" });
  });

  // Inject before Subscriptions if possible (usually the 3rd or 4th item)
  firstSection.appendChild(newItem);
}

// Ensure injection happens on page load and navigation
window.addEventListener('yt-navigate-finish', () => {
  injectSidebarLink();
  scrapeSuggestions();
});

// Run once to start
injectSidebarLink();

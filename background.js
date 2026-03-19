// background.js

// Function to open the history page
function openHistoryPage() {
  const url = chrome.runtime.getURL("history.html");
  chrome.tabs.query({ url: url }, (tabs) => {
    if (tabs.length > 0) {
      chrome.tabs.update(tabs[0].id, { active: true });
    } else {
      chrome.tabs.create({ url: url });
    }
  });
}

// Open history page when the action icon is clicked
chrome.action.onClicked.addListener(() => {
  openHistoryPage();
});

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "saveSuggestions") {
    saveSuggestions(request.suggestions);
  } else if (request.action === "openHistory") {
    openHistoryPage();
  }
});

// Efficiently save suggestions to chrome.storage.local
async function saveSuggestions(newSuggestions) {
  try {
    const data = await chrome.storage.local.get({ suggestions: [] });
    const existingSuggestions = data.suggestions;

    // Create a Map of existing suggestions for fast lookup (by Video ID)
    const suggestionMap = new Map(existingSuggestions.map(s => [s.id, s]));

    let addedCount = 0;
    newSuggestions.forEach(s => {
      // Only add if not already present, or if it's very different (optional)
      if (!suggestionMap.has(s.id)) {
        suggestionMap.set(s.id, {
          ...s,
          firstSeen: Date.now(),
          lastSeen: Date.now()
        });
        addedCount++;
      } else {
        // Update lastSeen for existing entries
        const existing = suggestionMap.get(s.id);
        existing.lastSeen = Date.now();
        suggestionMap.set(s.id, existing);
      }
    });

    if (addedCount > 0 || true) { // Always save to update lastSeen
      // Convert Map back to an array and sort by lastSeen (newest first)
      let allSuggestions = Array.from(suggestionMap.values());
      allSuggestions.sort((a, b) => b.lastSeen - a.lastSeen);

      // Limit storage (e.g., 5000 entries)
      const MAX_ENTRIES = 5000;
      if (allSuggestions.length > MAX_ENTRIES) {
        allSuggestions = allSuggestions.slice(0, MAX_ENTRIES);
      }

      await chrome.storage.local.set({ suggestions: allSuggestions });
      console.log(`Saved ${addedCount} new suggestions. Total: ${allSuggestions.length}`);
    }
  } catch (error) {
    console.error("Error saving suggestions:", error);
  }
}

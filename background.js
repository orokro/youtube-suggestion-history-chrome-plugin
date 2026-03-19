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
  console.log("Background received message:", request.action);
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
    let existingSuggestions = data.suggestions;

    // Create a Map of existing suggestions for fast lookup (by Video ID)
    const suggestionMap = new Map(existingSuggestions.map(s => [s.id, s]));

    let addedCount = 0;
    let updatedCount = 0;

    newSuggestions.forEach(s => {
      if (!s.id) return;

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
        // Update title/channel if they were unknown before
        if (s.title && (!existing.title || existing.title === 'Unknown')) existing.title = s.title;
        if (s.channel && (!existing.channel || existing.channel === 'Unknown Channel')) existing.channel = s.channel;
        
        suggestionMap.set(s.id, existing);
        updatedCount++;
      }
    });

    if (addedCount > 0 || updatedCount > 0) {
      let allSuggestions = Array.from(suggestionMap.values());
      allSuggestions.sort((a, b) => b.lastSeen - a.lastSeen);

      const MAX_ENTRIES = 5000;
      if (allSuggestions.length > MAX_ENTRIES) {
        allSuggestions = allSuggestions.slice(0, MAX_ENTRIES);
      }

      await chrome.storage.local.set({ suggestions: allSuggestions });
      console.log(`Storage update: ${addedCount} new, ${updatedCount} updated. Total: ${allSuggestions.length}`);
    } else {
      console.log("No new or unique suggestions to save.");
    }
  } catch (error) {
    console.error("Error saving suggestions:", error);
  }
}

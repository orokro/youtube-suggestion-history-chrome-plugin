// history.js

document.addEventListener('DOMContentLoaded', () => {
  loadSuggestions();

  document.getElementById('clear-history').addEventListener('click', clearHistory);
});

async function loadSuggestions() {
  const data = await chrome.storage.local.get({ suggestions: [] });
  const suggestions = data.suggestions;

  const grid = document.getElementById('suggestion-grid');
  const emptyState = document.getElementById('empty-state');
  const stats = document.getElementById('stats');

  grid.innerHTML = '';
  stats.innerText = `${suggestions.length} suggestions saved`;

  if (suggestions.length === 0) {
    emptyState.classList.remove('hidden');
    grid.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  grid.classList.remove('hidden');

  suggestions.forEach(item => {
    const card = createSuggestionCard(item);
    grid.appendChild(card);
  });
}

function createSuggestionCard(item) {
  const a = document.createElement('a');
  a.className = 'suggestion-card';
  a.href = item.url || `https://www.youtube.com/watch?v=${item.id}`;
  a.target = '_blank';

  const date = new Date(item.lastSeen || item.firstSeen);
  const dateString = date.toLocaleString();

  a.innerHTML = `
    <div class="thumbnail-container">
      <img src="${item.thumbnail}" alt="${item.title}" loading="lazy">
    </div>
    <div class="video-info">
      <h3 class="video-title" title="${item.title}">${item.title}</h3>
      <p class="channel-name">${item.channel}</p>
      <span class="timestamp">Last seen: ${dateString}</span>
    </div>
  `;

  return a;
}

async function clearHistory() {
  if (confirm('Are you sure you want to clear all saved suggestion history?')) {
    await chrome.storage.local.set({ suggestions: [] });
    loadSuggestions();
  }
}

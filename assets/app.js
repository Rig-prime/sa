(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const games = Array.isArray(window.RIG_GAMES) ? window.RIG_GAMES : [];
  const settingsKey = 'rig-browser-test-settings';
  const defaults = { background: 'nebula', customBackground: '', reduceMotion: false };
  let settings = { ...defaults };
  let tabs = [{ id: crypto.randomUUID(), title: 'Home', type: 'route', route: 'home', icon: '⌂', history: [], historyIndex: -1 }];
  let activeTabId = tabs[0].id;
  let visibleGames = 48;
  let loadingTimer, warningTimer, toastTimer;
  let searchRequest = 0;
  try { settings = { ...defaults, ...JSON.parse(localStorage.getItem(settingsKey) || '{}') }; } catch (_) {}

  const activeTab = () => tabs.find(tab => tab.id === activeTabId) || tabs[0];
  const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const hostTitle = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return 'Web'; } };
  const displayAddress = url => String(url || '').replace(/^https?:\/\//i, '');
  const saveSettings = () => { localStorage.setItem(settingsKey, JSON.stringify(settings)); applySettings(); };

  function syncSearchButtons() {
    $('#omniboxSubmit').disabled = !$('#omnibox').value.trim();
    $('#homeSearchSubmit').disabled = !$('#homeSearch').value.trim();
  }

  function showToast(text) {
    const toast = $('#toast');
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  function applySettings() {
    document.body.dataset.background = settings.customBackground ? 'custom' : settings.background;
    document.body.style.setProperty('--custom-bg', settings.customBackground ? `url("${settings.customBackground.replace(/"/g, '%22')}")` : 'none');
    document.body.classList.toggle('reduce-motion', settings.reduceMotion);
    $('#reduceMotion').checked = settings.reduceMotion;
    $('#backgroundUrl').value = settings.customBackground;
    $$('#backgroundGrid button').forEach(button => button.classList.toggle('active', !settings.customBackground && button.dataset.background === settings.background));
  }

  function resolveInput(input) {
    const text = input.trim().replace(/^rig:\/\//i, '').trim();
    if (!text) return {};
    const explicit = /^https?:\/\//i.test(text);
    const local = /^(?:localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:]+\])(?::\d+)?(?:[/?#]|$)/i.test(text);
    const domain = /^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?::\d+)?(?:[/?#]|$)/iu.test(text);
    if (!explicit && !(local || domain)) return { query: text };
    try {
      const url = new URL(explicit ? text : `${local ? 'http' : 'https'}://${text}`);
      return { url };
    } catch (_) {
      return { invalid: true };
    }
  }

  const duckSearchUrl = query => `https://duckduckgo.com/?q=${encodeURIComponent(query)}&ia=web`;

  function createTab(tab, activate = true) {
    const created = { id: crypto.randomUUID(), icon: '◎', history: [], historyIndex: -1, ...tab };
    tabs.push(created);
    if (activate) activeTabId = created.id;
    renderTabs();
    if (activate) renderActiveTab();
    return created;
  }

  function closeTab(id, event) {
    event?.stopPropagation();
    if (tabs.length === 1) return navigateRoute('home');
    const index = tabs.findIndex(tab => tab.id === id);
    tabs = tabs.filter(tab => tab.id !== id);
    if (activeTabId === id) activeTabId = tabs[Math.max(0, index - 1)].id;
    renderActiveTab();
  }

  function renderTabs() {
    $('#tabList').innerHTML = tabs.map(tab => `<div role="tab" aria-selected="${tab.id === activeTabId}" aria-label="${escapeHtml(tab.title)}" title="${escapeHtml(tab.title)}" tabindex="0" class="tab-item ${tab.id === activeTabId ? 'active' : ''}" data-tab-id="${tab.id}"><span class="tab-icon">${tabIcon(tab)}</span><span>${escapeHtml(tab.title)}</span><button type="button" class="tab-close" data-close-tab="${tab.id}" aria-label="Close tab" title="Close tab"><svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button></div>`).join('');
  }

  function tabIcon(tab) {
    if (tab.type === 'search') return '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>';
    if (tab.route === 'home') return '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"></path><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg>';
    if (tab.route === 'games') return '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="6" x2="10" y1="11" y2="11"></line><line x1="8" x2="8" y1="9" y2="13"></line><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.4-1.4A2 2 0 0 1 9.8 16h4.4a2 2 0 0 1 1.4.6L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.5-.6-6.6-.7-7.3A4 4 0 0 0 17.32 5z"></path></svg>';
    return escapeHtml(tab.icon || '◎');
  }

  function setPage(name) {
    $$('.page').forEach(page => page.classList.toggle('active', page.dataset.page === name));
    $$('.side-nav button').forEach(button => button.classList.toggle('active', button.dataset.route === name));
    $('#webSurface').classList.remove('active');
    if (name === 'games' && !$('#gamesGrid').children.length) renderGames();
  }

  function renderActiveTab() {
    const tab = activeTab();
    renderTabs();
    $('#omnibox').value = tab.type === 'web' ? displayAddress(tab.url) :
      tab.type === 'search' ? displayAddress(duckSearchUrl(tab.query)) : '';
    syncSearchButtons();
    $('#focusTitle').textContent = tab.title;
    if (tab.type === 'route') {
      setPage(tab.route);
      history.replaceState(null, '', `#${tab.route}`);
    } else if (tab.type === 'search') {
      setPage('search');
      renderSearch(tab.query);
      history.replaceState(null, '', '#search');
    } else {
      $$('.page').forEach(page => page.classList.remove('active'));
      $('#webSurface').classList.add('active');
      loadFrame(tab.url, false);
      history.replaceState(null, '', '#browser');
    }
  }

  function navigateRoute(route) {
    const tab = activeTab();
    const titles = { home: 'Home', games: 'Games', settings: 'Settings', coming: 'Coming Soon' };
    const icons = { home: '⌂', games: '⌘', settings: '⚙', coming: '＋' };
    if (tab.type === 'route') {
      Object.assign(tab, { route, title: titles[route], icon: icons[route] });
      renderActiveTab();
    } else {
      createTab({ title: titles[route], type: 'route', route, icon: icons[route] });
    }
    document.body.classList.remove('mobile-sidebar-open');
  }

  function navigateWeb(input, options = {}) {
    const { url: address, query, invalid } = resolveInput(input);
    if (invalid) return showToast('Enter a valid web address');
    if (query) return navigateSearch(query, options);
    if (!address) return;
    if (['duckduckgo.com', 'www.duckduckgo.com', 'html.duckduckgo.com', 'lite.duckduckgo.com'].includes(address.hostname)) {
      const duckQuery = address.searchParams.get('q')?.trim();
      if (duckQuery) return navigateSearch(duckQuery, options);
    }
    if (!options.focus) {
      window.open(address.href, '_blank', 'noopener,noreferrer');
      return;
    }
    const url = address.href;
    let tab;
    if (options.newTab || activeTab().type !== 'web') tab = createTab({ title: options.title || hostTitle(url), type: 'web', url }, false);
    else tab = activeTab();
    tab.title = options.title || hostTitle(url);
    tab.url = url;
    if (!options.fromHistory) {
      tab.history = tab.history.slice(0, tab.historyIndex + 1);
      tab.history.push(url);
      tab.historyIndex = tab.history.length - 1;
    }
    activeTabId = tab.id;
    renderActiveTab();
    if (options.focus) enterFocusMode();
  }

  function navigateSearch(query, options = {}) {
    if (!query) return;
    let tab;
    if (options.newTab || !['search'].includes(activeTab().type)) tab = createTab({ title: `Search: ${query}`, type: 'search', query, icon: '⌕' }, false);
    else tab = activeTab();
    Object.assign(tab, { title: `Search: ${query}`, type: 'search', query });
    activeTabId = tab.id;
    renderActiveTab();
  }

  function flattenTopics(topics, output = []) {
    for (const topic of topics || []) {
      if (topic.Topics) flattenTopics(topic.Topics, output);
      else if (topic.Text) output.push(topic);
      if (output.length >= 8) break;
    }
    return output;
  }

  async function renderSearch(query) {
    const requestId = ++searchRequest;
    $('#searchHeading').textContent = query;
    $('#fullDuckSearch').href = duckSearchUrl(query);
    $('#searchStatus').classList.add('show');
    $('#searchResults').innerHTML = '';
    try {
      const endpoint = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&no_redirect=1`;
      const response = await fetch(endpoint, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(6000)
      });
      if (!response.ok) throw new Error(`DuckDuckGo returned ${response.status}`);
      const data = await response.json();
      if (requestId !== searchRequest) return;
      const topics = flattenTopics(data.RelatedTopics);
      const cards = [];
      if (data.AbstractText) cards.push(`<article class="answer-card"><small>INSTANT ANSWER${data.AbstractSource ? ` · ${escapeHtml(data.AbstractSource)}` : ''}</small><h2>${escapeHtml(data.Heading || query)}</h2><p>${escapeHtml(data.AbstractText)}</p>${data.AbstractURL ? `<a href="${escapeHtml(data.AbstractURL)}" target="_blank" rel="noopener noreferrer">VIEW SOURCE ↗</a>` : ''}</article>`);
      topics.forEach(topic => cards.push(`<button class="topic-card" data-topic-url="${escapeHtml(topic.FirstURL || '')}"><small>RELATED TOPIC</small><b>${escapeHtml(topic.Text.split(' - ')[0])}</b><p>${escapeHtml(topic.Text)}</p></button>`));
      if (!cards.length) cards.push(`<div class="search-empty"><b>No instant answer found</b><span>Use the full DuckDuckGo search below for complete web results.</span></div>`);
      $('#searchResults').innerHTML = cards.join('');
    } catch (_) {
      if (requestId !== searchRequest) return;
      $('#searchResults').innerHTML = '<div class="search-empty"><b>Instant Answers are unavailable</b><span>You can still open full web results on DuckDuckGo.</span></div>';
    } finally {
      if (requestId === searchRequest) $('#searchStatus').classList.remove('show');
    }
  }

  function loadFrame(url, force = true) {
    const frameUrl = url;
    const frame = $('#webFrame');
    $('#loadingAddress').textContent = url;
    $('#webLoading').classList.add('show');
    $('#frameWarning').classList.remove('show');
    clearTimeout(loadingTimer); clearTimeout(warningTimer);
    if (force || frame.dataset.loadedUrl !== frameUrl) {
      frame.dataset.loadedUrl = frameUrl;
      frame.src = frameUrl;
    }
    loadingTimer = setTimeout(() => $('#webLoading').classList.remove('show'), 2500);
    warningTimer = setTimeout(() => $('#frameWarning').classList.add('show'), 7000);
  }

  function enterFocusMode() {
    if (activeTab().type !== 'web') return showToast('Open a website or game first');
    document.body.classList.add('focus-mode');
    $('#focusTitle').textContent = activeTab().title;
  }

  function exitFocusMode() {
    document.body.classList.remove('focus-mode');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  function launchGame(game) {
    navigateWeb(`https://unpkg.com/classroomduck@1.1.22/index.html#/class/${encodeURIComponent(game.slug)}`, { title: game.name, newTab: true, focus: true });
  }

  function filteredGames() {
    const query = $('#gameSearch').value.trim().toLowerCase();
    return games.map((game, index) => ({ ...game, index })).filter(game => !query || game.name.toLowerCase().includes(query) || game.slug.toLowerCase().includes(query));
  }

  function renderGames(reset = false) {
    if (reset) visibleGames = 48;
    const list = filteredGames();
    $('#gameTotal').textContent = list.length;
    $('#gamesGrid').innerHTML = list.slice(0, visibleGames).map(game => `<button class="game-card" data-game="${game.index}" title="Launch ${escapeHtml(game.name)}"><img src="${escapeHtml(game.image)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="game-copy"><span><small>LAUNCH IN RIG</small><b>${escapeHtml(game.name)}</b></span><i>↗</i></span></button>`).join('');
    $('#gamesEmpty').classList.toggle('show', !list.length);
    $('#loadMore').style.display = list.length > visibleGames ? 'block' : 'none';
  }

  function goHistory(delta) {
    const tab = activeTab();
    if (tab.type !== 'web') return;
    const next = tab.historyIndex + delta;
    if (next < 0 || next >= tab.history.length) return;
    tab.historyIndex = next;
    tab.url = tab.history[next];
    renderActiveTab();
  }

  function bind() {
    $('#tabList').addEventListener('click', event => {
      const close = event.target.closest('[data-close-tab]');
      if (close) return closeTab(close.dataset.closeTab, event);
      const item = event.target.closest('[data-tab-id]');
      if (item) { activeTabId = item.dataset.tabId; renderActiveTab(); }
    });
    $('#tabList').addEventListener('keydown', event => {
      if (!['Enter', ' '].includes(event.key)) return;
      const item = event.target.closest('[data-tab-id]');
      if (item) { event.preventDefault(); activeTabId = item.dataset.tabId; renderActiveTab(); }
    });
    $$('[data-route]').forEach(button => button.addEventListener('click', () => navigateRoute(button.dataset.route)));
    $$('[data-shortcut]').forEach(button => button.addEventListener('click', () => navigateWeb(button.dataset.shortcut, { newTab: true, title: button.ariaLabel || hostTitle(button.dataset.shortcut) })));
    $('#newTabButton').addEventListener('click', () => createTab({ title: 'Home', type: 'route', route: 'home', icon: '⌂' }));
    $('#newTabShortcut').addEventListener('click', () => createTab({ title: 'Home', type: 'route', route: 'home', icon: '⌂' }));
    $('#omniboxForm').addEventListener('submit', event => { event.preventDefault(); navigateWeb($('#omnibox').value); });
    $('#homeSearchForm').addEventListener('submit', event => { event.preventDefault(); navigateWeb($('#homeSearch').value, { newTab: true }); });
    $('#omnibox').addEventListener('input', syncSearchButtons);
    $('#homeSearch').addEventListener('input', syncSearchButtons);
    $('#goBack').addEventListener('click', () => goHistory(-1));
    $('#goForward').addEventListener('click', () => goHistory(1));
    $('#reloadPage').addEventListener('click', () => activeTab().type === 'web' && loadFrame(activeTab().url, true));
    $('#openExternal').addEventListener('click', () => activeTab().type === 'web' && window.open(activeTab().url, '_blank', 'noopener,noreferrer'));
    $('#warningExternal').addEventListener('click', () => activeTab().type === 'web' && window.open(activeTab().url, '_blank', 'noopener,noreferrer'));
    $('#focusButton').addEventListener('click', enterFocusMode);
    $('#exitFocus').addEventListener('click', exitFocusMode);
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && document.body.classList.contains('focus-mode')) exitFocusMode(); });
    document.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        $('#omnibox').focus();
        $('#omnibox').select();
      }
    });
    $('#webFrame').addEventListener('load', () => {
      clearTimeout(loadingTimer);
      $('#webLoading').classList.remove('show');
    });
    $('#gameSearch').addEventListener('input', () => renderGames(true));
    $('#gamesGrid').addEventListener('click', event => { const card = event.target.closest('[data-game]'); if (card) launchGame(games[Number(card.dataset.game)]); });
    $('#loadMore').addEventListener('click', () => { visibleGames += 48; renderGames(); });
    $('#randomGame').addEventListener('click', () => launchGame(games[Math.floor(Math.random() * games.length)]));
    $('#searchResults').addEventListener('click', event => {
      const topic = event.target.closest('[data-topic-url]');
      if (topic?.dataset.topicUrl) window.open(topic.dataset.topicUrl, '_blank', 'noopener,noreferrer');
    });
    $$('#backgroundGrid button').forEach(button => button.addEventListener('click', () => { settings.background = button.dataset.background; settings.customBackground = ''; saveSettings(); }));
    $('#backgroundForm').addEventListener('submit', event => {
      event.preventDefault();
      const url = $('#backgroundUrl').value.trim();
      if (!/^https?:\/\//i.test(url)) return showToast('Enter a full https:// image URL');
      settings.customBackground = url; saveSettings(); showToast('Background applied');
    });
    $('#reduceMotion').addEventListener('change', event => { settings.reduceMotion = event.target.checked; saveSettings(); });
    $('#resetSettings').addEventListener('click', () => { settings = { ...defaults }; saveSettings(); showToast('Settings reset'); });
    $('#collapseSidebar').addEventListener('click', () => document.body.classList.add('sidebar-hidden'));
    $('#toggleSidebar').addEventListener('click', () => innerWidth <= 600 ? document.body.classList.toggle('mobile-sidebar-open') : document.body.classList.toggle('sidebar-hidden'));
  }

  $('#mathosPuzzle').addEventListener('submit', event => {
    event.preventDefault();
    const answer = Number($('#mathosAnswer').value);
    $('#mathosFeedback').textContent = answer === 32
      ? 'Correct. Each number doubles.'
      : 'Try again. Look at how each number changes.';
  });

  applySettings(); bind(); renderTabs(); syncSearchButtons();
  const params = new URLSearchParams(location.search);
  const sharedQuery = params.get('q')?.trim();
  const sharedGame = params.get('game')?.trim();
  if (sharedQuery) {
    Object.assign(tabs[0], { type: 'search', query: sharedQuery, title: `Search: ${sharedQuery}`, icon: '⌕' });
  } else if (sharedGame) {
    const game = games.find(item => item.slug === sharedGame);
    const gameUrl = `https://unpkg.com/classroomduck@1.1.22/index.html#/class/${encodeURIComponent(sharedGame)}`;
    Object.assign(tabs[0], { type: 'web', url: gameUrl, title: game?.name || sharedGame, icon: '◎', history: [gameUrl], historyIndex: 0 });
  } else {
    const route = ['home', 'games', 'settings', 'coming'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
    Object.assign(tabs[0], { route, title: route === 'coming' ? 'Coming Soon' : route[0].toUpperCase() + route.slice(1) });
  }
  renderActiveTab();
  setTimeout(() => {
    $('#app').classList.add('ready');
    $('#startup').classList.add('done');
    if (activeTab().type === 'route' && activeTab().route === 'home') {
      $('#mathosWelcome').showModal();
    }
  }, settings.reduceMotion ? 100 : 1050);
})();

(() => {
  const state = {
    sessions: [],
    sessionCache: new Map(),
    day: 'all',
    handler: 'all',
    query: '',
    currentSlug: null,
  };

  const els = {
    directoryView: document.getElementById('directory-view'),
    readerView: document.getElementById('reader-view'),
    sessionList: document.getElementById('session-list'),
    sessionCount: document.getElementById('session-count'),
    dayFilters: document.getElementById('day-filters'),
    handlerFilter: document.getElementById('handler-filter'),
    searchInput: document.getElementById('search-input'),
    readerContent: document.getElementById('reader-content'),
    tocNav: document.getElementById('toc-nav'),
    tocDetails: document.getElementById('toc-details'),
    scrollTopBtn: document.getElementById('scroll-top-btn'),
    watchBtn: document.getElementById('watch-youtube-btn'),
    copyLinkBtn: document.getElementById('copy-link-btn'),
    printBtn: document.getElementById('print-btn'),
    backLink: document.getElementById('back-to-directory'),
    brandHome: document.getElementById('brand-home'),
    themeToggle: document.getElementById('theme-toggle'),
  };

  function initTheme() {
    const saved = localStorage.getItem('mlrnotes_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('mlrnotes_theme', next);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInline(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>');
  }

  function tsToSeconds(ts) {
    if (!ts) return 0;
    const parts = String(ts).trim().split(':').map(Number);
    if (parts.some((n) => Number.isNaN(n))) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] || 0;
  }

  function ytLink(videoId, ts) {
    if (!videoId) return '#';
    const secs = tsToSeconds(ts);
    return secs > 0
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${secs}s`
      : `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  function renderFilters() {
    const days = ['all', ...new Set(state.sessions.map((s) => s.day).filter(Boolean))];
    els.dayFilters.innerHTML = days
      .map((d) => {
        const label = d === 'all' ? 'All Days' : d;
        const active = state.day === d ? ' active' : '';
        return `<button type="button" class="pill${active}" data-day="${esc(d)}">${esc(label)}</button>`;
      })
      .join('');

    const handlers = [...new Set(state.sessions.map((s) => s.handler).filter(Boolean))].sort();
    const curHandler = state.handler;
    els.handlerFilter.innerHTML =
      '<option value="all">All Session Handlers</option>' +
      handlers.map((h) => `<option value="${esc(h)}">${esc(h)}</option>`).join('');
    if (handlers.includes(curHandler)) {
      els.handlerFilter.value = curHandler;
    }
  }

  function filteredSessions() {
    const q = state.query.trim().toLowerCase();
    return state.sessions.filter((s) => {
      if (state.day !== 'all' && s.day !== state.day) return false;
      if (state.handler !== 'all' && s.handler !== state.handler) return false;
      if (!q) return true;
      const hay = [
        s.title,
        s.day,
        s.sessionLabel,
        s.handler,
        s.themeText,
        s.summary,
        ...(s.scriptures || []),
        ...(s.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  function renderDirectory() {
    const items = filteredSessions();
    const total = state.sessions.length;
    els.sessionCount.textContent =
      items.length === total
        ? `${total} session${total === 1 ? '' : 's'} archived`
        : `Showing ${items.length} of ${total} session${total === 1 ? '' : 's'}`;

    if (!items.length) {
      els.sessionList.innerHTML = `
        <div class="empty-state">
          <p>No sessions match your current filter.</p>
        </div>
      `;
      return;
    }

    els.sessionList.innerHTML = items
      .map((s) => {
        const tags = (s.tags || []).slice(0, 4).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
        const timeRange = s.timeframe ? `${s.timeframe}` : '';
        return `
          <a class="session-card" href="/?session=${encodeURIComponent(s.slug)}" data-slug="${esc(s.slug)}">
            <div class="card-top">
              <span class="card-day">${esc(s.day)} · ${esc(s.sessionLabel || 'Session')}</span>
              <span class="card-time">${esc(s.date || '')}${timeRange ? ` · ${esc(timeRange)}` : ''}</span>
            </div>
            <h2 class="card-title">${esc(s.title)}</h2>
            <div class="card-handler">
              <span>Session Handler:</span>
              <strong>${esc(s.handler)}</strong>
              ${s.themeText ? `<span>· ${esc(s.themeText)}</span>` : ''}
            </div>
            <p class="card-summary">${esc(s.summary)}</p>
            <div class="card-footer">
              <div class="tag-list">${tags}</div>
              <span class="card-cta">Read notes →</span>
            </div>
          </a>
        `;
      })
      .join('');
  }

  function syncTocForViewport() {
    if (!els.tocDetails) return;
    if (window.innerWidth <= 840) {
      els.tocDetails.removeAttribute('open');
    } else {
      els.tocDetails.setAttribute('open', '');
    }
  }

  async function fetchSessionData(slug) {
    if (state.sessionCache.has(slug)) {
      return state.sessionCache.get(slug);
    }
    const promise = fetch(`/data/sessions/${encodeURIComponent(slug)}.json`)
      .then((resp) => {
        if (!resp.ok) throw new Error('Session notes not found');
        return resp.json();
      })
      .catch((err) => {
        state.sessionCache.delete(slug);
        throw err;
      });
    state.sessionCache.set(slug, promise);
    return promise;
  }

  function prefetchSession(slug) {
    if (!slug || state.sessionCache.has(slug)) return;
    fetchSessionData(slug).catch(() => {});
  }

  async function openSession(slug, push = true) {
    state.currentSlug = slug;
    if (push) {
      const url = `/?session=${encodeURIComponent(slug)}`;
      window.history.pushState({ slug }, '', url);
    }

    els.directoryView.classList.add('hidden');
    els.readerView.classList.remove('hidden');
    syncTocForViewport();
    if (!state.sessionCache.has(slug)) {
      els.readerContent.innerHTML = '<p style="color:var(--ink-muted)">Loading study notes…</p>';
      els.tocNav.innerHTML = '';
    }
    window.scrollTo({ top: 0, behavior: 'instant' });

    try {
      const data = await fetchSessionData(slug);
      if (state.currentSlug === slug) {
        renderSessionNotes(data);
      }
    } catch (err) {
      els.readerContent.innerHTML = `
        <div class="empty-state">
          <p>Could not load notes for this session.</p>
        </div>
      `;
    }
  }

  function renderSessionNotes(s) {
    document.title = `${s.title} — MLRNOTES`;

    if (s.youtubeId) {
      els.watchBtn.href = ytLink(s.youtubeId, s.startTime || '');
      els.watchBtn.classList.remove('hidden');
    } else {
      els.watchBtn.classList.add('hidden');
    }

    const tocItems = [];
    const sectionsHtml = (s.sections || [])
      .map((sec, idx) => {
        const id = `sec-${idx + 1}-${slugify(sec.title)}`;
        tocItems.push({ id, label: sec.title });

        const tsBadge =
          sec.startTime && s.youtubeId
            ? `<a class="ts-chip" href="${ytLink(s.youtubeId, sec.startTime)}" target="_blank" rel="noopener noreferrer" title="Jump to ${esc(sec.startTime)} on YouTube">▶ ${esc(sec.startTime)}${sec.endTime ? ` – ${esc(sec.endTime)}` : ''}</a>`
            : '';

        const introBullets = (sec.bullets || []).length
          ? `<ul class="note-list">${sec.bullets.map((b) => `<li>${formatInline(b)}</li>`).join('')}</ul>`
          : '';

        const subpointsHtml = (sec.subpoints || [])
          .map((sp) => {
            const spTs =
              sp.time && s.youtubeId
                ? `<a class="ts-chip" href="${ytLink(s.youtubeId, sp.time)}" target="_blank" rel="noopener noreferrer">▶ ${esc(sp.time)}</a>`
                : '';
            const spBullets = (sp.bullets || []).length
              ? `<ul class="note-list">${sp.bullets.map((b) => `<li>${formatInline(b)}</li>`).join('')}</ul>`
              : '';
            const spQuotes = (sp.quotes || [])
              .map((q) => `<blockquote class="note-quote">“${formatInline(q)}”</blockquote>`)
              .join('');
            return `
              <div class="subpoint">
                <h3 class="subpoint-title"><span>${esc(sp.title)}</span>${spTs}</h3>
                ${spBullets}
                ${spQuotes}
              </div>
            `;
          })
          .join('');

        const quotesHtml = (sec.quotes || [])
          .map((q) => `<blockquote class="note-quote">“${formatInline(q)}”</blockquote>`)
          .join('');

        return `
          <section class="note-section" id="${esc(id)}">
            <div class="section-header">
              <h2 class="section-title">${esc(sec.title)}</h2>
              ${tsBadge}
            </div>
            ${introBullets}
            ${subpointsHtml}
            ${quotesHtml}
          </section>
        `;
      })
      .join('');

    let scripturesHtml = '';
    if ((s.scriptures || []).length) {
      tocItems.push({ id: 'scriptures-cited', label: 'Scriptures Cited' });
      scripturesHtml = `
        <section class="note-section" id="scriptures-cited">
          <div class="section-header">
            <h2 class="section-title">Scriptures Cited</h2>
          </div>
          <div class="scripture-table-wrap">
            <table class="scripture-table">
              <thead>
                <tr>
                  <th>Scripture</th>
                  <th>Time</th>
                  <th>Application</th>
                </tr>
              </thead>
              <tbody>
                ${s.scriptures
                  .map((sc) => {
                    const link =
                      sc.time && s.youtubeId
                        ? `<a class="ts-chip" href="${ytLink(s.youtubeId, sc.time)}" target="_blank" rel="noopener noreferrer">${esc(sc.time)}</a>`
                        : esc(sc.time || '—');
                    return `
                      <tr>
                        <td class="scripture-ref">${esc(sc.ref)}</td>
                        <td class="scripture-time">${link}</td>
                        <td class="scripture-note">${formatInline(sc.note)}</td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    }

    let reflectionsHtml = '';
    if ((s.reflections || []).length) {
      tocItems.push({ id: 'reflection-points', label: 'Reflection & Action' });
      reflectionsHtml = `
        <section class="note-section" id="reflection-points">
          <div class="section-header">
            <h2 class="section-title">Personal Reflection &amp; Action Points</h2>
          </div>
          <ol class="reflection-list">
            ${s.reflections.map((r) => `<li>${formatInline(r)}</li>`).join('')}
          </ol>
        </section>
      `;
    }

    els.tocNav.innerHTML = tocItems
      .map((item) => `<a class="toc-link" href="#${esc(item.id)}">${esc(item.label)}</a>`)
      .join('');

    els.readerContent.innerHTML = `
      <header class="note-header">
        <p class="note-eyebrow">${esc(s.day)} · ${esc(s.sessionLabel || 'Session')}</p>
        <h1 class="note-title">${esc(s.title)}</h1>
        <div class="note-meta-grid">
          <span class="note-meta-item">Session Handler: <strong>${esc(s.handler)}</strong></span>
          ${s.themeText ? `<span class="note-meta-item">Theme Text: <strong>${esc(s.themeText)}</strong></span>` : ''}
          ${s.date ? `<span class="note-meta-item">Date: <strong>${esc(s.date)}</strong></span>` : ''}
          ${s.timeframe ? `<span class="note-meta-item">Timeframe: <strong>${esc(s.timeframe)}</strong></span>` : ''}
        </div>
      </header>

      ${
        s.overview
          ? `<div class="overview-box"><h2>Session Overview</h2><p>${formatInline(s.overview)}</p></div>`
          : ''
      }

      ${sectionsHtml}
      ${scripturesHtml}
      ${reflectionsHtml}
    `;
  }

  function showDirectory(push = true) {
    state.currentSlug = null;
    document.title = 'MLRNOTES — MLR 2026 Session Notes Directory';
    if (push) {
      window.history.pushState({}, '', '/');
    }
    els.readerView.classList.add('hidden');
    els.directoryView.classList.remove('hidden');
  }

  function routeFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('session');
    if (slug) {
      openSession(slug, false);
    } else {
      showDirectory(false);
    }
  }

  function bindEvents() {
    els.themeToggle.addEventListener('click', toggleTheme);

    els.dayFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-day]');
      if (!btn) return;
      state.day = btn.dataset.day;
      renderFilters();
      renderDirectory();
    });

    els.handlerFilter.addEventListener('change', (e) => {
      state.handler = e.target.value;
      renderDirectory();
    });

    els.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderDirectory();
    });

    els.sessionList.addEventListener('click', (e) => {
      const card = e.target.closest('a.session-card');
      if (!card || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      openSession(card.dataset.slug, true);
    });

    const onPrefetch = (e) => {
      const card = e.target.closest('a.session-card');
      if (card && card.dataset.slug) prefetchSession(card.dataset.slug);
    };
    els.sessionList.addEventListener('pointerenter', onPrefetch, true);
    els.sessionList.addEventListener('touchstart', onPrefetch, { passive: true });

    els.backLink.addEventListener('click', (e) => {
      e.preventDefault();
      showDirectory(true);
    });

    els.brandHome.addEventListener('click', (e) => {
      e.preventDefault();
      showDirectory(true);
    });

    els.copyLinkBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        const orig = els.copyLinkBtn.textContent;
        els.copyLinkBtn.textContent = 'Copied ✓';
        setTimeout(() => (els.copyLinkBtn.textContent = orig), 1600);
      } catch (_) {}
    });

    els.printBtn.addEventListener('click', () => window.print());

    els.tocNav.addEventListener('click', (e) => {
      if (e.target.closest('a.toc-link') && window.innerWidth <= 840 && els.tocDetails) {
        els.tocDetails.removeAttribute('open');
      }
    });

    if (els.scrollTopBtn) {
      els.scrollTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
      window.addEventListener(
        'scroll',
        () => {
          const show = Boolean(state.currentSlug) && window.scrollY > 360;
          els.scrollTopBtn.classList.toggle('hidden', !show);
        },
        { passive: true }
      );
    }

    window.addEventListener('popstate', routeFromUrl);

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && document.activeElement !== els.searchInput && !state.currentSlug) {
        e.preventDefault();
        els.searchInput.focus();
      } else if (e.key === 'Escape' && state.currentSlug) {
        showDirectory(true);
      }
    });
  }

  async function init() {
    initTheme();
    bindEvents();

    const preloaded = window.__MLR_INDEX__;
    if (preloaded && Array.isArray(preloaded.sessions)) {
      state.sessions = preloaded.sessions;
      renderFilters();
      renderDirectory();
      routeFromUrl();
      // Warm the first session in the background for instant tap
      if (!state.currentSlug && state.sessions[0]) {
        prefetchSession(state.sessions[0].slug);
      }
      return;
    }

    try {
      const resp = await fetch('/data/index.json');
      const data = await resp.json();
      state.sessions = Array.isArray(data.sessions) ? data.sessions : [];
      renderFilters();
      renderDirectory();
      routeFromUrl();
    } catch (err) {
      els.sessionCount.textContent = 'Unable to load sessions';
      els.sessionList.innerHTML = '<div class="empty-state"><p>Failed to load the session index.</p></div>';
    }
  }

  init();
})();

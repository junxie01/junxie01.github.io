/**
 * Purpose: display and toggle a shared like count on individual posts.
 * Input: current path and a random, article-specific ID created on first like.
 * Output: #post-like state, count and local ID. No pageview requests.
 * Usage: deferred in post.html; local previews use browser-only storage.
 * Parameters: POST /likes; 8-second timeout; no automatic write retries.
 */
(function () {
  'use strict';
  const button = document.getElementById('post-like');
  if (!button) return;
  const count = document.getElementById('post-like-count');
  const path = window.location.pathname;
  const preview = window.location.origin !== 'https://www.seis-jun.xyz';
  const key = 'seisamuse-like-v1:' + path;
  let current = null;
  let busy = false;
  let refreshPending = false;

  async function requestState(id, liked) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('https://stats.seis-jun.xyz/likes', {
        method: 'POST', credentials: 'omit', cache: 'no-store',
        referrerPolicy: 'no-referrer', signal: controller.signal,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({path, like_id: id, liked}),
      });
      if (!response.ok) throw Error('Like service unavailable');
      const result = await response.json();
      if (result.path !== path || typeof result.liked !== 'boolean' ||
          !Number.isSafeInteger(result.likes) || result.likes < Number(result.liked)) {
        throw Error('Invalid like state');
      }
      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  async function update(liked = null) {
    if (busy) {
      if (liked === null) refreshPending = true;
      return;
    }
    busy = true;
    button.setAttribute('aria-busy', 'true');
    let canStore = true;
    try {
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(key));
        if (liked === true && !saved) {
          // Persist before writing so an ambiguous timeout can reuse the same token.
          saved = {id: preview ? 'preview' : crypto.randomUUID(), liked: false};
          localStorage.setItem(key, JSON.stringify(saved));
        }
      } catch {
        canStore = false;
        saved = null;
      }
      if (!saved) liked = null;
      let result;
      if (preview) {
        const active = liked ?? saved?.liked ?? false;
        result = {liked: active, likes: Number(active)};
      } else {
        result = await requestState(saved?.id ?? null, liked);
      }
      // Notify other tabs only after a change is confirmed. Reads never write back.
      if (liked !== null) {
        localStorage.setItem(key, JSON.stringify({id: saved.id, liked: result.liked}));
      }
      current = result.liked;
      count.textContent = result.likes.toLocaleString('en-US');
      count.hidden = result.likes === 0;
      button.setAttribute('aria-pressed', String(current));
      button.title = canStore ? (current ? '取消喜欢' : '喜欢') + (preview ? '（仅本机预览）' : '')
        : '本地存储不可用，只能查看喜欢数';
    } catch {
      // A timeout can follow a successful write. Re-read before the next change.
      current = null;
      count.textContent = '\u2013';
      count.hidden = false;
      button.removeAttribute('aria-pressed');
      button.title = '喜欢状态暂不可用，点击重试';
    } finally {
      button.disabled = !canStore && current !== null;
      button.setAttribute('aria-busy', 'false');
      busy = false;
      if (refreshPending) {
        refreshPending = false;
        update();
      }
    }
  }

  button.addEventListener('click', () => update(current === null ? null : !current));
  window.addEventListener('pageshow', event => { if (event.persisted) update(); });
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) update(); });
  return update();
})();

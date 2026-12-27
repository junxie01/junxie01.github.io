/**
 * Filter the rendered thought archive, preserving dates, links and images.
 * Input: thoughts.html; output: local matches and per-history-entry reading state.
 * Usage: defer after archive_jump_20261227.js. Space-separated terms all match.
 */
(() => {
  'use strict';
  const archive = document.querySelector('.thoughts-archive');
  const form = document.getElementById('thought-search');
  const input = form.querySelector('input');
  const total = document.getElementById('thought-total');
  const matches = document.getElementById('thought-matches');
  const groups = Array.from(archive.querySelectorAll('details'));
  const days = archive.querySelectorAll('.thought-date-group');
  const entries = Array.from(archive.querySelectorAll('.thought-item'), row => {
    const body = row.querySelector('.thought-content');
    return {row, body, text: body.textContent.toLowerCase()};
  });
  const openGroups = () => groups.filter(group => group.open).map(group => group.id);
  let unfiltered = null;

  // Mark text nodes only, even when a phrase spans a link or emphasis.
  function highlight(body, pattern) {
    const hits = Array.from(body.textContent.matchAll(pattern));
    const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    let offset = 0;
    for (const node of nodes) {
      const length = node.length;
      for (let i = hits.length - 1; i >= 0; i--) {
        const start = hits[i].index - offset;
        const end = start + hits[i][0].length;
        if (end <= 0 || start >= length) continue;
        const range = document.createRange();
        range.setStart(node, Math.max(0, start));
        range.setEnd(node, Math.min(length, end));
        const mark = document.createElement('mark');
        mark.className = 'thought-hit';
        range.surroundContents(mark);
      }
      offset += length;
    }
  }

  function filter() {
    const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const searching = terms.length > 0;
    if (!searching && !unfiltered) return;
    if (!unfiltered) unfiltered = openGroups();
    const escaped = terms.map(term => term.replace(/[.*+?^$()|[\]\\]/g, '\\$&'));
    const pattern = searching && new RegExp(escaped.join('|'), 'gi');

    let count = 0;
    for (const {row, body, text} of entries) {
      const marks = body.querySelectorAll('mark.thought-hit');
      for (const mark of marks) mark.replaceWith(mark.textContent);
      if (marks.length) body.normalize();
      row.hidden = !terms.every(term => text.includes(term));
      if (row.hidden) continue;
      count++;
      if (searching) highlight(body, pattern);
    }
    for (const day of days) day.hidden = !day.querySelector('.thought-item:not([hidden])');
    for (const group of groups) {
      const size = group.querySelectorAll('.thought-item:not([hidden])').length;
      group.hidden = size === 0;
      group.open = searching ? size > 0 : unfiltered.includes(group.id);
      group.querySelector('summary span').textContent = size + ' 条';
    }
    if (!searching) unfiltered = null;
    total.hidden = searching;
    matches.hidden = !searching;
    matches.textContent = count ? '找到 ' + count + ' 条如说。' : '未找到相关如说。';
    archive.dispatchEvent(new Event('archive-filtered'));
  }

  function remember() {
    const thoughts = {hash: location.hash, query: input.value, open: openGroups(), unfiltered, y: scrollY};
    history.replaceState({...history.state, thoughts}, '');
  }

  function restore() {
    const saved = history.state?.thoughts;
    if (saved && saved.hash === location.hash) {
      input.value = saved.query;
      filter();
      unfiltered = saved.unfiltered;
      for (const group of groups) group.open = saved.open.includes(group.id);
      requestAnimationFrame(() => window.scrollTo(0, saved.y));
      return;
    }
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); }
    catch { return; }
    const target = document.getElementById(id);
    if (!target || !archive.contains(target)) return;
    if (target.closest('[hidden]')) {
      input.value = '';
      filter();
    }
    for (let group = target.closest('details'); group; group = group.parentElement.closest('details')) {
      group.open = true;
    }
    requestAnimationFrame(() => target.scrollIntoView({block: 'start'}));
  }

  form.hidden = false;
  form.addEventListener('submit', event => {
    event.preventDefault();
    input.blur();
  });
  input.addEventListener('input', event => { if (!event.isComposing) filter(); });
  input.addEventListener('compositionend', filter);
  document.addEventListener('click', event => {
    if (event.target.closest('a[href]') && !event.defaultPrevented) remember();
  });
  archive.addEventListener('change', event => {
    if (event.target.matches('.archive-jump')) remember();
  }, true);
  window.addEventListener('hashchange', restore);
  restore();
})();

/**
 * Purpose: locate the chosen search passage in a rendered article.
 * Input: #hit=...&before=...&after=... and text under .post-content.
 * Output: center the hit and highlight it for three seconds.
 * Usage: post.html loads this script only on search fragment navigation.
 * Parameters: before and after are short excerpts used to distinguish repeats.
 */
(function () {
  'use strict';

  function findPassage(text, params) {
    const hit = params.get('hit');
    if (!hit || !hit.trim()) return null;
    // Mirror search's separator-insensitive matching, retaining original DOM offsets.
    const compact = value => value.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      .replace(/…/g, '...').replace(/[\s_/–—-]/g, '');
    const key = compact(hit);
    if (!key) {
      const start = text.indexOf(hit);
      return start < 0 ? null : {start, end: start + hit.length};
    }
    const before = compact(params.get('before') || '').slice(-16);
    const after = compact(params.get('after') || '').slice(0, 16);
    const offsets = [];
    let body = '';
    for (let i = 0; i < text.length; i++) {
      const part = compact(text[i]);
      body += part;
      for (let j = 0; j < part.length; j++) offsets.push(i);
    }
    let best = null;
    let bestScore = -1;
    for (let at = body.indexOf(key); at !== -1; at = body.indexOf(key, at + 1)) {
      const start = offsets[at];
      const end = offsets[at + key.length - 1] + 1;
      let score = text.slice(start, end).toLowerCase() === hit.toLowerCase() ? 1 : 0;
      for (let i = 1; i <= before.length && body[at - i] === before[before.length - i]; i++) score++;
      for (let i = 0; i < after.length && body[at + key.length + i] === after[i]; i++) score++;
      if (score > bestScore) {
        best = {start, end};
        bestScore = score;
      }
      if (score === before.length + after.length + 1) break;
    }
    return best;
  }

  function markPassage(root, params) {
    // Treat each rendered formula as one unit, searchable by its original TeX.
    const formulas = new Map();
    for (const item of window.MathJax?.startup?.document?.math || []) {
      if (item.typesetRoot) {
        formulas.set(item.typesetRoot, (item.start?.delim || '') + item.math + (item.end?.delim || ''));
      }
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    const nodes = [];
    let text = '';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = node.nodeType === Node.TEXT_NODE ? node.data : formulas.get(node);
      if (!value || node.parentElement.closest(
        'script,style,noscript,pre,textarea,svg,mjx-container,.mermaid,[hidden],[aria-hidden="true"]'
      )) continue;
      nodes.push({node, offset: text.length, length: value.length});
      text += value;
    }
    const hit = findPassage(text, params);
    if (!hit) return [];
    // A match can span links, emphasis and table cells. Preserve each element.
    const marks = [];
    for (const {node, offset, length} of nodes) {
      if (offset >= hit.end) break;
      if (offset + length <= hit.start) continue;
      if (formulas.has(node)) {
        node.classList.add('search-hit');
        marks.push(node);
        continue;
      }
      const range = document.createRange();
      range.setStart(node, Math.max(0, hit.start - offset));
      range.setEnd(node, Math.min(node.length, hit.end - offset));
      const mark = document.createElement('mark');
      mark.className = 'search-hit';
      range.surroundContents(mark);
      marks.push(mark);
    }
    return marks;
  }

  const root = document.querySelector('.post-content');
  if (!root) return;
  let clear = () => {};
  function jump() {
    clear();
    if (!location.hash.startsWith('#hit=')) return;
    const marks = markPassage(root, new URLSearchParams(location.hash.slice(1)));
    if (!marks.length) return;
    const target = marks[0];
    const center = () => target.scrollIntoView({block: 'center', inline: 'nearest'});
    center();
    // Recenter after late image/layout changes, until the reader takes over.
    const observer = window.ResizeObserver && new ResizeObserver(center);
    const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    function stopTracking() {
      if (observer) observer.disconnect();
      for (const event of events) window.removeEventListener(event, stopTracking);
    }
    if (observer) {
      observer.observe(root);
      for (const event of events) window.addEventListener(event, stopTracking, {passive: true});
    }
    const timer = setTimeout(() => clear(), 3000);
    clear = () => {
      clearTimeout(timer);
      stopTracking();
      for (const mark of marks) {
        if (mark.localName !== 'mark') {
          mark.classList.remove('search-hit');
          continue;
        }
        const parent = mark.parentNode;
        mark.replaceWith(...mark.childNodes);
        if (parent) parent.normalize();
      }
      clear = () => {};
    };
  }
  async function start() {
    // Never split raw TeX with <mark> while the async math script is loading.
    if (window.MathJax) {
      if (!window.MathJax.startup && document.readyState !== 'complete') {
        await new Promise(resolve => window.addEventListener('load', resolve, {once: true}));
      }
      try { await window.MathJax.startup?.promise; }
      catch { /* MathJax failed. Search the remaining plain text. */ }
    }
    window.addEventListener('hashchange', jump);
    window.addEventListener('pagehide', () => clear());
    jump();
  }
  start();
})();

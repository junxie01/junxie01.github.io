/**
 * Enhance article and thought images and marked code samples, without changing the feed.
 * Input: .post-content or .thoughts-archive; output: an on-demand viewer and copy controls.
 * Usage: deferred by post.html and thoughts.html. Pinch from fitted size up to 5x.
 */
(() => {
  'use strict';
  const article = document.querySelector('.post-content, .thoughts-archive');
  if (!article) return;

  /* Lucide 0.468.0: Copy, Check, X (ISC).
   * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part
   * of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
   * Permission to use, copy, modify, and/or distribute this software for any
   * purpose with or without fee is hereby granted, provided that the above
   * copyright notice and this permission notice appear in all copies.
   * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
   * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
   * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
   * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
   * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
   * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
   * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
   */
  const icons = {
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>' +
      '<path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };

  function label(button, text, icon) {
    button.title = text;
    button.setAttribute('aria-label', text);
    button.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" ' +
      'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
      'stroke-linejoin="round">' + icons[icon] + '</svg>';
  }

  article.querySelectorAll('pre > code[data-copy-code]').forEach(code => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-code';
    label(button, '复制代码', 'copy');
    let reset;
    button.addEventListener('click', async () => {
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(code.textContent.replace(/\n$/, ''));
        button.dataset.result = 'copied';
        label(button, '已复制', 'check');
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.dataset.result = 'selected';
        label(button, '已选中，请手动复制', 'copy');
      }
      reset = setTimeout(() => {
        delete button.dataset.result;
        label(button, '复制代码', 'copy');
      }, 2000);
    });
    code.parentElement.classList.add('copyable');
    code.after(button);
  });

  if (!window.HTMLDialogElement?.prototype.showModal) return;

  function view(source) {
    const dialog = document.createElement('dialog');
    dialog.className = 'post-viewer';
    dialog.setAttribute('aria-label', source.alt || '查看大图');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'post-viewer-close';
    label(close, '关闭大图', 'x');
    const image = new Image();
    image.alt = source.alt;
    image.draggable = false;
    dialog.append(image, close);
    document.body.append(dialog);

    let fitted, scale;
    function fit() {
      fitted = Math.min(dialog.clientWidth, dialog.clientHeight * source.naturalWidth / source.naturalHeight);
      scale = 1;
      image.style.width = fitted + 'px';
      image.classList.remove('is-zoomed');
    }

    // Keep the same point in the photo under the pointer or pinch midpoint.
    function zoom(next, x, y, fromX = x, fromY = y) {
      const rect = image.getBoundingClientRect();
      const ratio = next / scale;
      scale = next;
      image.style.width = fitted * scale + 'px';
      image.classList.toggle('is-zoomed', scale > 1);
      dialog.scrollTo((fromX - rect.left) * ratio - x, (fromY - rect.top) * ratio - y);
    }

    image.addEventListener('click', event => {
      zoom(scale > 1 ? 1 : 2, event.clientX, event.clientY);
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog || close.contains(event.target)) dialog.close();
    });
    dialog.addEventListener('close', () => {
      window.removeEventListener('resize', fit);
      dialog.remove();
      source.focus({preventScroll: true});
    });

    function gesture(touches) {
      const [a, b = a] = touches;
      return {
        x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      };
    }
    let last;
    dialog.addEventListener('touchstart', event => { last = gesture(event.touches); });
    dialog.addEventListener('touchend', event => {
      if (event.touches.length) last = gesture(event.touches);
    });
    dialog.addEventListener('touchmove', event => {
      event.preventDefault();
      const now = gesture(event.touches);
      const next = last.distance ? scale * now.distance / last.distance : scale;
      zoom(Math.max(1, Math.min(5, next)), now.x, now.y, last.x, last.y);
      last = now;
    }, {passive: false});

    image.src = source.currentSrc;
    if (source.srcset && source.src !== source.currentSrc) {
      const full = new Image();
      full.onload = () => { if (dialog.open) image.src = full.src; };
      full.src = source.src;
    }
    dialog.showModal();
    fit();
    window.addEventListener('resize', fit);
  }

  article.querySelectorAll('img').forEach(image => {
    if (image.closest('a, button, pre, code, [role], [onclick], [usemap]')) return;
    function enable() {
      if (!image.naturalWidth) return;
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
      image.setAttribute('aria-haspopup', 'dialog');
      image.setAttribute('aria-label', image.alt ? '放大图片：' + image.alt : '放大图片');
      image.addEventListener('click', () => view(image));
      image.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        view(image);
      });
    }
    if (image.complete) enable();
    else image.addEventListener('load', enable, {once: true});
  });
})();

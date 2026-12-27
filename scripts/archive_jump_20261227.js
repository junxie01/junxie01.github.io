/**
 * Purpose: jump between article years or thought months without losing a filter.
 * Input: existing dated details, their counts and visible category results.
 * Output: native period menus beside the disclosure controls.
 * Usage: loaded with defer on the archives and thoughts pages; no parameters.
 */
(function () {
  'use strict';

  const archive = document.querySelector('.archives');
  const groups = document.querySelectorAll(archive
    ? '.archives .archive-year' : '.thoughts-archive .thought-month-group');
  if (groups.length < 2) return;

  const prompt = archive ? '跳转到年份' : '跳转到月份';
  const periods = Array.from(groups, group => {
    const count = group.querySelector(archive ? '.archive-year-total' : 'h3 span');
    const year = group.closest('.archive-year').querySelector('.archive-year-title').textContent.trim();
    const name = archive ? year : year + ' ' + group.querySelector('time').textContent;
    const menu = document.createElement('select');
    menu.className = 'archive-jump';
    menu.title = prompt;
    // Keep the select outside summary so opening it never toggles the group.
    group.before(menu);
    menu.addEventListener('change', () => {
      const target = document.getElementById(menu.value);
      menu.selectedIndex = 0;
      if (!target || target.hidden) return;
      if (!archive) target.closest('.archive-year').open = true;
      target.open = true;
      // The category already owns the URL fragment on filtered archives.
      if (!archive?.classList.contains('is-filtered') && location.hash !== '#' + target.id) {
        history.pushState(null, '', '#' + target.id);
      }
      target.querySelector('summary').focus({preventScroll: true});
      target.scrollIntoView({block: 'start'});
    });
    return {group, name, count, menu};
  });

  function updateMenus() {
    const visible = periods.filter(item => !item.group.hidden);
    for (const {group, name, count, menu} of periods) {
      menu.hidden = group.hidden || visible.length < 2;
      count.hidden = !menu.hidden;
      if (menu.hidden) continue;
      menu.setAttribute('aria-label', prompt + '，当前 ' + name + '，' + count.textContent);
      const total = new Option(count.textContent, '', true, true);
      total.disabled = total.hidden = true;
      menu.replaceChildren(total);
      for (const item of visible) {
        menu.add(new Option(item.name, item.group.id));
      }
    }
  }

  updateMenus();
  (archive || document.querySelector('.thoughts-archive'))?.addEventListener('archive-filtered', updateMenus);
})();

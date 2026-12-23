/**
 * Purpose: About-only moderated guestbook. Input: #guestbook data-api and a plain-text form.
 * Output: public messages and submission status. Include deferred; blank API keeps it off.
 * Parameters: /messages in the local preview, dedicated HTTPS Worker in production.
 */
(function () {
  'use strict';
  const section = document.getElementById('guestbook');
  const api = section?.dataset.api;
  if (!api) return;
  const local = location.hostname === '127.0.0.1' && api === '/messages';
  if (!local && (location.origin !== 'https://www.seis-jun.xyz' ||
      api !== 'https://guestbook.seis-jun.xyz/messages')) return;

  const form = document.getElementById('guest-form');
  const submit = form.querySelector('button');
  const notice = document.getElementById('guest-notice');
  const listNotice = document.getElementById('guest-list-notice');
  const entries = document.getElementById('guest-entries');
  const more = document.getElementById('guest-more');
  let cursor = null;
  let requestId;
  if (local) section.querySelector('h2').textContent = '留言 · 本地预览';
  section.hidden = false;

  function add(parent, tag, text = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }

  const date = new Intl.DateTimeFormat('zh-CN', {dateStyle:'long', timeZone:'Asia/Shanghai'});
  function render(item) {
    const article = document.createElement('article');
    const byline = add(article, 'div');
    byline.className = 'guest-byline';
    const name = add(byline, 'strong', item.nickname);
    if (/^https?:\/\//i.test(item.website)) {
      name.textContent = '';
      const link = add(name, 'a', item.nickname);
      link.href = item.website;
      link.rel = 'ugc nofollow noopener noreferrer';
      link.target = '_blank';
    }
    add(byline, 'time', date.format(new Date(item.created_at))).dateTime = item.created_at;
    add(article, 'p', item.message);
    if (item.reply) {
      const reply = add(article, 'p');
      reply.className = 'guest-reply';
      add(reply, 'strong', '阿细：');
      reply.append(item.reply);
    }
    return article;
  }

  async function request(url, data) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, {
        method:data ? 'POST' : 'GET', credentials:'omit', referrerPolicy:'no-referrer',
        signal:controller.signal, cache:'no-store', redirect:'error',
        headers:data && {'Content-Type':'application/json'}, body:data && JSON.stringify(data),
      });
      if (!response.ok) throw response;
      return await response.json();
    } finally { clearTimeout(timer); }
  }

  async function load() {
    more.disabled = true;
    listNotice.textContent = '';
    try {
      const result = await request(api + (cursor ? '?before=' + cursor : ''));
      entries.append(...result.items.map(render));
      cursor = result.next;
      more.hidden = !cursor;
      more.textContent = '更多留言';
    } catch {
      listNotice.textContent = '暂时无法读取留言。';
      more.hidden = false;
      more.textContent = '重新加载';
    } finally { more.disabled = false; }
  }

  form.addEventListener('input', event => {
    requestId = null;
    event.target.setCustomValidity('');
    notice.textContent = '';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    for (const key of ['nickname', 'message']) {
      const field = form.elements.namedItem(key);
      if (!field.value.trim()) {
        field.setCustomValidity(key === 'nickname' ? '请填写昵称。' : '请写下留言。');
        field.reportValidity();
        return;
      }
    }
    const entry = Object.fromEntries(new FormData(form));
    const controls = Array.from(form.elements);
    controls.forEach(el => el.disabled = true);
    notice.textContent = '提交中…';
    try {
      requestId ??= crypto.randomUUID();
      const result = await request(api, {...entry, request_id:requestId});
      if (!result.pending) throw Error('Unexpected response');
      form.reset();
      requestId = null;
      notice.textContent = local ? '已送到本机审核页，未发送到线上。' : '留言已收到，审核通过后会显示在这里。';
    } catch (error) {
      notice.textContent = error.status === 429 ? '提交频繁，请稍后再试。' :
        error.status === 400 ? '请检查昵称、邮箱、网址或留言内容。' : '未能确认提交结果，请稍后重试。';
    } finally {
      controls.forEach(el => el.disabled = false);
    }
  });
  more.addEventListener('click', load);
  load();
})();

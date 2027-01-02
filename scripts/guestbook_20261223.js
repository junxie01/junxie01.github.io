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
  const replyTemplate = form.cloneNode(true);
  replyTemplate.removeAttribute('id');
  replyTemplate.querySelector('[role="status"]').removeAttribute('id');
  replyTemplate.querySelector('button').textContent = '提交回复';
  replyTemplate.querySelector('textarea').placeholder = '写下你的回复。';
  replyTemplate.className = 'guest-reply-form';
  const listNotice = document.getElementById('guest-list-notice');
  const entries = document.getElementById('guest-entries');
  const more = document.getElementById('guest-more');
  let cursor = null;
  let canReply = false;
  section.hidden = false;

  function add(parent, tag, text = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }

  // Resolve both incoming and saved references against published posts, never a supplied URL.
  let directory;
  async function loadDirectory() {
    const html = await request('/archives/', {asText:true});
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const posts = new Map();
    for (const link of doc.querySelectorAll('a.blog-index-title[title]')) {
      const match = /^\/blog\/([^/\\?#\r\n]+)\.html$/.exec(link.getAttribute('href'));
      if (match) posts.set(match[1], {path:match[0], title:link.title.replace(/\s+/g, ' ').trim()});
    }
    return posts;
  }

  async function findPost(slug) {
    directory ??= loadDirectory().catch(() => new Map());
    return (await directory).get(slug);
  }

  // A readable first line survives moderation and notification without changing the API.
  let prefix = '';
  async function prepareReference() {
    const url = new URL(location.href);
    const slug = url.searchParams.get('post');
    if (!slug) return;
    const submit = form.querySelector('[type="submit"]');
    const message = form.elements.message;
    const limit = message.maxLength;
    submit.disabled = true;
    const post = await findPost(slug);
    submit.disabled = false;
    if (!post) {
      document.getElementById('guest-notice').textContent = '未能找到原文，仍可直接留言。';
      return;
    }
    const ref = document.getElementById('guest-reference').content.firstElementChild.cloneNode(true);
    const link = ref.querySelector('a');
    link.href = post.path;
    link.textContent = '@' + post.title;
    prefix = link.textContent + ' (' + post.path + ')\n\n';
    message.maxLength = limit - prefix.length;
    message.before(ref);
    function clear() {
      form.removeEventListener('reset', clear);
      ref.remove();
      prefix = '';
      message.maxLength = limit;
      url.searchParams.delete('post');
      history.replaceState(history.state, '', url);
    }
    ref.querySelector('button').addEventListener('click', () => {
      clear();
      message.dispatchEvent(new Event('input', {bubbles:true}));
      message.focus();
    });
    form.addEventListener('reset', clear);
  }

  function renderBody(row, text, child) {
    const ref = !child && /^@([^\r\n]+) \(\/blog\/([^/\\?#\r\n]+)\.html\)\n\n/.exec(text);
    if (ref) {
      const label = add(row, 'span', '@' + ref[1]);
      label.className = 'guest-source';
      findPost(ref[2]).then(post => {
        if (!post) return;
        label.textContent = '';
        add(label, 'a', '@' + post.title).href = post.path;
      });
    }
    add(row, 'p', ref ? text.slice(ref[0].length) : text);
  }

  const date = new Intl.DateTimeFormat('zh-CN', {
    timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  });
  function replyButton(row, byline, item, owner) {
    const name = owner ? '阿细（博主）' : item.nickname;
    const confirmation = add(row, 'small');
    confirmation.setAttribute('role', 'status');
    const button = add(byline, 'button', '回复');
    button.className = 'guest-respond';
    button.type = 'button';
    const label = '回复 @' + name;
    const setOpen = open => {
      button.textContent = open ? '取消回复' : '回复';
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? '取消回复' : label);
    };
    setOpen(false);
    let editor;
    button.addEventListener('click', () => {
      if (!editor) {
        editor = replyTemplate.cloneNode(true);
        editor.reset();
        const textarea = editor.querySelector('textarea');
        textarea.setAttribute('aria-label', label);
        editor.hidden = true;
        row.append(editor);
        bindForm(editor, {reply_to:item.id, to_owner:owner}, button, message => {
          editor.hidden = true;
          setOpen(false);
          confirmation.textContent = message;
        });
      }
      confirmation.textContent = '';
      editor.hidden = !editor.hidden;
      setOpen(!editor.hidden);
      if (!editor.hidden) editor.querySelector('textarea').focus();
    });
  }

  function renderMessage(parent, item, child = false) {
    const row = add(parent, 'div');
    row.className = child ? 'guest-message guest-child' : 'guest-message';
    const byline = add(row, 'div');
    byline.className = 'guest-byline';
    const author = add(byline, 'span');
    const name = add(author, 'strong', item.nickname);
    if (/^https?:\/\//i.test(item.website)) {
      name.textContent = '';
      const link = add(name, 'a', item.nickname);
      link.href = item.website;
      link.rel = 'ugc nofollow noopener noreferrer';
      link.target = '_blank';
    }
    if (item.reply_name) add(author, 'small', '回复 @' + item.reply_name);
    const timestamp = date.format(new Date(item.created_at)).replaceAll('/', '-');
    add(author, 'time', timestamp).dateTime = item.created_at;
    renderBody(row, item.message, child);
    if (canReply) replyButton(row, byline, item, false);
    if (item.reply) {
      const reply = add(parent, 'div');
      reply.className = 'guest-message guest-child guest-owner';
      const ownerByline = add(reply, 'div');
      ownerByline.className = 'guest-byline';
      const owner = add(ownerByline, 'span');
      add(owner, 'strong', '阿细');
      add(owner, 'small', '博主');
      add(reply, 'p', item.reply);
      if (canReply) replyButton(reply, ownerByline, item, true);
    }
  }

  function render(item) {
    const article = document.createElement('article');
    renderMessage(article, item);
    if (!item.replies) return article;
    const thread = add(article, 'div');
    for (const child of item.replies.items) renderMessage(thread, child, true);
    let after = item.replies.next;
    if (!after) return article;
    const moreReplies = add(article, 'button', '更多回复');
    moreReplies.className = 'guest-more-replies';
    moreReplies.addEventListener('click', async () => {
      moreReplies.disabled = true;
      try {
        const result = await request(api + '?thread=' + item.id + '&after=' + after);
        for (const child of result.items) renderMessage(thread, child, true);
        after = result.next;
        moreReplies.hidden = !after;
        moreReplies.textContent = '更多回复';
      } catch {
        moreReplies.textContent = '重新加载回复';
      } finally { moreReplies.disabled = false; }
    });
    return article;
  }

  async function request(url, {data, asText = false} = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, {
        method:data ? 'POST' : 'GET', credentials:'omit', referrerPolicy:local ? 'same-origin' : 'no-referrer',
        signal:controller.signal, cache:asText ? 'default' : 'no-store', redirect:'error',
        headers:data && {'Content-Type':'application/json'}, body:data && JSON.stringify(data),
      });
      if (!response.ok) throw response;
      return asText ? await response.text() : await response.json();
    } finally { clearTimeout(timer); }
  }

  async function load() {
    more.disabled = true;
    listNotice.textContent = '';
    try {
      const result = await request(api + (cursor ? '?before=' + cursor : ''));
      canReply = result.can_reply === true;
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

  function bindForm(editor, target, toggle, onSuccess) {
    const submit = editor.querySelector('[type="submit"]');
    const notice = editor.querySelector('[role="status"]');
    let requestId;
    editor.addEventListener('input', event => {
      requestId = null;
      event.target.setCustomValidity('');
      notice.textContent = '';
    });
    editor.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      for (const key of ['nickname', 'message']) {
        const field = editor.elements.namedItem(key);
        if (!field.value.trim()) {
          field.setCustomValidity(key === 'nickname' ? '请填写昵称。' : '请写下内容。');
          field.reportValidity();
          return;
        }
      }
      const entry = Object.fromEntries(new FormData(editor));
      if (editor === form) entry.message = prefix + entry.message;
      const controls = Array.from(editor.elements);
      if (toggle) controls.push(toggle);
      controls.forEach(el => el.disabled = true);
      notice.textContent = '提交中…';
      try {
        requestId ??= crypto.randomUUID();
        const result = await request(api, {data:{...entry, ...target, request_id:requestId}});
        if (!result.pending) throw Error('Unexpected response');
        editor.reset();
        requestId = null;
        const message = local ? '已送到本机审核页，未发送到线上。' :
          (target ? '回复' : '留言') + '已收到，审核通过后会显示在这里。';
        if (onSuccess) {
          notice.textContent = '';
          onSuccess(message);
        } else notice.textContent = message;
      } catch (error) {
        notice.textContent = error.status === 429 ? '提交频繁，请稍后再试。' :
          error.status === 409 ? '这条留言已不可回复，请刷新页面。' :
          error.status === 400 ? '请检查昵称、邮箱、网址或留言内容。' : '未能确认提交结果，请稍后重试。';
      } finally {
        controls.forEach(el => el.disabled = false);
      }
    });
  }
  bindForm(form);
  prepareReference();
  more.addEventListener('click', load);
  load();
})();

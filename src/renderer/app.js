'use strict';
{
  const api = window.lulu;
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- 아이콘
  const I = {
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    collapse: '<svg viewBox="0 0 24 24"><path d="M13 6l6 6-6 6M5 6l6 6-6 6"/></svg>',
    collapseL: '<svg viewBox="0 0 24 24"><path d="M11 6l-6 6 6 6M19 6l-6 6 6 6"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/></svg>',
    dot: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3"/></svg>',
    grab: '<svg viewBox="0 0 24 24"><path d="M12 3v11M7.5 9.5L12 14l4.5-4.5"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    checkAll: '<svg viewBox="0 0 24 24"><path d="M4 12l4 4L18 6"/><path d="M10 18h10" opacity=".5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    file: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3 6h6l2 2h10v11H3z"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    save: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/></svg>',
    basket: '<svg viewBox="0 0 24 24"><path d="M4 9h16l-1.5 10h-13z"/><path d="M8 9l3-5M16 9l-3-5"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
  };

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------------------------------------------------------------- 상태
  let S = null; // 메인에서 받은 전체 상태
  const ui = {
    tab: 'basket',
    cat: 'all', // all | pinned | <카테고리 id>
    q: '',
    selecting: { basket: false, lib: false },
    sel: { basket: new Set(), lib: new Set() },
    focused: false,
    wins: [], // 열려 있는 창
    winErr: '',
    winQ: '',
  };

  const isMac = () => S && S.platform === 'mac';

  function ago(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 50) return '방금';
    if (s < 3600) return `${Math.round(s / 60)}분 전`;
    if (s < 86400) return `${Math.round(s / 3600)}시간 전`;
    return `${Math.round(s / 86400)}일 전`;
  }

  function baseName(p) {
    return String(p).split(/[\\/]/).filter(Boolean).pop() || p;
  }

  function prettyAccel(a) {
    if (!a) return '';
    if (!isMac()) return a.replace('CommandOrControl', 'Ctrl').replace('Command', 'Win');
    return a
      .replace('CommandOrControl', '⌘')
      .replace('Command', '⌘')
      .replace('Control', '⌃')
      .replace('Ctrl', '⌃')
      .replace('Alt', '⌥')
      .replace('Option', '⌥')
      .replace('Shift', '⇧')
      .replace(/\+/g, '');
  }

  function findVars(body) {
    const names = [];
    for (const m of String(body).matchAll(/\{([^{}\n]{1,30})\}/g)) {
      const n = m[1].trim();
      if (n && !names.includes(n)) names.push(n);
    }
    return names;
  }

  // ---------------------------------------------------------------- 포커스
  // 막대는 평소 포커스를 받지 않는다(쓰던 창 커서를 지키려고). 글을 입력할 때만 잠깐 받는다.
  async function needFocus() {
    if (ui.focused) return;
    ui.focused = true;
    await api.focus();
  }
  async function dropFocus() {
    if (!ui.focused) return;
    ui.focused = false;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    await api.unfocus();
  }

  document.addEventListener(
    'mousedown',
    async (e) => {
      const t = e.target.closest('input[type=text], input[type=search], textarea');
      if (!t || ui.focused) return;
      e.preventDefault();
      await needFocus();
      t.focus();
    },
    true
  );

  api.on('focus-lost', () => {
    ui.focused = false;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  });

  // ---------------------------------------------------------------- 그리기
  function renderAll() {
    if (!S) return;
    document.body.classList.toggle('collapsed', !!S.settings.collapsed);
    document.body.classList.toggle('selecting', ui.selecting[ui.tab === 'basket' ? 'basket' : 'lib']);
    const pending = S.basket.items.filter((x) => !x.done).length;
    $('tabCount').textContent = pending;
    $('basketCount').textContent = pending || '';

    const cap = S.settings.autoCapture;
    $('captureBtn').className = 'pill ' + (cap ? 'on' : 'off');
    $('captureBtn').innerHTML = (cap ? I.dot : I.pause) + (cap ? '자동 담기' : '담기 멈춤');
    $('captureBtn').title = cap
      ? '복사(Ctrl+C / Cmd+C)하면 바구니에 자동으로 담겨요. 누르면 잠깐 멈춰요.'
      : '자동 담기를 멈췄어요. 누르면 다시 켜져요.';

    const right = !S.settings.bounds || S.settings.bounds.x > screen.availWidth / 2;
    $('collapseBtn').innerHTML = right ? I.collapse : I.collapseL;

    $('tabBasket').classList.toggle('active', ui.tab === 'basket');
    $('tabLib').classList.toggle('active', ui.tab === 'lib');
    $('tabWin').classList.toggle('active', ui.tab === 'win');
    $('basketView').hidden = ui.tab !== 'basket';
    $('libView').hidden = ui.tab !== 'lib';
    $('winView').hidden = ui.tab !== 'win';
    renderBasket();
    renderLib();
    renderWin();
  }

  // ----- 바구니
  function basketRow(it, idx, nextId) {
    const sel = ui.sel.basket.has(it.id);
    const lead = ui.selecting.basket
      ? `<span class="check">${sel ? I.check : ''}</span>`
      : `<span class="num">${it.done ? I.check : idx + 1}</span>`;
    let body = '';
    let kind = '';
    if (it.kind === 'text') {
      body = `<div class="text">${esc(it.text.length > 600 ? it.text.slice(0, 600) + '…' : it.text)}</div>`;
      kind = `글 ${it.text.length.toLocaleString()}자`;
    } else if (it.kind === 'image') {
      body = `<img class="thumb" src="${esc(it.url)}" alt="">`;
      kind = it.w ? `그림 ${it.w}×${it.h}` : '그림';
    } else if (it.kind === 'files') {
      const first = baseName(it.paths[0]);
      body = `<div class="file">${I.file}<span>${esc(first)}</span></div>`;
      kind = it.paths.length > 1 ? `파일 ${it.paths.length}개` : '파일';
      if (it.missing) kind += ` · <span class="warn">${it.paths.length > 1 ? it.missing + '개 ' : ''}원본 없음</span>`;
    }
    const acts = [
      `<button class="act" data-act="up" title="위로">${I.up}</button>`,
      `<button class="act" data-act="down" title="아래로">${I.down}</button>`,
      it.kind === 'text' ? `<button class="act" data-act="save" title="보관함에 저장">${I.save}</button>` : '',
      it.kind === 'files' ? `<button class="act" data-act="reveal" title="폴더에서 보기">${I.folder}</button>` : '',
      `<button class="act del" data-act="del" title="삭제">${I.x}</button>`,
    ].join('');
    const cls = ['row', it.done ? 'done' : '', it.id === nextId ? 'next' : '', sel ? 'sel' : ''].join(' ');
    return `<div class="${cls}" data-id="${esc(it.id)}" draggable="true">
      ${lead}
      <div class="body">${body}<div class="meta">${kind} · ${ago(it.createdAt)}${it.id === nextId ? ' · <b style="color:var(--accent)">다음 차례</b>' : ''}</div></div>
      <div class="acts">${acts}</div>
    </div>`;
  }

  function renderBasket() {
    const items = S.basket.items;
    const next = items.find((x) => !x.done);
    const done = items.length - items.filter((x) => !x.done).length;
    $('basketInfo').textContent = items.length ? `${items.length}개 · 남은 ${items.length - done} · 붙여넣은 ${done}` : '';
    $('basketSelect').textContent = ui.selecting.basket ? '선택 끝' : '선택';
    $('basketSelect').hidden = !items.length && !ui.selecting.basket;

    const list = $('basketList');
    if (!items.length) {
      list.innerHTML = `<div class="empty">${I.basket.replace('<svg', '<svg class="big"')}<b>바구니가 비어 있어요</b>
        평소처럼 복사(${isMac() ? 'Cmd+C' : 'Ctrl+C'})하면<br>여기에 순서대로 쌓여요.<br>파일이나 그림은 끌어다 놓아도 돼요.</div>`;
    } else {
      const keep = list.scrollTop;
      list.innerHTML = items.map((it, i) => basketRow(it, i, next && next.id)).join('');
      list.scrollTop = keep;
    }

    const nb = $('nextBtn');
    if (next) {
      const pos = items.indexOf(next) + 1;
      nb.innerHTML = `${I.play} 다음 거 붙여넣기 (${pos}번)`;
      nb.disabled = false;
    } else {
      nb.innerHTML = `${I.play} 다음 거 붙여넣기`;
      nb.disabled = true;
    }
    renderSelBar('basket');
  }

  // ----- 보관함
  function libVisible() {
    let items = S.library.items;
    if (ui.cat === 'pinned') items = items.filter((x) => x.pinned);
    else if (ui.cat !== 'all') items = items.filter((x) => x.cat === ui.cat);
    const q = ui.q.trim().toLowerCase();
    if (q) items = items.filter((x) => (x.title + '\n' + x.body).toLowerCase().includes(q));
    const sort = S.settings.libSort;
    if (sort === 'uses') items = items.slice().sort((a, b) => (b.uses || 0) - (a.uses || 0));
    if (sort === 'recent') items = items.slice().sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0));
    return items;
  }

  function canReorderLib() {
    return S.settings.libSort === 'manual' && !ui.q.trim();
  }

  function libRow(it) {
    const sel = ui.sel.lib.has(it.id);
    const cat = S.library.categories.find((c) => c.id === it.cat);
    const key = S.settings.itemShortcuts[it.id];
    const vars = findVars(it.body);
    const lead = ui.selecting.lib
      ? `<span class="check">${sel ? I.check : ''}</span>`
      : `<button class="star ${it.pinned ? 'on' : ''}" data-act="pin" title="${it.pinned ? '고정 풀기' : '고정'}">${I.star}</button>`;
    const meta = [
      cat ? esc(cat.name) : '',
      it.uses ? `${it.uses}번 씀` : '',
      vars.length ? `빈칸 ${vars.length}개` : '',
      key ? `<span class="kbd">${esc(prettyAccel(key))}</span>` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const reorder = canReorderLib()
      ? `<button class="act" data-act="up" title="위로">${I.up}</button><button class="act" data-act="down" title="아래로">${I.down}</button>`
      : '';
    return `<div class="row lib ${sel ? 'sel' : ''}" data-id="${esc(it.id)}" draggable="${canReorderLib()}">
      ${lead}
      <div class="body">
        <div class="title">${esc(it.title)}</div>
        <div class="preview">${esc(it.body.replace(/\s+/g, ' ').slice(0, 120))}</div>
        ${meta ? `<div class="meta">${meta}</div>` : ''}
      </div>
      <div class="acts">
        <button class="act" data-act="edit" title="수정">${I.edit}</button>
        ${reorder}
        <button class="act del" data-act="del" title="삭제">${I.x}</button>
      </div>
    </div>`;
  }

  function renderLib() {
    // 카테고리
    const cats = [
      { id: 'all', name: '전체' },
      { id: 'pinned', name: '고정', icon: I.star },
      ...S.library.categories,
    ];
    $('cats').innerHTML =
      cats
        .map(
          (c) =>
            `<button class="chip ${ui.cat === c.id ? 'active' : ''}" data-cat="${esc(c.id)}" ${
              c.id !== 'all' && c.id !== 'pinned' ? 'draggable="true"' : ''
            }>${c.icon || ''}${esc(c.name)}</button>`
        )
        .join('') + `<button class="chip add" data-cat="__add" title="카테고리 추가">${I.plus}</button>`;

    const sorts = [
      ['manual', '내 순서'],
      ['uses', '많이 쓴 순'],
      ['recent', '최근 쓴 순'],
    ];
    $('sortSeg').innerHTML = sorts
      .map(([k, l]) => `<button data-sort="${k}" class="${S.settings.libSort === k ? 'active' : ''}">${l}</button>`)
      .join('');
    $('libSelect').textContent = ui.selecting.lib ? '선택 끝' : '선택';

    const items = libVisible();
    const list = $('libList');
    if (!items.length) {
      list.innerHTML = ui.q
        ? `<div class="empty"><b>찾는 프롬프트가 없어요</b>다른 말로 검색해 보세요.</div>`
        : `<div class="empty">${I.book.replace('<svg', '<svg class="big"')}<b>아직 비어 있어요</b>아래 「새 프롬프트」를 누르거나,<br>바구니의 글에서 ☆를 누르면 여기로 와요.</div>`;
    } else {
      const keep = list.scrollTop;
      list.innerHTML = items.map(libRow).join('');
      list.scrollTop = keep;
    }
    $('newBtn').innerHTML = `${I.plus} 새 프롬프트`;
    renderSelBar('lib');
  }

  function renderSelBar(scope) {
    const bar = $(scope === 'basket' ? 'basketSel' : 'libSel');
    if (!ui.selecting[scope]) {
      bar.hidden = true;
      return;
    }
    const n = ui.sel[scope].size;
    bar.hidden = false;
    bar.innerHTML = `<span class="n">${n ? `${n}개 선택` : '항목을 눌러 고르세요'}</span>
      <button data-sel="all">전체</button>
      ${n ? `<button data-sel="up">위로</button><button data-sel="down">아래로</button><button data-sel="top">맨 위</button><button data-sel="bottom">맨 아래</button><button data-sel="del">삭제</button>` : ''}`;
  }

  // ---------------------------------------------------------------- 알림
  let toastTimer;
  function showToast({ msg, undo, long }) {
    $('toastMsg').textContent = msg;
    $('toastUndo').hidden = !undo;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($('toast').hidden = true), undo ? 10000 : long ? 7000 : 3500);
  }
  $('toastUndo').onclick = async () => {
    $('toast').hidden = true;
    await api.undo();
  };

  // ---------------------------------------------------------------- 대화상자
  let modalClose = null;
  function openModal(html, onMount, onClose) {
    $('modalBody').innerHTML = html;
    $('modal').hidden = false;
    modalClose = onClose || null;
    onMount && onMount($('modalBody'));
  }
  async function closeModal({ keepFocus = false } = {}) {
    $('modal').hidden = true;
    $('modalBody').innerHTML = '';
    const fn = modalClose;
    modalClose = null;
    fn && fn();
    if (!keepFocus) await dropFocus();
  }
  $('modal').addEventListener('mousedown', (e) => {
    if (e.target === $('modal')) closeModal();
  });

  // ----- 프롬프트 편집
  function openEditor(itemId) {
    const it = itemId ? S.library.items.find((x) => x.id === itemId) : null;
    let cat = it ? it.cat : ui.cat !== 'all' && ui.cat !== 'pinned' ? ui.cat : null;
    const catChips = () =>
      [{ id: null, name: '없음' }, ...S.library.categories]
        .map((c) => `<button class="chip ${c.id === cat ? 'active' : ''}" data-pick="${c.id ?? ''}">${esc(c.name)}</button>`)
        .join('');
    openModal(
      `<h2>${it ? '프롬프트 수정' : '새 프롬프트'}</h2>
      <label class="field"><span>제목 (비우면 첫 줄로)</span><input id="edTitle" type="text" value="${esc(it ? it.title : '')}" placeholder="예: 보고서 요약"></label>
      <label class="field"><span>내용</span><textarea id="edBody" placeholder="자주 쓰는 프롬프트나 문구를 넣으세요">${esc(it ? it.body : '')}</textarea></label>
      <p class="hint">{기관명}, {날짜}처럼 중괄호로 쓰면 꺼낼 때 그 부분만 채워 넣는 칸이 떠요. 서식은 저장되지 않고 글자만 남아요.</p>
      <h3>카테고리</h3><div id="edCats" class="catpick">${catChips()}</div>
      <div class="btns"><button class="secondary" id="edCancel">취소</button><button class="primary" id="edSave">저장</button></div>`,
      (root) => {
        needFocus().then(() => root.querySelector(it ? '#edBody' : '#edTitle').focus());
        root.querySelector('#edCats').onclick = (e) => {
          const b = e.target.closest('[data-pick]');
          if (!b) return;
          cat = b.dataset.pick || null;
          root.querySelector('#edCats').innerHTML = catChips();
        };
        root.querySelector('#edCancel').onclick = () => closeModal();
        root.querySelector('#edSave').onclick = async () => {
          const body = root.querySelector('#edBody').value;
          if (!body.trim()) return root.querySelector('#edBody').focus();
          await api['lib:save']({ id: it && it.id, title: root.querySelector('#edTitle').value, body, cat });
          closeModal();
        };
        // 서식 없이 글자만 붙여넣기
        root.querySelectorAll('input, textarea').forEach((el) =>
          el.addEventListener('paste', (e) => {
            e.preventDefault();
            const t = e.clipboardData.getData('text/plain');
            document.execCommand('insertText', false, t);
          })
        );
      }
    );
  }

  // ----- 빈칸 채워서 붙여넣기
  function usePrompt(itemId) {
    const it = S.library.items.find((x) => x.id === itemId);
    if (!it) return;
    const vars = findVars(it.body);
    if (!vars.length) return api['lib:paste'](it.id, it.body);
    const fill = (vals) =>
      it.body.replace(/\{([^{}\n]{1,30})\}/g, (all, n) => (vals[n.trim()] ? vals[n.trim()] : all));
    const previewHtml = (vals) =>
      esc(it.body).replace(/\{([^{}\n]{1,30})\}/g, (all, n) => `<mark>${esc(vals[n.trim()] || '{' + n + '}')}</mark>`);
    openModal(
      `<h2>${esc(it.title)}</h2>
      <div class="vars">${vars
        .map((v, i) => `<label class="field"><span>${esc(v)}</span><input type="text" data-var="${esc(v)}" ${i === 0 ? 'id="firstVar"' : ''}></label>`)
        .join('')}</div>
      <h3>미리보기</h3><div id="fillPreview" class="fill-preview"></div>
      <div class="btns"><button class="secondary" id="fCancel">취소</button><button class="primary" id="fGo">붙여넣기</button></div>`,
      (root) => {
        const vals = {};
        const upd = () => (root.querySelector('#fillPreview').innerHTML = previewHtml(vals));
        upd();
        root.querySelectorAll('[data-var]').forEach((inp) => {
          inp.addEventListener('input', () => {
            vals[inp.dataset.var] = inp.value;
            upd();
          });
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault();
              const all = [...root.querySelectorAll('[data-var]')];
              const i = all.indexOf(inp);
              if (i < all.length - 1) all[i + 1].focus();
              else go();
            }
          });
        });
        const go = async () => {
          const text = fill(vals);
          await closeModal({ keepFocus: true });
          await api['lib:paste'](it.id, text); // 메인이 포커스를 원래 창으로 돌려준 뒤 붙여넣는다
          ui.focused = false;
        };
        root.querySelector('#fGo').onclick = go;
        root.querySelector('#fCancel').onclick = () => closeModal();
        needFocus().then(() => root.querySelector('#firstVar').focus());
      }
    );
  }

  // ----- 이름 입력(카테고리)
  function askName(title, initial, onOk) {
    openModal(
      `<h2>${esc(title)}</h2>
      <label class="field"><input id="nameInput" type="text" value="${esc(initial || '')}" maxlength="30"></label>
      <div class="btns"><button class="secondary" id="nCancel">취소</button><button class="primary" id="nOk">확인</button></div>`,
      (root) => {
        const inp = root.querySelector('#nameInput');
        const ok = async () => {
          const v = inp.value.trim();
          if (!v) return inp.focus();
          await onOk(v);
          closeModal();
        };
        inp.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && ok());
        root.querySelector('#nOk').onclick = ok;
        root.querySelector('#nCancel').onclick = () => closeModal();
        needFocus().then(() => (inp.focus(), inp.select()));
      }
    );
  }

  // ----- 단축키 기록
  const SHORTCUT_NAMES = {
    toggleBar: '막대 펼치기 / 접기',
    pasteNext: '다음 거 붙여넣기',
    toggleCapture: '자동 담기 켜기 / 끄기',
    clearBasket: '바구니 전체 비우기',
  };

  function keyName(e) {
    const c = e.code;
    if (/^Key[A-Z]$/.test(c)) return c.slice(3);
    if (/^Digit[0-9]$/.test(c)) return c.slice(5);
    if (/^Numpad[0-9]$/.test(c)) return 'num' + c.slice(6);
    if (/^F([1-9]|1[0-9]|2[0-4])$/.test(c)) return c;
    const map = {
      Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
      Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
      ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
      Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';',
      Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`',
    };
    return map[c] || '';
  }

  function recordShortcut(target, label, after) {
    let current = '';
    openModal(
      `<h2>단축키 지정</h2>
      <p class="hint">「${esc(label)}」에 쓸 키 조합을 눌러 주세요. ${isMac() ? '⌘ ⌥ ⌃' : 'Ctrl, Alt'} 중 하나 이상을 같이 눌러야 해요.</p>
      <div id="rec" class="record">키를 눌러 주세요</div>
      <p id="recMsg" class="hint"></p>
      <div class="btns"><button class="secondary" id="rClear">단축키 없애기</button><button class="secondary" id="rCancel">취소</button><button class="primary" id="rOk" disabled>저장</button></div>`,
      (root) => {
        api['shortcut:pause']();
        const rec = root.querySelector('#rec');
        const msg = root.querySelector('#recMsg');
        const onKey = (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.key === 'Escape') return closeModal();
          const k = keyName(e);
          const mods = [];
          if (e.metaKey) mods.push(isMac() ? 'Command' : 'Super');
          if (e.ctrlKey) mods.push('Control');
          if (e.altKey) mods.push('Alt');
          if (e.shiftKey) mods.push('Shift');
          const real = mods.filter((m) => m !== 'Shift');
          if (!k) {
            rec.textContent = mods.length ? prettyAccel(mods.join('+')) + ' + …' : '키를 눌러 주세요';
            return;
          }
          if (!real.length) {
            msg.textContent = `${isMac() ? '⌘, ⌥, ⌃' : 'Ctrl이나 Alt'} 중 하나를 같이 눌러 주세요.`;
            return;
          }
          if (mods.includes('Super')) {
            msg.textContent = 'Windows 키 조합은 쓸 수 없어요.';
            return;
          }
          current = [...mods, k].join('+');
          rec.textContent = prettyAccel(current);
          msg.textContent = '';
          root.querySelector('#rOk').disabled = false;
        };
        window.addEventListener('keydown', onKey, true);
        modalClose = () => {
          window.removeEventListener('keydown', onKey, true);
          api['shortcut:resume']();
        };
        const save = async (accel) => {
          const r = await api['shortcut:set'](target, accel);
          if (r && !r.ok) {
            msg.textContent = r.message;
            return;
          }
          await closeModal();
          after && after();
        };
        root.querySelector('#rOk').onclick = () => save(current);
        root.querySelector('#rClear').onclick = () => save('');
        root.querySelector('#rCancel').onclick = () => closeModal();
        needFocus();
      }
    );
  }

  // ----- 설정
  const THEMES = [['blue', '파랑'], ['green', '초록'], ['gray', '회색'], ['orange', '주황']];

  function openSettings() {
    const st = S.settings;
    const sw = (key, on, title, sub) =>
      `<div class="opt"><div>${title}${sub ? `<small>${sub}</small>` : ''}</div><button class="switch ${on ? 'on' : ''}" data-sw="${key}" aria-pressed="${on}" title="${esc(title)}"></button></div>`;
    const days = [1, 3, 7, 14, 30, 0];
    const keyRows = Object.entries(SHORTCUT_NAMES)
      .map(
        ([k, label]) =>
          `<div class="opt"><div>${label}<small>${st.shortcuts[k] ? `<span class="kbd">${esc(prettyAccel(st.shortcuts[k]))}</span>` : '지정 안 함'}</small></div><button class="small-btn" data-key="${k}">키 지정</button></div>`
      )
      .join('');
    openModal(
      `<h2>설정</h2>
      ${sw('autoCapture', st.autoCapture, '복사하면 바구니에 자동으로 담기', 'Ctrl+C / Cmd+C, 오른쪽 클릭 → 복사 모두 담겨요. 비밀번호 관리자에서 복사한 건 담지 않아요.')}
      ${sw('autoPaste', st.autoPaste, '딸깍하면 바로 붙여넣기', '끄면 복사까지만 하고, 붙여넣기는 직접 해요.')}
      ${sw('openAtLogin', st.openAtLogin, '컴퓨터를 켜면 같이 켜기', '자동 담기는 앱이 켜져 있을 때만 돼요.')}
      ${sw('alwaysOnTop', st.alwaysOnTop, '막대를 항상 위에 두기', '끄면 다른 창 뒤로 갈 수 있어요. 그때는 작업 표시줄이나 트레이 아이콘을 눌러 꺼내요.')}
      <div class="opt"><div>바구니 자동 비움<small>담은 지 이만큼 지난 항목은 지워져요.</small></div></div>
      <div class="seg" id="daySeg" style="margin:4px 0 6px">${days
        .map((d) => `<button data-days="${d}" class="${Number(st.basketDays) === d ? 'active' : ''}">${d ? d + '일' : '안 비움'}</button>`)
        .join('')}</div>

      <h3>단축키 (안 써도 돼요)</h3>
      ${keyRows}
      <p class="hint">보관함 프롬프트마다 단축키를 주려면 항목을 오른쪽 클릭 → 「단축키 지정」을 누르세요. 단축키는 컴퓨터마다 따로 저장돼요.</p>

      <h3>다른 앱의 오른쪽 클릭 메뉴</h3>
      <div class="opt"><div>「LuluPaste 바구니에 담기」 넣기<small>${
        isMac() ? 'Finder는 오른쪽 클릭 → 빠른 동작, 글은 오른쪽 클릭 → 서비스에 생겨요.' : '탐색기에서 파일을 오른쪽 클릭하면 보여요. Windows 11은 「더 많은 옵션 표시」 안에 있어요.'
      }</small></div></div>
      <div style="display:flex;gap:6px;margin:6px 0"><button class="small-btn" id="ctxIn">메뉴에 넣기</button><button class="small-btn" id="ctxOut">메뉴에서 빼기</button></div>
      <p id="ctxMsg" class="hint"></p>

      <h3>보관함 위치</h3>
      <div class="path">${esc(S.libraryFile)}</div>
      <p class="hint">구글 드라이브, iCloud, 원드라이브 폴더로 바꾸면 Windows와 Mac에서 같은 보관함을 써요. 두 컴퓨터 모두 같은 폴더를 고르면 돼요.</p>
      <div style="display:flex;gap:6px;margin:6px 0"><button class="small-btn" id="libDir">폴더 바꾸기</button>${
        st.libraryDir ? '<button class="small-btn" id="libDirReset">기본 위치로</button>' : ''
      }</div>

      <h3>막대 색</h3>
      <div class="seg" id="themeSeg" style="margin:4px 0 6px">${THEMES.map(
        ([k, n]) => `<button data-theme="${k}" class="${st.theme === k ? 'active' : ''}"><i class="dot t-${k}"></i>${n}</button>`
      ).join('')}</div>

      <h3>막대 위치</h3>
      <div class="seg" id="sideSeg" style="margin:4px 0 6px"><button data-side="left" class="${st.side === 'left' ? 'active' : ''}">왼쪽</button><button data-side="right" class="${st.side !== 'left' ? 'active' : ''}">오른쪽</button></div>
      <p class="hint">막대 맨 위를 끌면 원하는 곳으로 옮길 수 있어요.</p>

      ${
        isMac()
          ? `<h3>Mac 권한</h3><div class="opt"><div>손쉬운 사용<small>자동 붙여넣기와 📥 담기에 필요해요. 시스템 설정에서 LuluPaste를 켜 주세요.</small></div><button class="small-btn" id="macAccess">권한 열기</button></div>`
          : ''
      }

      <h3>문제 진단</h3>
      <div id="diag" class="path">확인하는 중…</div>
      <div style="display:flex;gap:6px;margin:6px 0"><button class="small-btn" id="diagRefresh">다시 확인</button><button class="small-btn" id="openLog">기록 파일 보기</button></div>
      <p class="hint">무언가를 복사한 뒤 「다시 확인」을 누르면, 마지막 복사가 왜 담기지 않았는지 보여요.</p>

      <h3>정리</h3>
      <div class="opt"><div>보관함 전체 비우기<small>되돌리기로 복구할 수 있어요.</small></div><button class="small-btn danger" id="libClear">비우기</button></div>
      <div class="opt"><div>데이터 폴더 열기<small>바구니, 설정, 그림이 저장된 곳</small></div><button class="small-btn" id="dataDir">열기</button></div>
      <div class="opt"><div>LuluPaste 끝내기</div><button class="small-btn" id="quit">끝내기</button></div>

      <div class="btns"><button class="primary" id="sClose">닫기</button></div>`,
      (root) => {
        root.querySelectorAll('[data-sw]').forEach(
          (b) =>
            (b.onclick = async () => {
              const k = b.dataset.sw;
              await api['settings:set']({ [k]: !S.settings[k] });
              b.classList.toggle('on', S.settings[k]);
            })
        );
        root.querySelector('#daySeg').onclick = async (e) => {
          const b = e.target.closest('[data-days]');
          if (!b) return;
          await api['settings:set']({ basketDays: Number(b.dataset.days) });
          root.querySelectorAll('#daySeg button').forEach((x) => x.classList.toggle('active', x === b));
        };
        root.querySelector('#themeSeg').onclick = async (e) => {
          const b = e.target.closest('[data-theme]');
          if (!b) return;
          await api['settings:set']({ theme: b.dataset.theme });
          root.querySelectorAll('#themeSeg button').forEach((x) => x.classList.toggle('active', x === b));
        };
        root.querySelector('#sideSeg').onclick = async (e) => {
          const b = e.target.closest('[data-side]');
          if (!b) return;
          await api['settings:set']({ side: b.dataset.side, bounds: null });
          await api.collapse(false);
          root.querySelectorAll('#sideSeg button').forEach((x) => x.classList.toggle('active', x === b));
        };
        root.querySelectorAll('[data-key]').forEach(
          (b) => (b.onclick = () => recordShortcut(b.dataset.key, SHORTCUT_NAMES[b.dataset.key], openSettings))
        );
        const ctxMsg = root.querySelector('#ctxMsg');
        root.querySelector('#ctxIn').onclick = async () => {
          const r = await api['ctx:install']();
          ctxMsg.textContent = r ? r.message : '';
        };
        root.querySelector('#ctxOut').onclick = async () => {
          const r = await api['ctx:uninstall']();
          ctxMsg.textContent = r ? r.message : '';
        };
        root.querySelector('#libDir').onclick = async () => {
          await api['settings:libraryDir']();
          openSettings();
        };
        const reset = root.querySelector('#libDirReset');
        if (reset)
          reset.onclick = async () => {
            await api['settings:libraryDir'](true);
            openSettings();
          };
        const mac = root.querySelector('#macAccess');
        if (mac) mac.onclick = () => api['mac:access']();
        const lc = root.querySelector('#libClear');
        lc.onclick = async () => {
          if (!lc.classList.contains('armed')) {
            lc.classList.add('armed');
            lc.textContent = '한 번 더 누르면 전부 지워져요';
            setTimeout(() => {
              lc.classList.remove('armed');
              lc.textContent = '비우기';
            }, 4000);
            return;
          }
          await api['lib:clear']();
          closeModal();
        };
        root.querySelector('#dataDir').onclick = () => api['open-data-folder']();
        const diagEl = root.querySelector('#diag');
        const loadDiag = async () => {
          const d = await api.diag();
          if (!d || !diagEl.isConnected) return;
          const t = (ms) => (ms ? ago(ms) : '없음');
          diagEl.textContent = [
            `버전 ${d.version} · ${d.os}`,
            `자동 담기: ${d.autoCapture ? '켜짐' : '꺼짐'}`,
            `클립보드 살피기: ${d.watcher}${d.watcherError ? ' (' + d.watcherError + ')' : ''}`,
            `마지막 복사 감지: ${t(d.lastChange)}`,
            `마지막 처리: ${d.lastCapture.result || '없음'}${d.lastCapture.at ? ' (' + t(d.lastCapture.at) + ')' : ''}`,
            `지금 클립보드 형식: ${d.formats.join(', ') || '비어 있음'}`,
            d.helper !== '해당 없음' ? `붙여넣기 도우미: ${d.helper}` : '',
            d.access === null ? '' : `손쉬운 사용 권한: ${d.access ? '켜짐' : '꺼짐 (자동 붙여넣기가 안 돼요)'}`,
          ]
            .filter(Boolean)
            .join('\n');
        };
        diagEl.style.whiteSpace = 'pre-wrap';
        loadDiag();
        root.querySelector('#diagRefresh').onclick = loadDiag;
        root.querySelector('#openLog').onclick = () => api['open-log']();
        root.querySelector('#quit').onclick = () => api.quit();
        root.querySelector('#sClose').onclick = () => closeModal();
      }
    );
  }

  // ---------------------------------------------------------------- 클릭
  $('tab').onclick = () => api.collapse(false);
  $('collapseBtn').onclick = () => api.collapse(true);
  $('settingsBtn').innerHTML = I.gear;
  $('settingsBtn').onclick = () => openSettings();
  $('captureBtn').onclick = () => api['settings:set']({ autoCapture: !S.settings.autoCapture });
  $('tabBasket').onclick = () => setTab('basket');
  $('tabLib').onclick = () => setTab('lib');
  $('tabWin').onclick = () => setTab('win');

  function setTab(t) {
    ui.tab = t;
    api['settings:set']({ tab: t });
    renderAll();
    if (t === 'win') loadWindows();
  }

  // ---------------------------------------------------------------- 창
  const BADGE_COLORS = ['#ff4f00', '#1d2bd8', '#0b8a5a', '#8a3ffc', '#c8321e', '#0072c3', '#b28600', '#16171a'];
  function badge(app) {
    const name = app || '?';
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const short = /[가-힣]/.test(name[0]) ? name.slice(0, 2) : name.slice(0, 2);
    return `<span class="app-badge" style="background:${BADGE_COLORS[h % BADGE_COLORS.length]}">${esc(short)}</span>`;
  }

  let winLoading = false;
  async function loadWindows() {
    if (winLoading) return;
    winLoading = true;
    try {
      const r = await api['win:list']();
      if (r && r.ok) {
        ui.wins = r.windows;
        ui.winErr = '';
      } else if (r) {
        ui.winErr = r.message || '창 목록을 읽지 못했어요.';
      }
    } finally {
      winLoading = false;
    }
    renderWin();
  }
  setInterval(() => {
    if (ui.tab === 'win' && S && !S.settings.collapsed && !document.hidden) loadWindows();
  }, 3000);

  function matchPin(pin) {
    return ui.wins.find((w) => w.id === pin.id) || ui.wins.find((w) => w.proc === pin.proc && w.title === pin.title);
  }

  function winRow(w, { pinIndex = -1, closed = false } = {}) {
    const pinned = pinIndex >= 0 || S.settings.windowPins.some((p) => p.id === w.id || (p.proc === w.proc && p.title === w.title));
    const meta = [w.app, w.minimized ? '최소화됨' : '', closed ? '닫혀 있음' : ''].filter(Boolean).join(' · ');
    const acts =
      pinIndex >= 0
        ? `<button class="act" data-act="up" title="위로">${I.up}</button><button class="act" data-act="down" title="아래로">${I.down}</button><button class="act del" data-act="unpin" title="고정 풀기">${I.x}</button>`
        : '';
    return `<div class="row win ${closed ? 'closed' : ''}" data-wid="${esc(w.id || '')}" data-pin="${pinIndex}">
      <button class="star ${pinned ? 'on' : ''}" data-act="pin" title="${pinned ? '고정 풀기' : '고정'}">${I.star}</button>
      ${badge(w.app)}
      <div class="body"><div class="title">${esc(w.title)}</div><div class="meta">${esc(meta)}</div></div>
      ${acts ? `<div class="acts">${acts}</div>` : ''}
    </div>`;
  }

  function renderWin() {
    if (!S || ui.tab !== 'win') return;
    const q = ui.winQ.trim().toLowerCase();
    const hit = (w) => !q || (w.title + ' ' + w.app).toLowerCase().includes(q);
    const pins = S.settings.windowPins;
    let html = '';
    if (ui.winErr) html += `<div class="empty"><b>창 목록을 읽지 못했어요</b>${esc(ui.winErr)}${isMac() ? '<br>설정에서 「손쉬운 사용」 권한을 켜 주세요.' : ''}</div>`;
    const pinnedIds = new Set();
    const pinRows = pins
      .map((p, i) => {
        const w = matchPin(p);
        if (w) pinnedIds.add(w.id);
        const shown = w || p;
        return hit(shown) ? winRow(shown, { pinIndex: i, closed: !w }) : '';
      })
      .join('');
    if (pinRows) html += `<div class="group">${I.star} 고정</div>` + pinRows;
    const groups = new Map();
    for (const w of ui.wins) {
      if (pinnedIds.has(w.id) || !hit(w)) continue;
      if (!groups.has(w.app)) groups.set(w.app, []);
      groups.get(w.app).push(w);
    }
    for (const [app, list] of groups) {
      html += `<div class="group">${esc(app || '기타')} <span class="n">${list.length}</span></div>` + list.map((w) => winRow(w)).join('');
    }
    if (!html) html = `<div class="empty"><b>${q ? '찾는 창이 없어요' : '창을 불러오는 중…'}</b></div>`;
    const list = $('winList');
    const keep = list.scrollTop;
    list.innerHTML = html;
    list.scrollTop = keep;
  }

  $('winRefresh').onclick = () => loadWindows();
  $('winSearch').addEventListener('input', (e) => {
    ui.winQ = e.target.value;
    renderWin();
  });
  $('winSearch').addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      e.target.value = '';
      ui.winQ = '';
      renderWin();
      dropFocus();
    } else if (e.key === 'Enter') {
      const first = $('winList').querySelector('.row.win:not(.closed)');
      if (first) first.click();
    }
  });
  $('winList').addEventListener('click', async (e) => {
    const row = e.target.closest('.row.win');
    if (!row) return;
    const pinIndex = Number(row.dataset.pin);
    const id = row.dataset.wid;
    const act = e.target.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'unpin') return api['win:unpin'](pinIndex);
      if (a === 'pin') {
        if (pinIndex >= 0) return api['win:unpin'](pinIndex);
        const w = ui.wins.find((x) => x.id === id);
        if (w) api['win:pin'](w);
        return;
      }
      if (a === 'up' || a === 'down') {
        const order = S.settings.windowPins.map((_, i) => i);
        const j = a === 'up' ? pinIndex - 1 : pinIndex + 1;
        if (j < 0 || j >= order.length) return;
        [order[pinIndex], order[j]] = [order[j], order[pinIndex]];
        return api['win:reorderPins'](order);
      }
      return;
    }
    if (row.classList.contains('closed')) return;
    if (ui.focused) await dropFocus();
    await api['win:activate'](id);
    setTimeout(loadWindows, 400);
  });

  $('nextBtn').onclick = () => api['basket:pasteNext']();
  $('grabBtn').innerHTML = `${I.grab}담기`;
  $('shotBtn').innerHTML = `${I.camera}캡처`;
  $('clearDoneBtn').innerHTML = `${I.checkAll}쓴 것 비우기`;
  $('clearBtn').innerHTML = `${I.trash}전체 비우기`;
  $('grabBtn').onclick = () => api['basket:grab']();
  $('shotBtn').onclick = () => api['basket:screenshot']();
  $('clearDoneBtn').onclick = () => api['basket:clearDone']();
  $('clearBtn').onclick = () => api['basket:clear']();
  $('newBtn').onclick = () => openEditor(null);

  $('basketSelect').onclick = () => toggleSelecting('basket');
  $('libSelect').onclick = () => toggleSelecting('lib');
  function toggleSelecting(scope) {
    ui.selecting[scope] = !ui.selecting[scope];
    ui.sel[scope].clear();
    renderAll();
  }

  function handleSelBar(scope, e) {
    const b = e.target.closest('[data-sel]');
    if (!b) return;
    const ids = orderedSelection(scope);
    const a = b.dataset.sel;
    if (a === 'all') {
      const all = scope === 'basket' ? S.basket.items.map((x) => x.id) : libVisible().map((x) => x.id);
      if (ui.sel[scope].size === all.length) ui.sel[scope].clear();
      else all.forEach((i) => ui.sel[scope].add(i));
      return renderAll();
    }
    if (a === 'del') {
      api[scope === 'basket' ? 'basket:remove' : 'lib:remove'](ids);
      ui.sel[scope].clear();
      return;
    }
    api[scope === 'basket' ? 'basket:move' : 'lib:move'](ids, a);
  }
  $('basketSel').onclick = (e) => handleSelBar('basket', e);
  $('libSel').onclick = (e) => handleSelBar('lib', e);

  function orderedSelection(scope) {
    const list = scope === 'basket' ? S.basket.items : S.library.items;
    return list.filter((x) => ui.sel[scope].has(x.id)).map((x) => x.id);
  }

  // 바구니 목록
  $('basketList').addEventListener('click', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    const id = row.dataset.id;
    if (ui.selecting.basket) {
      ui.sel.basket.has(id) ? ui.sel.basket.delete(id) : ui.sel.basket.add(id);
      return renderAll();
    }
    const act = e.target.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'del') api['basket:remove']([id]);
      else if (a === 'up' || a === 'down') api['basket:move']([id], a);
      else if (a === 'save') api['basket:toLibrary'](id);
      else if (a === 'reveal') api['basket:reveal'](id);
      return;
    }
    api['basket:paste'](id);
  });
  $('basketList').addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    e.preventDefault();
    const id = row.dataset.id;
    const ids = ui.selecting.basket && ui.sel.basket.has(id) ? orderedSelection('basket') : [id];
    api['basket:menu'](ids);
  });

  // 보관함 목록
  $('libList').addEventListener('click', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    const id = row.dataset.id;
    if (ui.selecting.lib) {
      ui.sel.lib.has(id) ? ui.sel.lib.delete(id) : ui.sel.lib.add(id);
      return renderAll();
    }
    const act = e.target.closest('[data-act]');
    if (act) {
      const a = act.dataset.act;
      if (a === 'pin') api['lib:pin'](id);
      else if (a === 'edit') openEditor(id);
      else if (a === 'del') api['lib:remove']([id]);
      else if (a === 'up' || a === 'down') moveLibVisible(id, a);
      return;
    }
    usePrompt(id);
  });
  $('libList').addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    e.preventDefault();
    const id = row.dataset.id;
    const ids = ui.selecting.lib && ui.sel.lib.has(id) ? orderedSelection('lib') : [id];
    api['lib:menu'](ids);
  });

  // 카테고리로 걸러진 화면에서도 보이는 순서대로 한 칸씩 옮긴다.
  function moveLibVisible(id, dir) {
    const vis = libVisible().map((x) => x.id);
    const i = vis.indexOf(id);
    const j = dir === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= vis.length) return;
    [vis[i], vis[j]] = [vis[j], vis[i]];
    api['lib:reorder'](vis);
  }

  $('cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    const c = b.dataset.cat;
    if (c === '__add') return askName('새 카테고리', '', (name) => api['cat:add'](name));
    ui.cat = c;
    renderAll();
  });
  $('cats').addEventListener('contextmenu', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b || ['all', 'pinned', '__add'].includes(b.dataset.cat)) return;
    e.preventDefault();
    api['cat:menu'](b.dataset.cat);
  });
  $('sortSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (b) api['settings:set']({ libSort: b.dataset.sort });
  });

  $('search').addEventListener('input', (e) => {
    ui.q = e.target.value;
    renderLib();
  });
  $('search').addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      const first = libVisible()[0];
      if (first) usePrompt(first.id);
    } else if (e.key === 'Escape') {
      e.target.value = '';
      ui.q = '';
      renderLib();
      dropFocus();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('modal').hidden) closeModal();
  });

  // ---------------------------------------------------------------- 끌어서 순서 바꾸기
  const DRAG_TYPE = 'application/x-lulu-id';
  let dragScope = null;

  function setupReorder(listEl, scope) {
    listEl.addEventListener('dragstart', (e) => {
      const row = e.target.closest('.row');
      if (!row) return;
      dragScope = scope;
      const ids = ui.selecting[scope] && ui.sel[scope].has(row.dataset.id) ? orderedSelection(scope) : [row.dataset.id];
      e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
      e.dataTransfer.effectAllowed = 'move';
      ids.forEach((i) => listEl.querySelector(`.row[data-id="${CSS.escape(i)}"]`)?.classList.add('dragging'));
    });
    listEl.addEventListener('dragend', () => {
      dragScope = null;
      listEl.querySelectorAll('.dragging, .drop-before, .drop-after').forEach((x) => x.classList.remove('dragging', 'drop-before', 'drop-after'));
    });
    listEl.addEventListener('dragover', (e) => {
      if (dragScope !== scope) return;
      e.preventDefault();
      const row = e.target.closest('.row');
      listEl.querySelectorAll('.drop-before, .drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
      if (!row) return;
      const r = row.getBoundingClientRect();
      row.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-before' : 'drop-after');
    });
    listEl.addEventListener('drop', (e) => {
      if (dragScope !== scope) return;
      e.preventDefault();
      e.stopPropagation();
      const ids = JSON.parse(e.dataTransfer.getData(DRAG_TYPE) || '[]');
      const row = e.target.closest('.row');
      const all = scope === 'basket' ? S.basket.items.map((x) => x.id) : libVisible().map((x) => x.id);
      const rest = all.filter((i) => !ids.includes(i));
      let at = rest.length;
      if (row && !ids.includes(row.dataset.id)) {
        const r = row.getBoundingClientRect();
        at = rest.indexOf(row.dataset.id) + (e.clientY < r.top + r.height / 2 ? 0 : 1);
      } else if (row) return;
      rest.splice(at, 0, ...ids);
      api[scope === 'basket' ? 'basket:reorder' : 'lib:reorder'](rest);
    });
  }
  setupReorder($('basketList'), 'basket');
  setupReorder($('libList'), 'lib');

  // 카테고리 순서
  let catDrag = null;
  $('cats').addEventListener('dragstart', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    catDrag = b.dataset.cat;
    e.dataTransfer.setData('text/x-lulu-cat', catDrag);
  });
  $('cats').addEventListener('dragover', (e) => {
    if (!catDrag) return;
    e.preventDefault();
    $('cats').querySelectorAll('.drop-before, .drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
    const b = e.target.closest('[draggable="true"]');
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after');
  });
  $('cats').addEventListener('drop', (e) => {
    if (!catDrag) return;
    e.preventDefault();
    const b = e.target.closest('[draggable="true"]');
    const ids = S.library.categories.map((c) => c.id).filter((i) => i !== catDrag);
    if (b && b.dataset.cat !== catDrag) {
      const r = b.getBoundingClientRect();
      ids.splice(ids.indexOf(b.dataset.cat) + (e.clientX < r.left + r.width / 2 ? 0 : 1), 0, catDrag);
      api['cat:reorder'](ids);
    }
    catDrag = null;
  });
  $('cats').addEventListener('dragend', () => {
    catDrag = null;
    $('cats').querySelectorAll('.drop-before, .drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
  });

  // ---------------------------------------------------------------- 밖에서 끌어다 놓기
  let dragDepth = 0;
  const isExternal = (e) => !dragScope && !catDrag && [...e.dataTransfer.types].some((t) => t === 'Files' || t === 'text/plain' || t === 'text/uri-list');
  document.addEventListener('dragenter', (e) => {
    if (!isExternal(e)) return;
    dragDepth++;
    if (ui.tab !== 'basket') setTab('basket');
    $('dropHint').hidden = false;
  });
  document.addEventListener('dragleave', (e) => {
    if (!isExternal(e)) return;
    if (--dragDepth <= 0) {
      dragDepth = 0;
      $('dropHint').hidden = true;
    }
  });
  document.addEventListener('dragover', (e) => {
    if (isExternal(e)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  });
  document.addEventListener('drop', async (e) => {
    if (!isExternal(e)) return;
    e.preventDefault();
    dragDepth = 0;
    $('dropHint').hidden = true;
    const paths = [];
    const blobs = [];
    const texts = [];
    for (const f of e.dataTransfer.files) {
      const p = api.pathForFile(f);
      if (p) paths.push(p);
      else blobs.push({ name: f.name, type: f.type, data: await f.arrayBuffer() });
    }
    if (!paths.length && !blobs.length) {
      const t = e.dataTransfer.getData('text/plain');
      if (t) texts.push(t);
    }
    if (S.settings.collapsed) await api.collapse(false);
    await api['basket:drop']({ paths, blobs, texts });
  });

  // ---------------------------------------------------------------- 메인에서 오는 소식
  api.on('state', (s) => {
    S = s;
    document.body.dataset.theme = S.settings.theme || 'blue';
    // 지워진 항목은 선택에서 뺀다
    for (const scope of ['basket', 'lib']) {
      const live = new Set((scope === 'basket' ? S.basket.items : S.library.items).map((x) => x.id));
      for (const i of [...ui.sel[scope]]) if (!live.has(i)) ui.sel[scope].delete(i);
    }
    if (ui.cat !== 'all' && ui.cat !== 'pinned' && !S.library.categories.some((c) => c.id === ui.cat)) ui.cat = 'all';
    renderAll();
  });
  api.on('toast', showToast);
  api.on('captured', () => {
    const last = $('basketList').querySelector('.row:last-child');
    if (last && ui.tab === 'basket') {
      last.classList.add('flash');
      last.scrollIntoView({ block: 'nearest' });
    }
  });
  api.on('fill', (id) => {
    setTab('lib');
    usePrompt(id);
  });
  api.on('edit', (id) => openEditor(id));
  api.on('assign-key', (target) => {
    const it = S.library.items.find((x) => 'item:' + x.id === target);
    recordShortcut(target, it ? it.title : '');
  });
  api.on('rename-cat', (id) => {
    const c = S.library.categories.find((x) => x.id === id);
    if (c) askName('카테고리 이름 바꾸기', c.name, (name) => api['cat:rename'](id, name));
  });
  api.on('open-settings', () => openSettings());

  // 상대 시간 표시를 1분마다 새로 고친다
  setInterval(() => S && renderBasket(), 60000);

  api['get-state']().then((s) => {
    S = s;
    document.body.dataset.theme = S.settings.theme || 'blue';
    ui.tab = ['lib', 'win'].includes(s.settings.tab) ? s.settings.tab : 'basket';
    renderAll();
    if (ui.tab === 'win') loadWindows();
    if (s.settings.firstRun) {
      api['settings:set']({ firstRun: false });
      showToast({
        msg: `복사(${isMac() ? 'Cmd+C' : 'Ctrl+C'})하면 바구니에 담기고, 항목을 딸깍 누르면 쓰던 곳에 붙여넣어져요.`,
        long: true,
      });
    }
  });
}

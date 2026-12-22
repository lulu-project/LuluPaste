'use strict';
// 앱의 데이터(설정, 보관함, 바구니)를 읽고 쓰고 바꾸는 곳.
// Electron 없이도 동작하도록 만들어서 테스트에서 그대로 쓴다.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_SETTINGS = {
  autoCapture: true,      // Ctrl+C / Cmd+C 하면 바구니에 자동으로 담기
  autoPaste: true,        // 딸깍하면 원래 창에 바로 붙여넣기
  basketDays: 7,          // 바구니 자동 비움(일). 0이면 안 비움
  libraryDir: null,       // 보관함 파일 위치(구글 드라이브/iCloud 폴더로 바꾸면 두 컴퓨터가 같이 씀)
  side: 'right',          // 막대가 붙는 쪽
  collapsed: false,
  bounds: null,           // 막대를 펼쳤을 때의 위치와 크기
  openAtLogin: true,
  libSort: 'manual',      // manual | uses | recent
  tab: 'basket',
  shortcuts: { toggleBar: '', pasteNext: '', toggleCapture: '', clearBasket: '' },
  itemShortcuts: {},      // 보관함 항목 id → 단축키 (컴퓨터마다 따로)
  windowPins: [],         // 고정한 창 [{ id, proc, app, title }] (컴퓨터마다 따로)
  alwaysOnTop: true,      // 막대를 항상 다른 창 위에
  theme: 'blue',          // 막대 색: blue | green | gray | orange
  layout: 2,              // 막대 모양 판번호. 올라가면 예전 크기를 버리고 새 기본 크기로
  firstRun: true,
};

const SAMPLE_LIBRARY = () => {
  const cats = [
    { id: id(), name: '보고서' },
    { id: id(), name: '메일' },
    { id: id(), name: '기획' },
  ];
  return {
    version: 1,
    categories: cats,
    items: [
      {
        id: id(), cat: cats[0].id, pinned: true, uses: 0, lastUsed: 0, sample: true,
        title: '보고서 요약 (예시)',
        body: '아래 자료를 {보고 대상}에게 보고할 수 있게 한 페이지로 요약해줘.\n- 결론과 요청사항을 맨 위에\n- 숫자는 원문 그대로\n- 확인이 필요한 부분은 따로 표시\n\n[자료]\n',
      },
      {
        id: id(), cat: cats[1].id, pinned: true, uses: 0, lastUsed: 0, sample: true,
        title: '메일 회신 초안 (예시)',
        body: '아래 메일에 대한 회신 초안을 써줘. 받는 사람은 {받는 사람}이고, 정중하지만 짧게. 핵심 답변: {핵심 답변}\n\n[받은 메일]\n',
      },
      {
        id: id(), cat: cats[2].id, pinned: false, uses: 0, lastUsed: 0, sample: true,
        title: '공고 분석 (예시)',
        body: '아래 지원사업 공고를 읽고 지원 자격, 지원 내용, 마감일, 제출 서류를 표로 정리해줘. 우리 기관({기관명})이 지원할 수 있는지도 판단해줘.\n\n[공고]\n',
      },
    ],
  };
};

function id() {
  return crypto.randomUUID();
}

function hash(data) {
  return crypto.createHash('sha1').update(data).digest('hex');
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

// 일부 항목(ids)의 순서만 바꾸고, 나머지 항목의 자리는 그대로 둔다.
// 카테고리로 걸러진 목록에서 끌어 옮겨도 전체 순서가 망가지지 않게 하는 용도.
function reorderSubset(list, ids) {
  const set = new Set(ids);
  const byId = new Map(list.map((x) => [x.id, x]));
  const ordered = ids.filter((i) => byId.has(i)).map((i) => byId.get(i));
  let k = 0;
  return list.map((x) => (set.has(x.id) ? ordered[k++] : x));
}

// 고른 항목들을 순서를 유지한 채 맨 위나 맨 아래로 옮긴다.
function moveIds(list, ids, where) {
  const set = new Set(ids);
  const moving = list.filter((x) => set.has(x.id));
  const rest = list.filter((x) => !set.has(x.id));
  if (where === 'top') return [...moving, ...rest];
  if (where === 'bottom') return [...rest, ...moving];
  return list;
}

class State {
  constructor({ userDir, now = () => Date.now() }) {
    this.userDir = userDir;
    this.now = now;
    this.filesDir = path.join(userDir, 'basket-files');
    this.undoStack = [];
    this.libraryMtime = 0;
    this.load();
  }

  // ---------- 저장/불러오기 ----------
  settingsPath() {
    return path.join(this.userDir, 'settings.json');
  }
  basketPath() {
    return path.join(this.userDir, 'basket.json');
  }
  libraryPath() {
    return path.join(this.settings.libraryDir || this.userDir, 'lulupaste-library.json');
  }

  load() {
    fs.mkdirSync(this.filesDir, { recursive: true });
    const s = readJson(this.settingsPath(), {});
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...s,
      shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(s.shortcuts || {}) },
      itemShortcuts: { ...(s.itemShortcuts || {}) },
    };
    // 0.1.4: 막대를 세로로 길고 좁게 바꿨다. 예전 크기는 버리고, 눈이 아프던 주황 대신 차분한 색으로.
    if ((s.layout || 1) < DEFAULT_SETTINGS.layout) {
      this.settings.bounds = null;
      this.settings.layout = DEFAULT_SETTINGS.layout;
      if (!s.theme) this.settings.theme = DEFAULT_SETTINGS.theme;
    }
    this.basket = readJson(this.basketPath(), { version: 1, items: [] });
    if (!Array.isArray(this.basket.items)) this.basket.items = [];
    this.loadLibrary();
  }

  loadLibrary() {
    const file = this.libraryPath();
    if (fs.existsSync(file)) {
      this.library = readJson(file, null);
      if (!this.library || !Array.isArray(this.library.items)) {
        // 파일이 깨졌으면 덮어쓰지 않도록 옆에 따로 보관하고 새로 시작한다.
        try {
          fs.copyFileSync(file, `${file}.broken-${this.now()}`);
        } catch {}
        this.library = { version: 1, categories: [], items: [] };
      }
      this.library.categories = this.library.categories || [];
      this.libraryMtime = fs.statSync(file).mtimeMs;
    } else {
      this.library = SAMPLE_LIBRARY();
      this.saveLibrary();
    }
  }

  saveSettings() {
    writeJsonAtomic(this.settingsPath(), this.settings);
  }
  saveBasket() {
    writeJsonAtomic(this.basketPath(), this.basket);
  }
  saveLibrary() {
    const file = this.libraryPath();
    writeJsonAtomic(file, this.library);
    this.libraryMtime = fs.statSync(file).mtimeMs;
  }

  // 다른 컴퓨터가 같은 보관함 파일(구글 드라이브 등)을 고쳤으면 다시 읽는다.
  reloadLibraryIfChanged() {
    const file = this.libraryPath();
    try {
      const m = fs.statSync(file).mtimeMs;
      if (m > this.libraryMtime + 1) {
        const lib = readJson(file, null);
        if (lib && Array.isArray(lib.items)) {
          this.library = { categories: [], ...lib };
          this.libraryMtime = m;
          return true;
        }
      }
    } catch {}
    return false;
  }

  setLibraryDir(dir) {
    const oldFile = this.libraryPath();
    this.settings.libraryDir = dir || null;
    const newFile = this.libraryPath();
    if (oldFile !== newFile) {
      if (fs.existsSync(newFile)) {
        // 그 폴더에 이미 보관함이 있으면(다른 컴퓨터에서 만든 것) 그걸 쓴다.
        this.loadLibrary();
      } else {
        this.saveLibrary();
      }
    }
    this.saveSettings();
  }

  setSettings(patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (!(k in DEFAULT_SETTINGS) || k === 'libraryDir') continue;
      this.settings[k] = v;
    }
    this.saveSettings();
  }

  // ---------- 되돌리기 ----------
  snapshot() {
    this.undoStack.push({
      basket: JSON.parse(JSON.stringify(this.basket)),
      library: JSON.parse(JSON.stringify(this.library)),
    });
    if (this.undoStack.length > 20) this.undoStack.shift();
  }

  undo() {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    this.basket = snap.basket;
    this.library = snap.library;
    this.saveBasket();
    this.saveLibrary();
    return true;
  }

  // ---------- 바구니 ----------
  basketItem(itemId) {
    return this.basket.items.find((x) => x.id === itemId);
  }

  basketFindKey(key) {
    return this.basket.items.find((x) => x.key === key);
  }

  // 같은 걸 또 담으면 새로 쌓지 않고 맨 뒤로 옮긴다.
  basketAdd(item) {
    const existing = item.key && this.basketFindKey(item.key);
    if (existing) {
      this.basket.items = this.basket.items.filter((x) => x !== existing);
      existing.done = false;
      existing.createdAt = this.now();
      this.basket.items.push(existing);
      this.saveBasket();
      return existing;
    }
    const full = { id: id(), done: false, createdAt: this.now(), ...item };
    this.basket.items.push(full);
    this.saveBasket();
    return full;
  }

  basketRemove(ids) {
    const set = new Set(ids);
    if (!this.basket.items.some((x) => set.has(x.id))) return 0;
    this.snapshot();
    const before = this.basket.items.length;
    this.basket.items = this.basket.items.filter((x) => !set.has(x.id));
    this.saveBasket();
    return before - this.basket.items.length;
  }

  basketClear() {
    if (!this.basket.items.length) return 0;
    this.snapshot();
    const n = this.basket.items.length;
    this.basket.items = [];
    this.saveBasket();
    return n;
  }

  basketClearDone() {
    const n = this.basket.items.filter((x) => x.done).length;
    if (!n) return 0;
    this.snapshot();
    this.basket.items = this.basket.items.filter((x) => !x.done);
    this.saveBasket();
    return n;
  }

  // 붙여넣은(✓) 항목을 아직 안 쓴 항목보다 아래로 옮기면 ✓를 풀어 다시 차례에 넣는다.
  normalizeDone() {
    let seenPending = false;
    for (const x of this.basket.items) {
      if (!x.done) seenPending = true;
      else if (seenPending) x.done = false;
    }
  }

  basketReorder(ids) {
    this.snapshot();
    this.basket.items = reorderSubset(this.basket.items, ids);
    this.normalizeDone();
    this.saveBasket();
  }

  basketMove(ids, where) {
    this.snapshot();
    const items = this.basket.items;
    if (where === 'up' || where === 'down') {
      const arr = items.slice();
      const set = new Set(ids);
      if (where === 'up') {
        for (let i = 1; i < arr.length; i++) {
          if (set.has(arr[i].id) && !set.has(arr[i - 1].id)) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
        }
      } else {
        for (let i = arr.length - 2; i >= 0; i--) {
          if (set.has(arr[i].id) && !set.has(arr[i + 1].id)) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
        }
      }
      this.basket.items = arr;
    } else if (where === 'next') {
      // 바로 다음에 붙여넣을 자리(✓ 항목들 바로 뒤)로 옮긴다.
      const set = new Set(ids);
      const moving = items.filter((x) => set.has(x.id));
      moving.forEach((x) => (x.done = false));
      const rest = items.filter((x) => !set.has(x.id));
      const firstPending = rest.findIndex((x) => !x.done);
      const at = firstPending === -1 ? rest.length : firstPending;
      this.basket.items = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
    } else {
      this.basket.items = moveIds(items, ids, where);
    }
    this.normalizeDone();
    this.saveBasket();
  }

  basketSetDone(itemId, done) {
    const it = this.basketItem(itemId);
    if (!it) return;
    it.done = !!done;
    this.saveBasket();
  }

  nextPending() {
    return this.basket.items.find((x) => !x.done);
  }

  // 오래된 바구니 항목 지우기
  expireBasket() {
    const days = Number(this.settings.basketDays) || 0;
    if (days <= 0) return 0;
    const cutoff = this.now() - days * 86400000;
    const before = this.basket.items.length;
    this.basket.items = this.basket.items.filter((x) => x.createdAt >= cutoff);
    const n = before - this.basket.items.length;
    if (n) this.saveBasket();
    return n;
  }

  // 바구니에도, 되돌리기 기록에도 없는 그림 파일은 지운다.
  cleanOrphanFiles() {
    const used = new Set();
    const collect = (b) => b.items.forEach((x) => x.image && used.add(x.image));
    collect(this.basket);
    this.undoStack.forEach((s) => collect(s.basket));
    let removed = 0;
    for (const f of fs.readdirSync(this.filesDir)) {
      if (!used.has(f)) {
        try {
          fs.unlinkSync(path.join(this.filesDir, f));
          removed++;
        } catch {}
      }
    }
    return removed;
  }

  // ---------- 보관함 ----------
  libItem(itemId) {
    return this.library.items.find((x) => x.id === itemId);
  }

  libSave(data) {
    const title = String(data.title || '').trim();
    const body = String(data.body || '');
    if (!body.trim()) return null;
    const fallbackTitle = body.trim().split('\n')[0].slice(0, 40);
    if (data.id && this.libItem(data.id)) {
      const it = this.libItem(data.id);
      it.title = title || fallbackTitle;
      it.body = body;
      it.cat = data.cat || null;
      delete it.sample;
      this.saveLibrary();
      return it;
    }
    const it = {
      id: id(),
      title: title || fallbackTitle,
      body,
      cat: data.cat || null,
      pinned: !!data.pinned,
      uses: 0,
      lastUsed: 0,
    };
    this.library.items.unshift(it);
    this.saveLibrary();
    return it;
  }

  libRemove(ids) {
    const set = new Set(ids);
    if (!this.library.items.some((x) => set.has(x.id))) return 0;
    this.snapshot();
    const before = this.library.items.length;
    this.library.items = this.library.items.filter((x) => !set.has(x.id));
    this.saveLibrary();
    return before - this.library.items.length;
  }

  libClear() {
    if (!this.library.items.length) return 0;
    this.snapshot();
    const n = this.library.items.length;
    this.library.items = [];
    this.saveLibrary();
    return n;
  }

  libReorder(ids) {
    this.snapshot();
    this.library.items = reorderSubset(this.library.items, ids);
    this.saveLibrary();
  }

  libMove(ids, where) {
    this.snapshot();
    const arr = this.library.items.slice();
    const set = new Set(ids);
    if (where === 'up') {
      for (let i = 1; i < arr.length; i++) {
        if (set.has(arr[i].id) && !set.has(arr[i - 1].id)) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
      }
      this.library.items = arr;
    } else if (where === 'down') {
      for (let i = arr.length - 2; i >= 0; i--) {
        if (set.has(arr[i].id) && !set.has(arr[i + 1].id)) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
      }
      this.library.items = arr;
    } else {
      this.library.items = moveIds(arr, ids, where);
    }
    this.saveLibrary();
  }

  libSetCat(ids, cat) {
    const set = new Set(ids);
    this.library.items.forEach((x) => set.has(x.id) && (x.cat = cat || null));
    this.saveLibrary();
  }

  libTogglePin(itemId) {
    const it = this.libItem(itemId);
    if (!it) return;
    it.pinned = !it.pinned;
    this.saveLibrary();
  }

  libRecordUse(itemId) {
    const it = this.libItem(itemId);
    if (!it) return;
    it.uses = (it.uses || 0) + 1;
    it.lastUsed = this.now();
    this.saveLibrary();
  }

  catAdd(name) {
    name = String(name || '').trim();
    if (!name) return null;
    const c = { id: id(), name };
    this.library.categories.push(c);
    this.saveLibrary();
    return c;
  }

  catRename(catId, name) {
    const c = this.library.categories.find((x) => x.id === catId);
    name = String(name || '').trim();
    if (!c || !name) return;
    c.name = name;
    this.saveLibrary();
  }

  catRemove(catId) {
    this.snapshot();
    this.library.categories = this.library.categories.filter((x) => x.id !== catId);
    this.library.items.forEach((x) => x.cat === catId && (x.cat = null));
    this.saveLibrary();
  }

  catReorder(ids) {
    this.library.categories = reorderSubset(this.library.categories, ids);
    this.saveLibrary();
  }
}

// {기관명} 같은 빈칸 이름을 순서대로, 중복 없이 뽑는다.
function findVariables(body) {
  const names = [];
  for (const m of String(body).matchAll(/\{([^{}\n]{1,30})\}/g)) {
    const n = m[1].trim();
    if (n && !names.includes(n)) names.push(n);
  }
  return names;
}

function fillVariables(body, values) {
  return String(body).replace(/\{([^{}\n]{1,30})\}/g, (all, n) => {
    const v = values[n.trim()];
    return v === undefined || v === '' ? all : v;
  });
}

module.exports = { State, DEFAULT_SETTINGS, reorderSubset, findVariables, fillVariables, hash };

'use strict';
const {
  app,
  BrowserWindow,
  ipcMain,
  clipboard,
  nativeImage,
  Tray,
  Menu,
  globalShortcut,
  screen,
  dialog,
  shell,
  systemPreferences,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { State, hash } = require('./state');
const { Platform, IS_WIN, IS_MAC, sleep } = require('./platform');

app.setName('LuluPaste');
if (process.env.LULU_USER_DIR) app.setPath('userData', process.env.LULU_USER_DIR);
if (IS_WIN) app.setAppUserModelId('org.luluproject.lulupaste');

const BUNDLE_ID = 'org.luluproject.lulupaste';
const ASSETS = path.join(__dirname, '..', '..', 'assets');
const COLLAPSED = { width: 30, height: 132 };
const DEFAULT_SIZE = { width: 264, height: 900 }; // 세로로 길고 좁게. 높이는 화면에 맞춰 줄어든다
const MIN_W = 220;

if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

let state, platform, win, tray;
let focusMode = false; // 막대가 키보드 입력을 받는 중인지(검색, 편집)
let selfWrite = { key: null, at: 0 }; // 우리가 클립보드에 쓴 것은 다시 담지 않는다
let forceCaptureUntil = 0; // 📥 담기, 📸 캡처 직후에는 자동 담기가 꺼져 있어도 담는다
let grabWaiting = null;

const inboxDir = () => path.join(app.getPath('userData'), 'inbox');
const logFile = () => path.join(app.getPath('userData'), 'lulupaste.log');

// 문제를 찾을 수 있게 남기는 기록. 복사한 내용 자체는 적지 않는다.
function log(...parts) {
  try {
    const f = logFile();
    if (fs.existsSync(f) && fs.statSync(f).size > 1024 * 1024) fs.renameSync(f, f + '.old');
    const line = parts.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
    fs.appendFileSync(f, `${new Date().toISOString()} ${line}\n`);
  } catch {}
}
let lastCapture = { at: 0, result: '' };

// ---------------------------------------------------------------- 상태를 화면에 보내기
function imageUrl(file) {
  return pathToFileURL(path.join(state.filesDir, file)).href;
}

function publicState() {
  return {
    platform: platform.name,
    settings: state.settings,
    library: state.library,
    basket: {
      items: state.basket.items.map((x) => {
        const out = { ...x };
        if (x.kind === 'image') out.url = imageUrl(x.image);
        if (x.kind === 'files') out.missing = x.paths.filter((p) => !fs.existsSync(p)).length;
        return out;
      }),
    },
    canUndo: state.undoStack.length > 0,
    libraryFile: state.libraryPath(),
  };
}

function push() {
  if (win && !win.isDestroyed()) win.webContents.send('state', publicState());
  updateTray();
}

function toast(msg, opts = {}) {
  if (win && !win.isDestroyed()) win.webContents.send('toast', { msg, ...opts });
}

// ---------------------------------------------------------------- 창
function workAreaFor(bounds) {
  return (bounds ? screen.getDisplayMatching(bounds) : screen.getPrimaryDisplay()).workArea;
}

function expandedBounds() {
  const b = state.settings.bounds;
  if (b) {
    const wa = workAreaFor(b);
    // 화면 밖으로 나가 있으면 안으로 들인다(모니터를 뺐을 때 등)
    const width = Math.min(Math.max(b.width, MIN_W), wa.width);
    const height = Math.min(Math.max(b.height, 320), wa.height);
    const x = Math.min(Math.max(b.x, wa.x), wa.x + wa.width - width);
    const y = Math.min(Math.max(b.y, wa.y), wa.y + wa.height - height);
    return { x, y, width, height };
  }
  const wa = workAreaFor();
  const height = Math.min(DEFAULT_SIZE.height, wa.height - 24);
  const width = DEFAULT_SIZE.width;
  const x = state.settings.side === 'left' ? wa.x + 8 : wa.x + wa.width - width - 8;
  return { x, y: Math.round(wa.y + (wa.height - height) / 2), width, height };
}

function collapsedBounds() {
  const e = expandedBounds();
  const wa = workAreaFor(e);
  const left = e.x + e.width / 2 < wa.x + wa.width / 2;
  const y = Math.round(Math.min(Math.max(e.y + 40, wa.y), wa.y + wa.height - COLLAPSED.height));
  return {
    x: left ? wa.x : wa.x + wa.width - COLLAPSED.width,
    y,
    width: COLLAPSED.width,
    height: COLLAPSED.height,
  };
}

function applyCollapsed() {
  if (!win) return;
  const c = state.settings.collapsed;
  win.setResizable(!c);
  if (!c) win.setMinimumSize(280, 320);
  else win.setMinimumSize(COLLAPSED.width, COLLAPSED.height);
  win.setBounds(c ? collapsedBounds() : expandedBounds());
}

function createWindow() {
  const b = state.settings.collapsed ? collapsedBounds() : expandedBounds();
  win = new BrowserWindow({
    ...b,
    frame: false,
    resizable: !state.settings.collapsed,
    minWidth: state.settings.collapsed ? COLLAPSED.width : MIN_W,
    minHeight: state.settings.collapsed ? COLLAPSED.height : 320,
    alwaysOnTop: state.settings.alwaysOnTop,
    skipTaskbar: state.settings.alwaysOnTop,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    // 막대를 눌러도 쓰던 창의 커서가 그대로 있도록, 평소엔 포커스를 받지 않는다.
    focusable: false,
    show: false,
    hasShadow: true,
    roundedCorners: true,
    backgroundColor: '#f4f4f2',
    ...(IS_MAC ? { type: 'panel' } : {}),
    title: 'LuluPaste',
    icon: path.join(ASSETS, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });
  applyOnTop();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());

  let saveTimer;
  const remember = () => {
    if (state.settings.collapsed) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!win || win.isDestroyed() || state.settings.collapsed) return;
      state.setSettings({ bounds: win.getBounds() });
    }, 400);
  };
  win.on('moved', remember);
  win.on('resized', remember);
  win.on('blur', () => {
    if (focusMode) {
      focusMode = false;
      win.setFocusable(false);
      win.webContents.send('focus-lost');
    }
  });
  win.on('closed', () => (win = null));
}

function showBar() {
  if (!win) return createWindow();
  win.showInactive();
}

// 「항상 위에」를 끄면 다른 창 뒤로 갈 수 있으니, 작업 표시줄에서 찾을 수 있게 한다.
function applyOnTop() {
  if (!win) return;
  const on = !!state.settings.alwaysOnTop;
  win.setAlwaysOnTop(on, 'floating');
  if (!IS_MAC) win.setSkipTaskbar(on);
  if (IS_MAC) win.setVisibleOnAllWorkspaces(on, { visibleOnFullScreen: on });
}

function toggleBar() {
  if (!win) return createWindow();
  if (!win.isVisible()) {
    win.showInactive();
    if (state.settings.collapsed) setCollapsed(false);
    return;
  }
  // 다른 창 뒤에 숨어 있으면 접지 말고 앞으로 꺼낸다.
  if (!state.settings.alwaysOnTop && !state.settings.collapsed) {
    win.moveTop();
    win.showInactive();
    return;
  }
  setCollapsed(!state.settings.collapsed);
}

function setCollapsed(c) {
  state.setSettings({ collapsed: !!c });
  applyCollapsed();
  push();
}

// ---------------------------------------------------------------- 포커스 주고받기
async function wantFocus() {
  if (!win || focusMode) return;
  focusMode = true;
  await platform.rememberForeground();
  win.setFocusable(true);
  if (IS_MAC) app.focus({ steal: true });
  win.focus();
}

async function releaseFocus() {
  if (!win || !focusMode) return;
  focusMode = false;
  win.setFocusable(false);
  win.webContents.send('focus-lost');
  if (IS_WIN) {
    await platform.restoreForeground();
  } else if (IS_MAC) {
    // 앱을 잠깐 숨기면 macOS가 원래 쓰던 앱으로 돌아간다. 막대는 바로 다시 띄운다.
    app.hide();
    await sleep(150);
    win.showInactive();
  } else {
    win.blur();
  }
  await sleep(120);
}

// ---------------------------------------------------------------- 붙여넣기
let macAccessWarned = false;

async function pasteFlow(write, { fromShortcut = false } = {}) {
  // 막대가 키보드를 받고 있으면(검색 중이거나, 운영체제가 막대를 앞으로 가져온 경우) 먼저 원래 창으로 돌려준다.
  if (win && !focusMode && win.isFocused()) focusMode = true;
  const wasFocused = focusMode;
  await write();
  if (!state.settings.autoPaste) {
    if (wasFocused) await releaseFocus();
    toast('복사했어요. 원하는 곳에 붙여넣으세요.');
    return true;
  }
  if (IS_MAC && !systemPreferences.isTrustedAccessibilityClient(false)) {
    if (!macAccessWarned) {
      macAccessWarned = true;
      systemPreferences.isTrustedAccessibilityClient(true); // 허용 창 띄우기
    }
    if (wasFocused) await releaseFocus();
    toast('복사까지 했어요. 자동 붙여넣기는 「손쉬운 사용」에서 LuluPaste를 켜면 돼요.', { long: true });
    return true;
  }
  if (wasFocused) await releaseFocus();
  else if (!fromShortcut) await sleep(30);
  const ok = await platform.sendPaste();
  if (!ok) toast('복사까지 했어요. 붙여넣기는 오른쪽 클릭 → 붙여넣기로 해 주세요.', { long: true });
  return ok;
}

function markSelf(key) {
  selfWrite = { key, at: Date.now() };
}

async function writeBasketItem(it) {
  if (it.kind === 'text') {
    markSelf(it.key);
    clipboard.writeText(it.text);
  } else if (it.kind === 'image') {
    markSelf(it.key);
    clipboard.writeImage(nativeImage.createFromPath(path.join(state.filesDir, it.image)));
  } else if (it.kind === 'files') {
    const exist = it.paths.filter((p) => fs.existsSync(p));
    if (!exist.length) throw new Error('missing');
    markSelf('f:' + exist.join('\n'));
    await platform.writeFiles(exist);
  }
}

async function pasteBasket(itemId, opts) {
  const it = state.basketItem(itemId);
  if (!it) return;
  try {
    await pasteFlow(() => writeBasketItem(it), opts);
  } catch (e) {
    if (e.message === 'missing') return toast('원본 파일이 없어요. 옮겨졌거나 지워진 것 같아요.');
    console.error(e);
    return toast('붙여넣지 못했어요: ' + e.message);
  }
  state.basketSetDone(itemId, true);
  push();
}

async function pasteNext(opts) {
  const it = state.nextPending();
  if (!it) return toast('붙여넣을 항목이 없어요.');
  return pasteBasket(it.id, opts);
}

async function pasteText(text, { libId, fromShortcut } = {}) {
  await pasteFlow(() => {
    markSelf('t:' + hash(text));
    clipboard.writeText(text);
  }, { fromShortcut });
  if (libId) {
    state.libRecordUse(libId);
    push();
  }
}

// ---------------------------------------------------------------- 자동 담기
async function readClipboardItem() {
  const files = await platform.readFiles();
  if (files.length) {
    return { kind: 'files', paths: files, key: 'f:' + files.join('\n') };
  }
  const text = clipboard.readText();
  if (text && text.trim()) {
    return { kind: 'text', text, key: 't:' + hash(text) };
  }
  const img = clipboard.readImage();
  if (!img.isEmpty()) {
    const png = img.toPNG();
    const key = 'i:' + hash(png);
    const existing = state.basketFindKey(key);
    if (existing) return { kind: 'image', key, image: existing.image };
    const file = `${Date.now()}-${key.slice(2, 10)}.png`;
    fs.writeFileSync(path.join(state.filesDir, file), png);
    const { width, height } = img.getSize();
    return { kind: 'image', key, image: file, w: width, h: height };
  }
  return null;
}

async function onClipboardChange() {
  const skip = (why) => {
    lastCapture = { at: Date.now(), result: why };
    log('capture skipped:', why);
  };
  const forced = Date.now() < forceCaptureUntil;
  if (!state.settings.autoCapture && !forced) return skip('자동 담기 꺼짐');
  if (platform.isConcealed()) return skip('비밀번호 등 숨김 표시가 된 복사');
  // 막대에서 붙여넣으려고 우리가 방금 클립보드에 쓴 것은 다시 담지 않는다.
  const sinceSelf = Date.now() - selfWrite.at;
  if (sinceSelf < 1500) return skip('막대에서 붙여넣은 것');
  let item;
  try {
    item = await readClipboardItem();
  } catch (e) {
    log('read clipboard error', e && e.stack ? e.stack : String(e));
    return skip('클립보드 읽기 오류: ' + e.message);
  }
  if (!item) return skip('담을 수 있는 내용 없음 (형식: ' + clipboard.availableFormats().join(', ') + ')');
  if (item.key === selfWrite.key && sinceSelf < 4000) return skip('막대에서 붙여넣은 것');
  lastCapture = { at: Date.now(), result: '담음: ' + item.kind };
  log('captured', item.kind, item.kind === 'text' ? item.text.length + ' chars' : '');
  forceCaptureUntil = 0;
  if (grabWaiting) {
    clearTimeout(grabWaiting);
    grabWaiting = null;
  }
  state.basketAdd(item);
  push();
  if (win) win.webContents.send('captured');
}

// 📥 담기: 다른 창에서 선택해 둔 것을 복사 키로 가져온다.
async function grab() {
  if (win && !focusMode && win.isFocused()) focusMode = true;
  if (focusMode) await releaseFocus();
  forceCaptureUntil = Date.now() + 2500;
  const ok = await platform.sendCopy();
  if (!ok) return toast('가져오지 못했어요. 그냥 복사(Ctrl+C / Cmd+C)해도 바구니에 담겨요.');
  clearTimeout(grabWaiting);
  grabWaiting = setTimeout(() => {
    grabWaiting = null;
    toast('선택된 글이 없는 것 같아요. 글을 드래그로 선택한 뒤 다시 눌러 주세요.');
  }, 2500);
}

async function screenshot() {
  forceCaptureUntil = Date.now() + 120000;
  const ok = await platform.screenshot();
  if (!ok) toast('화면 캡처를 열지 못했어요.');
}

// 끌어다 놓은 것 담기
function addDropped({ paths = [], texts = [], blobs = [] }) {
  if (paths.length) {
    state.basketAdd({ kind: 'files', paths, key: 'f:' + paths.join('\n') });
  }
  for (const b of blobs) {
    const buf = Buffer.from(b.data);
    if (buf.length > 100 * 1024 * 1024) {
      toast('100MB가 넘는 파일은 담지 않아요.');
      continue;
    }
    const img = b.type && b.type.startsWith('image/') ? nativeImage.createFromBuffer(buf) : null;
    if (img && !img.isEmpty()) {
      const png = img.toPNG();
      const key = 'i:' + hash(png);
      let file = state.basketFindKey(key)?.image;
      if (!file) {
        file = `${Date.now()}-${key.slice(2, 10)}.png`;
        fs.writeFileSync(path.join(state.filesDir, file), png);
      }
      const { width, height } = img.getSize();
      state.basketAdd({ kind: 'image', key, image: file, w: width, h: height });
    } else {
      // 경로가 없는 파일(웹에서 끌어온 것 등)은 복사해서 보관한다.
      const dir = path.join(app.getPath('userData'), 'dropped');
      fs.mkdirSync(dir, { recursive: true });
      const safe = String(b.name || 'file').replace(/[\\/:*?"<>|]/g, '_');
      const p = path.join(dir, `${Date.now()}-${safe}`);
      fs.writeFileSync(p, buf);
      state.basketAdd({ kind: 'files', paths: [p], key: 'f:' + p });
    }
  }
  for (const t of texts) {
    if (t && t.trim()) state.basketAdd({ kind: 'text', text: t, key: 't:' + hash(t) });
  }
  push();
}

// 오른쪽 클릭 메뉴(탐색기·Finder)로 들어온 것
function addFromCommandLine(argv) {
  const i = argv.indexOf('--lulu-add');
  if (i >= 0 && argv[i + 1]) {
    const p = argv[i + 1];
    state.basketAdd({ kind: 'files', paths: [p], key: 'f:' + p });
    push();
    return true;
  }
  return false;
}

function processInbox() {
  const dir = inboxDir();
  let names;
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith('.files') || n.endsWith('.txt'));
  } catch {
    return;
  }
  if (!names.length) return;
  const withTime = names.map((n) => ({ n, t: fs.statSync(path.join(dir, n)).mtimeMs })).sort((a, b) => a.t - b.t || a.n.localeCompare(b.n));
  for (const { n } of withTime) {
    const p = path.join(dir, n);
    try {
      const body = fs.readFileSync(p, 'utf8');
      if (n.endsWith('.files')) {
        const paths = body.split('\n').filter(Boolean);
        if (paths.length) state.basketAdd({ kind: 'files', paths, key: 'f:' + paths.join('\n') });
      } else if (body.trim()) {
        state.basketAdd({ kind: 'text', text: body, key: 't:' + hash(body) });
      }
    } catch {}
    try {
      fs.unlinkSync(p);
    } catch {}
  }
  push();
}

// ---------------------------------------------------------------- 단축키
const ACTIONS = {
  toggleBar: () => toggleBar(),
  pasteNext: () => pasteNext({ fromShortcut: true }),
  toggleCapture: () => {
    state.setSettings({ autoCapture: !state.settings.autoCapture });
    push();
  },
  clearBasket: () => {
    if (state.basketClear()) toast('바구니를 비웠어요.', { undo: true });
    push();
  },
};

function libShortcut(libId) {
  const it = state.libItem(libId);
  if (!it) return;
  // 빈칸이 있는 프롬프트는 막대에서 채우게 한다.
  if (/\{[^{}\n]{1,30}\}/.test(it.body)) {
    if (state.settings.collapsed) setCollapsed(false);
    showBar();
    win.webContents.send('fill', libId);
    return;
  }
  pasteText(it.body, { libId, fromShortcut: true });
}

function registerShortcuts() {
  globalShortcut.unregisterAll();
  const failed = [];
  for (const [name, accel] of Object.entries(state.settings.shortcuts)) {
    if (!accel || !ACTIONS[name]) continue;
    try {
      if (!globalShortcut.register(accel, ACTIONS[name])) failed.push(accel);
    } catch {
      failed.push(accel);
    }
  }
  for (const [libId, accel] of Object.entries(state.settings.itemShortcuts)) {
    if (!accel) continue;
    if (!state.libItem(libId)) continue;
    try {
      if (!globalShortcut.register(accel, () => libShortcut(libId))) failed.push(accel);
    } catch {
      failed.push(accel);
    }
  }
  return failed;
}

function allAssigned(exceptKey) {
  const out = [];
  for (const [k, v] of Object.entries(state.settings.shortcuts)) if (v && k !== exceptKey) out.push(v);
  for (const [k, v] of Object.entries(state.settings.itemShortcuts)) if (v && 'item:' + k !== exceptKey) out.push(v);
  return out;
}

function setShortcut(target, accel) {
  accel = accel || '';
  if (accel && allAssigned(target).includes(accel)) {
    return { ok: false, message: '이미 다른 동작에 쓰고 있는 단축키예요.' };
  }
  if (accel) {
    // 다른 앱이 쓰고 있는지 미리 등록해 본다.
    globalShortcut.unregisterAll();
    let ok = false;
    try {
      ok = globalShortcut.register(accel, () => {});
    } catch {}
    globalShortcut.unregisterAll();
    if (!ok) {
      registerShortcuts();
      return { ok: false, message: '이미 사용 중이거나 쓸 수 없는 조합이에요. 다른 조합을 골라 주세요.' };
    }
  }
  if (target.startsWith('item:')) {
    const libId = target.slice(5);
    const map = { ...state.settings.itemShortcuts };
    if (accel) map[libId] = accel;
    else delete map[libId];
    state.setSettings({ itemShortcuts: map });
  } else {
    state.setSettings({ shortcuts: { ...state.settings.shortcuts, [target]: accel } });
  }
  registerShortcuts();
  push();
  return { ok: true };
}

// ---------------------------------------------------------------- 트레이
function trayImage() {
  if (IS_MAC) {
    const img = nativeImage.createFromPath(path.join(ASSETS, 'trayTemplate.png'));
    img.setTemplateImage(true);
    return img;
  }
  return nativeImage.createFromPath(path.join(ASSETS, 'tray.png'));
}

function updateTray() {
  if (!tray) return;
  const pinned = state.library.items.filter((x) => x.pinned).slice(0, 10);
  const pending = state.basket.items.filter((x) => !x.done).length;
  const menu = Menu.buildFromTemplate([
    { label: '고정 프롬프트 (누르면 복사)', enabled: false },
    ...(pinned.length
      ? pinned.map((it) => ({
          label: it.title.length > 30 ? it.title.slice(0, 30) + '…' : it.title,
          click: () => {
            markSelf('t:' + hash(it.body));
            clipboard.writeText(it.body);
            state.libRecordUse(it.id);
            push();
          },
        }))
      : [{ label: '  (★ 고정한 프롬프트가 없어요)', enabled: false }]),
    { type: 'separator' },
    { label: `바구니: 남은 항목 ${pending}개`, enabled: false },
    { label: '막대 보이기 / 접기', click: () => toggleBar() },
    {
      label: 'Ctrl+C / Cmd+C 하면 자동 담기',
      type: 'checkbox',
      checked: !!state.settings.autoCapture,
      click: (mi) => {
        state.setSettings({ autoCapture: mi.checked });
        push();
      },
    },
    { label: '설정', click: () => openSettings() },
    { type: 'separator' },
    { label: 'LuluPaste 끝내기', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`LuluPaste — 바구니 ${pending}개`);
}

function createTray() {
  tray = new Tray(trayImage());
  if (IS_WIN) tray.on('click', () => toggleBar());
  updateTray();
}

function openSettings() {
  if (state.settings.collapsed) setCollapsed(false);
  showBar();
  win.webContents.send('open-settings');
}

// ---------------------------------------------------------------- 항목 오른쪽 클릭 메뉴
function basketMenu(ids) {
  const one = ids.length === 1 ? state.basketItem(ids[0]) : null;
  const t = [];
  if (one) {
    t.push({ label: '붙여넣기', click: () => pasteBasket(one.id) });
    t.push({ label: one.done ? '✓ 표시 풀기' : '✓ 붙여넣은 것으로 표시', click: () => (state.basketSetDone(one.id, !one.done), push()) });
  }
  t.push({ type: 'separator' });
  t.push({ label: '다음 차례로', click: () => (state.basketMove(ids, 'next'), push()) });
  t.push({ label: '맨 위로', click: () => (state.basketMove(ids, 'top'), push()) });
  t.push({ label: '맨 아래로', click: () => (state.basketMove(ids, 'bottom'), push()) });
  if (one && one.kind === 'text') {
    t.push({ type: 'separator' });
    t.push({ label: '보관함에 저장', click: () => toLibrary(one.id) });
  }
  if (one && one.kind === 'files') {
    t.push({ type: 'separator' });
    t.push({ label: '폴더에서 보기', click: () => shell.showItemInFolder(one.paths[0]) });
  }
  t.push({ type: 'separator' });
  t.push({ label: ids.length > 1 ? `${ids.length}개 삭제` : '삭제', click: () => removeBasket(ids) });
  return t;
}

function libMenu(ids) {
  const one = ids.length === 1 ? state.libItem(ids[0]) : null;
  const t = [];
  if (one) {
    t.push({ label: '붙여넣기', click: () => win.webContents.send('fill', one.id) });
    t.push({ label: '수정', click: () => win.webContents.send('edit', one.id) });
    t.push({ label: one.pinned ? '★ 고정 풀기' : '★ 고정', click: () => (state.libTogglePin(one.id), push()) });
    t.push({ label: '단축키 지정', click: () => win.webContents.send('assign-key', 'item:' + one.id) });
  }
  t.push({ type: 'separator' });
  t.push({ label: '맨 위로', click: () => (state.libMove(ids, 'top'), push()) });
  t.push({ label: '맨 아래로', click: () => (state.libMove(ids, 'bottom'), push()) });
  t.push({
    label: '카테고리 옮기기',
    submenu: [
      { label: '(없음)', click: () => (state.libSetCat(ids, null), push()) },
      ...state.library.categories.map((c) => ({ label: c.name, click: () => (state.libSetCat(ids, c.id), push()) })),
    ],
  });
  t.push({ type: 'separator' });
  t.push({ label: ids.length > 1 ? `${ids.length}개 삭제` : '삭제', click: () => removeLib(ids) });
  return t;
}

function catMenu(catId) {
  return [
    { label: '이름 바꾸기', click: () => win.webContents.send('rename-cat', catId) },
    {
      label: '카테고리 삭제 (안의 프롬프트는 남아요)',
      click: () => {
        state.catRemove(catId);
        toast('카테고리를 지웠어요.', { undo: true });
        push();
      },
    },
  ];
}

function removeBasket(ids) {
  const n = state.basketRemove(ids);
  if (n) toast(`${n}개 지웠어요.`, { undo: true });
  push();
}

function removeLib(ids) {
  const n = state.libRemove(ids);
  if (n) toast(`보관함에서 ${n}개 지웠어요.`, { undo: true });
  for (const i of ids) delete state.settings.itemShortcuts[i];
  state.saveSettings();
  registerShortcuts();
  push();
}

function toLibrary(basketId) {
  const it = state.basketItem(basketId);
  if (!it || it.kind !== 'text') return;
  state.libSave({ body: it.text });
  toast('보관함에 저장했어요.');
  push();
}

// ---------------------------------------------------------------- IPC
function handle(name, fn) {
  ipcMain.handle(name, async (_e, ...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      console.error(name, e);
      toast('문제가 생겼어요: ' + e.message);
      return null;
    }
  });
}

function setupIpc() {
  handle('get-state', () => publicState());
  handle('focus', () => wantFocus());
  handle('unfocus', () => releaseFocus());
  handle('collapse', (c) => setCollapsed(c));
  handle('undo', () => {
    if (state.undo()) {
      registerShortcuts();
      toast('되돌렸어요.');
    }
    push();
  });

  handle('basket:paste', (itemId) => pasteBasket(itemId));
  handle('basket:pasteNext', () => pasteNext());
  handle('basket:remove', (ids) => removeBasket(ids));
  handle('basket:clear', () => {
    const n = state.basketClear();
    if (n) toast(`바구니를 비웠어요 (${n}개).`, { undo: true });
    push();
  });
  handle('basket:clearDone', () => {
    const n = state.basketClearDone();
    toast(n ? `붙여넣은 ${n}개를 지웠어요.` : '✓ 표시된 항목이 없어요.', { undo: !!n });
    push();
  });
  handle('basket:reorder', (ids) => (state.basketReorder(ids), push()));
  handle('basket:move', (ids, where) => (state.basketMove(ids, where), push()));
  handle('basket:setDone', (itemId, done) => (state.basketSetDone(itemId, done), push()));
  handle('basket:toLibrary', (itemId) => toLibrary(itemId));
  handle('basket:reveal', (itemId) => {
    const it = state.basketItem(itemId);
    if (it && it.kind === 'files') shell.showItemInFolder(it.paths[0]);
  });
  handle('basket:grab', () => grab());
  handle('basket:screenshot', () => screenshot());
  handle('basket:drop', (payload) => addDropped(payload));
  handle('basket:menu', (ids) => Menu.buildFromTemplate(basketMenu(ids)).popup({ window: win }));

  handle('lib:paste', (libId, text) => pasteText(text, { libId }));
  handle('lib:save', (data) => {
    const it = state.libSave(data);
    push();
    return it && it.id;
  });
  handle('lib:remove', (ids) => removeLib(ids));
  handle('lib:clear', () => {
    const n = state.libClear();
    if (n) toast(`보관함을 비웠어요 (${n}개).`, { undo: true });
    push();
  });
  handle('lib:reorder', (ids) => (state.libReorder(ids), push()));
  handle('lib:move', (ids, where) => (state.libMove(ids, where), push()));
  handle('lib:pin', (libId) => (state.libTogglePin(libId), push()));
  handle('lib:menu', (ids) => Menu.buildFromTemplate(libMenu(ids)).popup({ window: win }));

  handle('cat:add', (name) => {
    const c = state.catAdd(name);
    push();
    return c && c.id;
  });
  handle('cat:rename', (catId, name) => (state.catRename(catId, name), push()));
  handle('cat:remove', (catId) => {
    state.catRemove(catId);
    toast('카테고리를 지웠어요.', { undo: true });
    push();
  });
  handle('cat:reorder', (ids) => (state.catReorder(ids), push()));
  handle('cat:menu', (catId) => Menu.buildFromTemplate(catMenu(catId)).popup({ window: win }));

  handle('settings:set', (patch) => {
    state.setSettings(patch);
    if ('openAtLogin' in patch) applyLoginItem();
    if ('alwaysOnTop' in patch) applyOnTop();
    if ('basketDays' in patch && state.expireBasket()) state.cleanOrphanFiles();
    push();
  });
  handle('settings:libraryDir', async (reset) => {
    if (reset) {
      state.setLibraryDir(null);
      push();
      return;
    }
    const r = await dialog.showOpenDialog(win, {
      title: '보관함을 둘 폴더 고르기',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (r.canceled || !r.filePaths[0]) return;
    state.setLibraryDir(r.filePaths[0]);
    registerShortcuts();
    toast('보관함 위치를 바꿨어요.');
    push();
  });
  handle('shortcut:set', (target, accel) => setShortcut(target, accel));
  handle('shortcut:pause', () => globalShortcut.unregisterAll());
  handle('shortcut:resume', () => registerShortcuts());
  handle('ctx:install', () =>
    platform.installContextMenu({ appPath: app.getAppPath(), isPackaged: app.isPackaged, inboxDir: inboxDir(), bundleId: BUNDLE_ID })
  );
  handle('ctx:uninstall', () => platform.uninstallContextMenu());
  handle('mac:access', () => {
    if (!IS_MAC) return true;
    const ok = systemPreferences.isTrustedAccessibilityClient(true);
    if (!ok) shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility');
    return ok;
  });
  handle('win:list', async () => {
    try {
      return { ok: true, windows: await platform.listWindows() };
    } catch (e) {
      log('list windows error', e.message);
      return { ok: false, message: e.message };
    }
  });
  handle('win:activate', async (id) => {
    let ok = false;
    try {
      ok = await platform.activateWindow(id);
    } catch (e) {
      log('activate error', e.message);
    }
    if (!ok) toast('창을 앞으로 가져오지 못했어요. 닫혔거나, 관리자 권한으로 실행된 창일 수 있어요.');
    return ok;
  });
  handle('win:pin', (w) => {
    const pins = state.settings.windowPins.slice();
    const i = pins.findIndex((p) => p.id === w.id || (p.proc === w.proc && p.title === w.title));
    if (i >= 0) pins.splice(i, 1);
    else pins.push({ id: w.id, proc: w.proc, app: w.app, title: w.title });
    state.setSettings({ windowPins: pins });
    push();
  });
  handle('win:unpin', (index) => {
    const pins = state.settings.windowPins.slice();
    pins.splice(index, 1);
    state.setSettings({ windowPins: pins });
    push();
  });
  handle('win:reorderPins', (order) => {
    const pins = state.settings.windowPins;
    state.setSettings({ windowPins: order.map((i) => pins[i]).filter(Boolean) });
    push();
  });
  handle('open-data-folder', () => shell.openPath(app.getPath('userData')));
  handle('open-log', () => (fs.existsSync(logFile()) ? shell.showItemInFolder(logFile()) : shell.openPath(app.getPath('userData'))));
  handle('diag', async () => {
    let helper = '해당 없음';
    if (IS_WIN) {
      try {
        helper = (await platform.win.req('ping', '', 4000)) === 'pong' ? '정상' : '응답 이상';
      } catch (e) {
        helper = '오류: ' + (platform.win.lastError || e.message);
      }
    }
    const w = platform.status;
    return {
      version: app.getVersion(),
      os: `${process.platform} ${process.arch}`,
      autoCapture: state.settings.autoCapture,
      watcher: w.running ? (Date.now() - w.lastPoll < 3000 ? '동작 중' : '멈춤') : '안 켜짐',
      watcherError: w.error,
      lastChange: w.lastChange,
      lastCapture,
      formats: clipboard.availableFormats(),
      helper,
      access: IS_MAC ? systemPreferences.isTrustedAccessibilityClient(false) : null,
    };
  });
  handle('quit', () => app.quit());
}

function applyLoginItem() {
  if (!app.isPackaged) return; // 개발 중에는 등록하지 않는다
  try {
    app.setLoginItemSettings({ openAtLogin: !!state.settings.openAtLogin, openAsHidden: true });
  } catch {}
}

// ---------------------------------------------------------------- 시작
app.on('second-instance', (_e, argv) => {
  if (!addFromCommandLine(argv)) showBar();
});

app.whenReady().then(() => {
  state = new State({ userDir: app.getPath('userData') });
  platform = new Platform(app.getPath('userData'), log);
  log('start', app.getVersion(), process.platform, process.arch);
  if (IS_MAC && app.dock) app.dock.hide();

  if (state.expireBasket()) state.saveBasket();
  state.cleanOrphanFiles();

  setupIpc();
  createWindow();
  createTray();
  applyLoginItem();
  registerShortcuts();
  addFromCommandLine(process.argv);
  processInbox();
  // LULU_NO_WATCH: 화면만 시험할 때 클립보드 감시를 끈다(리눅스 가상 화면에서는 클립보드 읽기가 멈춘다)
  if (!process.env.LULU_NO_WATCH) platform.startWatcher(onClipboardChange);

  // 다른 컴퓨터가 고친 보관함 다시 읽기, 오래된 바구니 비우기, 오른쪽 클릭으로 들어온 것 받기
  setInterval(() => {
    if (state.reloadLibraryIfChanged()) {
      registerShortcuts();
      push();
    }
  }, 3000);
  setInterval(() => {
    if (state.expireBasket()) {
      state.cleanOrphanFiles();
      push();
    }
  }, 60 * 60 * 1000);
  setInterval(processInbox, 1000);

  screen.on('display-removed', () => applyCollapsed());
  screen.on('display-metrics-changed', () => applyCollapsed());
});

app.on('window-all-closed', (e) => e.preventDefault());
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  platform && platform.stop();
});

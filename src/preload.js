'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
const CALLS = [
  'get-state', 'focus', 'unfocus', 'collapse', 'undo',
  'basket:paste', 'basket:pasteNext', 'basket:remove', 'basket:clear', 'basket:clearDone',
  'basket:reorder', 'basket:move', 'basket:setDone', 'basket:toLibrary', 'basket:reveal',
  'basket:grab', 'basket:screenshot', 'basket:drop', 'basket:menu',
  'lib:paste', 'lib:save', 'lib:remove', 'lib:clear', 'lib:reorder', 'lib:move', 'lib:pin', 'lib:menu',
  'cat:add', 'cat:rename', 'cat:remove', 'cat:reorder', 'cat:menu',
  'settings:set', 'settings:libraryDir', 'shortcut:set', 'shortcut:pause', 'shortcut:resume',
  'ctx:install', 'ctx:uninstall', 'mac:access', 'open-data-folder', 'open-log', 'diag', 'quit',
  'win:list', 'win:activate', 'win:pin', 'win:unpin', 'win:reorderPins',
];

const api = {};
for (const n of CALLS) api[n] = call(n);

const EVENTS = ['state', 'toast', 'focus-lost', 'captured', 'fill', 'edit', 'assign-key', 'rename-cat', 'open-settings'];
api.on = (event, fn) => {
  if (!EVENTS.includes(event)) return;
  ipcRenderer.on(event, (_e, data) => fn(data));
};
// 끌어다 놓은 파일의 실제 경로
api.pathForFile = (file) => {
  try {
    return webUtils.getPathForFile(file) || '';
  } catch {
    return '';
  }
};

contextBridge.exposeInMainWorld('lulu', api);

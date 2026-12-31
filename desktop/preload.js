// preload ブリッジ: レンダラには window.subriginalDesktop だけを露出する。
// get/setClientId・Secret は設定画面の初期表示に同期値が要るため sendSync。
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('subriginalDesktop', {
  authStart: (opts) => ipcRenderer.invoke('sub:authStart', opts),
  authRestore: () => ipcRenderer.invoke('sub:authRestore'),
  authRefresh: () => ipcRenderer.invoke('sub:authRefresh'),
  authSignOut: () => ipcRenderer.invoke('sub:authSignOut'),
  getClientId: () => ipcRenderer.sendSync('sub:getClientId'),
  setClientId: (id) => ipcRenderer.sendSync('sub:setClientId', id),
  getClientSecret: () => ipcRenderer.sendSync('sub:getClientSecret'),
  setClientSecret: (s) => ipcRenderer.sendSync('sub:setClientSecret', s)
});

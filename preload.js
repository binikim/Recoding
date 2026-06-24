// preload.js — 보안 브릿지
// contextBridge로 안전하게 Node API를 렌더러에 노출

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  // 필요시 IPC 통신 추가
  onMessage: (callback) => ipcRenderer.on('message', callback),
});

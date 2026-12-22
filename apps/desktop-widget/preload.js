const { contextBridge, ipcRenderer } = require('electron');

// 렌더러는 네트워크·파일에 직접 닿지 않는다. 토큰과 API 호출은 메인 프로세스가 맡는다.
const listen = (channel) => (callback) => {
  const handler = (event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('widgetAPI', {
  closeWidget: () => ipcRenderer.send('widget:close'),
  minimizeWidget: () => ipcRenderer.send('widget:minimize'),
  openSite: () => ipcRenderer.send('widget:open-site'),
  setLockMode: (locked) => ipcRenderer.send('widget:set-lock-mode', Boolean(locked)),

  authState: () => ipcRenderer.invoke('auth:state'),
  loginWithBrowser: () => ipcRenderer.invoke('auth:browser'),
  reopenBrowser: () => ipcRenderer.invoke('auth:browser-reopen'),
  cancelBrowserLogin: () => ipcRenderer.invoke('auth:browser-cancel'),
  loginWithCode: (code) => ipcRenderer.invoke('auth:code', code),
  logout: () => ipcRenderer.invoke('auth:logout'),
  onAuthChanged: listen('auth:changed'),
  onAuthError: listen('auth:error'),
  onWindowFocus: listen('window:focus'),

  getCondition: () => ipcRenderer.invoke('condition:get'),
  saveCondition: (input) => ipcRenderer.invoke('condition:save', input),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  setOpacity: (opacity) => ipcRenderer.invoke('settings:set-opacity', opacity),
  setServer: (key) => ipcRenderer.invoke('settings:set-server', key),
  getAutoLaunch: () => ipcRenderer.invoke('settings:get-auto-launch'),
  setAutoLaunch: (enabled) => ipcRenderer.invoke('settings:set-auto-launch', enabled),
});

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('geclaude', {
    reloadClaude: () => ipcRenderer.send('reload-claude'),
    reloadGemini: () => ipcRenderer.send('reload-gemini'),
    reloadBoth: () => ipcRenderer.send('reload-both'),
    navigateClaude: (url) => ipcRenderer.send('navigate-claude', url),
    navigateGemini: (url) => ipcRenderer.send('navigate-gemini', url),
    goBackClaude: () => ipcRenderer.send('go-back-claude'),
    goBackGemini: () => ipcRenderer.send('go-back-gemini'),
    setSplit: (ratio) => ipcRenderer.send('set-split', ratio)
});

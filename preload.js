const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('geclaude', {
    sendToBoth: (text) => ipcRenderer.send('send-to-both', text),
    sendToClaude: (text) => ipcRenderer.send('send-to-claude', text),
    sendToGemini: (text) => ipcRenderer.send('send-to-gemini', text),
    reloadClaude: () => ipcRenderer.send('reload-claude'),
    reloadGemini: () => ipcRenderer.send('reload-gemini'),
    goBackClaude: () => ipcRenderer.send('go-back-claude'),
    goBackGemini: () => ipcRenderer.send('go-back-gemini')
});

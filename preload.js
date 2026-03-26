const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    streamClaude: (opts) => ipcRenderer.send('stream-claude', opts),
    streamGemini: (opts) => ipcRenderer.send('stream-gemini', opts),

    onClaudeChunk: (cb) => ipcRenderer.on('claude-chunk', (_, text) => cb(text)),
    onClaudeDone: (cb) => ipcRenderer.on('claude-done', () => cb()),
    onClaudeError: (cb) => ipcRenderer.on('claude-error', (_, msg) => cb(msg)),

    onGeminiChunk: (cb) => ipcRenderer.on('gemini-chunk', (_, text) => cb(text)),
    onGeminiDone: (cb) => ipcRenderer.on('gemini-done', () => cb()),
    onGeminiError: (cb) => ipcRenderer.on('gemini-error', (_, msg) => cb(msg)),

    removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
});

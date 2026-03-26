const { app, BrowserWindow, BrowserView, ipcMain, clipboard } = require('electron');
const path = require('path');

let mainWindow;
let claudeView;
let geminiView;

const TOOLBAR_HEIGHT = 52;
const INPUT_HEIGHT = 80;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1500,
        height: 950,
        minWidth: 900,
        minHeight: 600,
        title: 'GeClaude',
        backgroundColor: '#0f0f1a',
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 16, y: 16 },
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    mainWindow.loadFile('app.html');

    // Wait for the app.html to finish loading before adding BrowserViews
    mainWindow.webContents.on('did-finish-load', () => {
        setupViews();
    });
}

function setupViews() {
    // Claude BrowserView
    claudeView = new BrowserView({
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            partition: 'persist:claude'
        }
    });
    mainWindow.addBrowserView(claudeView);
    claudeView.webContents.loadURL('https://claude.ai');
    claudeView.webContents.setUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );

    // Gemini BrowserView
    geminiView = new BrowserView({
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            partition: 'persist:gemini'
        }
    });
    mainWindow.addBrowserView(geminiView);
    geminiView.webContents.loadURL('https://gemini.google.com');
    geminiView.webContents.setUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );

    layoutViews();
    mainWindow.on('resize', layoutViews);
}

function layoutViews() {
    if (!claudeView || !geminiView) return;
    const [width, height] = mainWindow.getContentSize();
    const viewHeight = height - TOOLBAR_HEIGHT - INPUT_HEIGHT;
    const halfWidth = Math.floor(width / 2);

    claudeView.setBounds({
        x: 0,
        y: TOOLBAR_HEIGHT,
        width: halfWidth - 1,
        height: viewHeight
    });

    geminiView.setBounds({
        x: halfWidth + 1,
        y: TOOLBAR_HEIGHT,
        width: width - halfWidth - 1,
        height: viewHeight
    });
}

// Inject text into Claude's input and send
async function sendToClaude(text) {
    if (!claudeView) return;
    const wc = claudeView.webContents;

    // Focus the view first
    wc.focus();

    await wc.executeJavaScript(`
        (async () => {
            // Find the contenteditable input area (ProseMirror editor)
            const editor = document.querySelector('[contenteditable="true"]')
                || document.querySelector('.ProseMirror')
                || document.querySelector('textarea');
            if (!editor) return false;

            editor.focus();

            // Clear existing content
            if (editor.tagName === 'TEXTAREA') {
                editor.value = '';
            } else {
                editor.innerHTML = '<p></p>';
            }

            // Use clipboard to paste text
            const textToPaste = ${JSON.stringify(text)};

            // Insert text via input events
            if (editor.tagName === 'TEXTAREA') {
                editor.value = textToPaste;
                editor.dispatchEvent(new Event('input', { bubbles: true }));
            } else {
                // For contenteditable (ProseMirror), use insertText command
                editor.focus();
                document.execCommand('selectAll', false, null);
                document.execCommand('insertText', false, textToPaste);
            }

            // Small delay then press Enter
            await new Promise(r => setTimeout(r, 300));

            // Find and click the send button
            const sendBtn = document.querySelector('button[aria-label="Send Message"]')
                || document.querySelector('button[aria-label="Send message"]')
                || document.querySelector('[data-testid="send-button"]')
                || document.querySelector('button svg path[d*="M2"]')?.closest('button')
                || [...document.querySelectorAll('button')].find(b =>
                    b.querySelector('svg') && !b.disabled &&
                    (b.getAttribute('aria-label') || '').toLowerCase().includes('send')
                );

            if (sendBtn && !sendBtn.disabled) {
                sendBtn.click();
                return true;
            }

            // Fallback: simulate Enter key
            editor.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
            }));

            return true;
        })()
    `).catch(() => {});
}

// Inject text into Gemini's input and send
async function sendToGemini(text) {
    if (!geminiView) return;
    const wc = geminiView.webContents;

    wc.focus();

    await wc.executeJavaScript(`
        (async () => {
            // Gemini uses a rich text editor or textarea
            const editor = document.querySelector('.ql-editor')
                || document.querySelector('[contenteditable="true"]')
                || document.querySelector('.text-input-field textarea')
                || document.querySelector('textarea')
                || document.querySelector('[role="textbox"]');
            if (!editor) return false;

            editor.focus();

            const textToPaste = ${JSON.stringify(text)};

            if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
                // Set value via native setter to trigger React/Angular change detection
                const nativeSetter = Object.getOwnPropertyDescriptor(
                    window.HTMLTextAreaElement.prototype, 'value'
                )?.set || Object.getOwnPropertyDescriptor(
                    window.HTMLInputElement.prototype, 'value'
                )?.set;
                if (nativeSetter) {
                    nativeSetter.call(editor, textToPaste);
                } else {
                    editor.value = textToPaste;
                }
                editor.dispatchEvent(new Event('input', { bubbles: true }));
                editor.dispatchEvent(new Event('change', { bubbles: true }));
            } else {
                // Contenteditable
                editor.focus();
                document.execCommand('selectAll', false, null);
                document.execCommand('insertText', false, textToPaste);
            }

            await new Promise(r => setTimeout(r, 500));

            // Find send button
            const sendBtn = document.querySelector('[aria-label="Send message"]')
                || document.querySelector('[data-testid="send-button"]')
                || document.querySelector('.send-button')
                || document.querySelector('button.send-button')
                || [...document.querySelectorAll('button')].find(b => {
                    const label = (b.getAttribute('aria-label') || '').toLowerCase();
                    const matIcon = b.querySelector('mat-icon');
                    return label.includes('send') || (matIcon && matIcon.textContent.trim() === 'send');
                });

            if (sendBtn && !sendBtn.disabled) {
                sendBtn.click();
                return true;
            }

            // Fallback: Enter key
            editor.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
            }));

            return true;
        })()
    `).catch(() => {});
}

// IPC handlers
ipcMain.on('send-to-both', async (_, text) => {
    // Send to both in parallel
    await Promise.all([
        sendToClaude(text),
        sendToGemini(text)
    ]);
});

ipcMain.on('send-to-claude', async (_, text) => {
    await sendToClaude(text);
});

ipcMain.on('send-to-gemini', async (_, text) => {
    await sendToGemini(text);
});

ipcMain.on('reload-claude', () => {
    if (claudeView) claudeView.webContents.loadURL('https://claude.ai');
});

ipcMain.on('reload-gemini', () => {
    if (geminiView) geminiView.webContents.loadURL('https://gemini.google.com');
});

ipcMain.on('go-back-claude', () => {
    if (claudeView?.webContents.canGoBack()) claudeView.webContents.goBack();
});

ipcMain.on('go-back-gemini', () => {
    if (geminiView?.webContents.canGoBack()) geminiView.webContents.goBack();
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

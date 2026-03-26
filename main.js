const { app, BrowserWindow, BrowserView, ipcMain, session } = require('electron');
const path = require('path');

let mainWindow;
let claudeView;
let geminiView;

const HEADER_HEIGHT = 44;
const DIVIDER_WIDTH = 2;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1600,
        height: 1000,
        minWidth: 800,
        minHeight: 500,
        title: 'GeClaude',
        backgroundColor: '#1a1a2e',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    // Load the toolbar/header UI
    mainWindow.loadFile('app.html');

    // Create Claude BrowserView
    claudeView = new BrowserView({
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            partition: 'persist:claude'
        }
    });
    mainWindow.addBrowserView(claudeView);
    claudeView.webContents.loadURL('https://claude.ai');

    // Create Gemini BrowserView
    geminiView = new BrowserView({
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            partition: 'persist:gemini'
        }
    });
    mainWindow.addBrowserView(geminiView);
    geminiView.webContents.loadURL('https://gemini.google.com');

    // Layout views on resize
    function layoutViews() {
        const [width, height] = mainWindow.getContentSize();
        const viewHeight = height - HEADER_HEIGHT;
        const halfWidth = Math.floor((width - DIVIDER_WIDTH) / 2);

        claudeView.setBounds({
            x: 0,
            y: HEADER_HEIGHT,
            width: halfWidth,
            height: viewHeight
        });

        geminiView.setBounds({
            x: halfWidth + DIVIDER_WIDTH,
            y: HEADER_HEIGHT,
            width: width - halfWidth - DIVIDER_WIDTH,
            height: viewHeight
        });
    }

    layoutViews();
    mainWindow.on('resize', layoutViews);

    // Handle IPC from toolbar
    ipcMain.on('reload-claude', () => {
        claudeView.webContents.loadURL('https://claude.ai');
    });

    ipcMain.on('reload-gemini', () => {
        geminiView.webContents.loadURL('https://gemini.google.com');
    });

    ipcMain.on('reload-both', () => {
        claudeView.webContents.loadURL('https://claude.ai');
        geminiView.webContents.loadURL('https://gemini.google.com');
    });

    ipcMain.on('navigate-claude', (_, url) => {
        claudeView.webContents.loadURL(url);
    });

    ipcMain.on('navigate-gemini', (_, url) => {
        geminiView.webContents.loadURL(url);
    });

    ipcMain.on('go-back-claude', () => {
        if (claudeView.webContents.canGoBack()) claudeView.webContents.goBack();
    });

    ipcMain.on('go-back-gemini', () => {
        if (geminiView.webContents.canGoBack()) geminiView.webContents.goBack();
    });

    ipcMain.on('set-split', (_, ratio) => {
        const [width, height] = mainWindow.getContentSize();
        const viewHeight = height - HEADER_HEIGHT;
        const leftWidth = Math.floor((width - DIVIDER_WIDTH) * ratio);

        claudeView.setBounds({
            x: 0,
            y: HEADER_HEIGHT,
            width: leftWidth,
            height: viewHeight
        });

        geminiView.setBounds({
            x: leftWidth + DIVIDER_WIDTH,
            y: HEADER_HEIGHT,
            width: width - leftWidth - DIVIDER_WIDTH,
            height: viewHeight
        });
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    app.quit();
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

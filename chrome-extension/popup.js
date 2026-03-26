const CLAUDE_URL = 'https://claude.ai';
const GEMINI_URL = 'https://gemini.google.com';

// Split screen: open a new window with two tabs, tiled left and right
document.getElementById('splitBtn').addEventListener('click', async () => {
    const screen = await chrome.windows.getCurrent();

    // Get available screen dimensions
    const width = screen.width || 1920;
    const height = screen.height || 1080;
    const halfWidth = Math.floor(width / 2);

    // Create left window (Claude)
    chrome.windows.create({
        url: CLAUDE_URL,
        type: 'normal',
        left: 0,
        top: 0,
        width: halfWidth,
        height: height
    });

    // Create right window (Gemini)
    chrome.windows.create({
        url: GEMINI_URL,
        type: 'normal',
        left: halfWidth,
        top: 0,
        width: halfWidth,
        height: height
    });

    window.close();
});

// Open only Claude
document.getElementById('claudeBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: CLAUDE_URL });
    window.close();
});

// Open only Gemini
document.getElementById('geminiBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: GEMINI_URL });
    window.close();
});

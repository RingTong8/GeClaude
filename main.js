const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const https = require('https');
const http = require('http');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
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
}

// Generic HTTPS request helper
function httpsRequest(url, options, body) {
    return new Promise((resolve, reject) => {
        const parsedUrl = new URL(url);
        const reqOptions = {
            hostname: parsedUrl.hostname,
            port: parsedUrl.port || 443,
            path: parsedUrl.pathname + parsedUrl.search,
            method: options.method || 'POST',
            headers: options.headers || {}
        };

        const req = https.request(reqOptions, (res) => {
            resolve(res);
        });

        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

// Stream Claude API
ipcMain.on('stream-claude', async (event, { apiKey, model, messages }) => {
    try {
        const body = JSON.stringify({
            model,
            max_tokens: 8192,
            stream: true,
            messages
        });

        const res = await httpsRequest('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01'
            }
        }, body);

        if (res.statusCode !== 200) {
            let errData = '';
            res.on('data', chunk => errData += chunk);
            res.on('end', () => {
                try {
                    const err = JSON.parse(errData);
                    event.sender.send('claude-error', err.error?.message || `HTTP ${res.statusCode}`);
                } catch {
                    event.sender.send('claude-error', `HTTP ${res.statusCode}: ${errData}`);
                }
            });
            return;
        }

        let buffer = '';
        res.on('data', (chunk) => {
            buffer += chunk.toString();
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const data = line.slice(6);
                if (data === '[DONE]') continue;

                try {
                    const parsed = JSON.parse(data);
                    if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                        event.sender.send('claude-chunk', parsed.delta.text);
                    } else if (parsed.type === 'message_stop') {
                        event.sender.send('claude-done');
                    }
                } catch {}
            }
        });

        res.on('end', () => {
            event.sender.send('claude-done');
        });

        res.on('error', (err) => {
            event.sender.send('claude-error', err.message);
        });
    } catch (err) {
        event.sender.send('claude-error', err.message);
    }
});

// Stream Gemini API
ipcMain.on('stream-gemini', async (event, { apiKey, model, contents }) => {
    try {
        const body = JSON.stringify({ contents });
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;

        const res = await httpsRequest(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        }, body);

        if (res.statusCode !== 200) {
            let errData = '';
            res.on('data', chunk => errData += chunk);
            res.on('end', () => {
                try {
                    const err = JSON.parse(errData);
                    event.sender.send('gemini-error', err.error?.message || `HTTP ${res.statusCode}`);
                } catch {
                    event.sender.send('gemini-error', `HTTP ${res.statusCode}: ${errData}`);
                }
            });
            return;
        }

        let buffer = '';
        res.on('data', (chunk) => {
            buffer += chunk.toString();
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const data = line.slice(6);

                try {
                    const parsed = JSON.parse(data);
                    const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (text) {
                        event.sender.send('gemini-chunk', text);
                    }
                } catch {}
            }
        });

        res.on('end', () => {
            event.sender.send('gemini-done');
        });

        res.on('error', (err) => {
            event.sender.send('gemini-error', err.message);
        });
    } catch (err) {
        event.sender.send('gemini-error', err.message);
    }
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

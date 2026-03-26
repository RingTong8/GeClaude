// GeClaude Popup - 启动器
'use strict';

const TAB_URL = chrome.runtime.getURL('tab/tab.html');

// 打开或聚焦聊天界面
document.getElementById('openChatBtn').addEventListener('click', async () => {
  // 查找已有的 GeClaude tab
  const tabs = await chrome.tabs.query({});
  const existing = tabs.find(t => t.url && t.url.startsWith(TAB_URL));

  if (existing) {
    // 聚焦已有 tab
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    // 创建新 tab
    await chrome.tabs.create({ url: TAB_URL });
  }
  window.close();
});

// 打开 Claude
document.getElementById('openClaudeBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://claude.ai', active: false });
});

// 打开 Gemini
document.getElementById('openGeminiBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://gemini.google.com', active: false });
});

// 检测服务状态
async function checkStatus() {
  try {
    const tabs = await chrome.tabs.query({});

    const claudeTab = tabs.find(t => t.url && t.url.includes('claude.ai'));
    const geminiTab = tabs.find(t => t.url && t.url.includes('gemini.google.com'));

    const claudeDot = document.getElementById('claudeDot');
    const claudeLabel = document.getElementById('claudeLabel');
    const geminiDot = document.getElementById('geminiDot');
    const geminiLabel = document.getElementById('geminiLabel');

    if (claudeTab) {
      claudeDot.className = 'dot dot-on';
      claudeLabel.textContent = '页面已打开';
    } else {
      claudeDot.className = 'dot dot-off';
      claudeLabel.textContent = '未打开';
    }

    if (geminiTab) {
      geminiDot.className = 'dot dot-on';
      geminiLabel.textContent = '页面已打开';
    } else {
      geminiDot.className = 'dot dot-off';
      geminiLabel.textContent = '未打开';
    }
  } catch {
    // 权限不足时静默处理
  }
}

checkStatus();

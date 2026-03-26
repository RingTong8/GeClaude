// GeClaude Content Script - Claude.ai
// 负责：登录检测、消息注入、响应提取
'use strict';

const SERVICE = 'claude';

// ========== 选择器配置 ==========
const SELECTORS = {
  // Claude 的输入框 - ProseMirror 编辑器优先
  editor: [
    '.ProseMirror[contenteditable="true"]',
    'fieldset [contenteditable="true"]',
    'div[enterkeyhint="enter"][contenteditable="true"]',
    '[contenteditable="true"][data-placeholder]',
    'textarea'
  ],
  sendButton: [
    'button[aria-label="Send Message"]',
    'button[aria-label="Send message"]',
    'button[aria-label="发送消息"]',
    '[data-testid="send-button"]',
    'fieldset button[type="button"]:not([disabled])'
  ],
  // Claude 的响应消息 - 多种可能的选择器
  responseContainer: [
    '[data-testid="chat-message-content"]',
    '.font-claude-message',
    '[class*="prose"]',
    '.grid-cols-1 .min-h-\\[20px\\]',
    // 通用降级：查找 assistant 消息块
    '[data-is-streaming] .markdown',
    '.markdown'
  ],
  streamingIndicator: [
    '[data-is-streaming="true"]',
    '.result-streaming',
    'button[aria-label="Stop Response"]',
    'button[aria-label="Stop response"]',
    'button[aria-label="停止回复"]'
  ],
  loginIndicator: [
    '.ProseMirror[contenteditable="true"]',
    'fieldset [contenteditable="true"]',
    'div[enterkeyhint="enter"][contenteditable="true"]'
  ]
};

// ========== 工具函数 ==========
function queryFirst(selectorList) {
  for (const sel of selectorList) {
    try {
      const el = document.querySelector(sel);
      if (el) return el;
    } catch { /* invalid selector, skip */ }
  }
  return null;
}

function queryAll(selectorList) {
  const results = [];
  const seen = new Set();
  for (const sel of selectorList) {
    try {
      for (const el of document.querySelectorAll(sel)) {
        if (!seen.has(el)) {
          seen.add(el);
          results.push(el);
        }
      }
    } catch { /* skip */ }
  }
  return results;
}

// ========== 登录检测 ==========
function checkLogin() {
  return !!queryFirst(SELECTORS.loginIndicator);
}

let lastLoginState = null;
function reportLoginStatus() {
  const loggedIn = checkLogin();
  if (loggedIn !== lastLoginState) {
    lastLoginState = loggedIn;
    try {
      chrome.runtime.sendMessage({
        type: 'LOGIN_STATUS_UPDATE',
        service: SERVICE,
        loggedIn
      });
    } catch { /* extension context invalidated */ }
  }
}

// ========== 消息注入 ==========
async function injectMessage(text) {
  const editor = queryFirst(SELECTORS.editor);
  if (!editor) {
    chrome.runtime.sendMessage({
      type: 'INJECT_RESULT',
      service: SERVICE,
      success: false,
      error: '找不到输入框，请确认已登录 Claude'
    });
    return;
  }

  editor.focus();
  await new Promise(r => setTimeout(r, 100));

  // 清空并输入文本
  if (editor.tagName === 'TEXTAREA') {
    editor.value = '';
    editor.value = text;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    // contenteditable (ProseMirror)
    // 先清空
    const p = editor.querySelector('p');
    if (p && p.getAttribute('data-placeholder')) {
      // 空的 ProseMirror，有 placeholder
      p.textContent = '';
    }
    editor.focus();
    document.execCommand('selectAll', false, null);
    document.execCommand('insertText', false, text);
  }

  // 等待框架响应输入事件
  await new Promise(r => setTimeout(r, 400));

  // 点击发送按钮
  let sendBtn = queryFirst(SELECTORS.sendButton);

  // 降级：扫描所有按钮找带 send 相关属性的
  if (!sendBtn) {
    sendBtn = [...document.querySelectorAll('button')].find(b => {
      if (b.disabled) return false;
      const label = (b.getAttribute('aria-label') || '').toLowerCase();
      if (label.includes('send')) return true;
      // Claude 的发送按钮通常在 fieldset 内，有 SVG 图标
      const svg = b.querySelector('svg');
      if (svg && b.closest('fieldset')) return true;
      return false;
    });
  }

  if (sendBtn && !sendBtn.disabled) {
    sendBtn.click();
    chrome.runtime.sendMessage({
      type: 'INJECT_RESULT',
      service: SERVICE,
      success: true
    });
    startResponseObserver();
  } else {
    // 降级：模拟 Enter 键
    editor.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
    }));
    chrome.runtime.sendMessage({
      type: 'INJECT_RESULT',
      service: SERVICE,
      success: true
    });
    startResponseObserver();
  }
}

// ========== 响应提取 ==========
let lastResponseText = '';
let responseCheckTimer = null;
let preInjectionMessageCount = 0;

function getLatestResponse() {
  // 尝试获取所有响应块
  const allMessages = queryAll(SELECTORS.responseContainer);
  if (allMessages.length === 0) return '';

  // 取最后一个响应元素
  const lastEl = allMessages[allMessages.length - 1];
  return (lastEl.innerText || lastEl.textContent || '').trim();
}

function isStreaming() {
  return !!queryFirst(SELECTORS.streamingIndicator);
}

function startResponseObserver() {
  stopResponseObserver();
  lastResponseText = '';

  // 记录当前消息数量，等新消息出现再开始提取
  preInjectionMessageCount = queryAll(SELECTORS.responseContainer).length;

  let noChangeCount = 0;
  const maxNoChange = 6; // 3秒无变化视为完成

  responseCheckTimer = setInterval(() => {
    const text = getLatestResponse();
    const streaming = isStreaming();
    const currentCount = queryAll(SELECTORS.responseContainer).length;

    // 等到有新响应出现
    if (currentCount <= preInjectionMessageCount && !streaming) {
      return; // 还没开始输出
    }

    if (text && text !== lastResponseText) {
      lastResponseText = text;
      noChangeCount = 0;
      try {
        chrome.runtime.sendMessage({
          type: 'RESPONSE_CHUNK',
          service: SERVICE,
          text,
          done: false
        });
      } catch { stopResponseObserver(); }
    } else if (text) {
      noChangeCount++;
    }

    // 流式结束判定
    if (!streaming && noChangeCount >= maxNoChange && text && text.length > 0) {
      try {
        chrome.runtime.sendMessage({
          type: 'RESPONSE_COMPLETE',
          service: SERVICE,
          text
        });
      } catch { /* ignore */ }
      stopResponseObserver();
    }
  }, 500);

  // 安全超时：最多5分钟
  setTimeout(() => {
    if (responseCheckTimer) {
      const text = getLatestResponse();
      if (text) {
        try {
          chrome.runtime.sendMessage({
            type: 'RESPONSE_COMPLETE',
            service: SERVICE,
            text
          });
        } catch { /* ignore */ }
      }
      stopResponseObserver();
    }
  }, 5 * 60 * 1000);
}

function stopResponseObserver() {
  if (responseCheckTimer) {
    clearInterval(responseCheckTimer);
    responseCheckTimer = null;
  }
}

// ========== 消息监听 ==========
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'INJECT_MESSAGE') {
    injectMessage(msg.text);
    sendResponse({ ok: true });
  }
  else if (msg.type === 'PING') {
    sendResponse({
      type: 'PONG',
      service: SERVICE,
      loggedIn: checkLogin()
    });
  }
  return true;
});

// ========== 初始化 ==========
function init() {
  const waitForReady = setInterval(() => {
    const loggedIn = checkLogin();
    try {
      chrome.runtime.sendMessage({
        type: 'CONTENT_READY',
        service: SERVICE,
        loggedIn
      });
    } catch {
      clearInterval(waitForReady);
      return;
    }
    if (loggedIn) {
      clearInterval(waitForReady);
    }
  }, 2000);

  setTimeout(() => clearInterval(waitForReady), 10000);
  setInterval(reportLoginStatus, 5000);
}

init();

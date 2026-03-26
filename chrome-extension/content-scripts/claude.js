// GeClaude Content Script - Claude.ai
// 负责：登录检测、消息注入、响应提取
'use strict';

const SERVICE = 'claude';

// ========== 选择器配置 ==========
const SELECTORS = {
  editor: [
    '[contenteditable="true"]',
    '.ProseMirror',
    'textarea'
  ],
  sendButton: [
    'button[aria-label="Send Message"]',
    'button[aria-label="Send message"]',
    '[data-testid="send-button"]',
    'button[aria-label="发送消息"]'
  ],
  // 对话容器中的 assistant 消息
  responseContainer: [
    '[data-testid="chat-message-content"]',
    '.font-claude-message',
    '[class*="agent-turn"]',
    '[class*="response"]'
  ],
  // 判断是否在流式输出
  streamingIndicator: [
    '[data-is-streaming="true"]',
    '.is-streaming',
    '[class*="streaming"]'
  ],
  // 登录状态检测
  loginIndicator: [
    '[contenteditable="true"]',
    '.ProseMirror',
    'textarea[placeholder]'
  ]
};

// ========== 工具函数 ==========
function queryFirst(selectorList) {
  for (const sel of selectorList) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
}

function queryAll(selectorList) {
  const results = [];
  for (const sel of selectorList) {
    results.push(...document.querySelectorAll(sel));
  }
  return results;
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// ========== 登录检测 ==========
function checkLogin() {
  // 如果能找到编辑器，说明已登录
  const editor = queryFirst(SELECTORS.loginIndicator);
  return !!editor;
}

// 定期检查登录状态并上报
let lastLoginState = null;
function reportLoginStatus() {
  const loggedIn = checkLogin();
  if (loggedIn !== lastLoginState) {
    lastLoginState = loggedIn;
    chrome.runtime.sendMessage({
      type: 'LOGIN_STATUS_UPDATE',
      service: SERVICE,
      loggedIn
    });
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

  // 清空并输入文本
  if (editor.tagName === 'TEXTAREA') {
    editor.value = '';
    editor.value = text;
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    // contenteditable (ProseMirror)
    editor.focus();
    document.execCommand('selectAll', false, null);
    document.execCommand('insertText', false, text);
  }

  // 等待一下再点击发送
  await new Promise(r => setTimeout(r, 300));

  // 点击发送按钮
  let sendBtn = queryFirst(SELECTORS.sendButton);

  // 降级查找
  if (!sendBtn) {
    sendBtn = [...document.querySelectorAll('button')].find(b => {
      const label = (b.getAttribute('aria-label') || '').toLowerCase();
      return label.includes('send') && !b.disabled;
    });
  }

  if (sendBtn && !sendBtn.disabled) {
    sendBtn.click();
    chrome.runtime.sendMessage({
      type: 'INJECT_RESULT',
      service: SERVICE,
      success: true
    });
    // 开始监听响应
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
let responseObserver = null;
let lastResponseText = '';
let responseCheckTimer = null;

function getLatestResponse() {
  // 获取所有可能的响应元素，取最后一个
  const elements = queryAll(SELECTORS.responseContainer);
  if (elements.length === 0) return '';

  // 取最后一个元素的文本内容
  const lastEl = elements[elements.length - 1];
  return lastEl.innerText || lastEl.textContent || '';
}

function isStreaming() {
  return !!queryFirst(SELECTORS.streamingIndicator);
}

function startResponseObserver() {
  stopResponseObserver();
  lastResponseText = '';

  let noChangeCount = 0;
  const maxNoChange = 5; // 2.5秒无变化视为完成

  responseCheckTimer = setInterval(() => {
    const text = getLatestResponse();
    const streaming = isStreaming();

    if (text !== lastResponseText) {
      lastResponseText = text;
      noChangeCount = 0;
      chrome.runtime.sendMessage({
        type: 'RESPONSE_CHUNK',
        service: SERVICE,
        text,
        done: false
      });
    } else {
      noChangeCount++;
    }

    // 流式结束判定：不在流式状态且内容不再变化
    if (!streaming && noChangeCount >= maxNoChange && text.length > 0) {
      chrome.runtime.sendMessage({
        type: 'RESPONSE_COMPLETE',
        service: SERVICE,
        text
      });
      stopResponseObserver();
    }
  }, 500);

  // 安全超时：最多监听5分钟
  setTimeout(() => {
    if (responseCheckTimer) {
      const text = getLatestResponse();
      if (text) {
        chrome.runtime.sendMessage({
          type: 'RESPONSE_COMPLETE',
          service: SERVICE,
          text
        });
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
  // 等待页面加载完成后检测登录状态
  const waitForReady = setInterval(() => {
    const loggedIn = checkLogin();
    // 即使未登录也要上报状态，让 UI 知道页面已打开
    chrome.runtime.sendMessage({
      type: 'CONTENT_READY',
      service: SERVICE,
      loggedIn
    });
    if (loggedIn) {
      clearInterval(waitForReady);
    }
  }, 2000);

  // 10秒后停止等待，上报当前状态
  setTimeout(() => {
    clearInterval(waitForReady);
  }, 10000);

  // 持续监测登录状态变化（SPA 页面可能动态切换）
  setInterval(reportLoginStatus, 5000);
}

init();

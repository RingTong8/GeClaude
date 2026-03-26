// GeClaude Content Script - Gemini
// 负责：登录检测、消息注入、响应提取
'use strict';

const SERVICE = 'gemini';

// ========== 选择器配置 ==========
const SELECTORS = {
  editor: [
    '.ql-editor',
    '[contenteditable="true"]',
    '.text-input-field textarea',
    'textarea',
    '[role="textbox"]',
    'rich-textarea [contenteditable]'
  ],
  sendButton: [
    '[aria-label="Send message"]',
    '[aria-label="发送消息"]',
    '[data-testid="send-button"]',
    '.send-button',
    'button.send-button'
  ],
  responseContainer: [
    'message-content',
    '.model-response-text',
    '.response-container',
    '[class*="response-content"]',
    '.markdown'
  ],
  streamingIndicator: [
    '.loading-indicator',
    '[class*="loading"]',
    '[class*="streaming"]',
    '.thinking-indicator'
  ],
  loginIndicator: [
    '.ql-editor',
    '[contenteditable="true"]',
    'textarea',
    '[role="textbox"]',
    'rich-textarea'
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

// ========== 登录检测 ==========
function checkLogin() {
  const editor = queryFirst(SELECTORS.loginIndicator);
  return !!editor;
}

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
      error: '找不到输入框，请确认已登录 Gemini'
    });
    return;
  }

  editor.focus();

  if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
    // 用 native setter 绕过框架变更检测
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype, 'value'
    )?.set || Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, 'value'
    )?.set;

    if (nativeSetter) {
      nativeSetter.call(editor, text);
    } else {
      editor.value = text;
    }
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    editor.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    // contenteditable
    editor.focus();
    document.execCommand('selectAll', false, null);
    document.execCommand('insertText', false, text);
  }

  await new Promise(r => setTimeout(r, 500));

  // 查找发送按钮
  let sendBtn = queryFirst(SELECTORS.sendButton);

  if (!sendBtn) {
    sendBtn = [...document.querySelectorAll('button')].find(b => {
      const label = (b.getAttribute('aria-label') || '').toLowerCase();
      const matIcon = b.querySelector('mat-icon');
      return label.includes('send') || (matIcon && matIcon.textContent.trim() === 'send');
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
    // 降级：Enter 键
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

function getLatestResponse() {
  const elements = queryAll(SELECTORS.responseContainer);
  if (elements.length === 0) return '';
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
  const maxNoChange = 5;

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

    if (!streaming && noChangeCount >= maxNoChange && text.length > 0) {
      chrome.runtime.sendMessage({
        type: 'RESPONSE_COMPLETE',
        service: SERVICE,
        text
      });
      stopResponseObserver();
    }
  }, 500);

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
  const waitForReady = setInterval(() => {
    const loggedIn = checkLogin();
    chrome.runtime.sendMessage({
      type: 'CONTENT_READY',
      service: SERVICE,
      loggedIn
    });
    if (loggedIn) {
      clearInterval(waitForReady);
    }
  }, 2000);

  setTimeout(() => {
    clearInterval(waitForReady);
  }, 10000);

  setInterval(reportLoginStatus, 5000);
}

init();

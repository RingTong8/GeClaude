// GeClaude Service Worker - 协调 tab UI 和 content scripts 之间的消息
'use strict';

// 跟踪已注册的 content script tabs
const serviceTabs = {
  claude: null,   // { tabId, ready, loggedIn }
  gemini: null
};

// 跟踪 tab UI 的 port 连接（保持 service worker 存活）
let tabUIPort = null;

// ========== Port 连接管理 ==========
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'geclaude-tab-ui') {
    tabUIPort = port;
    port.onDisconnect.addListener(() => {
      tabUIPort = null;
    });
    port.onMessage.addListener((msg) => handleTabUIMessage(msg, port));
  }
});

// ========== 一次性消息处理 (来自 content scripts) ==========
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'CONTENT_READY') {
    // Content script 报告就绪
    const service = msg.service; // 'claude' | 'gemini'
    serviceTabs[service] = {
      tabId: sender.tab.id,
      ready: true,
      loggedIn: msg.loggedIn
    };
    // 通知 tab UI
    sendToTabUI({
      type: 'SERVICE_STATUS',
      service,
      ready: true,
      loggedIn: msg.loggedIn
    });
    sendResponse({ ok: true });
  }

  else if (msg.type === 'LOGIN_STATUS_UPDATE') {
    const service = msg.service;
    if (serviceTabs[service]) {
      serviceTabs[service].loggedIn = msg.loggedIn;
    }
    sendToTabUI({
      type: 'SERVICE_STATUS',
      service,
      ready: true,
      loggedIn: msg.loggedIn
    });
  }

  else if (msg.type === 'RESPONSE_CHUNK') {
    // 流式响应片段
    sendToTabUI({
      type: 'RESPONSE_CHUNK',
      service: msg.service,
      text: msg.text,
      done: msg.done
    });
  }

  else if (msg.type === 'RESPONSE_COMPLETE') {
    sendToTabUI({
      type: 'RESPONSE_COMPLETE',
      service: msg.service,
      text: msg.text
    });
  }

  else if (msg.type === 'INJECT_RESULT') {
    sendToTabUI({
      type: 'INJECT_RESULT',
      service: msg.service,
      success: msg.success,
      error: msg.error
    });
  }

  return true; // 保持 sendResponse 通道
});

// ========== 处理来自 Tab UI 的消息 ==========
async function handleTabUIMessage(msg, port) {
  if (msg.type === 'GET_STATUS') {
    // 返回所有服务的状态
    for (const service of ['claude', 'gemini']) {
      const info = serviceTabs[service];
      if (info && info.ready) {
        // 验证 tab 还存在
        try {
          await chrome.tabs.get(info.tabId);
          port.postMessage({
            type: 'SERVICE_STATUS',
            service,
            ready: true,
            loggedIn: info.loggedIn
          });
        } catch {
          // Tab 已关闭
          serviceTabs[service] = null;
          port.postMessage({
            type: 'SERVICE_STATUS',
            service,
            ready: false,
            loggedIn: false
          });
        }
      } else {
        port.postMessage({
          type: 'SERVICE_STATUS',
          service,
          ready: false,
          loggedIn: false
        });
      }
    }
  }

  else if (msg.type === 'INJECT_MESSAGE') {
    // 发送消息到指定服务
    const targets = msg.targets || ['claude', 'gemini'];
    for (const service of targets) {
      const info = serviceTabs[service];
      if (info && info.ready) {
        try {
          await chrome.tabs.sendMessage(info.tabId, {
            type: 'INJECT_MESSAGE',
            text: msg.text
          });
        } catch (e) {
          port.postMessage({
            type: 'INJECT_RESULT',
            service,
            success: false,
            error: 'Content script 无响应，请刷新对应页面'
          });
        }
      } else {
        port.postMessage({
          type: 'INJECT_RESULT',
          service,
          success: false,
          error: `${service} 页面未打开或未就绪`
        });
      }
    }
  }

  else if (msg.type === 'OPEN_SERVICE') {
    // 在后台打开服务页面
    const urls = {
      claude: 'https://claude.ai',
      gemini: 'https://gemini.google.com'
    };
    const url = urls[msg.service];
    if (url) {
      chrome.tabs.create({ url, active: false });
    }
  }
}

// ========== 发送消息到 Tab UI ==========
function sendToTabUI(msg) {
  if (tabUIPort) {
    try {
      tabUIPort.postMessage(msg);
    } catch {
      tabUIPort = null;
    }
  }
}

// ========== 监听 tab 关闭 ==========
chrome.tabs.onRemoved.addListener((tabId) => {
  for (const service of ['claude', 'gemini']) {
    if (serviceTabs[service] && serviceTabs[service].tabId === tabId) {
      serviceTabs[service] = null;
      sendToTabUI({
        type: 'SERVICE_STATUS',
        service,
        ready: false,
        loggedIn: false
      });
    }
  }
});

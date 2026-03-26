// GeClaude Tab UI - 主聊天界面
'use strict';

// ========== 状态 ==========
const state = {
  port: null,
  target: 'both', // 'both' | 'claude' | 'gemini'
  services: {
    claude: { ready: false, loggedIn: false },
    gemini: { ready: false, loggedIn: false }
  },
  chatHistory: [] // { role, text, timestamp }
};

// ========== 连接 Service Worker ==========
function connect() {
  state.port = chrome.runtime.connect({ name: 'geclaude-tab-ui' });

  state.port.onMessage.addListener(handleMessage);

  state.port.onDisconnect.addListener(() => {
    // 尝试重连
    setTimeout(connect, 1000);
  });

  // 请求当前状态
  state.port.postMessage({ type: 'GET_STATUS' });
}

// ========== 处理来自 Service Worker 的消息 ==========
function handleMessage(msg) {
  switch (msg.type) {
    case 'SERVICE_STATUS':
      updateServiceStatus(msg.service, msg.ready, msg.loggedIn);
      break;
    case 'RESPONSE_CHUNK':
      updateResponse(msg.service, msg.text, false);
      break;
    case 'RESPONSE_COMPLETE':
      updateResponse(msg.service, msg.text, true);
      break;
    case 'INJECT_RESULT':
      if (!msg.success) {
        addMessage(msg.service, msg.error, 'error');
      }
      break;
  }
}

// ========== UI 更新 ==========
function updateServiceStatus(service, ready, loggedIn) {
  state.services[service] = { ready, loggedIn };

  const statusEl = document.getElementById(`${service}Status`);
  const dot = statusEl.querySelector('.status-dot');
  const label = statusEl.querySelector('.status-label');
  const openBtn = statusEl.querySelector('.open-btn');

  if (ready && loggedIn) {
    dot.dataset.state = 'connected';
    label.textContent = '已连接';
    openBtn.style.display = 'none';
  } else if (ready && !loggedIn) {
    dot.dataset.state = 'checking';
    label.textContent = '未登录';
    openBtn.style.display = 'inline-block';
    openBtn.textContent = '去登录';
  } else {
    dot.dataset.state = 'disconnected';
    label.textContent = '未连接';
    openBtn.style.display = 'inline-block';
    openBtn.textContent = '打开';
  }
}

// 当前流式响应的元素引用
const streamingElements = {
  claude: null,
  gemini: null
};

function addMessage(service, text, type = 'ai') {
  const container = document.getElementById(`${service}Messages`);

  // 清除 welcome 消息
  const welcome = container.querySelector('.welcome-msg');
  if (welcome) welcome.remove();

  const div = document.createElement('div');
  div.className = `msg msg-${type}`;
  div.textContent = text;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function addUserMessage(text) {
  // 在两个面板都添加用户消息（根据目标）
  const targets = state.target === 'both' ? ['claude', 'gemini'] : [state.target];
  for (const service of targets) {
    addMessage(service, text, 'user');
    // 添加一个"思考中"状态
    const statusDiv = addMessage(service, '思考中...', 'status');
    streamingElements[service] = null; // 重置
  }
}

function updateResponse(service, text, done) {
  const container = document.getElementById(`${service}Messages`);

  // 移除"思考中"状态
  const statusMsgs = container.querySelectorAll('.msg-status');
  statusMsgs.forEach(el => el.remove());

  if (!streamingElements[service]) {
    // 创建新的 AI 消息气泡
    const div = document.createElement('div');
    div.className = 'msg msg-ai streaming';
    container.appendChild(div);
    streamingElements[service] = div;
  }

  streamingElements[service].textContent = text;

  if (done) {
    streamingElements[service].classList.remove('streaming');
    streamingElements[service] = null;
  }

  container.scrollTop = container.scrollHeight;
}

// ========== 发送消息 ==========
function sendMessage() {
  const input = document.getElementById('userInput');
  const text = input.value.trim();
  if (!text) return;

  const targets = state.target === 'both' ? ['claude', 'gemini'] : [state.target];

  // 检查目标服务是否就绪
  const notReady = targets.filter(s => !state.services[s].ready || !state.services[s].loggedIn);
  if (notReady.length === targets.length) {
    // 所有目标都未就绪
    for (const s of notReady) {
      addMessage(s, `${s} 未连接，请先打开并登录`, 'error');
    }
    return;
  }

  // 添加用户消息到 UI
  addUserMessage(text);

  // 发送到 service worker
  state.port.postMessage({
    type: 'INJECT_MESSAGE',
    text,
    targets
  });

  input.value = '';
  autoResize(input);

  // 保存到历史
  state.chatHistory.push({ role: 'user', text, timestamp: Date.now() });
  saveHistory();
}

// ========== 输入框自适应高度 ==========
function autoResize(textarea) {
  textarea.style.height = '24px';
  textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
}

// ========== 聊天历史存储 ==========
function saveHistory() {
  chrome.storage.local.set({
    geclaude_history: state.chatHistory.slice(-100) // 保留最近100条
  });
}

function loadHistory() {
  chrome.storage.local.get('geclaude_history', (result) => {
    if (result.geclaude_history) {
      state.chatHistory = result.geclaude_history;
    }
  });
}

function clearChat() {
  state.chatHistory = [];
  saveHistory();

  for (const service of ['claude', 'gemini']) {
    const container = document.getElementById(`${service}Messages`);
    container.innerHTML = '';
    const welcome = document.createElement('div');
    welcome.className = 'welcome-msg';
    const url = service === 'claude' ? 'https://claude.ai' : 'https://gemini.google.com';
    welcome.innerHTML = `<p>打开 <a href="${url}" target="_blank">${url}</a> 并登录你的账号</p><p>然后在下方输入框发送消息</p>`;
    container.appendChild(welcome);
    streamingElements[service] = null;
  }
}

// ========== 事件绑定 ==========
function initEvents() {
  const input = document.getElementById('userInput');
  const sendBtn = document.getElementById('sendBtn');

  // 发送
  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // 自适应高度
  input.addEventListener('input', () => autoResize(input));

  // 目标选择器
  document.querySelectorAll('.target-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.target-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.target = btn.dataset.target;

      // 更新 placeholder
      const placeholders = {
        both: '输入消息，同时发送给 Claude 和 Gemini...',
        claude: '输入消息，发送给 Claude...',
        gemini: '输入消息，发送给 Gemini...'
      };
      input.placeholder = placeholders[state.target];
    });
  });

  // 打开服务页面
  document.querySelectorAll('.open-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const service = btn.dataset.service;
      state.port.postMessage({ type: 'OPEN_SERVICE', service });
      btn.textContent = '已打开';
      btn.disabled = true;
      setTimeout(() => { btn.disabled = false; }, 3000);
    });
  });

  // 清空对话
  document.getElementById('clearBtn').addEventListener('click', clearChat);
}

// ========== 初始化 ==========
function init() {
  connect();
  initEvents();
  loadHistory();
}

init();

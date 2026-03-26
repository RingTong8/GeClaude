# GeClaude

Claude & Gemini 双栏 AI 对比工具。左边 Claude，右边 Gemini，底部一个输入框同时发送问题到两边。

**无需 API Key**，直接用你自己的 claude.ai 和 gemini.google.com 账号。

## 安装运行

需要 [Node.js](https://nodejs.org/) v18+

```bash
git clone -b claude/dual-ai-chatbot-interface-hzsrm https://github.com/RingTong8/GeClaude.git
cd GeClaude
npm install
npm start
```

## 使用方法

1. 启动后左右两栏分别显示 Claude 和 Gemini 网页
2. 各自登录你的账号
3. 在底部输入框输入问题 → Enter 发送
4. 问题会同时注入到两边的聊天框并发送
5. 左右对比两个 AI 的回答

## 功能

- 左右并排嵌入 claude.ai 和 gemini.google.com
- 底部共享输入栏，一次输入同时发送
- 各自独立的登录状态和会话
- 工具栏刷新、后退按钮
- 暗色主题

## Chrome 插件

`chrome-extension` 文件夹包含一个 Chrome 插件，一键并排打开两个 AI 网站。

安装：Chrome → `chrome://extensions/` → 开发者模式 → 加载已解压的扩展程序 → 选择 `chrome-extension` 文件夹

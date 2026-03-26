# GeClaude

Claude & Gemini 双栏 AI 对比聊天工具。输入一个问题，同时获取两个 AI 的回答，左右对比。

## 功能

- 一个输入框，同时发送给 Claude 和 Gemini
- 左右并排展示两个 AI 的回答
- 流式输出，实时看到回答生成
- Markdown 渲染（代码高亮、表格、列表等）
- 支持多轮对话
- 可选择不同模型（Sonnet/Opus/Haiku, Flash/Pro）

## 安装运行

需要 [Node.js](https://nodejs.org/) v18+

```bash
git clone https://github.com/RingTong8/GeClaude.git
cd GeClaude
npm install
npm start
```

## 配置

首次启动会自动弹出设置窗口，填入：

- **Claude API Key**：从 [console.anthropic.com](https://console.anthropic.com/) 获取
- **Gemini API Key**：从 [aistudio.google.com](https://aistudio.google.com/apikey) 获取

Key 仅保存在本地，不上传任何服务器。

## Chrome 插件

`chrome-extension` 文件夹包含一个简单的 Chrome 插件，一键并排打开两个 AI 网站。

安装：Chrome → `chrome://extensions/` → 开发者模式 → 加载已解压的扩展程序 → 选择 `chrome-extension` 文件夹

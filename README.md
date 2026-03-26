# GeClaude

Claude & Gemini 双栏并排对话工具。左边 Claude，右边 Gemini，同时使用两个 AI。

## 桌面客户端（推荐）

使用 Electron，可以完整嵌入 claude.ai 和 gemini.google.com，无任何限制。

### 准备

- 安装 [Node.js](https://nodejs.org/)（v18 或更高版本）

### 运行

```bash
npm install
npm start
```

### 功能

- 左右并排显示 Claude 和 Gemini
- 各自独立的会话和登录状态
- 工具栏刷新、后退按钮
- 可拖拽调整窗口大小

## Chrome 插件（推荐）

最简单的方案，无需安装任何依赖。

### 安装步骤

1. 打开 Chrome，地址栏输入 `chrome://extensions/`
2. 右上角开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择项目中的 `chrome-extension` 文件夹
5. 点击插件图标，选择「左右分屏打开」

### 功能

- 一键左右分屏：左边 Claude，右边 Gemini
- 也可以单独打开 Claude 或 Gemini
- 零配置，无需 API Key

## 桌面客户端

使用 Electron，可以完整嵌入两个网站到同一个窗口内。

### 准备

- 安装 [Node.js](https://nodejs.org/)（v18 或更高版本）

### 运行

```bash
npm install
npm start
```

## 网页版

直接用浏览器打开 `index.html` 即可。

> 注意：claude.ai 和 gemini.google.com 可能会阻止 iframe 嵌入，网页版提供了"并排打开窗口"按钮作为备选方案。

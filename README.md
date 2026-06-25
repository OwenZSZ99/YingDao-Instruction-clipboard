# 影刀指令暂存板 (YingDao Clipboard)

> 一个本地运行的网页工具，用于在不同影刀 RPA 应用之间快速复制指令。

## 使用场景

```
影刀应用A                  影刀应用B
    |                         |
    |  Ctrl+C 复制指令         |
    ↓                         |
  打开本网页                  |
    |                         |
    |  Ctrl+V 粘贴并保存      |
    |                         |
    |           切换到 ───────→|
    |                         |
    |              点击"复制" |
    |                         |
    |                Ctrl+V 粘贴到影刀B
```

## 功能

- **📋 粘贴区域** — 醒目的虚线框粘贴区，粘贴后自动解析显示
- **💾 保存 / 自动保存** — 手动保存或停止输入 3 秒后自动保存到 localStorage
- **📋 一键复制** — 保留原始剪贴板格式（text/html），影刀 B 识别无压力
- **📜 历史记录** — 右侧栏记录每次保存的指令，支持：
  - 单条复制（保留格式）
  - 多选批量复制
  - 自定义命名（点击 ✏️ 重命名）
  - 单条删除 / 清空全部
- **🎨 指令卡片** — 自动解析指令格式，分类着色 + 语法高亮
  - 支持 `web.create("url")`、`打开网页("url")`、`点击元素(selector:="#btn")` 等格式
  - 变量 `{{...}}` 紫色徽章高亮
  - 参数名 `name:=value` 蓝色高亮
- **⌨️ 快捷键**
  - `Ctrl+S` — 保存
  - `Ctrl+Shift+C` — 复制
- **🧹 每次打开都是干净的** — 不自动恢复上一次的内容，干干爽爽

## 快速开始

1. 下载项目文件
2. 双击 `index.html` 在浏览器中打开
3. 从影刀复制指令，粘贴到网页中
4. 切换到另一个影刀实例，点击"复制"再粘贴

> 无需安装任何环境，双击即用。

## 项目结构

```
├── index.html      — 主页面
├── style.css       — 样式（Tailwind CSS + 自定义补充）
├── app.js          — 全部逻辑
└── README.md       — 本文件
```

## 技术栈

- **HTML5** + **Tailwind CSS** (CDN) + **Vanilla JavaScript**
- **Google Fonts**: Inter (UI) + JetBrains Mono (代码)
- 数据存储: **localStorage**（当前内容 + 历史记录）

### 零依赖

项目只需一个浏览器即可运行，不需要：

- ❌ Node.js / Python / 任何后端
- ❌ 数据库 / API / 网络同步
- ❌ React / Vue / Angular
- ❌ 安装 / 构建 / 编译

所有数据保存在浏览器本地，不经过任何服务器。

## 数据存储

| 键 | 说明 | 格式 |
|---|---|---|
| `yingdao_clipboard` | 当前内容 | `{content, time, formats}` |
| `yingdao_clipboard_history` | 历史记录数组 | `[{id, content, formats, time, summary, name}]` |

历史记录最多保留 50 条，超出的自动丢弃最早记录。

## 许可

仅供个人使用。

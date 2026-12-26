# ZCode & Codex Hyacine Theme · 风堇「晨昏之眼」主题套件

[![License: MIT](https://img.shields.io/badge/License-MIT-e88ca5.svg)](LICENSE)
[![Target: ZCode & Codex](https://img.shields.io/badge/Target-ZCode_%7C_Codex_CLI_%7C_Windows_Terminal-7bdcb5)](https://github.com/meat-daemon-404/zcode-hyacine-theme)

[简体中文](README.md) | [English](README.en.md)

> 以《崩坏：星穹铁道》角色**风堇（Hyacine · 晨昏之眼）**与小伊卡（Little Ica）为视觉灵感打造的 **ZCode 桌面端 + Codex CLI + Windows Terminal 全栈沉浸式主题套件**。融合晨曦樱粉（`#F4A7B9`）、天空薄荷青（`#7BDCB5`）、暮光金（`#F6D365`）与深邃夜空底色，兼顾长时间编码的低眩光高对比度与二次元呼吸感动效。

## 组件与使用

- **ZCode**：`zcode/hyacine-theme.mjs` 内含样式和监听脚本，没有单独的 CSS 文件。脚本轮询本机的 `127.0.0.1:9222`；仅在已启用该调试端口的本地 ZCode 环境中运行 `node zcode/hyacine-theme.mjs`。
- **Codex CLI**：将 `codex/Hyacine Dusklight.tmTheme` 复制到 Codex 主题目录，保留文件名中的空格和大小写。
- **Windows Terminal**：运行 `codex/add-terminal-profile.js` 时必须显式提供自己的 settings.json 路径，例如在仓库根目录运行以下命令（替换为真实路径）。脚本会改写该文件，先创建不覆盖旧备份的副本；背景图使用安装目录下的 `wallpapers/hyacine-static.jpg`。

  ```powershell
  node codex/add-terminal-profile.js "C:\path\to\settings.json"
  ```
- **快捷方式图标**：`icon/hyacine.ico`。

## 离线检查

在仓库根目录运行 `node scripts/verify-theme.mjs`，检查资源文件、打包清单和两份说明中的路径。此命令不会启动客户端、连接调试端口或修改终端设置。

## 许可证

本项目代码与配色方案基于 [MIT License](LICENSE) 开源；角色美术设定版权归米哈游（HoYoverse）所有，仅作非商业个人桌面美化分享。

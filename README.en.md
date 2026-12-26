# ZCode & Codex Hyacine Theme ("Eye of Twilight" Suite)

[![License: MIT](https://img.shields.io/badge/License-MIT-e88ca5.svg)](LICENSE)
[![Target: ZCode & Codex](https://img.shields.io/badge/Target-ZCode_%7C_Codex_CLI_%7C_Windows_Terminal-7bdcb5)](https://github.com/meat-daemon-404/zcode-hyacine-theme)

[简体中文](README.md) | [English](README.en.md)

> A cohesive developer theme suite inspired by **Hyacine (Eye of Twilight)** & Little Ica from *Honkai: Star Rail*, designed for **ZCode Desktop**, **Codex CLI**, and **Windows Terminal**. Combines blossom pink (`#F4A7B9`), celadon mint (`#7BDCB5`), twilight gold (`#F6D365`), and deep night slate for high-contrast, low-fatigue coding sessions.

## Components and usage

- **ZCode**: `zcode/hyacine-theme.mjs` contains both the stylesheet and the watcher. Run `node zcode/hyacine-theme.mjs` only with a local ZCode instance already configured for debugging at `127.0.0.1:9222`.
- **Codex CLI**: Copy `codex/Hyacine Dusklight.tmTheme` to your Codex themes directory, preserving the spaces and capitalization.
- **Windows Terminal**: `codex/add-terminal-profile.js` requires you to explicitly supply your own settings.json path. From the repository root, run the command below (replace the example path with your real path). It rewrites that file after creating a backup without overwriting existing backups. The background uses `wallpapers/hyacine-static.jpg` from the installation directory.

  ```powershell
  node codex/add-terminal-profile.js "C:\path\to\settings.json"
  ```
- **Shortcut icon**: `icon/hyacine.ico`.

## Offline verification

Run `node scripts/verify-theme.mjs` from the repository root to check the assets, package file list and paths in both READMEs. This does not start a client, connect to a debugging port or change terminal settings.

## License

Theme code and color palettes are released under the [MIT License](LICENSE). Character artwork and IP belong to HoYoverse and are shared strictly for non-commercial fan customization.

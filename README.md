<p align="center">
  <a href="https://opencode.ai">
    <picture>
      <source srcset=".github/assets/logo-ornate-dark.svg" media="(prefers-color-scheme: dark)">
      <source srcset=".github/assets/logo-ornate-light.svg" media="(prefers-color-scheme: light)">
      <img src=".github/assets/logo-ornate-light.svg" alt="OpenCode logo">
    </picture>
  </a>
</p>
<p align="center">The open source AI coding agent.</p>
<p align="center">
  <a href="https://opencode.ai/discord"><img alt="Discord" src="https://img.shields.io/discord/1391832426048651334?style=flat-square&label=discord" /></a>
  <a href="https://www.npmjs.com/package/@opencode/cli"><img alt="npm" src="https://img.shields.io/npm/v/@opencode/cli?style=flat-square" /></a>
  <a href="https://github.com/anomalyco/opencode/actions/workflows/release.yml"><img alt="Build status" src="https://img.shields.io/github/actions/workflow/status/anomalyco/opencode/release.yml?style=flat-square&branch=dev" /></a>
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

[![OpenCode Terminal UI](services/site/public/v1/docs/assets/lander/screenshot.png)](https://opencode.ai)

---

### Installation

```bash
# YOLO
curl -fsSL https://opencode.ai/v2/install | bash

# Package managers
npm i -g @opencode/cli@latest      # or bun/pnpm/yarn
brew install anomalyco/tap/opencode-v2 # macOS and Linux (recommended, always up to date)
brew install opencode              # macOS and Linux (official brew formula, updated less)
sudo pacman -S opencode            # Arch Linux (Stable)
paru -S opencode-beta              # Arch Linux (Latest from AUR)
mise use -g opencode               # Any OS
nix run github:anomalyco/opencode  # Nix
```

> [!TIP]
> Remove versions older than 0.1.x before installing.

### Desktop App (BETA)

OpenCode is also available as a desktop application. Download it from [opencode.ai/download](https://opencode.ai/download).

| Platform              | Download                           |
| --------------------- | ---------------------------------- |
| macOS (Apple Silicon) | `opencode-desktop-mac-arm64.dmg`   |
| macOS (Intel)         | `opencode-desktop-mac-x64.dmg`     |
| Windows               | `opencode-desktop-win-x64.exe`     |
| Linux                 | `.deb`, `.rpm`, or `.AppImage`     |

```bash
# macOS (Homebrew)
brew install --cask opencode-desktop
```

To build OpenCode (Rune) from source or try `dev` desktop builds, see [`packages/desktop`](./packages/desktop).

#### Installation Directory

The install script installs OpenCode to `$HOME/.opencode/bin`.

### TUI Copy Button & Prompt Context Menu (v2.6.7 Custom Build)

This build adds two clipboard UX improvements to the OpenCode terminal UI (`@opencode/tui`):

1. **Assistant Message Copy Button**:
   - Displays a `▢ Copy` button in the footer of completed assistant messages (`packages/tui/src/routes/session/assistant-copy-button.tsx`).
   - Copies the full assistant text content and verifies clipboard contents via `clipboard.read()` before showing the `"Copied!"` success toast.
2. **Prompt Right-Click Context Menu**:
   - Right-clicking inside the prompt editor (or its padded container) opens a pointer-positioned context menu (`packages/tui/src/component/prompt/prompt-context-menu.tsx`) with **Copy** and **Paste** only.
   - **Copy** is disabled when no prompt text is selected and writes only the selected prompt text (expanding tracked paste chips) when active.
   - **Paste** inserts clipboard text at the cursor or replaces selected text while preserving surrounding content, supporting English, Bangla, Unicode/emoji, and multiline text.
   - Dismisses cleanly on `Esc`, `Ctrl+C`, clicking outside, or selecting an action, while preserving existing keyboard shortcuts, left-click selection, and mouse wheel scrolling.

#### Building from Source & Global Installation

Requires **Bun `^1.4.4`** (per `package.json`):

```bash
cd packages/cli
OPENCODE_CHANNEL=latest OPENCODE_VERSION=2.6.7 \
  bun run script/build.ts --single --skip-install --skip-web-ui --outdir=/tmp/opencode-global-build
```

Before replacing an existing global binary at `$HOME/.opencode/bin/opencode`, create a timestamped backup in `$HOME/Backups/` and install atomically so any running managed service inode stays intact:

```bash
cp -p "$HOME/.opencode/bin/opencode" "$HOME/Backups/opencode-v2.6.7-original-$(date +%Y%m%d-%H%M)"
cp /tmp/opencode-global-build/cli-darwin-arm64/bin/opencode "$HOME/.opencode/bin/.opencode.tmp"
chmod 755 "$HOME/.opencode/bin/.opencode.tmp"
mv -f "$HOME/.opencode/bin/.opencode.tmp" "$HOME/.opencode/bin/opencode"
```

#### Known Limitations

- **Channel & service port binding**: Preview builds default `OPENCODE_CHANNEL` to the Git branch name, which uses a separate database and service port; release builds for global replacement must set `OPENCODE_CHANNEL=latest OPENCODE_VERSION=2.6.7`.
- **Large multiline pastes**: Pasting 3+ lines (or >150 characters) collapses into a `[Pasted ~N lines]` chip unless `prompt.paste` is `"full"`, and expands automatically on submit or copy.
- **Terminal mouse support**: Right-click menu opening requires a terminal emulator with mouse reporting enabled (enabled by default in OpenCode TUI).

### Agents

OpenCode includes two built-in agents you can switch between with the `Tab` key.

- **build** - Default, full-access agent for development work
- **plan** - Read-only agent for analysis and code exploration
  - Denies file edits by default
  - Asks permission before running bash commands
  - Ideal for exploring unfamiliar codebases or planning changes

Also included is a **general** subagent for complex searches and multistep tasks.
This is used internally and can be invoked using `@general` in messages.

Learn more about [agents](https://opencode.ai/docs/agents).

### Documentation

For more info on how to configure OpenCode, [**head over to our docs**](https://opencode.ai/docs).

### Contributing

If you're interested in contributing to OpenCode, please read our [contributing docs](./CONTRIBUTING.md) before submitting a pull request.

### Building on OpenCode

If you are working on a project that's related to OpenCode and is using "opencode" as part of its name, for example "opencode-dashboard" or "opencode-mobile", please add a note to your README to clarify that it is not built by the OpenCode team and is not affiliated with us in any way.

---

**Join our community** [Discord](https://discord.gg/opencode) | [X.com](https://x.com/opencode)

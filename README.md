<div align="center">
  <img src="icons/128x128@2x.png" alt="ZapiRust Logo" width="96" height="96" />
  <h1>ZapiRust</h1>
  <p>
    <strong>Lightweight native WhatsApp desktop client built with Rust, Tauri v2, SQLite, and <a href="https://github.com/oxidezap/whatsapp-rust">whatsapp-rust</a>.</strong><br />
    Multi-account, fast, zero Electron bloat.
  </p>
  <p>
    <a href="https://github.com/oxidezap/whatsapp-rust"><img src="https://img.shields.io/badge/Core-oxidezap%2Fwhatsapp--rust-16A34A?logo=rust" alt="Core: oxidezap/whatsapp-rust" /></a>
    <img src="https://img.shields.io/badge/Rust-2021-orange?logo=rust" alt="Rust" />
    <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/SQLite-FTS5-003B57?logo=sqlite" alt="SQLite FTS5" />
    <img src="https://img.shields.io/badge/License-MIT-22C55E" alt="MIT License" />
  </p>
</div>

<p align="center">
  <img src="docs/preview.png" alt="ZapiRust Desktop UI Preview" width="900" />
</p>

---

## Features

- **Multi-Account Support**: Add, rename, switch, and remove multiple WhatsApp accounts with isolated local session directories and per-account unread badges.
- **Full Messaging Experience**:
  - Send & receive messages with WhatsApp text formatting (`*bold*`, `_italic_`, `~strikethrough~`, `` `inline code` ``, and fenced code blocks).
  - Quote/reply to messages, edit sent messages, delete for everyone (revoke) or delete for me, and react with emojis.
  - Delivery & read receipt ticks, typing/presence indicators, and on-demand older message history sync from your phone.
  - Automatic LID-to-PN chat canonicalization so conversations stay unified.
- **Drag & Drop + Pre-Send Media Preview**:
  - Drag and drop files directly from your file manager, paste screenshots/files with `Ctrl+V`, or attach multiple files at once.
  - Interactive pre-send preview modal with `<img>` preview, playable `<video>` preview, `<audio>` player, and document cards (extension badge, filename, file size) plus per-file captions.
- **Rich Content & Link Previews**:
  - Live OpenGraph link previews both in the message composer (dismissible) and inside chat bubbles.
  - Record and send voice notes, share GPS coordinates/locations, and create multi-option polls.
- **Organized Inbox & Fast Search**:
  - Dedicated tabs for **Chats**, **Archived**, **Status**, **Channels**, and **Calls**.
  - Real two-way archive/unarchive sync with your phone, plus chat pinning and muting.
  - Instant full-text message search powered by **SQLite FTS5** alongside contact search and management.
- **Native Desktop Integration**:
  - System tray icon with unread count tooltip, close-to-tray behavior, desktop notifications, and single-instance lock.
  - Optional **App Lock PIN** to protect access to the app.
  - Custom native-feeling context menus and Linux WebKitGTK memory/cache tuning.

---

## Built With & Credits

ZapiRust is powered by these awesome open-source projects:

- **[whatsapp-rust](https://github.com/oxidezap/whatsapp-rust)** (`v0.8.0`, MIT License, by João Lucas / `oxidezap`) — The core asynchronous Rust implementation of the WhatsApp Web Multi-Device protocol powering all connections, encryption, history sync, media handling, and chat actions.
- **[Tauri v2](https://v2.tauri.app/)** — Native cross-platform desktop shell (WebKitGTK on Linux, WebView2 on Windows) with a minimal memory footprint.
- **[rusqlite](https://github.com/rusqlite/rusqlite)** — Local WAL-mode SQLite storage with FTS5 full-text indexing.
- **[reqwest](https://github.com/seanmonstar/reqwest)** — Async HTTP client used for OpenGraph link preview fetching.

---

## Getting Started

### Prerequisites

- **Rust** (`1.80+` recommended, tested with `rustc 1.100.1`)
- **Linux**: `webkit2gtk` (`libwebkit2gtk-4.1-dev`), `libgtk-3-dev`, `libayatana-appindicator3-dev` (or `libappindicator3-dev`), `librsvg2-dev`, `libssl-dev`
- **Windows**: Microsoft Edge WebView2 Runtime + MSVC Build Tools

### Build & Run

```bash
git clone https://github.com/patriotkusuma/zapirust.git
cd zapirust
cargo run
```

For an optimized release build:

```bash
cargo build --release
```

---

## Project Structure

```text
zapirust/
├── src/
│   ├── main.rs          # Tauri setup, tray, drag-and-drop events, IPC commands
│   ├── backend.rs       # whatsapp-rust client state, event loop, media & sync
│   ├── db.rs            # SQLite WAL + FTS5 schema and queries
│   ├── accounts.rs      # Multi-account isolation & App Lock PIN
│   └── link_preview.rs  # Cached OpenGraph metadata fetcher
├── dist/                # Lightweight HTML/CSS/JS frontend (zero node_modules)
├── icons/               # Cross-platform app icons (PNG & multi-size ICO)
├── docs/                # README assets
├── Cargo.toml
└── tauri.conf.json
```

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

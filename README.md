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
  <img src="docs/preview.png" alt="ZapiRust v0.2.0 Desktop UI Preview — Inline Upload Progress & Modern Chat" width="900" />
</p>

<details>
<summary>More v0.2.0 UI Screenshots (GitHub Dark + Status Peek &amp; 6-Theme Customizer)</summary>
<p align="center">
  <img src="docs/preview-status.png" alt="ZapiRust Status Updates Workspace on GitHub Dark Theme" width="900" />
</p>
<p align="center">
  <img src="docs/preview-themes.png" alt="ZapiRust Settings — 6 Themes, Custom Color Builder & Multi-Language" width="900" />
</p>
</details>

---

## Features

- **Multi-Account Support**: Add, rename, switch, and remove multiple WhatsApp accounts with isolated local session directories, separate SQLite stores, `Ctrl+1..9` switching, and per-account unread badges.
- **6 Pure Themes, Customizer & Multi-Language UI**:
  - Built-in theme engine (`Zapi Obsidian`, `Rustacean Forge`, `Electric Cyber`, `Amethyst Dusk`, `GitHub Dark`, and `Zapi Daylight`) decoupled from OS themes.
  - Live **Custom Theme Builder** with Accent, Canvas, Sidebar, Panel, Sent Bubble, and In Bubble color pickers, luminance-based automatic contrast, and JSON theme import/export.
  - Instant **Multi-Language Switching** (`en`, `id`, `jv`, `ms`, `ja`) across navigation, menus, Status, Business Hub, Settings, and date pills without restarting.
- **WhatsApp-Style Inline Attachment Sending & Preview**:
  - Drag and drop files, paste screenshots (`Ctrl+V`), or multi-select photos, videos, audio, and documents in the pre-send modal.
  - Clicking **Send** closes the preview immediately and streams uploads right inside the active chat bubble using `encrypt_media_streaming` + `upload_stream` with live byte-level progress (`app:upload-progress`), instant local cache preview, and in-bubble **Retry / Remove** on error.
- **Status Workspace & Peek Thumbnails**:
  - Dedicated right-side `Status Updates` workspace (`My Status` + `Recent Updates` grid) with local `jpeg_thumbnail` peek previews, colored text status swatches, segmented rings, fullscreen viewer, and accurate multi-account ownership.
- **Full Messaging, Business Hub & App State Sync**:
  - Two-way sync for Archive, Pin, Mute, Star, Read state, Clear/Delete chat, Locked Chats (PIN protected), Favorites, Call Logs, Online/Last Seen presence, real Poll voting, Pin-in-Chat, View Once media, Phone Sticker sync, Business Catalog / Profile / Order Inspector, Communities, and Channels.
  - OpenGraph Composer & Bubble Link Previews, Voice Notes (`1x`/`1.5x`/`2x`), Circular Video Notes (PTV), GPS Locations, `@mention` & `/quick-reply` autocomplete, and **SQLite FTS5** instant search (`Ctrl+F` in chat, `Ctrl+K` global).
- **Engine RAM Optimizer & Native Desktop Integration**:
  - Single-IPC `open_chat_snapshot` switching, `bg_sync_lock` anti-hang protection, `get_ram_stats` live memory telemetry, `optimize_ram` (Linux `malloc_trim(0)` + WebKitGTK 250 MB limits, Windows `EmptyWorkingSet` / `SetProcessWorkingSetSizeEx` + WebView2 `additionalBrowserArgs` limits, SQLite `wal_checkpoint(TRUNCATE)` & `shrink_memory`, 120 MB disk cache LRU pruning), and optional **Tray Auto-Hibernate**.
  - System tray unread count tooltip, close-to-tray, desktop notifications, single-instance lock, App Lock PIN, and OS autostart toggle.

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

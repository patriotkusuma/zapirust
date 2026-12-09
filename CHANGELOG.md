# Changelog

## [0.2.1] - 2026-12-09

- **Windows Memory Optimizer & WebView2 Tuning**:
  - Added native Windows Win32 RAM inspection (`K32GetProcessMemoryInfo` Working Set + Peak) and working set trimming (`SetProcessWorkingSetSizeEx` + `K32EmptyWorkingSet`) inside `optimize_ram` and `get_ram_stats`.
  - Tuned Edge WebView2 via `additionalBrowserArgs` in `tauri.conf.json` (`--renderer-process-limit=2`, `--js-flags=--max-old-space-size=256`, `--disable-background-networking`, preserved Tauri default flags).
- **Profile Picture Anti-Glitch & Sync Fixes**:
  - Layered initials `.avatar-fallback` behind opacity-transitioned `.avatar-img` and reused existing DOM avatar nodes across sidebar/account-bar/chat-header re-renders to eliminate avatar blinking.
  - Added cooldown-guarded `refresh_avatar` backend lookup so expired WhatsApp CDN URLs recover automatically on image error.
  - Wired `resolveChatAvatarUrl` into Status sidebar, Status pane cards, Status Viewer, and updated account-switcher avatars immediately when changing/removing profile photos in Settings.

## [0.2.0] - 2026-12-08

Major feature, performance, and desktop UI overhaul over `v0.1.1`.

### Appearance, Themes & Multi-Language
- **6 Original ZapiRust & Developer Themes**: Built-in independent theme engine (`Zapi Obsidian`, `Rustacean Forge`, `Electric Cyber`, `Amethyst Dusk`, `GitHub Dark`, `Zapi Daylight`) without relying on OS/GTK themes.
- **Custom Theme Builder**: Pick custom accent, background, sidebar, sent bubble, and received bubble colors live, with reset and JSON theme import/export.
- **Multi-Language UI (`en`, `id`, `jv`, `ms`, `ja`)**: Instant runtime language switching across navigation, menus, modals, Status, Business Hub, Settings, and date pills.
- **Chat Appearance**: Configurable message font sizes and custom chat wallpaper styles.

### UI Overhaul & Status Experience
- **Two-Pane Desktop Settings**: Redesigned Settings modal with category sidebar (`Profile`, `Notifications`, `Appearance`, `Privacy & Safety`, `Storage & System`) and pill toggle switches.
- **Clean Vector Chrome**: Replaced raw OS emoji chrome in buttons, popovers, folders, badges, and status controls with crisp monochrome SVGs.
- **Dedicated Status Updates Pane**: Added right-side `Status Updates` workspace (`My Status` + `Recent Updates` grid) with zero-lag embedded `jpeg_thumbnail` peek previews (`get_status_thumbnails`), background color swatches for text statuses, and direct status reply.
- **Accurate Status Sync Ownership**: Fixed `HistorySync` (`status_v3_messages` and `conversations`) reading both `key.participant` and `web_msg.participant` and validating against self PN/LID so contact statuses never mix into `My Status`.

### Performance, Anti-Hang & Memory
- **Instant Chat Switching**: Single-IPC `open_chat_snapshot` query (messages + starred + pinned + mark-read), optimistic `.active` row highlight, `DocumentFragment` timeline batching, and `selectSeq` race protection.
- **Background Throttling & RAM Optimizer**: Added `bg_sync_lock` single-flight guard against parallel `HistorySync` storms, debounced `wa:sync` / `wa:message` / search FTS5 queries, bounded concurrent media/link-preview queues, `releaseMediaElements()` to tear down `<video>`/`<audio>` decoders cleanly, WebKitGTK 250 MB memory pressure tuning, plus an active **Engine RAM Optimizer** (`get_ram_stats`, `optimize_ram` with Linux `malloc_trim(0)`, SQLite `wal_checkpoint(TRUNCATE)` & `shrink_memory`, 120 MB disk cache pruning, periodic 5-min background trim, and optional tray Auto-Hibernate).
- **WhatsApp-Style Inline Chat Attachment Progress**: Sending photos, videos, documents, voice notes, or video notes immediately closes the composer/preview dialog and drops an optimistic bubble right into the active chat with streaming encryption (`encrypt_media_streaming` + `upload_stream`), real-time byte upload progress (`app:upload-progress`), instant local preview display, and in-bubble Retry / Remove on network failure.

### Full Two-Way Sync & Messaging
- **Bi-Directional App State Sync**: Handled `ArchiveUpdate`, `PinUpdate`, `MuteUpdate`, `StarUpdate`, `MarkChatAsReadUpdate`, `DeleteChatUpdate`, `ClearChatUpdate`, `DeleteMessageForMeUpdate`, `LockChatUpdate`, `FavoritesUpdate`, `CallLogSync`, `GroupUpdate`, `PictureUpdate`, and `UserAboutUpdate`.
- **Presence & Phone Linking**: Live `Online` / `Last Seen` headers via `Event::Presence` plus 8-digit phone pairing code (`request_pairing_code`).
- **Interactive Rich Messaging**: Real Poll voting (`vote_poll` + `decrypt_vote_raw`), Pin Message in Chat (`pin_message_in_chat`), Outgoing & Inbound View Once media (`wrap_view_once`), Forward & Starred Messages, Lightbox zoom + Save As, `@mention` & `/quick-reply` autocomplete, interactive Location/Live Location/Contact cards, Find in Chat (`Ctrl+F`), and Chat Export (`.txt` / `.json`).
- **Media, Voice & Stickers Sync**: Circular Video Notes (PTV), Voice Notes with playback speed (`1x`/`1.5x`/`2x`), and phone Favorite/Recent Stickers sync (`FavoriteStickerUpdate`, `RemoveRecentStickerUpdate`, manual `sync_stickers_from_phone` + history harvester).

### Groups, Communities, Channels & Business
- **Advanced Group Admin**: Group photo update/remove, rename, description, invite copy/reset/join, promote/demote/kick, announce/locked/membership-approval toggles, pending join request approve/reject, and disappearing messages (`set_ephemeral`).
- **Communities & Full Channels**: List/create communities and subgroups (`create_community`, `create_community_subgroup`, `deactivate_community`), join/create/edit/delete Newsletters/Channels, send channel polls, and live reaction updates.
- **Contact Lookup & Labels**: Phone and `@username` verification (`check_user`), Business Labels, Quick Replies (`/`), and `Unread` / `Favorites` quick filters.
- **WhatsApp Business & Catalog Hub**: Storefront viewer (`get_business_catalog`) with Business Profile, Collections filter, pagination, composer product insert, Edit My Business Profile (`update_business_profile`), Order Inspector (`get_business_order`), and clickable `[Product:]` / `[Order:]` cards in chats.

### Desktop Extras
- Notification sound chime + toggle, Auto-download media toggle, App PIN lock & Locked Chats folder, Keyboard Shortcuts cheat sheet (`Ctrl+/`), single-instance tray focus, tray unread counter, and OS autostart toggle.

## [0.1.1] - 2026-12-07
- Grouped WhatsApp-style Status viewer, initial `status_v3_messages` sync, date grouping pills, clickable quoted replies, QR modal reliability fix, and custom toasts/dialogs.

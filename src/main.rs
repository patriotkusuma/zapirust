#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod accounts;
mod backend;
mod db;
mod link_preview;
mod teams_mode;

use std::sync::Arc;

use base64::Engine;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, DragDropEvent, Emitter, Manager, State, WindowEvent,
};

use accounts::{AccountInfo, AccountManager};
use backend::{
    update_tray_tooltip_count, BusinessStorefrontPayload, CommunityItem, ExportChatPayload,
    GroupInfoPayload, LabelsBundle, MediaPayload, MembershipRequestItem, MessageDeletedEvent,
    MessageUpdatedEvent, NewsletterItem, OrderDetailsPayload, ReactionEvent, StatusSnapshot,
    UserCheckResult,
};
use db::{
    CallLogItem, ChatSummary, ContactItem, MessageItem, OpenChatPayload, QuickReplyItem, SearchHit,
    SyncedStickerItem,
};
use teams_mode::{
    build_desktop_teams_url, normalize_teams_server_url, verify_teams_server, TeamsModeConfig,
    TeamsModeController,
};

#[tauri::command]
async fn list_accounts(mgr: State<'_, Arc<AccountManager>>) -> Result<Vec<AccountInfo>, String> {
    Ok(mgr.list_accounts().await)
}

#[tauri::command]
async fn switch_account(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: String,
) -> Result<StatusSnapshot, String> {
    mgr.switch_account(&account_id)
        .await
        .map_err(|e| e.to_string())?;
    let st = mgr
        .state_for(Some(&account_id))
        .await
        .map_err(|e| e.to_string())?;
    Ok(st.snapshot().await)
}

#[tauri::command]
async fn add_account(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    label: String,
) -> Result<AccountInfo, String> {
    mgr.add_account(app, &label)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn rename_account(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: String,
    label: String,
) -> Result<(), String> {
    mgr.rename_account(&account_id, &label)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn remove_account(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: String,
) -> Result<String, String> {
    let next_id = mgr
        .remove_account(app.clone(), &account_id)
        .await
        .map_err(|e| e.to_string())?;
    update_tray_tooltip_count(&app, mgr.total_unread().await);
    Ok(next_id)
}

#[tauri::command]
async fn get_status(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<StatusSnapshot, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    Ok(st.snapshot().await)
}

#[tauri::command]
async fn list_contacts(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    query: Option<String>,
) -> Result<Vec<ContactItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db
        .list_contacts(query.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_contact(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    phone_or_jid: String,
    name: String,
) -> Result<String, String> {
    let trimmed = phone_or_jid.trim();
    let jid = if trimmed.contains('@') {
        trimmed.to_string()
    } else {
        let digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();
        if digits.is_empty() {
            return Err("Invalid phone number".to_string());
        }
        format!("{digits}@s.whatsapp.net")
    };
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db
        .upsert_contact(&jid, &name, true)
        .map_err(|e| e.to_string())?;
    Ok(jid)
}

#[tauri::command]
async fn list_chats(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    query: Option<String>,
    category: Option<String>,
) -> Result<Vec<ChatSummary>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db
        .list_chats(query.as_deref(), category.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_status_updates(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<MessageItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db
        .list_status_updates(100)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_call_logs(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<CallLogItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db.list_call_logs(100).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_messages(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    limit: Option<u32>,
    offset: Option<u32>,
) -> Result<Vec<MessageItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db
        .get_messages(&chat_jid, limit.unwrap_or(80), offset.unwrap_or(0))
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn search_messages(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    query: String,
) -> Result<Vec<SearchHit>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db.search_messages(&query).map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_message(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    text: String,
    reply_to_id: Option<String>,
    reply_to_sender: Option<String>,
    reply_to_text: Option<String>,
    mentioned_jids: Option<Vec<String>>,
) -> Result<MessageItem, String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("Message cannot be empty".to_string());
    }
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_text(
        &chat_jid,
        trimmed,
        reply_to_id.as_deref(),
        reply_to_sender.as_deref(),
        reply_to_text.as_deref(),
        mentioned_jids,
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn edit_message(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    msg_id: String,
    new_text: String,
) -> Result<MessageUpdatedEvent, String> {
    let trimmed = new_text.trim();
    if trimmed.is_empty() {
        return Err("Edited message cannot be empty".to_string());
    }
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let updated = st
        .edit_message(&chat_jid, &msg_id, trimmed)
        .await
        .map_err(|e| e.to_string())?;
    let _ = app.emit("wa:msg_updated", updated.clone());
    Ok(updated)
}

#[tauri::command]
async fn delete_message(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    msg_id: String,
    for_everyone: bool,
    from_me: bool,
    sender_jid: Option<String>,
    ts: Option<i64>,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let acc_id = st.account_id.clone();
    st.delete_message(
        &chat_jid,
        &msg_id,
        for_everyone,
        from_me,
        sender_jid.as_deref(),
        ts,
    )
    .await
    .map_err(|e| e.to_string())?;
    if for_everyone {
        let _ = app.emit(
            "wa:msg_updated",
            MessageUpdatedEvent {
                account_id: acc_id,
                chat_jid,
                id: msg_id,
                text: "This message was deleted".to_string(),
                edited: false,
                msg_type: "deleted".to_string(),
            },
        );
    } else {
        let _ = app.emit(
            "wa:msg_deleted",
            MessageDeletedEvent {
                account_id: acc_id,
                chat_jid,
                id: msg_id,
            },
        );
    }
    Ok(())
}

#[tauri::command]
async fn send_image(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    caption: Option<String>,
    view_once: Option<bool>,
    transfer_id: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid image base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let progress = transfer_id.filter(|s| !s.is_empty()).map(|id| (app, id));
    st.send_image_with_progress(&chat_jid, bytes, &mime, caption.as_deref(), view_once.unwrap_or(false), progress)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_video(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    caption: Option<String>,
    view_once: Option<bool>,
    transfer_id: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid video base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let progress = transfer_id.filter(|s| !s.is_empty()).map(|id| (app, id));
    st.send_video_with_progress(&chat_jid, bytes, &mime, caption.as_deref(), view_once.unwrap_or(false), progress)
        .await
        .map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct CacheStats {
    media_bytes: u64,
    media_files: u64,
    db_bytes: u64,
}

fn decode_b64(data_base64: &str, label: &str) -> Result<Vec<u8>, String> {
    base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid {label} base64: {e}"))
}

#[tauri::command]
async fn send_gif(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    caption: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = decode_b64(&data_base64, "gif")?;
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.send_gif(&chat_jid, bytes, &mime, caption.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_video_note(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    transfer_id: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = decode_b64(&data_base64, "video note")?;
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    let progress = transfer_id.filter(|s| !s.is_empty()).map(|id| (app, id));
    st.send_video_note_with_progress(&chat_jid, bytes, &mime, progress)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_sticker(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    is_animated: bool,
) -> Result<MessageItem, String> {
    let bytes = decode_b64(&data_base64, "sticker")?;
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.send_sticker(&chat_jid, bytes, is_animated)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_push_name(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    name: String,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.update_push_name(&name).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_about_text(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    text: String,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.update_about_text(&text).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_blocklist(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<String>, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.get_blocklist().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn block_contact(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    jid: String,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.block_contact(&jid).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn unblock_contact(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    jid: String,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.unblock_contact(&jid).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_link_previews_disabled(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    disabled: bool,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.set_link_previews_disabled(disabled).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_cache_stats(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<CacheStats, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    let (media_bytes, media_files, db_bytes) = st.get_cache_stats();
    Ok(CacheStats {
        media_bytes,
        media_files,
        db_bytes,
    })
}

#[derive(Debug, Clone, serde::Serialize)]
struct RamStats {
    rss_bytes: u64,
    peak_rss_bytes: u64,
}

#[derive(Debug, Clone, serde::Serialize)]
struct RamOptimizeReport {
    before_bytes: u64,
    after_bytes: u64,
    freed_cache_bytes: u64,
    pruned_files: u64,
    cleared_previews: usize,
}

#[cfg(target_os = "windows")]
mod win_mem {
    use core::ffi::c_void;

    #[repr(C)]
    #[allow(non_snake_case)]
    pub struct PROCESS_MEMORY_COUNTERS {
        pub cb: u32,
        pub PageFaultCount: u32,
        pub PeakWorkingSetSize: usize,
        pub WorkingSetSize: usize,
        pub QuotaPeakPagedPoolUsage: usize,
        pub QuotaPagedPoolUsage: usize,
        pub QuotaPeakNonPagedPoolUsage: usize,
        pub QuotaNonPagedPoolUsage: usize,
        pub PagefileUsage: usize,
        pub PeakPagefileUsage: usize,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> *mut c_void;
        fn K32GetProcessMemoryInfo(
            process: *mut c_void,
            ppsmem_counters: *mut PROCESS_MEMORY_COUNTERS,
            cb: u32,
        ) -> i32;
        fn K32EmptyWorkingSet(process: *mut c_void) -> i32;
        fn SetProcessWorkingSetSizeEx(
            process: *mut c_void,
            dwMinimumWorkingSetSize: usize,
            dwMaximumWorkingSetSize: usize,
            Flags: u32,
        ) -> i32;
    }

    pub fn read_ram() -> (u64, u64) {
        let mut pmc = core::mem::MaybeUninit::<PROCESS_MEMORY_COUNTERS>::zeroed();
        let size = core::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
        unsafe {
            let ptr = pmc.as_mut_ptr();
            (*ptr).cb = size;
            if K32GetProcessMemoryInfo(GetCurrentProcess(), ptr, size) != 0 {
                let filled = pmc.assume_init();
                return (
                    filled.WorkingSetSize as u64,
                    filled.PeakWorkingSetSize.max(filled.WorkingSetSize) as u64,
                );
            }
        }
        (0, 0)
    }

    pub fn trim_ram() {
        unsafe {
            let h = GetCurrentProcess();
            let _ = SetProcessWorkingSetSizeEx(h, usize::MAX, usize::MAX, 0);
            let _ = K32EmptyWorkingSet(h);
        }
    }
}

fn read_process_ram() -> RamStats {
    #[cfg(target_os = "linux")]
    {
        if let Ok(status) = std::fs::read_to_string("/proc/self/status") {
            let mut rss_kb = 0u64;
            let mut peak_kb = 0u64;
            for line in status.lines() {
                if let Some(rest) = line.strip_prefix("VmRSS:") {
                    rss_kb = rest
                        .split_whitespace()
                        .next()
                        .and_then(|s| s.parse::<u64>().ok())
                        .unwrap_or(0);
                } else if let Some(rest) = line.strip_prefix("VmHWM:") {
                    peak_kb = rest
                        .split_whitespace()
                        .next()
                        .and_then(|s| s.parse::<u64>().ok())
                        .unwrap_or(0);
                }
            }
            return RamStats {
                rss_bytes: rss_kb.saturating_mul(1024),
                peak_rss_bytes: peak_kb.max(rss_kb).saturating_mul(1024),
            };
        }
    }
    #[cfg(target_os = "windows")]
    {
        let (rss_bytes, peak_rss_bytes) = win_mem::read_ram();
        if rss_bytes > 0 {
            return RamStats {
                rss_bytes,
                peak_rss_bytes,
            };
        }
    }
    RamStats {
        rss_bytes: 0,
        peak_rss_bytes: 0,
    }
}

fn malloc_trim_now() {
    #[cfg(all(target_os = "linux", target_env = "gnu"))]
    {
        extern "C" {
            fn malloc_trim(pad: usize) -> std::os::raw::c_int;
        }
        unsafe {
            let _ = malloc_trim(0);
        }
    }
    #[cfg(target_os = "windows")]
    {
        win_mem::trim_ram();
    }
}

async fn run_backend_ram_optimize(mgr: &AccountManager) -> RamOptimizeReport {
    let before = read_process_ram();
    let states = mgr.all_states().await;
    let mut freed_cache_bytes = 0u64;
    let mut pruned_files = 0u64;
    for st in states {
        st.db.optimize_memory();
        let (freed, files) = st.prune_media_cache(120 * 1024 * 1024);
        freed_cache_bytes = freed_cache_bytes.saturating_add(freed);
        pruned_files = pruned_files.saturating_add(files);
    }
    let cleared_previews = link_preview::clear_cache().await;
    malloc_trim_now();
    let after = read_process_ram();
    RamOptimizeReport {
        before_bytes: before.rss_bytes,
        after_bytes: after.rss_bytes,
        freed_cache_bytes,
        pruned_files,
        cleared_previews,
    }
}

#[tauri::command]
async fn clear_media_cache(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<u64, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    let freed = st.clear_media_cache();
    malloc_trim_now();
    Ok(freed)
}

#[tauri::command]
async fn get_ram_stats() -> Result<RamStats, String> {
    Ok(read_process_ram())
}

#[tauri::command]
async fn optimize_ram(mgr: State<'_, Arc<AccountManager>>) -> Result<RamOptimizeReport, String> {
    Ok(run_backend_ram_optimize(&mgr).await)
}

#[tauri::command]
async fn send_audio(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    ptt: bool,
    transfer_id: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid audio base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let progress = transfer_id.filter(|s| !s.is_empty()).map(|id| (app, id));
    st.send_audio_with_progress(&chat_jid, bytes, &mime, ptt, progress)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_document(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    file_name: String,
    mime: String,
    caption: Option<String>,
    transfer_id: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid file base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let progress = transfer_id.filter(|s| !s.is_empty()).map(|id| (app, id));
    st.send_document_with_progress(&chat_jid, bytes, &file_name, &mime, caption.as_deref(), progress)
        .await
        .map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct LocalFileMeta {
    path: String,
    name: String,
    ext: String,
    size: u64,
    mime: String,
    kind: String,
}

fn classify_local_ext(ext: &str) -> (&'static str, &'static str) {
    match ext {
        "png" => ("image", "image/png"),
        "webp" => ("image", "image/webp"),
        "gif" => ("image", "image/gif"),
        "jpg" | "jpeg" => ("image", "image/jpeg"),
        "webm" => ("video", "video/webm"),
        "mp4" | "mkv" | "mov" => ("video", "video/mp4"),
        "mp3" => ("audio", "audio/mpeg"),
        "wav" => ("audio", "audio/wav"),
        "m4a" => ("audio", "audio/mp4"),
        "ogg" | "opus" => ("audio", "audio/ogg"),
        "pdf" => ("document", "application/pdf"),
        "txt" | "md" | "log" | "csv" => ("document", "text/plain"),
        "json" => ("document", "application/json"),
        "zip" => ("document", "application/zip"),
        _ => ("document", "application/octet-stream"),
    }
}

#[tauri::command]
async fn fetch_link_preview(url: String) -> Option<link_preview::LinkPreview> {
    link_preview::fetch_preview(url).await
}

#[tauri::command]
fn inspect_local_files(paths: Vec<String>) -> Vec<LocalFileMeta> {
    paths
        .into_iter()
        .filter_map(|p| {
            let file_path = std::path::Path::new(&p);
            let meta = std::fs::metadata(file_path).ok()?;
            if !meta.is_file() {
                return None;
            }
            let name = file_path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("file")
                .to_string();
            let ext = file_path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            let (kind, mime) = classify_local_ext(&ext);
            Some(LocalFileMeta {
                path: p,
                name,
                ext,
                size: meta.len(),
                mime: mime.to_string(),
                kind: kind.to_string(),
            })
        })
        .collect()
}

#[tauri::command]
fn read_local_preview(path: String) -> Result<String, String> {
    let file_path = std::path::Path::new(&path);
    let meta = std::fs::metadata(file_path).map_err(|e| format!("Failed to stat file: {e}"))?;
    if !meta.is_file() {
        return Err("Not a regular file".into());
    }
    if meta.len() > 40 * 1024 * 1024 {
        return Err("File > 40 MB (preview skipped, ready to send)".into());
    }
    let ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let (_, mime) = classify_local_ext(&ext);
    let bytes = std::fs::read(file_path).map_err(|e| format!("Failed to read file: {e}"))?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{mime};base64,{b64}"))
}

#[tauri::command]
async fn send_local_file(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    path: String,
    caption: Option<String>,
    view_once: Option<bool>,
    transfer_id: Option<String>,
) -> Result<MessageItem, String> {
    let file_path = std::path::Path::new(&path);
    if !file_path.exists() {
        return Err(format!("File not found: {path}"));
    }
    let file_name = file_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("file")
        .to_string();
    let ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;

    let is_vo = view_once.unwrap_or(false);
    let (kind, mime) = classify_local_ext(&ext);
    let progress = transfer_id.filter(|s| !s.is_empty()).map(|id| (app, id));
    st.send_local_file_with_progress(
        &chat_jid,
        file_path,
        kind,
        mime,
        &file_name,
        caption.as_deref(),
        is_vo,
        progress,
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_location(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    latitude: f64,
    longitude: f64,
    name: Option<String>,
) -> Result<MessageItem, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_location(&chat_jid, latitude, longitude, name.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_poll(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    question: String,
    options: Vec<String>,
    allow_multiple: bool,
) -> Result<MessageItem, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_poll(&chat_jid, &question, options, allow_multiple)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_reaction(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    msg_id: String,
    from_me: bool,
    sender_jid: Option<String>,
    emoji: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let acc_id = st.account_id.clone();
    if let Some(reactions_json) = st
        .send_reaction(&chat_jid, &msg_id, from_me, sender_jid.as_deref(), &emoji)
        .await
        .map_err(|e| e.to_string())?
    {
        let _ = app.emit(
            "wa:reaction",
            ReactionEvent {
                account_id: acc_id,
                chat_jid,
                msg_id,
                reactions_json,
            },
        );
    }
    Ok(())
}

#[tauri::command]
async fn toggle_pin_chat(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    pinned: bool,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_pinned(&chat_jid, pinned)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn toggle_mute_chat(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    muted: bool,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_muted(&chat_jid, muted)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn delete_chat(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.delete_chat(&chat_jid).await.map_err(|e| e.to_string())?;
    update_tray_tooltip_count(&app, mgr.total_unread().await);
    Ok(())
}

#[tauri::command]
async fn clear_chat(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.clear_chat(&chat_jid).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn star_message(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    msg_id: String,
    from_me: bool,
    sender_jid: Option<String>,
    starred: bool,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_starred(&chat_jid, &msg_id, from_me, sender_jid.as_deref(), starred)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_starred_ids(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
) -> Result<Vec<String>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db.list_starred_ids(&chat_jid).map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_starred_messages(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<MessageItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db.list_starred_messages(100).map_err(|e| e.to_string())
}

#[tauri::command]
async fn forward_message(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    from_chat_jid: String,
    msg_id: String,
    target_jids: Vec<String>,
) -> Result<Vec<MessageItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.forward_message(&from_chat_jid, &msg_id, target_jids)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn vote_poll(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    poll_msg_id: String,
    selected_options: Vec<String>,
) -> Result<String, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.vote_poll(&chat_jid, &poll_msg_id, selected_options)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_profile_picture(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    data_base64: String,
) -> Result<Option<String>, String> {
    let bytes = decode_b64(&data_base64, "profile picture")?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let url = st
        .set_profile_picture(bytes)
        .await
        .map_err(|e| e.to_string())?;
    if let Some(ref u) = url {
        mgr.set_account_avatar(&st.account_id, Some(u)).await;
    }
    Ok(url)
}

#[tauri::command]
async fn remove_profile_picture(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.remove_profile_picture().await.map_err(|e| e.to_string())?;
    mgr.set_account_avatar(&st.account_id, None).await;
    Ok(())
}

#[tauri::command]
async fn refresh_avatar(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    jid: String,
) -> Result<Option<String>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.refresh_avatar(&jid).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn post_status_text(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    text: String,
    bg_argb: u32,
) -> Result<String, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_status_text(&text, bg_argb)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn post_status_media(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    data_base64: String,
    mime: String,
    caption: Option<String>,
) -> Result<String, String> {
    let bytes = decode_b64(&data_base64, "status media")?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_status_media(bytes, &mime, caption.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn revoke_status(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    msg_id: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.revoke_status(&msg_id).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_group_info(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
) -> Result<GroupInfoPayload, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.get_group_info(&group_jid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn create_group(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    subject: String,
    participant_phones: Vec<String>,
) -> Result<String, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.create_group(&subject, participant_phones)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_group_subject(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    subject: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.update_group_subject(&group_jid, &subject)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn leave_group(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.leave_group(&group_jid).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_ephemeral(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    jid: String,
    expiration_secs: u32,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_ephemeral(&jid, expiration_secs)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_group_description(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    description: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_group_description(&group_jid, &description)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn manage_group_participant(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    participant: String,
    action: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.manage_group_participant(&group_jid, &participant, &action)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_chat_locked(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    locked: bool,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_chat_locked(&chat_jid, locked)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_newsletters(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<NewsletterItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.list_newsletters().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn join_newsletter(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    invite_or_jid: String,
) -> Result<NewsletterItem, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.join_newsletter(&invite_or_jid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn leave_newsletter(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    newsletter_jid: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.leave_newsletter(&newsletter_jid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn create_newsletter(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    name: String,
    description: Option<String>,
) -> Result<NewsletterItem, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.create_newsletter(&name, description.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn fetch_newsletter_messages(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    newsletter_jid: String,
    count: Option<u32>,
) -> Result<Vec<MessageItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.fetch_newsletter_messages(&newsletter_jid, count.unwrap_or(30))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_labels(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<LabelsBundle, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.list_labels_bundle().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_label(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    id: Option<String>,
    name: String,
    color: i32,
) -> Result<String, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.save_label(id.as_deref(), &name, color)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn delete_label(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    label_id: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.delete_label(&label_id).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn toggle_chat_label(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    label_id: String,
    chat_jid: String,
    labeled: bool,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.toggle_chat_label(&label_id, &chat_jid, labeled)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_quick_replies(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<QuickReplyItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db.list_quick_replies().map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_quick_reply(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    id: Option<String>,
    shortcut: String,
    message: String,
    keywords: Option<Vec<String>>,
) -> Result<String, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.save_quick_reply(id.as_deref(), &shortcut, &message, keywords.unwrap_or_default())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn delete_quick_reply(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    id: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.delete_quick_reply(&id).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn export_chat(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    format: String,
) -> Result<ExportChatPayload, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.export_chat(&chat_jid, &format)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_autostart() -> Result<bool, String> {
    #[cfg(target_os = "linux")]
    {
        let path = linux_autostart_path()?;
        return Ok(path.exists());
    }
    #[cfg(target_os = "windows")]
    {
        let out = std::process::Command::new("reg")
            .args([
                "query",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "ZapiRust",
            ])
            .output()
            .map_err(|e| e.to_string())?;
        return Ok(out.status.success());
    }
    #[cfg(target_os = "macos")]
    {
        let path = mac_autostart_path()?;
        return Ok(path.exists());
    }
    #[allow(unreachable_code)]
    Ok(false)
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<bool, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    #[cfg(target_os = "linux")]
    {
        let path = linux_autostart_path()?;
        if enabled {
            if let Some(parent) = path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let content = format!(
                "[Desktop Entry]\nType=Application\nName=ZapiRust\nExec=\"{}\"\nX-GNOME-Autostart-enabled=true\nTerminal=false\n",
                exe.to_string_lossy()
            );
            std::fs::write(&path, content).map_err(|e| e.to_string())?;
        } else if path.exists() {
            std::fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
        return Ok(enabled);
    }
    #[cfg(target_os = "windows")]
    {
        let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
        if enabled {
            let val = format!("\"{}\"", exe.to_string_lossy());
            let status = std::process::Command::new("reg")
                .args(["add", key, "/v", "ZapiRust", "/t", "REG_SZ", "/d", &val, "/f"])
                .status()
                .map_err(|e| e.to_string())?;
            if !status.success() {
                return Err("Failed to add Windows startup registry key".to_string());
            }
        } else {
            let _ = std::process::Command::new("reg")
                .args(["delete", key, "/v", "ZapiRust", "/f"])
                .status();
        }
        return Ok(enabled);
    }
    #[cfg(target_os = "macos")]
    {
        let path = mac_autostart_path()?;
        if enabled {
            if let Some(parent) = path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let plist = format!(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict><key>Label</key><string>com.harmony.whatsie-native</string><key>ProgramArguments</key><array><string>{}</string></array><key>RunAtLoad</key><true/></dict></plist>\n",
                exe.to_string_lossy()
            );
            std::fs::write(&path, plist).map_err(|e| e.to_string())?;
        } else if path.exists() {
            std::fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
        return Ok(enabled);
    }
    #[allow(unreachable_code)]
    Ok(false)
}

#[cfg(target_os = "linux")]
fn linux_autostart_path() -> Result<std::path::PathBuf, String> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(std::path::PathBuf::from)
        .or_else(|| {
            std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".config"))
        })
        .ok_or_else(|| "Cannot determine HOME / XDG_CONFIG_HOME".to_string())?;
    Ok(base.join("autostart").join("zapirust.desktop"))
}

#[cfg(target_os = "macos")]
fn mac_autostart_path() -> Result<std::path::PathBuf, String> {
    let home = std::env::var_os("HOME")
        .map(std::path::PathBuf::from)
        .ok_or_else(|| "Cannot determine HOME".to_string())?;
    Ok(home
        .join("Library")
        .join("LaunchAgents")
        .join("com.harmony.whatsie-native.plist"))
}

#[tauri::command]
async fn list_chat_shared_items(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
) -> Result<Vec<MessageItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db
        .list_chat_shared_items(&chat_jid, 100)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn subscribe_presence(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.subscribe_presence(&chat_jid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_typing_state(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    mode: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_typing_state(&chat_jid, &mode)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn request_pairing_code(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    phone: String,
) -> Result<String, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.request_pairing_code(&phone)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_synced_stickers(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<SyncedStickerItem>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db.list_synced_stickers(64).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_frequent_emojis(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<String>, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.db.get_frequent_emojis(16).map_err(|e| e.to_string())
}

#[tauri::command]
async fn toggle_archive_chat(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    archived: bool,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.set_archived(&chat_jid, archived)
        .await
        .map_err(|e| e.to_string())?;
    update_tray_tooltip_count(&app, mgr.total_unread().await);
    Ok(())
}

#[tauri::command]
fn has_app_pin(mgr: State<'_, Arc<AccountManager>>) -> bool {
    mgr.has_pin()
}

#[tauri::command]
fn set_app_pin(mgr: State<'_, Arc<AccountManager>>, pin: Option<String>) -> Result<(), String> {
    mgr.set_pin(pin.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
fn verify_app_pin(mgr: State<'_, Arc<AccountManager>>, pin: String) -> bool {
    mgr.verify_pin(&pin)
}

#[tauri::command]
async fn download_media(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    msg_id: String,
) -> Result<MediaPayload, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.download_media(&chat_jid, &msg_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn logout(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.logout(app.clone()).await.map_err(|e| e.to_string())?;
    update_tray_tooltip_count(&app, mgr.total_unread().await);
    Ok(())
}

#[tauri::command]
async fn sync_chat_history(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    count: Option<i32>,
) -> Result<bool, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.sync_chat_history(&chat_jid, count.unwrap_or(50))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn mark_read(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
) -> Result<(), String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let _ = st.mark_chat_read_sync(&chat_jid).await;
    update_tray_tooltip_count(&app, mgr.total_unread().await);
    let chat_bg = chat_jid.clone();
    tauri::async_runtime::spawn(async move {
        st.mark_remote_read(&chat_bg).await;
    });
    Ok(())
}

#[tauri::command]
async fn open_chat_snapshot(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    limit: Option<u32>,
) -> Result<OpenChatPayload, String> {
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    let payload = st
        .db
        .open_chat_snapshot(&chat_jid, limit.unwrap_or(60))
        .map_err(|e| e.to_string())?;
    let total_unread = mgr.total_unread().await;
    update_tray_tooltip_count(&app, total_unread);
    let st_bg = Arc::clone(&st);
    let chat_bg = chat_jid;
    tauri::async_runtime::spawn(async move {
        st_bg.mark_remote_read(&chat_bg).await;
        let _ = st_bg.subscribe_presence(&chat_bg).await;
    });
    Ok(payload)
}

#[tauri::command]
async fn set_group_announce(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    announce: bool,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.set_group_announce(&group_jid, announce).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_group_locked(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    locked: bool,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.set_group_locked(&group_jid, locked).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_group_membership_approval(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    require_approval: bool,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.set_group_membership_approval(&group_jid, require_approval)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_group_membership_requests(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
) -> Result<Vec<MembershipRequestItem>, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.get_group_membership_requests(&group_jid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn respond_group_membership_request(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    participant_jid: String,
    approve: bool,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.respond_group_membership_request(&group_jid, &participant_jid, approve)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn set_group_picture(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
    data_base64: String,
) -> Result<(), String> {
    let bytes = decode_b64(&data_base64, "group photo")?;
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.set_group_picture(&group_jid, bytes).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn remove_group_picture(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.remove_group_picture(&group_jid).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn revoke_group_invite(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    group_jid: String,
) -> Result<String, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.revoke_group_invite(&group_jid).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn join_group_invite(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    invite_or_url: String,
) -> Result<String, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.join_group_invite(&invite_or_url).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn check_user(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    query: String,
) -> Result<Vec<UserCheckResult>, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.check_user(&query).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_communities(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<Vec<CommunityItem>, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.list_communities().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn create_community(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    name: String,
    description: Option<String>,
) -> Result<String, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.create_community(&name, description.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn create_community_subgroup(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    community_jid: String,
    subject: String,
) -> Result<String, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.create_community_subgroup(&community_jid, &subject)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn deactivate_community(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    community_jid: String,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.deactivate_community(&community_jid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_newsletter(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    newsletter_jid: String,
    name: Option<String>,
    description: Option<String>,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.update_newsletter(&newsletter_jid, name.as_deref(), description.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn delete_newsletter(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    newsletter_jid: String,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.delete_newsletter(&newsletter_jid)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_newsletter_poll(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    newsletter_jid: String,
    question: String,
    options: Vec<String>,
    multi: bool,
) -> Result<String, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.send_newsletter_poll(&newsletter_jid, &question, options, multi)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn pin_message_in_chat(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    msg_id: String,
    from_me: bool,
    sender_jid: Option<String>,
    pin: bool,
    duration_days: Option<u32>,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.pin_message_in_chat(&chat_jid, &msg_id, from_me, sender_jid.as_deref(), pin, duration_days)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_business_catalog(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    target_jid: Option<String>,
    visitor_token: Option<String>,
    after_cursor: Option<String>,
) -> Result<BusinessStorefrontPayload, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.get_business_storefront(
        target_jid.as_deref(),
        visitor_token.as_deref(),
        after_cursor.as_deref(),
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_business_profile(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    description: Option<String>,
    address: Option<String>,
    email: Option<String>,
    websites: Option<Vec<String>>,
) -> Result<(), String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.update_business_profile(description, address, email, websites)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_business_order(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    seller_jid: String,
    order_id: String,
    token: String,
) -> Result<OrderDetailsPayload, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.get_business_order(&seller_jid, &order_id, &token)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn sync_stickers_from_phone(
    app: AppHandle,
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<usize, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.sync_stickers_from_phone(&app)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_status_thumbnails(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
) -> Result<std::collections::HashMap<String, String>, String> {
    let st = mgr.state_for(account_id.as_deref()).await.map_err(|e| e.to_string())?;
    st.get_status_thumbnails().map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_teams_mode(
    teams: State<'_, Arc<TeamsModeController>>,
) -> Result<TeamsModeConfig, String> {
    Ok(teams.get_config().await)
}

async fn switch_to_personal_mode(
    app: &AppHandle,
    open_teams_modal: bool,
) -> Result<TeamsModeConfig, String> {
    let mgr = app.state::<Arc<AccountManager>>();
    let teams = app.state::<Arc<TeamsModeController>>();
    let cur = teams.get_config().await;
    let cfg = TeamsModeConfig {
        enabled: false,
        server_url: cur.server_url,
        theme: cur.theme,
    };
    teams.save_config(cfg.clone()).await?;
    mgr.ensure_all_spawned(app).await;

    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_title("ZapiRust");
        if let Some(home) = teams.home_url().await {
            let _ = window.navigate(home);
        }
        if open_teams_modal {
            show_main_window(app);
            let _ = window.emit("app:open-teams-modal", ());
        }
    }
    if let Some(tray) = app.tray_by_id("main-tray") {
        let _ = tray.set_tooltip(Some("ZapiRust"));
    }
    Ok(cfg)
}

#[tauri::command]
async fn connect_teams_workspace(
    app: AppHandle,
    window: tauri::WebviewWindow,
    mgr: State<'_, Arc<AccountManager>>,
    teams: State<'_, Arc<TeamsModeController>>,
    server_url: String,
    theme: Option<String>,
) -> Result<TeamsModeConfig, String> {
    let clean_url = normalize_teams_server_url(&server_url)?;
    verify_teams_server(&clean_url).await?;
    let parsed = build_desktop_teams_url(&clean_url, theme.as_deref())?;

    mgr.stop_all_for_teams_mode().await;
    let cfg = TeamsModeConfig {
        enabled: true,
        server_url: Some(clean_url),
        theme,
    };
    teams.save_config(cfg.clone()).await?;

    let _ = window.set_title("ZapiRust Teams");
    if let Some(tray) = app.tray_by_id("main-tray") {
        let _ = tray.set_tooltip(Some("ZapiRust Teams (Cloud Mode)"));
    }
    window.navigate(parsed).map_err(|e| e.to_string())?;
    Ok(cfg)
}

#[tauri::command]
async fn disconnect_teams_workspace(app: AppHandle) -> Result<TeamsModeConfig, String> {
    switch_to_personal_mode(&app, false).await
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        if is_visible {
            let _ = window.hide();
            let _ = window.emit("app:tray-hidden", ());
        } else {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
            let _ = window.emit("app:tray-shown", ());
        }
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        let _ = window.emit("app:tray-shown", ());
    }
}

fn main() {
    tauri::Builder::default()
        .on_page_load(|webview, payload| {
            if matches!(payload.event(), tauri::webview::PageLoadEvent::Started)
                && payload
                    .url()
                    .query_pairs()
                    .any(|(k, v)| k == "zapirust_action" && v == "personal")
            {
                let app_handle = webview.app_handle().clone();
                tauri::async_runtime::spawn(async move {
                    let _ = switch_to_personal_mode(&app_handle, false).await;
                });
            }
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .invoke_handler(tauri::generate_handler![
            list_accounts,
            switch_account,
            add_account,
            rename_account,
            remove_account,
            get_status,
            list_contacts,
            save_contact,
            list_chats,
            list_status_updates,
            list_call_logs,
            get_messages,
            search_messages,
            send_message,
            edit_message,
            delete_message,
            send_image,
            send_video,
            send_gif,
            send_video_note,
            send_sticker,
            send_audio,
            send_document,
            update_push_name,
            update_about_text,
            get_blocklist,
            block_contact,
            unblock_contact,
            set_link_previews_disabled,
            get_cache_stats,
            clear_media_cache,
            fetch_link_preview,
            inspect_local_files,
            read_local_preview,
            send_local_file,
            send_location,
            send_poll,
            send_reaction,
            toggle_pin_chat,
            toggle_mute_chat,
            toggle_archive_chat,
            delete_chat,
            clear_chat,
            star_message,
            list_starred_ids,
            list_starred_messages,
            forward_message,
            vote_poll,
            set_profile_picture,
            remove_profile_picture,
            refresh_avatar,
            post_status_text,
            post_status_media,
            revoke_status,
            get_group_info,
            create_group,
            update_group_subject,
            set_group_description,
            manage_group_participant,
            leave_group,
            set_ephemeral,
            set_chat_locked,
            list_newsletters,
            join_newsletter,
            leave_newsletter,
            create_newsletter,
            fetch_newsletter_messages,
            list_labels,
            save_label,
            delete_label,
            toggle_chat_label,
            list_quick_replies,
            save_quick_reply,
            delete_quick_reply,
            export_chat,
            get_autostart,
            set_autostart,
            list_chat_shared_items,
            subscribe_presence,
            set_typing_state,
            request_pairing_code,
            list_synced_stickers,
            get_frequent_emojis,
            has_app_pin,
            set_app_pin,
            verify_app_pin,
            download_media,
            sync_chat_history,
            mark_read,
            open_chat_snapshot,
            set_group_announce,
            set_group_locked,
            set_group_membership_approval,
            get_group_membership_requests,
            respond_group_membership_request,
            set_group_picture,
            remove_group_picture,
            revoke_group_invite,
            join_group_invite,
            check_user,
            list_communities,
            create_community,
            create_community_subgroup,
            deactivate_community,
            update_newsletter,
            delete_newsletter,
            send_newsletter_poll,
            pin_message_in_chat,
            get_business_catalog,
            update_business_profile,
            get_business_order,
            sync_stickers_from_phone,
            get_status_thumbnails,
            get_ram_stats,
            optimize_ram,
            get_teams_mode,
            connect_teams_workspace,
            disconnect_teams_workspace,
            logout
        ])
        .setup(|app| {
            #[cfg(target_os = "linux")]
            {
                use webkit2gtk::{MemoryPressureSettings, WebsiteDataManager};
                let mut mps = MemoryPressureSettings::new();
                mps.set_memory_limit(250);
                mps.set_conservative_threshold(0.5);
                mps.set_strict_threshold(0.75);
                mps.set_kill_threshold(0.0);
                mps.set_poll_interval(15.0);
                WebsiteDataManager::set_memory_pressure_settings(&mut mps);
            }

            let data_dir = app.path().app_data_dir()?;
            let teams_ctrl = TeamsModeController::init(data_dir.clone())?;
            let teams_enabled = teams_ctrl.is_enabled_sync();
            app.manage(teams_ctrl.clone());

            let mgr = AccountManager::init_with_spawn(app.handle(), data_dir, !teams_enabled)?;
            app.manage(mgr.clone());

            let ram_mgr = Arc::clone(&mgr);
            tauri::async_runtime::spawn(async move {
                let mut tick = tokio::time::interval(std::time::Duration::from_secs(300));
                tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
                tick.tick().await;
                loop {
                    tick.tick().await;
                    let _ = run_backend_ram_optimize(&ram_mgr).await;
                }
            });

            if let Some(window) = app.get_webview_window("main") {
                if let Ok(initial_url) = window.url() {
                    let ctrl = Arc::clone(&teams_ctrl);
                    tauri::async_runtime::block_on(async move {
                        ctrl.set_home_url(initial_url).await;
                    });
                }
                if teams_enabled {
                    let ctrl = Arc::clone(&teams_ctrl);
                    let win_teams = window.clone();
                    let app_teams = app.handle().clone();
                    tauri::async_runtime::spawn(async move {
                        let cfg = ctrl.get_config().await;
                        if let Some(url_str) = cfg.server_url {
                            if verify_teams_server(&url_str).await.is_ok() {
                                if let Ok(parsed) =
                                    build_desktop_teams_url(&url_str, cfg.theme.as_deref())
                                {
                                    let _ = win_teams.set_title("ZapiRust Teams");
                                    if let Some(tray) = app_teams.tray_by_id("main-tray") {
                                        let _ = tray.set_tooltip(Some("ZapiRust Teams (Cloud Mode)"));
                                    }
                                    let _ = win_teams.navigate(parsed);
                                    return;
                                }
                            }
                            let _ = win_teams.emit("app:teams-offline", url_str);
                        }
                    });
                }

                #[cfg(target_os = "linux")]
                let _ = window.with_webview(|wv| {
                    use webkit2gtk::{CacheModel, SettingsExt, WebContextExt, WebViewExt};
                    if let Some(ctx) = wv.inner().context() {
                        ctx.set_cache_model(CacheModel::DocumentViewer);
                    }
                    if let Some(settings) = wv.inner().settings() {
                        settings.set_enable_developer_extras(false);
                    }
                });

                let win_clone = window.clone();
                window.on_window_event(move |event| match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        let _ = win_clone.hide();
                        let _ = win_clone.emit("app:tray-hidden", ());
                    }
                    WindowEvent::DragDrop(dd) => match dd {
                        DragDropEvent::Enter { .. } => {
                            let _ = win_clone.emit("app:drag-enter", ());
                        }
                        DragDropEvent::Leave => {
                            let _ = win_clone.emit("app:drag-leave", ());
                        }
                        DragDropEvent::Drop { paths, .. } => {
                            let _ = win_clone.emit("app:drag-leave", ());
                            let str_paths: Vec<String> = paths
                                .iter()
                                .filter_map(|p| p.to_str().map(str::to_string))
                                .collect();
                            if !str_paths.is_empty() {
                                let _ = win_clone.emit("app:file-drop", str_paths);
                            }
                        }
                        _ => {}
                    },
                    _ => {}
                });
            }

            let show_item = MenuItem::with_id(app, "show_hide", "Show / Hide", true, None::<&str>)?;
            let switch_mode_item =
                MenuItem::with_id(app, "switch_mode", "Teams Pro / Personal Mode", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &switch_mode_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&menu)
                .tooltip("ZapiRust")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show_hide" => toggle_main_window(app),
                    "switch_mode" => {
                        let app_handle = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let was_enabled = app_handle
                                .state::<Arc<TeamsModeController>>()
                                .get_config()
                                .await
                                .enabled;
                            let _ = switch_to_personal_mode(&app_handle, !was_enabled).await;
                        });
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            tray_builder.build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running WhatSie Native");
}

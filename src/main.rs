#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod accounts;
mod backend;
mod db;
mod link_preview;

use std::sync::Arc;

use base64::Engine;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, DragDropEvent, Emitter, Manager, State, WindowEvent,
};

use accounts::{AccountInfo, AccountManager};
use backend::{
    update_tray_tooltip_count, MediaPayload, MessageDeletedEvent, MessageUpdatedEvent,
    ReactionEvent, StatusSnapshot,
};
use db::{CallLogItem, ChatSummary, ContactItem, MessageItem, SearchHit};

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
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    caption: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid image base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_image(&chat_jid, bytes, &mime, caption.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_video(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    caption: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid video base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_video(&chat_jid, bytes, &mime, caption.as_deref())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_audio(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    mime: String,
    ptt: bool,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid audio base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_audio(&chat_jid, bytes, &mime, ptt)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn send_document(
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    data_base64: String,
    file_name: String,
    mime: String,
    caption: Option<String>,
) -> Result<MessageItem, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid file base64: {e}"))?;
    let st = mgr
        .state_for(account_id.as_deref())
        .await
        .map_err(|e| e.to_string())?;
    st.send_document(&chat_jid, bytes, &file_name, &mime, caption.as_deref())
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
    mgr: State<'_, Arc<AccountManager>>,
    account_id: Option<String>,
    chat_jid: String,
    path: String,
    caption: Option<String>,
) -> Result<MessageItem, String> {
    let file_path = std::path::Path::new(&path);
    let bytes = std::fs::read(file_path).map_err(|e| format!("Failed to read file: {e}"))?;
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

    let (kind, mime) = classify_local_ext(&ext);
    match kind {
        "image" => st
            .send_image(&chat_jid, bytes, mime, caption.as_deref())
            .await
            .map_err(|e| e.to_string()),
        "video" => st
            .send_video(&chat_jid, bytes, mime, caption.as_deref())
            .await
            .map_err(|e| e.to_string()),
        "audio" => st
            .send_audio(&chat_jid, bytes, mime, false)
            .await
            .map_err(|e| e.to_string()),
        _ => st
            .send_document(&chat_jid, bytes, &file_name, mime, caption.as_deref())
            .await
            .map_err(|e| e.to_string()),
    }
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
    st.db
        .set_chat_pinned(&chat_jid, pinned)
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
    st.db
        .set_chat_muted(&chat_jid, muted)
        .map_err(|e| e.to_string())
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
    st.db.mark_chat_read(&chat_jid).map_err(|e| e.to_string())?;
    update_tray_tooltip_count(&app, mgr.total_unread().await);
    tauri::async_runtime::spawn(async move {
        st.mark_remote_read(&chat_jid).await;
    });
    Ok(())
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let is_visible = window.is_visible().unwrap_or(false);
        if is_visible {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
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
            send_audio,
            send_document,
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
            has_app_pin,
            set_app_pin,
            verify_app_pin,
            download_media,
            sync_chat_history,
            mark_read,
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
            let mgr = AccountManager::init(app.handle(), data_dir)?;
            app.manage(mgr);

            if let Some(window) = app.get_webview_window("main") {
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
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                .menu(&menu)
                .tooltip("ZapiRust")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show_hide" => toggle_main_window(app),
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

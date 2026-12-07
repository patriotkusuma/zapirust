use std::path::PathBuf;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::Context;
use base64::Engine;
use qrcode::render::svg;
use qrcode::QrCode;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;
use tokio::sync::RwLock;
use whatsapp_rust::download::DownloadLimits;
use whatsapp_rust::prelude::*;
use whatsapp_rust::protobuf::Message as ProtoMessage;
use whatsapp_rust::send::{EditOptions, RevokeType};
use whatsapp_rust::wacore::download::MediaType;
use whatsapp_rust::wacore::proto_helpers::MessageExt;
use whatsapp_rust::wacore::types::presence::{ChatActivity, ReceiptType};
use whatsapp_rust::wacore_binary::JidExt;
use whatsapp_rust::{
    MessageId, MessageRef, ProfilePictureRequest, ProfilePictureTarget, ProfilePictureType,
    UploadOptions,
};

use crate::accounts::AccountManager;
use crate::db::{short_jid, AppDb, CallLogItem, ChatSummary, MessageItem};

#[derive(Debug, Clone, Serialize)]
pub struct StatusSnapshot {
    pub account_id: String,
    pub status: String,
    pub qr_svg: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AccountStatusEvent {
    pub account_id: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AccountQrEvent {
    pub account_id: String,
    pub qr_svg: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AccountSyncEvent {
    pub account_id: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct AccountMessageEvent {
    pub account_id: String,
    pub message: MessageItem,
}

#[derive(Debug, Clone, Serialize)]
pub struct MediaPayload {
    pub msg_type: String,
    pub mime: String,
    pub data_url: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MessageUpdatedEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub id: String,
    pub text: String,
    pub edited: bool,
    pub msg_type: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MessageDeletedEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub id: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReceiptEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub msg_ids: Vec<String>,
    pub status: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReactionEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub msg_id: String,
    pub reactions_json: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct TypingEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub is_typing: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct CallLogEvent {
    pub account_id: String,
    pub call: CallLogItem,
}

pub struct WaState {
    pub account_id: String,
    account_label: RwLock<String>,
    pub db: Arc<AppDb>,
    pub data_dir: PathBuf,
    pub media_cache_dir: PathBuf,
    client: RwLock<Option<Arc<Client>>>,
    status: RwLock<String>,
    qr_svg: RwLock<Option<String>>,
    task_handle: std::sync::Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}

impl WaState {
    pub fn new(
        account_id: String,
        account_label: String,
        db: Arc<AppDb>,
        data_dir: PathBuf,
    ) -> Arc<Self> {
        let media_cache_dir = data_dir.join("media_cache");
        let _ = std::fs::create_dir_all(&media_cache_dir);
        Arc::new(Self {
            account_id,
            account_label: RwLock::new(account_label),
            db,
            data_dir,
            media_cache_dir,
            client: RwLock::new(None),
            status: RwLock::new("connecting".to_string()),
            qr_svg: RwLock::new(None),
            task_handle: std::sync::Mutex::new(None),
        })
    }

    pub async fn set_label(&self, label: &str) {
        *self.account_label.write().await = label.to_string();
    }

    pub async fn status_string(&self) -> String {
        self.status.read().await.clone()
    }

    pub fn abort_task(&self) {
        if let Some(handle) = self.task_handle.lock().expect("task mutex").take() {
            handle.abort();
        }
    }

    pub async fn snapshot(&self) -> StatusSnapshot {
        StatusSnapshot {
            account_id: self.account_id.clone(),
            status: self.status.read().await.clone(),
            qr_svg: self.qr_svg.read().await.clone(),
        }
    }

    pub async fn send_text(
        &self,
        chat_jid: &str,
        text: &str,
        reply_to_id: Option<&str>,
        reply_to_sender: Option<&str>,
        reply_to_text: Option<&str>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let out_msg = if let Some(qid) = reply_to_id.filter(|s| !s.is_empty()) {
            let mut ctx = wa::ContextInfo::default();
            ctx.stanza_id = Some(qid.to_string());
            if let Some(sender) = reply_to_sender.filter(|s| !s.is_empty()) {
                ctx.participant = Some(sender.to_string());
            }
            if let Some(qtext) = reply_to_text {
                ctx.quoted_message =
                    whatsapp_rust::protobuf::MessageField::some(wa::Message::text(qtext));
            }
            wa::Message::text_with_context(text, ctx)
        } else {
            wa::Message::text(text)
        };

        let sent = client
            .send_message(jid, out_msg)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send message: {e}"))?;

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: text.to_string(),
            ts: unix_now_secs(),
            msg_type: "text".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: None,
            quoted_id: reply_to_id.map(str::to_string),
            quoted_sender: reply_to_sender.map(str::to_string),
            quoted_text: reply_to_text.map(str::to_string),
            media_mime: None,
            media_proto: None,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn edit_message(
        &self,
        chat_jid: &str,
        msg_id: &str,
        new_text: &str,
    ) -> anyhow::Result<MessageUpdatedEvent> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        client
            .edit_message_raw(jid, msg_id, wa::Message::text(new_text), EditOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("failed to edit message: {e}"))?;

        self.db
            .update_message_text(chat_jid, msg_id, new_text, true, None)?;

        Ok(MessageUpdatedEvent {
            account_id: self.account_id.clone(),
            chat_jid: chat_jid.to_string(),
            id: msg_id.to_string(),
            text: new_text.to_string(),
            edited: true,
            msg_type: "text".to_string(),
        })
    }

    pub async fn delete_message(
        &self,
        chat_jid: &str,
        msg_id: &str,
        for_everyone: bool,
        from_me: bool,
        sender_jid: Option<&str>,
        ts: Option<i64>,
    ) -> anyhow::Result<()> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        if for_everyone {
            client
                .revoke_message_raw(&jid, msg_id, RevokeType::Sender)
                .await
                .map_err(|e| anyhow::anyhow!("failed to revoke message: {e}"))?;
            self.db.update_message_text(
                chat_jid,
                msg_id,
                "This message was deleted",
                false,
                Some("deleted"),
            )?;
        } else {
            let parsed_sender = sender_jid
                .filter(|s| !s.is_empty() && *s != "me")
                .and_then(|s| s.parse::<Jid>().ok());
            if let Ok(mid) = MessageId::new(msg_id) {
                if let Ok(mref) = MessageRef::new(&jid, mid, parsed_sender.as_ref(), from_me) {
                    let _ = client
                        .chat_actions()
                        .delete_message_for_me(&mref, true, ts)
                        .await;
                }
            }
            self.db.delete_message_local(chat_jid, msg_id)?;
        }
        Ok(())
    }

    pub async fn send_image(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let upload = client
            .upload(bytes, MediaType::Image, UploadOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("image upload failed: {e}"))?;

        let mut img = wa::message::ImageMessage::default();
        img.url = Some(upload.url);
        img.direct_path = Some(upload.direct_path);
        img.media_key = Some(upload.media_key.to_vec());
        img.file_enc_sha256 = Some(upload.file_enc_sha256.to_vec());
        img.file_sha256 = Some(upload.file_sha256.to_vec());
        img.file_length = Some(upload.file_length);
        img.media_key_timestamp = Some(upload.media_key_timestamp);
        img.mimetype = Some(mime.to_string());
        if let Some(cap) = caption.filter(|c| !c.trim().is_empty()) {
            img.caption = Some(cap.to_string());
        }

        let mut proto = wa::Message::default();
        proto.image_message = whatsapp_rust::protobuf::MessageField::some(img);
        let proto_bytes = proto.try_encode_to_vec().ok();

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send image: {e}"))?;

        let display_text = caption
            .filter(|c| !c.trim().is_empty())
            .map(|c| format!("[Image] {c}"))
            .unwrap_or_else(|| "[Image]".to_string());

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: display_text,
            ts: unix_now_secs(),
            msg_type: "image".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: None,
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: Some(mime.to_string()),
            media_proto: proto_bytes,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn send_video(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let upload = client
            .upload(bytes, MediaType::Video, UploadOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("video upload failed: {e}"))?;

        let mut vid = wa::message::VideoMessage::default();
        vid.url = Some(upload.url);
        vid.direct_path = Some(upload.direct_path);
        vid.media_key = Some(upload.media_key.to_vec());
        vid.file_enc_sha256 = Some(upload.file_enc_sha256.to_vec());
        vid.file_sha256 = Some(upload.file_sha256.to_vec());
        vid.file_length = Some(upload.file_length);
        vid.media_key_timestamp = Some(upload.media_key_timestamp);
        vid.mimetype = Some(mime.to_string());
        if let Some(cap) = caption.filter(|c| !c.trim().is_empty()) {
            vid.caption = Some(cap.to_string());
        }

        let mut proto = wa::Message::default();
        proto.video_message = whatsapp_rust::protobuf::MessageField::some(vid);
        let proto_bytes = proto.try_encode_to_vec().ok();

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send video: {e}"))?;

        let display_text = caption
            .filter(|c| !c.trim().is_empty())
            .map(|c| format!("[Video] {c}"))
            .unwrap_or_else(|| "[Video]".to_string());

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: display_text,
            ts: unix_now_secs(),
            msg_type: "video".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: None,
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: Some(mime.to_string()),
            media_proto: proto_bytes,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn send_audio(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        ptt: bool,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let upload = client
            .upload(bytes, MediaType::Audio, UploadOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("audio upload failed: {e}"))?;

        let mut aud = wa::message::AudioMessage::default();
        aud.url = Some(upload.url);
        aud.direct_path = Some(upload.direct_path);
        aud.media_key = Some(upload.media_key.to_vec());
        aud.file_enc_sha256 = Some(upload.file_enc_sha256.to_vec());
        aud.file_sha256 = Some(upload.file_sha256.to_vec());
        aud.file_length = Some(upload.file_length);
        aud.media_key_timestamp = Some(upload.media_key_timestamp);
        aud.mimetype = Some(mime.to_string());
        aud.ptt = Some(ptt);

        let mut proto = wa::Message::default();
        proto.audio_message = whatsapp_rust::protobuf::MessageField::some(aud);
        let proto_bytes = proto.try_encode_to_vec().ok();

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send audio: {e}"))?;

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: if ptt { "[Voice Note]".to_string() } else { "[Audio]".to_string() },
            ts: unix_now_secs(),
            msg_type: "audio".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: None,
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: Some(mime.to_string()),
            media_proto: proto_bytes,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn send_document(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        file_name: &str,
        mime: &str,
        caption: Option<&str>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let upload = client
            .upload(bytes, MediaType::Document, UploadOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("document upload failed: {e}"))?;

        let mut doc = wa::message::DocumentMessage::default();
        doc.url = Some(upload.url);
        doc.direct_path = Some(upload.direct_path);
        doc.media_key = Some(upload.media_key.to_vec());
        doc.file_enc_sha256 = Some(upload.file_enc_sha256.to_vec());
        doc.file_sha256 = Some(upload.file_sha256.to_vec());
        doc.file_length = Some(upload.file_length);
        doc.media_key_timestamp = Some(upload.media_key_timestamp);
        doc.mimetype = Some(mime.to_string());
        doc.file_name = Some(file_name.to_string());
        if let Some(cap) = caption.filter(|c| !c.trim().is_empty()) {
            doc.caption = Some(cap.to_string());
        }

        let mut proto = wa::Message::default();
        proto.document_message = whatsapp_rust::protobuf::MessageField::some(doc);
        let proto_bytes = proto.try_encode_to_vec().ok();

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send document: {e}"))?;

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: format!("[Document: {file_name}]"),
            ts: unix_now_secs(),
            msg_type: "document".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: None,
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: Some(mime.to_string()),
            media_proto: proto_bytes,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn send_location(
        &self,
        chat_jid: &str,
        latitude: f64,
        longitude: f64,
        name: Option<&str>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let mut loc = wa::message::LocationMessage::default();
        loc.degrees_latitude = Some(latitude);
        loc.degrees_longitude = Some(longitude);
        if let Some(n) = name.filter(|s| !s.trim().is_empty()) {
            loc.name = Some(n.to_string());
        }

        let mut proto = wa::Message::default();
        proto.location_message = whatsapp_rust::protobuf::MessageField::some(loc);

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send location: {e}"))?;

        let label = name
            .filter(|s| !s.trim().is_empty())
            .map(|n| format!("[Location: {n} ({latitude:.5}, {longitude:.5})]"))
            .unwrap_or_else(|| format!("[Location: {latitude:.5}, {longitude:.5}]"));

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: label,
            ts: unix_now_secs(),
            msg_type: "text".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: None,
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: None,
            media_proto: None,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn send_poll(
        &self,
        chat_jid: &str,
        question: &str,
        options: Vec<String>,
        allow_multiple: bool,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;
        let selectable = if allow_multiple { 0 } else { 1 };

        let created = client
            .polls()
            .create(jid, question, &options, selectable)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send poll: {e}"))?;

        let opts_json = serde_json::to_string(&options).ok();
        let item = MessageItem {
            id: created.send_result().message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: format!("[Poll] {question}"),
            ts: unix_now_secs(),
            msg_type: "poll".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: opts_json,
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: None,
            media_proto: None,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn send_reaction(
        &self,
        chat_jid: &str,
        msg_id: &str,
        from_me: bool,
        sender_jid: Option<&str>,
        emoji: &str,
    ) -> anyhow::Result<Option<String>> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let mut key = wa::MessageKey::default();
        key.remote_jid = Some(chat_jid.to_string());
        key.from_me = Some(from_me);
        key.id = Some(msg_id.to_string());
        if !from_me && jid.is_group() {
            if let Some(s) = sender_jid.filter(|s| !s.is_empty() && *s != "me") {
                key.participant = Some(s.to_string());
            }
        }

        client
            .send_reaction_raw(jid, key, emoji)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send reaction: {e}"))?;

        self.db.upsert_reaction(chat_jid, msg_id, "me", emoji)
    }

    pub async fn mark_remote_read(&self, chat_jid: &str) {
        let Ok(jid) = chat_jid.parse::<Jid>() else {
            return;
        };
        let Ok(client) = self.connected_client().await else {
            return;
        };
        if let Ok(ids) = self.db.recent_incoming_ids(chat_jid, 10) {
            if !ids.is_empty() {
                let refs: Vec<&str> = ids.iter().map(String::as_str).collect();
                let _ = client.mark_as_read(&jid, None, &refs).await;
            }
        }
    }

    pub async fn sync_chat_history(&self, chat_jid: &str, count: i32) -> anyhow::Result<bool> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;
        let Some((oldest_id, from_me, ts_secs)) = self.db.oldest_message(chat_jid)? else {
            return Ok(false);
        };
        client
            .fetch_message_history(&jid, &oldest_id, from_me, ts_secs * 1000, count)
            .await
            .map_err(|e| anyhow::anyhow!("failed to request history sync: {e}"))?;
        Ok(true)
    }

    pub async fn set_archived(&self, chat_jid: &str, archived: bool) -> anyhow::Result<()> {
        self.db.set_chat_archived(chat_jid, archived)?;
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                if archived {
                    let _ = client.chat_actions().archive_chat(&jid, None).await;
                } else {
                    let _ = client.chat_actions().unarchive_chat(&jid, None).await;
                }
            }
        }
        Ok(())
    }

    pub async fn download_media(
        &self,
        chat_jid: &str,
        msg_id: &str,
    ) -> anyhow::Result<MediaPayload> {
        let Some((msg_type, media_mime, proto_bytes)) = self.db.get_media_proto(chat_jid, msg_id)?
        else {
            anyhow::bail!("No downloadable media metadata stored for this message");
        };

        let mime = media_mime.unwrap_or_else(|| match msg_type.as_str() {
            "image" => "image/jpeg".to_string(),
            "sticker" => "image/webp".to_string(),
            "video" => "video/mp4".to_string(),
            "audio" => "audio/ogg".to_string(),
            _ => "application/octet-stream".to_string(),
        });

        let cache_key = sanitize_filename(&format!("{chat_jid}_{msg_id}"));
        let cache_path = self.media_cache_dir.join(cache_key);

        let bytes = if cache_path.exists() {
            std::fs::read(&cache_path)?
        } else {
            let client = self.connected_client().await?;
            let raw_msg = wa::Message::decode_from_slice(&proto_bytes)
                .map_err(|e| anyhow::anyhow!("failed to decode media protobuf: {e}"))?;
            let msg = raw_msg.get_base_message();

            let downloaded = if let Some(img) = msg.image_message.as_option() {
                client.download(img, DownloadLimits::default()).await
            } else if let Some(stk) = msg.sticker_message.as_option() {
                client.download(stk, DownloadLimits::default()).await
            } else if let Some(aud) = msg.audio_message.as_option() {
                client.download(aud, DownloadLimits::default()).await
            } else if let Some(vid) = msg.video_message.as_option() {
                client.download(vid, DownloadLimits::default()).await
            } else if let Some(doc) = msg.document_message.as_option() {
                client.download(doc, DownloadLimits::default()).await
            } else {
                anyhow::bail!("Unsupported media message type");
            }
            .map_err(|e| anyhow::anyhow!("media download failed: {e}"))?;

            let _ = std::fs::write(&cache_path, &downloaded);
            downloaded
        };

        let clean_mime = mime.split(';').next().unwrap_or(&mime).trim().to_string();
        let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
        Ok(MediaPayload {
            msg_type,
            mime: clean_mime.clone(),
            data_url: format!("data:{clean_mime};base64,{b64}"),
        })
    }

    async fn connected_client(&self) -> anyhow::Result<Arc<Client>> {
        let guard = self.client.read().await;
        guard.clone().context("WhatsApp is not connected yet")
    }

    pub async fn logout(self: &Arc<Self>, app: AppHandle) -> anyhow::Result<()> {
        let maybe_client = self.client.write().await.take();
        if let Some(client) = maybe_client {
            let _ = client.logout().await;
        }
        self.abort_task();

        for suffix in ["", "-wal", "-shm"] {
            let p = self.data_dir.join(format!("whatsie-session.db{suffix}"));
            if p.exists() {
                let _ = std::fs::remove_file(&p);
            }
        }

        let _ = self.db.clear_all();
        *self.qr_svg.write().await = None;
        *self.status.write().await = "connecting".to_string();
        let _ = app.emit(
            "wa:status",
            AccountStatusEvent {
                account_id: self.account_id.clone(),
                status: "connecting".to_string(),
            },
        );
        let _ = app.emit(
            "wa:sync",
            AccountSyncEvent {
                account_id: self.account_id.clone(),
            },
        );

        let session_db_path = self.data_dir.join("whatsie-session.db");
        self.spawn(app, session_db_path);
        Ok(())
    }

    pub fn spawn(self: &Arc<Self>, app: AppHandle, session_db_path: PathBuf) {
        self.abort_task();
        let state = Arc::clone(self);
        let handle = tauri::async_runtime::spawn(async move {
            let store = match SqliteStore::open(session_db_path.to_string_lossy().as_ref()).await {
                Ok(s) => s,
                Err(e) => {
                    eprintln!("[wa-backend] failed to open session store: {e}");
                    *state.status.write().await = "error".to_string();
                    let _ = app.emit(
                        "wa:status",
                        AccountStatusEvent {
                            account_id: state.account_id.clone(),
                            status: "error".to_string(),
                        },
                    );
                    return;
                }
            };

            let s_qr = Arc::clone(&state);
            let app_qr = app.clone();

            let s_conn = Arc::clone(&state);
            let app_conn = app.clone();

            let s_out = Arc::clone(&state);
            let app_out = app.clone();

            let s_msg = Arc::clone(&state);
            let app_msg = app.clone();

            let s_ev = Arc::clone(&state);
            let app_ev = app.clone();

            let builder = Bot::builder()
                .with_backend(store)
                .on_qr_code(move |code, _timeout| {
                    let s = Arc::clone(&s_qr);
                    let app = app_qr.clone();
                    async move {
                        if let Ok(qr) = QrCode::new(code.as_bytes()) {
                            let svg_str = qr
                                .render::<svg::Color>()
                                .min_dimensions(220, 220)
                                .dark_color(svg::Color("#111b21"))
                                .light_color(svg::Color("#ffffff"))
                                .build();
                            *s.qr_svg.write().await = Some(svg_str.clone());
                            *s.status.write().await = "qr".to_string();
                            let _ = app.emit(
                                "wa:qr",
                                AccountQrEvent {
                                    account_id: s.account_id.clone(),
                                    qr_svg: svg_str,
                                },
                            );
                            let _ = app.emit(
                                "wa:status",
                                AccountStatusEvent {
                                    account_id: s.account_id.clone(),
                                    status: "qr".to_string(),
                                },
                            );
                        }
                    }
                })
                .on_connected(move |client| {
                    let s = Arc::clone(&s_conn);
                    let app = app_conn.clone();
                    async move {
                        *s.client.write().await = Some(Arc::clone(&client));
                        *s.qr_svg.write().await = None;
                        *s.status.write().await = "connected".to_string();
                        let _ = app.emit(
                            "wa:status",
                            AccountStatusEvent {
                                account_id: s.account_id.clone(),
                                status: "connected".to_string(),
                            },
                        );

                        let db_bg = Arc::clone(&s.db);
                        let app_bg = app.clone();
                        let acc_bg = s.account_id.clone();
                        tauri::async_runtime::spawn(async move {
                            if let Some(my_jid) = client.pn() {
                                let base_jid = my_jid.to_non_ad();
                                let req = ProfilePictureRequest::new(
                                    ProfilePictureTarget::Contact(&base_jid),
                                    ProfilePictureType::Preview,
                                );
                                if let Ok(outcome) = client.pictures().lookup(req).await {
                                    if let Some(pic) = outcome.into_found() {
                                        if let Some(mgr) = app_bg.try_state::<Arc<AccountManager>>() {
                                            mgr.set_account_avatar(&acc_bg, &pic.url).await;
                                            let _ = app_bg.emit(
                                                "wa:sync",
                                                AccountSyncEvent {
                                                    account_id: acc_bg.clone(),
                                                },
                                            );
                                        }
                                    }
                                }
                            }
                            sync_metadata_in_background(client, db_bg, app_bg, acc_bg).await;
                        });
                    }
                })
                .on_logged_out(move |_info| {
                    let s = Arc::clone(&s_out);
                    let app = app_out.clone();
                    async move {
                        *s.client.write().await = None;
                        *s.status.write().await = "logged_out".to_string();
                        let _ = app.emit(
                            "wa:status",
                            AccountStatusEvent {
                                account_id: s.account_id.clone(),
                                status: "logged_out".to_string(),
                            },
                        );
                    }
                })
                .on_message(move |ctx| {
                    let s = Arc::clone(&s_msg);
                    let app = app_msg.clone();
                    async move {
                        let c_guard = s.client.read().await.clone();
                        let chat_jid = if let Some(ref c) = c_guard {
                            canonical_jid(c, &ctx.info.source.chat).await
                        } else {
                            ctx.info.source.chat.to_string()
                        };
                        let sender_jid = if let Some(ref c) = c_guard {
                            canonical_jid(c, &ctx.info.source.sender).await
                        } else {
                            ctx.info.source.sender.to_string()
                        };
                        let from_me = ctx.info.source.is_from_me;
                        let base = ctx.message.get_base_message();

                        if let Some(proto_msg) = base.protocol_message.as_option() {
                            handle_protocol_message(
                                &s.db,
                                &app,
                                &s.account_id,
                                &chat_jid,
                                proto_msg,
                            );
                            return;
                        }

                        if let Some(react) = base.reaction_message.as_option() {
                            if let Some(target_id) =
                                react.key.as_option().and_then(|k| k.id.as_deref())
                            {
                                let emoji = react.text.as_deref().unwrap_or("");
                                let actor = if from_me { "me" } else { sender_jid.as_str() };
                                if let Ok(Some(reactions_json)) =
                                    s.db.upsert_reaction(&chat_jid, target_id, actor, emoji)
                                {
                                    let _ = app.emit(
                                        "wa:reaction",
                                        ReactionEvent {
                                            account_id: s.account_id.clone(),
                                            chat_jid,
                                            msg_id: target_id.to_string(),
                                            reactions_json,
                                        },
                                    );
                                }
                            }
                            return;
                        }

                        let push_name = ctx.info.push_name.trim().to_string();
                        if !from_me && !push_name.is_empty() {
                            let _ = s.db.upsert_contact(&sender_jid, &push_name, false);
                        }

                        let sender_name = if from_me {
                            "You".to_string()
                        } else if let Some(saved) = s.db.resolve_contact_name(&sender_jid) {
                            saved
                        } else if !push_name.is_empty() {
                            push_name.clone()
                        } else {
                            short_jid(&sender_jid).to_string()
                        };

                        let Some(extracted) = extract_message_details(&ctx.message) else {
                            return;
                        };

                        let item = MessageItem {
                            id: ctx.info.id.to_string(),
                            chat_jid: chat_jid.clone(),
                            sender_jid,
                            sender_name: sender_name.clone(),
                            from_me,
                            text: extracted.text.clone(),
                            ts: ctx.info.timestamp.as_secs(),
                            msg_type: extracted.msg_type,
                            edited: false,
                            receipt_status: 0,
                            reactions_json: "{}".to_string(),
                            poll_options_json: extracted.poll_options_json,
                            quoted_id: extracted.quoted_id,
                            quoted_sender: extracted.quoted_sender,
                            quoted_text: extracted.quoted_text,
                            media_mime: extracted.media_mime,
                            media_proto: extracted.media_proto,
                        };

                        let chat_name = if !from_me && !chat_jid.ends_with("@g.us") {
                            s.db.resolve_contact_name(&chat_jid)
                                .or_else(|| (!push_name.is_empty()).then_some(push_name.clone()))
                        } else {
                            None
                        };

                        if let Err(e) =
                            s.db.upsert_message_and_chat(&item, chat_name.as_deref(), !from_me)
                        {
                            eprintln!("[wa-backend] db upsert error: {e}");
                        } else {
                            let _ = app.emit(
                                "wa:message",
                                AccountMessageEvent {
                                    account_id: s.account_id.clone(),
                                    message: item,
                                },
                            );

                            if let Some(mgr) = app.try_state::<Arc<AccountManager>>() {
                                update_tray_tooltip_count(&app, mgr.total_unread().await);
                            }

                            if !from_me && !s.db.is_chat_muted(&chat_jid) {
                                let should_notify = app
                                    .get_webview_window("main")
                                    .map(|w| !w.is_focused().unwrap_or(false))
                                    .unwrap_or(true);
                                if should_notify {
                                    let label = s.account_label.read().await.clone();
                                    let title = format!("[{label}] {sender_name}");
                                    let _ = app
                                        .notification()
                                        .builder()
                                        .title(&title)
                                        .body(&extracted.text)
                                        .show();
                                }
                            }
                        }
                    }
                })
                .on_event_for(
                    &[
                        EventKind::HistorySync,
                        EventKind::ContactUpdate,
                        EventKind::ArchiveUpdate,
                        EventKind::Receipt,
                        EventKind::ChatPresence,
                        EventKind::IncomingCall,
                        EventKind::MissedCall,
                        EventKind::CallEndedElsewhere,
                    ],
                    move |event, client| {
                        let s = Arc::clone(&s_ev);
                        let app = app_ev.clone();
                        async move {
                            match &*event {
                                Event::Receipt(r) => {
                                    let status = match r.r#type {
                                        ReceiptType::Delivered => 1,
                                        ReceiptType::Read
                                        | ReceiptType::ReadSelf
                                        | ReceiptType::Played => 2,
                                        _ => return,
                                    };
                                    let chat_jid = canonical_jid(&client, &r.source.chat).await;
                                    let ids: Vec<String> =
                                        r.message_ids.iter().map(|id| id.to_string()).collect();
                                    if !ids.is_empty()
                                        && s.db.update_receipt_status(&chat_jid, &ids, status).is_ok()
                                    {
                                        let _ = app.emit(
                                            "wa:receipt",
                                            ReceiptEvent {
                                                account_id: s.account_id.clone(),
                                                chat_jid,
                                                msg_ids: ids,
                                                status,
                                            },
                                        );
                                    }
                                }
                                Event::ChatPresence(cp) => {
                                    let is_typing = matches!(
                                        cp.state,
                                        ChatActivity::Typing | ChatActivity::RecordingAudio
                                    );
                                    let chat_jid = canonical_jid(&client, &cp.source.chat).await;
                                    let _ = app.emit(
                                        "wa:typing",
                                        TypingEvent {
                                            account_id: s.account_id.clone(),
                                            chat_jid,
                                            is_typing,
                                        },
                                    );
                                }
                                Event::IncomingCall(call) => {
                                    let peer_jid = canonical_jid(&client, &call.from).await;
                                    let peer_name = s
                                        .db
                                        .resolve_contact_name(&peer_jid)
                                        .or_else(|| call.notify.clone())
                                        .unwrap_or_else(|| short_jid(&peer_jid).to_string());
                                    let item = CallLogItem {
                                        id: call.stanza_id.clone(),
                                        peer_jid,
                                        peer_name: peer_name.clone(),
                                        call_type: "incoming".to_string(),
                                        is_video: false,
                                        ts: call
                                            .timestamp
                                            .map(|t| t.as_secs())
                                            .unwrap_or_else(unix_now_secs),
                                        avatar_url: None,
                                    };
                                    if s.db.upsert_call_log(&item).is_ok() {
                                        let _ = app.emit(
                                            "wa:call",
                                            CallLogEvent {
                                                account_id: s.account_id.clone(),
                                                call: item,
                                            },
                                        );
                                        let label = s.account_label.read().await.clone();
                                        let _ = app
                                            .notification()
                                            .builder()
                                            .title(&format!("[{label}] Incoming Call"))
                                            .body(&peer_name)
                                            .show();
                                    }
                                }
                                Event::MissedCall(missed) => {
                                    let peer_jid = canonical_jid(&client, &missed.from).await;
                                    let peer_name = s
                                        .db
                                        .resolve_contact_name(&peer_jid)
                                        .unwrap_or_else(|| short_jid(&peer_jid).to_string());
                                    let item = CallLogItem {
                                        id: missed.call_id.clone(),
                                        peer_jid,
                                        peer_name: peer_name.clone(),
                                        call_type: "missed".to_string(),
                                        is_video: false,
                                        ts: missed.timestamp.as_secs(),
                                        avatar_url: None,
                                    };
                                    if s.db.upsert_call_log(&item).is_ok() {
                                        let _ = app.emit(
                                            "wa:call",
                                            CallLogEvent {
                                                account_id: s.account_id.clone(),
                                                call: item,
                                            },
                                        );
                                    }
                                }
                                Event::CallEndedElsewhere(ended) => {
                                    let peer_jid = canonical_jid(&client, &ended.from).await;
                                    let peer_name = s
                                        .db
                                        .resolve_contact_name(&peer_jid)
                                        .unwrap_or_else(|| short_jid(&peer_jid).to_string());
                                    let ctype = format!("{:?}", ended.outcome).to_lowercase();
                                    let item = CallLogItem {
                                        id: ended.call_id.clone(),
                                        peer_jid,
                                        peer_name,
                                        call_type: ctype,
                                        is_video: false,
                                        ts: ended.timestamp.as_secs(),
                                        avatar_url: None,
                                    };
                                    if s.db.upsert_call_log(&item).is_ok() {
                                        let _ = app.emit(
                                            "wa:call",
                                            CallLogEvent {
                                                account_id: s.account_id.clone(),
                                                call: item,
                                            },
                                        );
                                    }
                                }
                                Event::ContactUpdate(cu) => {
                                    let name = cu
                                        .action
                                        .full_name
                                        .as_deref()
                                        .or(cu.action.first_name.as_deref())
                                        .unwrap_or("")
                                        .trim();
                                    if !name.is_empty() {
                                        let _ = s.db.upsert_contact(&cu.jid.to_string(), name, true);
                                        if let Some(lid) = cu.action.lid_jid.as_deref() {
                                            let _ = s.db.upsert_contact(lid, name, true);
                                        }
                                        if let Some(pn) = cu.action.pn_jid.as_deref() {
                                            let _ = s.db.upsert_contact(pn, name, true);
                                        }
                                        let _ = app.emit(
                                            "wa:sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::ArchiveUpdate(au) => {
                                    let chat_jid = canonical_jid(&client, &au.jid).await;
                                    let archived = au.action.archived.unwrap_or(false);
                                    if s.db.set_chat_archived(&chat_jid, archived).is_ok() {
                                        if let Some(mgr) = app.try_state::<Arc<AccountManager>>() {
                                            update_tray_tooltip_count(
                                                &app,
                                                mgr.total_unread().await,
                                            );
                                        }
                                        let _ = app.emit(
                                            "wa:sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::HistorySync(lazy) => {
                                    if let Some(history) = lazy.get() {
                                        for pn in &history.pushnames {
                                            if let (Some(id), Some(name)) =
                                                (pn.id.as_deref(), pn.pushname.as_deref())
                                            {
                                                let _ = s.db.upsert_contact(id, name, false);
                                            }
                                        }

                                        let mut batch = Vec::new();
                                        for conv in &history.conversations {
                                            let raw_jid = conv.id.clone();
                                            if raw_jid.is_empty() {
                                                continue;
                                            }
                                            let jid = match raw_jid.parse::<Jid>() {
                                                Ok(parsed) => canonical_jid(&client, &parsed).await,
                                                Err(_) => raw_jid,
                                            };
                                            let conv_name = conv
                                                .name
                                                .as_deref()
                                                .or(conv.display_name.as_deref())
                                                .filter(|n| !n.trim().is_empty())
                                                .map(str::to_string)
                                                .or_else(|| s.db.resolve_contact_name(&jid))
                                                .unwrap_or_else(|| short_jid(&jid).to_string());

                                            let mut msgs = Vec::new();
                                            let mut latest_ts: i64 = 0;
                                            let mut latest_text = String::new();

                                            for sync_msg in &conv.messages {
                                                let Some(web_msg) = sync_msg.message.as_option()
                                                else {
                                                    continue;
                                                };
                                                let Some(key) = web_msg.key.as_option() else {
                                                    continue;
                                                };
                                                let Some(msg_id) = key.id.as_ref() else {
                                                    continue;
                                                };
                                                let Some(extracted) = web_msg
                                                    .message
                                                    .as_option()
                                                    .and_then(extract_message_details)
                                                else {
                                                    continue;
                                                };

                                                let from_me = key.from_me.unwrap_or(false);
                                                let sender_jid = key
                                                    .participant
                                                    .clone()
                                                    .unwrap_or_else(|| jid.clone());
                                                let sender_name = if from_me {
                                                    "You".to_string()
                                                } else if let Some(saved) =
                                                    s.db.resolve_contact_name(&sender_jid)
                                                {
                                                    saved
                                                } else {
                                                    web_msg
                                                        .push_name
                                                        .as_deref()
                                                        .filter(|n| !n.trim().is_empty())
                                                        .unwrap_or_else(|| short_jid(&sender_jid))
                                                        .to_string()
                                                };
                                                let ts = web_msg.message_timestamp.unwrap_or(0) as i64;

                                                if ts >= latest_ts {
                                                    latest_ts = ts;
                                                    latest_text = extracted.text.clone();
                                                }

                                                msgs.push(MessageItem {
                                                    id: msg_id.clone(),
                                                    chat_jid: jid.clone(),
                                                    sender_jid,
                                                    sender_name,
                                                    from_me,
                                                    text: extracted.text,
                                                    ts,
                                                    msg_type: extracted.msg_type,
                                                    edited: false,
                                                    receipt_status: 0,
                                                    reactions_json: "{}".to_string(),
                                                    poll_options_json: extracted.poll_options_json,
                                                    quoted_id: extracted.quoted_id,
                                                    quoted_sender: extracted.quoted_sender,
                                                    quoted_text: extracted.quoted_text,
                                                    media_mime: extracted.media_mime,
                                                    media_proto: extracted.media_proto,
                                                });
                                            }

                                            let chat = ChatSummary {
                                                jid,
                                                name: conv_name,
                                                last_message: latest_text,
                                                last_ts: latest_ts,
                                                unread_count: conv.unread_count.unwrap_or(0) as i64,
                                                avatar_url: None,
                                                pinned: false,
                                                muted: false,
                                                archived: conv.archived.unwrap_or(false),
                                            };
                                            batch.push((chat, msgs));
                                        }

                                        if !history.status_v3_messages.is_empty() {
                                            let mut status_msgs = Vec::new();
                                            let mut latest_st_ts: i64 = 0;
                                            let mut latest_st_text = String::new();

                                            for web_msg in &history.status_v3_messages {
                                                let Some(key) = web_msg.key.as_option() else {
                                                    continue;
                                                };
                                                let Some(msg_id) = key.id.as_ref() else {
                                                    continue;
                                                };
                                                let Some(extracted) = web_msg
                                                    .message
                                                    .as_option()
                                                    .and_then(extract_message_details)
                                                else {
                                                    continue;
                                                };
                                                let from_me = key.from_me.unwrap_or(false);
                                                let raw_sender = key
                                                    .participant
                                                    .clone()
                                                    .or_else(|| key.remote_jid.clone())
                                                    .unwrap_or_else(|| "status@broadcast".to_string());
                                                let sender_jid = match raw_sender.parse::<Jid>() {
                                                    Ok(parsed) => canonical_jid(&client, &parsed).await,
                                                    Err(_) => raw_sender,
                                                };
                                                let sender_name = if from_me {
                                                    "You".to_string()
                                                } else if let Some(saved) =
                                                    s.db.resolve_contact_name(&sender_jid)
                                                {
                                                    saved
                                                } else {
                                                    web_msg
                                                        .push_name
                                                        .as_deref()
                                                        .filter(|n| !n.trim().is_empty())
                                                        .unwrap_or_else(|| short_jid(&sender_jid))
                                                        .to_string()
                                                };
                                                let ts = web_msg.message_timestamp.unwrap_or(0) as i64;
                                                if ts >= latest_st_ts {
                                                    latest_st_ts = ts;
                                                    latest_st_text = extracted.text.clone();
                                                }
                                                status_msgs.push(MessageItem {
                                                    id: msg_id.clone(),
                                                    chat_jid: "status@broadcast".to_string(),
                                                    sender_jid,
                                                    sender_name,
                                                    from_me,
                                                    text: extracted.text,
                                                    ts,
                                                    msg_type: extracted.msg_type,
                                                    edited: false,
                                                    receipt_status: 0,
                                                    reactions_json: "{}".to_string(),
                                                    poll_options_json: extracted.poll_options_json,
                                                    quoted_id: extracted.quoted_id,
                                                    quoted_sender: extracted.quoted_sender,
                                                    quoted_text: extracted.quoted_text,
                                                    media_mime: extracted.media_mime,
                                                    media_proto: extracted.media_proto,
                                                });
                                            }

                                            if !status_msgs.is_empty() {
                                                let status_chat = ChatSummary {
                                                    jid: "status@broadcast".to_string(),
                                                    name: "Status".to_string(),
                                                    last_message: latest_st_text,
                                                    last_ts: latest_st_ts,
                                                    unread_count: 0,
                                                    avatar_url: None,
                                                    pinned: false,
                                                    muted: false,
                                                    archived: false,
                                                };
                                                batch.push((status_chat, status_msgs));
                                            }
                                        }

                                        if !batch.is_empty() {
                                            if let Err(e) = s.db.bulk_sync_conversations(batch) {
                                                eprintln!(
                                                    "[wa-backend] history sync db error: {e}"
                                                );
                                            } else {
                                                if let Some(mgr) =
                                                    app.try_state::<Arc<AccountManager>>()
                                                {
                                                    update_tray_tooltip_count(
                                                        &app,
                                                        mgr.total_unread().await,
                                                    );
                                                }
                                                let _ = app.emit(
                                                    "wa:sync",
                                                    AccountSyncEvent {
                                                        account_id: s.account_id.clone(),
                                                    },
                                                );
                                                let db_bg = Arc::clone(&s.db);
                                                let app_bg = app.clone();
                                                let client_bg = Arc::clone(&client);
                                                let acc_bg = s.account_id.clone();
                                                tauri::async_runtime::spawn(async move {
                                                    sync_metadata_in_background(
                                                        client_bg, db_bg, app_bg, acc_bg,
                                                    )
                                                    .await;
                                                });
                                            }
                                        }
                                    }
                                }
                                _ => {}
                            }
                        }
                    },
                );

            match builder.build().await {
                Ok(bot) => {
                    bot.run().await;
                }
                Err(e) => {
                    eprintln!("[wa-backend] failed to build bot: {e}");
                    *state.status.write().await = "error".to_string();
                    let _ = app.emit(
                        "wa:status",
                        AccountStatusEvent {
                            account_id: state.account_id.clone(),
                            status: "error".to_string(),
                        },
                    );
                }
            }
        });
        *self.task_handle.lock().expect("task mutex") = Some(handle);
    }
}

fn handle_protocol_message(
    db: &AppDb,
    app: &AppHandle,
    account_id: &str,
    chat_jid: &str,
    proto_msg: &wa::message::ProtocolMessage,
) {
    let Some(target_id) = proto_msg
        .key
        .as_option()
        .and_then(|k| k.id.as_deref())
    else {
        return;
    };

    match proto_msg.r#type {
        Some(t) if t == wa::message::protocol_message::Type::REVOKE => {
            let text = "This message was deleted".to_string();
            if db
                .update_message_text(chat_jid, target_id, &text, false, Some("deleted"))
                .is_ok()
            {
                let _ = app.emit(
                    "wa:msg_updated",
                    MessageUpdatedEvent {
                        account_id: account_id.to_string(),
                        chat_jid: chat_jid.to_string(),
                        id: target_id.to_string(),
                        text,
                        edited: false,
                        msg_type: "deleted".to_string(),
                    },
                );
            }
        }
        Some(t) if t == wa::message::protocol_message::Type::MESSAGE_EDIT => {
            if let Some(edited) = proto_msg.edited_message.as_option() {
                if let Some(new_text) = edited.text_content() {
                    if db
                        .update_message_text(chat_jid, target_id, new_text, true, None)
                        .is_ok()
                    {
                        let _ = app.emit(
                            "wa:msg_updated",
                            MessageUpdatedEvent {
                                account_id: account_id.to_string(),
                                chat_jid: chat_jid.to_string(),
                                id: target_id.to_string(),
                                text: new_text.to_string(),
                                edited: true,
                                msg_type: "text".to_string(),
                            },
                        );
                    }
                }
            }
        }
        _ => {}
    }
}

struct ExtractedMessage {
    text: String,
    msg_type: String,
    poll_options_json: Option<String>,
    quoted_id: Option<String>,
    quoted_sender: Option<String>,
    quoted_text: Option<String>,
    media_mime: Option<String>,
    media_proto: Option<Vec<u8>>,
}

fn extract_message_details(raw_msg: &wa::Message) -> Option<ExtractedMessage> {
    let msg = raw_msg.get_base_message();

    if msg.protocol_message.is_set()
        || msg.reaction_message.is_set()
        || msg.enc_reaction_message.is_set()
        || msg.sender_key_distribution_message.is_set()
        || msg.fast_ratchet_key_sender_key_distribution_message.is_set()
        || msg.pin_in_chat_message.is_set()
        || msg.keep_in_chat_message.is_set()
        || msg.poll_update_message.is_set()
    {
        return None;
    }

    let ctx_info = msg
        .extended_text_message
        .as_option()
        .and_then(|m| m.context_info.as_option())
        .or_else(|| msg.image_message.as_option().and_then(|m| m.context_info.as_option()))
        .or_else(|| msg.video_message.as_option().and_then(|m| m.context_info.as_option()))
        .or_else(|| msg.audio_message.as_option().and_then(|m| m.context_info.as_option()))
        .or_else(|| msg.document_message.as_option().and_then(|m| m.context_info.as_option()));

    let (quoted_id, quoted_sender, quoted_text) = if let Some(ctx) = ctx_info {
        let qid = ctx.stanza_id.clone();
        let qsender = ctx.participant.clone();
        let qtext = ctx.quoted_message.as_option().and_then(|qm| {
            if let Some(t) = qm.text_content().filter(|s| !s.trim().is_empty()) {
                return Some(t.to_string());
            }
            let base = qm.get_base_message();
            if let Some(img) = base.image_message.as_option() {
                let cap = img.caption.as_deref().unwrap_or("").trim();
                return Some(if cap.is_empty() { "📷 Photo".into() } else { format!("📷 {cap}") });
            }
            if let Some(vid) = base.video_message.as_option() {
                let cap = vid.caption.as_deref().unwrap_or("").trim();
                return Some(if cap.is_empty() { "🎥 Video".into() } else { format!("🎥 {cap}") });
            }
            if let Some(aud) = base.audio_message.as_option() {
                return Some(if aud.ptt.unwrap_or(false) { "🎤 Voice Note".into() } else { "🎵 Audio".into() });
            }
            if let Some(doc) = base.document_message.as_option() {
                let fname = doc.file_name.as_deref().unwrap_or("Document");
                return Some(format!("📄 {fname}"));
            }
            if base.sticker_message.is_set() {
                return Some("🧩 Sticker".into());
            }
            if base.location_message.is_set() || base.live_location_message.is_set() {
                return Some("📍 Location".into());
            }
            if let Some(poll) = base.poll_creation_message.as_option() {
                let name = poll.name.as_deref().unwrap_or("Poll");
                return Some(format!("📊 {name}"));
            }
            if base.contact_message.is_set() || base.contacts_array_message.is_set() {
                return Some("👤 Contact".into());
            }
            None
        });
        (qid, qsender, qtext)
    } else {
        (None, None, None)
    };

    if let Some(img) = msg.image_message.as_option() {
        let cap = img.caption.as_deref().unwrap_or("").trim();
        let text = if cap.is_empty() {
            "[Image]".to_string()
        } else {
            format!("[Image] {cap}")
        };
        return Some(ExtractedMessage {
            text,
            msg_type: "image".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: img.mimetype.clone(),
            media_proto: raw_msg.try_encode_to_vec().ok(),
        });
    }

    if let Some(vid) = msg.video_message.as_option() {
        let cap = vid.caption.as_deref().unwrap_or("").trim();
        let text = if cap.is_empty() {
            "[Video]".to_string()
        } else {
            format!("[Video] {cap}")
        };
        return Some(ExtractedMessage {
            text,
            msg_type: "video".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: vid.mimetype.clone(),
            media_proto: raw_msg.try_encode_to_vec().ok(),
        });
    }

    if let Some(aud) = msg.audio_message.as_option() {
        return Some(ExtractedMessage {
            text: if aud.ptt.unwrap_or(false) {
                "[Voice Note]".to_string()
            } else {
                "[Audio]".to_string()
            },
            msg_type: "audio".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: aud.mimetype.clone(),
            media_proto: raw_msg.try_encode_to_vec().ok(),
        });
    }

    if let Some(doc) = msg.document_message.as_option() {
        let name = doc.file_name.as_deref().unwrap_or("Document");
        return Some(ExtractedMessage {
            text: format!("[Document: {name}]"),
            msg_type: "document".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: doc.mimetype.clone(),
            media_proto: raw_msg.try_encode_to_vec().ok(),
        });
    }

    if let Some(stk) = msg.sticker_message.as_option() {
        return Some(ExtractedMessage {
            text: "[Sticker]".to_string(),
            msg_type: "sticker".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: stk.mimetype.clone(),
            media_proto: raw_msg.try_encode_to_vec().ok(),
        });
    }

    if let Some(loc) = msg.location_message.as_option() {
        let name = loc.name.as_deref().unwrap_or("Location");
        return Some(ExtractedMessage {
            text: format!("[Location: {name}]"),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(c) = msg.contact_message.as_option() {
        let name = c.display_name.as_deref().unwrap_or("Contact");
        return Some(ExtractedMessage {
            text: format!("[Contact: {name}]"),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(poll) = msg.poll_creation_message.as_option() {
        let name = poll.name.as_deref().unwrap_or("Poll");
        let opts: Vec<String> = poll
            .options
            .iter()
            .filter_map(|o| o.option_name.clone())
            .collect();
        return Some(ExtractedMessage {
            text: format!("[Poll] {name}"),
            msg_type: "poll".to_string(),
            poll_options_json: serde_json::to_string(&opts).ok(),
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(btn) = msg.buttons_message.as_option() {
        let content = btn.content_text.as_deref().unwrap_or("[Interactive message]");
        return Some(ExtractedMessage {
            text: content.to_string(),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(list) = msg.list_message.as_option() {
        let content = list
            .description
            .as_deref()
            .or(list.title.as_deref())
            .unwrap_or("[List message]");
        return Some(ExtractedMessage {
            text: content.to_string(),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if msg.ptv_message.is_set() {
        return Some(ExtractedMessage {
            text: "[Video Note]".to_string(),
            msg_type: "video".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: Some("video/mp4".to_string()),
            media_proto: raw_msg.try_encode_to_vec().ok(),
        });
    }

    if let Some(inv) = msg.group_invite_message.as_option() {
        let name = inv.group_name.as_deref().unwrap_or("Group");
        return Some(ExtractedMessage {
            text: format!("[Group Invite: {name}]"),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(ev) = msg.event_message.as_option() {
        let name = ev.name.as_deref().unwrap_or("Event");
        return Some(ExtractedMessage {
            text: format!("[Event: {name}]"),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if msg.call.is_set() {
        return Some(ExtractedMessage {
            text: "[Call]".to_string(),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if msg.interactive_message.is_set() || msg.template_message.is_set() {
        return Some(ExtractedMessage {
            text: "[Interactive/Business Message]".to_string(),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    let text_body = raw_msg.text_content().unwrap_or("").to_string();
    if text_body.is_empty() {
        return None;
    }

    Some(ExtractedMessage {
        text: text_body,
        msg_type: "text".to_string(),
        poll_options_json: None,
        quoted_id,
        quoted_sender,
        quoted_text,
        media_mime: None,
        media_proto: None,
    })
}

async fn canonical_jid(client: &Client, jid: &Jid) -> String {
    if jid.server.is_lid_family() {
        if let Ok(Some(entry)) = client.get_lid_pn_entry(jid).await {
            return format!("{}@s.whatsapp.net", entry.phone_number);
        }
    }
    jid.to_string()
}

async fn sync_metadata_in_background(
    client: Arc<Client>,
    db: Arc<AppDb>,
    app: AppHandle,
    account_id: String,
) {
    let mut changed = false;

    if let Ok(lid_jids) = db.list_lid_chat_jids() {
        for lid_str in lid_jids {
            if let Ok(parsed) = lid_str.parse::<Jid>() {
                if let Ok(Some(entry)) = client.get_lid_pn_entry(&parsed).await {
                    let pn_str = format!("{}@s.whatsapp.net", entry.phone_number);
                    if db.merge_lid_chat_into_pn(&lid_str, &pn_str).is_ok() {
                        changed = true;
                    }
                }
            }
        }
    }

    if let Ok(groups) = client.groups().list_participating().await {
        for g in groups {
            if let Some(subject) = g.subject.as_deref().filter(|s| !s.trim().is_empty()) {
                if db.upsert_contact(&g.id.to_string(), subject, true).is_ok() {
                    changed = true;
                }
            }
        }
    }

    if let Ok(unnamed) = db.list_unnamed_dm_jids(50) {
        let jids: Vec<Jid> = unnamed.iter().filter_map(|s| s.parse().ok()).collect();
        if !jids.is_empty() {
            if let Ok(infos) = client.contacts().get_user_info(&jids).await {
                for (jid, info) in infos {
                    let jid_str = jid.to_string();
                    let verified = info
                        .verified_name
                        .as_ref()
                        .and_then(|v| v.name.as_deref())
                        .filter(|s| !s.trim().is_empty())
                        .map(str::to_string);

                    let pn_name = info
                        .pn_jid
                        .as_ref()
                        .and_then(|pn| db.resolve_contact_name(&pn.to_string()));

                    let username = info
                        .username
                        .as_deref()
                        .filter(|s| !s.trim().is_empty())
                        .map(|u| format!("@{u}"));

                    if let Some(best_name) = pn_name.or(verified).or(username) {
                        if db.upsert_contact(&jid_str, &best_name, false).is_ok() {
                            changed = true;
                        }
                    }
                }
            }
        }
    }

    if let Ok(need_avatars) = db.list_chats_needing_avatars(25) {
        for jid_str in need_avatars {
            let Ok(jid) = jid_str.parse::<Jid>() else {
                continue;
            };
            let target = if jid.is_group() {
                ProfilePictureTarget::Group(&jid)
            } else {
                ProfilePictureTarget::Contact(&jid)
            };
            let req = ProfilePictureRequest::new(target, ProfilePictureType::Preview);
            if let Ok(outcome) = client.pictures().lookup(req).await {
                if let Some(pic) = outcome.into_found() {
                    let _ = db.set_avatar_url(&jid_str, &pic.url);
                    changed = true;
                } else {
                    let _ = db.set_avatar_url(&jid_str, "");
                }
            }
        }
    }

    if changed {
        let _ = app.emit("wa:sync", AccountSyncEvent { account_id });
    }
}

pub fn update_tray_tooltip_count(app: &AppHandle, unread: i64) {
    if let Some(tray) = app.tray_by_id("main-tray") {
        let tip = if unread > 0 {
            format!("ZapiRust ({unread} unread)")
        } else {
            "ZapiRust".to_string()
        };
        let _ = tray.set_tooltip(Some(&tip));
    }
}

fn unix_now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn sanitize_filename(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect()
}

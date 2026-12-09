use std::collections::HashMap;
use std::io::{Read, Seek};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU8, Ordering};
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
use whatsapp_rust::download::{DownloadLimits, DownloadParams};
use whatsapp_rust::pair_code::PairCodeOptions;
use whatsapp_rust::prelude::*;
use whatsapp_rust::protobuf::Message as ProtoMessage;
use whatsapp_rust::send::{EditOptions, RevokeType};
use whatsapp_rust::wacore::download::MediaType;
use whatsapp_rust::wacore::upload::{
    encrypt_media, encrypt_media_streaming, encrypted_len, EncryptedMediaInfo, UploadSource,
};
use whatsapp_rust::wacore::proto_helpers::MessageExt;
use whatsapp_rust::wacore::types::presence::{ChatActivity, PresenceStatus, ReceiptType};
use whatsapp_rust::wacore_binary::JidExt;
use whatsapp_rust::{
    AppStateResyncMode, BusinessProfileUpdate, CatalogOptions, ClearChatOptions, CollectionOptions,
    CreateCommunityOptions, GroupCreateOptions, GroupDescription, GroupParticipantOptions,
    MediaDeletion, MembershipApprovalMode, MessageId, MessageRef, NewsletterVerification,
    ParticipantType, PinDuration, PollVoteCiphertext, PreviousDescription, ProfilePictureRequest,
    ProfilePictureTarget, ProfilePictureType, StarredMessages, StatusSendOptions, UploadOptions,
    WAPatchName,
};

use crate::accounts::AccountManager;
use crate::db::{
    short_jid, AppDb, CallLogItem, ChatLabelItem, ChatSummary, LabelItem, MessageItem,
};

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

#[derive(Debug, Clone, Serialize)]
pub struct PresenceEvent {
    pub account_id: String,
    pub jid: String,
    pub online: bool,
    pub last_seen: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PairCodeEvent {
    pub account_id: String,
    pub code: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BackendAlertEvent {
    pub account_id: String,
    pub kind: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PollVoteEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub msg_id: String,
    pub poll_options_json: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StarEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub msg_id: String,
    pub starred: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct UploadProgressEvent {
    pub transfer_id: String,
    pub phase: String,
    pub percent: u8,
    pub sent_bytes: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ChatRemovedEvent {
    pub account_id: String,
    pub chat_jid: String,
    pub cleared_only: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct GroupParticipantItem {
    pub jid: String,
    pub name: String,
    pub role: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct GroupInfoPayload {
    pub jid: String,
    pub subject: String,
    pub description: String,
    pub invite_link: Option<String>,
    pub ephemeral_expiration: u32,
    pub is_locked: bool,
    pub is_announcement: bool,
    pub membership_approval: bool,
    pub participants: Vec<GroupParticipantItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct MembershipRequestItem {
    pub jid: String,
    pub name: String,
    pub request_time: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CommunitySubgroupItem {
    pub jid: String,
    pub subject: String,
    pub participant_count: u32,
    pub is_default: bool,
    pub is_general: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct CommunityItem {
    pub jid: String,
    pub subject: String,
    pub participant_count: u32,
    pub subgroups: Vec<CommunitySubgroupItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CatalogProductItem {
    pub id: String,
    pub name: String,
    pub description: String,
    pub price_display: String,
    pub sale_price_display: String,
    pub retailer_id: String,
    pub url: Option<String>,
    pub image_url: Option<String>,
    pub availability: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BusinessHoursEntryItem {
    pub day: String,
    pub mode: String,
    pub open_time: Option<u32>,
    pub close_time: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BusinessProfileItem {
    pub wid: Option<String>,
    pub description: String,
    pub address: Option<String>,
    pub email: Option<String>,
    pub websites: Vec<String>,
    pub categories: Vec<String>,
    pub timezone: Option<String>,
    pub hours: Vec<BusinessHoursEntryItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BusinessCollectionItem {
    pub id: String,
    pub name: String,
    pub products: Vec<CatalogProductItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BusinessStorefrontPayload {
    pub target_jid: String,
    pub is_own_account: bool,
    pub profile: Option<BusinessProfileItem>,
    pub products: Vec<CatalogProductItem>,
    pub next_cursor: Option<String>,
    pub collections: Vec<BusinessCollectionItem>,
    pub catalog_error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderProductItem {
    pub id: String,
    pub name: String,
    pub quantity: i64,
    pub price_display: String,
    pub image_url: Option<String>,
    pub variants: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderDetailsPayload {
    pub order_id: String,
    pub creation_timestamp: Option<i64>,
    pub currency: Option<String>,
    pub subtotal: String,
    pub total: String,
    pub products: Vec<OrderProductItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct UserCheckResult {
    pub jid: String,
    pub is_registered: bool,
    pub is_business: bool,
    pub verified_name: Option<String>,
    pub username: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct NewsletterItem {
    pub jid: String,
    pub name: String,
    pub description: String,
    pub subscriber_count: u64,
    pub role: String,
    pub invite_code: Option<String>,
    pub verified: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct LabelsBundle {
    pub labels: Vec<LabelItem>,
    pub memberships: Vec<ChatLabelItem>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ExportChatPayload {
    pub filename: String,
    pub mime: String,
    pub content: String,
}

pub struct WaState {
    pub account_id: String,
    account_label: RwLock<String>,
    pub db: Arc<AppDb>,
    pub data_dir: PathBuf,
    pub media_cache_dir: PathBuf,
    client: RwLock<Option<Arc<Client>>>,
    pre_client: RwLock<Option<Arc<Client>>>,
    status: RwLock<String>,
    qr_svg: RwLock<Option<String>>,
    task_handle: std::sync::Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
    bg_sync_lock: Arc<tokio::sync::Mutex<()>>,
    avatar_cooldown: std::sync::Mutex<HashMap<String, u64>>,
}

enum UploadPayload {
    Bytes(Vec<u8>),
    File(PathBuf),
}

struct TempCipherFile(Option<PathBuf>);

impl Drop for TempCipherFile {
    fn drop(&mut self) {
        if let Some(p) = self.0.take() {
            let _ = std::fs::remove_file(p);
        }
    }
}

enum CipherBacking {
    Memory(Arc<[u8]>),
    TempFile {
        _guard: Arc<TempCipherFile>,
        path: PathBuf,
        len: u64,
    },
}

struct ProgressTracker {
    app: AppHandle,
    transfer_id: String,
    last_pct: AtomicU8,
}

impl ProgressTracker {
    fn emit(&self, phase: &str, percent: u8, sent_bytes: u64, total_bytes: u64) {
        let _ = self.app.emit(
            "app:upload-progress",
            UploadProgressEvent {
                transfer_id: self.transfer_id.clone(),
                phase: phase.to_string(),
                percent,
                sent_bytes,
                total_bytes,
            },
        );
    }
}

struct ProgressSource {
    backing: CipherBacking,
    tracker: Option<Arc<ProgressTracker>>,
}

struct ProgressReader<R> {
    inner: R,
    pos: u64,
    total: u64,
    tracker: Option<Arc<ProgressTracker>>,
}

impl<R: Read> Read for ProgressReader<R> {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        let n = self.inner.read(buf)?;
        if n > 0 {
            self.pos = self.pos.saturating_add(n as u64);
            if let Some(t) = &self.tracker {
                let pct = 12u8.saturating_add(
                    ((self.pos.saturating_mul(84)) / self.total.max(1)).min(84) as u8,
                );
                let prev = t.last_pct.load(Ordering::Relaxed);
                if (pct >= prev.saturating_add(2) || (self.pos >= self.total && prev < 96))
                    && t.last_pct
                        .compare_exchange(prev, pct, Ordering::Relaxed, Ordering::Relaxed)
                        .is_ok()
                {
                    t.emit("uploading", pct, self.pos, self.total);
                }
            }
        }
        Ok(n)
    }
}

impl UploadSource for ProgressSource {
    fn len(&self) -> u64 {
        match &self.backing {
            CipherBacking::Memory(bytes) => bytes.len() as u64,
            CipherBacking::TempFile { len, .. } => *len,
        }
    }

    fn reader_from(&self, offset: u64) -> std::io::Result<Box<dyn Read + Send>> {
        let total = self.len();
        if let Some(t) = &self.tracker {
            let start_pct = 12u8.saturating_add(
                ((offset.saturating_mul(84)) / total.max(1)).min(84) as u8,
            );
            t.last_pct.store(start_pct, Ordering::Relaxed);
            t.emit("uploading", start_pct, offset, total);
        }
        match &self.backing {
            CipherBacking::Memory(bytes) => {
                let mut cur = std::io::Cursor::new(Arc::clone(bytes));
                cur.set_position(offset.min(total));
                Ok(Box::new(ProgressReader {
                    inner: cur,
                    pos: offset.min(total),
                    total,
                    tracker: self.tracker.clone(),
                }))
            }
            CipherBacking::TempFile { path, .. } => {
                let mut file = std::fs::File::open(path)?;
                file.seek(std::io::SeekFrom::Start(offset.min(total)))?;
                Ok(Box::new(ProgressReader {
                    inner: file,
                    pos: offset.min(total),
                    total,
                    tracker: self.tracker.clone(),
                }))
            }
        }
    }
}

fn emit_phase(progress: &Option<(AppHandle, String)>, phase: &str, percent: u8, sent: u64, total: u64) {
    if let Some((app, transfer_id)) = progress {
        let _ = app.emit(
            "app:upload-progress",
            UploadProgressEvent {
                transfer_id: transfer_id.clone(),
                phase: phase.to_string(),
                percent,
                sent_bytes: sent,
                total_bytes: total,
            },
        );
    }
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
            pre_client: RwLock::new(None),
            status: RwLock::new("connecting".to_string()),
            qr_svg: RwLock::new(None),
            task_handle: std::sync::Mutex::new(None),
            bg_sync_lock: Arc::new(tokio::sync::Mutex::new(())),
            avatar_cooldown: std::sync::Mutex::new(HashMap::new()),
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

    pub fn is_task_running(&self) -> bool {
        self.task_handle.lock().expect("task mutex").is_some()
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
        mentioned_jids: Option<Vec<String>>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let has_reply = reply_to_id.is_some_and(|s| !s.is_empty());
        let mentions = mentioned_jids.unwrap_or_default();
        let out_msg = if has_reply || !mentions.is_empty() {
            let mut ctx = wa::ContextInfo::default();
            if let Some(qid) = reply_to_id.filter(|s| !s.is_empty()) {
                ctx.stanza_id = Some(qid.to_string());
                if let Some(sender) = reply_to_sender.filter(|s| !s.is_empty()) {
                    ctx.participant = Some(sender.to_string());
                }
                if let Some(qtext) = reply_to_text {
                    ctx.quoted_message =
                        whatsapp_rust::protobuf::MessageField::some(wa::Message::text(qtext));
                }
            }
            if !mentions.is_empty() {
                ctx.mentioned_jid = mentions;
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

    async fn upload_media_with_progress(
        &self,
        client: &Client,
        payload: UploadPayload,
        media_type: MediaType,
        progress: &Option<(AppHandle, String)>,
    ) -> anyhow::Result<whatsapp_rust::upload::UploadResponse> {
        let total_plain = match &payload {
            UploadPayload::Bytes(b) => b.len() as u64,
            UploadPayload::File(p) => std::fs::metadata(p).map(|m| m.len()).unwrap_or(0),
        };
        emit_phase(progress, "encrypting", 5, 0, total_plain);

        let cache_dir = self.media_cache_dir.clone();
        let (backing, info) = tokio::task::spawn_blocking(move || -> anyhow::Result<(CipherBacking, EncryptedMediaInfo)> {
            match payload {
                UploadPayload::Bytes(data) => {
                    let file_length = data.len() as u64;
                    let enc = encrypt_media(&data, media_type)?;
                    drop(data);
                    let info = EncryptedMediaInfo {
                        media_key: enc.media_key,
                        file_sha256: enc.file_sha256,
                        file_enc_sha256: enc.file_enc_sha256,
                        file_length,
                        streaming_sidecar: enc.streaming_sidecar,
                    };
                    let arc: Arc<[u8]> = Arc::from(enc.data_to_upload.into_boxed_slice());
                    Ok((CipherBacking::Memory(arc), info))
                }
                UploadPayload::File(path) => {
                    let meta = std::fs::metadata(&path)?;
                    let file_length = meta.len();
                    let src = std::fs::File::open(&path)?;
                    if file_length <= 24 * 1024 * 1024 {
                        let mut out = Vec::with_capacity(encrypted_len(file_length as usize));
                        let info = encrypt_media_streaming(src, &mut out, media_type)?;
                        let arc: Arc<[u8]> = Arc::from(out.into_boxed_slice());
                        Ok((CipherBacking::Memory(arc), info))
                    } else {
                        let stamp = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_nanos())
                            .unwrap_or(0);
                        let tmp_path = cache_dir.join(format!(".tmp_up_{stamp}_{}", std::process::id()));
                        let dst_file = std::fs::File::create(&tmp_path)?;
                        let mut writer = std::io::BufWriter::with_capacity(64 * 1024, dst_file);
                        let info = encrypt_media_streaming(src, &mut writer, media_type)?;
                        drop(writer);
                        let enc_len = std::fs::metadata(&tmp_path).map(|m| m.len()).unwrap_or(file_length);
                        let guard = Arc::new(TempCipherFile(Some(tmp_path.clone())));
                        Ok((
                            CipherBacking::TempFile {
                                _guard: guard,
                                path: tmp_path,
                                len: enc_len,
                            },
                            info,
                        ))
                    }
                }
            }
        })
        .await??;

        let tracker = progress.as_ref().map(|(app, transfer_id)| {
            Arc::new(ProgressTracker {
                app: app.clone(),
                transfer_id: transfer_id.clone(),
                last_pct: AtomicU8::new(10),
            })
        });
        let source = ProgressSource { backing, tracker };
        let cipher_len = source.len();
        emit_phase(progress, "uploading", 12, 0, cipher_len);

        let upload = client
            .upload_stream(source, info, media_type)
            .await
            .map_err(|e| anyhow::anyhow!("media upload failed: {e}"))?;
        emit_phase(progress, "sending", 97, cipher_len, cipher_len);
        Ok(upload)
    }

    pub async fn send_image(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
        view_once: bool,
    ) -> anyhow::Result<MessageItem> {
        self.send_image_payload(chat_jid, UploadPayload::Bytes(bytes), mime, caption, view_once, None)
            .await
    }

    pub async fn send_image_with_progress(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
        view_once: bool,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        self.send_image_payload(chat_jid, UploadPayload::Bytes(bytes), mime, caption, view_once, progress)
            .await
    }

    async fn send_image_payload(
        &self,
        chat_jid: &str,
        payload: UploadPayload,
        mime: &str,
        caption: Option<&str>,
        view_once: bool,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;
        let src_copy = match &payload {
            UploadPayload::File(p) if !view_once && std::fs::metadata(p).map(|m| m.len() <= 24 * 1024 * 1024).unwrap_or(false) => Some(p.clone()),
            _ => None,
        };

        let upload = self
            .upload_media_with_progress(&client, payload, MediaType::Image, &progress)
            .await?;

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
        if view_once {
            proto = wrap_view_once(proto);
        }
        let proto_bytes = proto.try_encode_to_vec().ok();

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send image: {e}"))?;

        let vo_prefix = if view_once { "👁️ View Once · " } else { "" };
        let display_text = caption
            .filter(|c| !c.trim().is_empty())
            .map(|c| format!("{vo_prefix}[Image] {c}"))
            .unwrap_or_else(|| format!("{vo_prefix}[Image]"));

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

        if let Some(p) = src_copy {
            let cache_path = self.media_cache_dir.join(sanitize_filename(&format!("{chat_jid}_{}", item.id)));
            let _ = std::fs::copy(p, cache_path);
        }
        self.db.upsert_message_and_chat(&item, None, false)?;
        emit_phase(&progress, "done", 100, 1, 1);
        Ok(item)
    }

    pub async fn send_video(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
        view_once: bool,
    ) -> anyhow::Result<MessageItem> {
        self.send_video_kind(chat_jid, UploadPayload::Bytes(bytes), mime, caption, "video", view_once, None)
            .await
    }

    pub async fn send_video_with_progress(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
        view_once: bool,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        self.send_video_kind(chat_jid, UploadPayload::Bytes(bytes), mime, caption, "video", view_once, progress)
            .await
    }

    pub async fn send_gif(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
    ) -> anyhow::Result<MessageItem> {
        self.send_video_kind(chat_jid, UploadPayload::Bytes(bytes), mime, caption, "gif", false, None)
            .await
    }

    pub async fn send_video_note(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
    ) -> anyhow::Result<MessageItem> {
        self.send_video_kind(chat_jid, UploadPayload::Bytes(bytes), mime, None, "ptv", false, None)
            .await
    }

    pub async fn send_video_note_with_progress(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        self.send_video_kind(chat_jid, UploadPayload::Bytes(bytes), mime, None, "ptv", false, progress)
            .await
    }

    async fn send_video_kind(
        &self,
        chat_jid: &str,
        payload: UploadPayload,
        mime: &str,
        caption: Option<&str>,
        kind: &str,
        view_once: bool,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;
        let src_copy = match &payload {
            UploadPayload::File(p) if !view_once && std::fs::metadata(p).map(|m| m.len() <= 24 * 1024 * 1024).unwrap_or(false) => Some(p.clone()),
            _ => None,
        };

        let upload = self
            .upload_media_with_progress(&client, payload, MediaType::Video, &progress)
            .await?;

        let mut vid = wa::message::VideoMessage::default();
        vid.url = Some(upload.url);
        vid.direct_path = Some(upload.direct_path);
        vid.media_key = Some(upload.media_key.to_vec());
        vid.file_enc_sha256 = Some(upload.file_enc_sha256.to_vec());
        vid.file_sha256 = Some(upload.file_sha256.to_vec());
        vid.file_length = Some(upload.file_length);
        vid.media_key_timestamp = Some(upload.media_key_timestamp);
        vid.mimetype = Some(mime.to_string());
        if kind == "gif" {
            vid.gif_playback = Some(true);
        }
        if kind != "ptv" {
            if let Some(cap) = caption.filter(|c| !c.trim().is_empty()) {
                vid.caption = Some(cap.to_string());
            }
        }

        let mut proto = wa::Message::default();
        if kind == "ptv" {
            proto.ptv_message = whatsapp_rust::protobuf::MessageField::some(vid);
        } else {
            proto.video_message = whatsapp_rust::protobuf::MessageField::some(vid);
            if view_once && kind == "video" {
                proto = wrap_view_once(proto);
            }
        }
        let proto_bytes = proto.try_encode_to_vec().ok();

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send {kind}: {e}"))?;

        let vo_prefix = if view_once && kind == "video" { "👁️ View Once · " } else { "" };
        let label = match kind {
            "gif" => "[GIF]",
            "ptv" => "[Video Note]",
            _ => "[Video]",
        };
        let display_text = if kind == "ptv" {
            label.to_string()
        } else {
            caption
                .filter(|c| !c.trim().is_empty())
                .map(|c| format!("{vo_prefix}{label} {c}"))
                .unwrap_or_else(|| format!("{vo_prefix}{label}"))
        };

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: display_text,
            ts: unix_now_secs(),
            msg_type: kind.to_string(),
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

        if let Some(p) = src_copy {
            let cache_path = self
                .media_cache_dir
                .join(sanitize_filename(&format!("{chat_jid}_{}", item.id)));
            let _ = std::fs::copy(p, cache_path);
        }
        self.db.upsert_message_and_chat(&item, None, false)?;
        emit_phase(&progress, "done", 100, 1, 1);
        Ok(item)
    }

    pub async fn send_sticker(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        is_animated: bool,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;

        let upload = client
            .upload(bytes, MediaType::Sticker, UploadOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("sticker upload failed: {e}"))?;

        let mut stk = wa::message::StickerMessage::default();
        stk.url = Some(upload.url);
        stk.direct_path = Some(upload.direct_path);
        stk.media_key = Some(upload.media_key.to_vec());
        stk.file_enc_sha256 = Some(upload.file_enc_sha256.to_vec());
        stk.file_sha256 = Some(upload.file_sha256.to_vec());
        stk.file_length = Some(upload.file_length);
        stk.media_key_timestamp = Some(upload.media_key_timestamp);
        stk.mimetype = Some("image/webp".to_string());
        stk.is_animated = Some(is_animated);

        let mut proto = wa::Message::default();
        proto.sticker_message = whatsapp_rust::protobuf::MessageField::some(stk);
        let proto_bytes = proto.try_encode_to_vec().ok();

        let sent = client
            .send_message(jid, proto)
            .await
            .map_err(|e| anyhow::anyhow!("failed to send sticker: {e}"))?;

        let item = MessageItem {
            id: sent.message_id.to_string(),
            chat_jid: chat_jid.to_string(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: "[Sticker]".to_string(),
            ts: unix_now_secs(),
            msg_type: "sticker".to_string(),
            edited: false,
            receipt_status: 0,
            reactions_json: "{}".to_string(),
            poll_options_json: None,
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: Some("image/webp".to_string()),
            media_proto: proto_bytes,
        };

        self.db.upsert_message_and_chat(&item, None, false)?;
        Ok(item)
    }

    pub async fn update_push_name(&self, name: &str) -> anyhow::Result<()> {
        let client = self.connected_client().await?;
        let _ = client
            .profile()
            .set_push_name(name)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update push name: {e}"))?;
        Ok(())
    }

    pub async fn update_about_text(&self, text: &str) -> anyhow::Result<()> {
        let client = self.connected_client().await?;
        client
            .profile()
            .set_status_text(text)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update about text: {e}"))?;
        Ok(())
    }

    pub async fn get_blocklist(&self) -> anyhow::Result<Vec<String>> {
        let client = self.connected_client().await?;
        let list = client
            .blocking()
            .get_blocklist()
            .await
            .map_err(|e| anyhow::anyhow!("failed to fetch blocklist: {e}"))?;
        Ok(list.into_iter().map(|entry| entry.jid.to_string()).collect())
    }

    pub async fn block_contact(&self, jid_str: &str) -> anyhow::Result<()> {
        let jid: Jid = jid_str
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{jid_str}': {e}"))?;
        let client = self.connected_client().await?;
        client
            .blocking()
            .block(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to block contact: {e}"))?;
        Ok(())
    }

    pub async fn unblock_contact(&self, jid_str: &str) -> anyhow::Result<()> {
        let jid: Jid = jid_str
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{jid_str}': {e}"))?;
        let client = self.connected_client().await?;
        client
            .blocking()
            .unblock(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to unblock contact: {e}"))?;
        Ok(())
    }

    pub async fn set_link_previews_disabled(&self, disabled: bool) -> anyhow::Result<()> {
        let client = self.connected_client().await?;
        client
            .app_state_settings()
            .set_link_previews_disabled(disabled)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update link preview setting: {e}"))?;
        Ok(())
    }

    pub fn get_cache_stats(&self) -> (u64, u64, u64) {
        let mut media_bytes = 0u64;
        let mut media_files = 0u64;
        if let Ok(entries) = std::fs::read_dir(&self.media_cache_dir) {
            for entry in entries.flatten() {
                if let Ok(meta) = entry.metadata() {
                    if meta.is_file() {
                        media_bytes += meta.len();
                        media_files += 1;
                    }
                }
            }
        }
        let db_bytes = std::fs::metadata(self.data_dir.join("whatsie-app.db"))
            .map(|m| m.len())
            .unwrap_or(0);
        (media_bytes, media_files, db_bytes)
    }

    pub fn clear_media_cache(&self) -> u64 {
        let mut freed = 0u64;
        if let Ok(entries) = std::fs::read_dir(&self.media_cache_dir) {
            for entry in entries.flatten() {
                if let Ok(meta) = entry.metadata() {
                    if meta.is_file() && std::fs::remove_file(entry.path()).is_ok() {
                        freed += meta.len();
                    }
                }
            }
        }
        freed
    }

    pub fn prune_media_cache(&self, max_bytes: u64) -> (u64, u64) {
        let mut files: Vec<(PathBuf, u64, std::time::SystemTime)> = Vec::new();
        let mut total_bytes = 0u64;
        if let Ok(entries) = std::fs::read_dir(&self.media_cache_dir) {
            for entry in entries.flatten() {
                if let Ok(meta) = entry.metadata() {
                    if meta.is_file() {
                        let len = meta.len();
                        let modified = meta.modified().unwrap_or(UNIX_EPOCH);
                        total_bytes += len;
                        files.push((entry.path(), len, modified));
                    }
                }
            }
        }
        if total_bytes <= max_bytes {
            return (0, 0);
        }
        files.sort_by_key(|(_, _, t)| *t);
        let mut freed = 0u64;
        let mut deleted = 0u64;
        for (path, len, _) in files {
            if total_bytes <= max_bytes {
                break;
            }
            if std::fs::remove_file(path).is_ok() {
                total_bytes = total_bytes.saturating_sub(len);
                freed += len;
                deleted += 1;
            }
        }
        (freed, deleted)
    }

    pub async fn send_audio(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        ptt: bool,
    ) -> anyhow::Result<MessageItem> {
        self.send_audio_payload(chat_jid, UploadPayload::Bytes(bytes), mime, ptt, None)
            .await
    }

    pub async fn send_audio_with_progress(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        mime: &str,
        ptt: bool,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        self.send_audio_payload(chat_jid, UploadPayload::Bytes(bytes), mime, ptt, progress)
            .await
    }

    async fn send_audio_payload(
        &self,
        chat_jid: &str,
        payload: UploadPayload,
        mime: &str,
        ptt: bool,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;
        let src_copy = match &payload {
            UploadPayload::File(p)
                if std::fs::metadata(p).map(|m| m.len() <= 24 * 1024 * 1024).unwrap_or(false) =>
            {
                Some(p.clone())
            }
            _ => None,
        };

        let upload = self
            .upload_media_with_progress(&client, payload, MediaType::Audio, &progress)
            .await?;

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

        if let Some(p) = src_copy {
            let cache_path = self
                .media_cache_dir
                .join(sanitize_filename(&format!("{chat_jid}_{}", item.id)));
            let _ = std::fs::copy(p, cache_path);
        }
        self.db.upsert_message_and_chat(&item, None, false)?;
        emit_phase(&progress, "done", 100, 1, 1);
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
        self.send_document_payload(
            chat_jid,
            UploadPayload::Bytes(bytes),
            file_name,
            mime,
            caption,
            None,
        )
        .await
    }

    pub async fn send_document_with_progress(
        &self,
        chat_jid: &str,
        bytes: Vec<u8>,
        file_name: &str,
        mime: &str,
        caption: Option<&str>,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        self.send_document_payload(
            chat_jid,
            UploadPayload::Bytes(bytes),
            file_name,
            mime,
            caption,
            progress,
        )
        .await
    }

    async fn send_document_payload(
        &self,
        chat_jid: &str,
        payload: UploadPayload,
        file_name: &str,
        mime: &str,
        caption: Option<&str>,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{chat_jid}': {e}"))?;
        let client = self.connected_client().await?;
        let src_copy = match &payload {
            UploadPayload::File(p)
                if std::fs::metadata(p).map(|m| m.len() <= 24 * 1024 * 1024).unwrap_or(false) =>
            {
                Some(p.clone())
            }
            _ => None,
        };

        let upload = self
            .upload_media_with_progress(&client, payload, MediaType::Document, &progress)
            .await?;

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

        if let Some(p) = src_copy {
            let cache_path = self
                .media_cache_dir
                .join(sanitize_filename(&format!("{chat_jid}_{}", item.id)));
            let _ = std::fs::copy(p, cache_path);
        }
        self.db.upsert_message_and_chat(&item, None, false)?;
        emit_phase(&progress, "done", 100, 1, 1);
        Ok(item)
    }

    pub async fn send_local_file_with_progress(
        &self,
        chat_jid: &str,
        path: &std::path::Path,
        kind: &str,
        mime: &str,
        file_name: &str,
        caption: Option<&str>,
        view_once: bool,
        progress: Option<(AppHandle, String)>,
    ) -> anyhow::Result<MessageItem> {
        let payload = UploadPayload::File(path.to_path_buf());
        match kind {
            "image" => self.send_image_payload(chat_jid, payload, mime, caption, view_once, progress).await,
            "video" => self.send_video_kind(chat_jid, payload, mime, caption, "video", view_once, progress).await,
            "audio" => self.send_audio_payload(chat_jid, payload, mime, false, progress).await,
            _ => self.send_document_payload(chat_jid, payload, file_name, mime, caption, progress).await,
        }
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

        let (sent_res, _creator, secret) = created.into_parts();
        let mut secret_msg = wa::Message::default();
        let mut ctx_info = wa::MessageContextInfo::default();
        ctx_info.message_secret = Some(secret.as_bytes().to_vec());
        secret_msg.message_context_info = whatsapp_rust::protobuf::MessageField::some(ctx_info);

        let opts_json = serde_json::json!({
            "options": options,
            "votes": HashMap::<String, Vec<String>>::new(),
        })
        .to_string();
        let item = MessageItem {
            id: sent_res.message_id.to_string(),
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
            poll_options_json: Some(opts_json),
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: Some("application/x-poll".to_string()),
            media_proto: secret_msg.try_encode_to_vec().ok(),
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

        if chat_jid.ends_with("@newsletter") {
            if let Some(sid) = msg_id.strip_prefix("nl:").and_then(|s| s.parse::<u64>().ok()) {
                client
                    .newsletter()
                    .send_reaction_raw(&jid, sid, emoji)
                    .await
                    .map_err(|e| anyhow::anyhow!("failed to react in channel: {e}"))?;
                return self.db.upsert_reaction(chat_jid, msg_id, "me", emoji);
            }
        }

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

    pub async fn set_pinned(&self, chat_jid: &str, pinned: bool) -> anyhow::Result<()> {
        self.db.set_chat_pinned(chat_jid, pinned)?;
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                if pinned {
                    client.chat_actions().pin_chat(&jid).await?;
                } else {
                    client.chat_actions().unpin_chat(&jid).await?;
                }
            }
        }
        Ok(())
    }

    pub async fn set_muted(&self, chat_jid: &str, muted: bool) -> anyhow::Result<()> {
        self.db.set_chat_muted(chat_jid, muted)?;
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                if muted {
                    client.chat_actions().mute_chat(&jid).await?;
                } else {
                    client.chat_actions().unmute_chat(&jid).await?;
                }
            }
        }
        Ok(())
    }

    pub async fn set_starred(
        &self,
        chat_jid: &str,
        msg_id: &str,
        from_me: bool,
        sender_jid: Option<&str>,
        starred: bool,
    ) -> anyhow::Result<()> {
        self.db
            .set_message_starred(chat_jid, msg_id, starred, unix_now_secs())?;
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                let parsed_sender = sender_jid
                    .filter(|s| !s.is_empty() && *s != "me")
                    .and_then(|s| s.parse::<Jid>().ok());
                if let Ok(mid) = MessageId::new(msg_id) {
                    if let Ok(mref) = MessageRef::new(&jid, mid, parsed_sender.as_ref(), from_me) {
                        if starred {
                            client.chat_actions().star_message(&mref).await?;
                        } else {
                            client.chat_actions().unstar_message(&mref).await?;
                        }
                    }
                }
            }
        }
        Ok(())
    }

    pub async fn delete_chat(&self, chat_jid: &str) -> anyhow::Result<()> {
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                let _ = client.chat_actions().delete_chat(&jid, false, None).await;
            }
        }
        self.db.delete_chat(chat_jid)?;
        Ok(())
    }

    pub async fn clear_chat(&self, chat_jid: &str) -> anyhow::Result<()> {
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                let opts = ClearChatOptions::default()
                    .with_starred_messages(StarredMessages::Keep)
                    .with_media(MediaDeletion::Keep);
                let _ = client
                    .chat_actions()
                    .clear_chat_with_options(&jid, opts, None)
                    .await;
            }
        }
        self.db.clear_chat_messages(chat_jid, true)?;
        Ok(())
    }

    pub async fn mark_chat_read_sync(&self, chat_jid: &str) -> anyhow::Result<()> {
        self.db.mark_chat_read(chat_jid)?;
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                let _ = client.chat_actions().mark_chat_as_read(&jid, true, None).await;
            }
        }
        Ok(())
    }

    pub async fn forward_message(
        &self,
        from_chat_jid: &str,
        msg_id: &str,
        target_jids: Vec<String>,
    ) -> anyhow::Result<Vec<MessageItem>> {
        let orig = self
            .db
            .get_message_by_id(from_chat_jid, msg_id)?
            .context("Original message not found")?;
        let mut results = Vec::new();

        if orig.msg_type == "text" {
            for target in target_jids {
                results.push(
                    self.send_text(&target, &orig.text, None, None, None, None)
                        .await?,
                );
            }
            return Ok(results);
        }

        let payload = self.download_media(from_chat_jid, msg_id).await?;
        let comma = payload
            .data_url
            .find(',')
            .context("invalid media data URL")?;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(&payload.data_url[comma + 1..])?;

        for target in target_jids {
            let item = match orig.msg_type.as_str() {
                "image" => {
                    self.send_image(&target, bytes.clone(), &payload.mime, None, false)
                        .await?
                }
                "video" => {
                    self.send_video(&target, bytes.clone(), &payload.mime, None, false)
                        .await?
                }
                "gif" => {
                    self.send_gif(&target, bytes.clone(), &payload.mime, None)
                        .await?
                }
                "ptv" => {
                    self.send_video_note(&target, bytes.clone(), &payload.mime)
                        .await?
                }
                "audio" => {
                    self.send_audio(&target, bytes.clone(), &payload.mime, false)
                        .await?
                }
                "sticker" => self.send_sticker(&target, bytes.clone(), false).await?,
                _ => {
                    self.send_document(&target, bytes.clone(), "Forwarded_File", &payload.mime, None)
                        .await?
                }
            };
            results.push(item);
        }
        Ok(results)
    }

    pub async fn vote_poll(
        &self,
        chat_jid: &str,
        poll_msg_id: &str,
        selected_options: Vec<String>,
    ) -> anyhow::Result<String> {
        let orig = self
            .db
            .get_message_by_id(chat_jid, poll_msg_id)?
            .context("Poll message not found")?;
        let proto_bytes = orig
            .media_proto
            .as_deref()
            .context("Poll message secret missing in local cache")?;
        let raw_msg = wa::Message::decode_from_slice(proto_bytes)
            .map_err(|e| anyhow::anyhow!("invalid poll proto: {e}"))?;
        let secret = raw_msg
            .message_context_info
            .as_option()
            .and_then(|c| c.message_secret.as_deref())
            .context("Poll secret missing")?;

        let client = self.connected_client().await?;
        let chat: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid chat JID: {e}"))?;
        let creator_jid: Jid = if orig.from_me {
            client.pn().context("Not logged in")?.to_non_ad().into()
        } else {
            orig.sender_jid
                .parse()
                .map_err(|e| anyhow::anyhow!("invalid creator JID: {e}"))?
        };

        client
            .polls()
            .vote_raw(chat, poll_msg_id, &creator_jid, secret, &selected_options)
            .await
            .map_err(|e| anyhow::anyhow!("poll vote failed: {e}"))?;

        let updated_json = update_poll_votes_json(
            orig.poll_options_json.as_deref().unwrap_or("[]"),
            "me",
            &selected_options,
        );
        self.db
            .update_poll_options(chat_jid, poll_msg_id, &updated_json)?;
        Ok(updated_json)
    }

    pub async fn set_profile_picture(&self, bytes: Vec<u8>) -> anyhow::Result<Option<String>> {
        let client = self.connected_client().await?;
        client
            .profile()
            .set_profile_picture(bytes)
            .await
            .map_err(|e| anyhow::anyhow!("failed to set profile picture: {e}"))?;
        let url = self.refresh_own_avatar().await.unwrap_or(None);
        Ok(url)
    }

    pub async fn remove_profile_picture(&self) -> anyhow::Result<()> {
        let client = self.connected_client().await?;
        client
            .profile()
            .remove_profile_picture()
            .await
            .map_err(|e| anyhow::anyhow!("failed to remove profile picture: {e}"))?;
        Ok(())
    }

    pub async fn refresh_own_avatar(&self) -> anyhow::Result<Option<String>> {
        let client = self.connected_client().await?;
        let Some(my_jid) = client.pn() else {
            return Ok(None);
        };
        let base_jid = my_jid.to_non_ad();
        let req = ProfilePictureRequest::new(
            ProfilePictureTarget::Contact(&base_jid),
            ProfilePictureType::Preview,
        );
        if let Ok(outcome) = client.pictures().lookup(req).await {
            if let Some(pic) = outcome.into_found() {
                let _ = self.db.set_avatar_url(&base_jid.to_string(), &pic.url);
                return Ok(Some(pic.url));
            }
        }
        Ok(None)
    }

    pub async fn refresh_avatar(&self, jid_str: &str) -> anyhow::Result<Option<String>> {
        let client = self.connected_client().await?;
        let raw_jid: Jid = jid_str
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{jid_str}': {e}"))?;
        let target_jid = canonical_jid(&client, &raw_jid).await;
        let now = unix_now_secs() as u64;
        {
            let mut cd = self.avatar_cooldown.lock().expect("avatar cooldown");
            if let Some(&last) = cd.get(&target_jid) {
                if now.saturating_sub(last) < 180 {
                    return Ok(None);
                }
            }
            if cd.len() > 256 {
                cd.clear();
            }
            cd.insert(target_jid.clone(), now);
        }
        let parsed: Jid = target_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID '{target_jid}': {e}"))?;
        let target = if parsed.is_group() {
            ProfilePictureTarget::Group(&parsed)
        } else {
            ProfilePictureTarget::Contact(&parsed)
        };
        let req = ProfilePictureRequest::new(target, ProfilePictureType::Preview);
        match client.pictures().lookup(req).await {
            Ok(outcome) => {
                if let Some(pic) = outcome.into_found() {
                    let _ = self.db.set_avatar_url(&target_jid, &pic.url);
                    Ok(Some(pic.url))
                } else {
                    let _ = self.db.set_avatar_url(&target_jid, "");
                    Ok(None)
                }
            }
            Err(e) => Err(anyhow::anyhow!("avatar lookup failed: {e}")),
        }
    }

    async fn status_audience(&self, client: &Client) -> Vec<Jid> {
        let mut out = Vec::new();
        if let Some(me) = client.pn() {
            out.push(me.to_non_ad().into());
        }
        if let Ok(contacts) = self.db.list_contacts(None) {
            for c in contacts {
                if c.jid.ends_with("@s.whatsapp.net") {
                    if let Ok(j) = c.jid.parse::<Jid>() {
                        if !out.contains(&j) {
                            out.push(j);
                        }
                    }
                }
            }
        }
        out
    }

    pub async fn send_status_text(&self, text: &str, bg_argb: u32) -> anyhow::Result<String> {
        let client = self.connected_client().await?;
        let recipients = self.status_audience(&client).await;
        let sent = client
            .status()
            .send_text(
                text,
                bg_argb,
                wa::message::extended_text_message::FontType::SYSTEM,
                &recipients,
                StatusSendOptions::default(),
            )
            .await
            .map_err(|e| anyhow::anyhow!("failed to post text status: {e}"))?;
        let id = sent.message_id.to_string();
        let item = MessageItem {
            id: id.clone(),
            chat_jid: "status@broadcast".to_string(),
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
            quoted_id: None,
            quoted_sender: None,
            quoted_text: None,
            media_mime: None,
            media_proto: None,
        };
        let _ = self.db.upsert_message_and_chat(&item, Some("Status"), false);
        Ok(id)
    }

    pub async fn send_status_media(
        &self,
        bytes: Vec<u8>,
        mime: &str,
        caption: Option<&str>,
    ) -> anyhow::Result<String> {
        let client = self.connected_client().await?;
        let recipients = self.status_audience(&client).await;
        let is_video = mime.starts_with("video/");
        let media_type = if is_video {
            MediaType::Video
        } else {
            MediaType::Image
        };
        let upload = client
            .upload(bytes, media_type, UploadOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("status upload failed: {e}"))?;
        let sent = if is_video {
            client
                .status()
                .send_video(
                    upload,
                    Vec::new(),
                    0,
                    caption,
                    &recipients,
                    StatusSendOptions::default(),
                )
                .await
                .map_err(|e| anyhow::anyhow!("failed to post video status: {e}"))?
        } else {
            client
                .status()
                .send_image(
                    upload,
                    Vec::new(),
                    caption,
                    &recipients,
                    StatusSendOptions::default(),
                )
                .await
                .map_err(|e| anyhow::anyhow!("failed to post image status: {e}"))?
        };
        Ok(sent.message_id.to_string())
    }

    pub async fn revoke_status(&self, msg_id: &str) -> anyhow::Result<()> {
        let client = self.connected_client().await?;
        let recipients = self.status_audience(&client).await;
        let mid = MessageId::new(msg_id).map_err(|e| anyhow::anyhow!("{e}"))?;
        client
            .status()
            .revoke(mid, &recipients, StatusSendOptions::default())
            .await
            .map_err(|e| anyhow::anyhow!("failed to revoke status: {e}"))?;
        let _ = self.db.delete_message_local("status@broadcast", msg_id);
        Ok(())
    }

    pub async fn get_group_info(&self, group_jid: &str) -> anyhow::Result<GroupInfoPayload> {
        let jid: Jid = group_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        let meta = client
            .groups()
            .fetch_metadata(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to load group info: {e}"))?;
        let invite_link = client.groups().get_invite_link(&jid, false).await.ok();
        let mut participants = Vec::with_capacity(meta.participants.len());
        for p in meta.participants {
            let p_jid = canonical_jid(&client, &p.jid).await;
            let name = self
                .db
                .resolve_contact_name(&p_jid)
                .unwrap_or_else(|| short_jid(&p_jid).to_string());
            let role = match p.participant_type {
                ParticipantType::SuperAdmin => "owner",
                ParticipantType::Admin => "admin",
                _ => "member",
            }
            .to_string();
            participants.push(GroupParticipantItem {
                jid: p_jid,
                name,
                role,
            });
        }
        Ok(GroupInfoPayload {
            jid: group_jid.to_string(),
            subject: meta.subject.unwrap_or_else(|| group_jid.to_string()),
            description: meta.description.unwrap_or_default(),
            invite_link,
            ephemeral_expiration: meta.ephemeral.as_ref().and_then(|e| e.expiration).unwrap_or(0),
            is_locked: meta.is_locked,
            is_announcement: meta.is_announcement,
            membership_approval: meta.membership_approval,
            participants,
        })
    }

    pub async fn create_group(
        &self,
        subject: &str,
        participant_phones: Vec<String>,
    ) -> anyhow::Result<String> {
        let client = self.connected_client().await?;
        let mut participants = Vec::new();
        for raw in participant_phones {
            let jid_str = if raw.contains('@') {
                raw
            } else {
                let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
                if digits.is_empty() {
                    continue;
                }
                format!("{digits}@s.whatsapp.net")
            };
            if let Ok(j) = jid_str.parse::<Jid>() {
                participants.push(GroupParticipantOptions::new(j));
            }
        }
        let opts = GroupCreateOptions::builder()
            .subject(subject.to_string())
            .participants(participants)
            .build();
        let res = client
            .groups()
            .create_group(opts)
            .await
            .map_err(|e| anyhow::anyhow!("failed to create group: {e}"))?;
        let gid = res.metadata.id.to_string();
        let item = MessageItem {
            id: format!("grp_{}", unix_now_secs()),
            chat_jid: gid.clone(),
            sender_jid: "me".to_string(),
            sender_name: "You".to_string(),
            from_me: true,
            text: format!("Created group \"{subject}\""),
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
        let _ = self.db.upsert_message_and_chat(&item, Some(subject), false);
        Ok(gid)
    }

    pub async fn update_group_subject(&self, group_jid: &str, subject: &str) -> anyhow::Result<()> {
        let jid: Jid = group_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        let subj = whatsapp_rust::wacore::iq::groups::GroupSubject::new(subject)
            .map_err(|e| anyhow::anyhow!("invalid group subject: {e}"))?;
        client
            .groups()
            .set_subject(&jid, subj)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update group subject: {e}"))?;
        let _ = self.db.upsert_contact(group_jid, subject, true);
        Ok(())
    }

    pub async fn leave_group(&self, group_jid: &str) -> anyhow::Result<()> {
        let jid: Jid = group_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .groups()
            .leave(jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to leave group: {e}"))?;
        Ok(())
    }

    pub async fn set_ephemeral(&self, jid_str: &str, expiration_secs: u32) -> anyhow::Result<()> {
        let jid: Jid = jid_str
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .groups()
            .set_ephemeral(&jid, expiration_secs)
            .await
            .map_err(|e| anyhow::anyhow!("failed to set disappearing messages: {e}"))?;
        Ok(())
    }

    pub async fn set_group_description(&self, group_jid: &str, description: &str) -> anyhow::Result<()> {
        let jid: Jid = group_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        let trimmed = description.trim();
        let desc_opt = if trimmed.is_empty() {
            None
        } else {
            Some(
                GroupDescription::new(trimmed)
                    .map_err(|e| anyhow::anyhow!("invalid group description: {e}"))?,
            )
        };
        client
            .groups()
            .set_description(&jid, desc_opt, PreviousDescription::Resolve)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update description: {e}"))?;
        Ok(())
    }

    pub async fn manage_group_participant(
        &self,
        group_jid: &str,
        participant: &str,
        action: &str,
    ) -> anyhow::Result<()> {
        let jid: Jid = group_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let target_str = if participant.contains('@') {
            participant.to_string()
        } else {
            let digits: String = participant.chars().filter(|c| c.is_ascii_digit()).collect();
            if digits.is_empty() {
                anyhow::bail!("Phone number or JID is invalid");
            }
            format!("{digits}@s.whatsapp.net")
        };
        let p_jid: Jid = target_str
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid participant JID: {e}"))?;
        let client = self.connected_client().await?;
        let res = match action {
            "add" => client.groups().add_participants(&jid, &[p_jid]).await,
            "remove" => client.groups().remove_participants(&jid, &[p_jid]).await,
            "promote" => client.groups().promote_participants(&jid, &[p_jid]).await,
            "demote" => client.groups().demote_participants(&jid, &[p_jid]).await,
            other => anyhow::bail!("Unsupported group participant action: {other}"),
        }
        .map_err(|e| anyhow::anyhow!("group action failed: {e}"))?;
        if res.iter().any(|r| !r.is_ok()) {
            anyhow::bail!("WhatsApp server rejected participant change");
        }
        Ok(())
    }

    pub async fn set_chat_locked(&self, chat_jid: &str, locked: bool) -> anyhow::Result<()> {
        self.db.set_chat_locked(chat_jid, locked)?;
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                if locked {
                    client.chat_actions().lock_chat(&jid).await?;
                } else {
                    client.chat_actions().unlock_chat(&jid).await?;
                }
            }
        }
        Ok(())
    }

    pub async fn list_newsletters(&self) -> anyhow::Result<Vec<NewsletterItem>> {
        let client = self.connected_client().await?;
        let list = client
            .newsletter()
            .list_subscribed()
            .await
            .map_err(|e| anyhow::anyhow!("failed to fetch channels: {e}"))?;
        let mut out = Vec::with_capacity(list.len());
        let mut sync_entries = Vec::new();
        for n in list {
            let jid_str = n.jid.to_string();
            let _ = self.db.upsert_contact(&jid_str, &n.name, true);
            sync_entries.push((
                ChatSummary {
                    jid: jid_str.clone(),
                    name: n.name.clone(),
                    last_message: String::new(),
                    last_ts: 0,
                    unread_count: 0,
                    avatar_url: n.preview_url.clone().or_else(|| n.picture_url.clone()),
                    pinned: false,
                    muted: n.muted.unwrap_or(false),
                    archived: false,
                    locked: false,
                    is_favorite: false,
                },
                Vec::new(),
            ));
            out.push(NewsletterItem {
                jid: jid_str,
                name: n.name,
                description: n.description.unwrap_or_default(),
                subscriber_count: n.subscriber_count,
                role: n
                    .role
                    .map(|r| format!("{r:?}").to_lowercase())
                    .unwrap_or_else(|| "subscriber".to_string()),
                invite_code: n.invite_code,
                verified: matches!(n.verification, NewsletterVerification::Verified),
            });
        }
        if !sync_entries.is_empty() {
            let _ = self.db.bulk_sync_conversations(sync_entries);
        }
        Ok(out)
    }

    pub async fn join_newsletter(&self, invite_or_jid: &str) -> anyhow::Result<NewsletterItem> {
        let trimmed = invite_or_jid.trim();
        if trimmed.is_empty() {
            anyhow::bail!("Channel invite code or JID is empty");
        }
        let client = self.connected_client().await?;
        let jid: Jid = if trimmed.ends_with("@newsletter") {
            trimmed
                .parse()
                .map_err(|e| anyhow::anyhow!("invalid channel JID: {e}"))?
        } else {
            let code = trimmed
                .trim_end_matches('/')
                .rsplit('/')
                .next()
                .unwrap_or(trimmed);
            let meta = client
                .newsletter()
                .get_metadata_by_invite(code)
                .await
                .map_err(|e| anyhow::anyhow!("channel invite lookup failed: {e}"))?;
            meta.jid
        };
        let meta = client
            .newsletter()
            .join(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to join channel: {e}"))?;
        let jid_str = meta.jid.to_string();
        let _ = self.db.upsert_contact(&jid_str, &meta.name, true);
        let _ = self.db.bulk_sync_conversations(vec![(
            ChatSummary {
                jid: jid_str.clone(),
                name: meta.name.clone(),
                last_message: String::new(),
                last_ts: 0,
                unread_count: 0,
                avatar_url: meta.preview_url.clone().or_else(|| meta.picture_url.clone()),
                pinned: false,
                muted: meta.muted.unwrap_or(false),
                archived: false,
                locked: false,
                is_favorite: false,
            },
            Vec::new(),
        )]);
        Ok(NewsletterItem {
            jid: jid_str,
            name: meta.name,
            description: meta.description.unwrap_or_default(),
            subscriber_count: meta.subscriber_count,
            role: meta
                .role
                .map(|r| format!("{r:?}").to_lowercase())
                .unwrap_or_else(|| "subscriber".to_string()),
            invite_code: meta.invite_code,
            verified: matches!(meta.verification, NewsletterVerification::Verified),
        })
    }

    pub async fn leave_newsletter(&self, newsletter_jid: &str) -> anyhow::Result<()> {
        let jid: Jid = newsletter_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid channel JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .newsletter()
            .leave(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to leave channel: {e}"))?;
        let _ = self.db.delete_chat(newsletter_jid);
        Ok(())
    }

    pub async fn create_newsletter(
        &self,
        name: &str,
        description: Option<&str>,
    ) -> anyhow::Result<NewsletterItem> {
        let client = self.connected_client().await?;
        let meta = client
            .newsletter()
            .create(name.trim(), description.map(str::trim).filter(|s| !s.is_empty()))
            .await
            .map_err(|e| anyhow::anyhow!("failed to create channel: {e}"))?;
        let jid_str = meta.jid.to_string();
        let _ = self.db.upsert_contact(&jid_str, &meta.name, true);
        let _ = self.db.bulk_sync_conversations(vec![(
            ChatSummary {
                jid: jid_str.clone(),
                name: meta.name.clone(),
                last_message: String::new(),
                last_ts: 0,
                unread_count: 0,
                avatar_url: None,
                pinned: false,
                muted: false,
                archived: false,
                locked: false,
                is_favorite: false,
            },
            Vec::new(),
        )]);
        Ok(NewsletterItem {
            jid: jid_str,
            name: meta.name,
            description: meta.description.unwrap_or_default(),
            subscriber_count: meta.subscriber_count,
            role: "owner".to_string(),
            invite_code: meta.invite_code,
            verified: matches!(meta.verification, NewsletterVerification::Verified),
        })
    }

    pub async fn fetch_newsletter_messages(
        &self,
        newsletter_jid: &str,
        count: u32,
    ) -> anyhow::Result<Vec<MessageItem>> {
        let jid: Jid = newsletter_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid channel JID: {e}"))?;
        let client = self.connected_client().await?;
        let _ = client.newsletter().subscribe_live_updates(jid.clone()).await;
        let msgs = client
            .newsletter()
            .get_messages(&jid, count, None)
            .await
            .map_err(|e| anyhow::anyhow!("failed to fetch channel posts: {e}"))?;
        let channel_name = self
            .db
            .resolve_contact_name(newsletter_jid)
            .unwrap_or_else(|| "Channel".to_string());
        let mut items = Vec::new();
        let mut latest_ts = 0i64;
        let mut latest_text = String::new();
        for m in msgs {
            let Some(raw) = m.message.as_ref() else {
                continue;
            };
            let Some(extracted) = extract_message_details(raw) else {
                continue;
            };
            let ts = m.timestamp as i64;
            if ts >= latest_ts {
                latest_ts = ts;
                latest_text = extracted.text.clone();
            }
            let mut react_map = HashMap::<String, String>::new();
            for (idx, r) in m.reactions.iter().enumerate() {
                react_map.insert(format!("ch_{idx}_{}", r.count), r.code.clone());
            }
            items.push(MessageItem {
                id: format!("nl:{}", m.server_id),
                chat_jid: newsletter_jid.to_string(),
                sender_jid: newsletter_jid.to_string(),
                sender_name: channel_name.clone(),
                from_me: m.is_sender,
                text: extracted.text,
                ts,
                msg_type: extracted.msg_type,
                edited: false,
                receipt_status: 2,
                reactions_json: serde_json::to_string(&react_map).unwrap_or_else(|_| "{}".into()),
                poll_options_json: extracted.poll_options_json,
                quoted_id: extracted.quoted_id,
                quoted_sender: extracted.quoted_sender,
                quoted_text: extracted.quoted_text,
                media_mime: extracted.media_mime,
                media_proto: extracted.media_proto,
            });
        }
        if !items.is_empty() {
            let chat = ChatSummary {
                jid: newsletter_jid.to_string(),
                name: channel_name,
                last_message: latest_text,
                last_ts: latest_ts,
                unread_count: 0,
                avatar_url: None,
                pinned: false,
                muted: false,
                archived: false,
                locked: false,
                is_favorite: false,
            };
            self.db.bulk_sync_conversations(vec![(chat, items.clone())])?;
        }
        Ok(items)
    }

    pub async fn list_labels_bundle(&self) -> anyhow::Result<LabelsBundle> {
        if let Ok(client) = self.connected_client().await {
            if let Ok(view) = client.labels().view().await {
                if view.is_synced() {
                    for lbl in view.labels {
                        if lbl.is_custom() {
                            let _ = self.db.upsert_label(
                                &lbl.id,
                                &lbl.name,
                                lbl.color.unwrap_or(0),
                            );
                        }
                    }
                    for mem in view.memberships {
                        let cjid = canonical_jid(&client, &mem.chat_jid).await;
                        let _ = self.db.set_chat_label(&mem.label_id, &cjid, true);
                    }
                }
            }
        }
        Ok(LabelsBundle {
            labels: self.db.list_labels()?,
            memberships: self.db.list_chat_labels()?,
        })
    }

    pub async fn save_label(
        &self,
        id: Option<&str>,
        name: &str,
        color: i32,
    ) -> anyhow::Result<String> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            anyhow::bail!("Label name cannot be empty");
        }
        let label_id = id
            .filter(|s| !s.trim().is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| format!("lbl_{}", unix_now_secs()));
        if let Ok(client) = self.connected_client().await {
            client
                .labels()
                .create_label(&label_id, trimmed, color)
                .await
                .map_err(|e| anyhow::anyhow!("failed to save label: {e}"))?;
        }
        self.db.upsert_label(&label_id, trimmed, color)?;
        Ok(label_id)
    }

    pub async fn delete_label(&self, label_id: &str) -> anyhow::Result<()> {
        if let Ok(client) = self.connected_client().await {
            client
                .labels()
                .delete_label(label_id)
                .await
                .map_err(|e| anyhow::anyhow!("failed to delete label: {e}"))?;
        }
        self.db.delete_label_local(label_id)?;
        Ok(())
    }

    pub async fn toggle_chat_label(
        &self,
        label_id: &str,
        chat_jid: &str,
        labeled: bool,
    ) -> anyhow::Result<()> {
        if let Ok(jid) = chat_jid.parse::<Jid>() {
            if let Ok(client) = self.connected_client().await {
                if labeled {
                    client.labels().add_chat_label(label_id, &jid).await?;
                } else {
                    client.labels().remove_chat_label(label_id, &jid).await?;
                }
            }
        }
        self.db.set_chat_label(label_id, chat_jid, labeled)?;
        Ok(())
    }

    pub async fn save_quick_reply(
        &self,
        id: Option<&str>,
        shortcut: &str,
        message: &str,
        keywords: Vec<String>,
    ) -> anyhow::Result<String> {
        let sc = shortcut.trim().trim_start_matches('/').to_string();
        let msg = message.trim();
        if sc.is_empty() || msg.is_empty() {
            anyhow::bail!("Shortcut and message cannot be empty");
        }
        let qr_id = id
            .filter(|s| !s.trim().is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| format!("qr_{}", unix_now_secs()));
        if let Ok(client) = self.connected_client().await {
            client
                .quick_replies()
                .set_quick_reply(&qr_id, &sc, msg, keywords.clone(), 0)
                .await
                .map_err(|e| anyhow::anyhow!("failed to save quick reply: {e}"))?;
        }
        self.db.upsert_quick_reply(&qr_id, &sc, msg, &keywords, 0)?;
        Ok(qr_id)
    }

    pub async fn delete_quick_reply(&self, id: &str) -> anyhow::Result<()> {
        if let Ok(client) = self.connected_client().await {
            client
                .quick_replies()
                .delete_quick_reply(id)
                .await
                .map_err(|e| anyhow::anyhow!("failed to delete quick reply: {e}"))?;
        }
        self.db.delete_quick_reply_local(id)?;
        Ok(())
    }

    pub fn export_chat(&self, chat_jid: &str, format: &str) -> anyhow::Result<ExportChatPayload> {
        let (name, msgs) = self.db.export_chat_messages(chat_jid, 10000)?;
        let safe_name = sanitize_filename(&name);
        if format == "json" {
            let content = serde_json::to_string_pretty(&serde_json::json!({
                "chat_jid": chat_jid,
                "chat_name": name,
                "exported_at": unix_now_secs(),
                "messages": msgs,
            }))?;
            Ok(ExportChatPayload {
                filename: format!("{safe_name}.json"),
                mime: "application/json".to_string(),
                content,
            })
        } else {
            let mut lines = Vec::with_capacity(msgs.len() + 2);
            lines.push(format!("Chat Export: {name} ({chat_jid})"));
            lines.push("========================================".to_string());
            for m in msgs {
                let who = if m.from_me { "You" } else { &m.sender_name };
                lines.push(format!("[{}] {}: {}", m.ts, who, m.text));
            }
            Ok(ExportChatPayload {
                filename: format!("{safe_name}.txt"),
                mime: "text/plain;charset=utf-8".to_string(),
                content: lines.join("\n"),
            })
        }
    }

    pub async fn set_group_announce(&self, group_jid: &str, announce: bool) -> anyhow::Result<()> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .groups()
            .set_announce(&jid, announce)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update group announce mode: {e}"))?;
        Ok(())
    }

    pub async fn set_group_locked(&self, group_jid: &str, locked: bool) -> anyhow::Result<()> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .groups()
            .set_locked(&jid, locked)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update group lock setting: {e}"))?;
        Ok(())
    }

    pub async fn set_group_membership_approval(
        &self,
        group_jid: &str,
        require_approval: bool,
    ) -> anyhow::Result<()> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        let mode = if require_approval {
            MembershipApprovalMode::On
        } else {
            MembershipApprovalMode::Off
        };
        client
            .groups()
            .set_membership_approval(&jid, mode)
            .await
            .map_err(|e| anyhow::anyhow!("failed to update approval mode: {e}"))?;
        Ok(())
    }

    pub async fn get_group_membership_requests(
        &self,
        group_jid: &str,
    ) -> anyhow::Result<Vec<MembershipRequestItem>> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        let reqs = client
            .groups()
            .get_membership_requests(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to load membership requests: {e}"))?;
        let mut out = Vec::with_capacity(reqs.len());
        for r in reqs {
            let p_jid = canonical_jid(&client, &r.jid).await;
            let name = self
                .db
                .resolve_contact_name(&p_jid)
                .unwrap_or_else(|| short_jid(&p_jid).to_string());
            out.push(MembershipRequestItem {
                jid: p_jid,
                name,
                request_time: r.request_time,
            });
        }
        Ok(out)
    }

    pub async fn respond_group_membership_request(
        &self,
        group_jid: &str,
        participant_jid: &str,
        approve: bool,
    ) -> anyhow::Result<()> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let p_jid: Jid = participant_jid.parse().map_err(|e| anyhow::anyhow!("invalid participant JID: {e}"))?;
        let client = self.connected_client().await?;
        if approve {
            client.groups().approve_membership_requests(&jid, &[p_jid]).await
        } else {
            client.groups().reject_membership_requests(&jid, &[p_jid]).await
        }
        .map_err(|e| anyhow::anyhow!("membership request action failed: {e}"))?;
        Ok(())
    }

    pub async fn set_group_picture(&self, group_jid: &str, jpeg_bytes: Vec<u8>) -> anyhow::Result<()> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .groups()
            .set_profile_picture(&jid, jpeg_bytes)
            .await
            .map_err(|e| anyhow::anyhow!("failed to set group photo: {e}"))?;
        Ok(())
    }

    pub async fn remove_group_picture(&self, group_jid: &str) -> anyhow::Result<()> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .groups()
            .remove_profile_picture(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to remove group photo: {e}"))?;
        Ok(())
    }

    pub async fn revoke_group_invite(&self, group_jid: &str) -> anyhow::Result<String> {
        let jid: Jid = group_jid.parse().map_err(|e| anyhow::anyhow!("invalid group JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .groups()
            .get_invite_link(&jid, true)
            .await
            .map_err(|e| anyhow::anyhow!("failed to reset invite link: {e}"))
    }

    pub async fn join_group_invite(&self, invite_or_url: &str) -> anyhow::Result<String> {
        let client = self.connected_client().await?;
        let res = client
            .groups()
            .join_with_invite_code(invite_or_url.trim())
            .await
            .map_err(|e| anyhow::anyhow!("failed to join group: {e}"))?;
        Ok(res.group_jid().to_string())
    }

    pub async fn check_user(&self, query: &str) -> anyhow::Result<Vec<UserCheckResult>> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(Vec::new());
        }
        let client = self.connected_client().await?;
        if trimmed.starts_with('@') {
            let lookup = client
                .contacts()
                .find_by_username(trimmed, None)
                .await
                .map_err(|e| anyhow::anyhow!("username lookup failed: {e}"))?;
            return match lookup {
                whatsapp_rust::UsernameLookup::Found(u) => {
                    let target_jid = u.pn_jid.as_ref().unwrap_or(&u.jid).to_string();
                    Ok(vec![UserCheckResult {
                        jid: target_jid,
                        is_registered: true,
                        is_business: u.is_business,
                        verified_name: u.verified_name.and_then(|v| v.name),
                        username: u.username.map(|s| s.to_string()),
                    }])
                }
                _ => Ok(Vec::new()),
            };
        }
        let digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();
        if digits.is_empty() {
            anyhow::bail!("Enter a valid phone number or @username");
        }
        let jid: Jid = format!("{digits}@s.whatsapp.net")
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid phone number: {e}"))?;
        let res = client
            .contacts()
            .is_on_whatsapp(&[jid])
            .await
            .map_err(|e| anyhow::anyhow!("number check failed: {e}"))?;
        Ok(res
            .into_iter()
            .map(|r| UserCheckResult {
                jid: r.pn_jid.as_ref().unwrap_or(&r.jid).to_string(),
                is_registered: r.is_registered,
                is_business: r.is_business,
                verified_name: r.verified_name.and_then(|v| v.name),
                username: r.username.map(|u| u.to_string()),
            })
            .collect())
    }

    pub async fn list_communities(&self) -> anyhow::Result<Vec<CommunityItem>> {
        let client = self.connected_client().await?;
        let overviews = client
            .community()
            .list_participating()
            .await
            .map_err(|e| anyhow::anyhow!("failed to list communities: {e}"))?;
        let mut out = Vec::with_capacity(overviews.len());
        for c in overviews {
            let subs = client.community().get_subgroups(&c.id).await.unwrap_or_default();
            out.push(CommunityItem {
                jid: c.id.to_string(),
                subject: c.subject.unwrap_or_else(|| short_jid(&c.id.to_string()).to_string()),
                participant_count: c.participant_count.unwrap_or(0),
                subgroups: subs
                    .into_iter()
                    .map(|sg| CommunitySubgroupItem {
                        jid: sg.id.to_string(),
                        subject: sg.subject,
                        participant_count: sg.participant_count.unwrap_or(0),
                        is_default: sg.is_default_sub_group,
                        is_general: sg.is_general_chat,
                    })
                    .collect(),
            });
        }
        Ok(out)
    }

    pub async fn create_community(&self, name: &str, description: Option<&str>) -> anyhow::Result<String> {
        let client = self.connected_client().await?;
        let mut opts = CreateCommunityOptions::new(name.trim())
            .map_err(|e| anyhow::anyhow!("invalid community name: {e}"))?;
        if let Some(d) = description.map(str::trim).filter(|s| !s.is_empty()) {
            let desc = GroupDescription::new(d)
                .map_err(|e| anyhow::anyhow!("invalid community description: {e}"))?;
            opts = opts.with_description(desc);
        }
        let res = client
            .community()
            .create(opts)
            .await
            .map_err(|e| anyhow::anyhow!("failed to create community: {e}"))?;
        let gid = res.metadata.id.to_string();
        let _ = self.db.upsert_contact(&gid, name.trim(), true);
        Ok(gid)
    }

    pub async fn create_community_subgroup(
        &self,
        community_jid: &str,
        subject: &str,
    ) -> anyhow::Result<String> {
        let parent: Jid = community_jid.parse().map_err(|e| anyhow::anyhow!("invalid community JID: {e}"))?;
        let client = self.connected_client().await?;
        let res = client
            .community()
            .create_subgroup(subject.trim(), &[], parent)
            .await
            .map_err(|e| anyhow::anyhow!("failed to create subgroup: {e}"))?;
        let gid = res.metadata.id.to_string();
        let _ = self.db.upsert_contact(&gid, subject.trim(), true);
        Ok(gid)
    }

    pub async fn deactivate_community(&self, community_jid: &str) -> anyhow::Result<()> {
        let jid: Jid = community_jid.parse().map_err(|e| anyhow::anyhow!("invalid community JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .community()
            .deactivate(jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to deactivate community: {e}"))?;
        let _ = self.db.delete_chat(community_jid);
        Ok(())
    }

    pub async fn update_newsletter(
        &self,
        newsletter_jid: &str,
        name: Option<&str>,
        description: Option<&str>,
    ) -> anyhow::Result<()> {
        let jid: Jid = newsletter_jid.parse().map_err(|e| anyhow::anyhow!("invalid channel JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .newsletter()
            .update(
                &jid,
                name.map(str::trim).filter(|s| !s.is_empty()),
                description.map(str::trim),
            )
            .await
            .map_err(|e| anyhow::anyhow!("failed to update channel: {e}"))?;
        if let Some(n) = name.map(str::trim).filter(|s| !s.is_empty()) {
            let _ = self.db.upsert_contact(newsletter_jid, n, true);
        }
        Ok(())
    }

    pub async fn delete_newsletter(&self, newsletter_jid: &str) -> anyhow::Result<()> {
        let jid: Jid = newsletter_jid.parse().map_err(|e| anyhow::anyhow!("invalid channel JID: {e}"))?;
        let client = self.connected_client().await?;
        client
            .newsletter()
            .delete(&jid)
            .await
            .map_err(|e| anyhow::anyhow!("failed to delete channel: {e}"))?;
        let _ = self.db.delete_chat(newsletter_jid);
        Ok(())
    }

    pub async fn send_newsletter_poll(
        &self,
        newsletter_jid: &str,
        question: &str,
        options: Vec<String>,
        multi: bool,
    ) -> anyhow::Result<String> {
        let jid: Jid = newsletter_jid.parse().map_err(|e| anyhow::anyhow!("invalid channel JID: {e}"))?;
        let client = self.connected_client().await?;
        let res = client
            .newsletter()
            .send_poll(&jid, question.trim(), &options, if multi { 0 } else { 1 })
            .await
            .map_err(|e| anyhow::anyhow!("failed to post channel poll: {e}"))?;
        Ok(res.message_id.to_string())
    }

    pub async fn pin_message_in_chat(
        &self,
        chat_jid: &str,
        msg_id: &str,
        from_me: bool,
        sender_jid: Option<&str>,
        pin: bool,
        duration_days: Option<u32>,
    ) -> anyhow::Result<()> {
        let jid: Jid = chat_jid.parse().map_err(|e| anyhow::anyhow!("invalid chat JID: {e}"))?;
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
        if pin {
            let dur = match duration_days.unwrap_or(7) {
                1 => PinDuration::Hours24,
                30 => PinDuration::Days30,
                _ => PinDuration::Days7,
            };
            client
                .pin_message_raw(jid, key, dur)
                .await
                .map_err(|e| anyhow::anyhow!("failed to pin message: {e}"))?;
        } else {
            client
                .unpin_message_raw(jid, key)
                .await
                .map_err(|e| anyhow::anyhow!("failed to unpin message: {e}"))?;
        }
        self.db
            .set_pinned_message(chat_jid, msg_id, pin, "me", unix_now_secs())?;
        Ok(())
    }

    pub async fn get_business_storefront(
        &self,
        target_jid: Option<&str>,
        visitor_token: Option<&str>,
        after_cursor: Option<&str>,
    ) -> anyhow::Result<BusinessStorefrontPayload> {
        let client = self.connected_client().await?;
        let resolved_jid: Jid = match target_jid.map(str::trim).filter(|s| !s.is_empty()) {
            Some(raw) => {
                if raw.eq_ignore_ascii_case("me") || raw.eq_ignore_ascii_case("self") {
                    client
                        .pn()
                        .context("Own phone JID unavailable yet")?
                        .to_non_ad()
                } else if raw.contains('@') {
                    raw.parse().map_err(|e| anyhow::anyhow!("invalid JID: {e}"))?
                } else {
                    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
                    format!("{digits}@s.whatsapp.net")
                        .parse()
                        .map_err(|e| anyhow::anyhow!("invalid phone JID: {e}"))?
                }
            }
            None => client
                .pn()
                .context("Own phone JID unavailable yet")?
                .to_non_ad(),
        };

        let target_str = resolved_jid.to_string();
        let own_pn = client.pn().map(|j| j.user.to_string());
        let own_lid = client.lid().map(|j| j.user.to_string());
        let is_own_account = is_own_user_jid(&target_str, own_pn.as_deref(), own_lid.as_deref());

        let profile = match client.get_business_profile(&resolved_jid).await {
            Ok(Some(bp)) => Some(BusinessProfileItem {
                wid: bp.wid.map(|w| w.to_string()),
                description: bp.description,
                address: bp.address,
                email: bp.email,
                websites: bp.website,
                categories: bp.categories.into_iter().map(|c| c.name).collect(),
                timezone: bp.business_hours.timezone,
                hours: bp
                    .business_hours
                    .business_config
                    .unwrap_or_default()
                    .into_iter()
                    .map(|h| BusinessHoursEntryItem {
                        day: format!("{:?}", h.day_of_week),
                        mode: format!("{:?}", h.mode),
                        open_time: h.open_time,
                        close_time: h.close_time,
                    })
                    .collect(),
            }),
            _ => None,
        };

        let mut opts = CatalogOptions::default()
            .with_limit(20)
            .with_image_dimensions(320, 320);
        if let Some(cur) = after_cursor.map(str::trim).filter(|s| !s.is_empty()) {
            opts = opts.with_after(cur);
        }

        let biz = match visitor_token.map(str::trim).filter(|t| !t.is_empty()) {
            Some(tok) => client.business().with_catalog_visitor_token(tok),
            None => client.business(),
        };

        let mut products = Vec::new();
        let mut next_cursor = None;
        let mut collections = Vec::new();
        let mut catalog_error = None;

        match biz.get_catalog(&resolved_jid, &opts).await {
            Ok(catalog) => {
                next_cursor = catalog.after_cursor;
                products = catalog.products.into_iter().map(map_catalog_product).collect();
            }
            Err(e) => {
                catalog_error = Some(e.to_string());
            }
        }

        if after_cursor.is_none() {
            let copts = CollectionOptions::default()
                .with_collection_limit(10)
                .with_item_limit(12)
                .with_image_dimensions(320, 320);
            if let Ok(cols) = biz.get_collections(&resolved_jid, &copts).await {
                for c in cols.collections {
                    collections.push(BusinessCollectionItem {
                        id: c.id.unwrap_or_default(),
                        name: c.name.unwrap_or_else(|| "Collection".to_string()),
                        products: c.products.into_iter().map(map_catalog_product).collect(),
                    });
                }
            }
        }

        Ok(BusinessStorefrontPayload {
            target_jid: target_str,
            is_own_account,
            profile,
            products,
            next_cursor,
            collections,
            catalog_error,
        })
    }

    pub async fn update_business_profile(
        &self,
        description: Option<String>,
        address: Option<String>,
        email: Option<String>,
        websites: Option<Vec<String>>,
    ) -> anyhow::Result<()> {
        let client = self.connected_client().await?;
        let upd = BusinessProfileUpdate {
            description,
            address,
            email,
            websites,
            ..Default::default()
        };
        client
            .business()
            .update_profile(&upd)
            .await
            .map_err(|e| anyhow::anyhow!("update business profile failed: {e}"))?;
        Ok(())
    }

    pub async fn get_business_order(
        &self,
        seller_jid: &str,
        order_id: &str,
        token: &str,
    ) -> anyhow::Result<OrderDetailsPayload> {
        let client = self.connected_client().await?;
        let jid: Jid = seller_jid.parse().map_err(|e| anyhow::anyhow!("invalid seller JID: {e}"))?;
        let order = client
            .business()
            .get_order(&jid, order_id, token)
            .await
            .map_err(|e| anyhow::anyhow!("load order failed: {e}"))?;
        let fmt_opt_price = |p: Option<whatsapp_rust::Price>| -> String {
            match p {
                Some(pr) => format_amount_1000(pr.amount_1000, pr.currency.as_deref()),
                None => String::new(),
            }
        };
        let (currency, subtotal, total) = match order.price_details {
            Some(pd) => (
                pd.currency,
                fmt_opt_price(pd.subtotal),
                fmt_opt_price(pd.total),
            ),
            None => (None, String::new(), String::new()),
        };
        let products = order
            .products
            .into_iter()
            .map(|op| {
                let image_url = op
                    .images
                    .first()
                    .and_then(|im| im.request_image_url.clone().or_else(|| im.original_image_url.clone()));
                let variants = op
                    .variant_properties
                    .into_iter()
                    .filter_map(|vp| match (vp.name, vp.value) {
                        (Some(k), Some(v)) => Some(format!("{k}: {v}")),
                        (_, Some(v)) => Some(v),
                        _ => None,
                    })
                    .collect();
                OrderProductItem {
                    id: op.id.unwrap_or_default(),
                    name: op.name.unwrap_or_else(|| "Item".to_string()),
                    quantity: op.quantity.unwrap_or(1),
                    price_display: fmt_opt_price(op.price),
                    image_url,
                    variants,
                }
            })
            .collect();
        Ok(OrderDetailsPayload {
            order_id: order_id.to_string(),
            creation_timestamp: order.creation_timestamp,
            currency,
            subtotal,
            total,
            products,
        })
    }

    pub async fn sync_stickers_from_phone(&self, app: &AppHandle) -> anyhow::Result<usize> {
        let client = self.connected_client().await?;
        let _ = client
            .resync_app_state([WAPatchName::RegularLow], AppStateResyncMode::Snapshot)
            .await;
        let saved = harvest_stickers_from_history(&client, &self.db, app, &self.account_id).await;
        Ok(saved)
    }

    pub fn get_status_thumbnails(&self) -> anyhow::Result<HashMap<String, String>> {
        let rows = self.db.list_status_media_protos(120)?;
        let mut out = HashMap::with_capacity(rows.len());
        for (id, bytes) in rows {
            let Ok(raw) = wa::Message::decode_from_slice(&bytes) else {
                continue;
            };
            let base = raw.get_base_message();
            let thumb_bytes = base
                .image_message
                .as_option()
                .and_then(|im| im.jpeg_thumbnail.as_deref())
                .or_else(|| {
                    base.video_message
                        .as_option()
                        .and_then(|vm| vm.jpeg_thumbnail.as_deref())
                });
            if let Some(tb) = thumb_bytes {
                if !tb.is_empty() && tb.len() <= 131_072 {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(tb);
                    out.insert(id, format!("data:image/jpeg;base64,{b64}"));
                }
            }
        }
        Ok(out)
    }

    pub async fn subscribe_presence(&self, chat_jid: &str) -> anyhow::Result<()> {
        if chat_jid.ends_with("@g.us") || chat_jid.ends_with("@newsletter") || chat_jid == "status@broadcast" {
            return Ok(());
        }
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID: {e}"))?;
        let client = self.connected_client().await?;
        let _ = client.presence().subscribe(jid).await;
        Ok(())
    }

    pub async fn set_typing_state(&self, chat_jid: &str, mode: &str) -> anyhow::Result<()> {
        let jid: Jid = chat_jid
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid JID: {e}"))?;
        let client = self.connected_client().await?;
        let activity = match mode {
            "composing" => ChatActivity::Typing,
            "recording" => ChatActivity::RecordingAudio,
            _ => ChatActivity::Idle,
        };
        let _ = client.chatstate().send(&jid, activity).await;
        Ok(())
    }

    pub async fn request_pairing_code(&self, phone: &str) -> anyhow::Result<String> {
        let client = {
            let guard = self.pre_client.read().await;
            guard.clone().context("WhatsApp client is initializing, wait a second")?
        };
        let opts = PairCodeOptions {
            phone_number: phone.to_string(),
            show_push_notification: true,
            ..Default::default()
        };
        client
            .pair_with_code(opts)
            .await
            .map_err(|e| anyhow::anyhow!("pairing code request failed: {e}"))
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
            "video" | "gif" | "ptv" => "video/mp4".to_string(),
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
            } else if let Some(ptv) = msg.ptv_message.as_option() {
                client.download(ptv, DownloadLimits::default()).await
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
        let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        drop(bytes);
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
                        let lock_bg = Arc::clone(&s.bg_sync_lock);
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
                                            mgr.set_account_avatar(&acc_bg, Some(&pic.url)).await;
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
                            sync_metadata_in_background(client, db_bg, app_bg, acc_bg, lock_bg).await;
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
                        let mut sender_jid = if let Some(ref c) = c_guard {
                            canonical_jid(c, &ctx.info.source.sender).await
                        } else {
                            ctx.info.source.sender.to_string()
                        };
                        let mut from_me = ctx.info.source.is_from_me;
                        if chat_jid == "status@broadcast" {
                            if let Some(ref c) = c_guard {
                                let own_pn = c.pn().map(|j| j.user.to_string());
                                let own_lid = c.lid().map(|j| j.user.to_string());
                                if !sender_jid.is_empty() && sender_jid != "status@broadcast" {
                                    if is_own_user_jid(
                                        &sender_jid,
                                        own_pn.as_deref(),
                                        own_lid.as_deref(),
                                    ) {
                                        from_me = true;
                                        sender_jid = "me".to_string();
                                    } else {
                                        from_me = false;
                                    }
                                } else if from_me {
                                    sender_jid = "me".to_string();
                                }
                            } else if from_me && sender_jid == "status@broadcast" {
                                sender_jid = "me".to_string();
                            }
                        }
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

                        if let Some(poll_upd) = base.poll_update_message.as_option() {
                            if let Some(poll_key) = poll_upd.poll_creation_message_key.as_option() {
                                if let Some(poll_msg_id) = poll_key.id.as_deref() {
                                    if let (Some(c), Ok(Some(orig))) = (
                                        c_guard.as_ref(),
                                        s.db.get_message_by_id(&chat_jid, poll_msg_id),
                                    ) {
                                        if let (Some(proto_bytes), Some(vote)) = (
                                            orig.media_proto.as_deref(),
                                            poll_upd.vote.as_option(),
                                        ) {
                                            if let Ok(raw_orig) = wa::Message::decode_from_slice(proto_bytes) {
                                                if let Some(secret) = raw_orig
                                                    .message_context_info
                                                    .as_option()
                                                    .and_then(|mc| mc.message_secret.as_deref())
                                                {
                                                    let creator_jid: Option<Jid> = if orig.from_me {
                                                        c.pn().map(|p| p.to_non_ad().into())
                                                    } else {
                                                        orig.sender_jid.parse().ok()
                                                    };
                                                    let voter_jid: Option<Jid> = if from_me {
                                                        c.pn().map(|p| p.to_non_ad().into())
                                                    } else {
                                                        sender_jid.parse().ok()
                                                    };
                                                    if let (
                                                        Some(cj),
                                                        Some(vj),
                                                        Some(enc_payload),
                                                        Some(enc_iv),
                                                    ) = (
                                                        creator_jid,
                                                        voter_jid,
                                                        vote.enc_payload.as_deref(),
                                                        vote.enc_iv.as_deref(),
                                                    ) {
                                                        let ct = PollVoteCiphertext { enc_payload, enc_iv };
                                                        if true {
                                                            if let Ok(hashes) = c
                                                                .polls()
                                                                .decrypt_vote_raw(
                                                                    ct,
                                                                    secret,
                                                                    poll_msg_id,
                                                                    &cj,
                                                                    &vj,
                                                                )
                                                                .await
                                                            {
                                                                let matched = match_poll_hashes(
                                                                    orig.poll_options_json.as_deref().unwrap_or("[]"),
                                                                    &hashes,
                                                                );
                                                                let actor = if from_me { "me" } else { sender_jid.as_str() };
                                                                let updated_json = update_poll_votes_json(
                                                                    orig.poll_options_json.as_deref().unwrap_or("[]"),
                                                                    actor,
                                                                    &matched,
                                                                );
                                                                if s.db.update_poll_options(&chat_jid, poll_msg_id, &updated_json).is_ok() {
                                                                    let _ = app.emit(
                                                                        "wa:poll_vote",
                                                                        PollVoteEvent {
                                                                            account_id: s.account_id.clone(),
                                                                            chat_jid: chat_jid.clone(),
                                                                            msg_id: poll_msg_id.to_string(),
                                                                            poll_options_json: updated_json,
                                                                        },
                                                                    );
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            return;
                        }

                        if let Some(pin_msg) = base.pin_in_chat_message.as_option() {
                            if let Some(target_id) = pin_msg.key.as_option().and_then(|k| k.id.as_deref()) {
                                let is_pin = matches!(
                                    pin_msg.r#type,
                                    Some(wa::message::pin_in_chat_message::Type::PinForAll)
                                );
                                let ts = ctx.info.timestamp.as_secs();
                                let _ = s.db.set_pinned_message(&chat_jid, target_id, is_pin, &sender_jid, ts);
                                let _ = app.emit(
                                    "wa:sync",
                                    AccountSyncEvent {
                                        account_id: s.account_id.clone(),
                                    },
                                );
                            }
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

                        if item.msg_type == "sticker" {
                            if let Some(proto_bytes) = item.media_proto.clone() {
                                if let Some(c) = c_guard.clone() {
                                    let db_bg = Arc::clone(&s.db);
                                    let app_bg = app.clone();
                                    let acc_bg = s.account_id.clone();
                                    let ts_bg = item.ts;
                                    tauri::async_runtime::spawn(async move {
                                        if let Ok(raw) = wa::Message::decode_from_slice(&proto_bytes) {
                                            if let Some(stk) = raw.get_base_message().sticker_message.as_option() {
                                                if store_sticker_message(&c, &db_bg, stk, ts_bg).await {
                                                    let _ = app_bg.emit("wa:sticker_sync", AccountSyncEvent { account_id: acc_bg });
                                                }
                                            }
                                        }
                                    });
                                }
                            }
                        }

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
                                        .sound("message-new-instant")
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
                        EventKind::PinUpdate,
                        EventKind::MuteUpdate,
                        EventKind::StarUpdate,
                        EventKind::MarkChatAsReadUpdate,
                        EventKind::DeleteChatUpdate,
                        EventKind::ClearChatUpdate,
                        EventKind::DeleteMessageForMeUpdate,
                        EventKind::Presence,
                        EventKind::PairingCode,
                        EventKind::FavoriteStickerUpdate,
                        EventKind::RemoveRecentStickerUpdate,
                        EventKind::UndecryptableMessage,
                        EventKind::StreamReplaced,
                        EventKind::OfflineSyncCompleted,
                        EventKind::Receipt,
                        EventKind::ChatPresence,
                        EventKind::IncomingCall,
                        EventKind::MissedCall,
                        EventKind::CallEndedElsewhere,
                        EventKind::LockChatUpdate,
                        EventKind::LabelEditUpdate,
                        EventKind::LabelAssociationUpdate,
                        EventKind::QuickReplyUpdate,
                        EventKind::NewsletterLiveUpdate,
                        EventKind::FavoritesUpdate,
                        EventKind::CallLogSync,
                        EventKind::CallLogHistory,
                        EventKind::GroupUpdate,
                        EventKind::PictureUpdate,
                        EventKind::UserAboutUpdate,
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
                                            .sound("phone-incoming-call")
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
                                Event::PinUpdate(pu) => {
                                    let chat_jid = canonical_jid(&client, &pu.jid).await;
                                    let pinned = pu.action.pinned.unwrap_or(false);
                                    if s.db.set_chat_pinned(&chat_jid, pinned).is_ok() {
                                        let _ = app.emit(
                                            "wa:sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::MuteUpdate(mu) => {
                                    let chat_jid = canonical_jid(&client, &mu.jid).await;
                                    let muted = mu.action.muted.unwrap_or(false);
                                    if s.db.set_chat_muted(&chat_jid, muted).is_ok() {
                                        let _ = app.emit(
                                            "wa:sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::StarUpdate(su) => {
                                    let chat_jid = canonical_jid(&client, &su.chat_jid).await;
                                    let starred = su.action.starred.unwrap_or(false);
                                    let _ = s.db.set_message_starred(
                                        &chat_jid,
                                        &su.message_id,
                                        starred,
                                        unix_now_secs(),
                                    );
                                    let _ = app.emit(
                                        "wa:star",
                                        StarEvent {
                                            account_id: s.account_id.clone(),
                                            chat_jid,
                                            msg_id: su.message_id.clone(),
                                            starred,
                                        },
                                    );
                                }
                                Event::MarkChatAsReadUpdate(ru) => {
                                    let chat_jid = canonical_jid(&client, &ru.jid).await;
                                    let unread = if ru.action.read.unwrap_or(false) { 0 } else { 1 };
                                    if s.db.set_chat_unread(&chat_jid, unread).is_ok() {
                                        let _ = app.emit(
                                            "wa:sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::DeleteChatUpdate(du) => {
                                    let chat_jid = canonical_jid(&client, &du.jid).await;
                                    if s.db.delete_chat(&chat_jid).is_ok() {
                                        let _ = app.emit(
                                            "wa:chat_removed",
                                            ChatRemovedEvent {
                                                account_id: s.account_id.clone(),
                                                chat_jid,
                                                cleared_only: false,
                                            },
                                        );
                                    }
                                }
                                Event::ClearChatUpdate(cu) => {
                                    let chat_jid = canonical_jid(&client, &cu.jid).await;
                                    if s.db.clear_chat_messages(&chat_jid, !cu.delete_starred).is_ok() {
                                        let _ = app.emit(
                                            "wa:chat_removed",
                                            ChatRemovedEvent {
                                                account_id: s.account_id.clone(),
                                                chat_jid,
                                                cleared_only: true,
                                            },
                                        );
                                    }
                                }
                                Event::DeleteMessageForMeUpdate(dm) => {
                                    let chat_jid = canonical_jid(&client, &dm.chat_jid).await;
                                    if s.db.delete_message_local(&chat_jid, &dm.message_id).is_ok() {
                                        let _ = app.emit(
                                            "wa:msg_deleted",
                                            MessageDeletedEvent {
                                                account_id: s.account_id.clone(),
                                                chat_jid,
                                                id: dm.message_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::Presence(pr) => {
                                    let jid = canonical_jid(&client, &pr.from).await;
                                    let online = matches!(pr.status, PresenceStatus::Available);
                                    let last_seen = pr.last_seen.map(|t| t.as_secs());
                                    let _ = app.emit(
                                        "wa:presence",
                                        PresenceEvent {
                                            account_id: s.account_id.clone(),
                                            jid,
                                            online,
                                            last_seen,
                                        },
                                    );
                                }
                                Event::PairingCode(pc) => {
                                    let _ = app.emit(
                                        "wa:pair_code",
                                        PairCodeEvent {
                                            account_id: s.account_id.clone(),
                                            code: pc.code.clone(),
                                        },
                                    );
                                }
                                Event::UndecryptableMessage(um) => {
                                    let chat_jid = canonical_jid(&client, &um.info.source.chat).await;
                                    let sender_jid = canonical_jid(&client, &um.info.source.sender).await;
                                    let item = MessageItem {
                                        id: um.info.id.to_string(),
                                        chat_jid: chat_jid.clone(),
                                        sender_jid: sender_jid.clone(),
                                        sender_name: s
                                            .db
                                            .resolve_contact_name(&sender_jid)
                                            .unwrap_or_else(|| short_jid(&sender_jid).to_string()),
                                        from_me: um.info.source.is_from_me,
                                        text: "🔒 Waiting for this message. Check your phone.".to_string(),
                                        ts: um.info.timestamp.as_secs(),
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
                                    if s.db.upsert_message_and_chat(&item, None, false).is_ok() {
                                        let _ = app.emit(
                                            "wa:message",
                                            AccountMessageEvent {
                                                account_id: s.account_id.clone(),
                                                message: item,
                                            },
                                        );
                                    }
                                }
                                Event::StreamReplaced(_) => {
                                    *s.status.write().await = "logged_out".to_string();
                                    let _ = app.emit(
                                        "wa:alert",
                                        BackendAlertEvent {
                                            account_id: s.account_id.clone(),
                                            kind: "stream_replaced".to_string(),
                                            message: "WhatsApp connection replaced by another session.".to_string(),
                                        },
                                    );
                                }
                                Event::OfflineSyncCompleted(_) => {
                                    let _ = app.emit(
                                        "wa:sync",
                                        AccountSyncEvent {
                                            account_id: s.account_id.clone(),
                                        },
                                    );
                                }
                                Event::LockChatUpdate(lu) => {
                                    let chat_jid = canonical_jid(&client, &lu.jid).await;
                                    let locked = lu.action.locked.unwrap_or(false);
                                    if s.db.set_chat_locked(&chat_jid, locked).is_ok() {
                                        let _ = app.emit(
                                            "wa:sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::LabelEditUpdate(leu) => {
                                    if leu.action.deleted.unwrap_or(false) {
                                        let _ = s.db.delete_label_local(&leu.label_id);
                                    } else if let Some(name) = leu.action.name.as_deref() {
                                        let _ = s.db.upsert_label(
                                            &leu.label_id,
                                            name,
                                            leu.action.color.unwrap_or(0),
                                        );
                                    }
                                    let _ = app.emit(
                                        "wa:business_sync",
                                        AccountSyncEvent {
                                            account_id: s.account_id.clone(),
                                        },
                                    );
                                }
                                Event::LabelAssociationUpdate(lau) => {
                                    let chat_jid = canonical_jid(&client, &lau.chat_jid).await;
                                    let _ = s.db.set_chat_label(
                                        &lau.label_id,
                                        &chat_jid,
                                        lau.action.labeled.unwrap_or(false),
                                    );
                                    let _ = app.emit(
                                        "wa:business_sync",
                                        AccountSyncEvent {
                                            account_id: s.account_id.clone(),
                                        },
                                    );
                                }
                                Event::QuickReplyUpdate(qru) => {
                                    if qru.action.deleted.unwrap_or(false) {
                                        let _ = s.db.delete_quick_reply_local(&qru.id);
                                    } else if let (Some(sc), Some(msg)) = (
                                        qru.action.shortcut.as_deref(),
                                        qru.action.message.as_deref(),
                                    ) {
                                        let _ = s.db.upsert_quick_reply(
                                            &qru.id,
                                            sc,
                                            msg,
                                            &qru.action.keywords,
                                            qru.action.count.unwrap_or(0),
                                        );
                                    }
                                    let _ = app.emit(
                                        "wa:business_sync",
                                        AccountSyncEvent {
                                            account_id: s.account_id.clone(),
                                        },
                                    );
                                }
                                Event::NewsletterLiveUpdate(nlu) => {
                                    let chat_jid = nlu.newsletter_jid.to_string();
                                    for m in &nlu.messages {
                                        let msg_id = format!("nl:{}", m.server_id);
                                        let mut rmap = HashMap::<String, String>::new();
                                        for (idx, r) in m.reactions.iter().enumerate() {
                                            rmap.insert(format!("ch_{idx}_{}", r.count), r.code.clone());
                                        }
                                        if let Ok(rjson) = serde_json::to_string(&rmap) {
                                            let _ = s.db.update_message_reactions_json(&chat_jid, &msg_id, &rjson);
                                            let _ = app.emit(
                                                "wa:reaction",
                                                ReactionEvent {
                                                    account_id: s.account_id.clone(),
                                                    chat_jid: chat_jid.clone(),
                                                    msg_id,
                                                    reactions_json: rjson,
                                                },
                                            );
                                        }
                                    }
                                    let _ = app.emit(
                                        "wa:sync",
                                        AccountSyncEvent {
                                            account_id: s.account_id.clone(),
                                        },
                                    );
                                }
                                Event::FavoritesUpdate(fu) => {
                                    let mut fav_jids = Vec::with_capacity(fu.action.favorites.len());
                                    for fav in &fu.action.favorites {
                                        if let Some(id_str) = fav.id.as_deref() {
                                            if let Ok(parsed) = id_str.parse::<Jid>() {
                                                fav_jids.push(canonical_jid(&client, &parsed).await);
                                            } else {
                                                fav_jids.push(id_str.to_string());
                                            }
                                        }
                                    }
                                    if s.db.set_favorites(&fav_jids).is_ok() {
                                        let _ = app.emit(
                                            "wa:sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    }
                                }
                                Event::CallLogSync(cls) => {
                                    let peer_jid = canonical_jid(&client, &cls.call_creator_jid).await;
                                    let peer_name = s
                                        .db
                                        .resolve_contact_name(&peer_jid)
                                        .unwrap_or_else(|| short_jid(&peer_jid).to_string());
                                    let ctype = call_result_to_string(cls.record.call_result, cls.from_me);
                                    let ts = cls
                                        .record
                                        .start_time
                                        .map(|t| t as i64)
                                        .unwrap_or_else(|| cls.timestamp.as_secs());
                                    let item = CallLogItem {
                                        id: cls.call_id.clone(),
                                        peer_jid,
                                        peer_name,
                                        call_type: ctype,
                                        is_video: cls.record.is_video.unwrap_or(false),
                                        ts,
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
                                Event::CallLogHistory(clh) => {
                                    if let Some(ref c_jid) = clh.call_creator_jid {
                                        let peer_jid = canonical_jid(&client, c_jid).await;
                                        let peer_name = s
                                            .db
                                            .resolve_contact_name(&peer_jid)
                                            .unwrap_or_else(|| short_jid(&peer_jid).to_string());
                                        let cid = clh
                                            .record
                                            .call_id
                                            .clone()
                                            .unwrap_or_else(|| format!("cl_{}", clh.record.start_time.unwrap_or(0)));
                                        let ctype = call_result_to_string(clh.record.call_result, clh.from_me.unwrap_or(false));
                                        let ts = clh
                                            .record
                                            .start_time
                                            .map(|t| t as i64)
                                            .or_else(|| clh.timestamp.map(|t| t.as_secs()))
                                            .unwrap_or_else(unix_now_secs);
                                        let item = CallLogItem {
                                            id: cid,
                                            peer_jid,
                                            peer_name,
                                            call_type: ctype,
                                            is_video: clh.record.is_video.unwrap_or(false),
                                            ts,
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
                                }
                                Event::GroupUpdate(_) | Event::UserAboutUpdate(_) => {
                                    let _ = app.emit(
                                        "wa:sync",
                                        AccountSyncEvent {
                                            account_id: s.account_id.clone(),
                                        },
                                    );
                                }
                                Event::PictureUpdate(pu) => {
                                    let jid_str = canonical_jid(&client, &pu.jid).await;
                                    if pu.removed {
                                        let _ = s.db.set_avatar_url(&jid_str, "");
                                    } else if let Ok(parsed) = jid_str.parse::<Jid>() {
                                        let c_bg = Arc::clone(&client);
                                        let db_bg = Arc::clone(&s.db);
                                        let app_bg = app.clone();
                                        let acc_bg = s.account_id.clone();
                                        tauri::async_runtime::spawn(async move {
                                            let target = if parsed.is_group() {
                                                ProfilePictureTarget::Group(&parsed)
                                            } else {
                                                ProfilePictureTarget::Contact(&parsed)
                                            };
                                            let req = ProfilePictureRequest::new(target, ProfilePictureType::Preview);
                                            if let Ok(outcome) = c_bg.pictures().lookup(req).await {
                                                if let Some(pic) = outcome.into_found() {
                                                    let _ = db_bg.set_avatar_url(&jid_str, &pic.url);
                                                    let _ = app_bg.emit("wa:sync", AccountSyncEvent { account_id: acc_bg });
                                                }
                                            }
                                        });
                                    }
                                }
                                Event::FavoriteStickerUpdate(fsu) => {
                                    let is_fav = fsu.action.is_favorite.unwrap_or(false);
                                    if !is_fav {
                                        let _ = s.db.upsert_synced_sticker(
                                            &fsu.filehash,
                                            false,
                                            fsu.action.mimetype.as_deref().unwrap_or("image/webp"),
                                            "",
                                            fsu.timestamp.as_secs(),
                                        );
                                        let _ = app.emit(
                                            "wa:sticker_sync",
                                            AccountSyncEvent {
                                                account_id: s.account_id.clone(),
                                            },
                                        );
                                    } else if let Some(dp) = fsu.action.direct_path.clone() {
                                        let s_bg = Arc::clone(&s);
                                        let app_bg = app.clone();
                                        let c_bg = Arc::clone(&client);
                                        let fhash = fsu.filehash.clone();
                                        let act = fsu.action.clone();
                                        let ts = fsu.timestamp.as_secs();
                                        tauri::async_runtime::spawn(async move {
                                            if let Some(mk) = act.media_key.as_deref() {
                                                let mime = act.mimetype.as_deref().unwrap_or("image/webp");
                                                if download_and_store_synced_sticker(
                                                    &c_bg,
                                                    &s_bg.db,
                                                    &fhash,
                                                    &dp,
                                                    mk,
                                                    act.file_enc_sha256.as_deref(),
                                                    act.file_length.unwrap_or(0),
                                                    mime,
                                                    true,
                                                    ts,
                                                )
                                                .await
                                                {
                                                    let _ = app_bg.emit("wa:sticker_sync", AccountSyncEvent { account_id: s_bg.account_id.clone() });
                                                }
                                            }
                                        });
                                    }
                                }
                                Event::RemoveRecentStickerUpdate(rsu) => {
                                    let _ = s.db.remove_synced_sticker(&rsu.filehash);
                                    let _ = app.emit(
                                        "wa:sticker_sync",
                                        AccountSyncEvent {
                                            account_id: s.account_id.clone(),
                                        },
                                    );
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

                                                let (sender_jid, sender_name, from_me) = if jid == "status@broadcast" {
                                                    resolve_history_status_sender(
                                                        &client,
                                                        &s.db,
                                                        web_msg,
                                                        key,
                                                    )
                                                    .await
                                                } else {
                                                    let from_me = key.from_me.unwrap_or(false);
                                                    let sender_jid = key
                                                        .participant
                                                        .as_deref()
                                                        .filter(|p| !p.trim().is_empty())
                                                        .or_else(|| {
                                                            web_msg
                                                                .participant
                                                                .as_deref()
                                                                .filter(|p| !p.trim().is_empty())
                                                        })
                                                        .map(str::to_string)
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
                                                    (sender_jid, sender_name, from_me)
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
                                                locked: false,
                                                is_favorite: false,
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
                                                let (sender_jid, sender_name, from_me) =
                                                    resolve_history_status_sender(
                                                        &client,
                                                        &s.db,
                                                        web_msg,
                                                        key,
                                                    )
                                                    .await;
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
                                                    locked: false,
                                                    is_favorite: false,
                                                };
                                                batch.push((status_chat, status_msgs));
                                            }
                                        }

                                        if !history.recent_stickers.is_empty() {
                                            let stickers = history.recent_stickers.clone();
                                            let s_bg = Arc::clone(&s);
                                            let app_bg = app.clone();
                                            let c_bg = Arc::clone(&client);
                                            tauri::async_runtime::spawn(async move {
                                                let mut saved_any = false;
                                                for stk in stickers.into_iter().take(24) {
                                                    let (Some(dp), Some(mk), Some(fsha)) = (
                                                        stk.direct_path.as_deref(),
                                                        stk.media_key.as_deref(),
                                                        stk.file_sha256.as_deref(),
                                                    ) else {
                                                        continue;
                                                    };
                                                    let fhash = base64::engine::general_purpose::STANDARD.encode(fsha);
                                                    let mime = stk.mimetype.as_deref().unwrap_or("image/webp");
                                                    let ts = stk.last_sticker_sent_ts.unwrap_or(0);
                                                    if download_and_store_synced_sticker(
                                                        &c_bg,
                                                        &s_bg.db,
                                                        &fhash,
                                                        dp,
                                                        mk,
                                                        stk.file_enc_sha256.as_deref(),
                                                        stk.file_length.unwrap_or(0),
                                                        mime,
                                                        false,
                                                        ts,
                                                    )
                                                    .await
                                                    {
                                                        saved_any = true;
                                                    }
                                                }
                                                if saved_any {
                                                    let _ = app_bg.emit(
                                                        "wa:sticker_sync",
                                                        AccountSyncEvent {
                                                            account_id: s_bg.account_id.clone(),
                                                        },
                                                    );
                                                }
                                            });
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
                                                let lock_bg = Arc::clone(&s.bg_sync_lock);
                                                tauri::async_runtime::spawn(async move {
                                                    sync_metadata_in_background(
                                                        client_bg, db_bg, app_bg, acc_bg, lock_bg,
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
                    *state.pre_client.write().await = Some(bot.client());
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

fn is_view_once_message(raw: &wa::Message) -> bool {
    raw.view_once_message.is_set()
        || raw.view_once_message_v2.is_set()
        || raw.view_once_message_v2_extension.is_set()
        || raw
            .ephemeral_message
            .as_option()
            .and_then(|e| e.message.as_option())
            .is_some_and(is_view_once_message)
}

fn extract_message_details(raw_msg: &wa::Message) -> Option<ExtractedMessage> {
    let view_once = is_view_once_message(raw_msg);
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
        let vo = if view_once { "👁️ View Once · " } else { "" };
        let text = if cap.is_empty() {
            format!("{vo}[Image]")
        } else {
            format!("{vo}[Image] {cap}")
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
        let is_gif = vid.gif_playback.unwrap_or(false);
        let vo = if view_once && !is_gif { "👁️ View Once · " } else { "" };
        let label = if is_gif { "[GIF]" } else { "[Video]" };
        let cap = vid.caption.as_deref().unwrap_or("").trim();
        let text = if cap.is_empty() {
            format!("{vo}{label}")
        } else {
            format!("{vo}{label} {cap}")
        };
        return Some(ExtractedMessage {
            text,
            msg_type: if is_gif { "gif" } else { "video" }.to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: vid.mimetype.clone(),
            media_proto: raw_msg.try_encode_to_vec().ok(),
        });
    }

    if let Some(aud) = msg.audio_message.as_option() {
        let vo = if view_once { "👁️ View Once · " } else { "" };
        return Some(ExtractedMessage {
            text: if aud.ptt.unwrap_or(false) {
                format!("{vo}[Voice Note]")
            } else {
                format!("{vo}[Audio]")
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
        let name = loc.name.as_deref().unwrap_or("Location").trim();
        let text = match (loc.degrees_latitude, loc.degrees_longitude) {
            (Some(lat), Some(lng)) => format!("[Location: {name} ({lat:.5}, {lng:.5})]"),
            _ => format!("[Location: {name}]"),
        };
        return Some(ExtractedMessage {
            text,
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(loc) = msg.live_location_message.as_option() {
        let cap = loc.caption.as_deref().unwrap_or("Live Location").trim();
        let label = if cap.is_empty() { "Live Location" } else { cap };
        let text = match (loc.degrees_latitude, loc.degrees_longitude) {
            (Some(lat), Some(lng)) => format!("[Location: {label} ({lat:.5}, {lng:.5})]"),
            _ => format!("[Location: {label}]"),
        };
        return Some(ExtractedMessage {
            text,
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(ca) = msg.contacts_array_message.as_option() {
        let title = ca.display_name.as_deref().unwrap_or("Contacts");
        let count = ca.contacts.len();
        let first_phone = ca.contacts.first().and_then(|c| {
            c.vcard.as_deref().and_then(|v| {
                v.lines()
                    .find(|l| l.starts_with("TEL"))
                    .and_then(|l| l.split(':').nth(1))
                    .map(|p| p.trim().to_string())
            })
        });
        let text = match first_phone {
            Some(p) => format!("[Contact: {title} ({count}) | {p}]"),
            None => format!("[Contact: {title} ({count})]"),
        };
        return Some(ExtractedMessage {
            text,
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
        let phone = c
            .vcard
            .as_deref()
            .and_then(|v| {
                v.lines()
                    .find(|l| l.starts_with("TEL"))
                    .and_then(|l| l.split(':').nth(1))
                    .map(|p| p.trim().to_string())
            })
            .filter(|p| !p.is_empty());
        let text = match phone {
            Some(p) => format!("[Contact: {name} | {p}]"),
            None => format!("[Contact: {name}]"),
        };
        return Some(ExtractedMessage {
            text,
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
        let opts_json = serde_json::json!({
            "options": opts,
            "votes": HashMap::<String, Vec<String>>::new(),
        })
        .to_string();
        return Some(ExtractedMessage {
            text: format!("[Poll] {name}"),
            msg_type: "poll".to_string(),
            poll_options_json: Some(opts_json),
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: Some("application/x-poll".to_string()),
            media_proto: raw_msg.try_encode_to_vec().ok(),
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
            msg_type: "ptv".to_string(),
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

    if let Some(prod) = msg.product_message.as_option() {
        let snap = prod.product.as_option();
        let title = snap
            .and_then(|s| s.title.as_deref())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| prod.body.as_deref())
            .unwrap_or("Product");
        let price_display = snap
            .and_then(|s| {
                s.sale_price_amount1000
                    .or(s.price_amount1000)
                    .map(|amt| format_amount_1000(amt, s.currency_code.as_deref()))
            })
            .unwrap_or_default();
        let owner = prod.business_owner_jid.as_deref().unwrap_or("");
        let url = snap.and_then(|s| s.url.as_deref()).unwrap_or("");
        return Some(ExtractedMessage {
            text: format!("[Product: {title} | {price_display} | {owner} | {url}]"),
            msg_type: "text".to_string(),
            poll_options_json: None,
            quoted_id,
            quoted_sender,
            quoted_text,
            media_mime: None,
            media_proto: None,
        });
    }

    if let Some(ord) = msg.order_message.as_option() {
        let oid = ord.order_id.as_deref().unwrap_or("");
        let tok = ord.token.as_deref().unwrap_or("");
        let seller = ord.seller_jid.as_deref().unwrap_or("");
        let items = ord.item_count.unwrap_or(1);
        let total = ord
            .total_amount1000
            .map(|amt| format_amount_1000(amt, ord.total_currency_code.as_deref()))
            .unwrap_or_default();
        let title = ord.order_title.as_deref().unwrap_or("Order");
        return Some(ExtractedMessage {
            text: format!("[Order: {oid} | {tok} | {seller} | {title} ({items} items) {total}]"),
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

fn is_own_user_jid(jid_str: &str, own_pn_user: Option<&str>, own_lid_user: Option<&str>) -> bool {
    if jid_str == "me" {
        return true;
    }
    let Ok(j) = jid_str.parse::<Jid>() else {
        return false;
    };
    let srv = j.server.as_str();
    if let Some(pn_u) = own_pn_user {
        if (srv == "s.whatsapp.net" || srv == "c.us") && j.user == pn_u {
            return true;
        }
    }
    if let Some(lid_u) = own_lid_user {
        if srv == "lid" && j.user == lid_u {
            return true;
        }
    }
    false
}

async fn resolve_history_status_sender(
    client: &Client,
    db: &AppDb,
    web_msg: &wa::WebMessageInfo,
    key: &wa::MessageKey,
) -> (String, String, bool) {
    let own_pn = client.pn().map(|j| j.user.to_string());
    let own_lid = client.lid().map(|j| j.user.to_string());
    let own_push = client.push_name();

    let candidate = key
        .participant
        .as_deref()
        .filter(|s| !s.trim().is_empty() && !s.eq_ignore_ascii_case("status@broadcast"))
        .or_else(|| {
            web_msg
                .participant
                .as_deref()
                .filter(|s| !s.trim().is_empty() && !s.eq_ignore_ascii_case("status@broadcast"))
        })
        .or_else(|| {
            key.remote_jid
                .as_deref()
                .filter(|s| !s.trim().is_empty() && !s.eq_ignore_ascii_case("status@broadcast"))
        });

    let canonical_participant = match candidate {
        Some(raw) => match raw.parse::<Jid>() {
            Ok(parsed) => Some(canonical_jid(client, &parsed).await),
            Err(_) => Some(raw.to_string()),
        },
        None => None,
    };

    let push_name = web_msg.push_name.as_deref().map(str::trim).unwrap_or("");

    let is_from_me = if let Some(ref p) = canonical_participant {
        is_own_user_jid(p, own_pn.as_deref(), own_lid.as_deref())
    } else {
        let key_me = key.from_me.unwrap_or(false);
        if key_me && !push_name.is_empty() && !own_push.trim().is_empty() && push_name != own_push.trim() {
            false
        } else {
            key_me
        }
    };

    if is_from_me {
        return ("me".to_string(), "You".to_string(), true);
    }

    let sender_jid = canonical_participant.unwrap_or_else(|| {
        if !push_name.is_empty() {
            format!("status-name:{}", push_name)
        } else if let Some(id) = key.id.as_deref() {
            format!("status-id:{id}")
        } else {
            "status-unknown".to_string()
        }
    });

    let sender_name = if let Some(saved) = db.resolve_contact_name(&sender_jid) {
        saved
    } else if !push_name.is_empty() {
        push_name.to_string()
    } else {
        short_jid(&sender_jid).to_string()
    };

    (sender_jid, sender_name, false)
}

fn format_amount_1000(amount_1000: i64, currency: Option<&str>) -> String {
    let major = (amount_1000 as f64) / 1000.0;
    let cur = currency.unwrap_or("");
    if (major.fract()).abs() < 0.005 {
        format!("{cur} {:.0}", major).trim().to_string()
    } else {
        format!("{cur} {major:.2}").trim().to_string()
    }
}

fn map_catalog_product(p: whatsapp_rust::Product) -> CatalogProductItem {
    let price_display = match p.price {
        Some(pr) => format_amount_1000(pr.amount_1000, pr.currency.as_deref()),
        None => String::new(),
    };
    let sale_price_display = match p.sale_price {
        Some(sp) => format_amount_1000(sp.price.amount_1000, sp.price.currency.as_deref()),
        None => String::new(),
    };
    let image_url = p
        .images
        .first()
        .and_then(|im| im.request_image_url.clone().or_else(|| im.original_image_url.clone()));
    CatalogProductItem {
        id: p.id,
        name: p.name.unwrap_or_else(|| "Product".to_string()),
        description: p.description.unwrap_or_default(),
        price_display,
        sale_price_display,
        retailer_id: p.retailer_id.unwrap_or_default(),
        url: p.url.or(p.shimmed_url),
        image_url,
        availability: p
            .availability
            .map(|a| format!("{a:?}"))
            .unwrap_or_else(|| "InStock".to_string()),
    }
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
    bg_lock: Arc<tokio::sync::Mutex<()>>,
) {
    let Ok(_guard) = bg_lock.try_lock() else {
        return;
    };
    let mut changed = false;

    let own_pn_u = client.pn().map(|j| j.user.to_string());
    let own_lid_u = client.lid().map(|j| j.user.to_string());
    if own_pn_u.is_some() || own_lid_u.is_some() {
        if let Ok(fixed) = db.repair_status_ownership(own_pn_u.as_deref(), own_lid_u.as_deref()) {
            if fixed > 0 {
                changed = true;
            }
        }
    }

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

    if let Ok(need_avatars) = db.list_chats_needing_avatars(50) {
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

    if db.list_synced_stickers(1).map(|v| v.is_empty()).unwrap_or(false) {
        let _ = client
            .resync_app_state(
                [WAPatchName::RegularLow, WAPatchName::RegularHigh, WAPatchName::Regular],
                AppStateResyncMode::Snapshot,
            )
            .await;
        if harvest_stickers_from_history(&client, &db, &app, &account_id).await > 0 {
            changed = true;
        }
    }

    if changed {
        let _ = app.emit("wa:sync", AccountSyncEvent { account_id });
    }
}

fn wrap_view_once(inner: wa::Message) -> wa::Message {
    let mut fp = wa::message::FutureProofMessage::default();
    fp.message = whatsapp_rust::protobuf::MessageField::some(inner);
    let mut outer = wa::Message::default();
    outer.view_once_message_v2 = whatsapp_rust::protobuf::MessageField::some(fp);
    outer
}

fn call_result_to_string(result: Option<wa::call_log_record::CallResult>, from_me: bool) -> String {
    match result {
        Some(wa::call_log_record::CallResult::MISSED) => "missed".to_string(),
        Some(wa::call_log_record::CallResult::ACCEPTEDELSEWHERE) => "acceptedelsewhere".to_string(),
        Some(wa::call_log_record::CallResult::REJECTED) => "rejectedelsewhere".to_string(),
        _ if from_me => "outgoing".to_string(),
        _ => "incoming".to_string(),
    }
}

fn decode_sticker_sha256(hash_str: &str) -> Option<Vec<u8>> {
    use base64::engine::general_purpose::{STANDARD, STANDARD_NO_PAD, URL_SAFE, URL_SAFE_NO_PAD};
    let s = hash_str.trim();
    if let Ok(b) = STANDARD.decode(s) {
        if b.len() == 32 {
            return Some(b);
        }
    }
    if let Ok(b) = STANDARD_NO_PAD.decode(s) {
        if b.len() == 32 {
            return Some(b);
        }
    }
    if let Ok(b) = URL_SAFE.decode(s) {
        if b.len() == 32 {
            return Some(b);
        }
    }
    if let Ok(b) = URL_SAFE_NO_PAD.decode(s) {
        if b.len() == 32 {
            return Some(b);
        }
    }
    if s.len() == 64 && s.bytes().all(|c| c.is_ascii_hexdigit()) {
        let bytes: Option<Vec<u8>> = (0..32)
            .map(|i| u8::from_str_radix(&s[i * 2..i * 2 + 2], 16).ok())
            .collect();
        return bytes;
    }
    None
}

async fn download_and_store_synced_sticker(
    client: &Client,
    db: &AppDb,
    fhash: &str,
    dp: &str,
    mk: &[u8],
    esha_opt: Option<&[u8]>,
    flen: u64,
    mime: &str,
    is_favorite: bool,
    ts: i64,
) -> bool {
    let Some(fsha) = decode_sticker_sha256(fhash) else {
        return false;
    };
    let mut bytes_opt = None;
    if let (Some(esha), len) = (esha_opt, flen) {
        if len > 0 {
            if let Ok(p) = DownloadParams::encrypted(dp, mk, &fsha, esha, len, MediaType::Sticker) {
                if let Ok(b) = client.download(&p, DownloadLimits::default()).await {
                    bytes_opt = Some(b);
                }
            }
        }
    }
    if bytes_opt.is_none() {
        if let Ok(p) = DownloadParams::reupload(dp, mk, &fsha, flen, MediaType::Sticker) {
            if let Ok(b) = client.download(&p, DownloadLimits::default()).await {
                bytes_opt = Some(b);
            }
        }
    }
    let Some(bytes) = bytes_opt else {
        return false;
    };
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    let data_url = format!("data:{mime};base64,{b64}");
    db.upsert_synced_sticker(fhash, is_favorite, mime, &data_url, ts)
        .is_ok()
}

async fn store_sticker_message(
    client: &Client,
    db: &AppDb,
    stk: &wa::message::StickerMessage,
    ts: i64,
) -> bool {
    let fhash = stk
        .file_sha256
        .as_deref()
        .map(|s| base64::engine::general_purpose::STANDARD.encode(s))
        .unwrap_or_default();
    if fhash.is_empty() || db.has_synced_sticker(&fhash) {
        return false;
    }
    let Ok(bytes) = client.download(stk, DownloadLimits::default()).await else {
        return false;
    };
    let mime = stk.mimetype.as_deref().unwrap_or("image/webp");
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    let data_url = format!("data:{mime};base64,{b64}");
    db.upsert_synced_sticker(&fhash, false, mime, &data_url, ts)
        .is_ok()
}

async fn harvest_stickers_from_history(
    client: &Client,
    db: &AppDb,
    app: &AppHandle,
    account_id: &str,
) -> usize {
    let Ok(rows) = db.list_sticker_message_protos(32) else {
        return 0;
    };
    let mut saved = 0usize;
    for (_chat_jid, _id, ts, proto_bytes) in rows {
        let Ok(raw) = wa::Message::decode_from_slice(&proto_bytes) else {
            continue;
        };
        if let Some(stk) = raw.get_base_message().sticker_message.as_option() {
            if store_sticker_message(client, db, stk, ts).await {
                saved += 1;
            }
        }
    }
    if saved > 0 {
        let _ = app.emit(
            "wa:sticker_sync",
            AccountSyncEvent {
                account_id: account_id.to_string(),
            },
        );
    }
    saved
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

fn parse_poll_options_state(raw: &str) -> (Vec<String>, HashMap<String, Vec<String>>) {
    if let Ok(arr) = serde_json::from_str::<Vec<String>>(raw) {
        return (arr, HashMap::new());
    }
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(raw) {
        let opts = val
            .get("options")
            .and_then(|v| serde_json::from_value::<Vec<String>>(v.clone()).ok())
            .unwrap_or_default();
        let votes = val
            .get("votes")
            .and_then(|v| serde_json::from_value::<HashMap<String, Vec<String>>>(v.clone()).ok())
            .unwrap_or_default();
        return (opts, votes);
    }
    (Vec::new(), HashMap::new())
}

fn match_poll_hashes(raw: &str, selected_hashes: &[Vec<u8>]) -> Vec<String> {
    let (opts, _) = parse_poll_options_state(raw);
    opts.into_iter()
        .filter(|name| {
            let h = whatsapp_rust::wacore::poll::compute_option_hash(name);
            selected_hashes.iter().any(|cand| cand.as_slice() == h.as_slice())
        })
        .collect()
}

fn update_poll_votes_json(raw: &str, actor: &str, selected_options: &[String]) -> String {
    let (opts, mut votes) = parse_poll_options_state(raw);
    for voters in votes.values_mut() {
        voters.retain(|v| v != actor);
    }
    for opt in selected_options {
        let entry = votes.entry(opt.clone()).or_default();
        if !entry.iter().any(|v| v == actor) {
            entry.push(actor.to_string());
        }
    }
    serde_json::json!({
        "options": opts,
        "votes": votes,
    })
    .to_string()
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

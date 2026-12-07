use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::Mutex;

use anyhow::Context;
use rusqlite::{params, Connection};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct ChatSummary {
    pub jid: String,
    pub name: String,
    pub last_message: String,
    pub last_ts: i64,
    pub unread_count: i64,
    pub avatar_url: Option<String>,
    pub pinned: bool,
    pub muted: bool,
    pub archived: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct MessageItem {
    pub id: String,
    pub chat_jid: String,
    pub sender_jid: String,
    pub sender_name: String,
    pub from_me: bool,
    pub text: String,
    pub ts: i64,
    pub msg_type: String,
    pub edited: bool,
    pub receipt_status: i64,
    pub reactions_json: String,
    pub poll_options_json: Option<String>,
    pub quoted_id: Option<String>,
    pub quoted_sender: Option<String>,
    pub quoted_text: Option<String>,
    pub media_mime: Option<String>,
    #[serde(skip_serializing)]
    pub media_proto: Option<Vec<u8>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SearchHit {
    pub id: String,
    pub chat_jid: String,
    pub chat_name: String,
    pub sender_name: String,
    pub text: String,
    pub ts: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ContactItem {
    pub jid: String,
    pub name: String,
    pub is_saved: bool,
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CallLogItem {
    pub id: String,
    pub peer_jid: String,
    pub peer_name: String,
    pub call_type: String,
    pub is_video: bool,
    pub ts: i64,
    pub avatar_url: Option<String>,
}

pub struct AppDb {
    conn: Mutex<Connection>,
}

impl AppDb {
    pub fn open(path: &Path) -> anyhow::Result<Self> {
        let conn = Connection::open(path).context("failed to open app SQLite db")?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;
            CREATE TABLE IF NOT EXISTS contacts (
                jid TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                is_saved INTEGER NOT NULL DEFAULT 0,
                avatar_url TEXT
            );
            CREATE TABLE IF NOT EXISTS chats (
                jid TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                last_message TEXT NOT NULL DEFAULT '',
                last_ts INTEGER NOT NULL DEFAULT 0,
                unread_count INTEGER NOT NULL DEFAULT 0,
                pinned INTEGER NOT NULL DEFAULT 0,
                muted INTEGER NOT NULL DEFAULT 0,
                archived INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS messages (
                id TEXT NOT NULL,
                chat_jid TEXT NOT NULL,
                sender_jid TEXT NOT NULL,
                sender_name TEXT NOT NULL,
                from_me INTEGER NOT NULL,
                text TEXT NOT NULL,
                ts INTEGER NOT NULL,
                msg_type TEXT NOT NULL DEFAULT 'text',
                edited INTEGER NOT NULL DEFAULT 0,
                receipt_status INTEGER NOT NULL DEFAULT 0,
                reactions TEXT NOT NULL DEFAULT '{}',
                poll_options TEXT,
                quoted_id TEXT,
                quoted_sender TEXT,
                quoted_text TEXT,
                media_mime TEXT,
                media_proto BLOB,
                PRIMARY KEY (chat_jid, id)
            );
            CREATE INDEX IF NOT EXISTS idx_messages_chat_ts
                ON messages (chat_jid, ts DESC);
            CREATE TABLE IF NOT EXISTS call_logs (
                id TEXT PRIMARY KEY,
                peer_jid TEXT NOT NULL,
                peer_name TEXT NOT NULL,
                call_type TEXT NOT NULL,
                is_video INTEGER NOT NULL DEFAULT 0,
                ts INTEGER NOT NULL
            );
            CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
                chat_jid UNINDEXED,
                id UNINDEXED,
                text
            );
            ",
        )
        .context("failed to initialize app SQLite schema")?;

        migrate_messages_columns(&conn)?;
        migrate_contacts_columns(&conn)?;
        migrate_chats_columns(&conn)?;

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn upsert_contact(&self, jid: &str, name: &str, is_saved: bool) -> anyhow::Result<()> {
        let trimmed = name.trim();
        if jid.is_empty() || trimmed.is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        let saved_flag = if is_saved { 1 } else { 0 };
        conn.execute(
            "
            INSERT INTO contacts (jid, name, is_saved)
            VALUES (?1, ?2, ?3)
            ON CONFLICT(jid) DO UPDATE SET
                name = CASE
                    WHEN excluded.is_saved >= contacts.is_saved THEN excluded.name
                    ELSE contacts.name
                END,
                is_saved = MAX(contacts.is_saved, excluded.is_saved)
            ",
            params![jid, trimmed, saved_flag],
        )?;

        if is_saved {
            conn.execute(
                "UPDATE chats SET name = ?2 WHERE jid = ?1",
                params![jid, trimmed],
            )?;
        } else {
            conn.execute(
                "
                UPDATE chats SET name = ?2
                WHERE jid = ?1
                  AND (name = '' OR name = jid OR substr(jid, 1, length(name)) = name)
                ",
                params![jid, trimmed],
            )?;
        }
        Ok(())
    }

    pub fn set_avatar_url(&self, jid: &str, url: &str) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let fallback_name = short_jid(jid);
        conn.execute(
            "
            INSERT INTO contacts (jid, name, is_saved, avatar_url)
            VALUES (?1, ?2, 0, ?3)
            ON CONFLICT(jid) DO UPDATE SET avatar_url = excluded.avatar_url
            ",
            params![jid, fallback_name, url],
        )?;
        Ok(())
    }

    pub fn list_chats_needing_avatars(&self, limit: u32) -> anyhow::Result<Vec<String>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "
            SELECT c.jid FROM chats c
            LEFT JOIN contacts ct ON ct.jid = c.jid
            WHERE ct.avatar_url IS NULL
            ORDER BY c.last_ts DESC
            LIMIT ?1
            ",
        )?;
        let rows = stmt.query_map(params![limit], |r| r.get::<_, String>(0))?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn list_unnamed_dm_jids(&self, limit: u32) -> anyhow::Result<Vec<String>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "
            SELECT jid FROM chats
            WHERE jid NOT LIKE '%@g.us'
              AND (name = '' OR name = jid OR substr(jid, 1, length(name)) = name)
            ORDER BY last_ts DESC
            LIMIT ?1
            ",
        )?;
        let rows = stmt.query_map(params![limit], |r| r.get::<_, String>(0))?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn resolve_contact_name(&self, jid: &str) -> Option<String> {
        let conn = self.conn.lock().ok()?;
        conn.query_row(
            "SELECT name FROM contacts WHERE jid = ?1",
            params![jid],
            |r| r.get::<_, String>(0),
        )
        .ok()
    }

    pub fn list_contacts(&self, query: Option<&str>) -> anyhow::Result<Vec<ContactItem>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let pattern = query
            .map(str::trim)
            .filter(|q| !q.is_empty())
            .map(|q| format!("%{q}%"));

        let mut out = Vec::new();
        if let Some(pat) = pattern {
            let mut stmt = conn.prepare(
                "
                SELECT jid, name, is_saved, avatar_url
                FROM contacts
                WHERE jid NOT LIKE '%@g.us' AND (name LIKE ?1 OR jid LIKE ?1)
                ORDER BY is_saved DESC, name COLLATE NOCASE ASC
                LIMIT 300
                ",
            )?;
            let rows = stmt.query_map(params![pat], map_contact_row)?;
            for r in rows {
                out.push(r?);
            }
        } else {
            let mut stmt = conn.prepare(
                "
                SELECT jid, name, is_saved, avatar_url
                FROM contacts
                WHERE jid NOT LIKE '%@g.us'
                ORDER BY is_saved DESC, name COLLATE NOCASE ASC
                LIMIT 300
                ",
            )?;
            let rows = stmt.query_map([], map_contact_row)?;
            for r in rows {
                out.push(r?);
            }
        }
        Ok(out)
    }

    pub fn upsert_message_and_chat(
        &self,
        msg: &MessageItem,
        chat_name: Option<&str>,
        increment_unread: bool,
    ) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let saved_name: Option<String> = conn
            .query_row(
                "SELECT name FROM contacts WHERE jid = ?1",
                params![msg.chat_jid],
                |r| r.get(0),
            )
            .ok();

        let display_name = saved_name
            .as_deref()
            .or(chat_name)
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| short_jid(&msg.chat_jid));

        let inserted = conn.execute(
            "
            INSERT OR IGNORE INTO messages (
                id, chat_jid, sender_jid, sender_name, from_me, text, ts,
                msg_type, edited, receipt_status, reactions, poll_options,
                quoted_id, quoted_sender, quoted_text, media_mime, media_proto
            )
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
            ",
            params![
                msg.id,
                msg.chat_jid,
                msg.sender_jid,
                msg.sender_name,
                if msg.from_me { 1 } else { 0 },
                msg.text,
                msg.ts,
                msg.msg_type,
                if msg.edited { 1 } else { 0 },
                msg.receipt_status,
                msg.reactions_json,
                msg.poll_options_json,
                msg.quoted_id,
                msg.quoted_sender,
                msg.quoted_text,
                msg.media_mime,
                msg.media_proto,
            ],
        )?;

        if inserted > 0 && !msg.text.trim().is_empty() {
            let _ = conn.execute(
                "INSERT INTO messages_fts (chat_jid, id, text) VALUES (?1, ?2, ?3)",
                params![msg.chat_jid, msg.id, msg.text],
            );
        }

        let unread_delta = if increment_unread { 1 } else { 0 };
        conn.execute(
            "
            INSERT INTO chats (jid, name, last_message, last_ts, unread_count)
            VALUES (?1, ?2, ?3, ?4, ?5)
            ON CONFLICT(jid) DO UPDATE SET
                name = CASE
                    WHEN excluded.name != '' AND (chats.name = '' OR chats.name = chats.jid OR substr(chats.jid, 1, length(chats.name)) = chats.name)
                    THEN excluded.name
                    ELSE chats.name
                END,
                last_message = CASE
                    WHEN excluded.last_ts >= chats.last_ts THEN excluded.last_message
                    ELSE chats.last_message
                END,
                last_ts = MAX(chats.last_ts, excluded.last_ts),
                unread_count = chats.unread_count + ?5
            ",
            params![msg.chat_jid, display_name, msg.text, msg.ts, unread_delta],
        )?;

        Ok(())
    }

    pub fn bulk_sync_conversations(
        &self,
        entries: Vec<(ChatSummary, Vec<MessageItem>)>,
    ) -> anyhow::Result<()> {
        let mut conn = self.conn.lock().expect("db mutex poisoned");
        let tx = conn.transaction()?;

        {
            let mut msg_stmt = tx.prepare(
                "
                INSERT OR IGNORE INTO messages (
                    id, chat_jid, sender_jid, sender_name, from_me, text, ts,
                    msg_type, edited, receipt_status, reactions, poll_options,
                    quoted_id, quoted_sender, quoted_text, media_mime, media_proto
                )
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
                ",
            )?;
            let mut fts_stmt = tx.prepare(
                "INSERT INTO messages_fts (chat_jid, id, text) VALUES (?1, ?2, ?3)",
            )?;
            let mut chat_stmt = tx.prepare(
                "
                INSERT INTO chats (jid, name, last_message, last_ts, unread_count, archived)
                VALUES (?1, COALESCE((SELECT name FROM contacts WHERE jid = ?1), ?2), ?3, ?4, ?5, ?6)
                ON CONFLICT(jid) DO UPDATE SET
                    name = CASE
                        WHEN excluded.name != '' AND (chats.name = '' OR chats.name = chats.jid OR substr(chats.jid, 1, length(chats.name)) = chats.name)
                        THEN excluded.name
                        ELSE chats.name
                    END,
                    last_message = CASE
                        WHEN excluded.last_ts >= chats.last_ts AND excluded.last_message != '' THEN excluded.last_message
                        ELSE chats.last_message
                    END,
                    last_ts = MAX(chats.last_ts, excluded.last_ts),
                    archived = excluded.archived
                ",
            )?;

            for (chat, msgs) in entries {
                for m in &msgs {
                    let changed = msg_stmt.execute(params![
                        m.id,
                        m.chat_jid,
                        m.sender_jid,
                        m.sender_name,
                        if m.from_me { 1 } else { 0 },
                        m.text,
                        m.ts,
                        m.msg_type,
                        if m.edited { 1 } else { 0 },
                        m.receipt_status,
                        m.reactions_json,
                        m.poll_options_json,
                        m.quoted_id,
                        m.quoted_sender,
                        m.quoted_text,
                        m.media_mime,
                        m.media_proto,
                    ])?;
                    if changed > 0 && !m.text.trim().is_empty() {
                        let _ = fts_stmt.execute(params![m.chat_jid, m.id, m.text]);
                    }
                }
                chat_stmt.execute(params![
                    chat.jid,
                    chat.name,
                    chat.last_message,
                    chat.last_ts,
                    chat.unread_count,
                    if chat.archived { 1 } else { 0 }
                ])?;
            }
        }

        tx.commit()?;
        Ok(())
    }

    pub fn update_message_text(
        &self,
        chat_jid: &str,
        msg_id: &str,
        new_text: &str,
        mark_edited: bool,
        new_msg_type: Option<&str>,
    ) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let edited_flag = if mark_edited { 1 } else { 0 };
        if let Some(mt) = new_msg_type {
            conn.execute(
                "UPDATE messages SET text = ?3, edited = ?4, msg_type = ?5 WHERE chat_jid = ?1 AND id = ?2",
                params![chat_jid, msg_id, new_text, edited_flag, mt],
            )?;
        } else {
            conn.execute(
                "UPDATE messages SET text = ?3, edited = ?4 WHERE chat_jid = ?1 AND id = ?2",
                params![chat_jid, msg_id, new_text, edited_flag],
            )?;
        }
        let _ = conn.execute(
            "DELETE FROM messages_fts WHERE chat_jid = ?1 AND id = ?2",
            params![chat_jid, msg_id],
        );
        let _ = conn.execute(
            "INSERT INTO messages_fts (chat_jid, id, text) VALUES (?1, ?2, ?3)",
            params![chat_jid, msg_id, new_text],
        );
        Ok(())
    }

    pub fn update_receipt_status(
        &self,
        chat_jid: &str,
        msg_ids: &[String],
        status: i64,
    ) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "UPDATE messages SET receipt_status = MAX(receipt_status, ?3) WHERE chat_jid = ?1 AND id = ?2",
        )?;
        for id in msg_ids {
            stmt.execute(params![chat_jid, id, status])?;
        }
        Ok(())
    }

    pub fn upsert_reaction(
        &self,
        chat_jid: &str,
        msg_id: &str,
        sender_jid: &str,
        emoji: &str,
    ) -> anyhow::Result<Option<String>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let raw: Option<String> = conn
            .query_row(
                "SELECT reactions FROM messages WHERE chat_jid = ?1 AND id = ?2",
                params![chat_jid, msg_id],
                |r| r.get(0),
            )
            .ok();
        let Some(existing) = raw else {
            return Ok(None);
        };
        let mut map: HashMap<String, String> =
            serde_json::from_str(&existing).unwrap_or_default();
        if emoji.is_empty() {
            map.remove(sender_jid);
        } else {
            map.insert(sender_jid.to_string(), emoji.to_string());
        }
        let updated = serde_json::to_string(&map)?;
        conn.execute(
            "UPDATE messages SET reactions = ?3 WHERE chat_jid = ?1 AND id = ?2",
            params![chat_jid, msg_id, updated],
        )?;
        Ok(Some(updated))
    }

    pub fn delete_message_local(&self, chat_jid: &str, msg_id: &str) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "DELETE FROM messages WHERE chat_jid = ?1 AND id = ?2",
            params![chat_jid, msg_id],
        )?;
        let _ = conn.execute(
            "DELETE FROM messages_fts WHERE chat_jid = ?1 AND id = ?2",
            params![chat_jid, msg_id],
        );
        Ok(())
    }

    pub fn set_chat_pinned(&self, jid: &str, pinned: bool) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "UPDATE chats SET pinned = ?2 WHERE jid = ?1",
            params![jid, if pinned { 1 } else { 0 }],
        )?;
        Ok(())
    }

    pub fn set_chat_muted(&self, jid: &str, muted: bool) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "UPDATE chats SET muted = ?2 WHERE jid = ?1",
            params![jid, if muted { 1 } else { 0 }],
        )?;
        Ok(())
    }

    pub fn set_chat_archived(&self, jid: &str, archived: bool) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "UPDATE chats SET archived = ?2 WHERE jid = ?1",
            params![jid, if archived { 1 } else { 0 }],
        )?;
        Ok(())
    }

    pub fn is_chat_muted(&self, jid: &str) -> bool {
        let Ok(conn) = self.conn.lock() else {
            return false;
        };
        conn.query_row(
            "SELECT muted FROM chats WHERE jid = ?1",
            params![jid],
            |r| r.get::<_, i64>(0),
        )
        .map(|v| v != 0)
        .unwrap_or(false)
    }

    pub fn list_chats(
        &self,
        query: Option<&str>,
        category: Option<&str>,
    ) -> anyhow::Result<Vec<ChatSummary>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let pattern = query
            .map(str::trim)
            .filter(|q| !q.is_empty())
            .map(|q| format!("%{q}%"));

        let cat_filter = match category.unwrap_or("chats") {
            "channels" => "c.jid LIKE '%@newsletter'",
            "archived" => "c.archived = 1 AND c.jid NOT LIKE '%@newsletter' AND c.jid != 'status@broadcast'",
            _ => "c.archived = 0 AND c.jid NOT LIKE '%@newsletter' AND c.jid != 'status@broadcast'",
        };

        let mut chats = Vec::new();
        if let Some(pat) = pattern {
            let sql = format!(
                "
                SELECT c.jid, c.name, c.last_message, c.last_ts, c.unread_count, ct.avatar_url, c.pinned, c.muted, c.archived
                FROM chats c
                LEFT JOIN contacts ct ON ct.jid = c.jid
                WHERE ({cat_filter}) AND (c.name LIKE ?1 OR c.jid LIKE ?1)
                ORDER BY c.pinned DESC, c.last_ts DESC
                LIMIT 200
                "
            );
            let mut stmt = conn.prepare(&sql)?;
            let rows = stmt.query_map(params![pat], map_chat_row)?;
            for row in rows {
                chats.push(row?);
            }
        } else {
            let sql = format!(
                "
                SELECT c.jid, c.name, c.last_message, c.last_ts, c.unread_count, ct.avatar_url, c.pinned, c.muted, c.archived
                FROM chats c
                LEFT JOIN contacts ct ON ct.jid = c.jid
                WHERE {cat_filter}
                ORDER BY c.pinned DESC, c.last_ts DESC
                LIMIT 200
                "
            );
            let mut stmt = conn.prepare(&sql)?;
            let rows = stmt.query_map([], map_chat_row)?;
            for row in rows {
                chats.push(row?);
            }
        }
        Ok(chats)
    }

    pub fn list_status_updates(&self, limit: u32) -> anyhow::Result<Vec<MessageItem>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "
            SELECT m.id, m.chat_jid, m.sender_jid,
                   COALESCE(ct.name, m.sender_name), m.from_me, m.text, m.ts,
                   m.msg_type, m.edited, m.receipt_status, m.reactions, m.poll_options,
                   m.quoted_id, m.quoted_sender, m.quoted_text, m.media_mime
            FROM messages m
            LEFT JOIN contacts ct ON ct.jid = m.sender_jid
            WHERE m.chat_jid = 'status@broadcast'
            ORDER BY m.ts DESC
            LIMIT ?1
            ",
        )?;
        let rows = stmt.query_map(params![limit], |row| {
            Ok(MessageItem {
                id: row.get(0)?,
                chat_jid: row.get(1)?,
                sender_jid: row.get(2)?,
                sender_name: row.get(3)?,
                from_me: row.get::<_, i64>(4)? != 0,
                text: row.get(5)?,
                ts: row.get(6)?,
                msg_type: row.get(7)?,
                edited: row.get::<_, i64>(8)? != 0,
                receipt_status: row.get(9)?,
                reactions_json: row.get(10)?,
                poll_options_json: row.get(11)?,
                quoted_id: row.get(12)?,
                quoted_sender: row.get(13)?,
                quoted_text: row.get(14)?,
                media_mime: row.get(15)?,
                media_proto: None,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn upsert_call_log(&self, call: &CallLogItem) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "
            INSERT INTO call_logs (id, peer_jid, peer_name, call_type, is_video, ts)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            ON CONFLICT(id) DO UPDATE SET
                call_type = excluded.call_type,
                ts = MAX(call_logs.ts, excluded.ts)
            ",
            params![
                call.id,
                call.peer_jid,
                call.peer_name,
                call.call_type,
                if call.is_video { 1 } else { 0 },
                call.ts,
            ],
        )?;
        Ok(())
    }

    pub fn list_call_logs(&self, limit: u32) -> anyhow::Result<Vec<CallLogItem>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "
            SELECT l.id, l.peer_jid, COALESCE(ct.name, l.peer_name), l.call_type, l.is_video, l.ts, ct.avatar_url
            FROM call_logs l
            LEFT JOIN contacts ct ON ct.jid = l.peer_jid
            ORDER BY l.ts DESC
            LIMIT ?1
            ",
        )?;
        let rows = stmt.query_map(params![limit], |row| {
            Ok(CallLogItem {
                id: row.get(0)?,
                peer_jid: row.get(1)?,
                peer_name: row.get(2)?,
                call_type: row.get(3)?,
                is_video: row.get::<_, i64>(4)? != 0,
                ts: row.get(5)?,
                avatar_url: row.get(6)?,
            })
        })?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn get_messages(
        &self,
        chat_jid: &str,
        limit: u32,
        offset: u32,
    ) -> anyhow::Result<Vec<MessageItem>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "
            SELECT id, chat_jid, sender_jid, sender_name, from_me, text, ts,
                   msg_type, edited, receipt_status, reactions, poll_options,
                   quoted_id, quoted_sender, quoted_text, media_mime
            FROM messages
            WHERE chat_jid = ?1
            ORDER BY ts DESC
            LIMIT ?2 OFFSET ?3
            ",
        )?;
        let rows = stmt.query_map(params![chat_jid, limit, offset], |row| {
            Ok(MessageItem {
                id: row.get(0)?,
                chat_jid: row.get(1)?,
                sender_jid: row.get(2)?,
                sender_name: row.get(3)?,
                from_me: row.get::<_, i64>(4)? != 0,
                text: row.get(5)?,
                ts: row.get(6)?,
                msg_type: row.get(7)?,
                edited: row.get::<_, i64>(8)? != 0,
                receipt_status: row.get(9)?,
                reactions_json: row.get(10)?,
                poll_options_json: row.get(11)?,
                quoted_id: row.get(12)?,
                quoted_sender: row.get(13)?,
                quoted_text: row.get(14)?,
                media_mime: row.get(15)?,
                media_proto: None,
            })
        })?;

        let mut items: Vec<MessageItem> = rows.collect::<Result<Vec<_>, _>>()?;
        items.reverse();
        Ok(items)
    }

    pub fn search_messages(&self, query: &str) -> anyhow::Result<Vec<SearchHit>> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(Vec::new());
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        let escaped = format!("\"{}\"", trimmed.replace('"', "\"\""));

        let mut stmt = conn.prepare(
            "
            SELECT m.id, m.chat_jid, COALESCE(c.name, m.chat_jid), m.sender_name, m.text, m.ts
            FROM messages_fts f
            JOIN messages m ON m.chat_jid = f.chat_jid AND m.id = f.id
            LEFT JOIN chats c ON c.jid = m.chat_jid
            WHERE messages_fts MATCH ?1
            ORDER BY m.ts DESC
            LIMIT 40
            ",
        )?;
        let rows = stmt.query_map(params![escaped], |row| {
            Ok(SearchHit {
                id: row.get(0)?,
                chat_jid: row.get(1)?,
                chat_name: row.get(2)?,
                sender_name: row.get(3)?,
                text: row.get(4)?,
                ts: row.get(5)?,
            })
        })?;
        let mut hits = Vec::new();
        for row in rows {
            hits.push(row?);
        }
        Ok(hits)
    }

    pub fn get_media_proto(
        &self,
        chat_jid: &str,
        msg_id: &str,
    ) -> anyhow::Result<Option<(String, Option<String>, Vec<u8>)>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "SELECT msg_type, media_mime, media_proto FROM messages WHERE chat_jid = ?1 AND id = ?2",
        )?;
        let mut rows = stmt.query(params![chat_jid, msg_id])?;
        if let Some(row) = rows.next()? {
            let msg_type: String = row.get(0)?;
            let media_mime: Option<String> = row.get(1)?;
            let proto: Option<Vec<u8>> = row.get(2)?;
            if let Some(bytes) = proto {
                return Ok(Some((msg_type, media_mime, bytes)));
            }
        }
        Ok(None)
    }

    pub fn mark_chat_read(&self, chat_jid: &str) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "UPDATE chats SET unread_count = 0 WHERE jid = ?1",
            params![chat_jid],
        )?;
        Ok(())
    }

    pub fn recent_incoming_ids(&self, chat_jid: &str, limit: u32) -> anyhow::Result<Vec<String>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "SELECT id FROM messages WHERE chat_jid = ?1 AND from_me = 0 ORDER BY ts DESC LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![chat_jid, limit], |r| r.get::<_, String>(0))?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn oldest_message(&self, chat_jid: &str) -> anyhow::Result<Option<(String, bool, i64)>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, from_me, ts FROM messages WHERE chat_jid = ?1 ORDER BY ts ASC LIMIT 1",
        )?;
        let mut rows = stmt.query(params![chat_jid])?;
        if let Some(row) = rows.next()? {
            let id: String = row.get(0)?;
            let from_me: bool = row.get::<_, i64>(1)? != 0;
            let ts: i64 = row.get(2)?;
            return Ok(Some((id, from_me, ts)));
        }
        Ok(None)
    }

    pub fn list_lid_chat_jids(&self) -> anyhow::Result<Vec<String>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare("SELECT jid FROM chats WHERE jid LIKE '%@lid'")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        Ok(rows.collect::<Result<Vec<_>, _>>()?)
    }

    pub fn merge_lid_chat_into_pn(&self, lid_jid: &str, pn_jid: &str) -> anyhow::Result<()> {
        if lid_jid == pn_jid || lid_jid.is_empty() || pn_jid.is_empty() {
            return Ok(());
        }
        let mut conn = self.conn.lock().expect("db mutex poisoned");
        let tx = conn.transaction()?;

        tx.execute(
            "
            INSERT OR IGNORE INTO messages (
                id, chat_jid, sender_jid, sender_name, from_me, text, ts,
                msg_type, edited, receipt_status, reactions, poll_options,
                quoted_id, quoted_sender, quoted_text, media_mime, media_proto
            )
            SELECT id, ?2, CASE WHEN sender_jid = ?1 THEN ?2 ELSE sender_jid END,
                   sender_name, from_me, text, ts, msg_type, edited, receipt_status,
                   reactions, poll_options, quoted_id, quoted_sender, quoted_text,
                   media_mime, media_proto
            FROM messages WHERE chat_jid = ?1
            ",
            params![lid_jid, pn_jid],
        )?;
        tx.execute("DELETE FROM messages WHERE chat_jid = ?1", params![lid_jid])?;
        tx.execute(
            "UPDATE messages_fts SET chat_jid = ?2 WHERE chat_jid = ?1",
            params![lid_jid, pn_jid],
        )?;
        tx.execute(
            "UPDATE call_logs SET peer_jid = ?2 WHERE peer_jid = ?1",
            params![lid_jid, pn_jid],
        )?;

        let lid_chat: Option<(String, String, i64, i64)> = tx
            .query_row(
                "SELECT name, last_message, last_ts, unread_count FROM chats WHERE jid = ?1",
                params![lid_jid],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .ok();

        if let Some((lid_name, lid_last_msg, lid_last_ts, lid_unread)) = lid_chat {
            tx.execute(
                "
                INSERT INTO chats (jid, name, last_message, last_ts, unread_count)
                VALUES (?1, COALESCE((SELECT name FROM contacts WHERE jid = ?1), ?2), ?3, ?4, ?5)
                ON CONFLICT(jid) DO UPDATE SET
                    last_message = CASE
                        WHEN excluded.last_ts >= chats.last_ts AND excluded.last_message != '' THEN excluded.last_message
                        ELSE chats.last_message
                    END,
                    last_ts = MAX(chats.last_ts, excluded.last_ts),
                    unread_count = chats.unread_count + excluded.unread_count
                ",
                params![pn_jid, lid_name, lid_last_msg, lid_last_ts, lid_unread],
            )?;
            tx.execute("DELETE FROM chats WHERE jid = ?1", params![lid_jid])?;
        }

        tx.commit()?;
        Ok(())
    }

    pub fn total_unread_count(&self) -> anyhow::Result<i64> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let count: i64 = conn.query_row(
            "SELECT COALESCE(SUM(unread_count), 0) FROM chats WHERE archived = 0 AND jid NOT LIKE '%@newsletter' AND jid != 'status@broadcast'",
            [],
            |r| r.get(0),
        )?;
        Ok(count)
    }

    pub fn clear_all(&self) -> anyhow::Result<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute_batch(
            "
            DELETE FROM messages;
            DELETE FROM messages_fts;
            DELETE FROM chats;
            DELETE FROM contacts;
            DELETE FROM call_logs;
            ",
        )?;
        Ok(())
    }
}

fn migrate_messages_columns(conn: &Connection) -> anyhow::Result<()> {
    let mut stmt = conn.prepare("PRAGMA table_info(messages)")?;
    let cols: HashSet<String> = stmt
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<_, _>>()?;

    let additions = [
        ("msg_type", "TEXT NOT NULL DEFAULT 'text'"),
        ("edited", "INTEGER NOT NULL DEFAULT 0"),
        ("receipt_status", "INTEGER NOT NULL DEFAULT 0"),
        ("reactions", "TEXT NOT NULL DEFAULT '{}'"),
        ("poll_options", "TEXT"),
        ("quoted_id", "TEXT"),
        ("quoted_sender", "TEXT"),
        ("quoted_text", "TEXT"),
        ("media_mime", "TEXT"),
        ("media_proto", "BLOB"),
    ];
    for (name, ty) in additions {
        if !cols.contains(name) {
            conn.execute(&format!("ALTER TABLE messages ADD COLUMN {name} {ty}"), [])?;
        }
    }
    Ok(())
}

fn migrate_contacts_columns(conn: &Connection) -> anyhow::Result<()> {
    let mut stmt = conn.prepare("PRAGMA table_info(contacts)")?;
    let cols: HashSet<String> = stmt
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<_, _>>()?;
    if !cols.contains("avatar_url") {
        conn.execute("ALTER TABLE contacts ADD COLUMN avatar_url TEXT", [])?;
    }
    Ok(())
}

fn migrate_chats_columns(conn: &Connection) -> anyhow::Result<()> {
    let mut stmt = conn.prepare("PRAGMA table_info(chats)")?;
    let cols: HashSet<String> = stmt
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<_, _>>()?;
    if !cols.contains("pinned") {
        conn.execute("ALTER TABLE chats ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0", [])?;
    }
    if !cols.contains("muted") {
        conn.execute("ALTER TABLE chats ADD COLUMN muted INTEGER NOT NULL DEFAULT 0", [])?;
    }
    if !cols.contains("archived") {
        conn.execute("ALTER TABLE chats ADD COLUMN archived INTEGER NOT NULL DEFAULT 0", [])?;
    }
    Ok(())
}

fn map_chat_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatSummary> {
    Ok(ChatSummary {
        jid: row.get(0)?,
        name: row.get(1)?,
        last_message: row.get(2)?,
        last_ts: row.get(3)?,
        unread_count: row.get(4)?,
        avatar_url: row.get(5)?,
        pinned: row.get::<_, i64>(6)? != 0,
        muted: row.get::<_, i64>(7)? != 0,
        archived: row.get::<_, i64>(8)? != 0,
    })
}

fn map_contact_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ContactItem> {
    Ok(ContactItem {
        jid: row.get(0)?,
        name: row.get(1)?,
        is_saved: row.get::<_, i64>(2)? != 0,
        avatar_url: row.get(3)?,
    })
}

pub fn short_jid(jid: &str) -> &str {
    jid.split('@').next().unwrap_or(jid)
}

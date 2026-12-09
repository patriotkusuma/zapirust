use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::Context;
use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tokio::sync::RwLock;

use crate::backend::WaState;
use crate::db::AppDb;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountProfile {
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AccountsManifest {
    active_id: String,
    accounts: Vec<AccountProfile>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AccountInfo {
    pub id: String,
    pub label: String,
    pub status: String,
    pub unread_count: i64,
    pub is_active: bool,
    pub avatar_url: Option<String>,
}

pub struct AccountManager {
    root_data_dir: PathBuf,
    manifest_path: PathBuf,
    accounts: RwLock<Vec<AccountProfile>>,
    states: RwLock<HashMap<String, Arc<WaState>>>,
    active_id: RwLock<String>,
}

impl AccountManager {
    pub fn init_with_spawn(
        app: &AppHandle,
        root_data_dir: PathBuf,
        auto_spawn: bool,
    ) -> anyhow::Result<Arc<Self>> {
        std::fs::create_dir_all(&root_data_dir)?;
        let manifest_path = root_data_dir.join("accounts.json");

        if !manifest_path.exists() {
            migrate_legacy_default(&root_data_dir);
        }

        let manifest: AccountsManifest = if manifest_path.exists() {
            let raw = std::fs::read_to_string(&manifest_path)?;
            serde_json::from_str(&raw).unwrap_or_else(|_| default_manifest())
        } else {
            default_manifest()
        };

        let mut states = HashMap::new();
        for profile in &manifest.accounts {
            let acc_dir = root_data_dir.join("accounts").join(&profile.id);
            std::fs::create_dir_all(&acc_dir)?;
            let db = Arc::new(AppDb::open(&acc_dir.join("whatsie-app.db"))?);
            let wa_state = WaState::new(profile.id.clone(), profile.label.clone(), db, acc_dir.clone());
            if auto_spawn {
                wa_state.spawn(app.clone(), acc_dir.join("whatsie-session.db"));
            }
            states.insert(profile.id.clone(), wa_state);
        }

        let active_id = if states.contains_key(&manifest.active_id) {
            manifest.active_id.clone()
        } else {
            manifest
                .accounts
                .first()
                .map(|a| a.id.clone())
                .unwrap_or_else(|| "default".to_string())
        };

        let mgr = Arc::new(Self {
            root_data_dir,
            manifest_path,
            accounts: RwLock::new(manifest.accounts),
            states: RwLock::new(states),
            active_id: RwLock::new(active_id),
        });
        mgr.save_manifest_sync()?;
        Ok(mgr)
    }

    pub async fn state_for(&self, account_id: Option<&str>) -> anyhow::Result<Arc<WaState>> {
        let target_id = match account_id.filter(|s| !s.is_empty()) {
            Some(id) => id.to_string(),
            None => self.active_id.read().await.clone(),
        };
        let states = self.states.read().await;
        states
            .get(&target_id)
            .cloned()
            .with_context(|| format!("Account '{target_id}' not found"))
    }

    pub async fn list_accounts(&self) -> Vec<AccountInfo> {
        let active = self.active_id.read().await.clone();
        let profiles = self.accounts.read().await.clone();
        let states = self.states.read().await;

        let mut out = Vec::with_capacity(profiles.len());
        for p in profiles {
            if let Some(st) = states.get(&p.id) {
                let status = st.status_string().await;
                let unread_count = st.db.total_unread_count().unwrap_or(0);
                out.push(AccountInfo {
                    is_active: p.id == active,
                    id: p.id,
                    label: p.label,
                    status,
                    unread_count,
                    avatar_url: p.avatar_url,
                });
            }
        }
        out
    }

    pub async fn switch_account(&self, account_id: &str) -> anyhow::Result<()> {
        {
            let states = self.states.read().await;
            if !states.contains_key(account_id) {
                anyhow::bail!("Account '{account_id}' not found");
            }
        }
        *self.active_id.write().await = account_id.to_string();
        self.save_manifest().await?;
        Ok(())
    }

    pub async fn set_account_avatar(&self, account_id: &str, avatar_url: Option<&str>) {
        {
            let mut accounts = self.accounts.write().await;
            if let Some(acc) = accounts.iter_mut().find(|a| a.id == account_id) {
                acc.avatar_url = avatar_url
                    .filter(|s| !s.trim().is_empty())
                    .map(str::to_string);
            }
        }
        let _ = self.save_manifest().await;
    }

    pub async fn rename_account(&self, account_id: &str, new_label: &str) -> anyhow::Result<()> {
        let clean = new_label.trim();
        if clean.is_empty() {
            anyhow::bail!("Account label cannot be empty");
        }
        {
            let mut accounts = self.accounts.write().await;
            let Some(acc) = accounts.iter_mut().find(|a| a.id == account_id) else {
                anyhow::bail!("Account '{account_id}' not found");
            };
            acc.label = clean.to_string();
        }
        if let Some(st) = self.states.read().await.get(account_id).cloned() {
            st.set_label(clean).await;
        }
        self.save_manifest().await?;
        Ok(())
    }

    pub fn has_pin(&self) -> bool {
        let p = self.root_data_dir.join("app_pin.txt");
        p.exists() && !std::fs::read_to_string(p).unwrap_or_default().trim().is_empty()
    }

    pub fn set_pin(&self, pin: Option<&str>) -> anyhow::Result<()> {
        let p = self.root_data_dir.join("app_pin.txt");
        match pin.map(str::trim).filter(|s| !s.is_empty()) {
            Some(code) => std::fs::write(p, code)?,
            None => {
                if p.exists() {
                    std::fs::remove_file(p)?;
                }
            }
        }
        Ok(())
    }

    pub fn verify_pin(&self, pin: &str) -> bool {
        let p = self.root_data_dir.join("app_pin.txt");
        let saved = std::fs::read_to_string(p).unwrap_or_default();
        saved.trim() == pin.trim()
    }

    pub async fn add_account(&self, app: AppHandle, label: &str) -> anyhow::Result<AccountInfo> {
        let trimmed = label.trim();
        let clean_label = if trimmed.is_empty() {
            "Account".to_string()
        } else {
            trimmed.to_string()
        };
        let ts = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let id = format!("acc_{ts}");

        let acc_dir = self.root_data_dir.join("accounts").join(&id);
        std::fs::create_dir_all(&acc_dir)?;
        let db = Arc::new(AppDb::open(&acc_dir.join("whatsie-app.db"))?);
        let wa_state = WaState::new(id.clone(), clean_label.clone(), db, acc_dir.clone());
        wa_state.spawn(app, acc_dir.join("whatsie-session.db"));

        {
            self.accounts.write().await.push(AccountProfile {
                id: id.clone(),
                label: clean_label.clone(),
                avatar_url: None,
            });
            self.states.write().await.insert(id.clone(), wa_state);
            *self.active_id.write().await = id.clone();
        }
        self.save_manifest().await?;

        Ok(AccountInfo {
            id,
            label: clean_label,
            status: "connecting".to_string(),
            unread_count: 0,
            is_active: true,
            avatar_url: None,
        })
    }

    pub async fn remove_account(&self, app: AppHandle, account_id: &str) -> anyhow::Result<String> {
        let len = self.accounts.read().await.len();
        if len <= 1 {
            let st = self.state_for(Some(account_id)).await?;
            st.logout(app).await?;
            return Ok(account_id.to_string());
        }

        let removed_state = self.states.write().await.remove(account_id);
        if let Some(st) = removed_state {
            let _ = st.logout(app).await;
            st.abort_task();
        }

        let mut accounts = self.accounts.write().await;
        accounts.retain(|a| a.id != account_id);
        let next_active = accounts
            .first()
            .map(|a| a.id.clone())
            .unwrap_or_else(|| "default".to_string());
        drop(accounts);

        let mut active = self.active_id.write().await;
        if *active == account_id {
            *active = next_active.clone();
        }
        let current_active = active.clone();
        drop(active);

        let acc_dir = self.root_data_dir.join("accounts").join(account_id);
        if acc_dir.exists() {
            let _ = std::fs::remove_dir_all(&acc_dir);
        }

        self.save_manifest().await?;
        Ok(current_active)
    }

    pub async fn total_unread(&self) -> i64 {
        let states = self.states.read().await;
        states
            .values()
            .map(|s| s.db.total_unread_count().unwrap_or(0))
            .sum()
    }

    pub async fn all_states(&self) -> Vec<Arc<WaState>> {
        let states = self.states.read().await;
        states.values().cloned().collect()
    }

    /// Stops local whatsapp-rust tasks cleanly when switching to ZapiRust Teams Pro remote mode.
    pub async fn stop_all_for_teams_mode(&self) {
        let states = self.all_states().await;
        for st in states {
            st.abort_task();
        }
    }

    /// Resumes local whatsapp-rust tasks when returning to Personal Free Desktop mode.
    pub async fn ensure_all_spawned(&self, app: &AppHandle) {
        let states = self.all_states().await;
        for st in states {
            if !st.is_task_running() {
                st.spawn(app.clone(), st.data_dir.join("whatsie-session.db"));
            }
        }
    }

    async fn save_manifest(&self) -> anyhow::Result<()> {
        let manifest = AccountsManifest {
            active_id: self.active_id.read().await.clone(),
            accounts: self.accounts.read().await.clone(),
        };
        let json = serde_json::to_string_pretty(&manifest)?;
        std::fs::write(&self.manifest_path, json)?;
        Ok(())
    }

    fn save_manifest_sync(&self) -> anyhow::Result<()> {
        let manifest = AccountsManifest {
            active_id: self.active_id.blocking_read().clone(),
            accounts: self.accounts.blocking_read().clone(),
        };
        let json = serde_json::to_string_pretty(&manifest)?;
        std::fs::write(&self.manifest_path, json)?;
        Ok(())
    }
}

fn default_manifest() -> AccountsManifest {
    AccountsManifest {
        active_id: "default".to_string(),
        accounts: vec![AccountProfile {
            id: "default".to_string(),
            label: "Main".to_string(),
            avatar_url: None,
        }],
    }
}

fn migrate_legacy_default(root: &Path) {
    let default_dir = root.join("accounts").join("default");
    if default_dir.exists() {
        return;
    }
    let has_legacy = root.join("whatsie-session.db").exists() || root.join("whatsie-app.db").exists();
    if !has_legacy {
        return;
    }
    if std::fs::create_dir_all(&default_dir).is_err() {
        return;
    }
    for prefix in ["whatsie-session.db", "whatsie-app.db"] {
        for suffix in ["", "-wal", "-shm"] {
            let src = root.join(format!("{prefix}{suffix}"));
            let dst = default_dir.join(format!("{prefix}{suffix}"));
            if src.exists() {
                let _ = std::fs::rename(&src, &dst);
            }
        }
    }
    let old_cache = root.join("media_cache");
    if old_cache.exists() {
        let _ = std::fs::rename(&old_cache, default_dir.join("media_cache"));
    }
}

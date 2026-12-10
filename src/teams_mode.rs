use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::Url;
use tokio::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
pub struct TeamsModeConfig {
    pub enabled: bool,
    pub server_url: Option<String>,
    #[serde(default)]
    pub theme: Option<String>,
}

pub struct TeamsModeController {
    config_path: PathBuf,
    config: RwLock<TeamsModeConfig>,
    home_url: RwLock<Option<Url>>,
}

pub fn normalize_teams_server_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Teams server URL is required".to_string());
    }
    let parsed = Url::parse(trimmed).map_err(|_| "Invalid server URL (use http:// or https://)".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Server URL must start with http:// or https://".to_string());
    }
    if parsed.host_str().is_none() {
        return Err("Server URL must include a host".to_string());
    }
    Ok(parsed.as_str().trim_end_matches('/').to_string())
}

pub fn map_desktop_theme_to_teams(theme: Option<&str>) -> Option<String> {
    let trimmed = theme?.trim();
    if trimmed.is_empty() {
        return None;
    }
    Some(match trimmed {
        "obsidian" => "pure".to_string(),
        other => other.to_string(),
    })
}

pub fn build_desktop_teams_url(base: &str, theme: Option<&str>) -> Result<Url, String> {
    let mut parsed = Url::parse(base).map_err(|e| e.to_string())?;
    {
        let mut pairs = parsed.query_pairs_mut();
        pairs.append_pair("desktop", "1");
        if let Some(t) = map_desktop_theme_to_teams(theme) {
            pairs.append_pair("theme", &t);
        }
    }
    Ok(parsed)
}

pub async fn verify_teams_server(server_url: &str) -> Result<(), String> {
    let meta_url = format!("{}/api/v1/meta", server_url.trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let resp = client
        .get(&meta_url)
        .send()
        .await
        .map_err(|e| format!("Cannot reach ZapiRust Teams server at {server_url}: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Teams server health metadata check returned HTTP {}",
            resp.status()
        ));
    }

    let body = resp
        .text()
        .await
        .map_err(|e| format!("Failed reading server metadata: {e}"))?;
    let val: serde_json::Value =
        serde_json::from_str(&body).map_err(|_| "Target URL is not a valid ZapiRust Teams server".to_string())?;

    let product = val.get("product").and_then(|v| v.as_str()).unwrap_or("");
    if product != "ZapiRust Teams" {
        return Err("Target URL does not appear to be a ZapiRust Teams workspace".to_string());
    }
    Ok(())
}

impl TeamsModeController {
    pub fn init(data_dir: PathBuf) -> anyhow::Result<Arc<Self>> {
        std::fs::create_dir_all(&data_dir)?;
        let config_path = data_dir.join("teams_mode.json");
        let cfg = if config_path.exists() {
            let raw = std::fs::read_to_string(&config_path).unwrap_or_default();
            serde_json::from_str::<TeamsModeConfig>(&raw).unwrap_or_default()
        } else {
            TeamsModeConfig::default()
        };

        Ok(Arc::new(Self {
            config_path,
            config: RwLock::new(cfg),
            home_url: RwLock::new(None),
        }))
    }

    pub fn is_enabled_sync(&self) -> bool {
        self.config.blocking_read().enabled
    }

    pub async fn get_config(&self) -> TeamsModeConfig {
        self.config.read().await.clone()
    }

    pub async fn set_home_url(&self, url: Url) {
        let mut guard = self.home_url.write().await;
        if guard.is_none() {
            *guard = Some(url);
        }
    }

    pub async fn home_url(&self) -> Option<Url> {
        self.home_url.read().await.clone()
    }

    pub async fn save_config(&self, cfg: TeamsModeConfig) -> Result<(), String> {
        let json = serde_json::to_string_pretty(&cfg).map_err(|e| e.to_string())?;
        tokio::fs::write(&self.config_path, json)
            .await
            .map_err(|e| format!("Failed saving Teams config: {e}"))?;
        *self.config.write().await = cfg;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_teams_server_url_and_rejects_bad_schemes() {
        assert_eq!(
            normalize_teams_server_url("http://localhost:8080/").unwrap(),
            "http://localhost:8080"
        );
        assert_eq!(
            normalize_teams_server_url(" https://teams.example.com/app/ ").unwrap(),
            "https://teams.example.com/app"
        );
        assert!(normalize_teams_server_url("").is_err());
        assert!(normalize_teams_server_url("javascript:alert(1)").is_err());
        assert!(normalize_teams_server_url("ftp://files.local").is_err());
    }

    #[tokio::test]
    async fn persists_teams_mode_config_roundtrip() {
        let dir = std::env::temp_dir().join(format!("zapirust_teams_mode_{}", std::process::id()));
        let ctrl = TeamsModeController::init(dir.clone()).unwrap();
        assert!(!ctrl.get_config().await.enabled);

        ctrl.save_config(TeamsModeConfig {
            enabled: true,
            server_url: Some("http://localhost:8080".to_string()),
            theme: Some("rust".to_string()),
        })
        .await
        .unwrap();

        let reloaded = TeamsModeController::init(dir.clone()).unwrap();
        assert_eq!(
            reloaded.get_config().await,
            TeamsModeConfig {
                enabled: true,
                server_url: Some("http://localhost:8080".to_string()),
                theme: Some("rust".to_string()),
            }
        );
        let url = build_desktop_teams_url("http://localhost:8080", Some("rust")).unwrap();
        assert_eq!(url.as_str(), "http://localhost:8080/?desktop=1&theme=rust");
        let obsidian_url = build_desktop_teams_url("http://localhost:8080", Some("obsidian")).unwrap();
        assert_eq!(obsidian_url.as_str(), "http://localhost:8080/?desktop=1&theme=pure");
        let _ = std::fs::remove_dir_all(dir);
    }
}

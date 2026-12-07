use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::OnceLock;
use std::time::Duration;

use serde::Serialize;
use tokio::sync::Mutex;

#[derive(Debug, Clone, Serialize)]
pub struct LinkPreview {
    pub url: String,
    pub site_name: String,
    pub title: String,
    pub description: String,
    pub image: Option<String>,
}

static PREVIEW_CACHE: OnceLock<Mutex<HashMap<String, Option<LinkPreview>>>> = OnceLock::new();
static HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

fn cache() -> &'static Mutex<HashMap<String, Option<LinkPreview>>> {
    PREVIEW_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn client() -> &'static reqwest::Client {
    HTTP_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(6))
            .redirect(reqwest::redirect::Policy::limited(5))
            .user_agent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36")
            .build()
            .unwrap_or_else(|_| reqwest::Client::new())
    })
}

fn is_blocked_host(host: &str) -> bool {
    let h = host.trim_matches(|c| c == '[' || c == ']').to_ascii_lowercase();
    if h.is_empty() || h == "localhost" || h.ends_with(".local") || h.ends_with(".internal") {
        return true;
    }
    if let Ok(ip) = h.parse::<IpAddr>() {
        return match ip {
            IpAddr::V4(v4) => {
                v4.is_loopback()
                    || v4.is_private()
                    || v4.is_link_local()
                    || v4.is_unspecified()
            }
            IpAddr::V6(v6) => v6.is_loopback() || v6.is_unspecified(),
        };
    }
    false
}

fn extract_host_and_origin(raw_url: &str) -> Option<(String, String)> {
    let parsed = reqwest::Url::parse(raw_url).ok()?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return None;
    }
    let host = parsed.host_str()?.to_string();
    if is_blocked_host(&host) {
        return None;
    }
    let origin = parsed.origin().ascii_serialization();
    Some((host, origin))
}

fn decode_html_entities(input: &str) -> String {
    let mut out = input
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ");
    // Collapse whitespace
    out = out.split_whitespace().collect::<Vec<_>>().join(" ");
    out
}

fn extract_attr(tag: &str, attr: &str) -> Option<String> {
    let lower = tag.to_ascii_lowercase();
    for quote in ['"', '\''] {
        let needle = format!("{attr}={quote}");
        if let Some(pos) = lower.find(&needle) {
            let start = pos + needle.len();
            if let Some(end_rel) = tag[start..].find(quote) {
                return Some(decode_html_entities(&tag[start..start + end_rel]));
            }
        }
    }
    None
}

fn extract_meta_tags(html: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let lower = html.to_ascii_lowercase();
    let mut idx = 0;
    while let Some(rel) = lower[idx..].find("<meta") {
        let start = idx + rel;
        let Some(end_rel) = lower[start..].find('>') else {
            break;
        };
        let tag = &html[start..start + end_rel + 1];
        if let Some(content) = extract_attr(tag, "content") {
            let key = extract_attr(tag, "property")
                .or_else(|| extract_attr(tag, "name"))
                .map(|k| k.to_ascii_lowercase());
            if let Some(k) = key {
                if !content.is_empty() {
                    map.entry(k).or_insert(content);
                }
            }
        }
        idx = start + end_rel + 1;
    }
    map
}

fn extract_title_tag(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let start = lower.find("<title")?;
    let gt = lower[start..].find('>')? + start + 1;
    let end = lower[gt..].find("</title>")? + gt;
    let title = decode_html_entities(&html[gt..end]);
    if title.is_empty() { None } else { Some(title) }
}

fn resolve_image_url(base_url: &str, raw_img: &str) -> Option<String> {
    let trimmed = raw_img.trim();
    if trimmed.is_empty() {
        return None;
    }
    let resolved = if let Ok(u) = reqwest::Url::parse(trimmed) {
        u
    } else if let Ok(base) = reqwest::Url::parse(base_url) {
        base.join(trimmed).ok()?
    } else {
        return None;
    };
    if resolved.scheme() == "https" || resolved.scheme() == "http" {
        Some(resolved.to_string())
    } else {
        None
    }
}

pub async fn fetch_preview(url: String) -> Option<LinkPreview> {
    let trimmed = url.trim().trim_end_matches(|c: char| matches!(c, '.' | ',' | ')' | ']' | ';')).to_string();
    let (host, _) = extract_host_and_origin(&trimmed)?;

    {
        let guard = cache().lock().await;
        if let Some(cached) = guard.get(&trimmed) {
            return cached.clone();
        }
    }

    let fetched = fetch_preview_uncached(&trimmed, &host).await;

    {
        let mut guard = cache().lock().await;
        if guard.len() > 150 {
            guard.clear();
        }
        guard.insert(trimmed, fetched.clone());
    }

    fetched
}

pub async fn clear_cache() -> usize {
    let mut guard = cache().lock().await;
    let count = guard.len();
    guard.clear();
    count
}

async fn fetch_preview_uncached(url: &str, host: &str) -> Option<LinkPreview> {
    let mut resp = client().get(url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !content_type.contains("text/html") && !content_type.contains("application/xhtml") {
        return None;
    }

    let final_url = resp.url().to_string();
    let mut buf = Vec::with_capacity(64 * 1024);
    while let Ok(Some(chunk)) = resp.chunk().await {
        buf.extend_from_slice(&chunk);
        if buf.len() >= 256 * 1024 {
            break;
        }
    }
    let html = String::from_utf8_lossy(&buf);
    let head_end = html.to_ascii_lowercase().find("</head>").unwrap_or(html.len());
    let head = &html[..head_end.min(html.len())];

    let metas = extract_meta_tags(head);
    let title = metas
        .get("og:title")
        .or_else(|| metas.get("twitter:title"))
        .cloned()
        .or_else(|| extract_title_tag(head))?;
    let description = metas
        .get("og:description")
        .or_else(|| metas.get("twitter:description"))
        .or_else(|| metas.get("description"))
        .cloned()
        .unwrap_or_default();
    let site_name = metas
        .get("og:site_name")
        .cloned()
        .unwrap_or_else(|| host.strip_prefix("www.").unwrap_or(host).to_string());
    let image = metas
        .get("og:image")
        .or_else(|| metas.get("twitter:image"))
        .and_then(|raw| resolve_image_url(&final_url, raw));

    Some(LinkPreview {
        url: final_url,
        site_name,
        title,
        description,
        image,
    })
}

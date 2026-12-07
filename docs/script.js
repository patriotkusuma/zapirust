const REPO = "patriotkusuma/zapirust";
const badgeEl = document.getElementById("latest-version-badge");
const heroBtn = document.getElementById("hero-primary-dl");
const subtitleEl = document.getElementById("release-subtitle");
const winBox = document.getElementById("dl-windows");
const linuxBox = document.getElementById("dl-linux");

// 1. Accessible Tabbed UI Showcase with View Transitions + beforematch support
const tabs = [...document.querySelectorAll('.showcase-tab[role="tab"]')];
const panels = [...document.querySelectorAll('.preview-panel[role="tabpanel"]')];

function activateShowcaseTab(nextTab, moveFocus = false) {
  const targetIdx = tabs.indexOf(nextTab);
  if (targetIdx < 0) return;

  const applySwitch = () => {
    tabs.forEach((tab, idx) => {
      const selected = idx === targetIdx;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
    });
    panels.forEach((panel, idx) => {
      if (idx === targetIdx) {
        panel.removeAttribute("hidden");
      } else {
        panel.setAttribute("hidden", "until-found");
      }
    });
  };

  if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const tr = document.startViewTransition(applySwitch);
    tr.finished.finally(() => {
      if (moveFocus) nextTab.focus();
    });
  } else {
    applySwitch();
    if (moveFocus) nextTab.focus();
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => activateShowcaseTab(tab, false));
  tab.addEventListener("keydown", (e) => {
    const cur = tabs.indexOf(tab);
    if (cur < 0) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (cur + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (cur - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      activateShowcaseTab(tabs[next], true);
    }
  });
}

for (const panel of panels) {
  panel.addEventListener("beforematch", () => {
    const labelId = panel.getAttribute("aria-labelledby");
    const tab = tabs.find((t) => t.id === labelId);
    if (tab) activateShowcaseTab(tab, false);
  });
}

// 2. Dynamic GitHub Releases hydration (modern fetch + AbortSignal.timeout + replaceChildren)
const ua = (navigator.userAgent || "").toLowerCase();
const isWin = ua.includes("windows");
const isLinux = ua.includes("linux") && !ua.includes("android");

if (isWin && heroBtn) heroBtn.textContent = "Download v0.2.0 for Windows";
else if (isLinux && heroBtn) heroBtn.textContent = "Download v0.2.0 for Linux";

async function hydrateLatestRelease() {
  try {
    const resp = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return;
    const rel = await resp.json();
    const tag = rel.tag_name || "v0.2.0";
    const assets = Array.isArray(rel.assets) ? rel.assets : [];

    if (badgeEl) badgeEl.textContent = `${tag} • Native Rust + Tauri v2`;
    if (subtitleEl) {
      subtitleEl.textContent = `Latest release ${tag} — self-contained installers, no Rust or Node.js required.`;
    }

    const findAsset = (suffix) => assets.find((a) => a.name && a.name.endsWith(suffix));
    const exe = findAsset("-setup.exe") || findAsset(".exe");
    const msi = findAsset(".msi");
    const deb = findAsset(".deb");
    const appImage = findAsset(".AppImage");
    const rpm = findAsset(".rpm");

    if (heroBtn) {
      if (isWin && exe) {
        heroBtn.href = exe.browser_download_url;
        heroBtn.textContent = `Download ${tag} for Windows (.exe)`;
      } else if (isLinux && deb) {
        heroBtn.href = deb.browser_download_url;
        heroBtn.textContent = `Download ${tag} for Linux (.deb)`;
      }
    }

    const formatSize = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    const renderButtons = (container, items) => {
      const available = items.filter((it) => it.asset);
      if (!available.length || !container) return;
      const nodes = available.map((it) => {
        const a = document.createElement("a");
        a.className = "dl-btn";
        a.href = it.asset.browser_download_url;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = `${it.label} (${formatSize(it.asset.size)})`;
        return a;
      });
      container.replaceChildren(...nodes);
    };

    renderButtons(winBox, [
      { label: "Installer (.exe)", asset: exe },
      { label: "MSI Package (.msi)", asset: msi },
    ]);
    renderButtons(linuxBox, [
      { label: "Debian / Ubuntu (.deb)", asset: deb },
      { label: "AppImage", asset: appImage },
      { label: "Fedora / RHEL (.rpm)", asset: rpm },
    ]);
  } catch {
    // Fallback links already point to GitHub Releases
  }
}

hydrateLatestRelease();

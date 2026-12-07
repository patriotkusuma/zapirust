(async function () {
  const REPO = "patriotkusuma/zapirust";
  const badgeEl = document.getElementById("latest-version-badge");
  const heroBtn = document.getElementById("hero-primary-dl");
  const subtitleEl = document.getElementById("release-subtitle");
  const winBox = document.getElementById("dl-windows");
  const linuxBox = document.getElementById("dl-linux");

  const ua = (navigator.userAgent || "").toLowerCase();
  const isWin = ua.includes("windows");
  const isLinux = ua.includes("linux") && !ua.includes("android");

  if (isWin && heroBtn) heroBtn.textContent = "Download for Windows";
  else if (isLinux && heroBtn) heroBtn.textContent = "Download for Linux";

  try {
    const resp = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
    if (!resp.ok) return;
    const rel = await resp.json();
    const tag = rel.tag_name || "v0.1.1";
    const assets = Array.isArray(rel.assets) ? rel.assets : [];

    if (badgeEl) {
      badgeEl.textContent = `${tag} • Native Rust + Tauri v2`;
    }
    if (subtitleEl) {
      subtitleEl.textContent = `Latest release ${tag} — everything is self-contained, no Rust or Node.js required.`;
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
      container.innerHTML = "";
      for (const it of available) {
        const a = document.createElement("a");
        a.className = "dl-btn";
        a.href = it.asset.browser_download_url;
        a.textContent = `${it.label} (${formatSize(it.asset.size)})`;
        container.append(a);
      }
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
})();

const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const openerApi = window.__TAURI__.opener;

const state = {
  accounts: [],
  activeAccountId: null,
  activeTab: "chats",
  chats: [],
  statusUpdates: [],
  callLogs: [],
  searchHits: [],
  activeJid: null,
  activeChat: null,
  searchQuery: "",
  replyTo: null,
  editingMsg: null,
  msgOffset: 0,
  typingTimer: null,
  mediaRecorder: null,
  audioChunks: [],
  lockMode: "unlock",
  status: "connecting",
  lastQrSvg: null,
};

const el = {
  accountBar: document.getElementById("account-bar"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  searchInput: document.getElementById("search-input"),
  navTabs: document.getElementById("nav-tabs"),
  chatList: document.getElementById("chat-list"),
  emptyState: document.getElementById("empty-state"),
  emptyDesc: document.getElementById("empty-desc"),
  emptyLinkBtn: document.getElementById("empty-link-btn"),
  chatView: document.getElementById("chat-view"),
  activeAvatar: document.getElementById("active-avatar"),
  activeName: document.getElementById("active-name"),
  activeJid: document.getElementById("active-jid"),
  chatSyncBtn: document.getElementById("chat-sync-btn"),
  chatPinBtn: document.getElementById("chat-pin-btn"),
  chatArchiveBtn: document.getElementById("chat-archive-btn"),
  chatMuteBtn: document.getElementById("chat-mute-btn"),
  messageList: document.getElementById("message-list"),
  dropOverlay: document.getElementById("drop-overlay"),
  replyBar: document.getElementById("reply-bar"),
  replyBarSender: document.getElementById("reply-bar-sender"),
  replyBarText: document.getElementById("reply-bar-text"),
  replyBarClose: document.getElementById("reply-bar-close"),
  composerLinkPreview: document.getElementById("composer-link-preview"),
  clpImg: document.getElementById("clp-img"),
  clpDomain: document.getElementById("clp-domain"),
  clpTitle: document.getElementById("clp-title"),
  clpDesc: document.getElementById("clp-desc"),
  clpClose: document.getElementById("clp-close"),
  composer: document.getElementById("composer"),
  attachBtn: document.getElementById("attach-btn"),
  micBtn: document.getElementById("mic-btn"),
  locBtn: document.getElementById("loc-btn"),
  pollBtn: document.getElementById("poll-btn"),
  fileInput: document.getElementById("file-input"),
  msgInput: document.getElementById("msg-input"),
  qrModal: document.getElementById("qr-modal"),
  qrContainer: document.getElementById("qr-container"),
  qrClose: document.getElementById("qr-close"),
  statusViewerModal: document.getElementById("status-viewer-modal"),
  svBars: document.getElementById("sv-bars"),
  svAvatar: document.getElementById("sv-avatar"),
  svName: document.getElementById("sv-name"),
  svTime: document.getElementById("sv-time"),
  svCounter: document.getElementById("sv-counter"),
  svPause: document.getElementById("sv-pause"),
  svClose: document.getElementById("sv-close"),
  svPrev: document.getElementById("sv-prev"),
  svNext: document.getElementById("sv-next"),
  svStage: document.getElementById("sv-stage"),
  svCaption: document.getElementById("sv-caption"),
  toastContainer: document.getElementById("toast-container"),
  dialogModal: document.getElementById("dialog-modal"),
  dialogTitle: document.getElementById("dialog-title"),
  dialogMessage: document.getElementById("dialog-message"),
  dialogInput: document.getElementById("dialog-input"),
  dialogCancel: document.getElementById("dialog-cancel"),
  dialogOk: document.getElementById("dialog-ok"),
  newChatBtn: document.getElementById("new-chat-btn"),
  contactsBtn: document.getElementById("contacts-btn"),
  themeBtn: document.getElementById("theme-btn"),
  pinLockBtn: document.getElementById("pin-lock-btn"),
  logoutBtn: document.getElementById("logout-btn"),
  newChatModal: document.getElementById("new-chat-modal"),
  newChatPhone: document.getElementById("new-chat-phone"),
  newChatCancel: document.getElementById("new-chat-cancel"),
  newChatGo: document.getElementById("new-chat-go"),
  locModal: document.getElementById("loc-modal"),
  locLat: document.getElementById("loc-lat"),
  locLng: document.getElementById("loc-lng"),
  locName: document.getElementById("loc-name"),
  locCancel: document.getElementById("loc-cancel"),
  locSend: document.getElementById("loc-send"),
  pollModal: document.getElementById("poll-modal"),
  pollQuestion: document.getElementById("poll-question"),
  pollOptions: document.getElementById("poll-options"),
  pollMulti: document.getElementById("poll-multi"),
  pollCancel: document.getElementById("poll-cancel"),
  pollSend: document.getElementById("poll-send"),
  mediaPreviewModal: document.getElementById("media-preview-modal"),
  previewTitle: document.getElementById("preview-title"),
  previewClose: document.getElementById("preview-close"),
  previewStage: document.getElementById("preview-stage"),
  previewStrip: document.getElementById("preview-strip"),
  previewCaption: document.getElementById("preview-caption"),
  previewCancel: document.getElementById("preview-cancel"),
  previewSend: document.getElementById("preview-send"),
  addAccountModal: document.getElementById("add-account-modal"),
  addAccountLabel: document.getElementById("add-account-label"),
  addAccountCancel: document.getElementById("add-account-cancel"),
  addAccountGo: document.getElementById("add-account-go"),
  lockModal: document.getElementById("lock-modal"),
  lockTitle: document.getElementById("lock-title"),
  lockDesc: document.getElementById("lock-desc"),
  lockPinInput: document.getElementById("lock-pin-input"),
  lockCancel: document.getElementById("lock-cancel"),
  lockClear: document.getElementById("lock-clear"),
  lockSubmit: document.getElementById("lock-submit"),
  contactsModal: document.getElementById("contacts-modal"),
  contactsTitle: document.getElementById("contacts-title"),
  contactsClose: document.getElementById("contacts-close"),
  contactsSearch: document.getElementById("contacts-search"),
  contactAddPhone: document.getElementById("contact-add-phone"),
  contactAddName: document.getElementById("contact-add-name"),
  contactAddBtn: document.getElementById("contact-add-btn"),
  contactsList: document.getElementById("contacts-list"),
};

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatInline(line) {
  let out = escapeHtml(line);
  out = out.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,!?:;)]|$)/g, "$1<strong>$2</strong>");
  out = out.replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,!?:;)]|$)/g, "$1<em>$2</em>");
  out = out.replace(/(^|[\s(])~([^~\n]+)~(?=[\s.,!?:;)]|$)/g, "$1<del>$2</del>");
  out = out.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a class="wa-link" data-url="$1">$1</a>'
  );
  return out;
}

function formatWhatsAppText(raw) {
  const blocks = String(raw || "").split(/```([\s\S]*?)```/g);
  let html = "";
  for (let i = 0; i < blocks.length; i++) {
    if (i % 2 === 1) {
      html += `<pre><code>${escapeHtml(blocks[i].trim())}</code></pre>`;
      continue;
    }
    const lines = blocks[i].split("\n");
    let listType = null;
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j];
      const ulMatch = line.match(/^\s*[-*]\s+(.+)$/);
      const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
      if (ulMatch) {
        if (listType !== "ul") {
          if (listType) html += `</${listType}>`;
          html += "<ul>";
          listType = "ul";
        }
        html += `<li>${formatInline(ulMatch[1])}</li>`;
      } else if (olMatch) {
        if (listType !== "ol") {
          if (listType) html += `</${listType}>`;
          html += "<ol>";
          listType = "ol";
        }
        html += `<li>${formatInline(olMatch[1])}</li>`;
      } else {
        if (listType) {
          html += `</${listType}>`;
          listType = null;
        }
        html += formatInline(line);
        if (j < lines.length - 1) html += "<br>";
      }
    }
    if (listType) html += `</${listType}>`;
  }
  return html;
}

function showToast(message, type = "error") {
  if (!el.toastContainer) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  const span = document.createElement("span");
  span.textContent = String(message || "");
  toast.append(span);
  toast.onclick = () => toast.remove();
  el.toastContainer.append(toast);
  setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, 4200);
}

window.alert = (msg) => showToast(msg, "error");

function openCustomDialog({ title, message, input = false, defaultValue = "", okText = "OK", danger = false }) {
  return new Promise((resolve) => {
    el.dialogTitle.textContent = title;
    el.dialogMessage.textContent = message;
    el.dialogOk.textContent = okText;
    el.dialogOk.className = danger ? "btn-danger" : "btn-primary";
    if (input) {
      el.dialogInput.classList.remove("hidden");
      el.dialogInput.value = defaultValue || "";
    } else {
      el.dialogInput.classList.add("hidden");
      el.dialogInput.value = "";
    }
    el.dialogModal.classList.remove("hidden");
    if (input) {
      el.dialogInput.focus();
      el.dialogInput.select();
    } else {
      el.dialogOk.focus();
    }

    const cleanup = (val) => {
      el.dialogModal.classList.add("hidden");
      el.dialogOk.onclick = null;
      el.dialogCancel.onclick = null;
      el.dialogInput.onkeydown = null;
      resolve(val);
    };
    el.dialogCancel.onclick = () => cleanup(input ? null : false);
    el.dialogOk.onclick = () => cleanup(input ? el.dialogInput.value : true);
    el.dialogInput.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        cleanup(el.dialogInput.value);
      } else if (e.key === "Escape") {
        e.preventDefault();
        cleanup(null);
      }
    };
  });
}

function showConfirm(title, message, danger = false, okText = "Confirm") {
  return openCustomDialog({ title, message, input: false, danger, okText });
}

function showPrompt(title, message, defaultValue = "") {
  return openCustomDialog({ title, message, input: true, defaultValue, okText: "Save" });
}

function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getDateKey(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDatePill(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  const key = getDateKey(ts);
  const now = new Date();
  const todayKey = getDateKey(Math.floor(now.getTime() / 1000));
  const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yestKey = getDateKey(Math.floor(yest.getTime() / 1000));
  if (key === todayKey) return "Today";
  if (key === yestKey) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function formatStatusTime(ts) {
  if (!ts) return "";
  const pill = formatDatePill(ts);
  const t = formatTime(ts);
  return pill === "Today" || pill === "Yesterday" ? `${pill}, ${t}` : `${pill} ${t}`;
}

function initials(name) {
  const s = (name || "?").trim();
  return s ? s[0].toUpperCase() : "?";
}

function renderAvatar(container, name, avatarUrl) {
  container.innerHTML = "";
  if (avatarUrl) {
    const img = document.createElement("img");
    img.className = "avatar-img";
    img.src = avatarUrl;
    img.onerror = () => {
      container.textContent = initials(name);
    };
    container.append(img);
  } else {
    container.textContent = initials(name);
  }
}

function setStatus(status, qrSvg = null) {
  state.status = status;
  el.statusDot.className = "dot " + status;
  const labels = {
    connecting: "Connecting...",
    qr: "Scan QR",
    connected: "Connected",
    logged_out: "Logged Out",
    error: "Error",
  };
  el.statusText.textContent = labels[status] || status;

  const canOpenQr = status === "qr" || status === "logged_out" || status === "error";
  el.statusText.classList.toggle("clickable", canOpenQr);

  if (status === "qr") {
    if (qrSvg) {
      state.lastQrSvg = qrSvg;
      el.qrContainer.innerHTML = qrSvg;
      el.qrModal.classList.remove("hidden");
    } else if (state.lastQrSvg) {
      el.qrContainer.innerHTML = state.lastQrSvg;
    } else {
      invoke("get_status", { accountId: state.activeAccountId }).then((snap) => {
        if (snap && snap.status === "qr" && snap.qr_svg) {
          state.lastQrSvg = snap.qr_svg;
          el.qrContainer.innerHTML = snap.qr_svg;
          el.qrModal.classList.remove("hidden");
        }
      }).catch(() => {});
    }
    if (el.emptyDesc) el.emptyDesc.textContent = "This account is not linked yet. Scan the QR code with WhatsApp on your phone.";
    if (el.emptyLinkBtn) {
      el.emptyLinkBtn.textContent = "Scan QR Code to Link Device";
      el.emptyLinkBtn.classList.remove("hidden");
    }
  } else if (status === "connected") {
    state.lastQrSvg = null;
    el.qrModal.classList.add("hidden");
    if (el.emptyDesc) el.emptyDesc.textContent = "Fast, native multi-account WhatsApp client. Select a conversation or start a new chat.";
    if (el.emptyLinkBtn) el.emptyLinkBtn.classList.add("hidden");
  } else if (status === "connecting") {
    el.qrModal.classList.add("hidden");
    if (el.emptyDesc) el.emptyDesc.textContent = "Connecting to WhatsApp... QR code will appear automatically if this device is not linked yet.";
    if (el.emptyLinkBtn) el.emptyLinkBtn.classList.add("hidden");
  } else {
    el.qrModal.classList.add("hidden");
    if (el.emptyDesc) el.emptyDesc.textContent = "Session disconnected or logged out. Reconnect to generate a fresh QR code.";
    if (el.emptyLinkBtn) {
      el.emptyLinkBtn.textContent = "Reconnect & Show QR";
      el.emptyLinkBtn.classList.remove("hidden");
    }
  }
}

async function openOrRefreshQr() {
  if (state.status === "qr" && state.lastQrSvg) {
    el.qrContainer.innerHTML = state.lastQrSvg;
    el.qrModal.classList.remove("hidden");
    return;
  }
  const snap = await invoke("get_status", { accountId: state.activeAccountId });
  if (snap && snap.status === "qr" && snap.qr_svg) {
    setStatus("qr", snap.qr_svg);
  } else {
    await switchToAccount(state.activeAccountId);
  }
}

if (el.emptyLinkBtn) el.emptyLinkBtn.addEventListener("click", openOrRefreshQr);
el.statusText.addEventListener("click", () => {
  if (el.statusText.classList.contains("clickable")) openOrRefreshQr();
});
if (el.qrClose) el.qrClose.addEventListener("click", () => el.qrModal.classList.add("hidden"));

async function refreshAccounts() {
  state.accounts = await invoke("list_accounts");
  const active = state.accounts.find((a) => a.is_active) || state.accounts[0];
  if (active) state.activeAccountId = active.id;
  renderAccountBar();
}

const SVG = {
  caret: `<svg class="acc-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  bellOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  check1: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  check2: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>`,
};

function makeAccAvatar(acc) {
  const av = document.createElement("span");
  av.className = "acc-avatar";
  if (acc.avatar_url) {
    const img = document.createElement("img");
    img.src = acc.avatar_url;
    img.onerror = () => {
      av.textContent = initials(acc.label);
    };
    av.append(img);
  } else {
    av.textContent = initials(acc.label);
  }
  return av;
}

function renderAccountBar() {
  el.accountBar.innerHTML = "";
  const active = state.accounts.find((a) => a.is_active) || state.accounts[0];

  const dropdown = document.createElement("div");
  dropdown.className = "account-dropdown";

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "account-trigger";
  if (active) {
    trigger.append(makeAccAvatar(active));
    const dot = document.createElement("span");
    dot.className = "acc-dot " + active.status;
    trigger.append(dot);
    const lbl = document.createElement("span");
    lbl.className = "acc-label";
    lbl.textContent = active.label;
    trigger.append(lbl);
    if (active.unread_count > 0) {
      const b = document.createElement("span");
      b.className = "badge";
      b.textContent = String(active.unread_count);
      trigger.append(b);
    }
  }
  trigger.insertAdjacentHTML("beforeend", SVG.caret);

  const menu = document.createElement("div");
  menu.className = "account-menu hidden";

  for (const acc of state.accounts) {
    const opt = document.createElement("button");
    opt.type = "button";
    opt.className = "account-option" + (acc.is_active ? " active" : "");
    opt.append(makeAccAvatar(acc));

    const dot = document.createElement("span");
    dot.className = "acc-dot " + acc.status;
    opt.append(dot);

    const lbl = document.createElement("span");
    lbl.style.flex = "1";
    lbl.textContent = acc.label;
    opt.append(lbl);

    if (acc.unread_count > 0) {
      const b = document.createElement("span");
      b.className = "badge";
      b.textContent = String(acc.unread_count);
      opt.append(b);
    }

    opt.onclick = async (e) => {
      e.stopPropagation();
      menu.classList.add("hidden");
      if (acc.id !== state.activeAccountId) {
        await switchToAccount(acc.id);
      }
    };
    menu.append(opt);
  }

  trigger.onclick = (e) => {
    e.stopPropagation();
    menu.classList.toggle("hidden");
  };
  document.addEventListener(
    "click",
    () => menu.classList.add("hidden"),
    { once: false }
  );

  dropdown.append(trigger, menu);
  el.accountBar.append(dropdown);

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "acc-action-btn";
  addBtn.innerHTML = SVG.plus;
  addBtn.title = "Add new account";
  addBtn.onclick = () => {
    el.addAccountLabel.value = "";
    el.addAccountModal.classList.remove("hidden");
    el.addAccountLabel.focus();
  };
  el.accountBar.append(addBtn);

  if (active) {
    const renameBtn = document.createElement("button");
    renameBtn.type = "button";
    renameBtn.className = "acc-action-btn";
    renameBtn.innerHTML = SVG.edit;
    renameBtn.title = "Rename active account";
    renameBtn.onclick = async () => {
      const next = await showPrompt("Rename Account", "Enter a new label for this account:", active.label);
      if (next && next.trim()) {
        await invoke("rename_account", { accountId: active.id, label: next.trim() });
        await refreshAccounts();
      }
    };
    el.accountBar.append(renameBtn);

    if (state.accounts.length > 1) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "acc-action-btn danger";
      delBtn.innerHTML = SVG.trash;
      delBtn.title = "Remove active account";
      delBtn.onclick = async () => {
        const ok = await showConfirm("Remove Account", `Remove account "${active.label}" and its local session?`, true, "Remove");
        if (!ok) return;
        const nextId = await invoke("remove_account", { accountId: active.id });
        await switchToAccount(nextId);
      };
      el.accountBar.append(delBtn);
    }
  }
}

async function switchToAccount(accountId) {
  state.activeAccountId = accountId;
  state.activeJid = null;
  state.activeChat = null;
  setReplyTarget(null);
  el.chatView.classList.add("hidden");
  el.emptyState.classList.remove("hidden");

  const snap = await invoke("switch_account", { accountId });
  setStatus(snap.status, snap.qr_svg);
  await refreshAccounts();
  await refreshChats();
}

function setReplyTarget(msg) {
  state.editingMsg = null;
  state.replyTo = msg;
  if (!msg) {
    el.replyBar.classList.add("hidden");
    return;
  }
  el.replyBarSender.textContent = "Replying to " + (msg.from_me ? "You" : msg.sender_name);
  el.replyBarText.textContent = msg.text;
  el.replyBar.classList.remove("hidden");
  el.msgInput.focus();
}

function autoResizeComposer() {
  el.msgInput.style.height = "auto";
  el.msgInput.style.height = Math.min(el.msgInput.scrollHeight, 220) + "px";
}

function setEditTarget(msg) {
  state.replyTo = null;
  state.editingMsg = msg;
  if (!msg) {
    el.replyBar.classList.add("hidden");
    return;
  }
  el.replyBarSender.textContent = "Editing message";
  el.replyBarText.textContent = msg.text;
  el.replyBar.classList.remove("hidden");
  el.msgInput.value = msg.text;
  autoResizeComposer();
  el.msgInput.focus();
}

async function refreshChats() {
  if (state.activeTab === "status") {
    state.statusUpdates = await invoke("list_status_updates", {
      accountId: state.activeAccountId,
    });
    renderStatusList();
    return;
  }
  if (state.activeTab === "calls") {
    state.callLogs = await invoke("list_call_logs", {
      accountId: state.activeAccountId,
    });
    renderCallLogs();
    return;
  }

  const q = state.searchQuery.trim();
  state.chats = await invoke("list_chats", {
    accountId: state.activeAccountId,
    query: q || null,
    category: state.activeTab,
  });
  if (state.activeJid) {
    state.activeChat = state.chats.find((c) => c.jid === state.activeJid) || state.activeChat;
    updateChatHeaderFlags();
  }
  if (q.length >= 2 && state.activeTab === "chats") {
    try {
      state.searchHits = await invoke("search_messages", {
        accountId: state.activeAccountId,
        query: q,
      });
    } catch {
      state.searchHits = [];
    }
  } else {
    state.searchHits = [];
  }
  renderChatList();
}

const statusMediaCache = new Map();
const svState = {
  groups: [],
  groupIdx: 0,
  itemIdx: 0,
  paused: false,
  timer: null,
};

function createSegmentedRingSvg(count) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 44 44");
  svg.setAttribute("class", "status-ring-svg");
  const r = 20;
  const c = 2 * Math.PI * r;
  const segs = Math.max(1, Math.min(count, 16));
  const gap = segs > 1 ? 4 : 0;
  const segLen = Math.max(2, (c - segs * gap) / segs);

  for (let i = 0; i < segs; i++) {
    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", "22");
    circle.setAttribute("cy", "22");
    circle.setAttribute("r", String(r));
    circle.setAttribute("fill", "none");
    circle.setAttribute("stroke", "#00a884");
    circle.setAttribute("stroke-width", "2.2");
    circle.setAttribute("stroke-linecap", "round");
    circle.setAttribute("stroke-dasharray", `${segLen} ${c - segLen}`);
    const angle = -90 + (360 / segs) * i;
    circle.setAttribute("transform", `rotate(${angle} 22 22)`);
    svg.append(circle);
  }
  return svg;
}

function groupStatusUpdates(updates) {
  const map = new Map();
  for (const st of updates) {
    const key = st.sender_jid || st.sender_name || st.id;
    if (!map.has(key)) {
      map.set(key, {
        senderJid: st.sender_jid,
        senderName: st.sender_name,
        items: [],
      });
    }
    map.get(key).items.push(st);
  }
  const groups = Array.from(map.values());
  for (const g of groups) {
    g.items.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    g.latest = g.items[g.items.length - 1];
  }
  groups.sort((a, b) => (b.latest.ts || 0) - (a.latest.ts || 0));
  return groups;
}

function stopStatusTimer() {
  clearTimeout(svState.timer);
  svState.timer = null;
}

function closeStatusViewer() {
  stopStatusTimer();
  svState.groups = [];
  el.svStage.innerHTML = "";
  el.svBars.innerHTML = "";
  el.svCaption.classList.add("hidden");
  el.statusViewerModal.classList.add("hidden");
}

function nextStatusItem() {
  stopStatusTimer();
  const group = svState.groups[svState.groupIdx];
  if (!group) return closeStatusViewer();
  if (svState.itemIdx + 1 < group.items.length) {
    svState.itemIdx++;
    renderStatusViewerItem();
  } else if (svState.groupIdx + 1 < svState.groups.length) {
    svState.groupIdx++;
    svState.itemIdx = 0;
    renderStatusViewerItem();
  } else {
    closeStatusViewer();
  }
}

function prevStatusItem() {
  stopStatusTimer();
  if (svState.itemIdx > 0) {
    svState.itemIdx--;
    renderStatusViewerItem();
  } else if (svState.groupIdx > 0) {
    svState.groupIdx--;
    const prevGroup = svState.groups[svState.groupIdx];
    svState.itemIdx = Math.max(0, prevGroup.items.length - 1);
    renderStatusViewerItem();
  }
}

function scheduleStatusAdvance(ms = 6000) {
  stopStatusTimer();
  if (svState.paused) return;
  svState.timer = setTimeout(() => nextStatusItem(), ms);
}

async function renderStatusViewerItem() {
  stopStatusTimer();
  const group = svState.groups[svState.groupIdx];
  if (!group) return closeStatusViewer();
  const st = group.items[svState.itemIdx];
  if (!st) return closeStatusViewer();

  renderAvatar(el.svAvatar, group.senderName, null);
  el.svName.textContent = group.senderName;
  el.svTime.textContent = formatStatusTime(st.ts);
  el.svCounter.textContent = `${svState.itemIdx + 1} / ${group.items.length}`;
  el.svPause.textContent = svState.paused ? "▶" : "⏸";

  el.svBars.innerHTML = "";
  group.items.forEach((_, idx) => {
    const track = document.createElement("div");
    track.className = "sv-bar-track" + (idx < svState.itemIdx ? " done" : "");
    const fill = document.createElement("div");
    fill.className = "sv-bar-fill";
    track.append(fill);
    el.svBars.append(track);
    if (idx === svState.itemIdx && st.msg_type !== "video" && !svState.paused) {
      requestAnimationFrame(() => {
        fill.style.transitionDuration = "6000ms";
        track.classList.add("active");
      });
    }
  });

  el.svStage.innerHTML = "";
  el.svCaption.classList.add("hidden");
  el.svCaption.textContent = "";

  if (st.msg_type === "image" || st.msg_type === "sticker" || st.msg_type === "video") {
    const loading = document.createElement("div");
    loading.className = "preview-loading";
    loading.textContent = `Loading ${st.msg_type} status...`;
    el.svStage.append(loading);

    if (st.text && !st.text.startsWith("[")) {
      el.svCaption.textContent = st.text;
      el.svCaption.classList.remove("hidden");
    }

    try {
      const cacheKey = `${state.activeAccountId}:${st.id}`;
      let res = statusMediaCache.get(cacheKey);
      if (!res) {
        res = await invoke("download_media", {
          accountId: state.activeAccountId,
          chatJid: "status@broadcast",
          msgId: st.id,
        });
        statusMediaCache.set(cacheKey, res);
      }
      if (el.statusViewerModal.classList.contains("hidden")) return;
      const curGroup = svState.groups[svState.groupIdx];
      if (!curGroup || curGroup.items[svState.itemIdx] !== st) return;

      el.svStage.innerHTML = "";
      if (res.msg_type === "video") {
        const vid = document.createElement("video");
        vid.controls = true;
        vid.autoplay = !svState.paused;
        vid.playsInline = true;
        vid.src = res.data_url;
        vid.onended = () => nextStatusItem();
        el.svStage.append(vid);
      } else {
        const img = document.createElement("img");
        img.src = res.data_url;
        el.svStage.append(img);
        scheduleStatusAdvance(6000);
      }
    } catch (err) {
      el.svStage.innerHTML = `<div class="preview-loading">Failed to load media: ${escapeHtml(String(err))}</div>`;
    }
  } else {
    const card = document.createElement("div");
    card.className = "sv-text-card";
    card.innerHTML = formatWhatsAppText(st.text || "[Status]");
    el.svStage.append(card);
    scheduleStatusAdvance(6000);
  }
}

function openStatusViewer(groups, groupIdx, itemIdx = 0) {
  svState.groups = groups;
  svState.groupIdx = groupIdx;
  svState.itemIdx = itemIdx;
  svState.paused = false;
  el.statusViewerModal.classList.remove("hidden");
  renderStatusViewerItem();
}

el.svClose.addEventListener("click", closeStatusViewer);
el.svPrev.addEventListener("click", prevStatusItem);
el.svNext.addEventListener("click", nextStatusItem);
el.svPause.addEventListener("click", () => {
  svState.paused = !svState.paused;
  renderStatusViewerItem();
});

function renderStatusList() {
  el.chatList.innerHTML = "";
  if (state.statusUpdates.length === 0) {
    const empty = document.createElement("div");
    empty.style.padding = "20px";
    empty.style.color = "var(--muted)";
    empty.style.textAlign = "center";
    empty.textContent = "No status updates received yet.";
    el.chatList.append(empty);
    return;
  }
  const groups = groupStatusUpdates(state.statusUpdates);
  groups.forEach((g, idx) => {
    const item = document.createElement("div");
    item.className = "chat-item";
    item.onclick = () => openStatusViewer(groups, idx, 0);

    const wrap = document.createElement("div");
    wrap.className = "status-avatar-wrap";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    renderAvatar(avatar, g.senderName, null);
    wrap.append(createSegmentedRingSvg(g.items.length), avatar);

    const info = document.createElement("div");
    info.className = "chat-info";
    const top = document.createElement("div");
    top.className = "chat-top";
    const nameEl = document.createElement("span");
    nameEl.className = "chat-name";
    nameEl.textContent = g.senderName;
    const timeEl = document.createElement("span");
    timeEl.className = "chat-time";
    timeEl.textContent = formatStatusTime(g.latest.ts);
    top.append(nameEl, timeEl);

    const preview = document.createElement("div");
    preview.className = "chat-preview";
    const cnt = g.items.length;
    preview.textContent = `${cnt} update${cnt > 1 ? "s" : ""} • ${g.latest.text || `[${g.latest.msg_type}]`}`;
    info.append(top, preview);
    item.append(wrap, info);
    el.chatList.append(item);
  });
}

function renderCallLogs() {
  el.chatList.innerHTML = "";
  if (state.callLogs.length === 0) {
    const empty = document.createElement("div");
    empty.style.padding = "20px";
    empty.style.color = "var(--muted)";
    empty.style.textAlign = "center";
    empty.textContent = "No call logs recorded yet.";
    el.chatList.append(empty);
    return;
  }
  for (const c of state.callLogs) {
    const item = document.createElement("div");
    item.className = "chat-item";
    item.onclick = () => selectChat(c.peer_jid, c.peer_name, c.avatar_url);

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    renderAvatar(avatar, c.peer_name, c.avatar_url);

    const info = document.createElement("div");
    info.className = "chat-info";
    const top = document.createElement("div");
    top.className = "chat-top";
    const nameEl = document.createElement("span");
    nameEl.className = "chat-name";
    nameEl.textContent = c.peer_name;
    const timeEl = document.createElement("span");
    timeEl.className = "chat-time";
    timeEl.textContent = formatTime(c.ts);
    top.append(nameEl, timeEl);

    const preview = document.createElement("div");
    preview.className = "chat-preview " + (c.call_type === "missed" ? "call-missed" : "call-incoming");
    const labels = {
      incoming: "Incoming call",
      missed: "Missed call",
      acceptedelsewhere: "Answered on another device",
      rejectedelsewhere: "Declined on another device",
    };
    preview.textContent = labels[c.call_type] || c.call_type;
    info.append(top, preview);
    item.append(avatar, info);
    el.chatList.append(item);
  }
}

function updateChatHeaderFlags() {
  const c = state.activeChat;
  el.chatPinBtn.classList.toggle("active-flag", Boolean(c && c.pinned));
  el.chatArchiveBtn.classList.toggle("active-flag", Boolean(c && c.archived));
  el.chatMuteBtn.classList.toggle("active-flag", Boolean(c && c.muted));
  el.chatMuteBtn.innerHTML = c && c.muted ? SVG.bellOff : SVG.bell;
}

function renderChatList() {
  el.chatList.innerHTML = "";
  for (const chat of state.chats) {
    const item = document.createElement("div");
    item.className = "chat-item" + (chat.jid === state.activeJid ? " active" : "");
    item.onclick = () => selectChat(chat.jid, chat.name, chat.avatar_url, chat);

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    renderAvatar(avatar, chat.name, chat.avatar_url);

    const info = document.createElement("div");
    info.className = "chat-info";

    const top = document.createElement("div");
    top.className = "chat-top";
    const nameEl = document.createElement("span");
    nameEl.className = "chat-name";
    if (chat.pinned) nameEl.insertAdjacentHTML("beforeend", SVG.pin);
    nameEl.append(document.createTextNode(chat.name));
    if (chat.muted) nameEl.insertAdjacentHTML("beforeend", SVG.bellOff);
    const timeEl = document.createElement("span");
    timeEl.className = "chat-time";
    timeEl.textContent = formatTime(chat.last_ts);
    top.append(nameEl, timeEl);

    const bottom = document.createElement("div");
    bottom.className = "chat-bottom";
    const preview = document.createElement("span");
    preview.className = "chat-preview";
    preview.textContent = chat.last_message || "";
    bottom.append(preview);

    if (chat.unread_count > 0) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = String(chat.unread_count);
      bottom.append(badge);
    }

    info.append(top, bottom);
    item.append(avatar, info);
    el.chatList.append(item);
  }

  if (state.searchHits.length > 0) {
    const label = document.createElement("div");
    label.className = "section-label";
    label.textContent = "Messages";
    el.chatList.append(label);

    for (const hit of state.searchHits) {
      const item = document.createElement("div");
      item.className = "chat-item";
      item.onclick = () => selectChat(hit.chat_jid, hit.chat_name);

      const info = document.createElement("div");
      info.className = "chat-info";

      const top = document.createElement("div");
      top.className = "chat-top";
      const nameEl = document.createElement("span");
      nameEl.className = "chat-name";
      nameEl.textContent = hit.chat_name;
      const timeEl = document.createElement("span");
      timeEl.className = "chat-time";
      timeEl.textContent = formatTime(hit.ts);
      top.append(nameEl, timeEl);

      const preview = document.createElement("div");
      preview.className = "chat-preview";
      preview.textContent = `${hit.sender_name}: ${hit.text}`;

      info.append(top, preview);
      item.append(info);
      el.chatList.append(item);
    }
  }
}

async function selectChat(jid, name, avatarUrl = null, chatObj = null) {
  state.activeJid = jid;
  state.activeChat = chatObj || state.chats.find((c) => c.jid === jid) || { jid, name, pinned: false, muted: false };
  state.msgOffset = 0;
  setReplyTarget(null);
  el.emptyState.classList.add("hidden");
  el.chatView.classList.remove("hidden");
  el.composer.classList.toggle("hidden", jid.endsWith("@newsletter") || jid === "status@broadcast");
  renderAvatar(el.activeAvatar, name, avatarUrl);
  el.activeName.textContent = name || jid;
  el.activeJid.textContent = jid;
  updateChatHeaderFlags();

  await invoke("mark_read", {
    accountId: state.activeAccountId,
    chatJid: jid,
  });
  const msgs = await invoke("get_messages", {
    accountId: state.activeAccountId,
    chatJid: jid,
    limit: 100,
    offset: 0,
  });
  renderMessages(msgs);
  if (msgs.length > 0 && msgs.length < 25 && !jid.endsWith("@newsletter")) {
    invoke("sync_chat_history", {
      accountId: state.activeAccountId,
      chatJid: jid,
      count: 50,
    }).catch(() => {});
  }
  await refreshAccounts();
  await refreshChats();
  el.msgInput.focus();
}

function renderMessages(msgs) {
  el.messageList.innerHTML = "";
  el.messageList.dataset.lastDateKey = "";
  if (msgs.length >= 100) {
    addLoadOlderButton();
  } else if (msgs.length > 0 && state.activeJid && !state.activeJid.endsWith("@newsletter")) {
    addSyncPhoneButton();
  }
  for (const m of msgs) {
    appendMessageBubble(m);
  }
  el.messageList.scrollTop = el.messageList.scrollHeight;
}

function addSyncPhoneButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "load-older-btn";
  btn.textContent = "↻ Sync older messages from phone";
  btn.onclick = async () => {
    if (!state.activeJid) return;
    btn.disabled = true;
    btn.textContent = "Requesting from phone...";
    try {
      await invoke("sync_chat_history", {
        accountId: state.activeAccountId,
        chatJid: state.activeJid,
        count: 50,
      });
      btn.textContent = "Requested! Waiting for phone...";
      setTimeout(() => {
        if (btn.isConnected) {
          btn.disabled = false;
          btn.textContent = "↻ Sync older messages from phone";
        }
      }, 6000);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Retry sync from phone";
      alert("History sync failed: " + err);
    }
  };
  el.messageList.prepend(btn);
}

function addLoadOlderButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "load-older-btn";
  btn.textContent = "Load older messages";
  btn.onclick = async () => {
    btn.disabled = true;
    btn.textContent = "Loading...";
    state.msgOffset += 100;
    const older = await invoke("get_messages", {
      accountId: state.activeAccountId,
      chatJid: state.activeJid,
      limit: 100,
      offset: state.msgOffset,
    });
    const prevHeight = el.messageList.scrollHeight;
    btn.remove();
    const frag = document.createDocumentFragment();
    for (const m of older) {
      frag.appendChild(createMessageElement(m));
    }
    el.messageList.prepend(frag);
    if (older.length >= 100) {
      addLoadOlderButton();
    } else if (state.activeJid && !state.activeJid.endsWith("@newsletter")) {
      addSyncPhoneButton();
    }
    el.messageList.scrollTop = el.messageList.scrollHeight - prevHeight;
  };
  el.messageList.prepend(btn);
}

function renderReactions(container, reactionsJson) {
  container.innerHTML = "";
  let map = {};
  try {
    map = JSON.parse(reactionsJson || "{}");
  } catch {
    map = {};
  }
  const counts = {};
  for (const em of Object.values(map)) {
    if (em) counts[em] = (counts[em] || 0) + 1;
  }
  for (const [em, cnt] of Object.entries(counts)) {
    const pill = document.createElement("span");
    pill.className = "reaction-pill";
    pill.textContent = cnt > 1 ? `${em} ${cnt}` : em;
    container.append(pill);
  }
}

function formatTicks(status) {
  if (status >= 2) return { html: SVG.check2, cls: "ticks read" };
  if (status === 1) return { html: SVG.check2, cls: "ticks" };
  return { html: SVG.check1, cls: "ticks" };
}

const linkPreviewCache = new Map();

function extractFirstUrl(text) {
  const m = String(text || "").match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return null;
  return m[0].replace(/[.,);:\]]+$/, "");
}

function getLinkPreview(url) {
  if (!url) return Promise.resolve(null);
  if (linkPreviewCache.has(url)) {
    return linkPreviewCache.get(url);
  }
  const p = invoke("fetch_link_preview", { url }).catch(() => null);
  linkPreviewCache.set(url, p);
  return p;
}

async function attachLinkPreviewCard(bubble, afterEl, url) {
  const meta = await getLinkPreview(url);
  if (!meta || !meta.title || !bubble.isConnected) return;
  if (bubble.querySelector(".link-preview-card")) return;

  const card = document.createElement("div");
  card.className = "link-preview-card";
  card.title = meta.url || url;
  card.onclick = (e) => {
    e.stopPropagation();
    if (openerApi) openerApi.openUrl(meta.url || url);
  };

  if (meta.image) {
    const img = document.createElement("img");
    img.className = "link-preview-img";
    img.src = meta.image;
    img.alt = "";
    img.loading = "lazy";
    img.onerror = () => img.remove();
    card.append(img);
  }

  const info = document.createElement("div");
  info.className = "link-preview-body";
  const dom = document.createElement("div");
  dom.className = "link-preview-domain";
  dom.textContent = meta.site_name || "";
  const title = document.createElement("div");
  title.className = "link-preview-title";
  title.textContent = meta.title;
  info.append(dom, title);
  if (meta.description) {
    const desc = document.createElement("div");
    desc.className = "link-preview-desc";
    desc.textContent = meta.description;
    info.append(desc);
  }
  card.append(info);
  afterEl.insertAdjacentElement("afterend", card);
}

function appendMessageBubble(m) {
  const dk = getDateKey(m.ts);
  if (dk && el.messageList.dataset.lastDateKey !== dk) {
    el.messageList.dataset.lastDateKey = dk;
    const sep = document.createElement("div");
    sep.className = "date-separator";
    sep.dataset.dateKey = dk;
    const pill = document.createElement("span");
    pill.className = "date-pill";
    pill.textContent = formatDatePill(m.ts);
    sep.append(pill);
    el.messageList.appendChild(sep);
  }
  el.messageList.appendChild(createMessageElement(m));
}

function createMessageElement(m) {
  const row = document.createElement("div");
  row.className = "msg-row " + (m.from_me ? "me" : "them");
  row.dataset.msgId = m.id;

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  if (!m.from_me && m.chat_jid.endsWith("@g.us")) {
    const sender = document.createElement("div");
    sender.className = "sender-name";
    sender.textContent = m.sender_name;
    bubble.append(sender);
  }

  if (m.quoted_id || m.quoted_text) {
    const qbox = document.createElement("div");
    qbox.className = "quoted-box" + (m.quoted_id ? " clickable" : "");
    if (m.quoted_sender) {
      const qs = document.createElement("div");
      qs.className = "quoted-sender";
      qs.textContent = m.quoted_sender === "me" ? "You" : m.quoted_sender.split("@")[0];
      qbox.append(qs);
    }
    let qBodyText = m.quoted_text;
    if (!qBodyText && m.quoted_id) {
      const orig = el.messageList.querySelector(`[data-msg-id="${CSS.escape(m.quoted_id)}"] .msg-body`);
      if (orig && orig.textContent) qBodyText = orig.textContent.trim();
    }
    const qt = document.createElement("div");
    qt.className = "quoted-text";
    qt.textContent = qBodyText || "Original message";
    qbox.append(qt);

    if (m.quoted_id) {
      qbox.title = "Jump to original message";
      qbox.onclick = (e) => {
        e.stopPropagation();
        const targetRow = el.messageList.querySelector(`[data-msg-id="${CSS.escape(m.quoted_id)}"]`);
        if (targetRow) {
          targetRow.scrollIntoView({ behavior: "smooth", block: "center" });
          targetRow.classList.remove("msg-highlight");
          void targetRow.offsetWidth;
          targetRow.classList.add("msg-highlight");
          setTimeout(() => targetRow.classList.remove("msg-highlight"), 1900);
        } else {
          showToast("Original message is older than loaded view — load older messages to jump to it", "info");
        }
      };
    }
    bubble.append(qbox);
  }

  const body = document.createElement("div");
  body.className = "msg-body" + (m.msg_type === "deleted" ? " msg-deleted" : "");
  body.innerHTML = formatWhatsAppText(m.text);
  bubble.append(body);

  if (m.msg_type !== "deleted" && m.text) {
    const firstUrl = extractFirstUrl(m.text);
    if (firstUrl) {
      attachLinkPreviewCard(bubble, body, firstUrl);
    }
  }

  if (m.msg_type === "poll" && m.poll_options_json) {
    try {
      const opts = JSON.parse(m.poll_options_json);
      if (Array.isArray(opts) && opts.length > 0) {
        const list = document.createElement("div");
        list.className = "poll-options-list";
        for (const opt of opts) {
          const item = document.createElement("div");
          item.className = "poll-opt";
          item.textContent = "○ " + opt;
          list.append(item);
        }
        bubble.append(list);
      }
    } catch {}
  }

  if (m.msg_type && m.msg_type !== "text" && m.msg_type !== "deleted" && m.msg_type !== "poll") {
    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "media-btn";
    loadBtn.textContent = `Load ${m.msg_type}`;
    loadBtn.onclick = async () => {
      loadBtn.disabled = true;
      loadBtn.textContent = "Loading...";
      try {
        const res = await invoke("download_media", {
          accountId: state.activeAccountId,
          chatJid: m.chat_jid,
          msgId: m.id,
        });
        loadBtn.remove();
        if (res.msg_type === "image" || res.msg_type === "sticker") {
          const img = document.createElement("img");
          img.className = "media-preview";
          img.src = res.data_url;
          bubble.insertBefore(img, reactDisplay);
        } else if (res.msg_type === "audio") {
          const audio = document.createElement("audio");
          audio.controls = true;
          audio.src = res.data_url;
          bubble.insertBefore(audio, reactDisplay);
        } else if (res.msg_type === "video") {
          const video = document.createElement("video");
          video.controls = true;
          video.className = "media-preview";
          video.src = res.data_url;
          bubble.insertBefore(video, reactDisplay);
        } else {
          const link = document.createElement("a");
          link.href = res.data_url;
          link.download = `file_${m.id}`;
          link.textContent = "Save file";
          link.style.color = "#53bdeb";
          bubble.insertBefore(link, reactDisplay);
        }
      } catch (err) {
        loadBtn.disabled = false;
        loadBtn.textContent = "Retry load";
        alert("Media load failed: " + err);
      }
    };
    bubble.append(loadBtn);
  }

  const reactDisplay = document.createElement("div");
  reactDisplay.className = "reactions-display";
  renderReactions(reactDisplay, m.reactions_json);
  bubble.append(reactDisplay);

  if (m.msg_type !== "deleted") {
    const actions = document.createElement("div");
    actions.className = "bubble-actions";

    for (const em of ["👍", "❤️", "😂", "😮", "😢"]) {
      const rb = document.createElement("button");
      rb.type = "button";
      rb.className = "act-btn";
      rb.textContent = em;
      rb.onclick = () => sendReaction(m, em);
      actions.append(rb);
    }

    const replyBtn = document.createElement("button");
    replyBtn.type = "button";
    replyBtn.className = "act-btn";
    replyBtn.textContent = "Reply";
    replyBtn.onclick = () => setReplyTarget(m);
    actions.append(replyBtn);

    if (m.from_me && m.msg_type === "text") {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "act-btn";
      editBtn.textContent = "Edit";
      editBtn.onclick = () => setEditTarget(m);
      actions.append(editBtn);

      const revokeBtn = document.createElement("button");
      revokeBtn.type = "button";
      revokeBtn.className = "act-btn danger";
      revokeBtn.textContent = "Unsend";
      revokeBtn.title = "Delete for everyone";
      revokeBtn.onclick = () => deleteMessage(m, true);
      actions.append(revokeBtn);
    }

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "act-btn danger";
    delBtn.textContent = "Del";
    delBtn.title = "Delete for me";
    delBtn.onclick = () => deleteMessage(m, false);
    actions.append(delBtn);

    bubble.append(actions);
  }

  const footer = document.createElement("div");
  footer.className = "msg-footer";

  if (m.edited) {
    const ed = document.createElement("span");
    ed.className = "edited-tag";
    ed.textContent = "edited";
    footer.append(ed);
  }

  const time = document.createElement("span");
  time.className = "msg-time";
  time.textContent = formatTime(m.ts);
  footer.append(time);

  if (m.from_me) {
    const tk = formatTicks(m.receipt_status || 0);
    const tickEl = document.createElement("span");
    tickEl.className = tk.cls;
    tickEl.innerHTML = tk.html;
    footer.append(tickEl);
  }

  bubble.append(footer);
  row.append(bubble);
  return row;
}

async function sendReaction(m, emoji) {
  try {
    await invoke("send_reaction", {
      accountId: state.activeAccountId,
      chatJid: m.chat_jid,
      msgId: m.id,
      fromMe: m.from_me,
      senderJid: m.sender_jid,
      emoji,
    });
  } catch (err) {
    alert("Reaction failed: " + err);
  }
}

async function deleteMessage(m, forEveryone) {
  try {
    await invoke("delete_message", {
      accountId: state.activeAccountId,
      chatJid: m.chat_jid,
      msgId: m.id,
      forEveryone,
      fromMe: m.from_me,
      senderJid: m.sender_jid,
      ts: m.ts,
    });
  } catch (err) {
    alert("Delete failed: " + err);
  }
}

async function sendCurrentMessage() {
  if (!state.activeJid) return;
  const text = el.msgInput.value.trim();
  if (!text) return;

  if (state.editingMsg) {
    const target = state.editingMsg;
    el.msgInput.value = "";
    autoResizeComposer();
    setEditTarget(null);
    try {
      await invoke("edit_message", {
        accountId: state.activeAccountId,
        chatJid: target.chat_jid,
        msgId: target.id,
        newText: text,
      });
    } catch (err) {
      alert("Edit failed: " + err);
    }
    return;
  }

  const reply = state.replyTo;
  el.msgInput.value = "";
  autoResizeComposer();
  setReplyTarget(null);
  clearComposerLinkPreview();

  try {
    const sent = await invoke("send_message", {
      accountId: state.activeAccountId,
      chatJid: state.activeJid,
      text,
      replyToId: reply ? reply.id : null,
      replyToSender: reply ? reply.sender_jid : null,
      replyToText: reply ? reply.text : null,
    });
    appendMessageBubble(sent);
    el.messageList.scrollTop = el.messageList.scrollHeight;
    await refreshChats();
  } catch (err) {
    alert("Send failed: " + err);
  }
}

el.messageList.addEventListener("click", (e) => {
  const link = e.target.closest("a.wa-link");
  if (link && link.dataset.url && openerApi) {
    e.preventDefault();
    openerApi.openUrl(link.dataset.url);
  }
});

el.composer.addEventListener("submit", (e) => {
  e.preventDefault();
  sendCurrentMessage();
});

let composerPreviewTimer = null;
let dismissedPreviewUrl = null;

function clearComposerLinkPreview() {
  clearTimeout(composerPreviewTimer);
  el.composerLinkPreview.classList.add("hidden");
  el.clpImg.classList.add("hidden");
  el.clpImg.src = "";
  el.clpDomain.textContent = "";
  el.clpTitle.textContent = "";
  el.clpDesc.textContent = "";
}

function scheduleComposerLinkPreview() {
  clearTimeout(composerPreviewTimer);
  const url = extractFirstUrl(el.msgInput.value);
  if (!url) {
    dismissedPreviewUrl = null;
    clearComposerLinkPreview();
    return;
  }
  if (url === dismissedPreviewUrl) return;
  composerPreviewTimer = setTimeout(async () => {
    const currentUrl = extractFirstUrl(el.msgInput.value);
    if (!currentUrl || currentUrl !== url || currentUrl === dismissedPreviewUrl) return;
    const meta = await getLinkPreview(url);
    if (!meta || !meta.title || extractFirstUrl(el.msgInput.value) !== url) {
      clearComposerLinkPreview();
      return;
    }
    el.clpDomain.textContent = meta.site_name || "";
    el.clpTitle.textContent = meta.title;
    el.clpDesc.textContent = meta.description || "";
    if (meta.image) {
      el.clpImg.src = meta.image;
      el.clpImg.classList.remove("hidden");
      el.clpImg.onerror = () => el.clpImg.classList.add("hidden");
    } else {
      el.clpImg.classList.add("hidden");
    }
    el.composerLinkPreview.classList.remove("hidden");
  }, 450);
}

el.clpClose.addEventListener("click", () => {
  dismissedPreviewUrl = extractFirstUrl(el.msgInput.value);
  clearComposerLinkPreview();
});

el.msgInput.addEventListener("input", () => {
  autoResizeComposer();
  scheduleComposerLinkPreview();
});
el.msgInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendCurrentMessage();
  }
});

el.replyBarClose.addEventListener("click", () => {
  setReplyTarget(null);
  setEditTarget(null);
});

el.chatSyncBtn.addEventListener("click", async () => {
  if (!state.activeJid || state.activeJid === "status@broadcast") return;
  try {
    const ok = await invoke("sync_chat_history", {
      accountId: state.activeAccountId,
      chatJid: state.activeJid,
      count: 50,
    });
    if (!ok) {
      alert("No anchor message in this chat yet.");
    }
  } catch (err) {
    alert("Sync failed: " + err);
  }
});

el.chatPinBtn.addEventListener("click", async () => {
  if (!state.activeChat) return;
  const next = !state.activeChat.pinned;
  await invoke("toggle_pin_chat", {
    accountId: state.activeAccountId,
    chatJid: state.activeChat.jid,
    pinned: next,
  });
  state.activeChat.pinned = next;
  updateChatHeaderFlags();
  await refreshChats();
});

el.chatArchiveBtn.addEventListener("click", async () => {
  if (!state.activeChat) return;
  const next = !state.activeChat.archived;
  await invoke("toggle_archive_chat", {
    accountId: state.activeAccountId,
    chatJid: state.activeChat.jid,
    archived: next,
  });
  state.activeChat.archived = next;
  updateChatHeaderFlags();
  await refreshAccounts();
  await refreshChats();
});

el.chatMuteBtn.addEventListener("click", async () => {
  if (!state.activeChat) return;
  const next = !state.activeChat.muted;
  await invoke("toggle_mute_chat", {
    accountId: state.activeAccountId,
    chatJid: state.activeChat.jid,
    muted: next,
  });
  state.activeChat.muted = next;
  updateChatHeaderFlags();
  await refreshChats();
});

el.attachBtn.addEventListener("click", () => {
  if (!state.activeJid) return;
  el.fileInput.click();
});

const previewState = {
  items: [],
  activeIdx: 0,
  sending: false,
};

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const units = ["KB", "MB", "GB"];
  let val = bytes / 1024;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(val >= 10 ? 0 : 1)} ${units[i]}`;
}

function classifyBrowserFile(file) {
  const name = file.name || "file";
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
  const mime = file.type || "application/octet-stream";
  let kind = "document";
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) {
    kind = "image";
  } else if (mime.startsWith("video/") || ["mp4", "mkv", "webm", "mov"].includes(ext)) {
    kind = "video";
  } else if (mime.startsWith("audio/") || ["ogg", "opus", "mp3", "wav", "m4a"].includes(ext)) {
    kind = "audio";
  }
  return { kind, mime, ext: ext || (kind === "image" ? "img" : "file") };
}

function renderDocFallbackCard(item, subtitle) {
  const card = document.createElement("div");
  card.className = "preview-doc-card";
  const badge = document.createElement("div");
  badge.className = "preview-doc-badge";
  badge.textContent = (item.ext || "DOC").slice(0, 5);
  const info = document.createElement("div");
  info.className = "preview-doc-info";
  const nameEl = document.createElement("div");
  nameEl.className = "preview-doc-name";
  nameEl.textContent = item.name;
  const metaEl = document.createElement("div");
  metaEl.className = "preview-doc-meta";
  metaEl.textContent = subtitle || `${(item.ext || "FILE").toUpperCase()} • ${formatBytes(item.size)}`;
  info.append(nameEl, metaEl);
  card.append(badge, info);
  return card;
}

function renderPreviewStage() {
  const item = previewState.items[previewState.activeIdx];
  if (!item) return;

  el.previewStage.innerHTML = "";
  if (item.kind === "image") {
    if (item.previewUrl) {
      const img = document.createElement("img");
      img.className = "preview-img";
      img.src = item.previewUrl;
      img.alt = item.name;
      img.onerror = () => {
        el.previewStage.innerHTML = "";
        el.previewStage.append(
          renderDocFallbackCard(item, `Image preview unavailable (${formatBytes(item.size)}) — ready to send`)
        );
      };
      el.previewStage.append(img);
    } else if (item.previewError) {
      el.previewStage.append(renderDocFallbackCard(item, item.previewError));
    } else {
      const loading = document.createElement("div");
      loading.className = "preview-loading";
      loading.textContent = "Loading image preview...";
      el.previewStage.append(loading);
    }
  } else if (item.kind === "video") {
    if (item.previewUrl) {
      const vid = document.createElement("video");
      vid.className = "preview-video";
      vid.controls = true;
      vid.autoplay = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.src = item.previewUrl;
      vid.onerror = () => {
        el.previewStage.innerHTML = "";
        el.previewStage.append(
          renderDocFallbackCard(item, `Video preview unavailable for this codec (${formatBytes(item.size)}) — ready to send`)
        );
      };
      el.previewStage.append(vid);
    } else if (item.previewError) {
      el.previewStage.append(renderDocFallbackCard(item, item.previewError));
    } else {
      const loading = document.createElement("div");
      loading.className = "preview-loading";
      loading.textContent = "Loading video preview...";
      el.previewStage.append(loading);
    }
  } else if (item.kind === "audio") {
    const box = document.createElement("div");
    box.className = "preview-audio-box";
    if (item.previewUrl) {
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.src = item.previewUrl;
      audio.onerror = () => {
        el.previewStage.innerHTML = "";
        el.previewStage.append(
          renderDocFallbackCard(item, `Audio preview unavailable (${formatBytes(item.size)}) — ready to send`)
        );
      };
      box.append(audio);
    } else if (item.previewError) {
      const err = document.createElement("div");
      err.className = "preview-loading";
      err.textContent = item.previewError;
      box.append(err);
    } else {
      const loading = document.createElement("div");
      loading.className = "preview-loading";
      loading.textContent = "Loading audio preview...";
      box.append(loading);
    }
    const info = document.createElement("div");
    info.className = "preview-doc-meta";
    info.textContent = `${item.name} (${formatBytes(item.size)})`;
    box.append(info);
    el.previewStage.append(box);
  } else {
    el.previewStage.append(renderDocFallbackCard(item));
  }
}

function renderMediaPreview() {
  const items = previewState.items;
  if (!items.length) {
    closeMediaPreview();
    return;
  }
  if (previewState.activeIdx >= items.length) {
    previewState.activeIdx = items.length - 1;
  }
  const item = items[previewState.activeIdx];
  const labelMap = {
    image: "Send Photo",
    video: "Send Video",
    audio: "Send Audio",
    document: "Send Document",
  };
  el.previewTitle.textContent = items.length > 1 ? `Send ${items.length} Files` : (labelMap[item.kind] || "Send File");

  renderPreviewStage();

  el.previewStrip.innerHTML = "";
  if (items.length > 1) {
    el.previewStrip.classList.remove("hidden");
    items.forEach((it, idx) => {
      const chip = document.createElement("div");
      chip.className = `preview-thumb${idx === previewState.activeIdx ? " active" : ""}`;
      chip.onclick = () => {
        if (previewState.sending) return;
        previewState.items[previewState.activeIdx].caption = el.previewCaption.value;
        previewState.activeIdx = idx;
        renderMediaPreview();
      };
      const nameSpan = document.createElement("span");
      nameSpan.className = "preview-thumb-name";
      nameSpan.textContent = it.name;
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "preview-thumb-remove";
      rmBtn.textContent = "×";
      rmBtn.title = "Remove";
      rmBtn.onclick = (ev) => {
        ev.stopPropagation();
        if (previewState.sending) return;
        previewState.items.splice(idx, 1);
        renderMediaPreview();
      };
      chip.append(nameSpan, rmBtn);
      el.previewStrip.append(chip);
    });
  } else {
    el.previewStrip.classList.add("hidden");
  }

  const isAudio = item.kind === "audio";
  el.previewCaption.disabled = isAudio || previewState.sending;
  el.previewCaption.value = isAudio ? "" : (item.caption || "");
  el.previewCaption.placeholder = isAudio
    ? "Audio messages don't support captions"
    : "Add a caption... (Enter to send, Shift+Enter for new line)";
  el.previewSend.disabled = previewState.sending;
  el.previewSend.textContent = previewState.sending
    ? "Sending..."
    : (items.length > 1 ? `Send (${items.length})` : "Send");
}

function closeMediaPreview() {
  previewState.items = [];
  previewState.activeIdx = 0;
  previewState.sending = false;
  el.previewStage.innerHTML = "";
  el.previewStrip.innerHTML = "";
  el.previewCaption.value = "";
  el.mediaPreviewModal.classList.add("hidden");
}

function openMediaPreview(items) {
  if (!items.length || !state.activeJid) return;
  closeMediaPreview();
  const draftCaption = el.msgInput.value.trim();
  if (draftCaption) {
    el.msgInput.value = "";
    autoResizeComposer();
    if (items[0].kind !== "audio") {
      items[0].caption = draftCaption;
    }
  }
  previewState.items = items;
  previewState.activeIdx = 0;
  previewState.sending = false;
  el.mediaPreviewModal.classList.remove("hidden");
  renderMediaPreview();
  if (!el.previewCaption.disabled) {
    el.previewCaption.focus();
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

async function openPreviewFromBrowserFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const items = files.map((file) => {
    const { kind, mime, ext } = classifyBrowserFile(file);
    return {
      kind,
      name: file.name || "file",
      size: file.size || 0,
      mime,
      ext,
      file,
      previewUrl: null,
      previewError: null,
      caption: "",
    };
  });
  openMediaPreview(items);

  for (const item of items) {
    if (item.kind !== "image" && item.kind !== "video" && item.kind !== "audio") continue;
    if (item.size > 40 * 1024 * 1024) {
      item.previewError = `File > 40 MB (${formatBytes(item.size)}) — preview skipped, ready to send`;
      if (previewState.items[previewState.activeIdx] === item) renderPreviewStage();
      continue;
    }
    try {
      const dataUrl = await readFileAsDataUrl(item.file);
      if (!previewState.items.includes(item)) continue;
      item.previewUrl = dataUrl;
      if (previewState.items[previewState.activeIdx] === item) {
        renderPreviewStage();
      }
    } catch (err) {
      item.previewError = String(err);
      if (previewState.items[previewState.activeIdx] === item) {
        renderPreviewStage();
      }
    }
  }
}

async function openPreviewFromLocalPaths(paths) {
  if (!paths || !paths.length) return;
  const metas = await invoke("inspect_local_files", { paths });
  if (!metas || !metas.length) return;
  const items = metas.map((m) => ({
    kind: m.kind,
    name: m.name,
    size: m.size,
    mime: m.mime,
    ext: m.ext,
    path: m.path,
    previewUrl: null,
    previewError: null,
    caption: "",
  }));
  openMediaPreview(items);

  for (const item of items) {
    if (item.kind !== "image" && item.kind !== "video" && item.kind !== "audio") continue;
    try {
      const dataUrl = await invoke("read_local_preview", { path: item.path });
      if (!previewState.items.includes(item)) continue;
      item.previewUrl = dataUrl;
      if (previewState.items[previewState.activeIdx] === item) {
        renderPreviewStage();
      }
    } catch (err) {
      item.previewError = String(err);
      if (previewState.items[previewState.activeIdx] === item) {
        renderPreviewStage();
      }
    }
  }
}

async function submitMediaPreview() {
  if (previewState.sending || !previewState.items.length || !state.activeJid) return;
  const cur = previewState.items[previewState.activeIdx];
  if (cur && cur.kind !== "audio") {
    cur.caption = el.previewCaption.value;
  }
  previewState.sending = true;
  renderMediaPreview();

  const itemsToSend = [...previewState.items];
  try {
    for (const item of itemsToSend) {
      const cap = item.caption && item.caption.trim() ? item.caption.trim() : null;
      if (item.file) {
        await sendBrowserFile(item.file, cap);
      } else if (item.path) {
        const sent = await invoke("send_local_file", {
          accountId: state.activeAccountId,
          chatJid: state.activeJid,
          path: item.path,
          caption: cap,
        });
        appendMessageBubble(sent);
        el.messageList.scrollTop = el.messageList.scrollHeight;
        await refreshChats();
      }
    }
    closeMediaPreview();
  } catch (err) {
    previewState.sending = false;
    renderMediaPreview();
    alert("Send failed: " + err);
  }
}

el.previewCancel.addEventListener("click", closeMediaPreview);
el.previewClose.addEventListener("click", closeMediaPreview);
el.previewSend.addEventListener("click", submitMediaPreview);
el.previewCaption.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    submitMediaPreview();
  } else if (e.key === "Escape") {
    e.preventDefault();
    closeMediaPreview();
  }
});

async function sendBrowserFile(file, caption = null) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      const b64 = comma >= 0 ? result.slice(comma + 1) : result;
      try {
        let sent;
        if (file.type && file.type.startsWith("image/")) {
          sent = await invoke("send_image", {
            accountId: state.activeAccountId,
            chatJid: state.activeJid,
            dataBase64: b64,
            mime: file.type,
            caption,
          });
        } else if (file.type && file.type.startsWith("video/")) {
          sent = await invoke("send_video", {
            accountId: state.activeAccountId,
            chatJid: state.activeJid,
            dataBase64: b64,
            mime: file.type,
            caption,
          });
        } else {
          sent = await invoke("send_document", {
            accountId: state.activeAccountId,
            chatJid: state.activeJid,
            dataBase64: b64,
            fileName: file.name || "document",
            mime: file.type || "application/octet-stream",
            caption,
          });
        }
        appendMessageBubble(sent);
        el.messageList.scrollTop = el.messageList.scrollHeight;
        await refreshChats();
        resolve(sent);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsDataURL(file);
  });
}

el.fileInput.addEventListener("change", () => {
  const files = el.fileInput.files ? Array.from(el.fileInput.files) : [];
  el.fileInput.value = "";
  if (!files.length || !state.activeJid) return;
  openPreviewFromBrowserFiles(files);
});

el.msgInput.addEventListener("paste", (e) => {
  if (!state.activeJid) return;
  const files = e.clipboardData && e.clipboardData.files;
  if (files && files.length > 0) {
    e.preventDefault();
    openPreviewFromBrowserFiles(files);
  }
});

el.micBtn.addEventListener("click", async () => {
  if (!state.activeJid) return;
  if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
    state.mediaRecorder.stop();
    el.micBtn.classList.remove("recording");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported("audio/ogg; codecs=opus")
      ? "audio/ogg; codecs=opus"
      : "audio/webm";
    const rec = new MediaRecorder(stream, { mimeType: mime });
    state.audioChunks = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) state.audioChunks.push(e.data);
    };
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(state.audioChunks, { type: mime });
      const reader = new FileReader();
      reader.onload = async () => {
        const res = String(reader.result || "");
        const b64 = res.slice(res.indexOf(",") + 1);
        try {
          const sent = await invoke("send_audio", {
            accountId: state.activeAccountId,
            chatJid: state.activeJid,
            dataBase64: b64,
            mime,
            ptt: true,
          });
          appendMessageBubble(sent);
          el.messageList.scrollTop = el.messageList.scrollHeight;
          await refreshChats();
        } catch (err) {
          alert("Voice note failed: " + err);
        }
      };
      reader.readAsDataURL(blob);
    };
    rec.start();
    state.mediaRecorder = rec;
    el.micBtn.classList.add("recording");
  } catch (err) {
    alert("Mic permission/recording failed: " + err);
  }
});

el.locBtn.addEventListener("click", () => {
  if (!state.activeJid) return;
  el.locLat.value = "";
  el.locLng.value = "";
  el.locName.value = "";
  el.locModal.classList.remove("hidden");
  el.locLat.focus();
});

el.locLat.addEventListener("paste", (e) => {
  const txt = (e.clipboardData || window.clipboardData).getData("text");
  const m = txt.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (m) {
    e.preventDefault();
    el.locLat.value = m[1];
    el.locLng.value = m[2];
  }
});

el.locCancel.addEventListener("click", () => el.locModal.classList.add("hidden"));
el.locSend.addEventListener("click", async () => {
  const lat = parseFloat(el.locLat.value.trim());
  const lng = parseFloat(el.locLng.value.trim());
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    alert("Invalid latitude/longitude");
    return;
  }
  el.locModal.classList.add("hidden");
  try {
    const sent = await invoke("send_location", {
      accountId: state.activeAccountId,
      chatJid: state.activeJid,
      latitude: lat,
      longitude: lng,
      name: el.locName.value.trim() || null,
    });
    appendMessageBubble(sent);
    el.messageList.scrollTop = el.messageList.scrollHeight;
    await refreshChats();
  } catch (err) {
    alert("Location send failed: " + err);
  }
});

el.pollBtn.addEventListener("click", () => {
  if (!state.activeJid) return;
  el.pollQuestion.value = "";
  el.pollOptions.value = "";
  el.pollMulti.checked = false;
  el.pollModal.classList.remove("hidden");
  el.pollQuestion.focus();
});

el.pollCancel.addEventListener("click", () => el.pollModal.classList.add("hidden"));
el.pollSend.addEventListener("click", async () => {
  const question = el.pollQuestion.value.trim();
  const options = el.pollOptions.value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!question || options.length < 2) {
    alert("Enter a question and at least 2 options");
    return;
  }
  el.pollModal.classList.add("hidden");
  try {
    const sent = await invoke("send_poll", {
      accountId: state.activeAccountId,
      chatJid: state.activeJid,
      question,
      options,
      allowMultiple: el.pollMulti.checked,
    });
    appendMessageBubble(sent);
    el.messageList.scrollTop = el.messageList.scrollHeight;
    await refreshChats();
  } catch (err) {
    alert("Poll send failed: " + err);
  }
});

el.addAccountCancel.addEventListener("click", () => el.addAccountModal.classList.add("hidden"));
el.addAccountGo.addEventListener("click", async () => {
  const label = el.addAccountLabel.value.trim() || "Account";
  el.addAccountModal.classList.add("hidden");
  try {
    const info = await invoke("add_account", { label });
    await switchToAccount(info.id);
  } catch (err) {
    alert("Add account failed: " + err);
  }
});

function openLockModal(mode) {
  state.lockMode = mode;
  el.lockPinInput.value = "";
  if (mode === "unlock") {
    el.lockTitle.textContent = "App Locked";
    el.lockDesc.textContent = "Enter your PIN to unlock ZapiRust";
    el.lockSubmit.textContent = "Unlock";
    el.lockCancel.classList.add("hidden");
    el.lockClear.classList.add("hidden");
  } else {
    el.lockTitle.textContent = "Set App Lock PIN";
    el.lockDesc.textContent = "Enter a new PIN (or Remove PIN)";
    el.lockSubmit.textContent = "Save PIN";
    el.lockCancel.classList.remove("hidden");
    el.lockClear.classList.remove("hidden");
  }
  el.lockModal.classList.remove("hidden");
  el.lockPinInput.focus();
}

el.pinLockBtn.addEventListener("click", () => openLockModal("setup"));
el.lockCancel.addEventListener("click", () => el.lockModal.classList.add("hidden"));
el.lockClear.addEventListener("click", async () => {
  await invoke("set_app_pin", { pin: null });
  el.lockModal.classList.add("hidden");
});
el.lockSubmit.addEventListener("click", async () => {
  const pin = el.lockPinInput.value.trim();
  if (!pin) return;
  if (state.lockMode === "unlock") {
    const ok = await invoke("verify_app_pin", { pin });
    if (ok) {
      el.lockModal.classList.add("hidden");
    } else {
      alert("Wrong PIN");
      el.lockPinInput.value = "";
    }
  } else {
    await invoke("set_app_pin", { pin });
    el.lockModal.classList.add("hidden");
  }
});

el.searchInput.addEventListener("input", () => {
  state.searchQuery = el.searchInput.value;
  refreshChats();
});

el.navTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-tab");
  if (!btn) return;
  const tab = btn.dataset.tab;
  if (!tab || tab === state.activeTab) return;
  state.activeTab = tab;
  for (const b of el.navTabs.querySelectorAll(".nav-tab")) {
    b.classList.toggle("active", b.dataset.tab === tab);
  }
  refreshChats();
});

el.newChatBtn.addEventListener("click", () => {
  el.newChatPhone.value = "";
  el.newChatModal.classList.remove("hidden");
  el.newChatPhone.focus();
});

async function refreshContactsModal() {
  const active = state.accounts.find((a) => a.is_active);
  el.contactsTitle.textContent = active ? `Contacts (${active.label})` : "Contacts";
  const list = await invoke("list_contacts", {
    accountId: state.activeAccountId,
    query: el.contactsSearch.value.trim() || null,
  });
  el.contactsList.innerHTML = "";
  if (list.length === 0) {
    const empty = document.createElement("div");
    empty.style.padding = "16px";
    empty.style.color = "var(--muted)";
    empty.style.textAlign = "center";
    empty.textContent = "No contacts in this session yet.";
    el.contactsList.append(empty);
    return;
  }
  for (const c of list) {
    const item = document.createElement("div");
    item.className = "chat-item";
    item.onclick = () => {
      el.contactsModal.classList.add("hidden");
      selectChat(c.jid, c.name, c.avatar_url);
    };
    const av = document.createElement("div");
    av.className = "avatar";
    renderAvatar(av, c.name, c.avatar_url);

    const info = document.createElement("div");
    info.className = "chat-info";
    const nm = document.createElement("div");
    nm.className = "chat-name";
    nm.textContent = c.name + (c.is_saved ? "" : " (push)");
    const sub = document.createElement("div");
    sub.className = "chat-preview";
    sub.textContent = c.jid.split("@")[0];
    info.append(nm, sub);
    item.append(av, info);
    el.contactsList.append(item);
  }
}

el.contactsBtn.addEventListener("click", async () => {
  el.contactsSearch.value = "";
  el.contactAddPhone.value = "";
  el.contactAddName.value = "";
  el.contactsModal.classList.remove("hidden");
  await refreshContactsModal();
  el.contactsSearch.focus();
});

el.contactsClose.addEventListener("click", () => el.contactsModal.classList.add("hidden"));
el.contactsSearch.addEventListener("input", refreshContactsModal);
el.contactAddBtn.addEventListener("click", async () => {
  const phone = el.contactAddPhone.value.trim();
  const name = el.contactAddName.value.trim();
  if (!phone || !name) return;
  try {
    await invoke("save_contact", {
      accountId: state.activeAccountId,
      phoneOrJid: phone,
      name,
    });
    el.contactAddPhone.value = "";
    el.contactAddName.value = "";
    await refreshContactsModal();
    await refreshChats();
  } catch (err) {
    alert("Save contact failed: " + err);
  }
});

el.logoutBtn.addEventListener("click", async () => {
  const ok = await showConfirm("Logout", "Logout and unlink this device from WhatsApp?", true, "Logout");
  if (!ok) return;
  state.activeJid = null;
  state.activeChat = null;
  setReplyTarget(null);
  el.chatView.classList.add("hidden");
  el.emptyState.classList.remove("hidden");
  try {
    await invoke("logout", { accountId: state.activeAccountId });
  } catch (err) {
    alert("Logout failed: " + err);
  }
});

el.newChatCancel.addEventListener("click", () => {
  el.newChatModal.classList.add("hidden");
});

el.newChatGo.addEventListener("click", () => {
  const digits = el.newChatPhone.value.replace(/\D/g, "");
  if (!digits) return;
  const jid = `${digits}@s.whatsapp.net`;
  el.newChatModal.classList.add("hidden");
  selectChat(jid, digits);
});

async function init() {
  const locked = await invoke("has_app_pin");
  if (locked) openLockModal("unlock");

  await listen("wa:status", async (e) => {
    await refreshAccounts();
    if (e.payload.account_id === state.activeAccountId) {
      setStatus(e.payload.status);
    }
  });
  await listen("wa:qr", (e) => {
    if (e.payload.account_id === state.activeAccountId) {
      setStatus("qr", e.payload.qr_svg);
    }
  });
  await listen("wa:sync", async (e) => {
    await refreshAccounts();
    if (e.payload.account_id === state.activeAccountId) {
      await refreshChats();
      if (state.activeJid && state.activeJid !== "status@broadcast") {
        const msgs = await invoke("get_messages", {
          accountId: state.activeAccountId,
          chatJid: state.activeJid,
          limit: 100 + state.msgOffset,
          offset: 0,
        });
        renderMessages(msgs);
      }
    }
  });
  await listen("wa:call", async (e) => {
    if (e.payload.account_id === state.activeAccountId && state.activeTab === "calls") {
      await refreshChats();
    }
  });
  await listen("wa:message", async (e) => {
    const { account_id, message: msg } = e.payload;
    await refreshAccounts();
    if (account_id !== state.activeAccountId) return;
    if (msg.chat_jid === state.activeJid) {
      appendMessageBubble(msg);
      el.messageList.scrollTop = el.messageList.scrollHeight;
      await invoke("mark_read", {
        accountId: state.activeAccountId,
        chatJid: msg.chat_jid,
      });
    }
    await refreshChats();
  });
  await listen("wa:receipt", (e) => {
    const r = e.payload;
    if (r.account_id !== state.activeAccountId || r.chat_jid !== state.activeJid) return;
    const tk = formatTicks(r.status);
    for (const id of r.msg_ids) {
      const row = el.messageList.querySelector(`[data-msg-id="${CSS.escape(id)}"]`);
      const tickEl = row && row.querySelector(".ticks");
      if (tickEl) {
        tickEl.className = tk.cls;
        tickEl.innerHTML = tk.html;
      }
    }
  });
  await listen("wa:reaction", (e) => {
    const r = e.payload;
    if (r.account_id !== state.activeAccountId || r.chat_jid !== state.activeJid) return;
    const row = el.messageList.querySelector(`[data-msg-id="${CSS.escape(r.msg_id)}"]`);
    const box = row && row.querySelector(".reactions-display");
    if (box) renderReactions(box, r.reactions_json);
  });
  await listen("wa:typing", (e) => {
    const t = e.payload;
    if (t.account_id !== state.activeAccountId || t.chat_jid !== state.activeJid) return;
    clearTimeout(state.typingTimer);
    if (t.is_typing) {
      el.activeJid.textContent = "typing...";
      state.typingTimer = setTimeout(() => {
        if (state.activeJid === t.chat_jid) el.activeJid.textContent = t.chat_jid;
      }, 5000);
    } else {
      el.activeJid.textContent = t.chat_jid;
    }
  });
  await listen("wa:msg_updated", (e) => {
    const upd = e.payload;
    if (upd.account_id !== state.activeAccountId || upd.chat_jid !== state.activeJid) return;
    const row = el.messageList.querySelector(`[data-msg-id="${CSS.escape(upd.id)}"]`);
    if (row) {
      const body = row.querySelector(".msg-body");
      if (body) {
        body.innerHTML = formatWhatsAppText(upd.text);
        if (upd.msg_type === "deleted") body.classList.add("msg-deleted");
      }
      if (upd.edited && !row.querySelector(".edited-tag")) {
        const footer = row.querySelector(".msg-footer");
        const time = row.querySelector(".msg-time");
        if (footer && time) {
          const ed = document.createElement("span");
          ed.className = "edited-tag";
          ed.textContent = "edited";
          footer.insertBefore(ed, time);
        }
      }
    }
  });
  await listen("wa:msg_deleted", (e) => {
    const del = e.payload;
    if (del.account_id !== state.activeAccountId || del.chat_jid !== state.activeJid) return;
    const row = el.messageList.querySelector(`[data-msg-id="${CSS.escape(del.id)}"]`);
    if (row) row.remove();
  });

  await listen("app:drag-enter", () => {
    if (state.activeJid && !state.activeJid.endsWith("@newsletter") && state.activeJid !== "status@broadcast") {
      el.dropOverlay.classList.remove("hidden");
    }
  });
  await listen("app:drag-leave", () => {
    el.dropOverlay.classList.add("hidden");
  });
  await listen("app:file-drop", async (e) => {
    el.dropOverlay.classList.add("hidden");
    if (!state.activeJid || state.activeJid.endsWith("@newsletter") || state.activeJid === "status@broadcast") {
      return;
    }
    const paths = e.payload || [];
    await openPreviewFromLocalPaths(paths);
  });

  await refreshAccounts();
  const snap = await invoke("get_status", { accountId: state.activeAccountId });
  setStatus(snap.status, snap.qr_svg);
  await refreshChats();
}

const ctxMenu = document.createElement("div");
ctxMenu.className = "ctx-menu hidden";
document.body.append(ctxMenu);

function hideCtxMenu() {
  ctxMenu.classList.add("hidden");
}
document.addEventListener("click", hideCtxMenu);
document.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  hideCtxMenu();
  ctxMenu.innerHTML = "";

  const items = [];
  const selected = window.getSelection()?.toString() || "";
  if (selected) {
    items.push({
      label: "Copy",
      action: () => navigator.clipboard?.writeText(selected),
    });
  }

  const targetInput = e.target.closest("textarea, input[type='text'], input[type='search']");
  if (targetInput && navigator.clipboard?.readText) {
    items.push({
      label: "Paste",
      action: async () => {
        try {
          const clip = await navigator.clipboard.readText();
          const start = targetInput.selectionStart ?? targetInput.value.length;
          const end = targetInput.selectionEnd ?? targetInput.value.length;
          targetInput.setRangeText(clip, start, end, "end");
          targetInput.dispatchEvent(new Event("input", { bubbles: true }));
        } catch {}
      },
    });
  }

  const row = e.target.closest(".msg-row");
  if (row) {
    const bodyText = row.querySelector(".msg-body")?.innerText || "";
    if (!selected && bodyText) {
      items.push({
        label: "Copy message",
        action: () => navigator.clipboard?.writeText(bodyText),
      });
    }
    const replyBtn = row.querySelector(".bubble-actions .act-btn:nth-child(6)");
    if (replyBtn) items.push({ label: "Reply", action: () => replyBtn.click() });
    for (const btn of row.querySelectorAll(".bubble-actions .act-btn")) {
      if (btn.textContent === "Edit") {
        items.push({ label: "Edit", action: () => btn.click() });
      } else if (btn.textContent === "Unsend") {
        items.push({ label: "Delete for everyone", danger: true, action: () => btn.click() });
      } else if (btn.textContent === "Del") {
        items.push({ label: "Delete for me", danger: true, action: () => btn.click() });
      }
    }
  }

  if (items.length === 0) return;

  for (const it of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ctx-item" + (it.danger ? " danger" : "");
    b.textContent = it.label;
    b.onclick = () => {
      hideCtxMenu();
      it.action();
    };
    ctxMenu.append(b);
  }

  ctxMenu.classList.remove("hidden");
  const mw = ctxMenu.offsetWidth || 160;
  const mh = ctxMenu.offsetHeight || 120;
  const x = Math.min(e.clientX, window.innerWidth - mw - 8);
  const y = Math.min(e.clientY, window.innerHeight - mh - 8);
  ctxMenu.style.left = `${Math.max(4, x)}px`;
  ctxMenu.style.top = `${Math.max(4, y)}px`;
});

const THEME_KEY = "zapirust:theme";
const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem(THEME_KEY, next);
  if (el.themeBtn) {
    el.themeBtn.innerHTML = next === "light" ? MOON_SVG : SUN_SVG;
    el.themeBtn.title = next === "light" ? "Switch to Dark theme" : "Switch to Light theme";
  }
}

applyTheme(localStorage.getItem(THEME_KEY) || "dark");
if (el.themeBtn) {
  el.themeBtn.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    applyTheme(cur === "light" ? "dark" : "light");
  });
}

document.addEventListener("keydown", (e) => {
  if (!el.statusViewerModal.classList.contains("hidden")) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeStatusViewer();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      nextStatusItem();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      prevStatusItem();
    } else if (e.key === " ") {
      e.preventDefault();
      svState.paused = !svState.paused;
      renderStatusViewerItem();
    }
    return;
  }

  if (e.key === "Escape") {
    ctxMenu.classList.add("hidden");
    if (!el.dialogModal.classList.contains("hidden")) {
      el.dialogCancel.click();
      return;
    }
    if (!el.qrModal.classList.contains("hidden")) {
      el.qrModal.classList.add("hidden");
      return;
    }
    if (!el.mediaPreviewModal.classList.contains("hidden")) {
      closeMediaPreview();
      return;
    }
    for (const m of [el.newChatModal, el.locModal, el.pollModal, el.addAccountModal, el.contactsModal]) {
      if (m && !m.classList.contains("hidden")) {
        m.classList.add("hidden");
        return;
      }
    }
    if (state.replyTo) {
      setReplyTarget(null);
      return;
    }
    if (state.editingMsg) {
      setEditTarget(null);
      el.msgInput.value = "";
      autoResizeComposer();
      return;
    }
  }

  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "f")) {
    e.preventDefault();
    el.searchInput.focus();
    el.searchInput.select();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
    e.preventDefault();
    el.newChatBtn.click();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key >= "1" && e.key <= "9") {
    const idx = Number(e.key) - 1;
    if (state.accounts && state.accounts[idx]) {
      e.preventDefault();
      switchToAccount(state.accounts[idx].id);
    }
    return;
  }

  if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && state.chats.length > 0) {
    e.preventDefault();
    const curIdx = state.chats.findIndex((c) => c.jid === state.activeJid);
    const delta = e.key === "ArrowDown" ? 1 : -1;
    const nextIdx = curIdx < 0 ? 0 : (curIdx + delta + state.chats.length) % state.chats.length;
    const target = state.chats[nextIdx];
    if (target) selectChat(target.jid, target.name, target.avatar_url, target);
  }
});

init();

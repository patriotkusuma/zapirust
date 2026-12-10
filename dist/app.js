const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const openerApi = window.__TAURI__.opener;

const state = {
  accounts: [],
  activeAccountId: null,
  activeTab: "chats",
  chats: [],
  statusUpdates: [],
  statusThumbs: {},
  callLogs: [],
  searchHits: [],
  activeJid: null,
  activeChat: null,
  hibernatedJid: null,
  hibernatedChat: null,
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
  drafts: {},
  starredIds: new Set(),
  pinnedIds: new Set(),
  renderedMessages: [],
  selectSeq: 0,
  presenceMap: {},
  labels: [],
  chatLabels: [],
  activeLabelFilter: null,
  activeQuickFilter: null,
  quickReplies: [],
  newsletters: [],
  groupParticipants: {},
  pendingMentions: [],
  viewedOnceIds: new Set(),
  findMatches: [],
  findIdx: -1,
  psBgArgb: 0xFF075E54,
};

const el = {
  accountBar: document.getElementById("account-bar"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
  searchInput: document.getElementById("search-input"),
  navTabs: document.getElementById("nav-tabs"),
  chatList: document.getElementById("chat-list"),
  emptyState: document.getElementById("empty-state"),
  connBanner: document.getElementById("conn-banner"),
  emptyDesc: document.getElementById("empty-desc"),
  emptyLinkBtn: document.getElementById("empty-link-btn"),
  statusMainPane: document.getElementById("status-main-pane"),
  statusMainPostBtn: document.getElementById("status-main-post-btn"),
  statusMainMyList: document.getElementById("status-main-my-list"),
  statusMainRecentGrid: document.getElementById("status-main-recent-grid"),
  chatView: document.getElementById("chat-view"),
  activeAvatar: document.getElementById("active-avatar"),
  chatMetaBtn: document.getElementById("chat-meta-btn"),
  activeName: document.getElementById("active-name"),
  activeJid: document.getElementById("active-jid"),
  chatInfoBtn: document.getElementById("chat-info-btn"),
  chatMenuBtn: document.getElementById("chat-menu-btn"),
  chatMenuPopover: document.getElementById("chat-menu-popover"),
  menuChatFind: document.getElementById("menu-chat-find"),
  menuChatSync: document.getElementById("menu-chat-sync"),
  menuChatPin: document.getElementById("menu-chat-pin"),
  menuChatMute: document.getElementById("menu-chat-mute"),
  menuChatArchive: document.getElementById("menu-chat-archive"),
  menuChatLock: document.getElementById("menu-chat-lock"),
  menuChatLabels: document.getElementById("menu-chat-labels"),
  menuExportTxt: document.getElementById("menu-export-txt"),
  menuExportJson: document.getElementById("menu-export-json"),
  menuClearChat: document.getElementById("menu-clear-chat"),
  menuDeleteChat: document.getElementById("menu-delete-chat"),
  sidebarMenuBtn: document.getElementById("sidebar-menu-btn"),
  sidebarMenuPopover: document.getElementById("sidebar-menu-popover"),
  menuChannelsBtn: document.getElementById("menu-channels-btn"),
  menuCommunitiesBtn: document.getElementById("menu-communities-btn"),
  menuBusinessBtn: document.getElementById("menu-business-btn"),
  menuLabelsBtn: document.getElementById("menu-labels-btn"),
  menuQrMgrBtn: document.getElementById("menu-qr-mgr-btn"),
  menuShortcutsBtn: document.getElementById("menu-shortcuts-btn"),
  inchatFindBar: document.getElementById("inchat-find-bar"),
  inchatFindInput: document.getElementById("inchat-find-input"),
  inchatFindCount: document.getElementById("inchat-find-count"),
  inchatFindPrev: document.getElementById("inchat-find-prev"),
  inchatFindNext: document.getElementById("inchat-find-next"),
  inchatFindClose: document.getElementById("inchat-find-close"),
  pinnedMsgBar: document.getElementById("pinned-msg-bar"),
  messageList: document.getElementById("message-list"),
  scrollBottomBtn: document.getElementById("scroll-bottom-btn"),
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
  composerSuggest: document.getElementById("composer-suggest"),
  composer: document.getElementById("composer"),
  emojiBtn: document.getElementById("emoji-btn"),
  attachMenuBtn: document.getElementById("attach-menu-btn"),
  attachPopover: document.getElementById("attach-popover"),
  attachBtn: document.getElementById("att-file-btn"),
  micBtn: document.getElementById("mic-btn"),
  ptvBtn: document.getElementById("att-ptv-btn"),
  locBtn: document.getElementById("att-loc-btn"),
  pollBtn: document.getElementById("att-poll-btn"),
  attQrBtn: document.getElementById("att-qr-btn"),
  fileInput: document.getElementById("file-input"),
  msgInput: document.getElementById("msg-input"),
  pickerPopover: document.getElementById("picker-popover"),
  pickerClose: document.getElementById("picker-close"),
  emojiSearch: document.getElementById("emoji-search"),
  emojiGrid: document.getElementById("emoji-grid"),
  gifSearch: document.getElementById("gif-search"),
  gifUploadBtn: document.getElementById("gif-upload-btn"),
  gifFileInput: document.getElementById("gif-file-input"),
  gifGrid: document.getElementById("gif-grid"),
  stickerUploadBtn: document.getElementById("sticker-upload-btn"),
  stickerSyncBtn: document.getElementById("sticker-sync-btn"),
  stickerFileInput: document.getElementById("sticker-file-input"),
  stickerGrid: document.getElementById("sticker-grid"),
  vnBar: document.getElementById("vn-bar"),
  vnCancel: document.getElementById("vn-cancel"),
  vnTimer: document.getElementById("vn-timer"),
  vnPause: document.getElementById("vn-pause"),
  vnSend: document.getElementById("vn-send"),
  ptvModal: document.getElementById("ptv-modal"),
  ptvClose: document.getElementById("ptv-close"),
  ptvLiveVideo: document.getElementById("ptv-live-video"),
  ptvTimer: document.getElementById("ptv-timer"),
  ptvCancel: document.getElementById("ptv-cancel"),
  ptvRecordBtn: document.getElementById("ptv-record-btn"),
  ptvSendBtn: document.getElementById("ptv-send-btn"),
  settingsBtn: document.getElementById("menu-settings-btn"),
  settingsModal: document.getElementById("settings-modal"),
  settingsClose: document.getElementById("settings-close"),
  settingsNav: document.getElementById("settings-nav"),
  setAutostart: document.getElementById("set-autostart"),
  setFontSize: document.getElementById("set-font-size"),
  setWallpaper: document.getElementById("set-wallpaper"),
  setShortcutsBtn: document.getElementById("set-shortcuts-btn"),
  setPushName: document.getElementById("set-push-name"),
  setPushSave: document.getElementById("set-push-save"),
  setAboutText: document.getElementById("set-about-text"),
  setAboutSave: document.getElementById("set-about-save"),
  setDisableLinkPreviews: document.getElementById("set-disable-link-previews"),
  setTenorKey: document.getElementById("set-tenor-key"),
  setTenorSave: document.getElementById("set-tenor-save"),
  setBlockPhone: document.getElementById("set-block-phone"),
  setBlockBtn: document.getElementById("set-block-btn"),
  setBlocklist: document.getElementById("set-blocklist"),
  setCacheStats: document.getElementById("set-cache-stats"),
  setClearCache: document.getElementById("set-clear-cache"),
  setRamStats: document.getElementById("set-ram-stats"),
  setOptimizeRam: document.getElementById("set-optimize-ram"),
  setRamHibernate: document.getElementById("set-ram-hibernate"),
  setThemeToggle: document.getElementById("set-theme-toggle"),
  setLanguage: document.getElementById("set-language"),
  setThemeGrid: document.getElementById("set-theme-grid"),
  customThemeBox: document.getElementById("custom-theme-box"),
  ctAccent: document.getElementById("ct-accent"),
  ctBgDeep: document.getElementById("ct-bg-deep"),
  ctBgSidebar: document.getElementById("ct-bg-sidebar"),
  ctBgPanel: document.getElementById("ct-bg-panel"),
  ctBubbleOut: document.getElementById("ct-bubble-out"),
  ctBubbleIn: document.getElementById("ct-bubble-in"),
  ctResetBtn: document.getElementById("ct-reset-btn"),
  ctImportBtn: document.getElementById("ct-import-btn"),
  ctExportBtn: document.getElementById("ct-export-btn"),
  setPinBtn: document.getElementById("set-pin-btn"),
  setAvatarUpload: document.getElementById("set-avatar-upload"),
  setAvatarRemove: document.getElementById("set-avatar-remove"),
  setAvatarInput: document.getElementById("set-avatar-input"),
  setNotifSound: document.getElementById("set-notif-sound"),
  setTestSound: document.getElementById("set-test-sound"),
  setAutoMedia: document.getElementById("set-auto-media"),
  qrModal: document.getElementById("qr-modal"),
  qrContainer: document.getElementById("qr-container"),
  qrClose: document.getElementById("qr-close"),
  pairPhoneInput: document.getElementById("pair-phone-input"),
  pairCodeBtn: document.getElementById("pair-code-btn"),
  pairCodeDisplay: document.getElementById("pair-code-display"),
  statusViewerModal: document.getElementById("status-viewer-modal"),
  svBars: document.getElementById("sv-bars"),
  svAvatar: document.getElementById("sv-avatar"),
  svName: document.getElementById("sv-name"),
  svTime: document.getElementById("sv-time"),
  svCounter: document.getElementById("sv-counter"),
  svDelete: document.getElementById("sv-delete"),
  svPause: document.getElementById("sv-pause"),
  svClose: document.getElementById("sv-close"),
  svPrev: document.getElementById("sv-prev"),
  svNext: document.getElementById("sv-next"),
  svStage: document.getElementById("sv-stage"),
  svCaption: document.getElementById("sv-caption"),
  svReplyRow: document.getElementById("sv-reply-row"),
  svReplyInput: document.getElementById("sv-reply-input"),
  svReplySend: document.getElementById("sv-reply-send"),
  toastContainer: document.getElementById("toast-container"),
  dialogModal: document.getElementById("dialog-modal"),
  dialogTitle: document.getElementById("dialog-title"),
  dialogMessage: document.getElementById("dialog-message"),
  dialogInput: document.getElementById("dialog-input"),
  dialogCancel: document.getElementById("dialog-cancel"),
  dialogOk: document.getElementById("dialog-ok"),
  starredBtn: document.getElementById("menu-starred-btn"),
  newChatBtn: document.getElementById("new-chat-btn"),
  ncTabDm: document.getElementById("nc-tab-dm"),
  ncTabGroup: document.getElementById("nc-tab-group"),
  ncTabJoin: document.getElementById("nc-tab-join"),
  ncDmPane: document.getElementById("nc-dm-pane"),
  ncGroupPane: document.getElementById("nc-group-pane"),
  ncJoinPane: document.getElementById("nc-join-pane"),
  ncJoinInput: document.getElementById("nc-join-input"),
  newChatCheckBtn: document.getElementById("new-chat-check-btn"),
  newChatCheckRes: document.getElementById("new-chat-check-res"),
  newGroupSubject: document.getElementById("new-group-subject"),
  newGroupPhones: document.getElementById("new-group-phones"),
  infoModal: document.getElementById("info-modal"),
  infoClose: document.getElementById("info-close"),
  infoTitle: document.getElementById("info-title"),
  infoGroupBox: document.getElementById("info-group-box"),
  infoGroupSubject: document.getElementById("info-group-subject"),
  infoGroupRename: document.getElementById("info-group-rename"),
  infoGroupDescInput: document.getElementById("info-group-desc-input"),
  infoGroupDescSave: document.getElementById("info-group-desc-save"),
  infoGroupPhotoBtn: document.getElementById("info-group-photo-btn"),
  infoGroupPhotoRemove: document.getElementById("info-group-photo-remove"),
  infoGroupPhotoInput: document.getElementById("info-group-photo-input"),
  infoGroupDesc: document.getElementById("info-group-desc"),
  infoGrpAnnounce: document.getElementById("info-grp-announce"),
  infoGrpLocked: document.getElementById("info-grp-locked"),
  infoGrpApproval: document.getElementById("info-grp-approval"),
  infoEphemeral: document.getElementById("info-ephemeral"),
  infoInviteRow: document.getElementById("info-invite-row"),
  infoInviteLink: document.getElementById("info-invite-link"),
  infoInviteCopy: document.getElementById("info-invite-copy"),
  infoInviteRevoke: document.getElementById("info-invite-revoke"),
  infoAddPhone: document.getElementById("info-add-phone"),
  infoAddBtn: document.getElementById("info-add-btn"),
  infoRequestsBox: document.getElementById("info-requests-box"),
  infoMembers: document.getElementById("info-members"),
  infoCatalogBox: document.getElementById("info-catalog-box"),
  infoCatalogLoad: document.getElementById("info-catalog-load"),
  infoBusinessOpen: document.getElementById("info-business-open"),
  infoCatalogList: document.getElementById("info-catalog-list"),
  infoLabelsBox: document.getElementById("info-labels-box"),
  infoSharedList: document.getElementById("info-shared-list"),
  infoClearChat: document.getElementById("info-clear-chat"),
  infoLeaveGroup: document.getElementById("info-leave-group"),
  infoDeleteChat: document.getElementById("info-delete-chat"),
  forwardModal: document.getElementById("forward-modal"),
  forwardClose: document.getElementById("forward-close"),
  forwardSearch: document.getElementById("forward-search"),
  forwardList: document.getElementById("forward-list"),
  starredModal: document.getElementById("starred-modal"),
  starredClose: document.getElementById("starred-close"),
  starredList: document.getElementById("starred-list"),
  postStatusModal: document.getElementById("post-status-modal"),
  psClose: document.getElementById("ps-close"),
  psText: document.getElementById("ps-text"),
  psBgRow: document.getElementById("ps-bg-row"),
  psMediaBtn: document.getElementById("ps-media-btn"),
  psMediaName: document.getElementById("ps-media-name"),
  psFileInput: document.getElementById("ps-file-input"),
  psCancel: document.getElementById("ps-cancel"),
  psSend: document.getElementById("ps-send"),
  communitiesModal: document.getElementById("communities-modal"),
  communitiesClose: document.getElementById("communities-close"),
  commCreateName: document.getElementById("comm-create-name"),
  commCreateDesc: document.getElementById("comm-create-desc"),
  commCreateBtn: document.getElementById("comm-create-btn"),
  communitiesList: document.getElementById("communities-list"),
  lightboxModal: document.getElementById("lightbox-modal"),
  lbTitle: document.getElementById("lb-title"),
  lbDownload: document.getElementById("lb-download"),
  lbClose: document.getElementById("lb-close"),
  lbStage: document.getElementById("lb-stage"),
  contactsBtn: document.getElementById("menu-contacts-btn"),
  themeBtn: document.getElementById("menu-theme-btn"),
  pinLockBtn: document.getElementById("menu-pin-lock-btn"),
  quickTeamsBtn: document.getElementById("quick-teams-btn"),
  quickTeamsCfgBtn: document.getElementById("quick-teams-cfg-btn"),
  teamsBtn: document.getElementById("menu-teams-btn"),
  teamsModal: document.getElementById("teams-modal"),
  teamsClose: document.getElementById("teams-close"),
  teamsCancel: document.getElementById("teams-cancel"),
  teamsUrlInput: document.getElementById("teams-url-input"),
  teamsPresetCloud: document.getElementById("teams-preset-cloud"),
  teamsPresetLocal: document.getElementById("teams-preset-local"),
  teamsPresetDev: document.getElementById("teams-preset-dev"),
  teamsConnectBtn: document.getElementById("teams-connect-btn"),
  teamsError: document.getElementById("teams-error"),
  logoutBtn: document.getElementById("menu-logout-btn"),
  channelsModal: document.getElementById("channels-modal"),
  channelsClose: document.getElementById("channels-close"),
  chJoinInput: document.getElementById("ch-join-input"),
  chJoinBtn: document.getElementById("ch-join-btn"),
  chCreateName: document.getElementById("ch-create-name"),
  chCreateDesc: document.getElementById("ch-create-desc"),
  chCreateBtn: document.getElementById("ch-create-btn"),
  channelsList: document.getElementById("channels-list"),
  labelsModal: document.getElementById("labels-modal"),
  labelsClose: document.getElementById("labels-close"),
  lblNameInput: document.getElementById("lbl-name-input"),
  lblColorSelect: document.getElementById("lbl-color-select"),
  lblSaveBtn: document.getElementById("lbl-save-btn"),
  labelsList: document.getElementById("labels-list"),
  quickRepliesModal: document.getElementById("quick-replies-modal"),
  qrMgrClose: document.getElementById("qr-mgr-close"),
  qrShortcutInput: document.getElementById("qr-shortcut-input"),
  qrMessageInput: document.getElementById("qr-message-input"),
  qrKeywordsInput: document.getElementById("qr-keywords-input"),
  qrSaveBtn: document.getElementById("qr-save-btn"),
  qrMgrList: document.getElementById("qr-mgr-list"),
  shortcutsModal: document.getElementById("shortcuts-modal"),
  shortcutsClose: document.getElementById("shortcuts-close"),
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
  previewViewOnce: document.getElementById("preview-view-once"),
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
  businessModal: document.getElementById("business-modal"),
  bizClose: document.getElementById("biz-close"),
  bizTabCatalog: document.getElementById("biz-tab-catalog"),
  bizTabProfile: document.getElementById("biz-tab-profile"),
  bizTabOrder: document.getElementById("biz-tab-order"),
  bizPaneCatalog: document.getElementById("biz-pane-catalog"),
  bizPaneProfile: document.getElementById("biz-pane-profile"),
  bizPaneOrder: document.getElementById("biz-pane-order"),
  bizTargetInput: document.getElementById("biz-target-input"),
  bizTokenInput: document.getElementById("biz-token-input"),
  bizMyBtn: document.getElementById("biz-my-btn"),
  bizLoadBtn: document.getElementById("biz-load-btn"),
  bizProfileCard: document.getElementById("biz-profile-card"),
  bizCollectionsBar: document.getElementById("biz-collections-bar"),
  bizCatalogNote: document.getElementById("biz-catalog-note"),
  bizProductsGrid: document.getElementById("biz-products-grid"),
  bizLoadMoreBtn: document.getElementById("biz-load-more-btn"),
  bizEditDesc: document.getElementById("biz-edit-desc"),
  bizEditAddress: document.getElementById("biz-edit-address"),
  bizEditEmail: document.getElementById("biz-edit-email"),
  bizEditWebsites: document.getElementById("biz-edit-websites"),
  bizProfileSaveBtn: document.getElementById("biz-profile-save-btn"),
  bizOrdSeller: document.getElementById("biz-ord-seller"),
  bizOrdId: document.getElementById("biz-ord-id"),
  bizOrdToken: document.getElementById("biz-ord-token"),
  bizOrdFetchBtn: document.getElementById("biz-ord-fetch-btn"),
  bizOrdResult: document.getElementById("biz-ord-result"),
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

const LANG_KEY = "zapirust:lang";
const LANG_LOCALES = {
  en: "en-US",
  id: "id-ID",
  jv: "id-ID",
  ms: "ms-MY",
  ja: "ja-JP",
};

const I18N = {
  en: {
    "common.save": "Save",
    "menu.contacts": "Contacts & Address Book",
    "menu.starred": "Starred Messages",
    "menu.communities": "Communities",
    "menu.channels": "Channels (Join / Create)",
    "menu.business": "Business Catalog & Profile",
    "menu.labels": "Manage Chat Labels",
    "menu.quickReplies": "Quick Replies (/snippets)",
    "menu.shortcuts": "Keyboard Shortcuts (Ctrl+/)",
    "menu.cycleTheme": "Theme",
    "menu.appLock": "App Lock (PIN)",
    "menu.settings": "Settings & Preferences",
    "menu.logout": "Log out Active Account",
    "search.placeholder": "Search chats, contacts, or messages...",
    "tab.chats": "Chats",
    "tab.status": "Status",
    "tab.channels": "Channels",
    "tab.calls": "Calls",
    "status.title": "Status Updates",
    "status.subtitle": "Share text, photos, or videos with your WhatsApp contacts for 24 hours.",
    "status.postBtn": "Post Update",
    "chatMenu.find": "Find in Chat (Ctrl+F)",
    "chatMenu.sync": "Sync Older Messages",
    "chatMenu.pin": "Pin Chat",
    "chatMenu.unpin": "Unpin Chat",
    "chatMenu.mute": "Mute Notifications",
    "chatMenu.unmute": "Unmute Notifications",
    "chatMenu.archive": "Archive Chat",
    "chatMenu.unarchive": "Unarchive Chat",
    "chatMenu.lock": "Lock Chat",
    "chatMenu.unlock": "Unlock Chat",
    "chatMenu.labels": "Chat Labels...",
    "chatMenu.exportTxt": "Export Chat (.txt)",
    "chatMenu.exportJson": "Export Chat (.json)",
    "chatMenu.clear": "Clear Chat Messages",
    "chatMenu.delete": "Delete Chat",
    "composer.placeholder": "Message... (*bold*, / quick reply, @ mention)",
    "empty.connected": "Fast, native multi-account WhatsApp client. Select a conversation or start a new chat.",
    "empty.connecting": "Connecting to WhatsApp... QR code will appear automatically if this device is not linked yet.",
    "empty.qr": "This account is not linked yet. Scan the QR code with WhatsApp on your phone.",
    "empty.disconnected": "Session disconnected or logged out. Reconnect to generate a fresh QR code.",
    "empty.qrBtn": "Scan QR Code to Link Device",
    "empty.reconnectBtn": "Reconnect & Show QR",
    "conn.connecting": "Connecting...",
    "conn.qr": "Scan QR",
    "conn.connected": "Connected",
    "conn.logged_out": "Logged Out",
    "conn.error": "Error",
    "conn.disconnectedBanner": "Disconnected / Logged out: Click 'Scan QR' or 'Reconnect' to link again.",
    "folder.archived": "Archived Chats",
    "folder.locked": "Locked Chats",
    "folder.backArchived": "Back to Chats (Archived)",
    "folder.backLocked": "Back to Chats (Locked)",
    "folder.all": "All",
    "folder.unread": "Unread",
    "folder.favorites": "Favorites",
    "folder.joinChannels": "+ Join / Manage Channels",
    "folder.lockedPromptMsg": "Enter your App PIN to view Locked Chats",
    "folder.wrongPin": "Wrong PIN",
    "date.today": "Today",
    "date.yesterday": "Yesterday",
    "settings.title": "Settings",
    "settings.nav.profile": "Profile",
    "settings.nav.notifications": "Notifications & Media",
    "settings.nav.appearance": "Appearance",
    "settings.nav.privacy": "Privacy & Security",
    "settings.nav.system": "Storage & System",
    "settings.profile.title": "Profile",
    "settings.profile.sub": "Customize your visible display name, About bio, and avatar synced with WhatsApp.",
    "settings.profile.name": "Display Name",
    "settings.profile.about": "About Bio",
    "settings.profile.photo": "Profile Photo",
    "settings.profile.upload": "Upload Photo",
    "settings.profile.remove": "Remove Photo",
    "settings.media.title": "Notifications & Media",
    "settings.media.sub": "Control chimes for incoming messages and automatic media downloads.",
    "settings.media.sound": "Notification Sound Chime",
    "settings.media.soundSub": "Play subtle sound alert when unfocused or on background chats",
    "settings.media.test": "Test",
    "settings.media.auto": "Auto-Download Media",
    "settings.media.autoSub": "Automatically load photos, stickers, GIFs, and voice notes",
    "settings.app.title": "Appearance & Language",
    "settings.app.sub": "Switch ZapiRust original themes, build your own colors, and pick interface language.",
    "settings.app.language": "Language",
    "settings.app.languageSub": "Instant UI localization without restarting app",
    "settings.app.theme": "ZapiRust Original Themes",
    "settings.app.nextTheme": "Next Preset",
    "settings.app.custom": "Custom Theme",
    "settings.app.ctReset": "Reset",
    "settings.app.ctImport": "Import JSON",
    "settings.app.ctExport": "Copy JSON",
    "settings.app.fontSize": "Message Font Size",
    "settings.app.fontSizeSub": "Adjust reading comfort for chat bubbles",
    "settings.app.wallpaper": "Chat Wallpaper",
    "settings.app.wallpaperSub": "Choose backdrop style behind chat bubbles",
    "settings.privacy.title": "Privacy & Security",
    "settings.privacy.sub": "Manage PIN lock, link preview privacy sync, and blocked contacts.",
    "settings.privacy.linkPreview": "Disable WhatsApp Link Previews",
    "settings.privacy.linkPreviewSub": "Sync link preview privacy flag with your WhatsApp account",
    "settings.privacy.pin": "App Lock & Locked Chats PIN",
    "settings.privacy.pinSub": "Protect desktop window and Locked Chats folder",
    "settings.privacy.pinBtn": "Configure PIN",
    "settings.privacy.blocked": "Blocked Contacts",
    "settings.privacy.blockBtn": "Block",
    "settings.system.title": "Storage, Desktop & Integrations",
    "settings.system.sub": "Manage autostart, local disk usage, and Tenor GIF integration.",
    "settings.system.autostart": "Launch on Startup",
    "settings.system.autostartSub": "Automatically open ZapiRust when signing into your OS",
    "settings.system.cache": "Media Cache",
    "settings.system.clearCache": "Clear Media Cache",
    "settings.system.tenor": "Tenor GIF Search API Key",
    "settings.system.saveKey": "Save Key",
    "settings.system.shortcuts": "Keyboard Shortcuts",
    "settings.system.shortcutsSub": "Press Ctrl+/ anywhere to inspect shortcuts",
    "settings.system.shortcutsBtn": "View Shortcuts",
    "settings.system.ram": "Engine Memory Optimizer",
    "settings.system.optimizeRam": "Optimize RAM",
    "settings.system.hibernate": "Auto-Hibernate in Tray",
    "settings.system.hibernateSub": "Release loaded chat DOM, media, and SQLite memory when hidden to system tray",
    "ram.optimized": "RAM optimized",
    "ram.unavailable": "Live RAM stats unavailable on this OS",
    "upload.queued": "Queued...",
    "upload.preparing": "Preparing...",
    "upload.encrypting": "Encrypting",
    "upload.uploading": "Uploading",
    "upload.sending": "Sending...",
    "upload.failed": "Failed",
    "upload.retry": "Retry",
    "upload.remove": "Remove",
    "biz.title": "Business Hub",
    "biz.tabCatalog": "Catalog Products",
    "biz.tabProfile": "Business Profile",
    "biz.tabOrder": "Order Lookup",
    "theme.obsidian": "Zapi Obsidian",
    "theme.rust": "Rustacean Forge",
    "theme.cyber": "Electric Cyber",
    "theme.amethyst": "Amethyst Dusk",
    "theme.github-dark": "GitHub Dark",
    "theme.daylight": "Zapi Daylight",
    "theme.custom": "Custom Theme",
    "theme.importPrompt": "Paste ZapiRust theme JSON (accent, bgDeep, bgSidebar, bgPanel, bubbleOut, bubbleIn):",
    "theme.customCopied": "Custom theme JSON copied!",
    "theme.customImported": "Custom theme imported!",
    "theme.customReset": "Custom theme reset to defaults",
    "theme.customBadJson": "Invalid theme JSON payload",
  },
  id: {
    "common.save": "Simpan",
    "menu.contacts": "Kontak & Buku Alamat",
    "menu.starred": "Pesan Berbintang",
    "menu.communities": "Komunitas",
    "menu.channels": "Saluran (Gabung / Buat)",
    "menu.business": "Katalog & Profil Bisnis",
    "menu.labels": "Kelola Label Chat",
    "menu.quickReplies": "Balas Cepat (/snippet)",
    "menu.shortcuts": "Pintasan Keyboard (Ctrl+/)",
    "menu.cycleTheme": "Tema",
    "menu.appLock": "Kunci Aplikasi (PIN)",
    "menu.settings": "Pengaturan & Preferensi",
    "menu.logout": "Keluar Akun Aktif",
    "search.placeholder": "Cari chat, kontak, atau pesan...",
    "tab.chats": "Chat",
    "tab.status": "Status",
    "tab.channels": "Saluran",
    "tab.calls": "Panggilan",
    "status.title": "Pembaruan Status",
    "status.subtitle": "Bagikan teks, foto, atau video ke kontak WhatsApp selama 24 jam.",
    "status.postBtn": "Buat Status",
    "chatMenu.find": "Cari di Chat (Ctrl+F)",
    "chatMenu.sync": "Sinkronkan Pesan Lama",
    "chatMenu.pin": "Sematkan Chat",
    "chatMenu.unpin": "Lepas Sematan Chat",
    "chatMenu.mute": "Bisukan Notifikasi",
    "chatMenu.unmute": "Bunyikan Notifikasi",
    "chatMenu.archive": "Arsipkan Chat",
    "chatMenu.unarchive": "Keluarkan dari Arsip",
    "chatMenu.lock": "Kunci Chat",
    "chatMenu.unlock": "Buka Kunci Chat",
    "chatMenu.labels": "Label Chat...",
    "chatMenu.exportTxt": "Ekspor Chat (.txt)",
    "chatMenu.exportJson": "Ekspor Chat (.json)",
    "chatMenu.clear": "Bersihkan Isi Chat",
    "chatMenu.delete": "Hapus Chat",
    "composer.placeholder": "Ketik pesan... (*tebal*, / balas cepat, @ sebut)",
    "empty.connected": "Klien WhatsApp multi-akun cepat & native. Pilih percakapan atau mulai chat baru.",
    "empty.connecting": "Menghubungkan ke WhatsApp... Kode QR otomatis muncul jika perangkat belum tertaut.",
    "empty.qr": "Akun ini belum tertaut. Pindai kode QR lewat WhatsApp di ponselmu.",
    "empty.disconnected": "Sesi terputus atau logout. Sambungkan ulang untuk QR baru.",
    "empty.qrBtn": "Pindai Kode QR untuk Tautkan",
    "empty.reconnectBtn": "Sambung Ulang & Tampilkan QR",
    "conn.connecting": "Menghubungkan...",
    "conn.qr": "Pindai QR",
    "conn.connected": "Terhubung",
    "conn.logged_out": "Keluar",
    "conn.error": "Galat",
    "conn.disconnectedBanner": "Terputus / Logout: Klik 'Pindai QR' atau 'Sambung Ulang' untuk menautkan lagi.",
    "folder.archived": "Chat Diarsipkan",
    "folder.locked": "Chat Terkunci",
    "folder.backArchived": "Kembali ke Chat (Arsip)",
    "folder.backLocked": "Kembali ke Chat (Terkunci)",
    "folder.all": "Semua",
    "folder.unread": "Belum Dibaca",
    "folder.favorites": "Favorit",
    "folder.joinChannels": "+ Gabung / Kelola Saluran",
    "folder.lockedPromptMsg": "Masukkan PIN Aplikasi untuk membuka Chat Terkunci",
    "folder.wrongPin": "PIN salah",
    "date.today": "Hari ini",
    "date.yesterday": "Kemarin",
    "settings.title": "Pengaturan",
    "settings.nav.profile": "Profil",
    "settings.nav.notifications": "Notifikasi & Media",
    "settings.nav.appearance": "Tampilan",
    "settings.nav.privacy": "Privasi & Keamanan",
    "settings.nav.system": "Penyimpanan & Sistem",
    "settings.profile.title": "Profil",
    "settings.profile.sub": "Ubah nama tampilan, bio Info, dan foto profil yang tersinkron ke WhatsApp.",
    "settings.profile.name": "Nama Tampilan",
    "settings.profile.about": "Bio Info",
    "settings.profile.photo": "Foto Profil",
    "settings.profile.upload": "Unggah Foto",
    "settings.profile.remove": "Hapus Foto",
    "settings.media.title": "Notifikasi & Media",
    "settings.media.sub": "Atur suara notifikasi pesan masuk dan unduhan media otomatis.",
    "settings.media.sound": "Suara Notifikasi",
    "settings.media.soundSub": "Putar bunyi halus saat jendela tidak fokus atau chat lain",
    "settings.media.test": "Tes",
    "settings.media.auto": "Unduh Media Otomatis",
    "settings.media.autoSub": "Otomatis muat foto, stiker, GIF, dan pesan suara",
    "settings.app.title": "Tampilan & Bahasa",
    "settings.app.sub": "Pilih tema orisinal ZapiRust, racik warna custom sendiri, dan ganti bahasa antarmuka.",
    "settings.app.language": "Bahasa",
    "settings.app.languageSub": "Ganti bahasa UI langsung tanpa perlu restart",
    "settings.app.theme": "Tema Orisinal ZapiRust",
    "settings.app.nextTheme": "Tema Berikutnya",
    "settings.app.custom": "Tema Custom",
    "settings.app.ctReset": "Reset",
    "settings.app.ctImport": "Impor JSON",
    "settings.app.ctExport": "Salin JSON",
    "settings.app.fontSize": "Ukuran Huruf Pesan",
    "settings.app.fontSizeSub": "Atur kenyamanan baca di gelembung chat",
    "settings.app.wallpaper": "Wallpaper Chat",
    "settings.app.wallpaperSub": "Pilih corak latar di belakang gelembung chat",
    "settings.privacy.title": "Privasi & Keamanan",
    "settings.privacy.sub": "Kelola kunci PIN, sinkron privasi pratinjau tautan, dan kontak terblokir.",
    "settings.privacy.linkPreview": "Matikan Pratinjau Tautan WhatsApp",
    "settings.privacy.linkPreviewSub": "Sinkronkan setelan privasi pratinjau tautan ke akun WhatsApp",
    "settings.privacy.pin": "PIN Kunci Aplikasi & Chat Terkunci",
    "settings.privacy.pinSub": "Lindungi jendela desktop dan folder Chat Terkunci",
    "settings.privacy.pinBtn": "Atur PIN",
    "settings.privacy.blocked": "Kontak Diblokir",
    "settings.privacy.blockBtn": "Blokir",
    "settings.system.title": "Penyimpanan, Desktop & Integrasi",
    "settings.system.sub": "Kelola autostart, pemakaian cache lokal, dan kunci API GIF Tenor.",
    "settings.system.autostart": "Jalankan Saat Startup",
    "settings.system.autostartSub": "Buka ZapiRust otomatis saat masuk ke sistem operasi",
    "settings.system.cache": "Cache Media",
    "settings.system.clearCache": "Bersihkan Cache Media",
    "settings.system.tenor": "Kunci API Cari GIF Tenor",
    "settings.system.saveKey": "Simpan Kunci",
    "settings.system.shortcuts": "Pintasan Keyboard",
    "settings.system.shortcutsSub": "Tekan Ctrl+/ di mana saja untuk lihat pintasan",
    "settings.system.shortcutsBtn": "Lihat Pintasan",
    "settings.system.ram": "Pengoptimal Memori Engine",
    "settings.system.optimizeRam": "Optimalkan RAM",
    "settings.system.hibernate": "Auto-Hibernasi di Tray",
    "settings.system.hibernateSub": "Lepas DOM chat aktif, media, dan memori SQLite saat disembunyikan ke system tray",
    "ram.optimized": "RAM berhasil dioptimalkan",
    "ram.unavailable": "Statistik RAM live tidak tersedia di OS ini",
    "upload.queued": "Dalam antrean...",
    "upload.preparing": "Menyiapkan...",
    "upload.encrypting": "Mengenkripsi",
    "upload.uploading": "Mengunggah",
    "upload.sending": "Mengirim...",
    "upload.failed": "Gagal",
    "upload.retry": "Coba lagi",
    "upload.remove": "Hapus",
    "biz.title": "Pusat Bisnis",
    "biz.tabCatalog": "Katalog Produk",
    "biz.tabProfile": "Profil Bisnis",
    "biz.tabOrder": "Cek Pesanan",
    "theme.obsidian": "Zapi Obsidian",
    "theme.rust": "Rustacean Forge",
    "theme.cyber": "Electric Cyber",
    "theme.amethyst": "Amethyst Dusk",
    "theme.github-dark": "GitHub Dark",
    "theme.daylight": "Zapi Daylight",
    "theme.custom": "Tema Custom",
    "theme.importPrompt": "Tempel JSON tema ZapiRust (accent, bgDeep, bgSidebar, bgPanel, bubbleOut, bubbleIn):",
    "theme.customCopied": "JSON tema custom disalin!",
    "theme.customImported": "Tema custom berhasil diimpor!",
    "theme.customReset": "Tema custom dikembalikan ke bawaan",
    "theme.customBadJson": "Format JSON tema tidak valid",
  },
  jv: {
    "common.save": "Simpen",
    "menu.contacts": "Kontak & Buku Alamat",
    "menu.starred": "Pesen Bintang",
    "menu.communities": "Komunitas",
    "menu.channels": "Saluran (Gabung / Gawe)",
    "menu.business": "Katalog & Profil Bisnis",
    "menu.labels": "Atur Label Chat",
    "menu.quickReplies": "Wangsulan Cepet (/snippet)",
    "menu.shortcuts": "Pintasan Keyboard (Ctrl+/)",
    "menu.cycleTheme": "Tema",
    "menu.appLock": "Kunci Aplikasi (PIN)",
    "menu.settings": "Setelan & Preferensi",
    "menu.logout": "Metu Akun Aktif",
    "search.placeholder": "Golek chat, kontak, utawa pesen...",
    "tab.chats": "Chat",
    "tab.status": "Status",
    "tab.channels": "Saluran",
    "tab.calls": "Telpon",
    "status.title": "Anyaran Status",
    "status.subtitle": "Bagi teks, foto, utawa video menyang kontak WhatsApp suwene 24 jam.",
    "status.postBtn": "Gawe Status",
    "chatMenu.find": "Golek ing Chat (Ctrl+F)",
    "chatMenu.sync": "Sinkron Pesen Lawas",
    "chatMenu.pin": "Sematke Chat",
    "chatMenu.unpin": "Copot Sematan Chat",
    "chatMenu.mute": "Menengke Notifikasi",
    "chatMenu.unmute": "Uripke Notifikasi",
    "chatMenu.archive": "Arsipke Chat",
    "chatMenu.unarchive": "Tokke saka Arsip",
    "chatMenu.lock": "Kunci Chat",
    "chatMenu.unlock": "Bukak Kunci Chat",
    "chatMenu.labels": "Label Chat...",
    "chatMenu.exportTxt": "Ekspor Chat (.txt)",
    "chatMenu.exportJson": "Ekspor Chat (.json)",
    "chatMenu.clear": "Resiki Isi Chat",
    "chatMenu.delete": "Busak Chat",
    "composer.placeholder": "Nulis pesen... (*kandel*, / cepet, @ sebut)",
    "empty.connected": "Klien WhatsApp multi-akun cepet & native. Pilih obrolan utawa wiwiti chat anyar.",
    "empty.connecting": "Nyambung menyang WhatsApp... Kode QR bakal metu dhewe yen durung kegandheng.",
    "empty.qr": "Akun iki durung kegandheng. Pindai kode QR nganggo WhatsApp ing hapemu.",
    "empty.disconnected": "Sesi pedhot utawa metu. Sambungke maneh kanggo QR anyar.",
    "empty.qrBtn": "Pindai QR Kanggo Nyambung",
    "empty.reconnectBtn": "Sambung Maneh & Tampilke QR",
    "conn.connecting": "Nyambung...",
    "conn.qr": "Pindai QR",
    "conn.connected": "Nyambung",
    "conn.logged_out": "Metu",
    "conn.error": "Salah",
    "conn.disconnectedBanner": "Pedhot / Metu: Klik 'Pindai QR' utawa 'Sambung Maneh' kanggo nggandheng.",
    "folder.archived": "Chat Arsip",
    "folder.locked": "Chat Kekunci",
    "folder.backArchived": "Bali menyang Chat (Arsip)",
    "folder.backLocked": "Bali menyang Chat (Kekunci)",
    "folder.all": "Kabeh",
    "folder.unread": "Durung Diwaca",
    "folder.favorites": "Favorit",
    "folder.joinChannels": "+ Gabung / Atur Saluran",
    "folder.lockedPromptMsg": "Lebokna PIN Aplikasi kanggo bukak Chat Kekunci",
    "folder.wrongPin": "PIN salah",
    "date.today": "Dina iki",
    "date.yesterday": "Wingi",
    "settings.title": "Setelan",
    "settings.nav.profile": "Profil",
    "settings.nav.notifications": "Notifikasi & Media",
    "settings.nav.appearance": "Tampilan",
    "settings.nav.privacy": "Privasi & Keamanan",
    "settings.nav.system": "Simpenan & Sistem",
    "settings.profile.title": "Profil",
    "settings.profile.sub": "Ganti jeneng tampilan, bio Info, lan foto profil sing sinkron karo WhatsApp.",
    "settings.profile.name": "Jeneng Tampilan",
    "settings.profile.about": "Bio Info",
    "settings.profile.photo": "Foto Profil",
    "settings.profile.upload": "Unggah Foto",
    "settings.profile.remove": "Busak Foto",
    "settings.media.title": "Notifikasi & Media",
    "settings.media.sub": "Atur swara notifikasi pesen mlebu lan undhuh media otomatis.",
    "settings.media.sound": "Swara Notifikasi",
    "settings.media.soundSub": "Muni alon pas jendela ora fokus utawa chat liyane",
    "settings.media.test": "Jajal",
    "settings.media.auto": "Undhuh Media Otomatis",
    "settings.media.autoSub": "Otomatis njupuk foto, stiker, GIF, lan pesen swara",
    "settings.app.title": "Tampilan & Basa",
    "settings.app.sub": "Pilih tema asli ZapiRust, racik werna custom dhewe, lan ganti basa antarmuka.",
    "settings.app.language": "Basa",
    "settings.app.languageSub": "Ganti basa UI langsung tanpa kudu restart",
    "settings.app.theme": "Tema Asli ZapiRust",
    "settings.app.nextTheme": "Tema Sabanjure",
    "settings.app.custom": "Tema Custom",
    "settings.app.ctReset": "Reset",
    "settings.app.ctImport": "Impor JSON",
    "settings.app.ctExport": "Salin JSON",
    "settings.app.fontSize": "Ukuran Aksara Pesen",
    "settings.app.fontSizeSub": "Atur penake maca ing gelembung chat",
    "settings.app.wallpaper": "Wallpaper Chat",
    "settings.app.wallpaperSub": "Pilih corak latar mburi gelembung chat",
    "settings.privacy.title": "Privasi & Keamanan",
    "settings.privacy.sub": "Atur kunci PIN, privasi pratinjau tautan, lan kontak sing diblokir.",
    "settings.privacy.linkPreview": "Pateni Pratinjau Tautan WhatsApp",
    "settings.privacy.linkPreviewSub": "Sinkronake setelan privasi pratinjau tautan menyang akun WhatsApp",
    "settings.privacy.pin": "PIN Kunci Aplikasi & Chat Kekunci",
    "settings.privacy.pinSub": "Jaga jendela desktop lan folder Chat Kekunci",
    "settings.privacy.pinBtn": "Atur PIN",
    "settings.privacy.blocked": "Kontak Diblokir",
    "settings.privacy.blockBtn": "Blokir",
    "settings.system.title": "Simpenan, Desktop & Integrasi",
    "settings.system.sub": "Atur autostart, cache lokal, lan kunci API GIF Tenor.",
    "settings.system.autostart": "Bukak Pas Startup",
    "settings.system.autostartSub": "Bukak ZapiRust otomatis pas mlebu sistem operasi",
    "settings.system.cache": "Cache Media",
    "settings.system.clearCache": "Resiki Cache Media",
    "settings.system.tenor": "Kunci API Golek GIF Tenor",
    "settings.system.saveKey": "Simpen Kunci",
    "settings.system.shortcuts": "Pintasan Keyboard",
    "settings.system.shortcutsSub": "Pencet Ctrl+/ ngendi wae kanggo ndeleng pintasan",
    "settings.system.shortcutsBtn": "Deleng Pintasan",
    "settings.system.ram": "Pengoptimal Memori Engine",
    "settings.system.optimizeRam": "Optimalke RAM",
    "settings.system.hibernate": "Auto-Hibernasi ing Tray",
    "settings.system.hibernateSub": "Copot DOM chat aktif, media, lan memori SQLite pas didhelikake menyang system tray",
    "ram.optimized": "RAM kasil dioptimalke",
    "ram.unavailable": "Statistik RAM live ora kasedhiya ing OS iki",
    "upload.queued": "Ngantri...",
    "upload.preparing": "Nyiapake...",
    "upload.encrypting": "Ngenkripsi",
    "upload.uploading": "Ngunggah",
    "upload.sending": "Ngirim...",
    "upload.failed": "Gagal",
    "upload.retry": "Coba maneh",
    "upload.remove": "Busak",
    "biz.title": "Pusat Bisnis",
    "biz.tabCatalog": "Katalog Produk",
    "biz.tabProfile": "Profil Bisnis",
    "biz.tabOrder": "Golek Pesanan",
    "theme.obsidian": "Zapi Obsidian",
    "theme.rust": "Rustacean Forge",
    "theme.cyber": "Electric Cyber",
    "theme.amethyst": "Amethyst Dusk",
    "theme.github-dark": "GitHub Dark",
    "theme.daylight": "Zapi Daylight",
    "theme.custom": "Tema Custom",
    "theme.importPrompt": "Tempel JSON tema ZapiRust (accent, bgDeep, bgSidebar, bgPanel, bubbleOut, bubbleIn):",
    "theme.customCopied": "JSON tema custom disalin!",
    "theme.customImported": "Tema custom kasil diimpor!",
    "theme.customReset": "Tema custom dibalekake menyang gawan",
    "theme.customBadJson": "Format JSON tema ora sah",
  },
  ms: {
    "common.save": "Simpan",
    "menu.contacts": "Kenalan & Buku Alamat",
    "menu.starred": "Mesej Berbintang",
    "menu.communities": "Komuniti",
    "menu.channels": "Saluran (Sertai / Cipta)",
    "menu.business": "Katalog & Profil Perniagaan",
    "menu.labels": "Urus Label Sembang",
    "menu.quickReplies": "Balas Pantas (/snippet)",
    "menu.shortcuts": "Pintasan Papan Kekunci (Ctrl+/)",
    "menu.cycleTheme": "Tema",
    "menu.appLock": "Kunci Aplikasi (PIN)",
    "menu.settings": "Tetapan & Keutamaan",
    "menu.logout": "Log Keluar Akaun Aktif",
    "search.placeholder": "Cari sembang, kenalan, atau mesej...",
    "tab.chats": "Sembang",
    "tab.status": "Status",
    "tab.channels": "Saluran",
    "tab.calls": "Panggilan",
    "status.title": "Kemas Kini Status",
    "status.subtitle": "Kongsi teks, foto, atau video dengan kenalan WhatsApp anda selama 24 jam.",
    "status.postBtn": "Hantar Status",
    "chatMenu.find": "Cari dalam Sembang (Ctrl+F)",
    "chatMenu.sync": "Segerak Mesej Lama",
    "chatMenu.pin": "Semat Sembang",
    "chatMenu.unpin": "Nyahsemat Sembang",
    "chatMenu.mute": "Senyapkan Pemberitahuan",
    "chatMenu.unmute": "Bunyikan Pemberitahuan",
    "chatMenu.archive": "Arkibkan Sembang",
    "chatMenu.unarchive": "Nyaharkibkan Sembang",
    "chatMenu.lock": "Kunci Sembang",
    "chatMenu.unlock": "Buka Kunci Sembang",
    "chatMenu.labels": "Label Sembang...",
    "chatMenu.exportTxt": "Eksport Sembang (.txt)",
    "chatMenu.exportJson": "Eksport Sembang (.json)",
    "chatMenu.clear": "Kosongkan Mesej Sembang",
    "chatMenu.delete": "Padam Sembang",
    "composer.placeholder": "Mesej... (*tebal*, / balas pantas, @ sebut)",
    "empty.connected": "Klien WhatsApp berbilang akaun yang pantas & asli. Pilih perbualan atau mulakan sembang baharu.",
    "empty.connecting": "Menyambung ke WhatsApp... Kod QR akan muncul secara automatik jika peranti belum dipautkan.",
    "empty.qr": "Akaun ini belum dipautkan lagi. Imbas kod QR menggunakan WhatsApp di telefon anda.",
    "empty.disconnected": "Sesi terputus atau log keluar. Sambung semula untuk kod QR baharu.",
    "empty.qrBtn": "Imbas Kod QR untuk Paut Peranti",
    "empty.reconnectBtn": "Sambung Semula & Papar QR",
    "conn.connecting": "Menyambung...",
    "conn.qr": "Imbas QR",
    "conn.connected": "Disambungkan",
    "conn.logged_out": "Log Keluar",
    "conn.error": "Ralat",
    "conn.disconnectedBanner": "Terputus / Log keluar: Klik 'Imbas QR' atau 'Sambung Semula' untuk memautkan lagi.",
    "folder.archived": "Sembang Diarkibkan",
    "folder.locked": "Sembang Dikunci",
    "folder.backArchived": "Kembali ke Sembang (Arkib)",
    "folder.backLocked": "Kembali ke Sembang (Dikunci)",
    "folder.all": "Semua",
    "folder.unread": "Belum Dibaca",
    "folder.favorites": "Kegemaran",
    "folder.joinChannels": "+ Sertai / Urus Saluran",
    "folder.lockedPromptMsg": "Masukkan PIN Aplikasi anda untuk melihat Sembang Dikunci",
    "folder.wrongPin": "PIN salah",
    "date.today": "Hari ini",
    "date.yesterday": "Semalam",
    "settings.title": "Tetapan",
    "settings.nav.profile": "Profil",
    "settings.nav.notifications": "Pemberitahuan & Media",
    "settings.nav.appearance": "Penampilan",
    "settings.nav.privacy": "Privasi & Keselamatan",
    "settings.nav.system": "Storan & Sistem",
    "settings.profile.title": "Profil",
    "settings.profile.sub": "Sesuaikan nama paparan, bio Perihal, dan gambar profil yang disegerak ke WhatsApp.",
    "settings.profile.name": "Nama Paparan",
    "settings.profile.about": "Bio Perihal",
    "settings.profile.photo": "Gambar Profil",
    "settings.profile.upload": "Muat Naik Foto",
    "settings.profile.remove": "Buang Foto",
    "settings.media.title": "Pemberitahuan & Media",
    "settings.media.sub": "Kawal bunyi pemberitahuan mesej masuk dan muat turun media automatik.",
    "settings.media.sound": "Bunyi Pemberitahuan",
    "settings.media.soundSub": "Mainkan bunyi perlahan apabila tetingkap tidak fokus atau pada sembang lain",
    "settings.media.test": "Uji",
    "settings.media.auto": "Muat Turun Media Automatik",
    "settings.media.autoSub": "Muat foto, pelekat, GIF, dan nota suara secara automatik",
    "settings.app.title": "Penampilan & Bahasa",
    "settings.app.sub": "Tukar tema asli ZapiRust, bina warna tersuai anda, dan pilih bahasa antara muka.",
    "settings.app.language": "Bahasa",
    "settings.app.languageSub": "Tukar bahasa UI serta-merta tanpa mulakan semula aplikasi",
    "settings.app.theme": "Tema Asli ZapiRust",
    "settings.app.nextTheme": "Pratetap Seterusnya",
    "settings.app.custom": "Tema Tersuai",
    "settings.app.ctReset": "Set Semula",
    "settings.app.ctImport": "Import JSON",
    "settings.app.ctExport": "Salin JSON",
    "settings.app.fontSize": "Saiz Fon Mesej",
    "settings.app.fontSizeSub": "Laraskan keselesaan bacaan pada gelembung sembang",
    "settings.app.wallpaper": "Kertas Dinding Sembang",
    "settings.app.wallpaperSub": "Pilih gaya latar belakang di sebalik gelembung sembang",
    "settings.privacy.title": "Privasi & Keselamatan",
    "settings.privacy.sub": "Urus kunci PIN, penyegerakan privasi pratonton pautan, dan kenalan disekat.",
    "settings.privacy.linkPreview": "Lumpuhkan Pratonton Pautan WhatsApp",
    "settings.privacy.linkPreviewSub": "Segerakkan tetapan privasi pratonton pautan ke akaun WhatsApp anda",
    "settings.privacy.pin": "PIN Kunci Aplikasi & Sembang Dikunci",
    "settings.privacy.pinSub": "Lindungi tetingkap desktop dan folder Sembang Dikunci",
    "settings.privacy.pinBtn": "Tetapkan PIN",
    "settings.privacy.blocked": "Kenalan Disekat",
    "settings.privacy.blockBtn": "Sekat",
    "settings.system.title": "Storan, Desktop & Integrasi",
    "settings.system.sub": "Urus mula automatik, penggunaan cakera tempatan, dan integrasi GIF Tenor.",
    "settings.system.autostart": "Buka Semasa Permulaan",
    "settings.system.autostartSub": "Buka ZapiRust secara automatik apabila log masuk ke OS anda",
    "settings.system.cache": "Cache Media",
    "settings.system.clearCache": "Kosongkan Cache Media",
    "settings.system.tenor": "Kunci API Carian GIF Tenor",
    "settings.system.saveKey": "Simpan Kunci",
    "settings.system.shortcuts": "Pintasan Papan Kekunci",
    "settings.system.shortcutsSub": "Tekan Ctrl+/ di mana-mana untuk melihat pintasan",
    "settings.system.shortcutsBtn": "Lihat Pintasan",
    "settings.system.ram": "Pengoptimum Memori Enjin",
    "settings.system.optimizeRam": "Optimumkan RAM",
    "settings.system.hibernate": "Auto-Hibernasi dalam Tray",
    "settings.system.hibernateSub": "Lepaskan DOM sembang, media, dan memori SQLite apabila disembunyikan ke dulang sistem",
    "ram.optimized": "RAM berjaya dioptimumkan",
    "ram.unavailable": "Statistik RAM masa nyata tidak tersedia pada OS ini",
    "upload.queued": "Dalam giliran...",
    "upload.preparing": "Menyediakan...",
    "upload.encrypting": "Menyulitkan",
    "upload.uploading": "Memuat naik",
    "upload.sending": "Menghantar...",
    "upload.failed": "Gagal",
    "upload.retry": "Cuba lagi",
    "upload.remove": "Buang",
    "biz.title": "Hab Perniagaan",
    "biz.tabCatalog": "Katalog Produk",
    "biz.tabProfile": "Profil Perniagaan",
    "biz.tabOrder": "Semak Pesanan",
    "theme.obsidian": "Zapi Obsidian",
    "theme.rust": "Rustacean Forge",
    "theme.cyber": "Electric Cyber",
    "theme.amethyst": "Amethyst Dusk",
    "theme.github-dark": "GitHub Dark",
    "theme.daylight": "Zapi Daylight",
    "theme.custom": "Tema Tersuai",
    "theme.importPrompt": "Tampal JSON tema ZapiRust (accent, bgDeep, bgSidebar, bgPanel, bubbleOut, bubbleIn):",
    "theme.customCopied": "JSON tema tersuai disalin!",
    "theme.customImported": "Tema tersuai diimport!",
    "theme.customReset": "Tema tersuai diset semula kepada lalai",
    "theme.customBadJson": "Format JSON tema tidak sah",
  },
  ja: {
    "common.save": "保存",
    "menu.contacts": "連絡先・アドレス帳",
    "menu.starred": "スター付きメッセージ",
    "menu.communities": "コミュニティ",
    "menu.channels": "チャンネル (参加・作成)",
    "menu.business": "ビジネスカタログ・プロフィール",
    "menu.labels": "チャットラベル管理",
    "menu.quickReplies": "クイック返信 (/snippet)",
    "menu.shortcuts": "キーボードショートカット (Ctrl+/)",
    "menu.cycleTheme": "テーマ",
    "menu.appLock": "アプリロック (PIN)",
    "menu.settings": "設定",
    "menu.logout": "現在のアカウントをログアウト",
    "search.placeholder": "チャット、連絡先、メッセージを検索...",
    "tab.chats": "チャット",
    "tab.status": "ステータス",
    "tab.channels": "チャンネル",
    "tab.calls": "通話",
    "status.title": "ステータス更新",
    "status.subtitle": "テキスト・写真・動画をWhatsApp連絡先と24時間共有します。",
    "status.postBtn": "ステータス投稿",
    "chatMenu.find": "チャット内検索 (Ctrl+F)",
    "chatMenu.sync": "過去のメッセージを同期",
    "chatMenu.pin": "チャットをピン留め",
    "chatMenu.unpin": "ピン留め解除",
    "chatMenu.mute": "通知をミュート",
    "chatMenu.unmute": "ミュート解除",
    "chatMenu.archive": "チャットをアーカイブ",
    "chatMenu.unarchive": "アーカイブ解除",
    "chatMenu.lock": "チャットをロック",
    "chatMenu.unlock": "チャットロック解除",
    "chatMenu.labels": "チャットラベル...",
    "chatMenu.exportTxt": "チャット書き出し (.txt)",
    "chatMenu.exportJson": "チャット書き出し (.json)",
    "chatMenu.clear": "メッセージを消去",
    "chatMenu.delete": "チャットを削除",
    "composer.placeholder": "メッセージ... (*太字*, / クイック返信, @ メンション)",
    "empty.connected": "高速でネイティブなマルチアカウントWhatsAppクライアント。会話を選択するか新しいチャットを開始してください。",
    "empty.connecting": "WhatsAppに接続中... 未リンクの場合はQRコードが自動表示されます。",
    "empty.qr": "このアカウントはまだリンクされていません。スマートフォンのWhatsAppでQRコードをスキャンしてください。",
    "empty.disconnected": "セッションが切断またはログアウトされました。再接続して新しいQRを表示します。",
    "empty.qrBtn": "QRコードをスキャンしてリンク",
    "empty.reconnectBtn": "再接続してQRを表示",
    "conn.connecting": "接続中...",
    "conn.qr": "QRスキャン",
    "conn.connected": "接続済み",
    "conn.logged_out": "ログアウト済み",
    "conn.error": "エラー",
    "conn.disconnectedBanner": "切断またはログアウト中: 「QRスキャン」または「再接続」をクリックしてください。",
    "folder.archived": "アーカイブ済みチャット",
    "folder.locked": "ロックされたチャット",
    "folder.backArchived": "チャットへ戻る (アーカイブ)",
    "folder.backLocked": "チャットへ戻る (ロック中)",
    "folder.all": "すべて",
    "folder.unread": "未読",
    "folder.favorites": "お気に入り",
    "folder.joinChannels": "+ チャンネル参加・管理",
    "folder.lockedPromptMsg": "ロックされたチャットを開くにはPINを入力してください",
    "folder.wrongPin": "PINが違います",
    "date.today": "今日",
    "date.yesterday": "昨日",
    "settings.title": "設定",
    "settings.nav.profile": "プロフィール",
    "settings.nav.notifications": "通知とメディア",
    "settings.nav.appearance": "外観",
    "settings.nav.privacy": "プライバシーとセキュリティ",
    "settings.nav.system": "ストレージとシステム",
    "settings.profile.title": "プロフィール",
    "settings.profile.sub": "表示名、自己紹介、WhatsAppと同期するプロフィール画像を設定します。",
    "settings.profile.name": "表示名",
    "settings.profile.about": "自己紹介",
    "settings.profile.photo": "プロフィール写真",
    "settings.profile.upload": "写真をアップロード",
    "settings.profile.remove": "写真を削除",
    "settings.media.title": "通知とメディア",
    "settings.media.sub": "受信通知音と自動メディアダウンロードを管理します。",
    "settings.media.sound": "通知サウンド",
    "settings.media.soundSub": "バックグラウンド受信時に控えめな通知音を再生",
    "settings.media.test": "テスト",
    "settings.media.auto": "メディア自動ダウンロード",
    "settings.media.autoSub": "写真・スタンプ・GIF・ボイスノートを自動で読み込み",
    "settings.app.title": "外観と言語",
    "settings.app.sub": "ZapiRustオリジナルテーマの切り替え、カスタム配色、表示言語を選択します。",
    "settings.app.language": "表示言語",
    "settings.app.languageSub": "再起動なしでUI言語を即時切り替え",
    "settings.app.theme": "ZapiRust オリジナルテーマ",
    "settings.app.nextTheme": "次のテーマ",
    "settings.app.custom": "カスタムテーマ",
    "settings.app.ctReset": "リセット",
    "settings.app.ctImport": "JSONインポート",
    "settings.app.ctExport": "JSONコピー",
    "settings.app.fontSize": "メッセージ文字サイズ",
    "settings.app.fontSizeSub": "チャット吹き出しの読みやすさを調整",
    "settings.app.wallpaper": "チャット壁紙",
    "settings.app.wallpaperSub": "チャット画面の背景スタイルを選択",
    "settings.privacy.title": "プライバシーとセキュリティ",
    "settings.privacy.sub": "PINロック、リンクプレビュー同期、ブロック連絡先を管理します。",
    "settings.privacy.linkPreview": "WhatsAppリンクプレビューを無効化",
    "settings.privacy.linkPreviewSub": "リンクプレビュー設定をWhatsAppアカウントと同期",
    "settings.privacy.pin": "アプリロック・チャットロック PIN",
    "settings.privacy.pinSub": "ウィンドウとロック済みフォルダを保護",
    "settings.privacy.pinBtn": "PINを設定",
    "settings.privacy.blocked": "ブロック中の連絡先",
    "settings.privacy.blockBtn": "ブロック",
    "settings.system.title": "ストレージ・デスクトップ・連携",
    "settings.system.sub": "自動起動、ローカルキャッシュ使用量、Tenor GIF連携を管理します。",
    "settings.system.autostart": "OS起動時に自動起動",
    "settings.system.autostartSub": "ログイン時にZapiRustを自動で開く",
    "settings.system.cache": "メディアキャッシュ",
    "settings.system.clearCache": "キャッシュを削除",
    "settings.system.tenor": "Tenor GIF検索 APIキー",
    "settings.system.saveKey": "キーを保存",
    "settings.system.shortcuts": "キーボードショートカット",
    "settings.system.shortcutsSub": "どこでも Ctrl+/ でショートカット一覧を表示",
    "settings.system.shortcutsBtn": "ショートカットを見る",
    "settings.system.ram": "エンジンメモリ最適化",
    "settings.system.optimizeRam": "RAMを最適化",
    "settings.system.hibernate": "トレイ格納時に自動休止",
    "settings.system.hibernateSub": "システムトレイ格納時にチャットDOM・メディア・SQLiteキャッシュを解放",
    "ram.optimized": "RAMを最適化しました",
    "ram.unavailable": "このOSではリアルタイムRAM計測を利用できません",
    "upload.queued": "待機中...",
    "upload.preparing": "準備中...",
    "upload.encrypting": "暗号化中",
    "upload.uploading": "アップロード中",
    "upload.sending": "送信中...",
    "upload.failed": "失敗",
    "upload.retry": "再試行",
    "upload.remove": "削除",
    "biz.title": "ビジネスハブ",
    "biz.tabCatalog": "商品カタログ",
    "biz.tabProfile": "ビジネス情報",
    "biz.tabOrder": "注文検索",
    "theme.obsidian": "Zapi Obsidian",
    "theme.rust": "Rustacean Forge",
    "theme.cyber": "Electric Cyber",
    "theme.amethyst": "Amethyst Dusk",
    "theme.github-dark": "GitHub Dark",
    "theme.daylight": "Zapi Daylight",
    "theme.custom": "カスタムテーマ",
    "theme.importPrompt": "ZapiRustテーマJSONを貼り付け (accent, bgDeep, bgSidebar, bgPanel, bubbleOut, bubbleIn):",
    "theme.customCopied": "カスタムテーマJSONをコピーしました！",
    "theme.customImported": "カスタムテーマを読み込みました！",
    "theme.customReset": "カスタムテーマを初期値に戻しました",
    "theme.customBadJson": "テーマJSONの形式が正しくありません",
  },
};

function getCurrentLang() {
  const saved = localStorage.getItem(LANG_KEY);
  if (saved && I18N[saved]) return saved;
  const nav = ((typeof navigator !== "undefined" && navigator.language) || "en").slice(0, 2).toLowerCase();
  return I18N[nav] ? nav : "en";
}

let currentLang = getCurrentLang();

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.en[key] || key;
}

function formatDatePill(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  const key = getDateKey(ts);
  const now = new Date();
  const todayKey = getDateKey(Math.floor(now.getTime() / 1000));
  const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yestKey = getDateKey(Math.floor(yest.getTime() / 1000));
  if (key === todayKey) return t("date.today");
  if (key === yestKey) return t("date.yesterday");
  return d.toLocaleDateString(LANG_LOCALES[currentLang] || [], { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function formatStatusTime(ts) {
  if (!ts) return "";
  const pill = formatDatePill(ts);
  const tm = formatTime(ts);
  return pill === t("date.today") || pill === t("date.yesterday") ? `${pill}, ${tm}` : `${pill} ${tm}`;
}

function initials(name) {
  const s = (name || "?").trim();
  return s ? s[0].toUpperCase() : "?";
}

const brokenAvatarUrls = new Set();
const loadedAvatarUrls = new Set();
const avatarRefreshAttempted = new Set();

function resolveChatAvatarUrl(jid, fallback = null) {
  if (fallback && !brokenAvatarUrls.has(fallback)) return fallback;
  if (!jid || jid === "me") {
    const active = (state.accounts || []).find((a) => a.is_active) || state.accounts?.[0];
    const url = active && active.avatar_url;
    return url && !brokenAvatarUrls.has(url) ? url : null;
  }
  const chat = (state.chats || []).find((c) => c.jid === jid);
  const url = chat && chat.avatar_url;
  return url && !brokenAvatarUrls.has(url) ? url : null;
}

function applyRefreshedAvatarUrl(jid, newUrl) {
  const clean = (newUrl || "").trim();
  if (state.chats) {
    for (const c of state.chats) {
      if (c.jid === jid) c.avatar_url = clean || null;
    }
  }
  if (state.activeChat && state.activeChat.jid === jid) {
    state.activeChat.avatar_url = clean || null;
  }
  if (state.activeJid === jid && el.activeAvatar) {
    renderAvatar(el.activeAvatar, state.activeChat ? state.activeChat.name : jid, clean || null, jid);
  }
  if (el.chatList && clean) {
    const row = el.chatList.querySelector(`[data-chat-jid="${CSS.escape(jid)}"] .avatar`);
    if (row) {
      const chat = state.chats.find((c) => c.jid === jid);
      renderAvatar(row, chat ? chat.name : jid, clean, jid);
    }
  }
}

async function triggerAvatarRefresh(jid, failedUrl) {
  if (!jid || !state.activeAccountId) return;
  const key = `${state.activeAccountId}:${jid}`;
  if (avatarRefreshAttempted.has(key)) return;
  avatarRefreshAttempted.add(key);
  try {
    const fresh = await invoke("refresh_avatar", { accountId: state.activeAccountId, jid });
    if (fresh && fresh !== failedUrl && !brokenAvatarUrls.has(fresh)) {
      applyRefreshedAvatarUrl(jid, fresh);
    }
  } catch {}
}

function renderAvatar(container, name, avatarUrl, jid = null) {
  if (!container) return;
  const cleanUrl = (avatarUrl || "").trim();
  const isUsable = Boolean(cleanUrl) && !brokenAvatarUrls.has(cleanUrl);
  const existingImg = container.querySelector("img.avatar-img");
  const fbText = initials(name);

  if (container.dataset && container.dataset.avatarUrl === cleanUrl) {
    const fb = container.querySelector(".avatar-fallback");
    if (fb && fb.textContent !== fbText) fb.textContent = fbText;
    if (!isUsable && existingImg) existingImg.remove();
    if (!isUsable && !fb) container.textContent = fbText;
    if (isUsable && existingImg) return;
  }

  container.innerHTML = "";
  if (container.dataset) container.dataset.avatarUrl = cleanUrl;

  const fb = document.createElement("span");
  fb.className = "avatar-fallback";
  fb.textContent = fbText;
  container.append(fb);

  if (cleanUrl && brokenAvatarUrls.has(cleanUrl)) {
    if (jid) triggerAvatarRefresh(jid, cleanUrl);
    return;
  }

  if (isUsable) {
    const img = document.createElement("img");
    img.className = "avatar-img" + (loadedAvatarUrls.has(cleanUrl) ? " loaded" : "");
    img.alt = "";
    img.decoding = "async";
    img.src = cleanUrl;
    if (img.complete && img.naturalWidth > 0) {
      loadedAvatarUrls.add(cleanUrl);
      img.classList.add("loaded");
    }
    img.onload = () => {
      loadedAvatarUrls.add(cleanUrl);
      img.classList.add("loaded");
    };
    img.onerror = () => {
      brokenAvatarUrls.add(cleanUrl);
      loadedAvatarUrls.delete(cleanUrl);
      if (img.parentElement === container) img.remove();
      if (jid) triggerAvatarRefresh(jid, cleanUrl);
    };
    container.append(img);
  }
}

const NOTIF_SOUND_KEY = "zapirust:notif_sound";
const AUTO_MEDIA_KEY = "zapirust:auto_media";

function isNotifSoundEnabled() {
  return localStorage.getItem(NOTIF_SOUND_KEY) !== "false";
}

function isAutoMediaEnabled() {
  return localStorage.getItem(AUTO_MEDIA_KEY) !== "false";
}

let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playNotificationChime(force = false) {
  if (!force && !isNotifSoundEnabled()) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const playNote = (freq, start, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };
    playNote(880, now, 0.14);
    playNote(1174.66, now + 0.11, 0.2);
  } catch {}
}

let ringTimer = null;
function playCallRing() {
  if (!isNotifSoundEnabled()) return;
  stopCallRing();
  const pulse = () => playNotificationChime(true);
  pulse();
  ringTimer = setInterval(pulse, 1800);
  setTimeout(stopCallRing, 18000);
}
function stopCallRing() {
  clearInterval(ringTimer);
  ringTimer = null;
}

function showConnBanner(msg) {
  if (!el.connBanner) return;
  if (msg) {
    el.connBanner.textContent = msg;
    el.connBanner.classList.remove("hidden");
  } else {
    el.connBanner.classList.add("hidden");
    el.connBanner.textContent = "";
  }
}

function refreshStatusLabels() {
  const status = state.status || "connecting";
  const labels = {
    connecting: t("conn.connecting"),
    qr: t("conn.qr"),
    connected: t("conn.connected"),
    logged_out: t("conn.logged_out"),
    error: t("conn.error"),
  };
  el.statusText.textContent = labels[status] || status;
  if (status === "qr") {
    showConnBanner(null);
    if (el.emptyDesc) el.emptyDesc.textContent = t("empty.qr");
    if (el.emptyLinkBtn) el.emptyLinkBtn.textContent = t("empty.qrBtn");
  } else if (status === "connected") {
    showConnBanner(null);
    if (el.emptyDesc) el.emptyDesc.textContent = t("empty.connected");
  } else if (status === "connecting") {
    showConnBanner(null);
    if (el.emptyDesc) el.emptyDesc.textContent = t("empty.connecting");
  } else {
    showConnBanner(t("conn.disconnectedBanner"));
    if (el.emptyDesc) el.emptyDesc.textContent = t("empty.disconnected");
    if (el.emptyLinkBtn) el.emptyLinkBtn.textContent = t("empty.reconnectBtn");
  }
}

function setStatus(status, qrSvg = null) {
  state.status = status;
  el.statusDot.className = "dot " + status;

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
    if (el.emptyLinkBtn) el.emptyLinkBtn.classList.remove("hidden");
  } else if (status === "connected") {
    state.lastQrSvg = null;
    el.qrModal.classList.add("hidden");
    if (el.emptyLinkBtn) el.emptyLinkBtn.classList.add("hidden");
  } else if (status === "connecting") {
    el.qrModal.classList.add("hidden");
    if (el.emptyLinkBtn) el.emptyLinkBtn.classList.add("hidden");
  } else {
    el.qrModal.classList.add("hidden");
    if (el.emptyLinkBtn) el.emptyLinkBtn.classList.remove("hidden");
  }
  refreshStatusLabels();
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
if (el.pairCodeBtn) {
  el.pairCodeBtn.addEventListener("click", async () => {
    const phone = (el.pairPhoneInput.value || "").replace(/\D/g, "");
    if (!phone) {
      showToast("Enter phone number with country code first", "error");
      return;
    }
    el.pairCodeBtn.disabled = true;
    el.pairCodeBtn.textContent = "Requesting...";
    try {
      const code = await invoke("request_pairing_code", {
        accountId: state.activeAccountId,
        phone,
      });
      el.pairCodeDisplay.textContent = code;
      el.pairCodeDisplay.classList.remove("hidden");
    } catch (err) {
      showToast("Pairing code failed: " + err, "error");
    } finally {
      el.pairCodeBtn.disabled = false;
      el.pairCodeBtn.textContent = "Get Code";
    }
  });
}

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
  archive: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>`,
  lock: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  eye: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  mapPin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  user: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  star: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  chevDown: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
  chevRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
  arrowLeft: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  play: `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  pause: `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
  sync: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
  closeX: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  bag: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
  receipt: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>`,
  image: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
};

function makeAccAvatar(acc, reused = null) {
  const av = reused || document.createElement("span");
  if (!reused) av.className = "acc-avatar";
  av.dataset.accId = acc.id;
  renderAvatar(av, acc.label, acc.avatar_url, null);
  return av;
}

function renderAccountBar() {
  const prevTrigAv = el.accountBar.querySelector(".account-trigger .acc-avatar");
  el.accountBar.innerHTML = "";
  const active = state.accounts.find((a) => a.is_active) || state.accounts[0];

  const dropdown = document.createElement("div");
  dropdown.className = "account-dropdown";

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "account-trigger";
  if (active) {
    const canReuse = prevTrigAv && prevTrigAv.dataset.accId === active.id;
    trigger.append(makeAccAvatar(active, canReuse ? prevTrigAv : null));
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
  state.activeLabelFilter = null;
  state.activeQuickFilter = null;
  state.pinnedIds = new Set();
  state.statusThumbs = {};
  statusMediaCache.clear();
  state.groupParticipants = {};
  state.pendingMentions = [];
  state.viewedOnceIds = new Set();
  setReplyTarget(null);
  el.chatView.classList.add("hidden");
  if (el.statusMainPane) el.statusMainPane.classList.toggle("hidden", state.activeTab !== "status");
  el.emptyState.classList.toggle("hidden", state.activeTab === "status");

  const snap = await invoke("switch_account", { accountId });
  setStatus(snap.status, snap.qr_svg);
  await refreshAccounts();
  await loadBusinessData();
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
    const [updates, thumbs] = await Promise.all([
      invoke("list_status_updates", { accountId: state.activeAccountId }),
      invoke("get_status_thumbnails", { accountId: state.activeAccountId }).catch(() => ({})),
    ]);
    state.statusUpdates = updates || [];
    state.statusThumbs = thumbs || {};
    renderStatusList();
    renderStatusMainPane();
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
    category: state.activeQuickFilter === "unread" ? "unread" : state.activeQuickFilter === "favorites" ? "favorites" : state.activeTab,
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
    const rawJid = st.sender_jid && st.sender_jid !== "status@broadcast" && st.sender_jid !== "me" ? st.sender_jid : "";
    const key = rawJid || (st.sender_name && st.sender_name !== "You" ? `name:${st.sender_name}` : st.id);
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

function splitStatusGroups(updates) {
  const myItems = updates.filter((s) => Boolean(s.from_me)).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const contactItems = updates.filter((s) => !s.from_me);
  const myGroups = myItems.length
    ? [{ senderJid: "me", senderName: "You", items: [...myItems].reverse(), latest: myItems[0] }]
    : [];
  const contactGroups = groupStatusUpdates(contactItems);
  return { myItems, myGroups, contactGroups };
}

function stopStatusTimer() {
  clearTimeout(svState.timer);
  svState.timer = null;
}

function releaseMediaElements(root) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  for (const media of root.querySelectorAll("video, audio")) {
    try {
      media.pause();
      media.removeAttribute("src");
      media.load();
    } catch {}
  }
}

function closeStatusViewer() {
  stopStatusTimer();
  svState.groups = [];
  releaseMediaElements(el.svStage);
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

  renderAvatar(el.svAvatar, group.senderName, resolveChatAvatarUrl(group.isSelf ? "me" : group.senderJid), group.isSelf ? null : group.senderJid);
  el.svName.textContent = group.senderName;
  el.svTime.textContent = formatStatusTime(st.ts);
  el.svCounter.textContent = `${svState.itemIdx + 1} / ${group.items.length}`;
  el.svPause.innerHTML = svState.paused ? SVG.play : SVG.pause;
  if (el.svDelete) {
    el.svDelete.classList.toggle("hidden", !st.from_me);
  }
  if (el.svReplyRow) {
    el.svReplyRow.classList.toggle("hidden", Boolean(st.from_me || !group.senderJid));
    if (el.svReplyInput) el.svReplyInput.value = "";
  }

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
        setStatusMediaCache(cacheKey, res);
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
if (el.svDelete) {
  el.svDelete.addEventListener("click", async () => {
    const group = svState.groups[svState.groupIdx];
    const st = group && group.items[svState.itemIdx];
    if (!st || !st.from_me) return;
    const ok = await showConfirm("Delete Status", "Delete this status update from WhatsApp?", true, "Delete");
    if (!ok) return;
    try {
      await invoke("revoke_status", { accountId: state.activeAccountId, msgId: st.id });
      showToast("Status deleted", "info");
      closeStatusViewer();
      await refreshChats();
    } catch (err) {
      showToast("Delete status failed: " + err, "error");
    }
  });
}

if (el.svReplySend) {
  const sendStatusReply = async () => {
    const text = (el.svReplyInput && el.svReplyInput.value.trim()) || "";
    const group = svState.groups[svState.groupIdx];
    const st = group && group.items[svState.itemIdx];
    if (!text || !group || !group.senderJid || !st) return;
    try {
      const targetJid = group.senderJid.includes("@") ? group.senderJid : `${group.senderJid}@s.whatsapp.net`;
      const body = `Replying to status (${(st.text || st.msg_type || "status").slice(0, 60)}): ${text}`;
      await invoke("send_message", {
        accountId: state.activeAccountId,
        chatJid: targetJid,
        text: body,
        replyToId: null,
        replyToSender: null,
        replyToText: null,
        mentions: null,
      });
      if (el.svReplyInput) el.svReplyInput.value = "";
      showToast(`Reply sent to ${group.senderName}`, "info");
    } catch (err) {
      showToast("Status reply failed: " + err, "error");
    }
  };
  el.svReplySend.addEventListener("click", sendStatusReply);
  if (el.svReplyInput) {
    el.svReplyInput.addEventListener("focus", () => {
      if (!svState.paused) {
        svState.paused = true;
        stopStatusTimer();
        el.svPause.innerHTML = SVG.play;
      }
    });
    el.svReplyInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        sendStatusReply();
      }
    });
  }
}

let psMediaFile = null;
function openPostStatusModal() {
  psMediaFile = null;
  state.psBgArgb = 0xFF075E54;
  if (el.psBgRow) {
    for (const d of el.psBgRow.querySelectorAll(".ps-bg-dot")) {
      d.classList.toggle("active", d.dataset.argb === "0xFF075E54");
    }
  }
  el.psText.value = "";
  el.psMediaName.textContent = "Text status";
  el.postStatusModal.classList.remove("hidden");
  el.psText.focus();
}
if (el.psBgRow) {
  el.psBgRow.addEventListener("click", (e) => {
    const dot = e.target.closest(".ps-bg-dot");
    if (!dot || !dot.dataset.argb) return;
    state.psBgArgb = Number(dot.dataset.argb);
    for (const d of el.psBgRow.querySelectorAll(".ps-bg-dot")) {
      d.classList.toggle("active", d === dot);
    }
  });
}
if (el.psClose) el.psClose.addEventListener("click", () => el.postStatusModal.classList.add("hidden"));
if (el.psCancel) el.psCancel.addEventListener("click", () => el.postStatusModal.classList.add("hidden"));
if (el.psMediaBtn) el.psMediaBtn.addEventListener("click", () => el.psFileInput.click());
if (el.psFileInput) {
  el.psFileInput.addEventListener("change", () => {
    const f = el.psFileInput.files && el.psFileInput.files[0];
    el.psFileInput.value = "";
    if (f) {
      psMediaFile = f;
      el.psMediaName.textContent = `${f.name} (${formatBytes(f.size)})`;
    }
  });
}
if (el.psSend) {
  el.psSend.addEventListener("click", async () => {
    const text = el.psText.value.trim();
    if (!psMediaFile && !text) {
      showToast("Write status text or attach photo/video", "error");
      return;
    }
    el.psSend.disabled = true;
    el.psSend.textContent = "Posting...";
    try {
      if (psMediaFile) {
        const dataUrl = await readFileAsDataUrl(psMediaFile);
        const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
        await invoke("post_status_media", {
          accountId: state.activeAccountId,
          dataBase64: b64,
          mime: psMediaFile.type || "image/jpeg",
          caption: text || null,
        });
      } else {
        await invoke("post_status_text", {
          accountId: state.activeAccountId,
          text,
          bgArgb: state.psBgArgb || 0xFF075E54,
        });
      }
      el.postStatusModal.classList.add("hidden");
      showToast("Status posted!", "info");
      await refreshChats();
    } catch (err) {
      showToast("Post status failed: " + err, "error");
    } finally {
      el.psSend.disabled = false;
      el.psSend.textContent = "Post Status";
    }
  });
}

function setStatusMediaCache(key, val) {
  if (statusMediaCache.has(key)) statusMediaCache.delete(key);
  statusMediaCache.set(key, val);
  if (statusMediaCache.size > 16) {
    const oldest = statusMediaCache.keys().next().value;
    if (oldest) statusMediaCache.delete(oldest);
  }
}
function buildStatusPeekThumb(st, compact = false) {
  const box = document.createElement("div");
  box.className = "status-peek-thumb" + (compact ? " sm" : "");
  if (!st) return box;
  if (st.msg_type === "text") {
    const snippet = document.createElement("div");
    snippet.className = "status-peek-text";
    snippet.textContent = (st.text || "Status").slice(0, 46);
    box.append(snippet);
    return box;
  }
  const cacheKey = `${state.activeAccountId}:${st.id}`;
  const fullCached = statusMediaCache.get(cacheKey);
  const thumbSrc = (state.statusThumbs && state.statusThumbs[st.id]) || (fullCached && fullCached.msg_type !== "video" && fullCached.data_url) || null;
  if (thumbSrc) {
    const img = document.createElement("img");
    img.src = thumbSrc;
    img.alt = "";
    box.append(img);
    if (st.msg_type === "video") {
      const b = document.createElement("span");
      b.className = "status-peek-badge";
      b.innerHTML = SVG.play;
      box.append(b);
    }
    return box;
  }
  box.innerHTML = st.msg_type === "video" ? SVG.play : SVG.image;
  return box;
}

function renderStatusList() {
  const prevAvatars = new Map();
  for (const prevItem of el.chatList.querySelectorAll(".chat-item[data-chat-jid]")) {
    const jidKey = prevItem.dataset.chatJid;
    const prevAv = prevItem.querySelector(".avatar");
    if (jidKey && prevAv) prevAvatars.set(jidKey, prevAv);
  }
  el.chatList.innerHTML = "";
  const { myItems, myGroups, contactGroups } = splitStatusGroups(state.statusUpdates);

  const myRow = document.createElement("div");
  myRow.className = "chat-item";
  const myWrap = document.createElement("div");
  myWrap.className = "status-avatar-wrap";
  const myAv = document.createElement("div");
  myAv.className = "avatar";
  renderAvatar(myAv, "My Status", resolveChatAvatarUrl("me"), null);
  myWrap.append(createSegmentedRingSvg(Math.max(1, myItems.length)), myAv);
  const myInfo = document.createElement("div");
  myInfo.className = "chat-info";
  const myTop = document.createElement("div");
  myTop.className = "chat-top";
  const myName = document.createElement("span");
  myName.className = "chat-name";
  myName.textContent = "My Status";
  const myTime = document.createElement("span");
  myTime.className = "chat-time";
  myTime.textContent = myItems.length ? formatStatusTime(myItems[0].ts) : "New";
  myTop.append(myName, myTime);
  const myPrev = document.createElement("div");
  myPrev.className = "chat-preview";
  myPrev.textContent = myItems.length
    ? `${myItems.length} update${myItems.length > 1 ? "s" : ""} - click to view`
    : "Tap to add status update";
  myInfo.append(myTop, myPrev);
  myRow.append(myWrap, myInfo);
  if (myItems.length > 0) myRow.append(buildStatusPeekThumb(myItems[0], true));
  myRow.onclick = () => {
    if (myGroups.length > 0) openStatusViewer(myGroups, 0, 0);
    else openPostStatusModal();
  };
  el.chatList.append(myRow);

  const secLbl = document.createElement("div");
  secLbl.className = "status-list-section-label";
  secLbl.textContent = "Recent Updates";
  el.chatList.append(secLbl);

  if (contactGroups.length === 0) {
    const empty = document.createElement("div");
    empty.style.padding = "18px 14px";
    empty.style.color = "var(--muted)";
    empty.style.fontSize = "12.5px";
    empty.textContent = "No contact status updates yet.";
    el.chatList.append(empty);
    return;
  }
  contactGroups.forEach((g, idx) => {
    const item = document.createElement("div");
    item.className = "chat-item";
    item.onclick = () => openStatusViewer(contactGroups, idx, 0);

    const wrap = document.createElement("div");
    wrap.className = "status-avatar-wrap";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    renderAvatar(avatar, g.senderName, resolveChatAvatarUrl(g.senderJid), g.senderJid);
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
    preview.textContent = `${cnt} update${cnt > 1 ? "s" : ""} - ${g.latest.text || `[${g.latest.msg_type}]`}`;
    info.append(top, preview);
    item.append(wrap, info, buildStatusPeekThumb(g.latest, true));
    el.chatList.append(item);
  });
}

function renderStatusMainPane() {
  if (!el.statusMainPane || !el.statusMainMyList || !el.statusMainRecentGrid) return;
  const { myItems, myGroups, contactGroups } = splitStatusGroups(state.statusUpdates);

  el.statusMainMyList.innerHTML = "";
  const myHead = document.createElement("h4");
  myHead.textContent = "My Status";
  el.statusMainMyList.append(myHead);
  const myCardWrap = document.createElement("div");
  myCardWrap.className = "status-my-card";
  if (!myItems.length) {
    const empty = document.createElement("div");
    empty.className = "status-empty-card";
    empty.textContent = "You have not shared any status updates in the last 24 hours. Click Post Update to share a text note, photo, or video.";
    myCardWrap.append(empty);
  } else {
    myItems.forEach((st) => {
      const row = document.createElement("div");
      row.className = "status-my-row";
      const left = document.createElement("div");
      left.className = "status-my-left";
      left.onclick = () => {
        if (myGroups.length) {
          const itemIdx = myGroups[0].items.findIndex((i) => i.id === st.id);
          openStatusViewer(myGroups, 0, Math.max(0, itemIdx));
        }
      };
      const wrap = document.createElement("div");
      wrap.className = "status-avatar-wrap";
      const av = document.createElement("div");
      av.className = "avatar";
      renderAvatar(av, "Me", resolveChatAvatarUrl("me"), null);
      wrap.append(createSegmentedRingSvg(1), av);
      const info = document.createElement("div");
      info.className = "chat-info";
      const title = document.createElement("div");
      title.className = "chat-name";
      title.textContent = st.text || `[${st.msg_type}]`;
      const sub = document.createElement("div");
      sub.className = "chat-preview";
      sub.textContent = `${st.msg_type.toUpperCase()} - ${formatStatusTime(st.ts)}`;
      info.append(title, sub);
      left.append(wrap, info);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-danger btn-xs";
      delBtn.textContent = "Delete";
      delBtn.onclick = async () => {
        const ok = await showConfirm("Delete Status", "Remove this status update?", true, "Delete");
        if (!ok) return;
        try {
          await invoke("revoke_status", { accountId: state.activeAccountId, msgId: st.id });
          showToast("Status deleted", "info");
          await refreshChats();
        } catch (err) {
          showToast("Delete status failed: " + err, "error");
        }
      };
      row.append(left, buildStatusPeekThumb(st, false), delBtn);
      myCardWrap.append(row);
    });
  }
  el.statusMainMyList.append(myCardWrap);

  el.statusMainRecentGrid.innerHTML = "";
  const recHead = document.createElement("h4");
  recHead.textContent = "Recent Updates";
  el.statusMainRecentGrid.append(recHead);
  if (!contactGroups.length) {
    const empty = document.createElement("div");
    empty.className = "status-empty-card";
    empty.textContent = "Recent status updates from contacts will appear here.";
    el.statusMainRecentGrid.append(empty);
  } else {
    const gridWrap = document.createElement("div");
    gridWrap.className = "status-recent-grid";
    contactGroups.forEach((g, idx) => {
      const card = document.createElement("div");
      card.className = "status-grid-card";
      card.onclick = () => openStatusViewer(contactGroups, idx, 0);
      const wrap = document.createElement("div");
      wrap.className = "status-avatar-wrap";
      const av = document.createElement("div");
      av.className = "avatar";
      renderAvatar(av, g.senderName, resolveChatAvatarUrl(g.senderJid), g.senderJid);
      wrap.append(createSegmentedRingSvg(g.items.length), av);
      const info = document.createElement("div");
      info.className = "chat-info";
      const nm = document.createElement("div");
      nm.className = "chat-name";
      nm.textContent = g.senderName;
      const tm = document.createElement("div");
      tm.className = "chat-preview";
      tm.textContent = `${g.items.length} update${g.items.length > 1 ? "s" : ""} - ${formatStatusTime(g.latest.ts)}`;
      info.append(nm, tm);
      const leftPart = document.createElement("div");
      leftPart.className = "status-card-left";
      leftPart.append(wrap, info);
      card.append(leftPart, buildStatusPeekThumb(g.latest, false));
      gridWrap.append(card);
    });
    el.statusMainRecentGrid.append(gridWrap);
  }
}

if (el.statusMainPostBtn) {
  el.statusMainPostBtn.addEventListener("click", openPostStatusModal);
}

function renderCallLogs() {
  const prevAvatars = new Map();
  for (const prevItem of el.chatList.querySelectorAll(".chat-item[data-chat-jid]")) {
    const jidKey = prevItem.dataset.chatJid;
    const prevAv = prevItem.querySelector(".avatar");
    if (jidKey && prevAv) prevAvatars.set(jidKey, prevAv);
  }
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
    renderAvatar(avatar, c.peer_name, c.avatar_url, c.peer_jid);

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

const LABEL_COLORS = ["#10b981", "#38bdf8", "#f59e0b", "#f43f5e", "#a855f7"];

async function loadBusinessData() {
  try {
    const bundle = await invoke("list_labels", { accountId: state.activeAccountId });
    state.labels = (bundle && bundle.labels) || [];
    state.chatLabels = (bundle && bundle.memberships) || [];
  } catch {}
  try {
    state.quickReplies = (await invoke("list_quick_replies", { accountId: state.activeAccountId })) || [];
  } catch {}
}

function updateChatHeaderFlags() {
  const c = state.activeChat;
  if (el.menuChatPin) el.menuChatPin.textContent = t(c && c.pinned ? "chatMenu.unpin" : "chatMenu.pin");
  if (el.menuChatMute) el.menuChatMute.textContent = t(c && c.muted ? "chatMenu.unmute" : "chatMenu.mute");
  if (el.menuChatArchive) el.menuChatArchive.textContent = t(c && c.archived ? "chatMenu.unarchive" : "chatMenu.archive");
  if (el.menuChatLock) el.menuChatLock.textContent = t(c && c.locked ? "chatMenu.unlock" : "chatMenu.lock");
}

function renderChatList() {
  const prevChatScroll = el.chatList.scrollTop;
  const prevAvatars = new Map();
  for (const prevItem of el.chatList.querySelectorAll(".chat-item[data-chat-jid]")) {
    const jidKey = prevItem.dataset.chatJid;
    const prevAv = prevItem.querySelector(".avatar");
    if (jidKey && prevAv) prevAvatars.set(jidKey, prevAv);
  }
  const chatFrag = document.createDocumentFragment();

  if (state.activeTab === "archived" || state.activeTab === "locked") {
    const back = document.createElement("div");
    back.className = "folder-back-row";
    back.innerHTML = `${SVG.arrowLeft} <span>${escapeHtml(t(state.activeTab === "archived" ? "folder.backArchived" : "folder.backLocked"))}</span>`;
    back.onclick = () => {
      state.activeTab = "chats";
      refreshChats();
    };
    chatFrag.append(back);
  } else if (state.activeTab === "chats" && !state.searchQuery.trim()) {
    const archRow = document.createElement("div");
    archRow.className = "folder-row";
    archRow.innerHTML = `<span class="rich-msg-lead">${SVG.archive}<span>${escapeHtml(t("folder.archived"))}</span></span>${SVG.chevRight}`;
    archRow.onclick = () => {
      state.activeTab = "archived";
      refreshChats();
    };
    const lockRow = document.createElement("div");
    lockRow.className = "folder-row";
    lockRow.innerHTML = `<span class="rich-msg-lead">${SVG.lock}<span>${escapeHtml(t("folder.locked"))}</span></span>${SVG.chevRight}`;
    lockRow.onclick = async () => {
      try {
        const hasPin = await invoke("has_app_pin");
        if (hasPin) {
          const pin = await showPrompt(t("folder.locked"), t("folder.lockedPromptMsg"));
          if (!pin) return;
          const ok = await invoke("verify_app_pin", { pin });
          if (!ok) {
            showToast(t("folder.wrongPin"), "error");
            return;
          }
        }
      } catch {}
      state.activeTab = "locked";
      refreshChats();
    };
    chatFrag.append(archRow, lockRow);

    const strip = document.createElement("div");
    strip.className = "label-chips-row";
    for (const qf of [
      { id: null, label: t("folder.all") },
      { id: "unread", label: t("folder.unread") },
      { id: "favorites", label: t("folder.favorites") },
    ]) {
      const btn = document.createElement("button");
      btn.type = "button";
      const isAct = qf.id === null ? (!state.activeQuickFilter && !state.activeLabelFilter) : state.activeQuickFilter === qf.id;
      btn.className = "label-pill" + (isAct ? " active" : "");
      btn.textContent = qf.label;
      btn.onclick = () => {
        if (qf.id === null) {
          state.activeQuickFilter = null;
          state.activeLabelFilter = null;
        } else {
          state.activeQuickFilter = state.activeQuickFilter === qf.id ? null : qf.id;
          state.activeLabelFilter = null;
        }
        refreshChats();
      };
      strip.append(btn);
    }
    for (const lbl of state.labels) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "label-pill" + (state.activeLabelFilter === lbl.id ? " active" : "");
      const dot = document.createElement("span");
      dot.className = "label-dot";
      dot.style.background = LABEL_COLORS[Math.abs(lbl.color || 0) % LABEL_COLORS.length];
      chip.append(dot, document.createTextNode(lbl.name));
      chip.onclick = () => {
        state.activeQuickFilter = null;
        state.activeLabelFilter = state.activeLabelFilter === lbl.id ? null : lbl.id;
        renderChatList();
      };
      strip.append(chip);
    }
    chatFrag.append(strip);
  } else if (state.activeTab === "channels") {
    const chBtn = document.createElement("button");
    chBtn.type = "button";
    chBtn.className = "btn-secondary btn-xs status-new-btn";
    chBtn.textContent = t("folder.joinChannels");
    chBtn.onclick = openChannelsModal;
    chatFrag.append(chBtn);
  }

  let visibleChats = state.chats;
  if (state.activeTab === "chats" && state.activeLabelFilter) {
    const allowed = new Set(state.chatLabels.filter((m) => m.label_id === state.activeLabelFilter).map((m) => m.chat_jid));
    visibleChats = visibleChats.filter((c) => allowed.has(c.jid));
  }

  for (const chat of visibleChats) {
    const item = document.createElement("div");
    item.className = "chat-item" + (chat.jid === state.activeJid ? " active" : "");
    item.dataset.chatJid = chat.jid;
    item.onclick = () => selectChat(chat.jid, chat.name, chat.avatar_url, chat);

    const reusedAv = prevAvatars.get(chat.jid);
    const avatar = reusedAv || document.createElement("div");
    if (!reusedAv) avatar.className = "avatar";
    renderAvatar(avatar, chat.name, chat.avatar_url, chat.jid);

    const info = document.createElement("div");
    info.className = "chat-info";

    const top = document.createElement("div");
    top.className = "chat-top";
    const nameEl = document.createElement("span");
    nameEl.className = "chat-name";
    if (chat.pinned) nameEl.insertAdjacentHTML("beforeend", SVG.pin);
    nameEl.append(document.createTextNode(chat.name));
    if (chat.muted) nameEl.insertAdjacentHTML("beforeend", SVG.bellOff);

    const cLabels = state.chatLabels.filter((m) => m.chat_jid === chat.jid);
    if (cLabels.length > 0) {
      const dots = document.createElement("span");
      dots.className = "chat-label-dots";
      for (const m of cLabels.slice(0, 3)) {
        const lbl = state.labels.find((l) => l.id === m.label_id);
        if (!lbl) continue;
        const d = document.createElement("span");
        d.className = "label-dot";
        d.title = lbl.name;
        d.style.background = LABEL_COLORS[Math.abs(lbl.color || 0) % LABEL_COLORS.length];
        dots.append(d);
      }
      nameEl.append(dots);
    }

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
    chatFrag.append(item);
  }

  if (state.searchHits.length > 0) {
    const label = document.createElement("div");
    label.className = "section-label";
    label.textContent = "Messages";
    chatFrag.append(label);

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
      chatFrag.append(item);
    }
  }

  el.chatList.replaceChildren(chatFrag);
  el.chatList.scrollTop = prevChatScroll;
}

const autoMediaQueue = [];
let autoMediaRunning = 0;
function clearAutoMediaQueue() {
  autoMediaQueue.length = 0;
}
function enqueueAutoMedia(task) {
  autoMediaQueue.push(task);
  drainAutoMediaQueue();
}
function drainAutoMediaQueue() {
  while (autoMediaRunning < 2 && autoMediaQueue.length > 0) {
    const fn = autoMediaQueue.shift();
    autoMediaRunning++;
    Promise.resolve()
      .then(fn)
      .catch(() => {})
      .finally(() => {
        autoMediaRunning--;
        drainAutoMediaQueue();
      });
  }
}

function renderPinnedBanner() {
  if (!el.pinnedMsgBar) return;
  const pinnedList = Array.from(state.pinnedIds || []);
  if (!pinnedList.length || !state.activeJid) {
    el.pinnedMsgBar.classList.add("hidden");
    el.pinnedMsgBar.innerHTML = "";
    return;
  }
  const pid = pinnedList[0];
  const msgObj = (state.renderedMessages || []).find((m) => m.id === pid);
  el.pinnedMsgBar.innerHTML = "";
  const main = document.createElement("div");
  main.className = "pinned-msg-main";
  const iconWrap = document.createElement("span");
  iconWrap.className = "rich-msg-lead";
  iconWrap.innerHTML = SVG.pin;
  const txt = document.createElement("span");
  txt.className = "pinned-msg-text";
  txt.textContent = msgObj ? `${msgObj.from_me ? "You" : msgObj.sender_name}: ${msgObj.text || `[${msgObj.msg_type}]`}` : "Pinned message";
  main.append(iconWrap, txt);
  main.onclick = () => {
    const row = el.messageList.querySelector(`[data-msg-id="${CSS.escape(pid)}"]`);
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      row.classList.add("msg-highlight");
      setTimeout(() => row.classList.remove("msg-highlight"), 1900);
    }
  };
  const unpinBtn = document.createElement("button");
  unpinBtn.type = "button";
  unpinBtn.className = "btn-secondary btn-xs";
  unpinBtn.textContent = "Unpin";
  unpinBtn.onclick = async (e) => {
    e.stopPropagation();
    try {
      await invoke("pin_message_in_chat", {
        accountId: state.activeAccountId,
        chatJid: state.activeJid,
        msgId: pid,
        fromMe: msgObj ? msgObj.from_me : false,
        senderJid: msgObj ? msgObj.sender_jid : null,
        pin: false,
        durationDays: null,
      });
      state.pinnedIds.delete(pid);
      renderPinnedBanner();
    } catch (err) {
      showToast("Unpin failed: " + err, "error");
    }
  };
  el.pinnedMsgBar.append(main, unpinBtn);
  el.pinnedMsgBar.classList.remove("hidden");
}

function closeInChatFind() {
  state.findMatches = [];
  state.findIdx = -1;
  if (el.inchatFindBar) el.inchatFindBar.classList.add("hidden");
  if (el.inchatFindInput) el.inchatFindInput.value = "";
  if (el.inchatFindCount) el.inchatFindCount.textContent = "";
  for (const r of el.messageList.querySelectorAll(".msg-row.find-match")) {
    r.classList.remove("find-match", "active");
  }
}

function runInChatFind() {
  const q = ((el.inchatFindInput && el.inchatFindInput.value) || "").trim().toLowerCase();
  for (const r of el.messageList.querySelectorAll(".msg-row.find-match")) {
    r.classList.remove("find-match", "active");
  }
  state.findMatches = [];
  state.findIdx = -1;
  if (!q) {
    if (el.inchatFindCount) el.inchatFindCount.textContent = "";
    return;
  }
  for (const row of el.messageList.querySelectorAll(".msg-row")) {
    const txt = (row.querySelector(".msg-body")?.innerText || "").toLowerCase();
    if (txt.includes(q)) {
      row.classList.add("find-match");
      state.findMatches.push(row);
    }
  }
  if (state.findMatches.length > 0) {
    state.findIdx = state.findMatches.length - 1;
    stepInChatFind(0);
  } else if (el.inchatFindCount) {
    el.inchatFindCount.textContent = "0 / 0";
  }
}

function stepInChatFind(delta) {
  if (!state.findMatches.length) return;
  if (state.findMatches[state.findIdx]) state.findMatches[state.findIdx].classList.remove("active");
  state.findIdx = (state.findIdx + delta + state.findMatches.length) % state.findMatches.length;
  const row = state.findMatches[state.findIdx];
  row.classList.add("active");
  row.scrollIntoView({ behavior: "smooth", block: "center" });
  if (el.inchatFindCount) {
    el.inchatFindCount.textContent = `${state.findIdx + 1} / ${state.findMatches.length}`;
  }
}

function openInChatFind() {
  if (!state.activeJid || !el.inchatFindBar) return;
  el.inchatFindBar.classList.remove("hidden");
  if (el.inchatFindInput) {
    el.inchatFindInput.focus();
    el.inchatFindInput.select();
  }
}

async function selectChat(jid, name, avatarUrl = null, chatObj = null) {
  const seq = ++state.selectSeq;
  if (state.activeJid && state.activeJid !== jid) {
    const draft = el.msgInput.value;
    if (draft && draft.trim()) state.drafts[state.activeJid] = draft;
    else delete state.drafts[state.activeJid];
    if (typingBroadcastActive) {
      typingBroadcastActive = false;
      invoke("set_typing_state", { accountId: state.activeAccountId, chatJid: state.activeJid, mode: "paused" }).catch(() => {});
    }
  }

  clearAutoMediaQueue();
  clearLinkPreviewQueue();
  releaseMediaElements(el.messageList);
  closeInChatFind();
  const prevActive = el.chatList.querySelector(".chat-item.active");
  if (prevActive) prevActive.classList.remove("active");
  const nextActive = el.chatList.querySelector(`.chat-item[data-chat-jid="${CSS.escape(jid)}"]`);
  let hadUnread = false;
  if (nextActive) {
    nextActive.classList.add("active");
    const badge = nextActive.querySelector(".badge");
    if (badge) {
      hadUnread = true;
      badge.remove();
    }
  }

  const chatEntry = chatObj || state.chats.find((c) => c.jid === jid) || { jid, name, pinned: false, muted: false, locked: false, archived: false, is_favorite: false };
  if (chatEntry.unread_count > 0) {
    hadUnread = true;
    chatEntry.unread_count = 0;
  }

  state.activeJid = jid;
  state.activeChat = chatEntry;
  state.msgOffset = 0;
  state.pendingMentions = [];
  chatPinnedToBottom = true;
  lastMsgScrollTop = 0;
  lastMsgScrollHeight = 0;
  if (el.composerSuggest) el.composerSuggest.classList.add("hidden");
  setReplyTarget(null);
  el.emptyState.classList.add("hidden");
  if (el.statusMainPane) el.statusMainPane.classList.add("hidden");
  el.chatView.classList.remove("hidden");
  const isCh = jid.endsWith("@newsletter");
  const chMeta = isCh ? state.newsletters.find((n) => n.jid === jid) : null;
  const canPostChannel = Boolean(chMeta && (chMeta.role === "owner" || chMeta.role === "admin"));
  el.composer.classList.toggle("hidden", jid === "status@broadcast" || (isCh && !canPostChannel));
  renderAvatar(el.activeAvatar, name, avatarUrl, jid);
  el.activeName.textContent = name || jid;
  const cachedPresence = state.presenceMap[jid];
  if (cachedPresence) {
    el.activeJid.textContent = cachedPresence.online
      ? "online"
      : (cachedPresence.last_seen ? `last seen ${formatStatusTime(cachedPresence.last_seen)}` : jid);
  } else {
    el.activeJid.textContent = jid;
  }
  updateChatHeaderFlags();

  el.msgInput.value = state.drafts[jid] || "";
  autoResizeComposer();

  invoke("subscribe_presence", { accountId: state.activeAccountId, chatJid: jid }).catch(() => {});
  if (jid.endsWith("@g.us") && !state.groupParticipants[jid]) {
    invoke("get_group_info", { accountId: state.activeAccountId, groupJid: jid })
      .then((info) => {
        if (info && info.participants) state.groupParticipants[jid] = info.participants;
      })
      .catch(() => {});
  }

  let msgs = [];
  try {
    const snap = await invoke("open_chat_snapshot", {
      accountId: state.activeAccountId,
      chatJid: jid,
      limit: 100,
    });
    if (seq !== state.selectSeq) return;
    state.starredIds = new Set((snap && snap.starred_ids) || []);
    state.pinnedIds = new Set((snap && snap.pinned_ids) || []);
    msgs = (snap && snap.messages) || [];
  } catch {
    if (seq !== state.selectSeq) return;
    state.starredIds = new Set();
    state.pinnedIds = new Set();
    msgs = await invoke("get_messages", { accountId: state.activeAccountId, chatJid: jid, limit: 100, offset: 0 });
  }
  if (seq !== state.selectSeq) return;

  if (isCh) {
    try {
      const nlMsgs = await invoke("fetch_newsletter_messages", {
        accountId: state.activeAccountId,
        newsletterJid: jid,
        count: 30,
      });
      if (seq !== state.selectSeq) return;
      if (Array.isArray(nlMsgs) && nlMsgs.length > 0) {
        msgs = await invoke("get_messages", {
          accountId: state.activeAccountId,
          chatJid: jid,
          limit: 100,
          offset: 0,
        });
      }
    } catch {}
  }
  if (seq !== state.selectSeq) return;

  renderMessages(msgs);
  renderPinnedBanner();
  if (msgs.length > 0 && msgs.length < 25 && !isCh) {
    invoke("sync_chat_history", {
      accountId: state.activeAccountId,
      chatJid: jid,
      count: 50,
    }).catch(() => {});
  }
  if (hadUnread) {
    refreshAccounts().catch(() => {});
  }
  el.msgInput.focus();
}

function buildMessagesSignature(msgs) {
  if (!Array.isArray(msgs) || !msgs.length) return "";
  return msgs
    .map((m) => `${m.id}:${m.edited ? 1 : 0}:${m.receipt_status || 0}:${m.msg_type || ""}:${m.reactions_json || ""}:${m.poll_options_json || ""}`)
    .join("|");
}

function createLoadOlderButton() {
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
      if (!el.messageList.querySelector(`[data-msg-id="${CSS.escape(m.id)}"]`)) {
        frag.appendChild(createMessageElement(m));
      }
    }
    el.messageList.prepend(frag);
    state.renderedMessages = [...older, ...(state.renderedMessages || [])];
    if (older.length >= 100) {
      addLoadOlderButton();
    } else if (state.activeJid && !state.activeJid.endsWith("@newsletter")) {
      addSyncPhoneButton();
    }
    el.messageList.scrollTop = el.messageList.scrollHeight - prevHeight;
  };
  return btn;
}

let chatPinnedToBottom = true;
let lastMsgScrollTop = 0;
let lastMsgScrollHeight = 0;

function lockMessageListToBottom() {
  if (!el.messageList) return;
  el.messageList.scrollTop = el.messageList.scrollHeight;
  lastMsgScrollTop = el.messageList.scrollTop;
  lastMsgScrollHeight = el.messageList.scrollHeight;
  chatPinnedToBottom = true;
  if (el.scrollBottomBtn) el.scrollBottomBtn.classList.add("hidden");
}

function keepScrollAfterMediaChange(row, wasPinned, prevTop, prevHeight) {
  if (!el.messageList) return;
  if (wasPinned || chatPinnedToBottom) {
    lockMessageListToBottom();
    return;
  }
  const delta = el.messageList.scrollHeight - prevHeight;
  if (delta > 0 && row && row.offsetTop < prevTop + 24) {
    el.messageList.scrollTop = prevTop + delta;
  }
  lastMsgScrollTop = el.messageList.scrollTop;
  lastMsgScrollHeight = el.messageList.scrollHeight;
}

function renderMessages(msgs, { preserveScroll = false } = {}) {
  const prevTop = el.messageList.scrollTop;
  const prevHeight = el.messageList.scrollHeight;
  const wasNearBottom = prevHeight - (prevTop + el.messageList.clientHeight) < 160;
  state.renderedMessages = msgs || [];
  releaseMediaElements(el.messageList);
  el.messageList.innerHTML = "";
  el.messageList.dataset.lastDateKey = "";
  const frag = document.createDocumentFragment();
  if (msgs.length >= 100) {
    frag.appendChild(createLoadOlderButton());
  } else if (msgs.length > 0 && state.activeJid && !state.activeJid.endsWith("@newsletter")) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "load-older-btn rich-msg-lead";
    btn.style.margin = "4px auto 12px";
    btn.innerHTML = `${SVG.sync} <span>Sync older messages from phone</span>`;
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
      } catch (err) {
        showToast("Sync failed: " + err, "error");
      }
    };
    frag.appendChild(btn);
  }
  let prevDk = "";
  for (const m of msgs) {
    const dk = getDateKey(m.ts);
    if (dk && prevDk !== dk) {
      prevDk = dk;
      const sep = document.createElement("div");
      sep.className = "date-separator";
      sep.dataset.dateKey = dk;
      const pill = document.createElement("span");
      pill.className = "date-pill";
      pill.textContent = formatDatePill(m.ts);
      sep.append(pill);
      frag.appendChild(sep);
    }
    frag.appendChild(createMessageElement(m));
  }
  el.messageList.dataset.lastDateKey = prevDk;
  el.messageList.appendChild(frag);
  appendPendingUploadsToChat();
  if (!preserveScroll || wasNearBottom || chatPinnedToBottom) {
    lockMessageListToBottom();
  } else {
    el.messageList.scrollTop = prevTop + Math.max(0, el.messageList.scrollHeight - prevHeight);
    lastMsgScrollTop = el.messageList.scrollTop;
    lastMsgScrollHeight = el.messageList.scrollHeight;
  }
}

function addSyncPhoneButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "load-older-btn rich-msg-lead";
  btn.innerHTML = `${SVG.sync} <span>Sync older messages from phone</span>`;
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
          btn.innerHTML = `${SVG.sync} <span>Sync older messages from phone</span>`;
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
  el.messageList.prepend(createLoadOlderButton());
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
const linkPreviewQueue = [];
let linkPreviewRunning = 0;

function clearLinkPreviewQueue() {
  linkPreviewQueue.length = 0;
}

function drainLinkPreviewQueue() {
  while (linkPreviewRunning < 2 && linkPreviewQueue.length > 0) {
    const fn = linkPreviewQueue.shift();
    linkPreviewRunning++;
    Promise.resolve()
      .then(fn)
      .catch(() => {})
      .finally(() => {
        linkPreviewRunning--;
        drainLinkPreviewQueue();
      });
  }
}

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
  if (linkPreviewCache.size >= 60) {
    const oldest = linkPreviewCache.keys().next().value;
    if (oldest) linkPreviewCache.delete(oldest);
  }
  const p = new Promise((resolve) => {
    linkPreviewQueue.push(async () => {
      try {
        resolve(await invoke("fetch_link_preview", { url }));
      } catch {
        resolve(null);
      }
    });
    drainLinkPreviewQueue();
  });
  linkPreviewCache.set(url, p);
  return p;
}

async function attachLinkPreviewCard(bubble, afterEl, url) {
  if (!linkPreviewCache.has(url) && linkPreviewQueue.length >= 8) return;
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
    img.onload = () => {
      if (chatPinnedToBottom) lockMessageListToBottom();
    };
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
  const wasPinned = chatPinnedToBottom;
  const prevTop = el.messageList ? el.messageList.scrollTop : 0;
  const prevHeight = el.messageList ? el.messageList.scrollHeight : 0;
  afterEl.insertAdjacentElement("afterend", card);
  keepScrollAfterMediaChange(bubble.closest(".msg-row"), wasPinned, prevTop, prevHeight);
}

function appendMessageBubble(m) {
  if (m && m.id && el.messageList.querySelector(`[data-msg-id="${CSS.escape(m.id)}"]`)) {
    return;
  }
  state.renderedMessages = [...(state.renderedMessages || []), m];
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
          showToast("Original message is older than loaded view: load older messages to jump to it", "info");
        }
      };
    }
    bubble.append(qbox);
  }

  const isViewOnce = Boolean(m.text && m.text.startsWith("👁️ View Once · "));
  const viewOnceOpened = isViewOnce && state.viewedOnceIds.has(m.id);
  let voBadgeEl = null;
  if (isViewOnce) {
    voBadgeEl = document.createElement("div");
    voBadgeEl.className = "vo-badge" + (viewOnceOpened ? " opened" : "");
    voBadgeEl.innerHTML = `${SVG.eye} <span>${viewOnceOpened ? "Opened" : "View Once"}</span>`;
    bubble.append(voBadgeEl);
  }

  const displayText = isViewOnce ? m.text.replace(/^👁️ View Once · /, "") : m.text;
  const body = document.createElement("div");
  body.className = "msg-body" + (m.msg_type === "deleted" ? " msg-deleted" : "");
  body.innerHTML = formatWhatsAppText(viewOnceOpened ? "Photo / Video viewed" : displayText);
  bubble.append(body);

  // Interactive Location / Contact Cards
  if (m.msg_type === "text" && m.text) {
    const locMatch = m.text.match(/^\[Location:\s*(.*?)\s*\((-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\)\]$/);
    if (locMatch) {
      const card = document.createElement("div");
      card.className = "rich-msg-card";
      const lbl = document.createElement("span");
      lbl.className = "rich-msg-lead";
      lbl.innerHTML = `${SVG.mapPin} <span>${escapeHtml(locMatch[1] || "Pinned Location")}</span>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-secondary btn-xs";
      btn.textContent = "Open Map";
      btn.onclick = (e) => {
        e.stopPropagation();
        if (openerApi) openerApi.openUrl(`https://www.openstreetmap.org/?mlat=${locMatch[2]}&mlon=${locMatch[3]}#map=16/${locMatch[2]}/${locMatch[3]}`);
      };
      card.append(lbl, btn);
      bubble.append(card);
    }
    const contactMatch = m.text.match(/^\[Contact:\s*([^|\]]+?)(?:\s*\|\s*([^\]]+))?\]$/);
    if (contactMatch && contactMatch[2]) {
      const card = document.createElement("div");
      card.className = "rich-msg-card";
      const lbl = document.createElement("span");
      lbl.className = "rich-msg-lead";
      lbl.innerHTML = `${SVG.user} <span>${escapeHtml(contactMatch[1].trim())}</span>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-primary btn-xs";
      btn.textContent = "Chat";
      btn.onclick = (e) => {
        e.stopPropagation();
        const digits = contactMatch[2].replace(/\D/g, "");
        if (digits) selectChat(`${digits}@s.whatsapp.net`, contactMatch[1].trim());
      };
      card.append(lbl, btn);
      bubble.append(card);
    }
    const prodMatch = m.text.match(/^\[Product:\s*([^|\]]*)\|\s*([^|\]]*)\|\s*([^|\]]*)\|\s*([^\]]*)\]$/);
    if (prodMatch) {
      const card = document.createElement("div");
      card.className = "rich-msg-card";
      const lbl = document.createElement("span");
      lbl.className = "rich-msg-lead";
      const pricePart = prodMatch[2].trim() ? ` (${prodMatch[2].trim()})` : "";
      lbl.innerHTML = `${SVG.bag} <span>${escapeHtml(prodMatch[1].trim() + pricePart)}</span>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-secondary btn-xs";
      const pUrl = prodMatch[4].trim();
      const ownerJid = prodMatch[3].trim() || m.chat_jid;
      btn.textContent = pUrl ? "Open" : "Catalog";
      btn.onclick = (e) => {
        e.stopPropagation();
        if (pUrl && openerApi) openerApi.openUrl(pUrl);
        else openBusinessModal("catalog", ownerJid);
      };
      card.append(lbl, btn);
      bubble.append(card);
    }
    const orderMatch = m.text.match(/^\[Order:\s*([^|\]]*)\|\s*([^|\]]*)\|\s*([^|\]]*)\|\s*([^\]]*)\]$/);
    if (orderMatch) {
      const card = document.createElement("div");
      card.className = "rich-msg-card";
      const lbl = document.createElement("span");
      lbl.className = "rich-msg-lead";
      lbl.innerHTML = `${SVG.receipt} <span>${escapeHtml(orderMatch[4].trim() || `Order #${orderMatch[1].trim()}`)}</span>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-primary btn-xs";
      btn.textContent = "Inspect Order";
      btn.onclick = (e) => {
        e.stopPropagation();
        openBusinessModal("order", {
          sellerJid: orderMatch[3].trim() || m.chat_jid,
          orderId: orderMatch[1].trim(),
          token: orderMatch[2].trim(),
        });
      };
      card.append(lbl, btn);
      bubble.append(card);
    }
  }

  if (m.msg_type !== "deleted" && m.text) {
    const firstUrl = extractFirstUrl(m.text);
    if (firstUrl) {
      attachLinkPreviewCard(bubble, body, firstUrl);
    }
  }

  if (m.msg_type === "poll" && m.poll_options_json) {
    const list = document.createElement("div");
    list.className = "poll-options-list";
    renderPollOptionsInto(list, m);
    bubble.append(list);
  }

  let triggerSentLocalMedia = null;
  if (m.msg_type && m.msg_type !== "text" && m.msg_type !== "deleted" && m.msg_type !== "poll") {
    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "media-btn" + (viewOnceOpened ? " hidden" : "");
    loadBtn.textContent = isViewOnce ? `View Once (${m.msg_type})` : `Load ${m.msg_type}`;
    const performMediaLoad = async (silent = false) => {
      if (isViewOnce && state.viewedOnceIds.has(m.id)) {
        showToast("View Once message already opened", "info");
        return;
      }
      loadBtn.disabled = true;
      loadBtn.textContent = "Loading...";
      try {
        const localHit = !isViewOnce ? sentLocalMediaCache.get(m.id) : null;
        const res = localHit || await invoke("download_media", {
          accountId: state.activeAccountId,
          chatJid: m.chat_jid,
          msgId: m.id,
        });
        const wasPinned = chatPinnedToBottom;
        const prevTop = el.messageList ? el.messageList.scrollTop : 0;
        const prevHeight = el.messageList ? el.messageList.scrollHeight : 0;
        loadBtn.remove();
        if (isViewOnce && res.msg_type === "image") {
          state.viewedOnceIds.add(m.id);
          if (voBadgeEl) {
            voBadgeEl.classList.add("opened");
            voBadgeEl.innerHTML = `${SVG.eye} <span>Opened</span>`;
          }
          body.textContent = "View Once photo opened";
          openLightbox("View Once Photo", res.data_url, `view_once_${m.id}.jpg`);
          return;
        }
        const bindAsyncMediaScroll = (mediaEl) => {
          const onReady = () =>
            keepScrollAfterMediaChange(row, chatPinnedToBottom, lastMsgScrollTop, lastMsgScrollHeight);
          mediaEl.addEventListener("load", onReady, { once: true });
          mediaEl.addEventListener("loadedmetadata", onReady, { once: true });
        };
        if (res.msg_type === "sticker") {
          const img = document.createElement("img");
          img.className = "sticker-media";
          img.src = res.data_url;
          img.title = "Click Save Sticker to keep";
          bindAsyncMediaScroll(img);
          bubble.insertBefore(img, reactDisplay);
          const saveBtn = document.createElement("button");
          saveBtn.type = "button";
          saveBtn.className = "vn-speed-btn";
          saveBtn.textContent = "Save Sticker";
          saveBtn.style.marginTop = "4px";
          saveBtn.onclick = () => saveStickerDataUrl(res.data_url);
          bubble.insertBefore(saveBtn, reactDisplay);
        } else if (res.msg_type === "image") {
          const img = document.createElement("img");
          img.className = "media-preview";
          img.style.cursor = "zoom-in";
          img.src = res.data_url;
          img.onclick = () => openLightbox("Image", res.data_url, `image_${m.id}.jpg`);
          bindAsyncMediaScroll(img);
          bubble.insertBefore(img, reactDisplay);
        } else if (res.msg_type === "gif") {
          const gif = document.createElement("video");
          gif.className = "media-preview";
          gif.autoplay = true;
          gif.loop = true;
          gif.muted = true;
          gif.playsInline = true;
          gif.src = res.data_url;
          bindAsyncMediaScroll(gif);
          bubble.insertBefore(gif, reactDisplay);
          // Auto-record GIF in local Recent GIFs
          const savedGifs = loadSavedList(GIFS_KEY);
          if (!savedGifs.some((g) => g.dataUrl === res.data_url)) {
            savedGifs.unshift({ mime: res.mime || "video/mp4", dataUrl: res.data_url });
            saveSavedList(GIFS_KEY, savedGifs);
          }
        } else if (res.msg_type === "ptv") {
          const wrap = document.createElement("div");
          wrap.className = "ptv-circle-wrap";
          const vid = document.createElement("video");
          vid.controls = true;
          vid.playsInline = true;
          vid.src = res.data_url;
          bindAsyncMediaScroll(vid);
          wrap.append(vid);
          bubble.insertBefore(wrap, reactDisplay);
        } else if (res.msg_type === "audio") {
          const wrap = document.createElement("div");
          wrap.className = "vn-player-wrap";
          const audio = document.createElement("audio");
          audio.controls = true;
          audio.src = res.data_url;
          const speedBtn = document.createElement("button");
          speedBtn.type = "button";
          speedBtn.className = "vn-speed-btn";
          speedBtn.textContent = "1x";
          const speeds = [1, 1.5, 2];
          let sIdx = 0;
          speedBtn.onclick = () => {
            sIdx = (sIdx + 1) % speeds.length;
            audio.playbackRate = speeds[sIdx];
            speedBtn.textContent = `${speeds[sIdx]}x`;
          };
          wrap.append(audio, speedBtn);
          bubble.insertBefore(wrap, reactDisplay);
        } else if (res.msg_type === "video") {
          const video = document.createElement("video");
          video.controls = true;
          video.className = "media-preview";
          video.src = res.data_url;
          bindAsyncMediaScroll(video);
          bubble.insertBefore(video, reactDisplay);
          const dl = document.createElement("a");
          dl.href = res.data_url;
          dl.download = `video_${m.id}.mp4`;
          dl.className = "vn-speed-btn";
          dl.style.display = "inline-block";
          dl.style.marginTop = "4px";
          dl.textContent = "Save Video";
          bubble.insertBefore(dl, reactDisplay);
        } else {
          const link = document.createElement("a");
          link.href = res.data_url;
          link.download = `file_${m.id}`;
          link.className = "vn-speed-btn";
          link.style.display = "inline-block";
          link.textContent = "Save File";
          bubble.insertBefore(link, reactDisplay);
        }
        keepScrollAfterMediaChange(row, wasPinned, prevTop, prevHeight);
      } catch (err) {
        loadBtn.disabled = false;
        loadBtn.textContent = "Retry load";
        if (!silent) alert("Media load failed: " + err);
      }
    };
    loadBtn.onclick = () => performMediaLoad(false);
    bubble.append(loadBtn);
    if (!isViewOnce && sentLocalMediaCache.has(m.id)) {
      triggerSentLocalMedia = () => performMediaLoad(true);
    } else if (!isViewOnce && isAutoMediaEnabled() && ["image", "sticker", "audio", "gif"].includes(m.msg_type)) {
      enqueueAutoMedia(() => (loadBtn.isConnected ? performMediaLoad(true) : Promise.resolve()));
    }
  }

  const reactDisplay = document.createElement("div");
  reactDisplay.className = "reactions-display";
  renderReactions(reactDisplay, m.reactions_json);
  bubble.append(reactDisplay);
  if (triggerSentLocalMedia) triggerSentLocalMedia();

  row._msgObj = m;
  if (m.msg_type !== "deleted") {
    const actions = document.createElement("div");
    actions.className = "bubble-actions";

    for (const em of ["👍", "❤️", "😂"]) {
      const rb = document.createElement("button");
      rb.type = "button";
      rb.className = "act-btn";
      rb.textContent = em;
      rb.onclick = () => sendReaction(m, em);
      actions.append(rb);
    }

    const menuTrigger = document.createElement("button");
    menuTrigger.type = "button";
    menuTrigger.className = "act-btn";
    menuTrigger.innerHTML = SVG.chevDown;
    menuTrigger.title = "Message actions";
    menuTrigger.onclick = (e) => {
      e.stopPropagation();
      const rect = menuTrigger.getBoundingClientRect();
      showFloatingCtxMenu(buildMsgMenuItems(m, row), rect.left, rect.bottom + 4);
    };
    actions.append(menuTrigger);

    bubble.append(actions);
  }

  const footer = document.createElement("div");
  footer.className = "msg-footer";

  const starBadge = document.createElement("span");
  starBadge.className = "star-badge" + (state.starredIds.has(m.id) ? "" : " hidden");
  starBadge.innerHTML = SVG.star;
  footer.append(starBadge);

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

async function toggleStarMessage(m, row) {
  const nextStar = !state.starredIds.has(m.id);
  try {
    await invoke("star_message", {
      accountId: state.activeAccountId,
      chatJid: m.chat_jid,
      msgId: m.id,
      fromMe: m.from_me,
      senderJid: m.sender_jid,
      starred: nextStar,
    });
    if (nextStar) state.starredIds.add(m.id);
    else state.starredIds.delete(m.id);
    const badge = row && row.querySelector(".star-badge");
    if (badge) badge.classList.toggle("hidden", !nextStar);
  } catch (err) {
    showToast("Star failed: " + err, "error");
  }
}

function buildMsgMenuItems(m, row) {
  const items = [];
  if (m.msg_type !== "deleted") {
    items.push({ label: "Reply", action: () => setReplyTarget(m) });
    items.push({ label: "React with Emoji...", action: () => openEmojiPickerForReaction(m) });
    items.push({
      label: state.starredIds.has(m.id) ? "Unstar Message" : "Star Message",
      action: () => toggleStarMessage(m, row),
    });
    const isPinnedMsg = state.pinnedIds.has(m.id);
    items.push({
      label: isPinnedMsg ? "Unpin Message" : "Pin in Chat (7d)",
      action: async () => {
        try {
          await invoke("pin_message_in_chat", {
            accountId: state.activeAccountId,
            chatJid: m.chat_jid,
            msgId: m.id,
            fromMe: m.from_me,
            senderJid: m.sender_jid,
            pin: !isPinnedMsg,
            durationDays: 7,
          });
          if (isPinnedMsg) state.pinnedIds.delete(m.id);
          else state.pinnedIds.add(m.id);
          renderPinnedBanner();
        } catch (err) {
          showToast("Pin failed: " + err, "error");
        }
      },
    });
    items.push({ label: "Forward Message", action: () => openForwardModal(m) });
  }
  const bodyText = (row && row.querySelector(".msg-body")?.innerText) || m.text || "";
  if (bodyText) {
    items.push({
      label: "Copy Text",
      action: () => navigator.clipboard?.writeText(bodyText),
    });
  }
  if (m.from_me && m.msg_type === "text") {
    items.push({ label: "Edit Message", action: () => setEditTarget(m) });
  }
  if (m.from_me && m.msg_type !== "deleted") {
    items.push({ label: "Delete for Everyone", danger: true, action: () => deleteMessage(m, true) });
  }
  items.push({ label: "Delete for Me", danger: true, action: () => deleteMessage(m, false) });
  const timeTxt = formatTime(m.ts);
  const statusTxt = m.from_me
    ? (m.receipt_status >= 2 ? "Read" : m.receipt_status === 1 ? "Delivered" : "Sent")
    : "Received";
  items.push({
    label: "Message Info",
    action: () => showToast(`${statusTxt} • ${timeTxt}`, "info"),
  });
  return items;
}

function showFloatingCtxMenu(items, clientX, clientY) {
  ctxMenu.innerHTML = "";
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
  const mw = ctxMenu.offsetWidth || 180;
  const mh = ctxMenu.offsetHeight || 160;
  const x = Math.min(clientX, window.innerWidth - mw - 8);
  const y = Math.min(clientY, window.innerHeight - mh - 8);
  ctxMenu.style.left = `${Math.max(4, x)}px`;
  ctxMenu.style.top = `${Math.max(4, y)}px`;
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
  const activeChatJid = state.activeJid;
  el.msgInput.value = "";
  delete state.drafts[activeChatJid];
  if (typingBroadcastActive) {
    typingBroadcastActive = false;
    invoke("set_typing_state", { accountId: state.activeAccountId, chatJid: activeChatJid, mode: "paused" }).catch(() => {});
  }
  autoResizeComposer();
  setReplyTarget(null);
  clearComposerLinkPreview();

  try {
    const mentioned = Array.from(
      new Set(
        (state.pendingMentions || [])
          .filter((mt) => text.includes("@" + mt.name))
          .map((mt) => mt.jid)
      )
    );
    state.pendingMentions = [];
    const sent = await invoke("send_message", {
      accountId: state.activeAccountId,
      chatJid: state.activeJid,
      text,
      replyToId: reply ? reply.id : null,
      replyToSender: reply ? reply.sender_jid : null,
      replyToText: reply ? reply.text : null,
      mentionedJids: mentioned.length ? mentioned : null,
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

let typingBroadcastActive = false;
let typingIdleTimer = null;

function hideComposerSuggest() {
  if (el.composerSuggest) {
    el.composerSuggest.classList.add("hidden");
    el.composerSuggest.innerHTML = "";
  }
}

function updateComposerSuggestions() {
  if (!el.composerSuggest || !state.activeJid) return;
  const val = el.msgInput.value;

  // Quick Replies trigger on leading slash
  if (val.startsWith("/") && !val.includes("\n") && !val.includes(" ")) {
    const q = val.slice(1).toLowerCase();
    const matches = (state.quickReplies || []).filter(
      (qr) =>
        qr.shortcut.toLowerCase().includes(q) ||
        qr.message.toLowerCase().includes(q) ||
        (qr.keywords || []).some((k) => k.toLowerCase().includes(q))
    );
    if (matches.length === 0) {
      hideComposerSuggest();
      return;
    }
    el.composerSuggest.innerHTML = "";
    matches.slice(0, 8).forEach((qr, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "suggest-item" + (idx === 0 ? " active" : "");
      btn.innerHTML = `<span>/${escapeHtml(qr.shortcut)}</span><span class="suggest-sub">${escapeHtml(qr.message)}</span>`;
      btn.onclick = () => {
        el.msgInput.value = qr.message;
        hideComposerSuggest();
        autoResizeComposer();
        el.msgInput.focus();
      };
      el.composerSuggest.append(btn);
    });
    el.composerSuggest.classList.remove("hidden");
    return;
  }

  // @Mention autocomplete in groups
  if (state.activeJid.endsWith("@g.us")) {
    const pos = el.msgInput.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const match = before.match(/(?:^|\s)@([^\s@]{0,24})$/);
    if (match) {
      const q = match[1].toLowerCase();
      const members = state.groupParticipants[state.activeJid] || [];
      const matches = members.filter(
        (p) => p.name.toLowerCase().includes(q) || p.jid.toLowerCase().includes(q)
      );
      if (matches.length > 0) {
        el.composerSuggest.innerHTML = "";
        matches.slice(0, 8).forEach((p, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "suggest-item" + (idx === 0 ? " active" : "");
          btn.innerHTML = `<span>@${escapeHtml(p.name)}</span><span class="suggest-sub">${escapeHtml(p.role)}</span>`;
          btn.onclick = () => {
            const replaceStart = before.length - match[1].length - 1;
            const after = val.slice(pos);
            const inserted = `@${p.name} `;
            el.msgInput.value = val.slice(0, replaceStart) + inserted + after;
            const nextPos = replaceStart + inserted.length;
            el.msgInput.setSelectionRange(nextPos, nextPos);
            state.pendingMentions.push({ name: p.name, jid: p.jid });
            hideComposerSuggest();
            autoResizeComposer();
            el.msgInput.focus();
          };
          el.composerSuggest.append(btn);
        });
        el.composerSuggest.classList.remove("hidden");
        return;
      }
    }
  }

  hideComposerSuggest();
}

el.msgInput.addEventListener("input", () => {
  autoResizeComposer();
  scheduleComposerLinkPreview();
  updateComposerSuggestions();
  if (state.activeJid && state.activeJid !== "status@broadcast" && !state.activeJid.endsWith("@newsletter")) {
    const hasText = el.msgInput.value.trim().length > 0;
    if (hasText && !typingBroadcastActive) {
      typingBroadcastActive = true;
      invoke("set_typing_state", { accountId: state.activeAccountId, chatJid: state.activeJid, mode: "composing" }).catch(() => {});
    }
    clearTimeout(typingIdleTimer);
    typingIdleTimer = setTimeout(() => {
      if (typingBroadcastActive && state.activeJid) {
        typingBroadcastActive = false;
        invoke("set_typing_state", { accountId: state.activeAccountId, chatJid: state.activeJid, mode: "paused" }).catch(() => {});
      }
    }, 3000);
  }
});

if (el.messageList && el.scrollBottomBtn) {
  el.messageList.addEventListener("scroll", () => {
    const curTop = el.messageList.scrollTop;
    const curHeight = el.messageList.scrollHeight;
    const gap = curHeight - curTop - el.messageList.clientHeight;
    const heightGrewWithoutScrollUp = curHeight > lastMsgScrollHeight && curTop >= lastMsgScrollTop - 2;
    if (!heightGrewWithoutScrollUp) {
      chatPinnedToBottom = gap < 140;
    }
    lastMsgScrollTop = curTop;
    lastMsgScrollHeight = curHeight;
    el.scrollBottomBtn.classList.toggle("hidden", gap < 140);
  });
  el.scrollBottomBtn.addEventListener("click", () => {
    chatPinnedToBottom = true;
    el.messageList.scrollTo({ top: el.messageList.scrollHeight, behavior: "smooth" });
  });
}
el.msgInput.addEventListener("keydown", (e) => {
  if (el.composerSuggest && !el.composerSuggest.classList.contains("hidden")) {
    const items = Array.from(el.composerSuggest.querySelectorAll(".suggest-item"));
    const cur = items.findIndex((i) => i.classList.contains("active"));
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (items[cur]) items[cur].classList.remove("active");
      if (items.length) items[(cur + 1) % items.length].classList.add("active");
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (items[cur]) items[cur].classList.remove("active");
      if (items.length) items[(cur - 1 + items.length) % items.length].classList.add("active");
      return;
    }
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
      e.preventDefault();
      const target = items[cur] || items[0];
      if (target) target.click();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      hideComposerSuggest();
      return;
    }
  }
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendCurrentMessage();
  }
});

el.replyBarClose.addEventListener("click", () => {
  setReplyTarget(null);
  setEditTarget(null);
});

function closeToolbarMenus(except = null) {
  for (const p of [el.sidebarMenuPopover, el.chatMenuPopover, el.attachPopover]) {
    if (p && p !== except) p.classList.add("hidden");
  }
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".menu-anchor")) closeToolbarMenus();
  if (!e.target.closest("#composer-suggest") && e.target !== el.msgInput) hideComposerSuggest();
});

if (el.sidebarMenuBtn && el.sidebarMenuPopover) {
  el.sidebarMenuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const opening = el.sidebarMenuPopover.classList.contains("hidden");
    closeToolbarMenus(el.sidebarMenuPopover);
    el.sidebarMenuPopover.classList.toggle("hidden", !opening);
  });
}

if (el.chatMenuBtn && el.chatMenuPopover) {
  el.chatMenuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    updateChatHeaderFlags();
    const opening = el.chatMenuPopover.classList.contains("hidden");
    closeToolbarMenus(el.chatMenuPopover);
    el.chatMenuPopover.classList.toggle("hidden", !opening);
  });
}

if (el.attachMenuBtn && el.attachPopover) {
  el.attachMenuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!state.activeJid) return;
    const opening = el.attachPopover.classList.contains("hidden");
    closeToolbarMenus(el.attachPopover);
    el.attachPopover.classList.toggle("hidden", !opening);
  });
}

for (const menuEl of [el.sidebarMenuPopover, el.chatMenuPopover, el.attachPopover]) {
  if (menuEl) {
    menuEl.addEventListener("click", () => closeToolbarMenus());
  }
}

if (el.menuChatFind) el.menuChatFind.addEventListener("click", openInChatFind);
if (el.inchatFindInput) {
  el.inchatFindInput.addEventListener("input", runInChatFind);
  el.inchatFindInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      stepInChatFind(e.shiftKey ? -1 : 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeInChatFind();
    }
  });
}
if (el.inchatFindPrev) el.inchatFindPrev.addEventListener("click", () => stepInChatFind(-1));
if (el.inchatFindNext) el.inchatFindNext.addEventListener("click", () => stepInChatFind(1));
if (el.inchatFindClose) el.inchatFindClose.addEventListener("click", closeInChatFind);

if (el.menuChatSync) {
  el.menuChatSync.addEventListener("click", async () => {
    if (!state.activeJid || state.activeJid === "status@broadcast") return;
    try {
      const ok = await invoke("sync_chat_history", {
        accountId: state.activeAccountId,
        chatJid: state.activeJid,
        count: 50,
      });
      if (!ok) showToast("No anchor message in this chat yet.", "info");
    } catch (err) {
      showToast("Sync failed: " + err, "error");
    }
  });
}

if (el.menuChatPin) {
  el.menuChatPin.addEventListener("click", async () => {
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
}

if (el.menuChatArchive) {
  el.menuChatArchive.addEventListener("click", async () => {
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
}

if (el.menuChatMute) {
  el.menuChatMute.addEventListener("click", async () => {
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
}

if (el.menuChatLock) {
  el.menuChatLock.addEventListener("click", async () => {
    if (!state.activeChat) return;
    const next = !state.activeChat.locked;
    try {
      await invoke("set_chat_locked", {
        accountId: state.activeAccountId,
        chatJid: state.activeChat.jid,
        locked: next,
      });
      state.activeChat.locked = next;
      updateChatHeaderFlags();
      if (next && state.activeTab === "chats") {
        state.activeJid = null;
        state.activeChat = null;
        el.chatView.classList.add("hidden");
        if (state.activeTab === "status" && el.statusMainPane) {
          el.statusMainPane.classList.remove("hidden");
          el.emptyState.classList.add("hidden");
        } else {
          if (el.statusMainPane) el.statusMainPane.classList.add("hidden");
          el.emptyState.classList.remove("hidden");
        }
      }
      await refreshChats();
      showToast(next ? "Chat moved to Locked Chats" : "Chat unlocked", "info");
    } catch (err) {
      showToast("Lock update failed: " + err, "error");
    }
  });
}

if (el.menuChatLabels) el.menuChatLabels.addEventListener("click", openChatInfoModal);

async function triggerChatExport(format) {
  if (!state.activeJid) return;
  try {
    const res = await invoke("export_chat", {
      accountId: state.activeAccountId,
      chatJid: state.activeJid,
      format,
    });
    const blob = new Blob([res.content], { type: res.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Exported ${res.filename}`, "info");
  } catch (err) {
    showToast("Export failed: " + err, "error");
  }
}

if (el.menuExportTxt) el.menuExportTxt.addEventListener("click", () => triggerChatExport("txt"));
if (el.menuExportJson) el.menuExportJson.addEventListener("click", () => triggerChatExport("json"));
if (el.menuClearChat) el.menuClearChat.addEventListener("click", () => el.infoClearChat && el.infoClearChat.click());
if (el.menuDeleteChat) el.menuDeleteChat.addEventListener("click", () => el.infoDeleteChat && el.infoDeleteChat.click());

if (el.attQrBtn) {
  el.attQrBtn.addEventListener("click", () => {
    el.msgInput.value = "/";
    updateComposerSuggestions();
    el.msgInput.focus();
  });
}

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

  releaseMediaElements(el.previewStage);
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
          renderDocFallbackCard(item, `Image preview unavailable (${formatBytes(item.size)}): ready to send`)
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
          renderDocFallbackCard(item, `Video preview unavailable for this codec (${formatBytes(item.size)}): ready to send`)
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
          renderDocFallbackCard(item, `Audio preview unavailable (${formatBytes(item.size)}): ready to send`)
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
  releaseMediaElements(el.previewStage);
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
      item.previewError = `File > 40 MB (${formatBytes(item.size)}): preview skipped, ready to send`;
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

const pendingUploads = new Map();
const uploadQueue = [];
const sentLocalMediaCache = new Map();
let uploadSeq = 0;
let uploadQueueRunning = false;

function rememberSentLocalMedia(msgId, payload) {
  if (!msgId || !payload || !payload.data_url) return;
  sentLocalMediaCache.set(msgId, payload);
  if (sentLocalMediaCache.size > 30) {
    const oldest = sentLocalMediaCache.keys().next().value;
    if (oldest) sentLocalMediaCache.delete(oldest);
  }
}

function formatUploadPhaseLabel(job) {
  if (job.status === "error") return t("upload.failed");
  if (job.phase === "queued") return t("upload.queued");
  if (job.phase === "preparing") return t("upload.preparing");
  if (job.phase === "sending") return `${t("upload.sending")} (${Math.max(job.percent || 97, 97)}%)`;
  if (job.phase === "encrypting") return `${t("upload.encrypting")}... ${job.percent || 5}%`;
  const pct = Math.max(0, Math.min(100, job.percent || 0));
  return `${t("upload.uploading")}... ${pct}%`;
}

function updatePendingUploadUi(job) {
  const row = job.rowEl;
  if (!row) return;
  const fill = row.querySelector(".upload-progress-fill");
  const badge = row.querySelector(".upload-ring-badge");
  const statusEl = row.querySelector(".upload-status-label");
  const errEl = row.querySelector(".upload-error-text");
  const errActions = row.querySelector(".upload-error-actions");

  const pct = job.status === "error" ? 100 : Math.max(2, Math.min(100, job.percent || 0));
  if (fill) {
    fill.style.width = `${pct}%`;
    fill.style.background = job.status === "error" ? "var(--danger)" : "";
  }
  const label = formatUploadPhaseLabel(job);
  if (badge) badge.textContent = job.status === "error" ? t("upload.failed") : `${Math.round(job.percent || 0)}%`;
  if (statusEl) statusEl.textContent = label;
  if (errEl) {
    errEl.textContent = job.status === "error" ? (job.error || "Upload failed") : "";
    errEl.classList.toggle("hidden", job.status !== "error");
  }
  if (errActions) {
    errActions.classList.toggle("hidden", job.status !== "error");
  }
}

function createPendingUploadElement(job) {
  const row = document.createElement("div");
  row.className = "msg-row me pending-upload";
  row.dataset.uploadId = job.transferId;

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  if (job.viewOnce && (job.item.kind === "image" || job.item.kind === "video")) {
    const vo = document.createElement("div");
    vo.className = "vo-badge";
    vo.innerHTML = `${SVG.eye} <span>View Once</span>`;
    bubble.append(vo);
  }

  const hasThumb = (job.item.kind === "image" || job.item.kind === "video") && job.item.previewUrl;
  if (hasThumb) {
    const stage = document.createElement("div");
    stage.className = "upload-media-stage";
    const thumb = job.item.kind === "image" ? document.createElement("img") : document.createElement("video");
    thumb.className = "upload-media-thumb";
    thumb.src = job.item.previewUrl;
    if (job.item.kind === "video") {
      thumb.muted = true;
      thumb.playsInline = true;
    }
    const scrim = document.createElement("div");
    scrim.className = "upload-overlay-scrim";
    const badge = document.createElement("div");
    badge.className = "upload-ring-badge";
    const track = document.createElement("div");
    track.className = "upload-progress-track";
    const fill = document.createElement("div");
    fill.className = "upload-progress-fill";
    track.append(fill);
    scrim.append(badge, track);
    stage.append(thumb, scrim);
    bubble.append(stage);
  } else {
    const card = document.createElement("div");
    card.className = "upload-doc-card";
    const head = document.createElement("div");
    head.className = "upload-doc-head";
    const nameEl = document.createElement("span");
    nameEl.className = "upload-doc-name";
    nameEl.textContent = job.item.name || "Attachment";
    const sizeEl = document.createElement("span");
    sizeEl.className = "settings-muted";
    sizeEl.textContent = formatBytes(job.item.size || 0);
    head.append(nameEl, sizeEl);
    const track = document.createElement("div");
    track.className = "upload-progress-track";
    const fill = document.createElement("div");
    fill.className = "upload-progress-fill";
    track.append(fill);
    card.append(head, track);
    bubble.append(card);
  }

  if (job.caption) {
    const body = document.createElement("div");
    body.className = "msg-body";
    body.innerHTML = formatWhatsAppText(job.caption);
    bubble.append(body);
  }

  const statusRow = document.createElement("div");
  statusRow.className = "upload-status-row";
  const statusLbl = document.createElement("span");
  statusLbl.className = "upload-status-label";
  const timeEl = document.createElement("span");
  timeEl.className = "msg-time";
  timeEl.textContent = formatTime(job.ts);
  statusRow.append(statusLbl, timeEl);
  bubble.append(statusRow);

  const errEl = document.createElement("div");
  errEl.className = "upload-error-text hidden";
  const errActions = document.createElement("div");
  errActions.className = "upload-error-actions hidden";
  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "btn-primary btn-xs";
  retryBtn.textContent = t("upload.retry");
  retryBtn.onclick = () => {
    job.status = "queued";
    job.phase = "queued";
    job.percent = 0;
    job.error = null;
    updatePendingUploadUi(job);
    uploadQueue.push(job);
    drainUploadQueue();
  };
  const rmBtn = document.createElement("button");
  rmBtn.type = "button";
  rmBtn.className = "btn-secondary btn-xs";
  rmBtn.textContent = t("upload.remove");
  rmBtn.onclick = () => {
    pendingUploads.delete(job.transferId);
    if (job.rowEl) job.rowEl.remove();
  };
  errActions.append(retryBtn, rmBtn);
  bubble.append(errEl, errActions);

  row.append(bubble);
  job.rowEl = row;
  updatePendingUploadUi(job);
  return row;
}

function appendPendingUploadsToChat() {
  if (!el.messageList || !state.activeJid) return;
  for (const job of pendingUploads.values()) {
    if (job.accountId !== state.activeAccountId || job.chatJid !== state.activeJid) continue;
    const row = createPendingUploadElement(job);
    el.messageList.appendChild(row);
  }
}

function completePendingUpload(job, sent) {
  pendingUploads.delete(job.transferId);
  if (
    job.item.previewUrl &&
    !job.viewOnce &&
    (sent.msg_type === "image" || sent.msg_type === "video" || sent.msg_type === "gif")
  ) {
    rememberSentLocalMedia(sent.id, {
      msg_type: sent.msg_type,
      mime: job.item.mime || sent.media_mime || "image/jpeg",
      data_url: job.item.previewUrl,
    });
  }
  if (state.activeAccountId === job.accountId && state.activeJid === job.chatJid && el.messageList) {
    const existing = sent && sent.id ? el.messageList.querySelector(`[data-msg-id="${CSS.escape(sent.id)}"]`) : null;
    if (existing) {
      if (job.rowEl) job.rowEl.remove();
    } else if (job.rowEl && job.rowEl.isConnected) {
      const realEl = createMessageElement(sent);
      job.rowEl.replaceWith(realEl);
      state.renderedMessages = [...(state.renderedMessages || []), sent];
    } else {
      appendMessageBubble(sent);
    }
    el.messageList.scrollTop = el.messageList.scrollHeight;
  }
}

async function runSingleUploadJob(job) {
  job.status = "active";
  job.phase = "preparing";
  job.percent = 2;
  updatePendingUploadUi(job);

  let sent;
  if (job.item.path) {
    sent = await invoke("send_local_file", {
      accountId: job.accountId,
      chatJid: job.chatJid,
      path: job.item.path,
      caption: job.caption,
      viewOnce: job.viewOnce,
      transferId: job.transferId,
    });
  } else {
    let b64 = job.item.dataBase64;
    if (!b64 && job.item.file) {
      const result = await readFileAsDataUrl(job.item.file);
      const comma = result.indexOf(",");
      b64 = comma >= 0 ? result.slice(comma + 1) : result;
      if (!job.item.previewUrl && (job.item.kind === "image" || job.item.kind === "video") && (job.item.size || 0) <= 20 * 1024 * 1024) {
        job.item.previewUrl = result;
      }
    }
    const kind = job.item.kind || "document";
    const mime = job.item.mime || (job.item.file && job.item.file.type) || "application/octet-stream";
    if (kind === "image") {
      sent = await invoke("send_image", {
        accountId: job.accountId,
        chatJid: job.chatJid,
        dataBase64: b64,
        mime,
        caption: job.caption,
        viewOnce: job.viewOnce,
        transferId: job.transferId,
      });
    } else if (kind === "ptv") {
      sent = await invoke("send_video_note", {
        accountId: job.accountId,
        chatJid: job.chatJid,
        dataBase64: b64,
        mime,
        transferId: job.transferId,
      });
    } else if (kind === "video") {
      sent = await invoke("send_video", {
        accountId: job.accountId,
        chatJid: job.chatJid,
        dataBase64: b64,
        mime,
        caption: job.caption,
        viewOnce: job.viewOnce,
        transferId: job.transferId,
      });
    } else if (kind === "audio") {
      sent = await invoke("send_audio", {
        accountId: job.accountId,
        chatJid: job.chatJid,
        dataBase64: b64,
        mime,
        ptt: Boolean(job.item.ptt),
        transferId: job.transferId,
      });
    } else {
      sent = await invoke("send_document", {
        accountId: job.accountId,
        chatJid: job.chatJid,
        dataBase64: b64,
        fileName: job.item.name || "document",
        mime,
        caption: job.caption,
        transferId: job.transferId,
      });
    }
  }

  completePendingUpload(job, sent);
  await refreshChats();
}

async function drainUploadQueue() {
  if (uploadQueueRunning) return;
  uploadQueueRunning = true;
  try {
    while (uploadQueue.length > 0) {
      const job = uploadQueue.shift();
      if (!job || !pendingUploads.has(job.transferId)) continue;
      try {
        await runSingleUploadJob(job);
      } catch (err) {
        job.status = "error";
        job.error = String(err || "Send failed");
        updatePendingUploadUi(job);
      }
    }
  } finally {
    uploadQueueRunning = false;
  }
}

function enqueueChatAttachmentUpload({ item, caption = null, viewOnce = false }) {
  if (!state.activeJid || !item) return null;
  const transferId = `up_${Date.now()}_${++uploadSeq}`;
  const job = {
    transferId,
    accountId: state.activeAccountId,
    chatJid: state.activeJid,
    item: { ...item },
    caption: caption && caption.trim() ? caption.trim() : null,
    viewOnce: Boolean(viewOnce),
    status: "queued",
    phase: "queued",
    percent: 0,
    sentBytes: 0,
    totalBytes: item.size || 0,
    error: null,
    rowEl: null,
    ts: Math.floor(Date.now() / 1000),
  };
  pendingUploads.set(transferId, job);
  if (el.messageList) {
    const row = createPendingUploadElement(job);
    el.messageList.appendChild(row);
    el.messageList.scrollTop = el.messageList.scrollHeight;
  }
  uploadQueue.push(job);
  drainUploadQueue();
  return job;
}

async function submitMediaPreview() {
  if (previewState.sending || !previewState.items.length || !state.activeJid) return;
  const cur = previewState.items[previewState.activeIdx];
  if (cur && cur.kind !== "audio") {
    cur.caption = el.previewCaption.value;
  }
  const itemsToSend = [...previewState.items];
  const isViewOnce = Boolean(el.previewViewOnce && el.previewViewOnce.checked);
  if (el.previewViewOnce) el.previewViewOnce.checked = false;
  closeMediaPreview();

  for (const item of itemsToSend) {
    enqueueChatAttachmentUpload({
      item,
      caption: item.caption || null,
      viewOnce: isViewOnce,
    });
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

// --- Emoji, GIF & Sticker Picker ---
const EMOJI_BANK = [
  ["😀", "smile happy grin"], ["😁", "grin happy"], ["😂", "laugh cry lol"], ["🤣", "rofl laugh"],
  ["😊", "blush smile"], ["😇", "angel"], ["🙂", "slight smile"], ["😉", "wink"],
  ["😍", "love heart eyes"], ["🥰", "love hearts"], ["😘", "kiss"], ["😋", "yum"],
  ["😎", "cool sunglasses"], ["🤩", "star struck"], ["🥳", "party"], ["🤔", "think"],
  ["😐", "neutral"], ["🙄", "eye roll"], ["😴", "sleep"], ["🤯", "mind blown"],
  ["😢", "cry sad"], ["😭", "sob cry"], ["😤", "angry hmph"], ["😡", "mad angry"],
  ["😱", "shock scream"], ["😳", "flushed"], ["🥺", "pleading"], ["🤝", "handshake"],
  ["👍", "thumbs up ok like"], ["👎", "thumbs down"], ["👏", "clap"], ["🙌", "praise"],
  ["🙏", "pray thanks please"], ["💪", "strong muscle"], ["✌️", "peace"], ["🤞", "fingers crossed"],
  ["👌", "ok"], ["🫶", "heart hands"], ["❤️", "heart love red"], ["🧡", "orange heart"],
  ["💛", "yellow heart"], ["💚", "green heart"], ["💙", "blue heart"], ["💜", "purple heart"],
  ["🖤", "black heart"], ["💔", "broken heart"], ["🔥", "fire lit hot"], ["✨", "sparkles"],
  ["⭐", "star"], ["🎉", "party tada"], ["🎊", "confetti"], ["💯", "100"],
  ["✅", "check yes"], ["❌", "cross no"], ["⚡", "zap lightning"], ["🚀", "rocket"],
  ["☕", "coffee"], ["🍕", "pizza"], ["🍔", "burger"], ["🎂", "cake birthday"],
  ["🎵", "music"], ["🎮", "game"], ["💻", "laptop code"], ["📱", "phone"],
  ["📷", "camera photo"], ["🎥", "video"], ["🎤", "mic voice"], ["📄", "doc file"],
  ["📍", "pin location"], ["🔒", "lock"], ["👀", "eyes look"], ["💀", "skull dead"],
];

let reactionTargetMsg = null;
const STICKERS_KEY = "zapirust:stickers";
const GIFS_KEY = "zapirust:gifs";
const TENOR_KEY_STORAGE = "zapirust:tenor_key";

function loadSavedList(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSavedList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, 36)));
  } catch {
    showToast("Local storage full: remove old stickers/GIFs first", "error");
  }
}

function saveStickerDataUrl(dataUrl) {
  const list = loadSavedList(STICKERS_KEY);
  if (!list.includes(dataUrl)) {
    list.unshift(dataUrl);
    saveSavedList(STICKERS_KEY, list);
  }
  showToast("Sticker saved to Stickers tab!", "info");
  renderStickerGrid();
}

function renderPollOptionsInto(list, m) {
  list.innerHTML = "";
  let opts = [];
  let votes = {};
  try {
    const parsed = JSON.parse(m.poll_options_json || "[]");
    if (Array.isArray(parsed)) {
      opts = parsed;
    } else if (parsed && Array.isArray(parsed.options)) {
      opts = parsed.options;
      votes = parsed.votes || {};
    }
  } catch {
    return;
  }
  for (const opt of opts) {
    const voters = Array.isArray(votes[opt]) ? votes[opt] : [];
    const votedByMe = voters.includes("me");
    const item = document.createElement("div");
    item.className = "poll-opt" + (votedByMe ? " voted" : "");
    const left = document.createElement("span");
    left.className = "rich-msg-lead";
    if (votedByMe) {
      left.innerHTML = `${SVG.check1} <span>${escapeHtml(opt)}</span>`;
    } else {
      left.textContent = opt;
    }
    const right = document.createElement("span");
    right.className = "poll-votes";
    right.textContent = voters.length > 0 ? `${voters.length} vote${voters.length > 1 ? "s" : ""}` : "";
    item.append(left, right);
    item.onclick = async (e) => {
      e.stopPropagation();
      const mySelected = [];
      for (const o of opts) {
        const v = Array.isArray(votes[o]) ? votes[o] : [];
        if (o === opt) {
          if (!v.includes("me")) mySelected.push(o);
        } else if (v.includes("me")) {
          mySelected.push(o);
        }
      }
      try {
        const nextJson = await invoke("vote_poll", {
          accountId: state.activeAccountId,
          chatJid: m.chat_jid,
          pollMsgId: m.id,
          selectedOptions: mySelected,
        });
        m.poll_options_json = nextJson;
        renderPollOptionsInto(list, m);
      } catch (err) {
        showToast("Poll vote failed: " + err, "error");
      }
    };
    list.append(item);
  }
}

async function renderEmojiGrid(filter = "") {
  if (!el.emojiGrid) return;
  const q = filter.trim().toLowerCase();
  el.emojiGrid.innerHTML = "";

  if (!q && state.activeAccountId) {
    try {
      const freq = await invoke("get_frequent_emojis", { accountId: state.activeAccountId });
      for (const em of freq || []) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "emoji-cell";
        btn.title = "Frequently used";
        btn.textContent = em;
        btn.onclick = () => pickEmoji(em);
        el.emojiGrid.append(btn);
      }
    } catch {}
  }

  for (const [em, kw] of EMOJI_BANK) {
    if (q && !kw.includes(q) && !em.includes(q)) continue;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "emoji-cell";
    btn.textContent = em;
    btn.onclick = () => pickEmoji(em);
    el.emojiGrid.append(btn);
  }
}

function pickEmoji(em) {
  if (reactionTargetMsg) {
    const target = reactionTargetMsg;
    reactionTargetMsg = null;
    el.pickerPopover.classList.add("hidden");
    sendReaction(target, em);
  } else {
    const start = el.msgInput.selectionStart ?? el.msgInput.value.length;
    const end = el.msgInput.selectionEnd ?? el.msgInput.value.length;
    el.msgInput.value = el.msgInput.value.slice(0, start) + em + el.msgInput.value.slice(end);
    el.msgInput.selectionStart = el.msgInput.selectionEnd = start + em.length;
    autoResizeComposer();
    el.msgInput.focus();
  }
}

let autoStickerSyncTried = new Set();
async function renderStickerGrid() {
  if (!el.stickerGrid) return;
  const localList = loadSavedList(STICKERS_KEY);
  let synced = [];
  try {
    synced = await invoke("list_synced_stickers", { accountId: state.activeAccountId });
  } catch {
    synced = [];
  }
  if (!synced.length && state.activeAccountId && !autoStickerSyncTried.has(state.activeAccountId)) {
    autoStickerSyncTried.add(state.activeAccountId);
    invoke("sync_stickers_from_phone", { accountId: state.activeAccountId })
      .then((cnt) => {
        if (cnt > 0 && !el.pickerPopover.classList.contains("hidden")) renderStickerGrid();
      })
      .catch(() => {});
  }
  el.stickerGrid.innerHTML = "";

  const seenUrls = new Set();
  const entries = [];
  for (const s of synced) {
    if (s.data_url && !seenUrls.has(s.data_url)) {
      seenUrls.add(s.data_url);
      entries.push({ dataUrl: s.data_url, isSynced: true, isFav: s.is_favorite });
    }
  }
  localList.forEach((dataUrl, idx) => {
    if (!seenUrls.has(dataUrl)) {
      seenUrls.add(dataUrl);
      entries.push({ dataUrl, isSynced: false, localIdx: idx });
    }
  });

  if (!entries.length) {
    el.stickerGrid.innerHTML = `<div class="picker-hint" style="grid-column:1/-1;padding:12px 0">No stickers yet. Sync from phone or click "+ Add Sticker"!</div>`;
    return;
  }

  for (const entry of entries) {
    const cell = document.createElement("div");
    cell.className = "media-picker-item";
    cell.title = entry.isFav ? "Synced Favorite Sticker" : (entry.isSynced ? "Synced Recent Sticker" : "Custom Sticker");
    const img = document.createElement("img");
    img.src = entry.dataUrl;
    img.onclick = async () => {
      if (!state.activeJid) return;
      el.pickerPopover.classList.add("hidden");
      try {
        const b64 = entry.dataUrl.slice(entry.dataUrl.indexOf(",") + 1);
        const sent = await invoke("send_sticker", {
          accountId: state.activeAccountId,
          chatJid: state.activeJid,
          dataBase64: b64,
          isAnimated: false,
        });
        appendMessageBubble(sent);
        el.messageList.scrollTop = el.messageList.scrollHeight;
        await refreshChats();
      } catch (err) {
        showToast("Send sticker failed: " + err, "error");
      }
    };
    cell.append(img);
    if (!entry.isSynced) {
      const del = document.createElement("button");
      del.type = "button";
      del.className = "media-picker-del";
      del.textContent = "×";
      del.onclick = (e) => {
        e.stopPropagation();
        localList.splice(entry.localIdx, 1);
        saveSavedList(STICKERS_KEY, localList);
        renderStickerGrid();
      };
      cell.append(del);
    }
    el.stickerGrid.append(cell);
  }
}

async function renderGifGrid(query = "") {
  if (!el.gifGrid) return;
  el.gifGrid.innerHTML = "";
  const tenorKey = (localStorage.getItem(TENOR_KEY_STORAGE) || "").trim();
  const q = query.trim();

  if (tenorKey && q) {
    el.gifGrid.innerHTML = `<div class="picker-hint" style="grid-column:1/-1">Searching Tenor GIFs...</div>`;
    try {
      const resp = await fetch(`https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(q)}&key=${encodeURIComponent(tenorKey)}&limit=12&media_filter=mp4,tinygif`);
      const data = await resp.json();
      el.gifGrid.innerHTML = "";
      const results = data.results || [];
      if (!results.length) {
        el.gifGrid.innerHTML = `<div class="picker-hint" style="grid-column:1/-1">No Tenor GIFs found.</div>`;
        return;
      }
      for (const r of results) {
        const mp4 = r.media_formats?.mp4?.url;
        const thumb = r.media_formats?.tinygif?.url || mp4;
        if (!mp4) continue;
        const cell = document.createElement("div");
        cell.className = "media-picker-item";
        const img = document.createElement("img");
        img.src = thumb;
        cell.append(img);
        cell.onclick = async () => {
          if (!state.activeJid) return;
          el.pickerPopover.classList.add("hidden");
          try {
            const vidResp = await fetch(mp4);
            const blob = await vidResp.blob();
            const dataUrl = await readFileAsDataUrl(blob);
            const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
            const sent = await invoke("send_gif", {
              accountId: state.activeAccountId,
              chatJid: state.activeJid,
              dataBase64: b64,
              mime: "video/mp4",
              caption: null,
            });
            appendMessageBubble(sent);
            el.messageList.scrollTop = el.messageList.scrollHeight;
            await refreshChats();
          } catch (err) {
            showToast("GIF send failed: " + err, "error");
          }
        };
        el.gifGrid.append(cell);
      }
      return;
    } catch {
      el.gifGrid.innerHTML = `<div class="picker-hint" style="grid-column:1/-1">Tenor search failed. Showing saved GIFs below.</div>`;
    }
  }

  const saved = loadSavedList(GIFS_KEY);
  if (!saved.length) {
    const hint = document.createElement("div");
    hint.className = "picker-hint";
    hint.style.gridColumn = "1 / -1";
    hint.style.padding = "10px 0";
    hint.textContent = tenorKey
      ? "Type a keyword to search Tenor GIFs, or click + GIF/MP4 to upload."
      : "Upload a GIF/MP4 (+ GIF/MP4) or set a Tenor API key in Settings to search online GIFs.";
    el.gifGrid.append(hint);
    return;
  }
  saved.forEach((item, idx) => {
    const cell = document.createElement("div");
    cell.className = "media-picker-item";
    const vid = document.createElement(item.mime.startsWith("video/") ? "video" : "img");
    vid.src = item.dataUrl;
    if (vid.tagName === "VIDEO") {
      vid.preload = "metadata";
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      cell.onmouseenter = () => { vid.play().catch(() => {}); };
      cell.onmouseleave = () => { vid.pause(); };
    }
    vid.onclick = async () => {
      if (!state.activeJid) return;
      el.pickerPopover.classList.add("hidden");
      try {
        const b64 = item.dataUrl.slice(item.dataUrl.indexOf(",") + 1);
        const sent = await invoke("send_gif", {
          accountId: state.activeAccountId,
          chatJid: state.activeJid,
          dataBase64: b64,
          mime: item.mime,
          caption: null,
        });
        appendMessageBubble(sent);
        el.messageList.scrollTop = el.messageList.scrollHeight;
        await refreshChats();
      } catch (err) {
        showToast("Send GIF failed: " + err, "error");
      }
    };
    const del = document.createElement("button");
    del.type = "button";
    del.className = "media-picker-del";
    del.textContent = "×";
    del.onclick = (e) => {
      e.stopPropagation();
      saved.splice(idx, 1);
      saveSavedList(GIFS_KEY, saved);
      renderGifGrid(el.gifSearch.value);
    };
    cell.append(vid, del);
    el.gifGrid.append(cell);
  });
}

function switchPickerTab(tabName) {
  el.pickerPopover.querySelectorAll(".picker-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.ptab === tabName);
  });
  document.getElementById("picker-emoji-pane").classList.toggle("hidden", tabName !== "emoji");
  document.getElementById("picker-gif-pane").classList.toggle("hidden", tabName !== "gif");
  document.getElementById("picker-sticker-pane").classList.toggle("hidden", tabName !== "sticker");
  if (tabName !== "gif") releaseMediaElements(el.gifGrid);
  if (tabName === "emoji") renderEmojiGrid(el.emojiSearch.value);
  if (tabName === "gif") renderGifGrid(el.gifSearch.value);
  if (tabName === "sticker") renderStickerGrid();
}

function openEmojiPickerForReaction(msg) {
  reactionTargetMsg = msg;
  el.pickerPopover.classList.remove("hidden");
  switchPickerTab("emoji");
  el.emojiSearch.focus();
}

el.emojiBtn.addEventListener("click", () => {
  if (!state.activeJid) return;
  reactionTargetMsg = null;
  const wasHidden = el.pickerPopover.classList.contains("hidden");
  el.pickerPopover.classList.toggle("hidden", !wasHidden);
  if (wasHidden) {
    switchPickerTab("emoji");
    el.emojiSearch.focus();
  } else {
    releaseMediaElements(el.gifGrid);
  }
});
el.pickerClose.addEventListener("click", () => {
  reactionTargetMsg = null;
  releaseMediaElements(el.gifGrid);
  el.pickerPopover.classList.add("hidden");
});
el.pickerPopover.querySelectorAll(".picker-tab").forEach((btn) => {
  btn.addEventListener("click", () => switchPickerTab(btn.dataset.ptab));
});
el.emojiSearch.addEventListener("input", () => renderEmojiGrid(el.emojiSearch.value));

let gifSearchTimer = null;
el.gifSearch.addEventListener("input", () => {
  clearTimeout(gifSearchTimer);
  gifSearchTimer = setTimeout(() => renderGifGrid(el.gifSearch.value), 350);
});

el.gifUploadBtn.addEventListener("click", () => el.gifFileInput.click());
el.gifFileInput.addEventListener("change", async () => {
  const f = el.gifFileInput.files && el.gifFileInput.files[0];
  el.gifFileInput.value = "";
  if (!f || !state.activeJid) return;
  const dataUrl = await readFileAsDataUrl(f);
  const saved = loadSavedList(GIFS_KEY);
  saved.unshift({ mime: f.type || "video/mp4", dataUrl });
  saveSavedList(GIFS_KEY, saved);
  renderGifGrid(el.gifSearch.value);
});

el.stickerUploadBtn.addEventListener("click", () => el.stickerFileInput.click());
if (el.stickerSyncBtn) {
  el.stickerSyncBtn.addEventListener("click", async () => {
    if (!state.activeAccountId) return;
    const orig = el.stickerSyncBtn.textContent;
    el.stickerSyncBtn.disabled = true;
    el.stickerSyncBtn.textContent = "Syncing...";
    try {
      const n = await invoke("sync_stickers_from_phone", { accountId: state.activeAccountId });
      await renderStickerGrid();
      showToast(n > 0 ? `Synced ${n} stickers from phone` : "Sticker resync triggered (waiting for phone push)", "info");
    } catch (err) {
      showToast("Sticker sync failed: " + err, "error");
    } finally {
      el.stickerSyncBtn.disabled = false;
      el.stickerSyncBtn.textContent = orig;
    }
  });
}
el.stickerFileInput.addEventListener("change", async () => {
  const f = el.stickerFileInput.files && el.stickerFileInput.files[0];
  el.stickerFileInput.value = "";
  if (!f) return;
  let dataUrl = await readFileAsDataUrl(f);
  if (f.type !== "image/webp") {
    dataUrl = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext("2d");
        const scale = Math.min(512 / img.width, 512 / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (512 - w) / 2, (512 - h) / 2, w, h);
        resolve(canvas.toDataURL("image/webp", 0.9));
      };
      img.src = dataUrl;
    });
  }
  saveStickerDataUrl(dataUrl);
});

// --- Upgraded Voice Note Recorder ---
let vnStream = null;
let vnTimerInterval = null;
let vnSeconds = 0;
let vnDiscard = false;

function formatDuration(secs) {
  const m = Math.floor(secs / 60);
  const s = String(secs % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function resetVnUi() {
  clearInterval(vnTimerInterval);
  vnTimerInterval = null;
  vnSeconds = 0;
  el.vnTimer.textContent = "0:00";
  el.vnPause.textContent = "Pause";
  el.vnBar.classList.add("hidden");
  el.composer.classList.remove("hidden");
  el.micBtn.classList.remove("recording");
}

el.micBtn.addEventListener("click", async () => {
  if (!state.activeJid) return;
  if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") return;
  try {
    vnStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported("audio/ogg; codecs=opus")
      ? "audio/ogg; codecs=opus"
      : "audio/webm";
    const rec = new MediaRecorder(vnStream, { mimeType: mime });
    state.audioChunks = [];
    vnDiscard = false;
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) state.audioChunks.push(e.data);
    };
    rec.onstop = async () => {
      if (state.activeJid) {
        invoke("set_typing_state", { accountId: state.activeAccountId, chatJid: state.activeJid, mode: "paused" }).catch(() => {});
      }
      if (vnStream) vnStream.getTracks().forEach((t) => t.stop());
      vnStream = null;
      const shouldDiscard = vnDiscard;
      resetVnUi();
      if (shouldDiscard || !state.audioChunks.length) return;
      const blob = new Blob(state.audioChunks, { type: mime });
      enqueueChatAttachmentUpload({
        item: {
          kind: "audio",
          name: "Voice Note",
          size: blob.size || 0,
          mime,
          file: blob,
          ptt: true,
        },
      });
    };
    rec.start();
    state.mediaRecorder = rec;
    if (state.activeJid) {
      invoke("set_typing_state", { accountId: state.activeAccountId, chatJid: state.activeJid, mode: "recording" }).catch(() => {});
    }
    el.micBtn.classList.add("recording");
    el.composer.classList.add("hidden");
    el.vnBar.classList.remove("hidden");
    vnSeconds = 0;
    el.vnTimer.textContent = "0:00";
    vnTimerInterval = setInterval(() => {
      if (rec.state === "recording") {
        vnSeconds++;
        el.vnTimer.textContent = formatDuration(vnSeconds);
      }
    }, 1000);
  } catch (err) {
    showToast("Mic permission/recording failed: " + err, "error");
  }
});

el.vnPause.addEventListener("click", () => {
  const rec = state.mediaRecorder;
  if (!rec) return;
  if (rec.state === "recording") {
    rec.pause();
    el.vnPause.textContent = "Resume";
  } else if (rec.state === "paused") {
    rec.resume();
    el.vnPause.textContent = "Pause";
  }
});
el.vnCancel.addEventListener("click", () => {
  vnDiscard = true;
  if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
    state.mediaRecorder.stop();
  } else {
    resetVnUi();
  }
});
el.vnSend.addEventListener("click", () => {
  vnDiscard = false;
  if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
    state.mediaRecorder.stop();
  }
});

// --- Circular Video Note (PTV) Recorder ---
let ptvStream = null;
let ptvRecorder = null;
let ptvChunks = [];
let ptvBlob = null;
let ptvTimerId = null;
let ptvSecs = 0;

function closePtvModal() {
  clearInterval(ptvTimerId);
  ptvTimerId = null;
  if (ptvRecorder && ptvRecorder.state !== "inactive") ptvRecorder.stop();
  if (ptvStream) ptvStream.getTracks().forEach((t) => t.stop());
  ptvStream = null;
  ptvRecorder = null;
  ptvBlob = null;
  ptvChunks = [];
  el.ptvLiveVideo.srcObject = null;
  el.ptvLiveVideo.src = "";
  el.ptvRecordBtn.textContent = "Start Recording";
  el.ptvRecordBtn.classList.remove("hidden");
  el.ptvSendBtn.classList.add("hidden");
  el.ptvTimer.textContent = "0:00 / 1:00";
  el.ptvModal.classList.add("hidden");
}

el.ptvBtn.addEventListener("click", async () => {
  if (!state.activeJid) return;
  try {
    ptvStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 480 }, height: { ideal: 480 }, facingMode: "user" },
      audio: true,
    });
    el.ptvLiveVideo.srcObject = ptvStream;
    el.ptvLiveVideo.muted = true;
    el.ptvModal.classList.remove("hidden");
  } catch (err) {
    showToast("Camera/mic permission failed: " + err, "error");
  }
});

el.ptvClose.addEventListener("click", closePtvModal);
el.ptvCancel.addEventListener("click", closePtvModal);
el.ptvRecordBtn.addEventListener("click", () => {
  if (!ptvStream) return;
  if (ptvRecorder && ptvRecorder.state === "recording") {
    ptvRecorder.stop();
    return;
  }
  const mime = MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" : "video/webm";
  ptvChunks = [];
  ptvBlob = null;
  ptvRecorder = new MediaRecorder(ptvStream, { mimeType: mime });
  ptvRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) ptvChunks.push(e.data);
  };
  ptvRecorder.onstop = () => {
    clearInterval(ptvTimerId);
    ptvBlob = new Blob(ptvChunks, { type: mime });
    el.ptvRecordBtn.classList.add("hidden");
    el.ptvSendBtn.classList.remove("hidden");
  };
  ptvRecorder.start();
  ptvSecs = 0;
  el.ptvRecordBtn.textContent = "Stop Recording";
  ptvTimerId = setInterval(() => {
    ptvSecs++;
    el.ptvTimer.textContent = `${formatDuration(ptvSecs)} / 1:00`;
    if (ptvSecs >= 60 && ptvRecorder && ptvRecorder.state === "recording") {
      ptvRecorder.stop();
    }
  }, 1000);
});

el.ptvSendBtn.addEventListener("click", () => {
  if (!ptvBlob || !state.activeJid) return;
  const blob = ptvBlob;
  closePtvModal();
  enqueueChatAttachmentUpload({
    item: {
      kind: "ptv",
      name: "Video Note",
      size: blob.size || 0,
      mime: blob.type || "video/webm",
      file: blob,
    },
  });
});

// --- Settings Modal ---
const FONT_SIZE_KEY = "zapirust:font_size";
const WALLPAPER_KEY = "zapirust:wallpaper";

function applyAppearancePrefs() {
  const fs = localStorage.getItem(FONT_SIZE_KEY) || "13.5px";
  const wp = localStorage.getItem(WALLPAPER_KEY) || "default";
  document.documentElement.style.setProperty("--msg-font-size", fs);
  if (el.messageList) el.messageList.dataset.wallpaper = wp;
  if (el.setFontSize) el.setFontSize.value = fs;
  if (el.setWallpaper) el.setWallpaper.value = wp;
}
applyAppearancePrefs();

if (el.setFontSize) {
  el.setFontSize.addEventListener("change", () => {
    localStorage.setItem(FONT_SIZE_KEY, el.setFontSize.value);
    applyAppearancePrefs();
  });
}
if (el.setWallpaper) {
  el.setWallpaper.addEventListener("change", () => {
    localStorage.setItem(WALLPAPER_KEY, el.setWallpaper.value);
    applyAppearancePrefs();
  });
}
if (el.setAutostart) {
  el.setAutostart.addEventListener("change", async () => {
    try {
      await invoke("set_autostart", { enabled: el.setAutostart.checked });
      showToast(el.setAutostart.checked ? "Auto-start enabled" : "Auto-start disabled", "info");
    } catch (err) {
      el.setAutostart.checked = !el.setAutostart.checked;
      showToast("Auto-start failed: " + err, "error");
    }
  });
}
if (el.setShortcutsBtn) {
  el.setShortcutsBtn.addEventListener("click", () => {
    el.settingsModal.classList.add("hidden");
    if (el.shortcutsModal) el.shortcutsModal.classList.remove("hidden");
  });
}

const RAM_HIBERNATE_KEY = "zapirust:ram_hibernate";

function isTrayHibernateEnabled() {
  return localStorage.getItem(RAM_HIBERNATE_KEY) !== "false";
}

function releaseFrontendBuffers(aggressive = false) {
  clearAutoMediaQueue();
  clearLinkPreviewQueue();
  linkPreviewCache.clear();
  statusMediaCache.clear();
  sentLocalMediaCache.clear();
  state.statusThumbs = {};
  state.groupParticipants = {};
  releaseMediaElements(el.svStage);
  releaseMediaElements(el.gifGrid);
  releaseMediaElements(el.lbStage);
  releaseMediaElements(el.previewStage);
  if (el.pickerPopover && el.pickerPopover.classList.contains("hidden") && el.gifGrid) {
    el.gifGrid.innerHTML = "";
  }
  if (aggressive && state.activeJid) {
    state.hibernatedJid = state.activeJid;
    state.hibernatedChat = state.activeChat;
    releaseMediaElements(el.messageList);
    if (el.messageList) el.messageList.innerHTML = "";
    state.renderedMessages = [];
  }
}

async function refreshRamStats() {
  if (!el.setRamStats) return;
  try {
    const r = await invoke("get_ram_stats");
    if (r && r.rss_bytes > 0) {
      el.setRamStats.textContent = `RSS: ${formatBytes(r.rss_bytes)} | Peak: ${formatBytes(r.peak_rss_bytes)}`;
    } else {
      el.setRamStats.textContent = t("ram.unavailable");
    }
  } catch {
    el.setRamStats.textContent = t("ram.unavailable");
  }
}

async function optimizeEngineRam(silent = false) {
  releaseFrontendBuffers(false);
  try {
    const rep = await invoke("optimize_ram");
    await refreshRamStats();
    if (!silent && rep) {
      const beforeStr = rep.before_bytes > 0 ? formatBytes(rep.before_bytes) : "";
      const afterStr = rep.after_bytes > 0 ? formatBytes(rep.after_bytes) : "";
      const delta = beforeStr && afterStr ? ` (${beforeStr} -> ${afterStr})` : "";
      showToast(`${t("ram.optimized")}${delta}`, "info");
    }
    return rep;
  } catch (err) {
    if (!silent) showToast("RAM optimize failed: " + err, "error");
    return null;
  }
}

let trayOptTimer = null;

function hibernateUiForTray() {
  if (!isTrayHibernateEnabled()) return;
  clearTimeout(trayOptTimer);
  releaseFrontendBuffers(true);
  trayOptTimer = setTimeout(() => {
    trayOptTimer = null;
    optimizeEngineRam(true);
  }, 200);
}

async function wakeUiFromTray() {
  clearTimeout(trayOptTimer);
  trayOptTimer = null;
  const jid = state.hibernatedJid;
  const chat = state.hibernatedChat;
  state.hibernatedJid = null;
  state.hibernatedChat = null;
  if (jid && jid === state.activeJid) {
    await selectChat(jid, chat ? chat.name : jid, chat ? chat.avatar_url : null, chat);
  }
  if (state.activeTab === "status") {
    await refreshChats();
  }
}

if (el.setOptimizeRam) {
  el.setOptimizeRam.addEventListener("click", () => optimizeEngineRam(false));
}
if (el.setRamHibernate) {
  el.setRamHibernate.checked = isTrayHibernateEnabled();
  el.setRamHibernate.addEventListener("change", () => {
    localStorage.setItem(RAM_HIBERNATE_KEY, el.setRamHibernate.checked ? "true" : "false");
  });
}

async function refreshSettingsModal() {
  el.setTenorKey.value = localStorage.getItem(TENOR_KEY_STORAGE) || "";
  applyAppearancePrefs();
  if (el.setRamHibernate) el.setRamHibernate.checked = isTrayHibernateEnabled();
  refreshRamStats();
  if (el.setAutostart) {
    try {
      el.setAutostart.checked = await invoke("get_autostart");
    } catch {}
  }
  try {
    const stats = await invoke("get_cache_stats", { accountId: state.activeAccountId });
    el.setCacheStats.textContent = `Media cache: ${formatBytes(stats.media_bytes)} (${stats.media_files} files) • DB: ${formatBytes(stats.db_bytes)}`;
  } catch {
    el.setCacheStats.textContent = "Cache stats unavailable";
  }
  el.setBlocklist.innerHTML = `<span class="settings-muted">Loading blocklist...</span>`;
  try {
    const blocked = await invoke("get_blocklist", { accountId: state.activeAccountId });
    el.setBlocklist.innerHTML = "";
    if (!blocked.length) {
      el.setBlocklist.innerHTML = `<span class="settings-muted">No blocked contacts.</span>`;
    } else {
      for (const jid of blocked) {
        const row = document.createElement("div");
        row.className = "blocklist-item";
        const span = document.createElement("span");
        span.textContent = jid;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-secondary btn-xs";
        btn.textContent = "Unblock";
        btn.onclick = async () => {
          try {
            await invoke("unblock_contact", { accountId: state.activeAccountId, jid });
            showToast(`Unblocked ${jid}`, "info");
            refreshSettingsModal();
          } catch (err) {
            showToast("Unblock failed: " + err, "error");
          }
        };
        row.append(span, btn);
        el.setBlocklist.append(row);
      }
    }
  } catch {
    el.setBlocklist.innerHTML = `<span class="settings-muted">Connect account to manage blocklist.</span>`;
  }
}

if (el.settingsNav) {
  el.settingsNav.addEventListener("click", (e) => {
    const btn = e.target.closest(".set-nav-item");
    if (!btn || !btn.dataset.spane) return;
    const targetPane = btn.dataset.spane;
    for (const b of el.settingsNav.querySelectorAll(".set-nav-item")) {
      b.classList.toggle("active", b.dataset.spane === targetPane);
    }
    for (const p of el.settingsModal.querySelectorAll(".set-pane")) {
      p.classList.toggle("hidden", p.id !== `set-pane-${targetPane}`);
    }
  });
}

el.settingsBtn.addEventListener("click", () => {
  el.settingsModal.classList.remove("hidden");
  refreshSettingsModal();
});
el.settingsClose.addEventListener("click", () => el.settingsModal.classList.add("hidden"));

const DEFAULT_TEAMS_CLOUD_URL = "";
const DEFAULT_TEAMS_CLOUD_LABEL = "Cloud Sandbox";

function mapDesktopThemeForTeams(themeId) {
  const id = String(themeId || "obsidian").trim();
  return id === "obsidian" ? "pure" : id;
}

if (el.teamsPresetCloud && DEFAULT_TEAMS_CLOUD_URL) {
  el.teamsPresetCloud.textContent = DEFAULT_TEAMS_CLOUD_LABEL;
  el.teamsPresetCloud.classList.remove("hidden");
}

async function openTeamsUpgradeModal(offlineNoticeUrl) {
  if (!el.teamsModal) return;
  if (el.teamsError) {
    if (offlineNoticeUrl) {
      el.teamsError.textContent = `Teams server ${offlineNoticeUrl} is currently unreachable. Check the server URL or stay in Personal Mode.`;
      el.teamsError.classList.remove("hidden");
    } else {
      el.teamsError.classList.add("hidden");
      el.teamsError.textContent = "";
    }
  }
  try {
    const cfg = await invoke("get_teams_mode");
    if (el.teamsUrlInput && cfg && cfg.server_url) {
      el.teamsUrlInput.value = cfg.server_url;
    } else if (el.teamsUrlInput && !el.teamsUrlInput.value) {
      el.teamsUrlInput.value = DEFAULT_TEAMS_CLOUD_URL || "http://localhost:8080";
    }
  } catch {}
  el.teamsModal.classList.remove("hidden");
  el.teamsUrlInput?.focus();
}

async function switchDirectlyToTeams() {
  if (el.quickTeamsBtn) el.quickTeamsBtn.disabled = true;
  try {
    const cfg = await invoke("get_teams_mode");
    const savedUrl = cfg && cfg.server_url ? String(cfg.server_url).trim() : "";
    if (!savedUrl) {
      if (el.quickTeamsBtn) el.quickTeamsBtn.disabled = false;
      await openTeamsUpgradeModal();
      return;
    }
    const activeTheme = mapDesktopThemeForTeams(document.documentElement.dataset.theme);
    await invoke("connect_teams_workspace", { serverUrl: savedUrl, theme: activeTheme });
  } catch {
    if (el.quickTeamsBtn) el.quickTeamsBtn.disabled = false;
    let cfgUrl = null;
    try {
      const cfg = await invoke("get_teams_mode");
      cfgUrl = cfg && cfg.server_url ? cfg.server_url : null;
    } catch {}
    await openTeamsUpgradeModal(cfgUrl || undefined);
  }
}

el.quickTeamsBtn?.addEventListener("click", () => void switchDirectlyToTeams());
el.quickTeamsCfgBtn?.addEventListener("click", () => void openTeamsUpgradeModal());
el.teamsBtn?.addEventListener("click", () => {
  closeToolbarMenus(null);
  void openTeamsUpgradeModal();
});
el.teamsClose?.addEventListener("click", () => el.teamsModal?.classList.add("hidden"));
el.teamsCancel?.addEventListener("click", () => el.teamsModal?.classList.add("hidden"));
el.teamsPresetCloud?.addEventListener("click", () => {
  if (el.teamsUrlInput && DEFAULT_TEAMS_CLOUD_URL) el.teamsUrlInput.value = DEFAULT_TEAMS_CLOUD_URL;
});
el.teamsPresetLocal?.addEventListener("click", () => {
  if (el.teamsUrlInput) el.teamsUrlInput.value = "http://localhost:8080";
});
el.teamsPresetDev?.addEventListener("click", () => {
  if (el.teamsUrlInput) el.teamsUrlInput.value = "http://localhost:5173";
});
el.teamsUrlInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && el.teamsConnectBtn && !el.teamsConnectBtn.disabled) {
    e.preventDefault();
    el.teamsConnectBtn.click();
  }
});
el.teamsConnectBtn?.addEventListener("click", async () => {
  const url = el.teamsUrlInput?.value.trim() || "";
  if (!url) return;
  el.teamsConnectBtn.disabled = true;
  el.teamsConnectBtn.textContent = "Connecting...";
  if (el.teamsError) {
    el.teamsError.classList.add("hidden");
    el.teamsError.textContent = "";
  }
  try {
    const activeTheme = mapDesktopThemeForTeams(document.documentElement.dataset.theme);
    await invoke("connect_teams_workspace", { serverUrl: url, theme: activeTheme });
  } catch (err) {
    if (el.teamsError) {
      el.teamsError.textContent = String(err);
      el.teamsError.classList.remove("hidden");
    }
    el.teamsConnectBtn.disabled = false;
    el.teamsConnectBtn.textContent = "Connect & Switch to Pro";
  }
});
el.setPushSave.addEventListener("click", async () => {
  const name = el.setPushName.value.trim();
  if (!name) return;
  try {
    await invoke("update_push_name", { accountId: state.activeAccountId, name });
    showToast("Display name updated!", "info");
  } catch (err) {
    showToast("Update failed: " + err, "error");
  }
});
el.setAboutSave.addEventListener("click", async () => {
  const text = el.setAboutText.value.trim();
  if (!text) return;
  try {
    await invoke("update_about_text", { accountId: state.activeAccountId, text });
    showToast("About bio updated!", "info");
  } catch (err) {
    showToast("Update failed: " + err, "error");
  }
});
el.setDisableLinkPreviews.addEventListener("change", async () => {
  try {
    await invoke("set_link_previews_disabled", {
      accountId: state.activeAccountId,
      disabled: el.setDisableLinkPreviews.checked,
    });
    showToast("Link preview preference synced!", "info");
  } catch (err) {
    showToast("Failed: " + err, "error");
  }
});
el.setTenorSave.addEventListener("click", () => {
  localStorage.setItem(TENOR_KEY_STORAGE, el.setTenorKey.value.trim());
  showToast("Tenor API key saved!", "info");
});
el.setBlockBtn.addEventListener("click", async () => {
  const raw = el.setBlockPhone.value.trim();
  if (!raw) return;
  const jid = raw.includes("@") ? raw : `${raw.replace(/\D/g, "")}@s.whatsapp.net`;
  try {
    await invoke("block_contact", { accountId: state.activeAccountId, jid });
    el.setBlockPhone.value = "";
    showToast(`Blocked ${jid}`, "info");
    refreshSettingsModal();
  } catch (err) {
    showToast("Block failed: " + err, "error");
  }
});
el.setClearCache.addEventListener("click", async () => {
  try {
    const freed = await invoke("clear_media_cache", { accountId: state.activeAccountId });
    showToast(`Cleared ${formatBytes(freed)} from media cache`, "info");
    refreshSettingsModal();
  } catch (err) {
    showToast("Clear cache failed: " + err, "error");
  }
});
el.setPinBtn.addEventListener("click", () => {
  el.settingsModal.classList.add("hidden");
  el.pinLockBtn.click();
});
if (el.setNotifSound) {
  el.setNotifSound.checked = isNotifSoundEnabled();
  el.setNotifSound.addEventListener("change", () => {
    localStorage.setItem(NOTIF_SOUND_KEY, el.setNotifSound.checked ? "true" : "false");
  });
}
if (el.setTestSound) {
  el.setTestSound.addEventListener("click", () => playNotificationChime(true));
}
if (el.setAutoMedia) {
  el.setAutoMedia.checked = isAutoMediaEnabled();
  el.setAutoMedia.addEventListener("change", () => {
    localStorage.setItem(AUTO_MEDIA_KEY, el.setAutoMedia.checked ? "true" : "false");
    showToast("Auto-download setting saved!", "info");
  });
}
if (el.setAvatarUpload) el.setAvatarUpload.addEventListener("click", () => el.setAvatarInput.click());
if (el.setAvatarInput) {
  el.setAvatarInput.addEventListener("change", async () => {
    const f = el.setAvatarInput.files && el.setAvatarInput.files[0];
    el.setAvatarInput.value = "";
    if (!f) return;
    try {
      const dataUrl = await readFileAsDataUrl(f);
      const jpegUrl = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const size = Math.min(640, Math.max(img.width, img.height));
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          const scale = Math.max(size / img.width, size / img.height);
          ctx.drawImage(img, (size - img.width * scale) / 2, (size - img.height * scale) / 2, img.width * scale, img.height * scale);
          resolve(canvas.toDataURL("image/jpeg", 0.9));
        };
        img.src = dataUrl;
      });
      await invoke("set_profile_picture", {
        accountId: state.activeAccountId,
        dataBase64: jpegUrl.slice(jpegUrl.indexOf(",") + 1),
      });
      await refreshAccounts();
      showToast("Profile photo updated!", "info");
    } catch (err) {
      showToast("Profile photo failed: " + err, "error");
    }
  });
}
if (el.setAvatarRemove) {
  el.setAvatarRemove.addEventListener("click", async () => {
    try {
      await invoke("remove_profile_picture", { accountId: state.activeAccountId });
      await refreshAccounts();
      showToast("Profile photo removed", "info");
    } catch (err) {
      showToast("Remove failed: " + err, "error");
    }
  });
}

// --- Lightbox, Forward, Starred & Chat/Group Info Modals ---
function openLightbox(title, src, filename = "media") {
  el.lbTitle.textContent = title;
  el.lbDownload.href = src;
  el.lbDownload.download = filename;
  releaseMediaElements(el.lbStage);
  el.lbStage.innerHTML = "";
  const img = document.createElement("img");
  img.src = src;
  el.lbStage.append(img);
  el.lightboxModal.classList.remove("hidden");
}
if (el.lbClose) {
  el.lbClose.addEventListener("click", () => {
    releaseMediaElements(el.lbStage);
    el.lbStage.innerHTML = "";
    el.lightboxModal.classList.add("hidden");
  });
}

let forwardTargetMsg = null;
function openForwardModal(msg) {
  forwardTargetMsg = msg;
  el.forwardSearch.value = "";
  renderForwardList();
  el.forwardModal.classList.remove("hidden");
  el.forwardSearch.focus();
}
function renderForwardList() {
  const q = el.forwardSearch.value.trim().toLowerCase();
  el.forwardList.innerHTML = "";
  const matches = state.chats.filter((c) => c.jid !== "status@broadcast" && (!q || c.name.toLowerCase().includes(q) || c.jid.includes(q)));
  for (const c of matches) {
    const item = document.createElement("div");
    item.className = "chat-item";
    item.onclick = async () => {
      if (!forwardTargetMsg) return;
      el.forwardModal.classList.add("hidden");
      try {
        await invoke("forward_message", {
          accountId: state.activeAccountId,
          fromChatJid: forwardTargetMsg.chat_jid,
          msgId: forwardTargetMsg.id,
          targetJids: [c.jid],
        });
        showToast(`Forwarded to ${c.name}`, "info");
        await refreshChats();
      } catch (err) {
        showToast("Forward failed: " + err, "error");
      }
    };
    const av = document.createElement("div");
    av.className = "avatar";
    renderAvatar(av, c.name, c.avatar_url, c.jid);
    const info = document.createElement("div");
    info.className = "chat-info";
    const nm = document.createElement("div");
    nm.className = "chat-name";
    nm.textContent = c.name;
    info.append(nm);
    item.append(av, info);
    el.forwardList.append(item);
  }
}
if (el.forwardClose) el.forwardClose.addEventListener("click", () => el.forwardModal.classList.add("hidden"));
if (el.forwardSearch) el.forwardSearch.addEventListener("input", renderForwardList);

async function openStarredModal() {
  el.starredModal.classList.remove("hidden");
  el.starredList.innerHTML = `<div class="settings-muted" style="padding:12px">Loading starred messages...</div>`;
  try {
    const list = await invoke("list_starred_messages", { accountId: state.activeAccountId });
    el.starredList.innerHTML = "";
    if (!list.length) {
      el.starredList.innerHTML = `<div class="settings-muted" style="padding:12px">No starred messages yet.</div>`;
      return;
    }
    for (const m of list) {
      const item = document.createElement("div");
      item.className = "chat-item";
      item.onclick = () => {
        el.starredModal.classList.add("hidden");
        selectChat(m.chat_jid, m.sender_name);
      };
      const info = document.createElement("div");
      info.className = "chat-info";
      const top = document.createElement("div");
      top.className = "chat-top";
      const nm = document.createElement("span");
      nm.className = "chat-name";
      nm.textContent = m.sender_name;
      const tm = document.createElement("span");
      tm.className = "chat-time";
      tm.textContent = formatStatusTime(m.ts);
      top.append(nm, tm);
      const pv = document.createElement("div");
      pv.className = "chat-preview";
      pv.textContent = m.text;
      info.append(top, pv);
      item.append(info);
      el.starredList.append(item);
    }
  } catch (err) {
    el.starredList.innerHTML = `<div class="settings-muted" style="padding:12px">${escapeHtml(String(err))}</div>`;
  }
}
if (el.starredBtn) el.starredBtn.addEventListener("click", openStarredModal);
if (el.starredClose) el.starredClose.addEventListener("click", () => el.starredModal.classList.add("hidden"));

function renderChatLabelChipsInto(container, chatJid) {
  if (!container) return;
  container.innerHTML = "";
  if (!state.labels.length) {
    container.innerHTML = `<span class="settings-muted">No labels yet. Create labels in Menu &gt; Business Labels.</span>`;
    return;
  }
  const activeSet = new Set(state.chatLabels.filter((m) => m.chat_jid === chatJid).map((m) => m.label_id));
  for (const lbl of state.labels) {
    const active = activeSet.has(lbl.id);
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "label-pill" + (active ? " active" : "");
    const dot = document.createElement("span");
    dot.className = "label-dot";
    dot.style.background = LABEL_COLORS[Math.abs(lbl.color || 0) % LABEL_COLORS.length];
    chip.append(dot);
    if (active) chip.insertAdjacentHTML("beforeend", SVG.check1);
    else chip.append(document.createTextNode("+"));
    chip.append(document.createTextNode(" " + lbl.name));
    chip.onclick = async () => {
      try {
        await invoke("toggle_chat_label", {
          accountId: state.activeAccountId,
          labelId: lbl.id,
          chatJid,
          labeled: !active,
        });
        await loadBusinessData();
        renderChatLabelChipsInto(container, chatJid);
        renderChatList();
      } catch (err) {
        showToast("Label toggle failed: " + err, "error");
      }
    };
    container.append(chip);
  }
}

async function openChatInfoModal() {
  if (!state.activeJid || state.activeJid === "status@broadcast") return;
  const jid = state.activeJid;
  const isGroup = jid.endsWith("@g.us");
  const isDm = jid.endsWith("@s.whatsapp.net") || jid.endsWith("@lid");
  el.infoTitle.textContent = isGroup ? `Group Info: ${el.activeName.textContent}` : `Chat Info: ${el.activeName.textContent}`;
  el.infoGroupBox.classList.toggle("hidden", !isGroup);
  el.infoLeaveGroup.classList.toggle("hidden", !isGroup);
  if (el.infoCatalogBox) el.infoCatalogBox.classList.toggle("hidden", !isDm);
  if (el.infoCatalogList) el.infoCatalogList.innerHTML = "";
  el.infoModal.classList.remove("hidden");
  renderChatLabelChipsInto(el.infoLabelsBox, jid);

  if (isGroup) {
    el.infoGroupSubject.value = el.activeName.textContent;
    if (el.infoGroupDescInput) el.infoGroupDescInput.value = "";
    if (el.infoGrpAnnounce) el.infoGrpAnnounce.checked = false;
    if (el.infoGrpLocked) el.infoGrpLocked.checked = false;
    if (el.infoGrpApproval) el.infoGrpApproval.checked = false;
    if (el.infoRequestsBox) el.infoRequestsBox.innerHTML = "";
    el.infoMembers.innerHTML = `<div class="settings-muted">Loading group members...</div>`;
    el.infoInviteRow.classList.add("hidden");
    try {
      const info = await invoke("get_group_info", { accountId: state.activeAccountId, groupJid: jid });
      state.groupParticipants[jid] = info.participants || [];
      el.infoGroupSubject.value = info.subject;
      if (el.infoGroupDescInput) el.infoGroupDescInput.value = info.description || "";
      if (el.infoGrpAnnounce) el.infoGrpAnnounce.checked = Boolean(info.announce);
      if (el.infoGrpLocked) el.infoGrpLocked.checked = Boolean(info.locked);
      if (el.infoGrpApproval) el.infoGrpApproval.checked = Boolean(info.membership_approval);
      el.infoEphemeral.value = String(info.ephemeral_expiration || 0);
      if (info.invite_link) {
        el.infoInviteLink.value = info.invite_link;
        el.infoInviteRow.classList.remove("hidden");
      }
      if (el.infoRequestsBox) {
        invoke("get_group_membership_requests", { accountId: state.activeAccountId, groupJid: jid })
          .then((reqs) => {
            if (!el.infoRequestsBox || !Array.isArray(reqs) || !reqs.length) return;
            el.infoRequestsBox.innerHTML = `<div class="set-subhead" style="margin-top:8px">Pending Join Requests (${reqs.length})</div>`;
            for (const r of reqs) {
              const row = document.createElement("div");
              row.className = "blocklist-item";
              const left = document.createElement("span");
              left.textContent = r.jid;
              const btns = document.createElement("span");
              btns.style.display = "inline-flex";
              btns.style.gap = "4px";
              const appBtn = document.createElement("button");
              appBtn.type = "button";
              appBtn.className = "btn-primary btn-xs";
              appBtn.textContent = "Approve";
              appBtn.onclick = async () => {
                await invoke("respond_group_membership_request", {
                  accountId: state.activeAccountId,
                  groupJid: jid,
                  participantJid: r.jid,
                  approve: true,
                });
                openChatInfoModal();
              };
              const rejBtn = document.createElement("button");
              rejBtn.type = "button";
              rejBtn.className = "btn-danger btn-xs";
              rejBtn.textContent = "Reject";
              rejBtn.onclick = async () => {
                await invoke("respond_group_membership_request", {
                  accountId: state.activeAccountId,
                  groupJid: jid,
                  participantJid: r.jid,
                  approve: false,
                });
                openChatInfoModal();
              };
              btns.append(appBtn, rejBtn);
              row.append(left, btns);
              el.infoRequestsBox.append(row);
            }
          })
          .catch(() => {});
      }
      el.infoMembers.innerHTML = "";
      for (const p of info.participants) {
        const row = document.createElement("div");
        row.className = "blocklist-item";
        const left = document.createElement("span");
        left.textContent = p.role === "member" ? p.name : `${p.name} (${p.role.toUpperCase()})`;
        const btns = document.createElement("span");
        btns.style.display = "inline-flex";
        btns.style.gap = "4px";
        if (p.role !== "owner") {
          const admBtn = document.createElement("button");
          admBtn.type = "button";
          admBtn.className = "btn-secondary btn-xs";
          const nextAct = p.role === "admin" ? "demote" : "promote";
          admBtn.textContent = p.role === "admin" ? "Demote" : "Admin";
          admBtn.onclick = async () => {
            try {
              await invoke("manage_group_participant", {
                accountId: state.activeAccountId,
                groupJid: jid,
                participant: p.jid,
                action: nextAct,
              });
              showToast(`Participant ${nextAct}d`, "info");
              openChatInfoModal();
            } catch (err) {
              showToast("Action failed: " + err, "error");
            }
          };
          const kickBtn = document.createElement("button");
          kickBtn.type = "button";
          kickBtn.className = "btn-danger btn-xs";
          kickBtn.textContent = "Kick";
          kickBtn.onclick = async () => {
            const ok = await showConfirm("Remove Member", `Remove ${p.name} from group?`, true, "Remove");
            if (!ok) return;
            try {
              await invoke("manage_group_participant", {
                accountId: state.activeAccountId,
                groupJid: jid,
                participant: p.jid,
                action: "remove",
              });
              showToast("Member removed", "info");
              openChatInfoModal();
            } catch (err) {
              showToast("Remove failed: " + err, "error");
            }
          };
          btns.append(admBtn, kickBtn);
        }
        row.append(left, btns);
        el.infoMembers.append(row);
      }
    } catch (err) {
      el.infoMembers.innerHTML = `<div class="settings-muted">${escapeHtml(String(err))}</div>`;
    }
  }

  el.infoSharedList.innerHTML = `<div class="settings-muted">Loading shared items...</div>`;
  try {
    const shared = await invoke("list_chat_shared_items", { accountId: state.activeAccountId, chatJid: jid });
    el.infoSharedList.innerHTML = "";
    if (!shared.length) {
      el.infoSharedList.innerHTML = `<div class="settings-muted">No shared media or links cached yet.</div>`;
    } else {
      for (const s of shared) {
        const row = document.createElement("div");
        row.className = "blocklist-item";
        row.style.cursor = "pointer";
        row.onclick = () => {
          el.infoModal.classList.add("hidden");
          const targetRow = el.messageList.querySelector(`[data-msg-id="${CSS.escape(s.id)}"]`);
          if (targetRow) targetRow.scrollIntoView({ behavior: "smooth", block: "center" });
        };
        const left = document.createElement("span");
        left.style.overflow = "hidden";
        left.style.textOverflow = "ellipsis";
        left.style.whiteSpace = "nowrap";
        left.textContent = s.text;
        const right = document.createElement("span");
        right.className = "settings-muted";
        right.textContent = formatDatePill(s.ts);
        row.append(left, right);
        el.infoSharedList.append(row);
      }
    }
  } catch {
    el.infoSharedList.innerHTML = "";
  }
}

if (el.chatInfoBtn) el.chatInfoBtn.addEventListener("click", openChatInfoModal);
if (el.chatMetaBtn) el.chatMetaBtn.addEventListener("click", openChatInfoModal);
if (el.activeAvatar) el.activeAvatar.addEventListener("click", openChatInfoModal);
if (el.infoClose) el.infoClose.addEventListener("click", () => el.infoModal.classList.add("hidden"));
if (el.infoInviteCopy) {
  el.infoInviteCopy.addEventListener("click", () => {
    navigator.clipboard?.writeText(el.infoInviteLink.value);
    showToast("Invite link copied!", "info");
  });
}
if (el.infoInviteRevoke) {
  el.infoInviteRevoke.addEventListener("click", async () => {
    if (!state.activeJid) return;
    try {
      const nextUrl = await invoke("revoke_group_invite", { accountId: state.activeAccountId, groupJid: state.activeJid });
      el.infoInviteLink.value = nextUrl;
      showToast("Invite link reset!", "info");
    } catch (err) {
      showToast("Reset link failed: " + err, "error");
    }
  });
}
if (el.infoGroupPhotoBtn && el.infoGroupPhotoInput) {
  el.infoGroupPhotoBtn.addEventListener("click", () => el.infoGroupPhotoInput.click());
  el.infoGroupPhotoInput.addEventListener("change", async () => {
    const f = el.infoGroupPhotoInput.files && el.infoGroupPhotoInput.files[0];
    el.infoGroupPhotoInput.value = "";
    if (!f || !state.activeJid) return;
    try {
      const dataUrl = await readFileAsDataUrl(f);
      const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
      await invoke("set_group_picture", { accountId: state.activeAccountId, groupJid: state.activeJid, dataBase64: b64 });
      showToast("Group photo updated!", "info");
    } catch (err) {
      showToast("Photo update failed: " + err, "error");
    }
  });
}
if (el.infoGroupPhotoRemove) {
  el.infoGroupPhotoRemove.addEventListener("click", async () => {
    if (!state.activeJid) return;
    try {
      await invoke("remove_group_picture", { accountId: state.activeAccountId, groupJid: state.activeJid });
      showToast("Group photo removed", "info");
    } catch (err) {
      showToast("Remove photo failed: " + err, "error");
    }
  });
}
if (el.infoGrpAnnounce) {
  el.infoGrpAnnounce.addEventListener("change", async () => {
    if (!state.activeJid) return;
    try {
      await invoke("set_group_announce", { accountId: state.activeAccountId, groupJid: state.activeJid, enabled: el.infoGrpAnnounce.checked });
    } catch (err) {
      showToast("Setting failed: " + err, "error");
    }
  });
}
if (el.infoGrpLocked) {
  el.infoGrpLocked.addEventListener("change", async () => {
    if (!state.activeJid) return;
    try {
      await invoke("set_group_locked", { accountId: state.activeAccountId, groupJid: state.activeJid, enabled: el.infoGrpLocked.checked });
    } catch (err) {
      showToast("Setting failed: " + err, "error");
    }
  });
}
if (el.infoGrpApproval) {
  el.infoGrpApproval.addEventListener("change", async () => {
    if (!state.activeJid) return;
    try {
      await invoke("set_group_membership_approval", { accountId: state.activeAccountId, groupJid: state.activeJid, enabled: el.infoGrpApproval.checked });
    } catch (err) {
      showToast("Setting failed: " + err, "error");
    }
  });
}
if (el.infoBusinessOpen) {
  el.infoBusinessOpen.addEventListener("click", () => {
    el.infoModal.classList.add("hidden");
    openBusinessModal("catalog", state.activeJid || "");
  });
}

if (el.infoCatalogLoad) {
  el.infoCatalogLoad.addEventListener("click", async () => {
    if (!state.activeJid || !el.infoCatalogList) return;
    el.infoCatalogList.innerHTML = `<div class="settings-muted">Loading Business profile &amp; catalog...</div>`;
    try {
      const data = await invoke("get_business_catalog", {
        accountId: state.activeAccountId,
        targetJid: state.activeJid,
        visitorToken: null,
        afterCursor: null,
      });
      el.infoCatalogList.innerHTML = "";
      if (data.profile) {
        const bp = data.profile;
        const pCard = document.createElement("div");
        pCard.className = "biz-profile-card";
        const catText = (bp.categories || []).join(", ");
        pCard.innerHTML = `<div class="biz-profile-head"><strong>${escapeHtml(bp.description || "WhatsApp Business")}</strong>${catText ? `<span class="biz-badge">${escapeHtml(catText)}</span>` : ""}</div>` +
          (bp.address ? `<div class="biz-meta-line">Address: ${escapeHtml(bp.address)}</div>` : "") +
          (bp.email ? `<div class="biz-meta-line">Email: ${escapeHtml(bp.email)}</div>` : "");
        el.infoCatalogList.append(pCard);
      }
      const prods = (data && data.products) || [];
      if (!prods.length) {
        const msg = data && data.catalog_error
          ? `Catalog requires Visitor Token or Business ownership (${data.catalog_error}). Click Storefront to enter token or browse My Biz.`
          : "No catalog products listed.";
        const note = document.createElement("div");
        note.className = "settings-muted";
        note.textContent = msg;
        el.infoCatalogList.append(note);
        return;
      }
      for (const p of prods) {
        const row = document.createElement("div");
        row.className = "biz-info-item";
        if (p.image_url) {
          const img = document.createElement("img");
          img.src = p.image_url;
          img.alt = "";
          row.append(img);
        }
        const meta = document.createElement("div");
        meta.style.flex = "1";
        meta.style.minWidth = "0";
        const nm = document.createElement("div");
        nm.className = "biz-product-title";
        nm.textContent = p.name || p.id;
        const pr = document.createElement("div");
        pr.className = "biz-meta-line";
        pr.textContent = p.sale_price_display || p.price_display || p.description || p.availability;
        meta.append(nm, pr);
        row.append(meta);
        el.infoCatalogList.append(row);
      }
    } catch (err) {
      el.infoCatalogList.innerHTML = `<div class="settings-muted">${escapeHtml(String(err))}</div>`;
    }
  });
}

let bizState = { nextCursor: null, targetJid: "", collections: [], activeCollection: null, allProducts: [] };

function setBizTab(tab) {
  if (el.bizTabCatalog) el.bizTabCatalog.classList.toggle("active", tab === "catalog");
  if (el.bizTabProfile) el.bizTabProfile.classList.toggle("active", tab === "profile");
  if (el.bizTabOrder) el.bizTabOrder.classList.toggle("active", tab === "order");
  if (el.bizPaneCatalog) el.bizPaneCatalog.classList.toggle("hidden", tab !== "catalog");
  if (el.bizPaneProfile) el.bizPaneProfile.classList.toggle("hidden", tab !== "profile");
  if (el.bizPaneOrder) el.bizPaneOrder.classList.toggle("hidden", tab !== "order");
}

function renderBizProductsGrid(items) {
  if (!el.bizProductsGrid) return;
  el.bizProductsGrid.innerHTML = "";
  if (!items.length) {
    el.bizProductsGrid.innerHTML = `<div class="settings-muted">No products to display.</div>`;
    return;
  }
  for (const p of items) {
    const card = document.createElement("div");
    card.className = "biz-product-card";
    if (p.image_url) {
      const img = document.createElement("img");
      img.className = "biz-product-img";
      img.src = p.image_url;
      img.alt = p.name;
      card.append(img);
    } else {
      const ph = document.createElement("div");
      ph.className = "biz-product-placeholder";
      ph.textContent = p.availability || "Product";
      card.append(ph);
    }
    const body = document.createElement("div");
    body.className = "biz-product-body";
    const title = document.createElement("div");
    title.className = "biz-product-title";
    title.textContent = p.name || p.id;
    title.title = p.name || p.id;
    body.append(title);
    if (p.description) {
      const desc = document.createElement("div");
      desc.className = "biz-product-desc";
      desc.textContent = p.description;
      body.append(desc);
    }
    const priceRow = document.createElement("div");
    priceRow.className = "biz-price-row";
    if (p.sale_price_display) {
      const sp = document.createElement("span");
      sp.textContent = p.sale_price_display;
      priceRow.append(sp);
      if (p.price_display) {
        const old = document.createElement("span");
        old.className = "biz-price-old";
        old.textContent = p.price_display;
        priceRow.append(old);
      }
    } else if (p.price_display) {
      priceRow.textContent = p.price_display;
    } else {
      priceRow.textContent = p.availability || "Available";
    }
    body.append(priceRow);
    const acts = document.createElement("div");
    acts.className = "biz-product-actions";
    if (state.activeJid) {
      const insertBtn = document.createElement("button");
      insertBtn.type = "button";
      insertBtn.className = "btn-secondary btn-xs";
      insertBtn.textContent = "Insert";
      insertBtn.onclick = () => {
        el.businessModal.classList.add("hidden");
        const priceTxt = p.sale_price_display || p.price_display;
        const line = [p.name, priceTxt, p.url].filter(Boolean).join(" - ");
        el.msgInput.value = el.msgInput.value ? `${el.msgInput.value}\n${line}` : line;
        autoResizeComposer();
        el.msgInput.focus();
      };
      acts.append(insertBtn);
    }
    if (p.url && openerApi) {
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn-secondary btn-xs";
      openBtn.textContent = "Link";
      openBtn.onclick = () => openerApi.openUrl(p.url);
      acts.append(openBtn);
    }
    if (acts.children.length) body.append(acts);
    card.append(body);
    el.bizProductsGrid.append(card);
  }
}

async function loadBusinessStorefront(appendCursor = null) {
  if (!el.businessModal) return;
  const target = (el.bizTargetInput && el.bizTargetInput.value.trim()) || "";
  const token = (el.bizTokenInput && el.bizTokenInput.value.trim()) || "";
  if (!appendCursor) {
    bizState.allProducts = [];
    bizState.collections = [];
    bizState.activeCollection = null;
    if (el.bizProfileCard) el.bizProfileCard.classList.add("hidden");
    if (el.bizCollectionsBar) el.bizCollectionsBar.classList.add("hidden");
    if (el.bizCatalogNote) el.bizCatalogNote.classList.add("hidden");
    if (el.bizProductsGrid) el.bizProductsGrid.innerHTML = `<div class="settings-muted">Loading storefront from WhatsApp...</div>`;
  }
  try {
    const data = await invoke("get_business_catalog", {
      accountId: state.activeAccountId,
      targetJid: target || null,
      visitorToken: token || null,
      afterCursor: appendCursor,
    });
    bizState.targetJid = data.target_jid;
    bizState.nextCursor = data.next_cursor || null;
    if (!appendCursor && data.profile && el.bizProfileCard) {
      const bp = data.profile;
      el.bizProfileCard.innerHTML = "";
      const head = document.createElement("div");
      head.className = "biz-profile-head";
      const ttl = document.createElement("strong");
      ttl.textContent = data.is_own_account ? "My Business Storefront" : (el.activeName.textContent || data.target_jid);
      head.append(ttl);
      if (bp.categories && bp.categories.length) {
        const badge = document.createElement("span");
        badge.className = "biz-badge";
        badge.textContent = bp.categories.join(", ");
        head.append(badge);
      }
      el.bizProfileCard.append(head);
      if (bp.description) {
        const d = document.createElement("div");
        d.className = "biz-meta-line";
        d.textContent = bp.description;
        el.bizProfileCard.append(d);
      }
      const extras = [bp.address, bp.email, (bp.websites || []).join(" · ")].filter(Boolean);
      if (extras.length) {
        const ex = document.createElement("div");
        ex.className = "biz-meta-line";
        ex.textContent = extras.join(" | ");
        el.bizProfileCard.append(ex);
      }
      if (bp.hours && bp.hours.length) {
        const hrs = document.createElement("div");
        hrs.className = "biz-meta-line";
        hrs.textContent = "Hours: " + bp.hours.slice(0, 7).map((h) => `${h.day}: ${h.mode}`).join(", ");
        el.bizProfileCard.append(hrs);
      }
      if (data.is_own_account) {
        if (el.bizEditDesc) el.bizEditDesc.value = bp.description || "";
        if (el.bizEditAddress) el.bizEditAddress.value = bp.address || "";
        if (el.bizEditEmail) el.bizEditEmail.value = bp.email || "";
        if (el.bizEditWebsites) el.bizEditWebsites.value = (bp.websites || []).join(", ");
      }
      el.bizProfileCard.classList.remove("hidden");
    }
    bizState.allProducts = appendCursor ? [...bizState.allProducts, ...(data.products || [])] : (data.products || []);
    if (!appendCursor && data.collections && data.collections.length && el.bizCollectionsBar) {
      bizState.collections = data.collections;
      el.bizCollectionsBar.innerHTML = "";
      const allChip = document.createElement("button");
      allChip.type = "button";
      allChip.className = "label-pill active";
      allChip.textContent = `All (${bizState.allProducts.length})`;
      allChip.onclick = () => {
        for (const b of el.bizCollectionsBar.querySelectorAll(".label-pill")) b.classList.remove("active");
        allChip.classList.add("active");
        renderBizProductsGrid(bizState.allProducts);
      };
      el.bizCollectionsBar.append(allChip);
      for (const col of data.collections) {
        const cbtn = document.createElement("button");
        cbtn.type = "button";
        cbtn.className = "label-pill";
        cbtn.textContent = `${col.name} (${(col.products || []).length})`;
        cbtn.onclick = () => {
          for (const b of el.bizCollectionsBar.querySelectorAll(".label-pill")) b.classList.remove("active");
          cbtn.classList.add("active");
          renderBizProductsGrid(col.products || []);
        };
        el.bizCollectionsBar.append(cbtn);
      }
      el.bizCollectionsBar.classList.remove("hidden");
    }
    if (el.bizCatalogNote) {
      if (data.catalog_error) {
        el.bizCatalogNote.textContent = `Catalog info: ${data.catalog_error}. Note: WhatsApp Business own catalogs work directly without visitor token ("My Biz"). Viewing other merchants requires a WhatsApp Business catalog visitor token.`;
        el.bizCatalogNote.classList.remove("hidden");
      } else {
        el.bizCatalogNote.classList.add("hidden");
      }
    }
    renderBizProductsGrid(bizState.allProducts);
    if (el.bizLoadMoreBtn) el.bizLoadMoreBtn.classList.toggle("hidden", !bizState.nextCursor);
  } catch (err) {
    if (el.bizProductsGrid) el.bizProductsGrid.innerHTML = `<div class="settings-muted">${escapeHtml(String(err))}</div>`;
  }
}

async function openBusinessModal(tab = "catalog", arg = "") {
  if (!el.businessModal) return;
  el.businessModal.classList.remove("hidden");
  setBizTab(tab);
  if (tab === "order" && arg && typeof arg === "object") {
    if (el.bizOrdSeller) el.bizOrdSeller.value = arg.sellerJid || "";
    if (el.bizOrdId) el.bizOrdId.value = arg.orderId || "";
    if (el.bizOrdToken) el.bizOrdToken.value = arg.token || "";
    if (el.bizOrdFetchBtn) el.bizOrdFetchBtn.click();
    return;
  }
  const jidStr = typeof arg === "string" ? arg : "";
  if (el.bizTargetInput) {
    el.bizTargetInput.value = jidStr && (jidStr.endsWith("@s.whatsapp.net") || jidStr.endsWith("@lid")) ? jidStr : "";
  }
  await loadBusinessStorefront(null);
}

if (el.menuBusinessBtn) el.menuBusinessBtn.addEventListener("click", () => openBusinessModal("catalog", ""));
if (el.bizClose) el.bizClose.addEventListener("click", () => el.businessModal.classList.add("hidden"));
if (el.bizTabCatalog) el.bizTabCatalog.addEventListener("click", () => setBizTab("catalog"));
if (el.bizTabProfile) el.bizTabProfile.addEventListener("click", () => setBizTab("profile"));
if (el.bizTabOrder) el.bizTabOrder.addEventListener("click", () => setBizTab("order"));
if (el.bizLoadBtn) el.bizLoadBtn.addEventListener("click", () => loadBusinessStorefront(null));
if (el.bizMyBtn) {
  el.bizMyBtn.addEventListener("click", () => {
    if (el.bizTargetInput) el.bizTargetInput.value = "";
    loadBusinessStorefront(null);
  });
}
if (el.bizLoadMoreBtn) {
  el.bizLoadMoreBtn.addEventListener("click", () => {
    if (bizState.nextCursor) loadBusinessStorefront(bizState.nextCursor);
  });
}
if (el.bizProfileSaveBtn) {
  el.bizProfileSaveBtn.addEventListener("click", async () => {
    const description = el.bizEditDesc ? el.bizEditDesc.value.trim() : "";
    const address = el.bizEditAddress ? el.bizEditAddress.value.trim() : "";
    const email = el.bizEditEmail ? el.bizEditEmail.value.trim() : "";
    const rawWeb = el.bizEditWebsites ? el.bizEditWebsites.value.trim() : "";
    const websites = rawWeb ? rawWeb.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 2) : [];
    try {
      await invoke("update_business_profile", {
        accountId: state.activeAccountId,
        description: description || null,
        address: address || null,
        email: email || null,
        websites: rawWeb ? websites : null,
      });
      showToast("Business profile updated!", "info");
    } catch (err) {
      showToast("Update failed: " + err, "error");
    }
  });
}
if (el.bizOrdFetchBtn) {
  el.bizOrdFetchBtn.addEventListener("click", async () => {
    const sellerJid = (el.bizOrdSeller && el.bizOrdSeller.value.trim()) || "";
    const orderId = (el.bizOrdId && el.bizOrdId.value.trim()) || "";
    const token = (el.bizOrdToken && el.bizOrdToken.value.trim()) || "";
    if (!sellerJid || !orderId || !token || !el.bizOrdResult) return;
    el.bizOrdResult.innerHTML = `<div class="settings-muted">Fetching order...</div>`;
    try {
      const ord = await invoke("get_business_order", {
        accountId: state.activeAccountId,
        sellerJid,
        orderId,
        token,
      });
      el.bizOrdResult.innerHTML = "";
      const head = document.createElement("div");
      head.className = "biz-profile-card";
      head.innerHTML = `<div class="biz-profile-head"><strong>Order #${escapeHtml(ord.order_id)}</strong><span class="biz-badge">${escapeHtml(ord.total || ord.subtotal || "")}</span></div>`;
      el.bizOrdResult.append(head);
      for (const item of ord.products || []) {
        const row = document.createElement("div");
        row.className = "biz-info-item";
        if (item.image_url) {
          const im = document.createElement("img");
          im.src = item.image_url;
          row.append(im);
        }
        const meta = document.createElement("div");
        meta.style.flex = "1";
        meta.innerHTML = `<div class="biz-product-title">${escapeHtml(item.name)} (x${item.quantity})</div><div class="biz-meta-line">${escapeHtml([item.price_display, ...(item.variants || [])].filter(Boolean).join(" | "))}</div>`;
        row.append(meta);
        el.bizOrdResult.append(row);
      }
    } catch (err) {
      el.bizOrdResult.innerHTML = `<div class="settings-muted">${escapeHtml(String(err))}</div>`;
    }
  });
}
if (el.infoGroupRename) {
  el.infoGroupRename.addEventListener("click", async () => {
    const subj = el.infoGroupSubject.value.trim();
    if (!subj || !state.activeJid) return;
    try {
      await invoke("update_group_subject", { accountId: state.activeAccountId, groupJid: state.activeJid, subject: subj });
      el.activeName.textContent = subj;
      showToast("Group subject updated!", "info");
      await refreshChats();
    } catch (err) {
      showToast("Rename failed: " + err, "error");
    }
  });
}
if (el.infoGroupDescSave) {
  el.infoGroupDescSave.addEventListener("click", async () => {
    if (!state.activeJid) return;
    try {
      await invoke("set_group_description", {
        accountId: state.activeAccountId,
        groupJid: state.activeJid,
        description: el.infoGroupDescInput ? el.infoGroupDescInput.value : "",
      });
      showToast("Group description updated!", "info");
    } catch (err) {
      showToast("Description failed: " + err, "error");
    }
  });
}
if (el.infoAddBtn) {
  el.infoAddBtn.addEventListener("click", async () => {
    const phone = (el.infoAddPhone && el.infoAddPhone.value.trim()) || "";
    if (!phone || !state.activeJid) return;
    try {
      await invoke("manage_group_participant", {
        accountId: state.activeAccountId,
        groupJid: state.activeJid,
        participant: phone,
        action: "add",
      });
      el.infoAddPhone.value = "";
      showToast("Participant added!", "info");
      openChatInfoModal();
    } catch (err) {
      showToast("Add member failed: " + err, "error");
    }
  });
}
if (el.infoEphemeral) {
  el.infoEphemeral.addEventListener("change", async () => {
    if (!state.activeJid) return;
    try {
      await invoke("set_ephemeral", {
        accountId: state.activeAccountId,
        jid: state.activeJid,
        expirationSecs: Number(el.infoEphemeral.value) || 0,
      });
      showToast("Disappearing message timer updated!", "info");
    } catch (err) {
      showToast("Timer update failed: " + err, "error");
    }
  });
}
if (el.infoLeaveGroup) {
  el.infoLeaveGroup.addEventListener("click", async () => {
    if (!state.activeJid) return;
    const ok = await showConfirm("Leave Group", `Leave "${el.activeName.textContent}"?`, true, "Leave");
    if (!ok) return;
    try {
      await invoke("leave_group", { accountId: state.activeAccountId, groupJid: state.activeJid });
      el.infoModal.classList.add("hidden");
      showToast("Left group", "info");
      await refreshChats();
    } catch (err) {
      showToast("Leave failed: " + err, "error");
    }
  });
}
if (el.infoClearChat) {
  el.infoClearChat.addEventListener("click", async () => {
    if (!state.activeJid) return;
    const ok = await showConfirm("Clear Chat", "Clear messages in this chat (keeping starred messages)?", true, "Clear");
    if (!ok) return;
    try {
      await invoke("clear_chat", { accountId: state.activeAccountId, chatJid: state.activeJid });
      el.infoModal.classList.add("hidden");
      el.messageList.innerHTML = "";
      await refreshChats();
      showToast("Chat cleared", "info");
    } catch (err) {
      showToast("Clear failed: " + err, "error");
    }
  });
}
if (el.infoDeleteChat) {
  el.infoDeleteChat.addEventListener("click", async () => {
    if (!state.activeJid) return;
    const ok = await showConfirm("Delete Chat", "Delete this entire conversation?", true, "Delete");
    if (!ok) return;
    try {
      await invoke("delete_chat", { accountId: state.activeAccountId, chatJid: state.activeJid });
      el.infoModal.classList.add("hidden");
      state.activeJid = null;
      state.activeChat = null;
      el.chatView.classList.add("hidden");
      el.emptyState.classList.remove("hidden");
      await refreshChats();
      showToast("Chat deleted", "info");
    } catch (err) {
      showToast("Delete failed: " + err, "error");
    }
  });
}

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

let searchInputDebounceTimer = null;
el.searchInput.addEventListener("input", () => {
  state.searchQuery = el.searchInput.value;
  clearTimeout(searchInputDebounceTimer);
  searchInputDebounceTimer = setTimeout(() => refreshChats(), 180);
});

el.navTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-tab");
  if (!btn) return;
  const tab = btn.dataset.tab;
  if (!tab || tab === state.activeTab) return;
  state.activeTab = tab;
  state.activeQuickFilter = null;
  for (const b of el.navTabs.querySelectorAll(".nav-tab")) {
    b.classList.toggle("active", b.dataset.tab === tab);
  }
  if (tab === "status") {
    state.activeJid = null;
    state.activeChat = null;
    el.chatView.classList.add("hidden");
    el.emptyState.classList.add("hidden");
    if (el.statusMainPane) el.statusMainPane.classList.remove("hidden");
  } else {
    if (el.statusMainPane) el.statusMainPane.classList.add("hidden");
    if (!state.activeJid) el.emptyState.classList.remove("hidden");
  }
  refreshChats();
});

el.newChatBtn.addEventListener("click", () => {
  el.newChatPhone.value = "";
  if (el.ncJoinInput) el.ncJoinInput.value = "";
  if (el.newChatCheckRes) {
    el.newChatCheckRes.textContent = "";
    el.newChatCheckRes.classList.add("hidden");
  }
  setNewChatMode("dm");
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
    renderAvatar(av, c.name, c.avatar_url, c.jid);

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

let newChatMode = "dm";
function setNewChatMode(mode) {
  newChatMode = mode;
  if (el.ncTabDm) el.ncTabDm.classList.toggle("active", mode === "dm");
  if (el.ncTabGroup) el.ncTabGroup.classList.toggle("active", mode === "group");
  if (el.ncTabJoin) el.ncTabJoin.classList.toggle("active", mode === "join");
  if (el.ncDmPane) el.ncDmPane.classList.toggle("hidden", mode !== "dm");
  if (el.ncGroupPane) el.ncGroupPane.classList.toggle("hidden", mode !== "group");
  if (el.ncJoinPane) el.ncJoinPane.classList.toggle("hidden", mode !== "join");
  el.newChatGo.textContent = mode === "group" ? "Create Group" : (mode === "join" ? "Join Group" : "Open Chat");
}
if (el.ncTabDm) el.ncTabDm.addEventListener("click", () => setNewChatMode("dm"));
if (el.ncTabGroup) el.ncTabGroup.addEventListener("click", () => setNewChatMode("group"));
if (el.ncTabJoin) el.ncTabJoin.addEventListener("click", () => setNewChatMode("join"));
if (el.newChatCheckBtn) {
  el.newChatCheckBtn.addEventListener("click", async () => {
    const q = (el.newChatPhone.value || "").trim();
    if (!q || !el.newChatCheckRes) return;
    el.newChatCheckRes.textContent = "Checking WhatsApp...";
    el.newChatCheckRes.classList.remove("hidden");
    try {
      const res = await invoke("check_user", { accountId: state.activeAccountId, query: q });
      if (!Array.isArray(res) || !res.length) {
        el.newChatCheckRes.textContent = "No account found for this phone / username.";
      } else {
        const u = res[0];
        el.newChatCheckRes.textContent = u.is_registered
          ? `Registered: ${u.verified_name || u.jid}${u.is_business ? " (Business)" : ""}`
          : "Number is not registered on WhatsApp.";
        if (u.is_registered && u.jid) el.newChatPhone.value = u.jid.split("@")[0];
      }
    } catch (err) {
      el.newChatCheckRes.textContent = `Lookup failed: ${err}`;
    }
  });
}

el.newChatCancel.addEventListener("click", () => {
  el.newChatModal.classList.add("hidden");
});

el.newChatGo.addEventListener("click", async () => {
  if (newChatMode === "join") {
    const inv = ((el.ncJoinInput && el.ncJoinInput.value) || "").trim();
    if (!inv) {
      showToast("Paste group invite link or code", "error");
      return;
    }
    try {
      const gid = await invoke("join_group_invite", { accountId: state.activeAccountId, inviteOrUrl: inv });
      el.newChatModal.classList.add("hidden");
      await refreshChats();
      selectChat(gid, "Joined Group");
    } catch (err) {
      showToast("Join group failed: " + err, "error");
    }
    return;
  }
  if (newChatMode === "group") {
    const subject = (el.newGroupSubject.value || "").trim();
    const rawPhones = (el.newGroupPhones.value || "").split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!subject) {
      showToast("Enter group name", "error");
      return;
    }
    try {
      const gid = await invoke("create_group", {
        accountId: state.activeAccountId,
        subject,
        participantPhones: rawPhones,
      });
      el.newChatModal.classList.add("hidden");
      await refreshChats();
      selectChat(gid, subject);
    } catch (err) {
      showToast("Create group failed: " + err, "error");
    }
    return;
  }
  const digits = el.newChatPhone.value.replace(/\D/g, "");
  if (!digits) return;
  const jid = `${digits}@s.whatsapp.net`;
  el.newChatModal.classList.add("hidden");
  selectChat(jid, digits);
});

async function openChannelsModal() {
  if (!el.channelsModal) return;
  el.channelsModal.classList.remove("hidden");
  el.channelsList.innerHTML = `<div class="settings-muted">Loading subscribed channels...</div>`;
  try {
    const list = await invoke("list_newsletters", { accountId: state.activeAccountId });
    state.newsletters = list || [];
    el.channelsList.innerHTML = "";
    if (!state.newsletters.length) {
      el.channelsList.innerHTML = `<div class="settings-muted">No followed channels yet.</div>`;
    } else {
      for (const ch of state.newsletters) {
        const row = document.createElement("div");
        row.className = "blocklist-item";
        const left = document.createElement("span");
        left.className = "rich-msg-lead";
        left.innerHTML = `${ch.verified ? SVG.check1 + " " : ""}<span>${escapeHtml(`${ch.name} (${ch.subscriber_count})`)}</span>`;
        const right = document.createElement("span");
        right.style.display = "inline-flex";
        right.style.gap = "4px";
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "btn-secondary btn-xs";
        openBtn.textContent = "Open";
        openBtn.onclick = () => {
          el.channelsModal.classList.add("hidden");
          selectChat(ch.jid, ch.name);
        };
        right.append(openBtn);
        if (ch.role === "owner" || ch.role === "admin") {
          const pollBtn = document.createElement("button");
          pollBtn.type = "button";
          pollBtn.className = "btn-secondary btn-xs";
          pollBtn.textContent = "Poll";
          pollBtn.onclick = async () => {
            const q = await showPrompt("Channel Poll", `Poll question for ${ch.name}`);
            if (!q) return;
            const rawOpts = await showPrompt("Poll Options", "Enter options separated by comma", "Yes, No");
            if (!rawOpts) return;
            const opts = rawOpts.split(",").map((s) => s.trim()).filter(Boolean);
            if (opts.length < 2) return;
            try {
              await invoke("send_newsletter_poll", {
                accountId: state.activeAccountId,
                newsletterJid: ch.jid,
                question: q,
                options: opts,
              });
              showToast("Channel poll sent", "info");
            } catch (err) {
              showToast("Send poll failed: " + err, "error");
            }
          };
          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "btn-secondary btn-xs";
          editBtn.textContent = "Edit";
          editBtn.onclick = async () => {
            const newName = await showPrompt("Edit Channel", "Channel name", ch.name);
            if (!newName) return;
            try {
              await invoke("update_newsletter", {
                accountId: state.activeAccountId,
                newsletterJid: ch.jid,
                name: newName,
                description: null,
              });
              await openChannelsModal();
            } catch (err) {
              showToast("Update failed: " + err, "error");
            }
          };
          right.append(pollBtn, editBtn);
        }
        const leaveBtn = document.createElement("button");
        leaveBtn.type = "button";
        leaveBtn.className = "btn-danger btn-xs";
        leaveBtn.textContent = ch.role === "owner" ? "Delete" : "Leave";
        leaveBtn.onclick = async () => {
          try {
            if (ch.role === "owner") {
              const ok = await showConfirm("Delete Channel", `Permanently delete "${ch.name}"?`, true, "Delete");
              if (!ok) return;
              await invoke("delete_newsletter", { accountId: state.activeAccountId, newsletterJid: ch.jid });
            } else {
              await invoke("leave_newsletter", { accountId: state.activeAccountId, newsletterJid: ch.jid });
            }
            await openChannelsModal();
            await refreshChats();
          } catch (err) {
            showToast("Channel action failed: " + err, "error");
          }
        };
        right.append(leaveBtn);
        row.append(left, right);
        el.channelsList.append(row);
      }
    }
    await refreshChats();
  } catch (err) {
    el.channelsList.innerHTML = `<div class="settings-muted">${escapeHtml(String(err))}</div>`;
  }
}

async function openCommunitiesModal() {
  if (!el.communitiesModal) return;
  el.communitiesModal.classList.remove("hidden");
  el.communitiesList.innerHTML = `<div class="settings-muted">Loading communities...</div>`;
  try {
    const list = await invoke("list_communities", { accountId: state.activeAccountId });
    el.communitiesList.innerHTML = "";
    if (!Array.isArray(list) || !list.length) {
      el.communitiesList.innerHTML = `<div class="settings-muted">No participating communities yet.</div>`;
      return;
    }
    for (const c of list) {
      const box = document.createElement("div");
      box.className = "settings-section";
      box.style.padding = "10px 0";
      const hdr = document.createElement("div");
      hdr.className = "blocklist-item";
      const left = document.createElement("span");
      left.style.fontWeight = "700";
      left.textContent = `${c.name} (${(c.subgroups || []).length} groups)`;
      const btns = document.createElement("span");
      btns.style.display = "inline-flex";
      btns.style.gap = "4px";
      const addSubBtn = document.createElement("button");
      addSubBtn.type = "button";
      addSubBtn.className = "btn-secondary btn-xs";
      addSubBtn.textContent = "+ Subgroup";
      addSubBtn.onclick = async () => {
        const subj = await showPrompt("Create Subgroup", `New group inside "${c.name}"`);
        if (!subj) return;
        try {
          await invoke("create_community_subgroup", {
            accountId: state.activeAccountId,
            communityJid: c.jid,
            subject: subj,
          });
          showToast("Subgroup created!", "info");
          openCommunitiesModal();
        } catch (err) {
          showToast("Create subgroup failed: " + err, "error");
        }
      };
      const deactBtn = document.createElement("button");
      deactBtn.type = "button";
      deactBtn.className = "btn-danger btn-xs";
      deactBtn.textContent = "Deactivate";
      deactBtn.onclick = async () => {
        const ok = await showConfirm("Deactivate Community", `Deactivate "${c.name}"?`, true, "Deactivate");
        if (!ok) return;
        try {
          await invoke("deactivate_community", { accountId: state.activeAccountId, communityJid: c.jid });
          openCommunitiesModal();
        } catch (err) {
          showToast("Deactivate failed: " + err, "error");
        }
      };
      btns.append(addSubBtn, deactBtn);
      hdr.append(left, btns);
      box.append(hdr);
      for (const sg of c.subgroups || []) {
        const srow = document.createElement("div");
        srow.className = "blocklist-item";
        srow.style.marginLeft = "14px";
        const sname = document.createElement("span");
        sname.textContent = sg.subject || sg.jid;
        const sopen = document.createElement("button");
        sopen.type = "button";
        sopen.className = "btn-secondary btn-xs";
        sopen.textContent = "Open";
        sopen.onclick = () => {
          el.communitiesModal.classList.add("hidden");
          selectChat(sg.jid, sg.subject || sg.jid);
        };
        srow.append(sname, sopen);
        box.append(srow);
      }
      el.communitiesList.append(box);
    }
  } catch (err) {
    el.communitiesList.innerHTML = `<div class="settings-muted">${escapeHtml(String(err))}</div>`;
  }
}

if (el.menuCommunitiesBtn) el.menuCommunitiesBtn.addEventListener("click", openCommunitiesModal);
if (el.communitiesClose) el.communitiesClose.addEventListener("click", () => el.communitiesModal.classList.add("hidden"));
if (el.commCreateBtn) {
  el.commCreateBtn.addEventListener("click", async () => {
    const name = (el.commCreateName && el.commCreateName.value.trim()) || "";
    if (!name) return;
    try {
      await invoke("create_community", {
        accountId: state.activeAccountId,
        name,
        description: (el.commCreateDesc && el.commCreateDesc.value.trim()) || null,
      });
      el.commCreateName.value = "";
      if (el.commCreateDesc) el.commCreateDesc.value = "";
      showToast(`Created community "${name}"`, "info");
      openCommunitiesModal();
    } catch (err) {
      showToast("Create community failed: " + err, "error");
    }
  });
}

if (el.menuChannelsBtn) el.menuChannelsBtn.addEventListener("click", openChannelsModal);
if (el.channelsClose) el.channelsClose.addEventListener("click", () => el.channelsModal.classList.add("hidden"));
if (el.chJoinBtn) {
  el.chJoinBtn.addEventListener("click", async () => {
    const val = (el.chJoinInput && el.chJoinInput.value.trim()) || "";
    if (!val) return;
    try {
      const ch = await invoke("join_newsletter", { accountId: state.activeAccountId, inviteOrJid: val });
      el.chJoinInput.value = "";
      showToast(`Joined ${ch.name}`, "info");
      openChannelsModal();
    } catch (err) {
      showToast("Join failed: " + err, "error");
    }
  });
}
if (el.chCreateBtn) {
  el.chCreateBtn.addEventListener("click", async () => {
    const name = (el.chCreateName && el.chCreateName.value.trim()) || "";
    if (!name) return;
    try {
      const ch = await invoke("create_newsletter", {
        accountId: state.activeAccountId,
        name,
        description: (el.chCreateDesc && el.chCreateDesc.value.trim()) || null,
      });
      el.chCreateName.value = "";
      if (el.chCreateDesc) el.chCreateDesc.value = "";
      showToast(`Created channel ${ch.name}`, "info");
      openChannelsModal();
    } catch (err) {
      showToast("Create failed: " + err, "error");
    }
  });
}

async function openLabelsModal() {
  if (!el.labelsModal) return;
  el.labelsModal.classList.remove("hidden");
  await loadBusinessData();
  el.labelsList.innerHTML = "";
  if (!state.labels.length) {
    el.labelsList.innerHTML = `<div class="settings-muted">No labels yet.</div>`;
    return;
  }
  for (const lbl of state.labels) {
    const row = document.createElement("div");
    row.className = "blocklist-item";
    const left = document.createElement("span");
    left.style.display = "inline-flex";
    left.style.alignItems = "center";
    left.style.gap = "6px";
    const dot = document.createElement("span");
    dot.className = "label-dot";
    dot.style.background = LABEL_COLORS[Math.abs(lbl.color || 0) % LABEL_COLORS.length];
    left.append(dot, document.createTextNode(lbl.name));
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-danger btn-xs";
    delBtn.textContent = "Delete";
    delBtn.onclick = async () => {
      try {
        await invoke("delete_label", { accountId: state.activeAccountId, labelId: lbl.id });
        openLabelsModal();
        renderChatList();
      } catch (err) {
        showToast("Delete label failed: " + err, "error");
      }
    };
    row.append(left, delBtn);
    el.labelsList.append(row);
  }
}

if (el.menuLabelsBtn) el.menuLabelsBtn.addEventListener("click", openLabelsModal);
if (el.labelsClose) el.labelsClose.addEventListener("click", () => el.labelsModal.classList.add("hidden"));
if (el.lblSaveBtn) {
  el.lblSaveBtn.addEventListener("click", async () => {
    const name = (el.lblNameInput && el.lblNameInput.value.trim()) || "";
    if (!name) return;
    try {
      await invoke("save_label", {
        accountId: state.activeAccountId,
        id: null,
        name,
        color: Number(el.lblColorSelect ? el.lblColorSelect.value : 0),
      });
      el.lblNameInput.value = "";
      openLabelsModal();
      renderChatList();
    } catch (err) {
      showToast("Save label failed: " + err, "error");
    }
  });
}

async function openQuickRepliesModal() {
  if (!el.quickRepliesModal) return;
  el.quickRepliesModal.classList.remove("hidden");
  await loadBusinessData();
  el.qrMgrList.innerHTML = "";
  if (!state.quickReplies.length) {
    el.qrMgrList.innerHTML = `<div class="settings-muted">No quick replies yet. Add one above and type / in composer.</div>`;
    return;
  }
  for (const qr of state.quickReplies) {
    const row = document.createElement("div");
    row.className = "blocklist-item";
    const left = document.createElement("span");
    left.textContent = `/${qr.shortcut}: ${qr.message}`;
    const right = document.createElement("span");
    right.style.display = "inline-flex";
    right.style.gap = "4px";
    if (state.activeJid) {
      const useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "btn-secondary btn-xs";
      useBtn.textContent = "Insert";
      useBtn.onclick = () => {
        el.quickRepliesModal.classList.add("hidden");
        el.msgInput.value = qr.message;
        autoResizeComposer();
        el.msgInput.focus();
      };
      right.append(useBtn);
    }
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-danger btn-xs";
    delBtn.textContent = "Delete";
    delBtn.onclick = async () => {
      try {
        await invoke("delete_quick_reply", { accountId: state.activeAccountId, id: qr.id });
        openQuickRepliesModal();
      } catch (err) {
        showToast("Delete failed: " + err, "error");
      }
    };
    right.append(delBtn);
    row.append(left, right);
    el.qrMgrList.append(row);
  }
}

if (el.menuQrMgrBtn) el.menuQrMgrBtn.addEventListener("click", openQuickRepliesModal);
if (el.qrMgrClose) el.qrMgrClose.addEventListener("click", () => el.quickRepliesModal.classList.add("hidden"));
if (el.qrSaveBtn) {
  el.qrSaveBtn.addEventListener("click", async () => {
    const sc = (el.qrShortcutInput && el.qrShortcutInput.value.trim()) || "";
    const msg = (el.qrMessageInput && el.qrMessageInput.value.trim()) || "";
    if (!sc || !msg) return;
    const kw = (el.qrKeywordsInput && el.qrKeywordsInput.value || "").split(",").map((s) => s.trim()).filter(Boolean);
    try {
      await invoke("save_quick_reply", {
        accountId: state.activeAccountId,
        id: null,
        shortcut: sc,
        message: msg,
        keywords: kw,
      });
      el.qrShortcutInput.value = "";
      el.qrMessageInput.value = "";
      if (el.qrKeywordsInput) el.qrKeywordsInput.value = "";
      openQuickRepliesModal();
    } catch (err) {
      showToast("Save quick reply failed: " + err, "error");
    }
  });
}

if (el.menuShortcutsBtn) {
  el.menuShortcutsBtn.addEventListener("click", () => el.shortcutsModal && el.shortcutsModal.classList.remove("hidden"));
}
if (el.shortcutsClose) {
  el.shortcutsClose.addEventListener("click", () => el.shortcutsModal.classList.add("hidden"));
}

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
  let syncDebounceTimer = null;
  let sidebarRefreshTimer = null;
  const scheduleSidebarRefresh = () => {
    clearTimeout(sidebarRefreshTimer);
    sidebarRefreshTimer = setTimeout(async () => {
      await refreshAccounts();
      await refreshChats();
    }, 180);
  };
  await listen("wa:sync", (e) => {
    if (e.payload.account_id !== state.activeAccountId) return;
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(async () => {
      await refreshAccounts();
      await refreshChats();
      if (state.activeJid && state.activeJid !== "status@broadcast") {
        const msgs = await invoke("get_messages", {
          accountId: state.activeAccountId,
          chatJid: state.activeJid,
          limit: 100 + state.msgOffset,
          offset: 0,
        });
        if (buildMessagesSignature(msgs) !== buildMessagesSignature(state.renderedMessages)) {
          renderMessages(msgs, { preserveScroll: true });
          renderPinnedBanner();
        }
      }
    }, 280);
  });
  await listen("wa:call", async (e) => {
    if (e.payload.account_id === state.activeAccountId) {
      if (e.payload.call && e.payload.call.call_type === "incoming") {
        playCallRing();
      } else {
        stopCallRing();
      }
      if (state.activeTab === "calls") {
        await refreshChats();
      }
    }
  });
  await listen("wa:message", async (e) => {
    const { account_id, message: msg } = e.payload;
    if (!msg.from_me) {
      const targetChat = state.chats.find((c) => c.jid === msg.chat_jid);
      const isMuted = Boolean(targetChat && targetChat.muted);
      if (!isMuted && (document.hidden || msg.chat_jid !== state.activeJid || account_id !== state.activeAccountId)) {
        playNotificationChime();
      }
    }
    if (account_id !== state.activeAccountId) {
      scheduleSidebarRefresh();
      return;
    }
    if (msg.chat_jid === state.activeJid) {
      const nearBottom = el.messageList.scrollHeight - (el.messageList.scrollTop + el.messageList.clientHeight) < 180;
      appendMessageBubble(msg);
      if (nearBottom || chatPinnedToBottom || msg.from_me) {
        lockMessageListToBottom();
      }
      invoke("mark_read", {
        accountId: state.activeAccountId,
        chatJid: msg.chat_jid,
      }).catch(() => {});
    }
    scheduleSidebarRefresh();
  });
  await listen("wa:presence", (e) => {
    const p = e.payload;
    if (p.account_id !== state.activeAccountId) return;
    state.presenceMap[p.jid] = p;
    if (p.jid === state.activeJid) {
      el.activeJid.textContent = p.online
        ? "online"
        : (p.last_seen ? `last seen ${formatStatusTime(p.last_seen)}` : p.jid);
    }
  });
  await listen("wa:pair_code", (e) => {
    const pc = e.payload;
    if (pc.account_id === state.activeAccountId && el.pairCodeDisplay) {
      el.pairCodeDisplay.textContent = pc.code;
      el.pairCodeDisplay.classList.remove("hidden");
    }
  });
  await listen("wa:alert", (e) => {
    const al = e.payload;
    if (al.account_id === state.activeAccountId) {
      showConnBanner(al.message);
      showToast(al.message, "error");
    }
  });
  await listen("wa:poll_vote", (e) => {
    const pv = e.payload;
    if (pv.account_id !== state.activeAccountId || pv.chat_jid !== state.activeJid) return;
    const row = el.messageList.querySelector(`[data-msg-id="${CSS.escape(pv.msg_id)}"]`);
    const list = row && row.querySelector(".poll-options-list");
    if (list) {
      renderPollOptionsInto(list, {
        id: pv.msg_id,
        chat_jid: pv.chat_jid,
        poll_options_json: pv.poll_options_json,
      });
    }
  });
  await listen("wa:star", (e) => {
    const st = e.payload;
    if (st.account_id !== state.activeAccountId || st.chat_jid !== state.activeJid) return;
    if (st.starred) state.starredIds.add(st.msg_id);
    else state.starredIds.delete(st.msg_id);
    const row = el.messageList.querySelector(`[data-msg-id="${CSS.escape(st.msg_id)}"]`);
    const badge = row && row.querySelector(".star-badge");
    if (badge) badge.classList.toggle("hidden", !st.starred);
  });
  await listen("wa:chat_removed", async (e) => {
    const rem = e.payload;
    if (rem.account_id !== state.activeAccountId) return;
    if (rem.chat_jid === state.activeJid) {
      if (rem.cleared_only) {
        el.messageList.innerHTML = "";
      } else {
        state.activeJid = null;
        state.activeChat = null;
        el.chatView.classList.add("hidden");
        if (state.activeTab === "status" && el.statusMainPane) {
          el.statusMainPane.classList.remove("hidden");
          el.emptyState.classList.add("hidden");
        } else {
          if (el.statusMainPane) el.statusMainPane.classList.add("hidden");
          el.emptyState.classList.remove("hidden");
        }
      }
    }
    await refreshChats();
  });
  await listen("wa:sticker_sync", (e) => {
    if (e.payload.account_id === state.activeAccountId && !el.pickerPopover.classList.contains("hidden")) {
      renderStickerGrid();
    }
  });
  await listen("wa:business_sync", async (e) => {
    if (e.payload.account_id === state.activeAccountId) {
      await loadBusinessData();
      renderChatList();
    }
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
  await listen("app:tray-hidden", hibernateUiForTray);
  await listen("app:tray-shown", () => {
    wakeUiFromTray().catch(() => {});
  });
  await listen("app:open-teams-modal", () => {
    void openTeamsUpgradeModal();
  });
  await listen("app:teams-offline", (e) => {
    void openTeamsUpgradeModal(e.payload);
  });
  await listen("app:upload-progress", (e) => {
    const p = e.payload;
    if (!p || !p.transfer_id) return;
    const job = pendingUploads.get(p.transfer_id);
    if (!job || job.status === "error") return;
    job.phase = p.phase || job.phase;
    if (typeof p.percent === "number") job.percent = p.percent;
    if (typeof p.sent_bytes === "number") job.sentBytes = p.sent_bytes;
    if (typeof p.total_bytes === "number") job.totalBytes = p.total_bytes;
    updatePendingUploadUi(job);
  });

  await refreshAccounts();
  await loadBusinessData();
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
  if (row && row._msgObj) {
    items.push(...buildMsgMenuItems(row._msgObj, row));
  }

  if (items.length === 0) return;
  showFloatingCtxMenu(items, e.clientX, e.clientY);
});

const THEME_KEY = "zapirust:theme";
const CUSTOM_THEME_KEY = "zapirust:custom_theme";
const THEME_ORDER = ["obsidian", "rust", "cyber", "amethyst", "github-dark", "daylight"];
const DEFAULT_CUSTOM_THEME = {
  accent: "#00e699",
  bgDeep: "#080c10",
  bgSidebar: "#0e141b",
  bgPanel: "#141d26",
  bubbleOut: "#074a3c",
  bubbleIn: "#16202a",
};
const CUSTOM_THEME_CSS_KEYS = [
  "--accent", "--accent-hover", "--accent-soft",
  "--bg-deep", "--bg-sidebar", "--bg-panel", "--bg-elevated", "--bg-hover",
  "--bubble-out", "--bubble-in",
  "--border", "--border-strong", "--text", "--text-secondary", "--muted",
];

function normalizeHex(raw, fallback) {
  const s = String(raw || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  return fallback;
}

function hexToRgb(hex) {
  const clean = normalizeHex(hex, "#000000").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function hexLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function shiftHex(hex, amount) {
  const rgb = hexToRgb(hex);
  const target = amount >= 0 ? 255 : 0;
  const f = Math.min(1, Math.abs(amount));
  const mixed = rgb.map((c) => Math.max(0, Math.min(255, Math.round(c + (target - c) * f))));
  return "#" + mixed.map((v) => v.toString(16).padStart(2, "0")).join("");
}

function readCustomTheme() {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_THEME_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        accent: normalizeHex(raw.accent, DEFAULT_CUSTOM_THEME.accent),
        bgDeep: normalizeHex(raw.bgDeep || raw.bg_deep, DEFAULT_CUSTOM_THEME.bgDeep),
        bgSidebar: normalizeHex(raw.bgSidebar || raw.bg_sidebar, DEFAULT_CUSTOM_THEME.bgSidebar),
        bgPanel: normalizeHex(raw.bgPanel || raw.bg_panel, DEFAULT_CUSTOM_THEME.bgPanel),
        bubbleOut: normalizeHex(raw.bubbleOut || raw.bubble_out, DEFAULT_CUSTOM_THEME.bubbleOut),
        bubbleIn: normalizeHex(raw.bubbleIn || raw.bubble_in, DEFAULT_CUSTOM_THEME.bubbleIn),
      };
    }
  } catch {}
  return { ...DEFAULT_CUSTOM_THEME };
}

function syncCustomThemeInputs(cfg) {
  if (el.ctAccent) el.ctAccent.value = cfg.accent;
  if (el.ctBgDeep) el.ctBgDeep.value = cfg.bgDeep;
  if (el.ctBgSidebar) el.ctBgSidebar.value = cfg.bgSidebar;
  if (el.ctBgPanel) el.ctBgPanel.value = cfg.bgPanel;
  if (el.ctBubbleOut) el.ctBubbleOut.value = cfg.bubbleOut;
  if (el.ctBubbleIn) el.ctBubbleIn.value = cfg.bubbleIn;
}

function clearCustomThemeVars() {
  const root = document.documentElement;
  for (const prop of CUSTOM_THEME_CSS_KEYS) root.style.removeProperty(prop);
}

function applyCustomThemeVars(cfg) {
  const root = document.documentElement;
  const [ar, ag, ab] = hexToRgb(cfg.accent);
  const isLight = hexLuminance(cfg.bgDeep) >= 0.45;
  const vars = {
    "--accent": cfg.accent,
    "--accent-hover": shiftHex(cfg.accent, isLight ? -0.14 : 0.16),
    "--accent-soft": `rgba(${ar}, ${ag}, ${ab}, 0.16)`,
    "--bg-deep": cfg.bgDeep,
    "--bg-sidebar": cfg.bgSidebar,
    "--bg-panel": cfg.bgPanel,
    "--bg-elevated": shiftHex(cfg.bgPanel, isLight ? -0.05 : 0.08),
    "--bg-hover": shiftHex(cfg.bgSidebar, isLight ? -0.04 : 0.06),
    "--bubble-out": cfg.bubbleOut,
    "--bubble-in": cfg.bubbleIn,
    "--border": isLight ? "rgba(15, 23, 42, 0.1)" : "rgba(255, 255, 255, 0.075)",
    "--border-strong": isLight ? "rgba(15, 23, 42, 0.2)" : "rgba(255, 255, 255, 0.15)",
    "--text": isLight ? "#0f172a" : "#eef4f8",
    "--text-secondary": isLight ? "#475569" : "#94a3b8",
    "--muted": "#64748b",
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  return isLight ? "light" : "dark";
}

function normalizeThemeId(raw) {
  if (raw === "dark" || !raw) return "obsidian";
  if (raw === "light") return "daylight";
  if (raw === "custom" || THEME_ORDER.includes(raw)) return raw;
  return "obsidian";
}

function updateThemeControls(themeId) {
  const id = normalizeThemeId(themeId || document.documentElement.dataset.theme);
  if (el.themeBtn) {
    el.themeBtn.textContent = `${t("menu.cycleTheme")}: ${t("theme." + id)}`;
  }
  if (el.setThemeGrid) {
    for (const card of el.setThemeGrid.querySelectorAll(".theme-card")) {
      card.classList.toggle("active", card.dataset.themeId === id);
    }
  }
  if (el.customThemeBox) {
    el.customThemeBox.classList.toggle("hidden", id !== "custom");
  }
}

function applyTheme(theme) {
  const next = normalizeThemeId(theme);
  const root = document.documentElement;
  let tone = next === "daylight" ? "light" : "dark";
  if (next === "custom") {
    const cfg = readCustomTheme();
    syncCustomThemeInputs(cfg);
    tone = applyCustomThemeVars(cfg);
  } else {
    clearCustomThemeVars();
  }
  root.dataset.theme = next;
  root.dataset.tone = tone;
  root.style.colorScheme = tone;
  localStorage.setItem(THEME_KEY, next);
  updateThemeControls(next);
}

function cycleTheme() {
  const cur = normalizeThemeId(document.documentElement.dataset.theme);
  const idx = THEME_ORDER.indexOf(cur);
  const next = idx < 0 ? THEME_ORDER[0] : THEME_ORDER[(idx + 1) % THEME_ORDER.length];
  applyTheme(next);
}

function applyLanguage(lang) {
  const next = I18N[lang] ? lang : "en";
  currentLang = next;
  localStorage.setItem(LANG_KEY, next);
  document.documentElement.lang = next;
  if (el.setLanguage) el.setLanguage.value = next;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll("[data-i18n-placeholder]")) {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  }
  updateThemeControls();
  updateChatHeaderFlags();
  refreshStatusLabels();
  renderChatList();
}

applyTheme(localStorage.getItem(THEME_KEY) || "obsidian");
applyLanguage(currentLang);

if (el.themeBtn) el.themeBtn.addEventListener("click", cycleTheme);
if (el.setThemeToggle) el.setThemeToggle.addEventListener("click", cycleTheme);
if (el.setLanguage) {
  el.setLanguage.addEventListener("change", () => applyLanguage(el.setLanguage.value));
}
if (el.setThemeGrid) {
  el.setThemeGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".theme-card");
    if (!card || !card.dataset.themeId) return;
    applyTheme(card.dataset.themeId);
  });
}

function saveAndApplyCustomFromInputs() {
  const cfg = {
    accent: normalizeHex(el.ctAccent && el.ctAccent.value, DEFAULT_CUSTOM_THEME.accent),
    bgDeep: normalizeHex(el.ctBgDeep && el.ctBgDeep.value, DEFAULT_CUSTOM_THEME.bgDeep),
    bgSidebar: normalizeHex(el.ctBgSidebar && el.ctBgSidebar.value, DEFAULT_CUSTOM_THEME.bgSidebar),
    bgPanel: normalizeHex(el.ctBgPanel && el.ctBgPanel.value, DEFAULT_CUSTOM_THEME.bgPanel),
    bubbleOut: normalizeHex(el.ctBubbleOut && el.ctBubbleOut.value, DEFAULT_CUSTOM_THEME.bubbleOut),
    bubbleIn: normalizeHex(el.ctBubbleIn && el.ctBubbleIn.value, DEFAULT_CUSTOM_THEME.bubbleIn),
  };
  localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(cfg));
  applyTheme("custom");
}

for (const input of [el.ctAccent, el.ctBgDeep, el.ctBgSidebar, el.ctBgPanel, el.ctBubbleOut, el.ctBubbleIn]) {
  if (input) input.addEventListener("input", saveAndApplyCustomFromInputs);
}
if (el.ctResetBtn) {
  el.ctResetBtn.addEventListener("click", () => {
    localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(DEFAULT_CUSTOM_THEME));
    applyTheme("custom");
    showToast(t("theme.customReset"), "info");
  });
}
if (el.ctExportBtn) {
  el.ctExportBtn.addEventListener("click", async () => {
    const payload = JSON.stringify({ name: "ZapiRust Custom", version: 1, ...readCustomTheme() }, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      showToast(t("theme.customCopied"), "info");
    } catch {
      await showPrompt(t("settings.app.ctExport"), "JSON", payload);
    }
  });
}
if (el.ctImportBtn) {
  el.ctImportBtn.addEventListener("click", async () => {
    const raw = await showPrompt(t("settings.app.ctImport"), t("theme.importPrompt"), JSON.stringify(readCustomTheme()));
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") throw new Error("not an object");
      const cfg = {
        accent: normalizeHex(parsed.accent, DEFAULT_CUSTOM_THEME.accent),
        bgDeep: normalizeHex(parsed.bgDeep || parsed.bg_deep, DEFAULT_CUSTOM_THEME.bgDeep),
        bgSidebar: normalizeHex(parsed.bgSidebar || parsed.bg_sidebar, DEFAULT_CUSTOM_THEME.bgSidebar),
        bgPanel: normalizeHex(parsed.bgPanel || parsed.bg_panel, DEFAULT_CUSTOM_THEME.bgPanel),
        bubbleOut: normalizeHex(parsed.bubbleOut || parsed.bubble_out, DEFAULT_CUSTOM_THEME.bubbleOut),
        bubbleIn: normalizeHex(parsed.bubbleIn || parsed.bubble_in, DEFAULT_CUSTOM_THEME.bubbleIn),
      };
      localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(cfg));
      applyTheme("custom");
      showToast(t("theme.customImported"), "info");
    } catch {
      showToast(t("theme.customBadJson"), "error");
    }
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
    closeToolbarMenus();
    hideComposerSuggest();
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
    if (!el.ptvModal.classList.contains("hidden")) {
      closePtvModal();
      return;
    }
    if (!el.pickerPopover.classList.contains("hidden")) {
      releaseMediaElements(el.gifGrid);
      el.pickerPopover.classList.add("hidden");
      return;
    }
    for (const m of [el.teamsModal, el.businessModal, el.communitiesModal, el.lightboxModal, el.channelsModal, el.labelsModal, el.quickRepliesModal, el.shortcutsModal, el.infoModal, el.forwardModal, el.starredModal, el.postStatusModal, el.settingsModal, el.newChatModal, el.locModal, el.pollModal, el.addAccountModal, el.contactsModal]) {
      if (m && !m.classList.contains("hidden")) {
        if (m === el.lightboxModal) {
          releaseMediaElements(el.lbStage);
          el.lbStage.innerHTML = "";
        }
        m.classList.add("hidden");
        return;
      }
    }
    if (el.inchatFindBar && !el.inchatFindBar.classList.contains("hidden")) {
      closeInChatFind();
      return;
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

  if ((e.ctrlKey || e.metaKey) && e.key === "/") {
    e.preventDefault();
    if (el.shortcutsModal) el.shortcutsModal.classList.toggle("hidden");
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && state.activeJid) {
    e.preventDefault();
    openInChatFind();
    return;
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

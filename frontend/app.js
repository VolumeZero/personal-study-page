const LEGACY_STORAGE_KEY = "fieldnotes-workspace-v1";
const LEGACY_DEFAULT_CLASS_ID = "ict-networking";
const THEME_STORAGE_KEY = "fieldnotes-theme";
const PAUSED_QUIZZES_STORAGE_KEY = "fieldnotes-paused-quizzes";
const QUIZ_DRAFTS_STORAGE_KEY = "fieldnotes-quiz-drafts";
const CLASS_COLORS = ["#85e0c1", "#a7c8ff", "#f1c987", "#ff9a94", "#c0a2f5", "#9ed5db"];
const THEME_PALETTES = [
  { id: "network", name: "Network", description: "Mint accents on deep navy." },
  { id: "ocean", name: "Ocean", description: "Cool blue accents and midnight blue surfaces." },
  { id: "forest", name: "Forest", description: "Soft green accents and deep evergreen surfaces." },
  { id: "violet", name: "Violet", description: "Lavender accents and dark plum surfaces." },
  { id: "amber", name: "Amber", description: "Warm gold accents and charcoal brown surfaces." },
  { id: "arctic", name: "Arctic", description: "Glacier blue accents on crisp midnight tones." },
  { id: "cobalt", name: "Cobalt", description: "Bright electric blue on deep blue-gray." },
  { id: "crimson", name: "Crimson", description: "Clear red accents on dark burgundy." },
  { id: "cyberpunk", name: "Cyberpunk", description: "Neon pink highlights on dark violet." },
  { id: "ember", name: "Ember", description: "Burnished orange on warm charcoal." },
  { id: "lavender", name: "Lavender", description: "Soft lilac accents on dusky indigo." },
  { id: "monochrome", name: "Monochrome", description: "Quiet silver accents and neutral graphite." },
  { id: "rose", name: "Rose", description: "Blush pink accents on deep rosewood." },
  { id: "solarized", name: "Solarized", description: "Golden highlights over blue-green slate." },
  { id: "terminal", name: "Terminal", description: "Bright phosphor green on near-black forest." }
];
const DASHBOARD_WIDGETS = [
  { id: "featuredQuiz", title: "Featured quiz", description: "A daily pick from your quiz library." },
  { id: "overviewStats", title: "Study overview", description: "Course and assignment counts." },
  { id: "weeklySchedule", title: "Weekly calendar", description: "Events and assignment due dates for this week." },
  { id: "upcomingAssignments", title: "Upcoming assignments", description: "Your next open assignments." },
  { id: "classes", title: "My courses", description: "A quick view of your courses." },
  { id: "pinnedNotes", title: "Pinned notes", description: "Shortcuts to notes you use often." },
  { id: "quickActions", title: "Quick actions", description: "Shortcuts to the main study tools." }
];
const DEFAULT_DASHBOARD_LAYOUT = {
  order: DASHBOARD_WIDGETS.map((widget) => widget.id),
  hidden: [],
  wide: ["weeklySchedule"]
};
const MAX_PINNED_NOTES = 20;
const MAX_PINNED_NOTE_FOLDERS = 20;
const MAX_NOTE_IMPORT_FILE_SIZE = 2 * 1024 * 1024;
const MAX_NOTE_IMPORT_REQUEST_SIZE = 2 * 1024 * 1024;
const app = document.querySelector("#app");
const toast = document.querySelector("#toast");
const titles = { dashboard: "Overview", classes: "My courses", assignments: "Assignments", calendar: "Calendar", quizzes: "Quiz lab", notes: "Notes", documents: "Documents", converter: "File converter", "subnet-calculator": "IPv4", "ipv6-calculator": "IPv6 calculator", settings: "Settings", account: "Account", "quiz-run": "Quiz lab", "quiz-results": "Quiz results" };
const MAX_DOCX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_IMAGE_PDF_FILE_COUNT = 20;
const MAX_IMAGE_PDF_FILE_SIZE = 20 * 1024 * 1024;
const MAX_IMAGE_PDF_TOTAL_SIZE = 100 * 1024 * 1024;
const IMAGE_PDF_EXTENSIONS = new Set([".bmp", ".gif", ".jpeg", ".jpg", ".png", ".tif", ".tiff", ".webp"]);
let selectedImageFiles = [];
let page = "dashboard";
let classArchiveView = "active";
let activeTheme = "network";
let workspace = {
  classes: [],
  assignments: [],
  quizzes: [],
  quizClasses: {},
  bestQuizResults: {},
  quizDrafts: [],
  pausedQuizRuns: {},
  dashboardLayout: {
    order: [...DEFAULT_DASHBOARD_LAYOUT.order],
    hidden: [],
    wide: [...DEFAULT_DASHBOARD_LAYOUT.wide]
  },
  pinnedNotes: [],
  pinnedNoteFolders: [],
  theme: "network",
  mobileNavSide: "right",
  browserStorageMigrated: false
};
let calendarDate = new Date();
let calendarEvents = [];
let calendarRequestId = 0;
let quizLibrary = [];
let quizClassFilter = "all";
let quizArchiveView = "active";
let collapsedQuizClassGroups = new Set();
let activeQuiz = null;
let activeQuizOptionOrders = [];
let viewingBestResult = false;
let quizReviewMode = false;
let editingQuizId = "";
let editingQuizDraftId = "";
let quizIndex = 0;
let quizAnswers = [];
let quizProgressSaveTimer = null;
let quizProgressSaveQueue = Promise.resolve();
let quizStudyTab = "notes";
let quizStudyQuery = "";
let quizStudySearchTimer = null;
let quizStudySearchRequestId = 0;
let quizStudyBrowseRequestId = 0;
let quizStudyViewRequestId = 0;
let quizStudySearchResults = { notes: [], documents: [] };
let quizStudyDirectoryResults = { notes: [], documents: [] };
let quizStudyFolders = { notes: "", documents: "" };
let quizStudySearchError = "";
let quizStudyViewer = null;
let quizStudyReference = null;
let quizStudyScrollPositions = new Map();
let notesIndex = { folders: [], files: [] };
let currentNoteFolder = "";
let activeNotePath = "";
let activeNoteContent = "";
let noteEditor = null;
let noteImageUploadPromise = Promise.resolve();
let noteBrowserVisible = true;
let noteIsDirty = false;
let noteMissingOnDisk = false;
let noteDragDepth = 0;
let noteSaveTimer;
let noteSavePromise = null;
let noteSearchQuery = "";
let noteSearchResults = [];
let noteSearchError = "";
let noteSearchLoading = false;
let noteSearchTimer;
let noteSearchRequestId = 0;
let documentFolder = "";
let documentIndex = { folders: [], files: [], storage: {}, collabora: { enabled: false } };
let activeDocumentPath = "";
let activeDocumentMode = "";
let activeDocumentContent = "";
let collaboraOpenError = "";
let documentOpenTimer = null;
let lastFileBrowserRefresh = 0;
let pendingDocumentOpenPath = "";
let documentViewer = null;
let documentBrowserVisible = true;
let documentDragDepth = 0;
let dashboardWeekRequestId = 0;
let toastTimer;
let dashboardLayoutSaveQueue = Promise.resolve();
let workspaceSaveConflict = false;

function isValidDashboardLayout(layout) {
  const widgetIds = DASHBOARD_WIDGETS.map((widget) => widget.id);
  const validIds = (items) => Array.isArray(items)
    && items.every((id) => typeof id === "string" && widgetIds.includes(id))
    && new Set(items).size === items.length;
  return layout
    && typeof layout === "object"
    && validIds(layout.order)
    && layout.order.length === widgetIds.length
    && widgetIds.every((id) => layout.order.includes(id))
    && validIds(layout.hidden)
    && validIds(layout.wide);
}

function cloneDashboardLayout(layout = DEFAULT_DASHBOARD_LAYOUT) {
  return { order: [...layout.order], hidden: [...layout.hidden], wide: [...layout.wide] };
}

function classColor(item, index = 0) {
  return /^#[0-9a-f]{6}$/i.test(item?.color ?? "")
    ? item.color
    : CLASS_COLORS[index % CLASS_COLORS.length];
}

function normalizeClassColors() {
  workspace.classes = workspace.classes.map((item, index) => ({
    ...item,
    color: classColor(item, index)
  }));
}

function classNotesFolderName(name) {
  return name.replace(/[\\/\x00-\x1f]+/g, " - ").replace(/\s+/g, " ").trim();
}

function classForNotesFolder(folder) {
  if (folder.includes("/")) return null;
  const folderName = folder.toLowerCase();
  return workspace.classes.find((item) => (
    (item.notesFolder ?? classNotesFolderName(item.name)).toLowerCase() === folderName
  )) ?? null;
}

function activeClasses() {
  return workspace.classes.filter((item) => !item.archived);
}

function archivedClasses() {
  return workspace.classes.filter((item) => item.archived);
}

function formatBytes(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const precision = unitIndex === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(precision)} ${units[unitIndex]}`;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m`;
  return `${seconds}s`;
}

async function loadServerStatus() {
  const card = document.querySelector(".server-status-card");
  try {
    const response = await fetch("/api/server-status");
    if (!response.ok) throw new Error(`Server status request failed with status ${response.status}.`);
    const status = await response.json();
    const values = [status.uptimeSeconds, status.diskTotalBytes, status.diskUsedBytes, status.diskFreeBytes, status.databaseBytes];
    if (!values.every((value) => Number.isFinite(value) && value >= 0) || status.diskTotalBytes === 0) {
      throw new Error("The server returned invalid system status data.");
    }

    const diskPercent = Math.min(100, Math.round(status.diskUsedBytes / status.diskTotalBytes * 100));
    const diskMeter = document.querySelector("#server-disk-meter");
    document.querySelector("#server-status-label").textContent = "Server online";
    document.querySelector("#server-uptime").textContent = `Up ${formatUptime(Math.floor(status.uptimeSeconds))}`;
    document.querySelector("#server-disk-percent").textContent = `${diskPercent}%`;
    document.querySelector("#server-disk-used").textContent = `${formatBytes(status.diskUsedBytes)} used`;
    document.querySelector("#server-disk-free").textContent = `${formatBytes(status.diskFreeBytes)} free`;
    document.querySelector("#server-database-size").textContent = formatBytes(status.databaseBytes);
    document.querySelector("#sidebar-app-version").textContent = `v${status.version.replace(/^v/i, "")}`;
    document.querySelector("#server-disk-fill").style.width = `${diskPercent}%`;
    diskMeter.setAttribute("aria-valuenow", String(diskPercent));
    diskMeter.setAttribute("aria-valuetext", `${diskPercent}% used`);
    card.classList.remove("is-unavailable");
    void checkLatestReleaseForSidebar(status.version);
  } catch (error) {
    console.error("Could not load server status.", error);
    document.querySelector("#server-status-label").textContent = "Status unavailable";
    document.querySelector("#server-uptime").textContent = "Unavailable";
    document.querySelector("#server-disk-percent").textContent = "--";
    document.querySelector("#server-disk-used").textContent = "Storage unavailable";
    document.querySelector("#server-disk-free").textContent = "";
    document.querySelector("#server-database-size").textContent = "--";
    document.querySelector("#sidebar-app-version").textContent = "Version unavailable";
    document.querySelector("#server-disk-fill").style.width = "0";
    const diskMeter = document.querySelector("#server-disk-meter");
    diskMeter.setAttribute("aria-valuenow", "0");
    diskMeter.setAttribute("aria-valuetext", "Unavailable");
    card.classList.add("is-unavailable");
  }
}
document.documentElement.dataset.theme = activeTheme;

async function readServerWorkspace() {
  const response = await fetch("/api/state");
  if (!response.ok) throw new Error(`Workspace request failed with status ${response.status}.`);
  const data = await response.json();
  if (!data || !Array.isArray(data.classes) || !Array.isArray(data.assignments) || !Array.isArray(data.quizzes)) {
    throw new Error("The server returned workspace data in an unexpected format.");
  }
  data.revision ??= 1;
  if (!Number.isInteger(data.revision) || data.revision < 1) {
    throw new Error("The server returned an invalid workspace revision.");
  }
  data.classes = data.classes.map((item) => {
    if (!item || typeof item !== "object" || typeof item.name !== "string") {
      throw new Error("The server returned an invalid course.");
    }
    if (item.archived == null) item.archived = false;
    if (typeof item.archived !== "boolean") throw new Error("The server returned an invalid course archive status.");
    if (item.notesFolder == null) item.notesFolder = classNotesFolderName(item.name);
    if (typeof item.notesFolder !== "string") throw new Error("The server returned an invalid course notes folder.");
    return item;
  });
  if (data.quizClasses == null) data.quizClasses = {};
  if (typeof data.quizClasses !== "object" || Array.isArray(data.quizClasses)) {
    throw new Error("The server returned quiz course assignments in an unexpected format.");
  }
  data.bestQuizResults ??= {};
  if (typeof data.bestQuizResults !== "object" || Array.isArray(data.bestQuizResults)) {
    throw new Error("The server returned saved quiz results in an unexpected format.");
  }
  data.quizDrafts ??= [];
  if (!Array.isArray(data.quizDrafts)) throw new Error("The server returned quiz drafts in an unexpected format.");
  data.pausedQuizRuns ??= {};
  if (typeof data.pausedQuizRuns !== "object" || Array.isArray(data.pausedQuizRuns)) {
    throw new Error("The server returned paused quiz progress in an unexpected format.");
  }
  data.theme ??= "network";
  if (!THEME_PALETTES.some((theme) => theme.id === data.theme)) {
    throw new Error("The server returned an unavailable theme.");
  }
  data.mobileNavSide ??= "right";
  if (!["left", "right"].includes(data.mobileNavSide)) {
    throw new Error("The server returned an invalid mobile navigation position.");
  }
  data.dashboardLayout ??= cloneDashboardLayout();
  if (!isValidDashboardLayout(data.dashboardLayout)) {
    throw new Error("The server returned an invalid dashboard layout.");
  }
  data.pinnedNotes ??= [];
  if (!Array.isArray(data.pinnedNotes) || !data.pinnedNotes.every((path) => typeof path === "string")) {
    throw new Error("The server returned invalid pinned notes.");
  }
  data.pinnedNoteFolders ??= [];
  if (!Array.isArray(data.pinnedNoteFolders) || !data.pinnedNoteFolders.every((path) => typeof path === "string")) {
    throw new Error("The server returned invalid pinned note folders.");
  }
  data.browserStorageMigrated ??= false;
  if (typeof data.browserStorageMigrated !== "boolean") {
    throw new Error("The server returned an invalid browser storage migration status.");
  }
  return data;
}

function readLegacyWorkspace() {
  try {
    const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!saved) return null;
    const data = JSON.parse(saved);
    if (data && Array.isArray(data.classes) && Array.isArray(data.assignments) && Array.isArray(data.quizzes)) {
      data.quizClasses ??= {};
      data.bestQuizResults ??= {};
      data.quizDrafts ??= [];
      data.pausedQuizRuns ??= {};
      data.pinnedNoteFolders ??= [];
      data.theme ??= "network";
      data.classes = data.classes.filter((item) => item?.id !== LEGACY_DEFAULT_CLASS_ID);
      data.assignments = data.assignments.filter((item) => item?.classId !== LEGACY_DEFAULT_CLASS_ID);
      for (const [quizId, classId] of Object.entries(data.quizClasses)) {
        if (classId === LEGACY_DEFAULT_CLASS_ID) delete data.quizClasses[quizId];
      }
      data.mobileNavSide ??= "right";
      return data;
    }
    throw new Error("Saved browser workspace has an unexpected format.");
  } catch (error) {
    console.error("Could not read the previous browser workspace for migration.", error);
    showToast("Previous browser data could not be migrated. Starting with an empty workspace.");
    return null;
  }
}

async function loadWorkspace() {
  const savedWorkspace = await readServerWorkspace();
  const serverIsEmpty = savedWorkspace.classes.length === 0
    && savedWorkspace.assignments.length === 0
    && savedWorkspace.quizzes.length === 0
    && Object.keys(savedWorkspace.quizClasses).length === 0;

  if (serverIsEmpty) {
    workspace = {
      ...savedWorkspace,
      ...(readLegacyWorkspace() ?? {
      classes: [],
      assignments: [],
      quizzes: [],
      quizClasses: {},
      bestQuizResults: {}
      })
    };
  } else {
    workspace = savedWorkspace;
  }
  workspace.quizDrafts ??= [];
  workspace.pausedQuizRuns ??= {};
  workspace.theme ??= "network";
  workspace.mobileNavSide ??= "right";
  if (!isValidDashboardLayout(workspace.dashboardLayout)) {
    workspace.dashboardLayout = cloneDashboardLayout();
  }
  if (!Array.isArray(workspace.pinnedNotes) || !workspace.pinnedNotes.every((path) => typeof path === "string")) {
    workspace.pinnedNotes = [];
  }
  if (!Array.isArray(workspace.pinnedNoteFolders) || !workspace.pinnedNoteFolders.every((path) => typeof path === "string")) {
    workspace.pinnedNoteFolders = [];
  }
  workspace.browserStorageMigrated = savedWorkspace.browserStorageMigrated;
  normalizeClassColors();

  if (!savedWorkspace.browserStorageMigrated) migrateBrowserStorage();
  applyTheme(workspace.theme);
  applyMobileNavSide(workspace.mobileNavSide);
  if (serverIsEmpty || !savedWorkspace.browserStorageMigrated) {
    workspace.browserStorageMigrated = true;
    if (!await saveWorkspace()) throw new Error("The initial workspace data could not be saved to the server.");
    clearMigratedBrowserStorage();
  }
}

function readBrowserStorageJson(key, label) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : null;
  } catch (error) {
    console.warn(`Could not read the previous browser ${label} for migration.`, error);
    return null;
  }
}

function migrateBrowserStorage() {
  try {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if (workspace.theme === "network" && THEME_PALETTES.some((theme) => theme.id === savedTheme)) {
      workspace.theme = savedTheme;
    }
  } catch (error) {
    console.warn("Could not read the previous browser theme for migration.", error);
  }

  const savedDrafts = readBrowserStorageJson(QUIZ_DRAFTS_STORAGE_KEY, "quiz drafts");
  if (Array.isArray(savedDrafts)) {
    const existingIds = new Set([
      ...workspace.quizDrafts.map((draft) => draft.id),
      ...workspace.quizzes.map((quiz) => quiz.id)
    ]);
    const migratedDrafts = savedDrafts.filter((draft) => {
      if (!draft || typeof draft.id !== "string" || !Array.isArray(draft.questions) || existingIds.has(draft.id)) {
        return false;
      }
      existingIds.add(draft.id);
      return true;
    });
    workspace.quizDrafts.push(...migratedDrafts);
  } else if (savedDrafts !== null) {
    console.warn("Previous browser quiz drafts had an unexpected format and were not migrated.");
  }

  const savedRuns = readBrowserStorageJson(PAUSED_QUIZZES_STORAGE_KEY, "paused quiz progress");
  if (savedRuns && typeof savedRuns === "object" && !Array.isArray(savedRuns)) {
    for (const [quizId, progress] of Object.entries(savedRuns)) {
      if (workspace.pausedQuizRuns[quizId]) continue;
      const quiz = workspace.quizzes.find((item) => item.id === quizId);
      if (
        quiz
        && progress
        && progress.fingerprint === quizFingerprint(quiz)
        && Number.isInteger(progress.index)
        && progress.index >= 0
        && progress.index < quiz.questions.length
        && Array.isArray(progress.answers)
        && progress.answers.length === quiz.questions.length
        && progress.answers.every((answer) => answer && typeof answer.value === "string")
      ) {
        workspace.pausedQuizRuns[quizId] = progress;
      }
    }
  } else if (savedRuns !== null) {
    console.warn("Previous browser quiz progress had an unexpected format and was not migrated.");
  }
}

function clearMigratedBrowserStorage() {
  for (const key of [LEGACY_STORAGE_KEY, THEME_STORAGE_KEY, PAUSED_QUIZZES_STORAGE_KEY, QUIZ_DRAFTS_STORAGE_KEY]) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.warn("Previous browser data could not be cleared after migration.", error);
    }
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function saveWorkspace() {
  workspaceSaveConflict = false;
  try {
    const response = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(workspace)
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 409) {
        workspaceSaveConflict = true;
        const conflictError = new Error(data.error || "The workspace changed in another tab or device.");
        conflictError.status = 409;
        throw conflictError;
      }
      throw new Error(data.error || `Workspace save failed with status ${response.status}.`);
    }
    if (Number.isInteger(data.revision) && data.revision >= 1) {
      workspace.revision = data.revision;
    }
    return true;
  } catch (error) {
    console.error("Could not save workspace data to the server.", error);
    if (error.status !== 409) {
      showErrorToast(error.message || "Your changes could not be saved to the server. Check your connection and try again.");
    }
    return false;
  }
}

async function persistWorkspace() {
  if (await saveWorkspace()) return true;
  try {
    workspace = await readServerWorkspace();
    quizLibrary = workspace.quizzes.filter(validateQuiz);
    render();
    if (workspaceSaveConflict) {
      showToast("Workspace changed in another tab or device. The latest state is loaded; try the action again.");
    }
  } catch (error) {
    console.error("Could not reload the server workspace after a failed save.", error);
    showToast("The server workspace could not be reloaded. Refresh the page when the server is available.");
  }
  return false;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function isValidQuizImagePath(value) {
  if (typeof value !== "string") return false;
  const normalized = value.replace(/\\/g, "/").trim().replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) return false;
  if (normalized.startsWith("http://") || normalized.startsWith("https://")) return false;
  return normalized.split("/").every((part) => part && part !== "." && part !== "..");
}

function quizImageUrl(quizId, imagePath) {
  return `/api/quizzes/images?quizId=${encodeURIComponent(quizId)}&name=${encodeURIComponent(imagePath)}`;
}

function renderQuizQuestionImage(quiz, question) {
  if (!question?.image || !isValidQuizImagePath(question.image) || !quiz?.id) return "";
  const alt = question.imageAlt || "";
  return `<figure class="quiz-question-image"><img src="${quizImageUrl(quiz.id, question.image)}" alt="${escapeHtml(alt)}" loading="lazy">${question.imageAlt ? `<figcaption>${escapeHtml(question.imageAlt)}</figcaption>` : ""}</figure>`;
}

function showToast(message, type = null) {
  toast.textContent = message;
  const inferredError = type == null && /^(could|cannot|can't|unable|missing|invalid|failed|failure|check|enter|choose|add|save or|that .*(could|cannot)|the .*failed|some .*invalid|reconnect|no )\b/i.test(String(message).trim());
  const isError = type === "error" || inferredError;
  toast.classList.toggle("is-error", isError);
  toast.setAttribute("role", isError ? "alert" : "status");
  const openDialog = document.querySelector("dialog[open]");
  if (openDialog && !openDialog.contains(toast)) {
    openDialog.append(toast);
  } else if (!openDialog && toast.closest("dialog")) {
    document.body.append(toast);
  }
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3800);
}

function showErrorToast(message) {
  showToast(message, "error");
}

function formatDueDate(date) {
  if (!date) return "No due date";
  const due = new Date(`${date}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((due - today) / 86400000);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "1 day overdue";
  return due.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function className(id) {
  return workspace.classes.find((item) => item.id === id)?.name ?? "Course removed";
}

function sortedAssignments() {
  return [...workspace.assignments].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
}

async function setPage(nextPage, openNotePath = "", saveQuizProgress = true) {
  if (page === "notes" && nextPage !== "notes" && !await saveNoteBeforeChange()) return;
  if (page === "quiz-run" && nextPage !== "quiz-run") {
    if (saveQuizProgress && nextPage !== "quiz-results" && !await saveActiveQuizProgress()) return;
    closeQuizStudyPanel();
    resetQuizStudyState();
  }
  if (page === "documents" && nextPage !== "documents") cancelPendingDocumentOpen();
  if (page === "notes" && nextPage !== "notes" && noteEditor) {
    noteEditor.destroy();
    noteEditor = null;
  }
  if (page === "documents" && nextPage !== "documents" && documentViewer) {
    documentViewer.destroy();
    documentViewer = null;
  }
  closeMobileNav();
  page = nextPage;
  if (page === "subnet-calculator" || page === "ipv6-calculator" || page === "converter") document.querySelector(".nav-group")?.setAttribute("open", "");
  app.classList.toggle("notes-page-wide", page === "notes");
  app.classList.toggle("documents-page-wide", page === "documents");
  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === (page === "quiz-run" || page === "quiz-results" ? "quizzes" : page));
  });
  document.querySelector("#page-label").textContent = titles[page] ?? "Overview";
  if (page === "notes" && openNotePath) await renderNotes(openNotePath);
  else render();
}

function render() {
  app.classList.toggle("notes-page-wide", page === "notes");
  app.classList.toggle("documents-page-wide", page === "documents");
  if (page === "dashboard") renderDashboard();
  else if (page === "classes") renderClasses();
  else if (page === "assignments") renderAssignments();
  else if (page === "calendar") void renderCalendar();
  else if (page === "quizzes") renderQuizzes();
  else if (page === "notes") void renderNotes();
  else if (page === "documents") void renderDocuments();
  else if (page === "converter") renderFileConverter();
  else if (page === "subnet-calculator") renderSubnetCalculator();
  else if (page === "ipv6-calculator") renderIpv6Calculator();
  else if (page === "settings") renderSettings();
  else if (page === "account") renderAccount();
  else if (page === "quiz-run") renderQuizQuestion();
  else if (page === "quiz-results") renderQuizResults();
}

function joinDocumentPath(folder, name) {
  return folder ? `${folder}/${name}` : name;
}

function documentName(path) {
  return path.split("/").pop() || path;
}

function cancelPendingDocumentOpen() {
  if (documentOpenTimer !== null) clearTimeout(documentOpenTimer);
  documentOpenTimer = null;
  pendingDocumentOpenPath = "";
}

async function renderDocuments() {
  const requestId = (renderDocuments.requestId ?? 0) + 1;
  renderDocuments.requestId = requestId;
  app.innerHTML = `<div class="loading-state">Loading your documents…</div>`;
  try {
    const response = await fetch(`/api/documents?path=${encodeURIComponent(documentFolder)}`);
    const data = await response.json();
    if (response.status === 404 && documentFolder) {
      const missingFolder = documentFolder;
      documentFolder = documentFolder.includes("/")
        ? documentFolder.slice(0, documentFolder.lastIndexOf("/"))
        : "";
      if (activeDocumentPath.startsWith(`${missingFolder}/`)) {
        activeDocumentPath = "";
        activeDocumentMode = "";
        activeDocumentContent = "";
      }
      showToast("The current folder was removed outside Fieldnotes. Showing its nearest available parent.");
      await renderDocuments();
      return;
    }
    if (!response.ok) throw new Error(data.error || `Document request failed with status ${response.status}.`);
    if (requestId !== renderDocuments.requestId || page !== "documents") return;
    if (!data || !Array.isArray(data.folders) || !Array.isArray(data.files)) {
      throw new Error("The server returned documents in an unexpected format.");
    }
    documentIndex = data;
    if (activeDocumentPath && !data.files.some((file) => file.path === activeDocumentPath)) {
      activeDocumentPath = "";
      activeDocumentMode = "";
      activeDocumentContent = "";
      if (documentViewer) {
        documentViewer.destroy();
        documentViewer = null;
      }
      showToast("The open document was removed or moved outside Fieldnotes. The file browser has been refreshed.");
    }
    renderDocumentsWorkspace();
    if (activeDocumentPath) await openDocument(activeDocumentPath);
  } catch (error) {
    if (requestId !== renderDocuments.requestId || page !== "documents") return;
    console.error("Could not load stored documents.", error);
    app.innerHTML = `<section class="section-card"><div class="section-heading"><div><h2>Documents are unavailable</h2><p>${escapeHtml(error.message)}</p></div></div><div class="assignment-list"><button class="button button-primary" type="button" data-retry-documents>Try again</button></div></section>`;
  }
}

async function refreshDocumentBrowser(showSuccess = false) {
  try {
    const response = await fetch(`/api/documents?path=${encodeURIComponent(documentFolder)}`);
    const data = await response.json();
    if (response.status === 404 && documentFolder) {
      const missingFolder = documentFolder;
      documentFolder = documentFolder.includes("/")
        ? documentFolder.slice(0, documentFolder.lastIndexOf("/"))
        : "";
      if (activeDocumentPath.startsWith(`${missingFolder}/`)) {
        activeDocumentPath = "";
        activeDocumentMode = "";
        activeDocumentContent = "";
      }
      await refreshDocumentBrowser();
      showToast("The current folder was removed outside Fieldnotes. Showing its nearest available parent.");
      return;
    }
    if (!response.ok) throw new Error(data.error || `Document request failed with status ${response.status}.`);
    if (!data || !Array.isArray(data.folders) || !Array.isArray(data.files)) {
      throw new Error("The server returned documents in an unexpected format.");
    }
    documentIndex = data;
    if (activeDocumentPath && !data.files.some((file) => file.path === activeDocumentPath)) {
      activeDocumentPath = "";
      activeDocumentMode = "";
      activeDocumentContent = "";
      if (documentViewer) {
        documentViewer.destroy();
        documentViewer = null;
      }
      renderDocumentsWorkspace();
      showToast("The open document was removed or moved outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    const list = app.querySelector("#documents-list");
    if (list) list.innerHTML = renderDocumentRows();
    const storage = app.querySelector(".document-storage-summary");
    if (storage) {
      storage.innerHTML = `<strong>${formatBytes(data.storage?.directoryBytes || 0)} stored</strong><span>${formatBytes(data.storage?.diskFreeBytes || 0)} free on volume</span>`;
    }
    if (showSuccess) showToast("Documents refreshed.");
  } catch (error) {
    console.error("Could not refresh the document file browser.", error);
    showToast(`Could not refresh documents: ${error.message}`);
  }
}

function renderDocumentBreadcrumbs() {
  if (!documentFolder) return `<span class="notes-breadcrumb-current" aria-current="page">All documents</span>`;
  const crumbs = documentFolder.split("/").map((segment, index, segments) => {
    const path = segments.slice(0, index + 1).join("/");
    const crumb = index === segments.length - 1
      ? `<span class="notes-breadcrumb-current" aria-current="page">${escapeHtml(segment)}</span>`
      : `<button class="notes-breadcrumb" type="button" data-open-document-folder="${escapeHtml(path)}">${escapeHtml(segment)}</button>`;
    return `<span class="notes-breadcrumb-separator" aria-hidden="true">/</span>${crumb}`;
  }).join("");
  return `<button class="notes-breadcrumb" type="button" data-open-document-folder="">All documents</button>${crumbs}`;
}

function collaboraIsAvailable() {
  return window.location.protocol === "https:" && documentIndex.collabora?.enabled === true;
}

function collaboraUnavailableMessage() {
  if (window.location.protocol !== "https:") {
    return "Open Fieldnotes over HTTPS to use Collabora. The Collabora server URL and WOPI base URL must also use HTTPS.";
  }
  return documentIndex.collabora?.message || "Collabora editing is not configured.";
}

function renderDocumentRows() {
  const linkedNotes = !documentFolder ? `
    <div class="note-browser-item">
      <button class="note-list-item note-folder-item" type="button" data-open-linked-notes title="Open and edit notes in the Notes workspace">
        <span aria-hidden="true">✎</span><span class="note-list-copy"><strong>Notes</strong><small>Linked notes folder</small></span><span class="note-item-arrow">›</span>
      </button>
    </div>` : "";
  const folders = documentIndex.folders.map((folder) => {
    const classFolder = classForNotesFolder(folder.path);
    const classFolderClass = classFolder ? " class-note-folder" : "";
    const classFolderStyle = classFolder ? ` style="--course-color:${classColor(classFolder)}"` : "";
    return `<div class="note-browser-item">
      <button class="note-list-item note-folder-item${classFolderClass}"${classFolderStyle} type="button" data-open-document-folder="${escapeHtml(folder.path)}">
        <span class="note-folder-icon" aria-hidden="true">▰</span><span class="note-list-copy"><strong>${escapeHtml(folder.name)}</strong><small>${formatBytes(folder.size)} · folder</small></span><span class="note-item-arrow">›</span>
      </button>
      ${renderFileContextMenu(`Actions for ${folder.name}`, [
        { label: "Delete folder", attrs: `data-delete-document-folder="${escapeHtml(folder.path)}"`, danger: true }
      ])}
    </div>`;
  }).join("");
  const files = documentIndex.files.map((file) => `
    <div class="note-browser-item">
      <button class="note-list-item ${activeDocumentPath === file.path ? "selected" : ""}" type="button" data-open-document="${escapeHtml(file.path)}">
        <span class="note-file-icon" aria-hidden="true">${file.preview === "pdf" ? "▧" : file.preview === "markdown" ? "M↓" : "▤"}</span>
        <span class="note-list-copy"><strong>${escapeHtml(file.name)}</strong><small>${formatBytes(file.size)} · ${new Date(file.modified * 1000).toLocaleDateString()}</small></span>
      </button>
      ${renderFileContextMenu(`Actions for ${file.name}`, [
        { label: "Download", href: `/api/documents/download?path=${encodeURIComponent(file.path)}`, download: true },
        { label: "Move", attrs: `data-move-document="${escapeHtml(file.path)}"` },
        { label: "Delete", attrs: `data-delete-document="${escapeHtml(file.path)}"`, danger: true }
      ])}
    </div>`).join("");
  return `${linkedNotes}${folders}${files || (!linkedNotes && !folders ? `<p class="note-list-empty">This folder is empty. Upload a file or create a folder to get started.</p>` : "")}`;
}

function renderDocumentPreview() {
  if (!activeDocumentPath) {
    return `<div class="note-editor-empty">
      <button class="notes-show-files" type="button" data-toggle-document-browser aria-controls="documents-browser" aria-expanded="${documentBrowserVisible}">☰ Show files</button>
      <span aria-hidden="true">▧</span><h2>Choose a document</h2><p>PDFs and Markdown files preview here. Choose a document to see the available options.</p></div>`;
  }
  const title = documentName(activeDocumentPath);
  const file = documentIndex.files.find((item) => item.path === activeDocumentPath);
  const canEdit = Boolean(file?.canEdit);
  const canUseCollabora = collaboraIsAvailable();
  const collaboraMessage = collaboraUnavailableMessage();
  let content = `<div class="documents-preview-message"><p>This file type can be stored and downloaded, but does not have an in-app preview.</p></div>`;
  if (activeDocumentMode === "markdown") {
    content = `<div class="notes-editor-content"><div id="document-markdown-preview" class="note-wysiwyg" aria-label="Markdown document preview"></div></div>`;
  } else if (activeDocumentMode === "pdf") {
    content = `<iframe class="document-preview-frame" title="PDF preview: ${escapeHtml(title)}" src="/api/documents/content?path=${encodeURIComponent(activeDocumentPath)}"></iframe>`;
  } else if (activeDocumentMode === "office") {
    content = canUseCollabora
      ? `<div class="documents-preview-message"><div class="collabora-document-notice is-ready">
          <span aria-hidden="true">▤</span><h2>Ready to edit</h2>
          <p>Open this document in Collabora Online.</p>
        </div></div>`
      : `<div class="documents-preview-message"><div class="collabora-document-notice is-warning" role="status">
          <span aria-hidden="true">⚙</span><h2>Collabora isn’t ready</h2>
          <p>${escapeHtml(collaboraMessage)}</p>
          <p>${window.location.protocol === "https:" ? "Update the Collabora connection settings to edit this document online." : "Open Fieldnotes through its HTTPS address, then open this document again."}</p>
          ${window.location.protocol === "https:" ? `<button class="button button-primary button-small" type="button" data-view="settings">Open Collabora settings</button>` : ""}
        </div></div>`;
  } else if (activeDocumentMode === "collabora") {
    content = `<iframe class="document-preview-frame collabora-preview-frame" name="collabora-editor-frame" title="Editing ${escapeHtml(title)} in Collabora Online" referrerpolicy="no-referrer" allow="clipboard-read; clipboard-write; fullscreen"></iframe>`;
  } else if (activeDocumentMode === "collabora-error") {
    content = `<div class="documents-preview-message"><div class="collabora-document-notice is-error" role="alert">
        <span aria-hidden="true">⚠</span><h2>Couldn’t open this document in Collabora</h2>
        <p>${escapeHtml(collaboraOpenError || "The Collabora server could not be reached.")}</p>
        <p>This launch did not open the editor. Check the connection settings, test the Collabora connection, or retry.</p>
        <button class="button button-primary button-small" type="button" data-view="settings">Open Collabora settings</button>
      </div></div>`;
  }
  return `<div class="documents-preview-toolbar">
      <div class="notes-current-title"><span>${escapeHtml(activeDocumentPath.includes("/") ? activeDocumentPath.slice(0, activeDocumentPath.lastIndexOf("/")) : "Documents")}</span><strong>${escapeHtml(title)}</strong></div>
      <div class="notes-actions">
        <button class="notes-show-files" type="button" data-toggle-document-browser aria-controls="documents-browser" aria-expanded="${documentBrowserVisible}">☰ Show files</button>
        ${canEdit && canUseCollabora && activeDocumentMode !== "collabora" ? `<button class="button button-primary button-small" type="button" data-edit-document>${activeDocumentMode === "collabora-error" ? "Retry in Collabora" : "Edit in Collabora"}</button>` : ""}
        <a class="text-button" href="/api/documents/download?path=${encodeURIComponent(activeDocumentPath)}" download>↓ Download</a>
        <button class="notes-collapse-button" type="button" data-close-document aria-label="Close document preview" title="Close preview">×</button>
      </div>
    </div>
    <div class="documents-preview-content">${content}</div>`;
}

function renderDocumentsWorkspace() {
  if (documentViewer) {
    documentViewer.destroy();
    documentViewer = null;
  }
  const currentFolder = documentFolder || "All documents";
  app.innerHTML = `
    <div class="notes-layout documents-layout ${documentBrowserVisible ? "" : "browser-hidden"}">
      <button class="notes-browser-backdrop" type="button" data-toggle-document-browser aria-controls="documents-browser" aria-label="Close document browser"></button>
      <aside id="documents-browser" class="notes-browser section-card">
        <span class="notes-browser-grabber" aria-hidden="true"></span>
        <div class="notes-browser-heading"><strong>Document library</strong><div class="notes-browser-actions"><button class="icon-button file-browser-refresh" type="button" data-refresh-document-browser aria-label="Refresh documents" title="Refresh documents">↻</button><button class="notes-collapse-button" type="button" data-toggle-document-browser aria-controls="documents-browser" aria-expanded="${documentBrowserVisible}" aria-label="Hide file browser" title="Hide file browser">×</button></div></div>
        <div class="document-storage-summary"><strong>${formatBytes(documentIndex.storage?.directoryBytes || 0)} stored</strong><span>${formatBytes(documentIndex.storage?.diskFreeBytes || 0)} free on volume</span></div>
        <div class="documents-browser-actions" data-document-create-menu>
          <div class="note-create-options" data-document-create-options>
            <button class="button button-quiet button-small" type="button" data-browse-documents>↑ Upload</button>
            <button class="button button-quiet button-small" type="button" data-start-document-create="folder">▰ Folder</button>
            <button class="button button-quiet button-small" type="button" data-start-document-create="document">＋ New doc</button>
          </div>
          <form class="note-create-entry" data-create-document-folder-form hidden>
            <label class="sr-only" for="new-document-folder">New folder name</label>
            <input id="new-document-folder" name="name" aria-label="New folder name" placeholder="New folder name" required maxlength="100">
            <div class="note-create-entry-actions">
              <button class="button button-quiet button-small" type="button" data-cancel-document-create>Cancel</button>
              <button class="button button-primary button-small" type="submit">Create folder</button>
            </div>
          </form>
          <form class="note-create-entry" data-create-document-form hidden>
            <label class="sr-only" for="new-document-title">New document name</label>
            <input id="new-document-title" name="name" aria-label="New document name" placeholder="New document name" required maxlength="100">
            <label for="new-document-format">Document type</label>
            <select id="new-document-format" name="format">
              <option value="docx">Word document (.docx)</option>
              <option value="xlsx">Spreadsheet (.xlsx)</option>
              <option value="pptx">Presentation (.pptx)</option>
            </select>
            <div class="note-create-entry-actions">
              <button class="button button-quiet button-small" type="button" data-cancel-document-create>Cancel</button>
              <button class="button button-primary button-small" type="submit">Create document</button>
            </div>
          </form>
          <input id="document-upload-input" class="document-upload-input" type="file" multiple>
          <p class="file-converter-help">Files up to 100 MB each. Drop files here to upload.</p>
        </div>
        <div class="notes-folder-navigation">
          <button class="notes-parent-button" type="button" ${documentFolder ? `data-open-document-folder="${escapeHtml(documentFolder.includes("/") ? documentFolder.slice(0, documentFolder.lastIndexOf("/")) : "")}"` : "disabled"} aria-label="Go to parent folder">← Back</button>
          <nav class="notes-breadcrumbs" aria-label="Current document folder">${renderDocumentBreadcrumbs()}</nav>
        </div>
        <div id="documents-list" class="notes-list" aria-label="Documents and folders">${renderDocumentRows()}</div>
      </aside>
      <section class="notes-editor documents-preview section-card">${renderDocumentPreview()}</section>
      <div class="document-drop-overlay" aria-hidden="true"><span>Drop files to upload</span></div>
      <dialog id="document-move-dialog" class="form-dialog">
        <form data-move-document-form>
          <div class="dialog-heading">
            <div><span class="eyebrow">DOCUMENTS</span><h2>Move document</h2></div>
            <button type="button" class="icon-button" data-close-dialog aria-label="Close">×</button>
          </div>
          <input type="hidden" name="source">
          <p class="confirm-dialog-message" data-move-document-name></p>
          <label>Move to<select name="folder"><option value="">All documents</option></select></label>
          <p class="document-move-empty" data-move-document-empty hidden>No other document folders are available yet.</p>
          <div class="dialog-actions">
            <button type="button" class="button button-quiet" data-close-dialog>Cancel</button>
            <button type="submit" class="button button-primary">Move document</button>
          </div>
        </form>
      </dialog>
    </div>`;
  if (activeDocumentMode === "markdown") {
    documentViewer = window.createNotesViewer(
      app.querySelector("#document-markdown-preview"),
      activeDocumentContent
    );
  }
}

async function openDocument(path) {
  cancelPendingDocumentOpen();
  let file = documentIndex.files.find((item) => item.path === path);
  if (!file) {
    await refreshDocumentBrowser();
    file = documentIndex.files.find((item) => item.path === path);
    if (!file) {
      showToast("That document is no longer available. The file browser has been refreshed.");
      return;
    }
  }
  try {
    const metadataResponse = await fetch(`/api/documents/metadata?path=${encodeURIComponent(path)}`);
    const metadata = await metadataResponse.json();
    if (metadataResponse.status === 404) {
      await refreshDocumentBrowser();
      showToast("That document was removed or moved outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    if (!metadataResponse.ok) throw new Error(metadata.error || `Document request failed with status ${metadataResponse.status}.`);
    file = { ...file, ...metadata };
  } catch (error) {
    console.error("Could not verify the stored document.", error);
    showErrorToast(error.message);
    return;
  }
  activeDocumentPath = path;
  activeDocumentMode = file.preview || (file.canEdit ? "office" : "download");
  activeDocumentContent = "";
  collaboraOpenError = "";
  if (documentViewer) {
    documentViewer.destroy();
    documentViewer = null;
  }
  if (activeDocumentMode === "markdown") {
    try {
      const response = await fetch(`/api/documents/markdown?path=${encodeURIComponent(path)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Markdown request failed with status ${response.status}.`);
      activeDocumentContent = data.content;
    } catch (error) {
      console.error("Could not open the Markdown document.", error);
      showToast(error.message);
      return;
    }
  }
  if (window.matchMedia("(max-width: 700px)").matches) documentBrowserVisible = false;
  renderDocumentsWorkspace();
}

async function openDocumentInCollabora(path) {
  cancelPendingDocumentOpen();
  let file = documentIndex.files.find((item) => item.path === path);
  if (!file?.canEdit) return;
  if (!collaboraIsAvailable()) {
    await openDocument(path);
    return;
  }
  try {
    const response = await fetch(`/api/documents/metadata?path=${encodeURIComponent(path)}`);
    const metadata = await response.json();
    if (response.status === 404) {
      await refreshDocumentBrowser();
      showToast("That document was removed or moved outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    if (!response.ok) throw new Error(metadata.error || `Document request failed with status ${response.status}.`);
    file = { ...file, ...metadata };
  } catch (error) {
    console.error("Could not verify the stored document.", error);
    showToast(error.message);
    return;
  }
  activeDocumentPath = path;
  activeDocumentMode = "collabora";
  activeDocumentContent = "";
  collaboraOpenError = "";
  if (documentViewer) {
    documentViewer.destroy();
    documentViewer = null;
  }
  if (window.matchMedia("(max-width: 700px)").matches) documentBrowserVisible = false;
  renderDocumentsWorkspace();
  await editDocumentInCollabora();
}

async function editDocumentInCollabora() {
  const frame = app.querySelector(".collabora-preview-frame");
  if (!frame || !activeDocumentPath) return;
  const button = app.querySelector("[data-edit-document]");
  if (button) button.disabled = true;
  collaboraOpenError = "";
  try {
    const response = await fetch(`/api/documents/editor?path=${encodeURIComponent(activeDocumentPath)}`);
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || `Collabora request failed with status ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    const actionUrl = new URL(data.actionUrl);
    actionUrl.searchParams.set("WOPISrc", data.wopiSrc);
    const form = document.createElement("form");
    form.method = "post";
    form.action = actionUrl.toString();
    form.target = frame.name;
    form.hidden = true;
    for (const [name, value] of Object.entries({
      access_token: data.accessToken,
      access_token_ttl: String(data.accessTokenTtl)
    })) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.append(input);
    }
    frame.addEventListener("load", () => form.remove(), { once: true });
    document.body.append(form);
    form.submit();
  } catch (error) {
    console.error("Could not open the document in Collabora.", error);
    if (error.status === 404) {
      activeDocumentPath = "";
      activeDocumentMode = "";
      activeDocumentContent = "";
      await refreshDocumentBrowser();
      showToast("That document was removed or moved outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    collaboraOpenError = error.message || "The Collabora server could not be reached.";
    activeDocumentMode = "collabora-error";
    renderDocumentsWorkspace();
  } finally {
    if (button?.isConnected) button.disabled = false;
  }
}

function renderDocumentMoveFolderOptions(folders, currentFolder) {
  const choices = [
    { path: "", label: "All documents" },
    ...folders.map((path) => ({
      path,
      label: `${"\u00a0\u00a0".repeat(path.split("/").length - 1)}${documentName(path)}`
    }))
  ].filter((folder) => folder.path !== currentFolder);
  return choices.map((folder) =>
    `<option value="${escapeHtml(folder.path)}">${escapeHtml(folder.label)}</option>`
  ).join("");
}

async function openDocumentMoveDialog(path) {
  const file = documentIndex.files.find((item) => item.path === path);
  if (!file) {
    await refreshDocumentBrowser();
    showToast("That document is no longer available. The file browser has been refreshed.");
    return;
  }
  try {
    const response = await fetch("/api/documents/folders");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Folder request failed with status ${response.status}.`);
    if (!data || !Array.isArray(data.folders) || data.folders.some((folder) => typeof folder !== "string")) {
      throw new Error("The server returned invalid document folders.");
    }
    const form = app.querySelector("#document-move-dialog form");
    const currentFolder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    const options = renderDocumentMoveFolderOptions(data.folders, currentFolder);
    const select = form.elements.folder;
    select.innerHTML = options;
    const hasDestination = Boolean(options);
    const submitButton = form.querySelector('[type="submit"]');
    submitButton.disabled = !hasDestination;
    form.querySelector("[data-move-document-empty]").hidden = hasDestination;
    form.elements.source.value = path;
    form.querySelector("[data-move-document-name]").textContent = `Move “${file.name}” to a different folder.`;
    form.closest("dialog").showModal();
  } catch (error) {
    console.error("Could not load document move destinations.", error);
    showToast(error.message);
  }
}

async function moveDocumentFile(form) {
  const sourcePath = form.elements.source.value;
  const destinationFolder = form.elements.folder.value;
  if (!sourcePath) return;
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  let moved = false;
  try {
    const response = await fetch("/api/documents/move", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: sourcePath, folder: destinationFolder })
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 404) {
        form.closest("dialog").close();
        await refreshDocumentBrowser();
        showToast("The document or destination folder no longer exists. The file browser has been refreshed.");
        return;
      }
      throw new Error(data.error || `Document move failed with status ${response.status}.`);
    }
    if (typeof data.path !== "string") throw new Error("The server returned an invalid document move result.");
    moved = true;
    form.closest("dialog").close();
    if (activeDocumentPath === sourcePath) activeDocumentPath = data.path;
    documentFolder = destinationFolder;
    await renderDocuments();
    showToast("Document moved.");
  } catch (error) {
    console.error(moved ? "The document moved, but the file browser could not be refreshed." : "Could not move document.", error);
    showToast(moved ? `The document moved, but the file browser could not be refreshed: ${error.message}` : error.message);
  } finally {
    if (submitButton.isConnected) submitButton.disabled = false;
  }
}

async function createDocumentFolder(form) {
  const name = form.elements.name.value.trim();
  if (!name || name.includes("/") || name.includes("\\")) {
    showToast("Enter a folder name without slashes.");
    return;
  }
  const path = joinDocumentPath(documentFolder, name);
  try {
    const response = await fetch("/api/documents/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path })
    });
    const data = await response.json();
    if (response.status === 404) await refreshDocumentBrowser();
    if (!response.ok) throw new Error(data.error || `Folder creation failed with status ${response.status}.`);
    form.reset();
    await renderDocuments();
    showToast("Document folder created.");
  } catch (error) {
    console.error("Could not create document folder.", error);
    showToast(error.message);
  }
}

async function createCollaboraDocument(form) {
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const format = form.elements.format.value;
    const typeLabel = { docx: "Word document", xlsx: "spreadsheet", pptx: "presentation" }[format];
    if (!typeLabel) throw new Error("Choose a supported Collabora document type.");
    const response = await fetch("/api/documents/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.elements.name.value.trim(), folder: documentFolder, format })
    });
    const data = await response.json();
    if (response.status === 404) await refreshDocumentBrowser();
    if (!response.ok) throw new Error(data.error || `Document creation failed with status ${response.status}.`);
    if (typeof data.path !== "string") throw new Error("The server returned an invalid document creation result.");
    form.reset();
    activeDocumentPath = data.path;
    activeDocumentMode = "";
    await renderDocuments();
    if (collaboraIsAvailable()) await openDocumentInCollabora(data.path);
    showToast(`Blank ${typeLabel} created.`);
  } catch (error) {
    console.error("Could not create a blank document.", error);
    showToast(error.message);
  } finally {
    if (submitButton.isConnected) submitButton.disabled = false;
  }
}

async function uploadDocuments(files) {
  const selectedFiles = [...files];
  if (!selectedFiles.length) return;
  const input = app.querySelector("#document-upload-input");
  if (input) input.disabled = true;
  try {
    for (const file of selectedFiles) {
      if (file.size > 100 * 1024 * 1024) {
        throw new Error(`${file.name} is larger than the 100 MB upload limit.`);
      }
      const response = await fetch(`/api/documents/upload?path=${encodeURIComponent(documentFolder)}`, {
        method: "POST",
        headers: { "X-Fieldnotes-File-Name": encodeURIComponent(file.name) },
        body: file
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Upload failed with status ${response.status}.`);
    }
    await renderDocuments();
    showToast(`${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"} uploaded.`);
  } catch (error) {
    console.error("Could not upload documents.", error);
    showToast(error.message);
  } finally {
    if (input) {
      input.disabled = false;
      input.value = "";
    }
  }
}

async function deleteDocument(path) {
  const name = documentName(path);
  if (!await confirmAction("Delete document?", `Permanently delete "${name}"? This cannot be undone.`, "Delete file")) return;
  try {
    const response = await fetch(`/api/documents/file?path=${encodeURIComponent(path)}`, { method: "DELETE" });
    const data = await response.json();
    if (response.status === 404) {
      await refreshDocumentBrowser();
      showToast("The document was already removed outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    if (!response.ok) throw new Error(data.error || `Delete failed with status ${response.status}.`);
    if (activeDocumentPath === path) {
      activeDocumentPath = "";
      activeDocumentMode = "";
    }
    await renderDocuments();
    showToast("Document deleted.");
  } catch (error) {
    console.error("Could not delete document.", error);
    showToast(error.message);
  }
}

async function deleteDocumentFolder(path) {
  const name = documentName(path);
  if (!await confirmAction("Delete folder?", `Permanently delete "${name}" and everything inside it? This cannot be undone.`, "Delete folder")) return;
  try {
    const response = await fetch(`/api/documents/folder?path=${encodeURIComponent(path)}`, { method: "DELETE" });
    const data = await response.json();
    if (response.status === 404) {
      await refreshDocumentBrowser();
      showToast("The folder was already removed outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    if (!response.ok) throw new Error(data.error || `Folder deletion failed with status ${response.status}.`);
    if (documentFolder === path || documentFolder.startsWith(`${path}/`)) {
      documentFolder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    }
    if (activeDocumentPath === path || activeDocumentPath.startsWith(`${path}/`)) {
      activeDocumentPath = "";
      activeDocumentMode = "";
    }
    await renderDocuments();
    showToast("Document folder deleted.");
  } catch (error) {
    console.error("Could not delete document folder.", error);
    showToast(error.message);
  }
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calendarClassColor(classId, suppliedColor = "") {
  if (/^#[0-9a-f]{6}$/i.test(suppliedColor)) return suppliedColor;
  const index = workspace.classes.findIndex((item) => item.id === classId);
  return classColor(workspace.classes[index], Math.max(index, 0));
}

async function renderCalendar() {
  const requestId = ++calendarRequestId;
  const monthStart = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(gridStart.getDate() - ((gridStart.getDay() + 6) % 7));
  const gridEnd = new Date(gridStart);
  gridEnd.setDate(gridEnd.getDate() + 41);
  const start = dateKey(gridStart);
  const end = dateKey(gridEnd);

  app.innerHTML = `<div class="loading-state">Loading your calendar…</div>`;
  try {
    const response = await fetch(`/api/calendar/events?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Calendar request failed with status ${response.status}.`);
    if (requestId !== calendarRequestId || page !== "calendar") return;
    calendarEvents = data.events;
    renderCalendarGrid(gridStart, start, end);
  } catch (error) {
    if (requestId !== calendarRequestId || page !== "calendar") return;
    console.error("Could not load calendar events.", error);
    app.innerHTML = `<section class="section-card"><div class="section-heading"><div><h2>Calendar unavailable</h2><p>${escapeHtml(error.message)}</p></div></div><div class="assignment-list"><button class="button button-primary" data-retry-calendar>Try again</button></div></section>`;
  }
}

function renderCalendarGrid(gridStart, start, end) {
  const monthLabel = calendarDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const today = dateKey(new Date());
  const classes = activeClasses();
  const classIds = new Set(classes.map((item) => item.id));
  const classRows = classes.map((item, index) => `
    <span class="calendar-legend-item"><i style="--course-color:${classColor(item, index)}"></i>${escapeHtml(item.name)}</span>`).join("");
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    .map((day) => `<span>${day}</span>`).join("");
  const dayCells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const key = dateKey(date);
    const inMonth = date.getMonth() === calendarDate.getMonth();
    const dayEvents = calendarEvents.filter((item) => item.date === key && classIds.has(item.classId));
    const assignments = workspace.assignments.filter((item) => item.dueDate === key && classIds.has(item.classId));
    const eventRows = dayEvents.map((item) => `
      <button class="calendar-event" type="button" data-edit-calendar-event="${escapeHtml(item.eventId)}" style="--course-color:${calendarClassColor(item.classId, item.classColor)}" title="${escapeHtml(`${item.startTime}–${item.endTime} · ${item.className} · ${item.title}`)}">
        <span class="calendar-event-time">${escapeHtml(item.startTime)}</span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.type)}</small>
      </button>`).join("");
    const assignmentRows = assignments.map((item) => `
      <div class="calendar-event calendar-assignment ${item.done ? "is-done" : ""}" style="--course-color:${calendarClassColor(item.classId)}" title="${escapeHtml(`${className(item.classId)} · assignment due`)}">
        <span class="calendar-event-time">Due</span><strong>${escapeHtml(item.title)}</strong><small>${item.done ? "completed" : "assignment"}</small>
      </div>`).join("");
    return `<article class="calendar-day ${inMonth ? "" : "outside-month"} ${key === today ? "is-today" : ""}">
      <div class="calendar-day-heading"><span>${date.getDate()}</span><button type="button" data-add-calendar-event data-calendar-date="${key}" aria-label="Add event on ${escapeHtml(date.toLocaleDateString())}" title="Add event">＋</button></div>
      <div class="calendar-day-events">${eventRows}${assignmentRows}</div>
    </article>`;
  }).join("");
  const addEventButton = classes.length
    ? `<button class="button button-primary" data-add-calendar-event>＋ Add event</button>`
    : `<button class="button button-primary" data-view="classes">＋ Add a course first</button>`;

  app.innerHTML = `
    <div class="calendar-page">
      <div class="calendar-toolbar">
        <div><span class="eyebrow">YOUR COURSE SCHEDULE</span><h1>${escapeHtml(monthLabel)}</h1></div>
        <div class="calendar-controls">
          <button class="button button-quiet" type="button" data-calendar-today>Today</button>
          <button class="icon-button calendar-month-button" type="button" data-calendar-prev aria-label="Previous month">‹</button>
          <button class="icon-button calendar-month-button" type="button" data-calendar-next aria-label="Next month">›</button>
          ${addEventButton}
        </div>
      </div>
      ${classRows ? `<div class="calendar-legend">${classRows}<span class="calendar-legend-type"><i></i>Lecture / lab / exam</span><span class="calendar-legend-type assignment-key"><i></i>Assignment due</span></div>` : `<div class="calendar-empty-hint">Add a course to schedule events and color-code your timetable.</div>`}
      <section class="calendar-grid" aria-label="${escapeHtml(monthLabel)} calendar">
        <div class="calendar-weekdays">${weekdays}</div>
        <div class="calendar-days">${dayCells}</div>
      </section>
      <p class="calendar-footnote">Showing ${escapeHtml(start)} through ${escapeHtml(end)}. Weekly events repeat until their optional end date.</p>
    </div>`;
}

async function fetchNotesIndex() {
  const response = await fetch("/api/notes");
  if (!response.ok) throw new Error(`Notes request failed with status ${response.status}.`);
  const data = await response.json();
  if (!data || !Array.isArray(data.folders) || !Array.isArray(data.files)) {
    throw new Error("The server returned notes in an unexpected format.");
  }
  return data;
}

async function saveNoteBeforeChange() {
  if (!noteIsDirty) {
    if (noteMissingOnDisk) {
      activeNotePath = "";
      activeNoteContent = "";
      noteMissingOnDisk = false;
    }
    return true;
  }
  const saved = await saveActiveNote();
  if (saved) return true;
  if (!noteMissingOnDisk) return false;
  const discard = await confirmAction(
    "This note was removed",
    "Your unsaved draft is still in the editor. Export it before continuing if you want to keep a copy.",
    "Discard draft"
  );
  if (!discard) return false;
  activeNotePath = "";
  activeNoteContent = "";
  noteIsDirty = false;
  noteMissingOnDisk = false;
  return true;
}

async function refreshNotesBrowser(showSuccess = false) {
  try {
    const data = await fetchNotesIndex();
    if (page !== "notes") return;
    notesIndex = data;

    const previousFolder = currentNoteFolder;
    while (currentNoteFolder && !notesIndex.folders.includes(currentNoteFolder)) {
      currentNoteFolder = currentNoteFolder.includes("/")
        ? currentNoteFolder.slice(0, currentNoteFolder.lastIndexOf("/"))
        : "";
    }

    const activeNoteExists = !activeNotePath || notesIndex.files.some((file) => file.path === activeNotePath);
    const activeNoteRemoved = activeNotePath && !activeNoteExists;
    if (activeNoteRemoved && noteIsDirty) {
      const firstNotice = !noteMissingOnDisk;
      noteMissingOnDisk = true;
      const status = document.querySelector("#note-save-status");
      if (status) status.textContent = "Missing on disk — draft kept";
      if (firstNotice) showToast("This note was removed outside Fieldnotes. Your unsaved draft is still in the editor.");
    } else if (activeNoteRemoved) {
      activeNotePath = "";
      activeNoteContent = "";
      noteIsDirty = false;
      noteMissingOnDisk = false;
      renderNotesWorkspace();
      showToast("The open note was removed outside Fieldnotes. The file browser has been refreshed.");
      return;
    }

    if (currentNoteFolder !== previousFolder) {
      renderNotesWorkspace();
      showToast("The current folder was removed outside Fieldnotes. Showing its nearest available parent.");
      return;
    }
    if (noteSearchQuery.trim()) {
      noteSearchRequestId += 1;
      await performNoteSearch();
    } else {
      const list = app.querySelector("#notes-list");
      if (list) list.innerHTML = renderNoteList();
      const itemCount = notesIndex.folders.filter((folder) => {
        const parent = folder.includes("/") ? folder.slice(0, folder.lastIndexOf("/")) : "";
        return parent === currentNoteFolder
          && (folder.toLowerCase() !== "archived" || archivedFolderHasContents());
      }).length + notesIndex.files.filter((file) => {
        const parent = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";
        return parent === currentNoteFolder;
      }).length;
      const count = app.querySelector(".notes-browser-count");
      if (count) count.textContent = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
    }
    if (showSuccess) showToast("Notes refreshed.");
  } catch (error) {
    console.error("Could not refresh the notes file browser.", error);
    showToast(`Could not refresh notes: ${error.message}`);
  }
}

async function renderNotes(openNotePath = "") {
  app.innerHTML = `<div class="loading-state">Loading your Markdown notes…</div>`;
  try {
    notesIndex = await fetchNotesIndex();
    if (page !== "notes") return;
    while (currentNoteFolder && !notesIndex.folders.includes(currentNoteFolder)) {
      currentNoteFolder = currentNoteFolder.includes("/")
        ? currentNoteFolder.slice(0, currentNoteFolder.lastIndexOf("/"))
        : "";
    }
    const activeNoteRemoved = activeNotePath && !notesIndex.files.some((file) => file.path === activeNotePath);
    if (activeNoteRemoved) {
      if (noteIsDirty) noteMissingOnDisk = true;
      else {
        activeNotePath = "";
        activeNoteContent = "";
        noteMissingOnDisk = false;
      }
    }
    renderNotesWorkspace();
    if (activeNoteRemoved) {
      showToast(noteIsDirty
        ? "This note was removed outside Fieldnotes. Your unsaved draft is still in the editor."
        : "The open note was removed outside Fieldnotes. The file browser has been refreshed.");
    }
    if (openNotePath) await openNote(openNotePath);
  } catch (error) {
    console.error("Could not load Markdown notes.", error);
    app.innerHTML = `<section class="section-card"><div class="section-heading"><div><h2>Notes are unavailable</h2><p>${escapeHtml(error.message)}</p></div></div><div class="assignment-list"><button class="button button-primary" data-retry-notes>Try again</button></div></section>`;
  }
}

function renderNoteMoveFolderOptions(selectedFolder) {
  const folders = notesIndex.folders.map((folder) => {
    const depth = folder.split("/").length - 1;
    const name = folder.slice(folder.lastIndexOf("/") + 1);
    const label = `${"\u00a0\u00a0".repeat(depth)}${name}`;
    return `<option value="${escapeHtml(folder)}" ${folder === selectedFolder ? "selected" : ""}>${escapeHtml(label)}</option>`;
  }).join("");
  return `<option value="" ${selectedFolder ? "" : "selected"}>All notes</option>${folders}`;
}

function renderNotesWorkspace() {
  if (noteEditor) {
    noteEditor.destroy();
    noteEditor = null;
  }
  const isAppleKeyboard = /Mac|iPhone|iPad/i.test(navigator.platform ?? "");
  const modKey = isAppleKeyboard ? "⌘" : "Ctrl";
  const modAriaKey = isAppleKeyboard ? "Meta" : "Control";
  const altKey = isAppleKeyboard ? "Option" : "Alt";
  const parentFolder = currentNoteFolder.includes("/")
    ? currentNoteFolder.slice(0, currentNoteFolder.lastIndexOf("/"))
    : "";
  const folderBreadcrumbs = currentNoteFolder
    ? currentNoteFolder.split("/").map((segment, index, segments) => {
      const path = segments.slice(0, index + 1).join("/");
      const crumb = index === segments.length - 1
        ? `<span class="notes-breadcrumb-current" aria-current="page">${escapeHtml(segment)}</span>`
        : `<button class="notes-breadcrumb" type="button" data-open-note-folder="${escapeHtml(path)}">${escapeHtml(segment)}</button>`;
      return `<span class="notes-breadcrumb-separator" aria-hidden="true">/</span>${crumb}`;
    }).join("")
    : "";
  const normalNoteRows = renderNoteList();
  const noteItemCount = notesIndex.folders.filter((folder) => {
    const parent = folder.includes("/") ? folder.slice(0, folder.lastIndexOf("/")) : "";
    return parent === currentNoteFolder
      && (folder.toLowerCase() !== "archived" || archivedFolderHasContents());
  }).length + notesIndex.files.filter((file) => {
    const parent = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";
    return parent === currentNoteFolder;
  }).length;
  const noteTitle = activeNotePath.split("/").pop()?.replace(/\.md$/i, "") ?? "";
  app.innerHTML = `
    <div class="notes-layout ${noteBrowserVisible ? "" : "browser-hidden"}">
      <button class="notes-browser-backdrop" type="button" data-toggle-note-browser aria-controls="notes-browser" aria-label="Close file browser"></button>
      <aside id="notes-browser" class="notes-browser section-card">
        <span class="notes-browser-grabber" aria-hidden="true"></span>
        <div class="notes-browser-heading">
          <strong>Notes</strong>
          <div class="notes-browser-actions">
            <span class="notes-browser-count">${noteItemCount} ${noteItemCount === 1 ? "item" : "items"}</span>
            <button class="icon-button file-browser-refresh" type="button" data-refresh-notes-browser aria-label="Refresh notes" title="Refresh notes">↻</button>
            <button class="notes-collapse-button" type="button" data-toggle-note-browser aria-controls="notes-browser" aria-expanded="true" aria-label="Hide file browser" title="Hide file browser">×</button>
          </div>
        </div>
        <label class="note-search-label" for="notes-search">Search this folder and subfolders</label>
        <input id="notes-search" type="search" value="${escapeHtml(noteSearchQuery)}" placeholder="Search notes…" autocomplete="off">
        <div class="note-create-menu" data-note-create-menu>
          <div class="note-create-options" data-note-create-options>
            <button class="button button-quiet button-small" type="button" data-start-note-create="note">＋ Note</button>
            <button class="button button-quiet button-small" type="button" data-start-note-create="folder">▰ Folder</button>
          </div>
          <form class="note-create-entry" data-create-note-form hidden>
            <label class="sr-only" for="new-note-title">New note title</label>
            <input id="new-note-title" name="name" aria-label="New note title" placeholder="New note title" required maxlength="100">
            <div class="note-create-entry-actions">
              <button class="button button-quiet button-small" type="button" data-cancel-note-create>Cancel</button>
              <button class="button button-primary button-small" type="submit">Create note</button>
            </div>
          </form>
          <form class="note-create-entry" data-create-folder-form hidden>
            <label class="sr-only" for="new-note-folder">New folder name</label>
            <input id="new-note-folder" name="name" aria-label="New folder name" placeholder="New folder name" required maxlength="80">
            <div class="note-create-entry-actions">
              <button class="button button-quiet button-small" type="button" data-cancel-note-create>Cancel</button>
              <button class="button button-primary button-small" type="submit">Create folder</button>
            </div>
          </form>
        </div>
        <div class="notes-folder-navigation">
          <button class="notes-parent-button" type="button" ${currentNoteFolder ? `data-open-note-folder="${escapeHtml(parentFolder)}"` : "disabled"} aria-label="Go to parent folder">← Back</button>
          <nav class="notes-breadcrumbs" aria-label="Current folder">
            ${currentNoteFolder ? `<button class="notes-breadcrumb" type="button" data-open-note-folder="">All notes</button>` : `<span class="notes-breadcrumb-current" aria-current="page">All notes</span>`}
            ${folderBreadcrumbs}
          </nav>
        </div>
        <div id="notes-list" class="notes-list" aria-label="Notes and folders">${normalNoteRows}</div>
      </aside>
      <section class="notes-editor section-card">
        ${activeNotePath ? `
          <div class="notes-editor-toolbar">
            <div class="notes-editor-title-group">
              <button class="notes-show-files" type="button" data-toggle-note-browser aria-controls="notes-browser" aria-expanded="${noteBrowserVisible}">☰ Show files</button>
              <div class="notes-current-title"><span>${escapeHtml(activeNotePath.includes("/") ? activeNotePath.slice(0, activeNotePath.lastIndexOf("/")) : "Notes")}</span><strong>${escapeHtml(noteTitle)}</strong></div>
            </div>
            <div class="note-document-actions">
              <button class="text-button" data-export-note>↓ Export note.md</button>
              <button class="text-button" data-refresh-notes>↻ Refresh</button>
              <button class="text-button" data-save-note title="Save (${modKey}+S)" aria-keyshortcuts="${modAriaKey}+S">Save</button>
              <span class="note-save-status" id="note-save-status" role="status">${noteMissingOnDisk ? "Missing on disk — draft kept" : noteIsDirty ? "Unsaved" : "Saved"}</span>
            </div>
            <div class="note-formatting-toolbar" role="toolbar" aria-label="Text formatting">
              <button class="note-toolbar-button" type="button" data-note-command="heading1" aria-label="Heading 1" title="Heading 1 (${modKey}+${altKey}+1)" aria-keyshortcuts="${modAriaKey}+Alt+1">H1</button>
              <button class="note-toolbar-button" type="button" data-note-command="heading2" aria-label="Heading 2" title="Heading 2 (${modKey}+${altKey}+2)" aria-keyshortcuts="${modAriaKey}+Alt+2">H2</button>
              <button class="note-toolbar-button" type="button" data-note-command="bold" aria-label="Bold" title="Bold (${modKey}+B)" aria-keyshortcuts="${modAriaKey}+B"><strong>B</strong></button>
              <button class="note-toolbar-button" type="button" data-note-command="italic" aria-label="Italic" title="Italic (${modKey}+I)" aria-keyshortcuts="${modAriaKey}+I"><em>I</em></button>
              <button class="note-toolbar-button" type="button" data-note-command="strike" aria-label="Strikethrough" title="Strikethrough (${modKey}+Shift+S)" aria-keyshortcuts="${modAriaKey}+Shift+S"><s>S</s></button>
              <button class="note-toolbar-button" type="button" data-note-command="bulletList" aria-label="Bulleted list" title="Bulleted list (${modKey}+Shift+8)" aria-keyshortcuts="${modAriaKey}+Shift+8">• List</button>
              <button class="note-toolbar-button" type="button" data-note-command="orderedList" aria-label="Numbered list" title="Numbered list (${modKey}+Shift+7)" aria-keyshortcuts="${modAriaKey}+Shift+7">1. List</button>
              <button class="note-toolbar-button" type="button" data-note-command="indentList" aria-label="Indent list item" title="Indent list item (Tab)" disabled>↳ Indent</button>
              <button class="note-toolbar-button" type="button" data-note-command="outdentList" aria-label="Outdent list item" title="Outdent list item (Shift+Tab)" disabled>↰ Outdent</button>
              <button class="note-toolbar-button" type="button" data-note-command="blockquote" aria-label="Blockquote" title="Blockquote (${modKey}+Shift+B)" aria-keyshortcuts="${modAriaKey}+Shift+B">Quote</button>
              <button class="note-toolbar-button" type="button" data-note-command="code" aria-label="Inline code" title="Inline code (${modKey}+E)" aria-keyshortcuts="${modAriaKey}+E">Code</button>
              <button class="note-toolbar-button" type="button" data-note-command="insertTable" aria-label="Insert table" title="Insert a 3 by 3 table">▦ Table</button>
              <button class="note-toolbar-button" type="button" data-note-command="addRowAfter" aria-label="Add row below" title="Add row below" disabled>+ Row</button>
              <button class="note-toolbar-button" type="button" data-note-command="addColumnAfter" aria-label="Add column to the right" title="Add column to the right" disabled>+ Column</button>
              <button class="note-toolbar-button" type="button" data-note-command="deleteTable" aria-label="Delete table" title="Delete table" disabled>Remove table</button>
            </div>
          </div>
          <div class="notes-editor-content">
            <div id="note-wysiwyg" class="note-wysiwyg" aria-label="Markdown note editor"></div>
            <aside id="note-outline" class="note-outline" aria-label="Note outline"></aside>
          </div>` : `<div class="note-editor-empty">
          <button class="notes-show-files" type="button" data-toggle-note-browser aria-controls="notes-browser" aria-expanded="${noteBrowserVisible}">☰ Show files</button>
          <span aria-hidden="true">✎</span><h2>Pick a note to start reading</h2><p>Create a note or open a Markdown file from the list.</p></div>`}
      </section>
      <div class="note-drop-overlay" aria-hidden="true"><span>Drop .md files to import into this folder</span></div>
      <dialog id="note-move-dialog" class="form-dialog">
        <form data-move-note-form>
          <div class="dialog-heading">
            <div><span class="eyebrow">NOTES</span><h2>Move note</h2></div>
            <button type="button" class="icon-button" data-close-dialog aria-label="Close">×</button>
          </div>
          <input type="hidden" name="source">
          <p class="confirm-dialog-message" data-move-note-name></p>
          <label>Move to<select name="folder">${renderNoteMoveFolderOptions(currentNoteFolder)}</select></label>
          <div class="dialog-actions">
            <button type="button" class="button button-quiet" data-close-dialog>Cancel</button>
            <button type="submit" class="button button-primary">Move note</button>
          </div>
        </form>
      </dialog>
    </div>`;
  if (activeNotePath) {
    const editorElement = app.querySelector("#note-wysiwyg");
    noteEditor = window.createNotesEditor(editorElement, activeNoteContent, (content) => {
      activeNoteContent = content;
      noteIsDirty = true;
      const status = document.querySelector("#note-save-status");
      if (status) status.textContent = "Unsaved";
      renderNoteOutline();
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(() => void saveActiveNote(), 700);
    }, queueNoteImagePaste);
    noteEditor.on("transaction", updateNoteToolbar);
    updateNoteToolbar();
    renderNoteOutline();
  }
}

function renderNoteOutline() {
  const outline = app.querySelector("#note-outline");
  const editorContent = app.querySelector("#note-wysiwyg .tiptap-content");
  if (!outline || !editorContent) return;
  const headings = [...editorContent.querySelectorAll("h1, h2, h3, h4, h5, h6")];
  if (!headings.length) {
    outline.innerHTML = `<div class="note-outline-title">On this page</div><p class="note-outline-empty">Headings in this note will appear here.</p>`;
    return;
  }
  const links = headings.map((heading, index) => {
    const title = heading.textContent.trim() || "Untitled heading";
    return `<button type="button" class="note-outline-link note-outline-level-${heading.tagName.slice(1)}" data-note-heading-index="${index}" title="${escapeHtml(title)}">${escapeHtml(title)}</button>`;
  }).join("");
  outline.innerHTML = `<div class="note-outline-title">On this page</div><nav class="note-outline-list" aria-label="Note headings">${links}</nav>`;
}

function runNoteCommand(command) {
  if (!noteEditor) return;
  const chain = noteEditor.chain().focus();
  const actions = {
    heading1: () => chain.toggleHeading({ level: 1 }).run(),
    heading2: () => chain.toggleHeading({ level: 2 }).run(),
    bold: () => chain.toggleBold().run(),
    italic: () => chain.toggleItalic().run(),
    strike: () => chain.toggleStrike().run(),
    bulletList: () => chain.toggleBulletList().run(),
    orderedList: () => chain.toggleOrderedList().run(),
    indentList: () => chain.sinkListItem("listItem").run(),
    outdentList: () => chain.liftListItem("listItem").run(),
    blockquote: () => chain.toggleBlockquote().run(),
    code: () => chain.toggleCode().run(),
    insertTable: () => chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    addRowAfter: () => chain.addRowAfter().run(),
    addColumnAfter: () => chain.addColumnAfter().run(),
    deleteTable: () => chain.deleteTable().run()
  };
  actions[command]?.();
  updateNoteToolbar();
}

function updateNoteToolbar() {
  if (!noteEditor) return;
  const activeCommands = new Map([
    ["heading1", noteEditor.isActive("heading", { level: 1 })],
    ["heading2", noteEditor.isActive("heading", { level: 2 })],
    ["bold", noteEditor.isActive("bold")],
    ["italic", noteEditor.isActive("italic")],
    ["strike", noteEditor.isActive("strike")],
    ["bulletList", noteEditor.isActive("bulletList")],
    ["orderedList", noteEditor.isActive("orderedList")],
    ["blockquote", noteEditor.isActive("blockquote")],
    ["code", noteEditor.isActive("code")]
  ]);
  const tableCommands = new Set(["addRowAfter", "addColumnAfter", "deleteTable"]);
  const listCommands = new Set(["indentList", "outdentList"]);
  const inTable = noteEditor.isActive("table");
  const inList = noteEditor.isActive("bulletList") || noteEditor.isActive("orderedList");
  app.querySelectorAll(".note-toolbar-button[data-note-command]").forEach((button) => {
    const command = button.dataset.noteCommand;
    if (activeCommands.has(command)) {
      const active = activeCommands.get(command);
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    if (tableCommands.has(command)) button.disabled = !inTable;
    if (listCommands.has(command)) button.disabled = !inList;
  });
}

function archivedFolderHasContents() {
  return notesIndex.folders.some((folder) => folder.startsWith("Archived/"))
    || notesIndex.files.some((file) => file.path.startsWith("Archived/"));
}

function renderFileContextMenu(label, items) {
  const menuItems = items.map((item) => {
    if (item.href) {
      return `<a role="menuitem" class="file-context-menu-item${item.danger ? " danger" : ""}" href="${escapeHtml(item.href)}"${item.download ? " download" : ""}>${escapeHtml(item.label)}</a>`;
    }
    return `<button type="button" role="menuitem" class="file-context-menu-item${item.danger ? " danger" : ""}" ${item.attrs}>${escapeHtml(item.label)}</button>`;
  }).join("");
  return `<div class="file-context-menu-wrap">
    <button type="button" class="icon-button file-context-menu-button" data-file-context-menu aria-expanded="false" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">⋮</button>
    <div class="file-context-menu" role="menu" hidden>${menuItems}</div>
  </div>`;
}

function renderNoteList() {
  if (noteSearchQuery.trim()) {
    if (noteSearchLoading) return `<p class="note-list-empty">Searching notes…</p>`;
    if (noteSearchError) return `<p class="note-list-empty">${escapeHtml(noteSearchError)}</p>`;
    if (!noteSearchResults.length) return `<p class="note-list-empty">No notes match “${escapeHtml(noteSearchQuery)}”.</p>`;
    return `<div class="note-search-summary">${noteSearchResults.length} matching ${noteSearchResults.length === 1 ? "note" : "notes"}</div>${noteSearchResults.map((result) => `
      <div class="note-browser-item">
        <button class="note-search-result" data-open-note="${escapeHtml(result.path)}">
          <strong>${escapeHtml(result.name)}</strong><small>${escapeHtml(result.path)}</small>
          ${result.matches.map((match) => `<span>Line ${match.line}: ${escapeHtml(match.text)}</span>`).join("")}
        </button>
        ${renderFileContextMenu(`Actions for ${result.name}`, [
          { label: workspace.pinnedNotes.includes(result.path) ? "Unpin note" : "Pin note", attrs: `data-toggle-pinned-note="${escapeHtml(result.path)}"` },
          { label: "Move", attrs: `data-move-note="${escapeHtml(result.path)}"` },
          { label: "Delete", attrs: `data-delete-note="${escapeHtml(result.path)}"`, danger: true }
        ])}
      </div>`).join("")}`;
  }

  const childFolders = notesIndex.folders.filter((folder) => {
    const parent = folder.includes("/") ? folder.slice(0, folder.lastIndexOf("/")) : "";
    return parent === currentNoteFolder
      && (folder.toLowerCase() !== "archived" || archivedFolderHasContents());
  }).sort((a, b) => Number(b === "Archived") - Number(a === "Archived"));
  const noteFiles = notesIndex.files.filter((file) => {
    const parent = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";
    return parent === currentNoteFolder;
  });
  const folderRows = childFolders.map((folder) => {
    const name = folder.slice(folder.lastIndexOf("/") + 1);
    const classFolder = classForNotesFolder(folder);
    const classFolderClass = classFolder ? " class-note-folder" : "";
    const classFolderStyle = classFolder ? ` style="--course-color:${classColor(classFolder)}"` : "";
    return `<div class="note-browser-item">
      <button class="note-list-item note-folder-item${classFolderClass}"${classFolderStyle} data-open-note-folder="${escapeHtml(folder)}"><span class="note-folder-icon" aria-hidden="true">▰</span><span class="note-list-copy"><strong>${escapeHtml(name)}</strong><small>Folder</small></span><span class="note-item-arrow">›</span></button>
      ${folder.toLowerCase() === "archived" ? "" : renderFileContextMenu(`Actions for ${name}`, [
        { label: workspace.pinnedNoteFolders.includes(folder) ? "Unpin folder" : "Pin folder", attrs: `data-toggle-pinned-note-folder="${escapeHtml(folder)}"` },
        { label: "Delete folder", attrs: `data-delete-note-folder="${escapeHtml(folder)}"`, danger: true }
      ])}
    </div>`;
  }).join("");
  const fileRows = noteFiles.map((file) => `
    <div class="note-browser-item">
      <button class="note-list-item ${file.path === activeNotePath ? "selected" : ""}" data-open-note="${escapeHtml(file.path)}">
        <span class="note-file-icon" aria-hidden="true">▤</span><span class="note-list-copy"><strong>${escapeHtml(file.name)}</strong><small>${new Date(file.modified * 1000).toLocaleDateString()}</small></span>
      </button>
      ${renderFileContextMenu(`Actions for ${file.name}`, [
        { label: workspace.pinnedNotes.includes(file.path) ? "Unpin note" : "Pin note", attrs: `data-toggle-pinned-note="${escapeHtml(file.path)}"` },
        { label: "Move", attrs: `data-move-note="${escapeHtml(file.path)}"` },
        { label: "Delete", attrs: `data-delete-note="${escapeHtml(file.path)}"`, danger: true }
      ])}
    </div>`).join("");
  return `${folderRows}${fileRows || (!folderRows ? `<p class="note-list-empty">No notes in this folder yet.</p>` : "")}`;
}

function renderNotePinButton(path) {
  const pinned = workspace.pinnedNotes.includes(path);
  const label = pinned ? "Unpin note" : "Pin note";
  return `<button class="icon-button note-pin-button ${pinned ? "is-pinned" : ""}" type="button" data-toggle-pinned-note="${escapeHtml(path)}" aria-pressed="${pinned}" aria-label="${label} ${escapeHtml(path)}" title="${label}">${pinned ? "★" : "☆"}</button>`;
}

function renderNoteFolderPinButton(path) {
  const pinned = workspace.pinnedNoteFolders.includes(path);
  const label = pinned ? "Unpin folder" : "Pin folder";
  return `<button class="icon-button note-pin-button ${pinned ? "is-pinned" : ""}" type="button" data-toggle-pinned-note-folder="${escapeHtml(path)}" aria-pressed="${pinned}" aria-label="${label} ${escapeHtml(path)}" title="${label}">${pinned ? "★" : "☆"}</button>`;
}

async function togglePinnedNote(path) {
  const isPinned = workspace.pinnedNotes.includes(path);
  if (!isPinned && workspace.pinnedNotes.length >= MAX_PINNED_NOTES) {
    showToast(`You can pin up to ${MAX_PINNED_NOTES} notes.`);
    return;
  }
  const pinned = !isPinned;
  try {
    const response = await fetch("/api/notes/pinned", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "note", path, pinned })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not update the pinned note.");
    workspace.pinnedNotes = pinned
      ? [...workspace.pinnedNotes.filter((item) => item !== path), path]
      : workspace.pinnedNotes.filter((item) => item !== path);
    if (Number.isInteger(data.revision)) workspace.revision = data.revision;
  } catch (error) {
    console.error("Could not update pinned note.", error);
    showErrorToast(error.message);
    return;
  }
  if (page === "dashboard") renderDashboard();
  else {
    renderNotesWorkspace();
  }
}

async function togglePinnedNoteFolder(path) {
  const isPinned = workspace.pinnedNoteFolders.includes(path);
  if (!isPinned && workspace.pinnedNoteFolders.length >= MAX_PINNED_NOTE_FOLDERS) {
    showToast(`You can pin up to ${MAX_PINNED_NOTE_FOLDERS} folders.`);
    return;
  }
  const pinned = !isPinned;
  try {
    const response = await fetch("/api/notes/pinned", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "folder", path, pinned })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not update the pinned folder.");
    workspace.pinnedNoteFolders = pinned
      ? [...workspace.pinnedNoteFolders.filter((item) => item !== path), path]
      : workspace.pinnedNoteFolders.filter((item) => item !== path);
    if (Number.isInteger(data.revision)) workspace.revision = data.revision;
  } catch (error) {
    console.error("Could not update pinned folder.", error);
    showErrorToast(error.message);
    return;
  }
  if (page === "dashboard") renderDashboard();
  else {
    renderNotesWorkspace();
  }
}

async function performNoteSearch() {
  const query = noteSearchQuery.trim();
  const list = app.querySelector("#notes-list");
  if (!query || !list) return;
  const requestId = noteSearchRequestId;
  noteSearchLoading = true;
  noteSearchError = "";
  list.innerHTML = renderNoteList();
  try {
    const params = new URLSearchParams({ q: query, folder: currentNoteFolder });
    const response = await fetch(`/api/notes/search?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Search failed with status ${response.status}.`);
    if (requestId !== noteSearchRequestId) return;
    noteSearchResults = data.results;
    noteSearchLoading = false;
    list.innerHTML = renderNoteList();
  } catch (error) {
    if (requestId !== noteSearchRequestId) return;
    console.error("Could not search Markdown notes.", error);
    noteSearchError = error.message;
    noteSearchLoading = false;
    list.innerHTML = renderNoteList();
  }
}

function resetNoteSearch() {
  clearTimeout(noteSearchTimer);
  noteSearchRequestId += 1;
  noteSearchQuery = "";
  noteSearchResults = [];
  noteSearchError = "";
  noteSearchLoading = false;
}

function joinNotePath(folder, name) {
  return folder ? `${folder}/${name}` : name;
}

async function createNoteFolder(form) {
  const name = form.elements.name.value.trim();
  if (!name) return;
  const path = joinNotePath(currentNoteFolder, name);
  try {
    const response = await fetch("/api/notes/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Folder creation failed with status ${response.status}.`);
    form.reset();
    currentNoteFolder = data.path;
    resetNoteSearch();
    notesIndex = await fetchNotesIndex();
    renderNotesWorkspace();
    showToast("Folder created.");
  } catch (error) {
    console.error("Could not create notes folder.", error);
    showToast(error.message);
  }
}

async function createNoteFile(form) {
  const title = form.elements.name.value.trim();
  const filename = title.replace(/\.md$/i, "").trim().replace(/\s+/g, "-").replace(/[^\p{L}\p{N}._-]/gu, "").replace(/-+/g, "-").replace(/^\.+|\.+$/g, "");
  if (!filename) {
    showToast("Enter a note title with at least one letter or number.");
    return;
  }
  if (!await saveNoteBeforeChange()) return;
  const path = joinNotePath(currentNoteFolder, `${filename}.md`);
  try {
    const response = await fetch("/api/notes/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, content: `# ${title.replace(/\.md$/i, "")}\n\n` })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Note creation failed with status ${response.status}.`);
    form.reset();
    notesIndex = await fetchNotesIndex();
    await openNote(data.path);
    showToast("Markdown note created.");
  } catch (error) {
    console.error("Could not create Markdown note.", error);
    showToast(error.message);
  }
}

async function importMarkdownNotes(files) {
  const droppedFiles = [...files];
  const markdownFiles = droppedFiles.filter((file) => file.name.toLowerCase().endsWith(".md"));
  const skippedCount = droppedFiles.length - markdownFiles.length;
  if (!markdownFiles.length) {
    showToast("Drop Markdown (.md) files to import notes.");
    return;
  }
  if (!noteMissingOnDisk && !await saveActiveNote()) return;

  const folder = currentNoteFolder;
  let importedCount = 0;
  const failures = [];
  for (const file of markdownFiles) {
    try {
      if (file.size > MAX_NOTE_IMPORT_FILE_SIZE) {
        throw new Error("File is larger than the 2 MB note import limit.");
      }
      const baseName = file.name
        .replace(/\.md$/i, "")
        .trim()
        .replace(/\s+/g, "-")
        .replace(/[^\p{L}\p{N}._-]/gu, "")
        .replace(/-+/g, "-")
        .replace(/^\.+|\.+$/g, "");
      if (!baseName) throw new Error("Filename must contain at least one letter or number.");

      const payload = {
        path: joinNotePath(folder, `${baseName}.md`),
        content: await file.text()
      };
      const body = JSON.stringify(payload);
      if (new TextEncoder().encode(body).byteLength > MAX_NOTE_IMPORT_REQUEST_SIZE) {
        throw new Error("File content is too large to import as a note.");
      }
      const response = await fetch("/api/notes/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Import failed with status ${response.status}.`);
      importedCount += 1;
    } catch (error) {
      console.error(`Could not import Markdown note "${file.name}".`, error);
      failures.push(`${file.name}: ${error.message}`);
    }
  }

  if (importedCount) {
    try {
      notesIndex = await fetchNotesIndex();
      if (page === "notes") renderNotesWorkspace();
    } catch (error) {
      console.error("Markdown notes imported, but the notes list could not be refreshed.", error);
      showToast(`Imported ${importedCount} note${importedCount === 1 ? "" : "s"}, but the notes list could not be refreshed: ${error.message}`);
      return;
    }
  }
  if (failures.length) {
    const skippedMessage = skippedCount ? ` ${skippedCount} non-Markdown file${skippedCount === 1 ? " was" : "s were"} skipped.` : "";
    showToast(`${importedCount} of ${markdownFiles.length} notes imported.${skippedMessage} ${failures[0]}`);
  } else {
    showToast(`${importedCount} Markdown note${importedCount === 1 ? "" : "s"} imported.${skippedCount ? ` ${skippedCount} non-Markdown file${skippedCount === 1 ? " was" : "s were"} skipped.` : ""}`);
  }
}

function openNoteMoveDialog(path) {
  const file = notesIndex.files.find((item) => item.path === path);
  if (!file) {
    showToast("That note could not be found.");
    return;
  }
  const form = app.querySelector("#note-move-dialog form");
  form.elements.source.value = path;
  form.elements.folder.value = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  form.querySelector("[data-move-note-name]").textContent = `Move “${file.name}” to a different folder.`;
  form.closest("dialog").showModal();
}

async function moveNoteFile(form) {
  const sourcePath = form.elements.source.value;
  const destinationFolder = form.elements.folder.value;
  if (!sourcePath || !await saveNoteBeforeChange()) return;

  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  let moved = false;
  try {
    const response = await fetch("/api/notes/move", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: sourcePath, folder: destinationFolder })
    });
    const data = await response.json();
    if (response.status === 404) {
      form.closest("dialog").close();
      await refreshNotesBrowser();
      showToast("The note or destination folder no longer exists. The file browser has been refreshed.");
      return;
    }
    if (!response.ok) throw new Error(data.error || `Note move failed with status ${response.status}.`);
    if (typeof data.path !== "string" || typeof data.content !== "string") {
      throw new Error("The server returned an invalid note move result.");
    }
    moved = true;
    form.closest("dialog").close();
    if (activeNotePath === sourcePath) {
      activeNotePath = data.path;
      activeNoteContent = data.content;
      noteIsDirty = false;
      noteMissingOnDisk = false;
    }
    const pinnedNotes = workspace.pinnedNotes.map((path) => path === sourcePath ? data.path : path);
    const pinsChanged = pinnedNotes.some((path, index) => path !== workspace.pinnedNotes[index]);
    workspace.pinnedNotes = pinnedNotes;
    currentNoteFolder = destinationFolder;
    resetNoteSearch();
    if (pinsChanged && !await persistWorkspace()) return;
    notesIndex = await fetchNotesIndex();
    renderNotesWorkspace();
    showToast("Note moved.");
  } catch (error) {
    console.error(moved ? "The note moved, but the notes workspace could not be refreshed." : "Could not move Markdown note.", error);
    showToast(moved ? `The note moved, but the notes workspace could not be refreshed: ${error.message}` : error.message);
  } finally {
    if (submitButton.isConnected) submitButton.disabled = false;
  }
}

async function deleteNoteFile(path) {
  const filename = path.split("/").pop()?.replace(/\.md$/i, "") || path;
  if (!await confirmAction("Delete note?", `Permanently delete "${filename}"? This cannot be undone.`, "Delete note")) return;
  if (activeNotePath === path && !await saveNoteBeforeChange()) return;
  try {
    const response = await fetch(`/api/notes/file?path=${encodeURIComponent(path)}`, { method: "DELETE" });
    const data = await response.json();
    if (response.status === 404) {
      await refreshNotesBrowser();
      showToast("The note was already removed outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    if (!response.ok) throw new Error(data.error || `Note deletion failed with status ${response.status}.`);
    if (activeNotePath === path) {
      activeNotePath = "";
      activeNoteContent = "";
      noteIsDirty = false;
      noteMissingOnDisk = false;
    }
    const pinnedNotes = workspace.pinnedNotes.filter((item) => item !== path);
    resetNoteSearch();
    notesIndex = await fetchNotesIndex();
    if (pinnedNotes.length !== workspace.pinnedNotes.length) {
      workspace.pinnedNotes = pinnedNotes;
      if (!await persistWorkspace()) return;
    }
    renderNotesWorkspace();
    showToast("Note deleted.");
  } catch (error) {
    console.error("Could not delete Markdown note.", error);
    showToast(error.message);
  }
}

async function deleteNoteFolder(path) {
  if (path.toLowerCase() === "archived") {
    showToast("The Archived folder is protected and cannot be deleted.");
    return;
  }
  const folderName = path.split("/").pop() || path;
  const folderPrefix = `${path}/`;
  const noteCount = notesIndex.files.filter((file) => file.path.startsWith(folderPrefix)).length;
  const folderCount = notesIndex.folders.filter((folder) => folder.startsWith(folderPrefix)).length;
  const contents = `${noteCount} ${noteCount === 1 ? "note" : "notes"} and ${folderCount} ${folderCount === 1 ? "subfolder" : "subfolders"}`;
  if (!await confirmAction("Delete folder?", `Permanently delete "${folderName}" and everything inside it, including ${contents}? This cannot be undone.`, "Delete folder")) return;
  const activeNoteIsInside = activeNotePath.startsWith(folderPrefix);
  if (activeNoteIsInside && !await saveNoteBeforeChange()) return;
  try {
    const response = await fetch(`/api/notes/folder?path=${encodeURIComponent(path)}`, { method: "DELETE" });
    const data = await response.json();
    if (response.status === 404) {
      await refreshNotesBrowser();
      showToast("The folder was already removed outside Fieldnotes. The file browser has been refreshed.");
      return;
    }
    if (!response.ok) throw new Error(data.error || `Folder deletion failed with status ${response.status}.`);
    if (activeNoteIsInside) {
      activeNotePath = "";
      activeNoteContent = "";
      noteIsDirty = false;
      noteMissingOnDisk = false;
    }
    if (currentNoteFolder === path || currentNoteFolder.startsWith(folderPrefix)) {
      currentNoteFolder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    }
    const pinnedNotes = workspace.pinnedNotes.filter((item) => item !== path && !item.startsWith(folderPrefix));
    const pinnedNoteFolders = workspace.pinnedNoteFolders.filter((item) => item !== path && !item.startsWith(folderPrefix));
    resetNoteSearch();
    notesIndex = await fetchNotesIndex();
    if (pinnedNotes.length !== workspace.pinnedNotes.length
      || pinnedNoteFolders.length !== workspace.pinnedNoteFolders.length) {
      workspace.pinnedNotes = pinnedNotes;
      workspace.pinnedNoteFolders = pinnedNoteFolders;
      if (!await persistWorkspace()) return;
    }
    renderNotesWorkspace();
    showToast("Folder and its contents deleted.");
  } catch (error) {
    console.error("Could not delete notes folder.", error);
    showToast(error.message);
  }
}

async function openNote(path) {
  if (activeNotePath && !await saveNoteBeforeChange()) return;
  try {
    const response = await fetch(`/api/notes/file?path=${encodeURIComponent(path)}`);
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 404) {
        await refreshNotesBrowser();
        showToast("That note was removed or moved outside Fieldnotes. The file browser has been refreshed.");
        return;
      }
      throw new Error(data.error || `Note request failed with status ${response.status}.`);
    }
    activeNotePath = data.path;
    activeNoteContent = data.content;
    noteIsDirty = false;
    noteMissingOnDisk = false;
    currentNoteFolder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    if (window.matchMedia("(max-width: 700px)").matches) noteBrowserVisible = false;
    resetNoteSearch();
    renderNotesWorkspace();
  } catch (error) {
    console.error("Could not open Markdown note.", error);
    showToast(error.message);
  }
}

function queueNoteImagePaste(files, error) {
  if (error) {
    console.error("Could not read a pasted image from the clipboard.", error);
    showToast(error.message);
    return;
  }
  const editor = noteEditor;
  const path = activeNotePath;
  if (!editor || !path) return;
  noteImageUploadPromise = noteImageUploadPromise.then(() => insertPastedImages(files, editor, path));
}

async function insertPastedImages(files, editor, path) {
  try {
    const images = [];
    for (const file of files) {
      const response = await fetch(`/api/notes/images?path=${encodeURIComponent(path)}`, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Image upload failed with status ${response.status}.`);
      if (typeof data.src !== "string") throw new Error("The server returned an invalid image reference.");
      images.push({ type: "image", attrs: { src: data.src, alt: "Pasted image" } });
    }
    if (editor !== noteEditor || activeNotePath !== path || editor.isDestroyed) {
      throw new Error("The note changed before its images could be inserted.");
    }
    if (!editor.chain().focus().insertContent(images).run()) {
      throw new Error("The editor could not insert the pasted images.");
    }
    showToast(`${images.length} ${images.length === 1 ? "image" : "images"} added to the note.`);
  } catch (error) {
    console.error("Could not paste images into the note.", error);
    showToast(error.message);
  }
}

async function saveActiveNote() {
  await noteImageUploadPromise;
  clearTimeout(noteSaveTimer);
  if (noteMissingOnDisk) return false;
  if (!activeNotePath || !noteIsDirty) return true;
  if (noteSavePromise) {
    try {
      await noteSavePromise;
    } catch {
      return false;
    }
    return noteIsDirty ? saveActiveNote() : true;
  }
  const path = activeNotePath;
  const content = activeNoteContent;
  const status = document.querySelector("#note-save-status");
  if (status) status.textContent = "Saving…";
  noteSavePromise = (async () => {
    const response = await fetch(`/api/notes/file?path=${encodeURIComponent(path)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content })
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || `Note save failed with status ${response.status}.`);
      error.status = response.status;
      throw error;
    }
  })();
  try {
    await noteSavePromise;
    if (activeNotePath === path && activeNoteContent === content) {
      noteIsDirty = false;
      if (status) status.textContent = "Saved";
    }
    return !noteIsDirty;
  } catch (error) {
    console.error("Could not save Markdown note.", error);
    if (error.status === 404) {
      noteMissingOnDisk = true;
      if (status) status.textContent = "Missing on disk — draft kept";
      showToast("This note was removed outside Fieldnotes. Your unsaved draft is still in the editor.");
      void refreshNotesBrowser();
    } else {
      if (status) status.textContent = "Save failed";
      showToast(error.message);
    }
    return false;
  } finally {
    noteSavePromise = null;
  }
}

async function downloadActiveNote() {
  if (!activeNotePath || (!noteMissingOnDisk && !await saveActiveNote())) return;
  const filename = activeNotePath.split("/").pop() || "note.md";
  const blob = new Blob([activeNoteContent], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pageHeading(kicker, title, description, action = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function getDailyFeaturedQuiz() {
  const activeClassIds = new Set(activeClasses().map((item) => item.id));
  const quizzes = quizLibrary.filter((quiz) => {
    const classId = workspace.quizClasses[quiz.id] ?? "";
    return !classId || activeClassIds.has(classId);
  });
  if (!quizzes.length) return null;
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  let hash = 2166136261;
  for (const character of dayKey) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return quizzes[(hash >>> 0) % quizzes.length];
}

function dashboardWeekDates() {
  const sunday = new Date();
  sunday.setHours(0, 0, 0, 0);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(sunday);
    date.setDate(sunday.getDate() + index);
    return date;
  });
}

function scrollDashboardWeekToToday(container) {
  if (!window.matchMedia("(max-width: 700px)").matches) return;
  requestAnimationFrame(() => {
    if (!container.isConnected) return;
    const today = container.querySelector(".dashboard-week-day.is-today");
    if (!today) return;
    const containerLeft = container.getBoundingClientRect().left;
    const paddingLeft = Number.parseFloat(getComputedStyle(container).paddingLeft) || 0;
    container.scrollLeft += today.getBoundingClientRect().left - containerLeft - paddingLeft;
  });
}

function renderDashboardWeek(events) {
  const dates = dashboardWeekDates();
  const today = dateKey(new Date());
  const classIds = new Set(activeClasses().map((item) => item.id));
  const daysMarkup = dates.map((date) => {
    const key = dateKey(date);
    const dayEvents = events.filter((item) => item.date === key && classIds.has(item.classId));
    const dueAssignments = workspace.assignments.filter((item) => item.dueDate === key && classIds.has(item.classId));
    const entries = [
      ...dayEvents.map((item) => ({
        type: "event",
        time: item.startTime,
        title: item.title,
        color: calendarClassColor(item.classId, item.classColor),
        item
      })),
      ...dueAssignments.map((item) => ({
        type: "assignment",
        time: "",
        title: item.title,
        color: calendarClassColor(item.classId),
        item
      }))
    ].slice(0, 3);
    const rows = entries.map((entry) => entry.type === "event"
      ? `<div class="dashboard-week-item dashboard-week-event" style="--course-color:${entry.color}" title="${escapeHtml(`${entry.item.className} · ${entry.item.startTime}–${entry.item.endTime}`)}"><span>${escapeHtml(entry.time)}</span><strong>${escapeHtml(entry.title)}</strong></div>`
      : `<button class="dashboard-week-item dashboard-week-assignment ${entry.item.done ? "is-done" : ""}" type="button" data-toggle-assignment="${escapeHtml(entry.id)}" style="--course-color:${entry.color}" title="${escapeHtml(className(entry.item.classId))} · assignment due"><span>${entry.item.done ? "Done" : "Due"}</span><strong>${escapeHtml(entry.title)}</strong></button>`
    ).join("");
    const remaining = dayEvents.length + dueAssignments.length - entries.length;
    return `<div class="dashboard-week-day ${key === today ? "is-today" : ""}">
      <div class="dashboard-week-day-heading"><strong>${date.toLocaleDateString(undefined, { weekday: "short" })}</strong><span>${date.getDate()}</span></div>
      <div class="dashboard-week-items">${rows || `<span class="dashboard-week-empty">—</span>`}${remaining > 0 ? `<small class="dashboard-week-more">+${remaining} more</small>` : ""}</div>
    </div>`;
  }).join("");
  return `<div class="dashboard-week-grid">${daysMarkup}</div>`;
}

async function loadDashboardWeek() {
  const requestId = ++dashboardWeekRequestId;
  const dates = dashboardWeekDates();
  const start = dateKey(dates[0]);
  const end = dateKey(dates[dates.length - 1]);
  try {
    const response = await fetch(`/api/calendar/events?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Weekly schedule request failed with status ${response.status}.`);
    if (!data || !Array.isArray(data.events)) throw new Error("The server returned an invalid weekly schedule.");
    if (requestId !== dashboardWeekRequestId || page !== "dashboard") return;
    const container = app.querySelector("[data-dashboard-week-content]");
    if (container) {
      container.innerHTML = renderDashboardWeek(data.events);
      scrollDashboardWeekToToday(container);
    }
  } catch (error) {
    if (requestId !== dashboardWeekRequestId || page !== "dashboard") return;
    console.error("Could not load the dashboard weekly schedule.", error);
    const container = app.querySelector("[data-dashboard-week-content]");
    if (container) container.innerHTML = `<p class="dashboard-week-error">Weekly schedule unavailable. <button class="text-button" type="button" data-retry-dashboard-week>Retry</button></p>`;
  }
}

function renderDashboardWidget(id, context) {
  const widget = `dashboard-widget${workspace.dashboardLayout.wide.includes(id) ? " is-wide" : ""}`;
  if (id === "featuredQuiz") {
    return `<section class="hero-card ${widget}" data-dashboard-widget="${id}"><div class="hero-copy"><div class="eyebrow">QUIZ LAB</div><h2>Make connections.<br>Know your stuff.</h2><p>A little practice today goes a long way in the field.</p>${context.featuredAction}</div><div class="hero-art" aria-hidden="true"><i class="hero-link link-a"></i><i class="hero-link link-b"></i><i class="hero-link link-c"></i><i class="hero-link link-d"></i><i class="hero-node node-a"></i><i class="hero-node node-b"></i><i class="hero-node node-c"></i><i class="hero-node node-d"></i><span class="hero-core">RJ</span></div></section>`;
  }
  if (id === "overviewStats") {
    const classes = activeClasses();
    return `<section class="stats-card ${widget}" data-dashboard-widget="${id}"><div class="stats-top"><span class="stats-label">Your class load</span><span class="stats-mark">⌁</span></div><div class="stats-number">${classes.length.toString().padStart(2, "0")}</div><div class="stats-detail">${classes.length === 1 ? "active class" : "active classes"}</div><div class="stats-rule"></div><div class="stats-metrics"><div class="stats-secondary"><span>Open assignments</span><strong>${context.pending.toString().padStart(2, "0")}</strong></div><div class="stats-secondary"><span>Due today</span><strong>${context.dueToday.toString().padStart(2, "0")}</strong></div><div class="stats-secondary"><span>Due this week</span><strong>${context.dueThisWeek.toString().padStart(2, "0")}</strong></div></div></section>`;
  }
  if (id === "weeklySchedule") {
    const dates = dashboardWeekDates();
    const range = `${dates[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${dates[6].toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
    return `<section class="section-card dashboard-week-widget ${widget}" data-dashboard-widget="${id}"><div class="section-heading"><div><h2>This week</h2><p>${range}</p></div><button class="text-button" type="button" data-view="calendar">Open calendar →</button></div><div class="dashboard-week-content" data-dashboard-week-content><div class="dashboard-week-loading">Loading your week…</div></div></section>`;
  }
  if (id === "upcomingAssignments") {
    return `<section class="section-card ${widget}" data-dashboard-widget="${id}"><div class="section-heading"><div><h2>On your radar</h2><p>Your next things to tackle.</p></div><button class="text-button" type="button" data-view="assignments">All assignments →</button></div><div class="assignment-list">${context.assignmentRows || `<div class="empty-state">Nothing due yet. Add an assignment to keep track of what’s next.</div>`}</div></section>`;
  }
  if (id === "classes") {
    return `<section class="section-card ${widget}" data-dashboard-widget="${id}"><div class="section-heading"><div><h2>Your courses</h2><p>A home for every course.</p></div><button class="text-button" type="button" data-view="classes">View all →</button></div><div class="class-list">${context.classRows || `<div class="empty-state">Add your first course to get organized.</div>`}</div></section>`;
  }
  if (id === "pinnedNotes") {
    const pinnedFolderPaths = [...workspace.pinnedNoteFolders]
      .sort((a, b) => Number(b === "Archived") - Number(a === "Archived"));
    const pinnedRows = [...pinnedFolderPaths.map((path) => {
      const name = path.split("/").pop() || path;
      const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "All notes";
      return `<div class="pinned-note-row"><button class="pinned-note-open" type="button" data-open-dashboard-folder="${escapeHtml(path)}"><span class="note-folder-icon" aria-hidden="true">▰</span><span class="pinned-note-copy"><strong>${escapeHtml(name)}</strong><small>${escapeHtml(parent)}</small></span><span aria-hidden="true">↗</span></button><button class="icon-button note-pin-button is-pinned" type="button" data-toggle-pinned-note-folder="${escapeHtml(path)}" aria-pressed="true" aria-label="Unpin folder ${escapeHtml(name)}" title="Unpin folder">★</button></div>`;
    }), ...workspace.pinnedNotes.map((path) => {
      const filename = path.split("/").pop()?.replace(/\.md$/i, "") || path;
      const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "All notes";
      return `<div class="pinned-note-row"><button class="pinned-note-open" type="button" data-open-dashboard-note="${escapeHtml(path)}"><span class="note-file-icon" aria-hidden="true">▤</span><span class="pinned-note-copy"><strong>${escapeHtml(filename)}</strong><small>${escapeHtml(folder)}</small></span><span aria-hidden="true">↗</span></button><button class="icon-button note-pin-button is-pinned" type="button" data-toggle-pinned-note="${escapeHtml(path)}" aria-pressed="true" aria-label="Unpin note ${escapeHtml(filename)}" title="Unpin note">★</button></div>`;
    })].slice(0, 5).join("");
    const pinnedCount = workspace.pinnedNotes.length + workspace.pinnedNoteFolders.length;
    return `<section class="section-card ${widget}" data-dashboard-widget="${id}"><div class="section-heading"><div><h2>Pinned notes & folders</h2><p>${pinnedCount ? "Your most-used references." : "Keep important references close."}</p></div><button class="text-button" type="button" data-view="notes">Browse notes →</button></div><div class="pinned-notes-list">${pinnedRows || `<div class="empty-state">Pin a note or folder with the ☆ button in Notes.</div>`}</div></section>`;
  }
  if (id === "quickActions") {
    return `<section class="section-card ${widget}" data-dashboard-widget="${id}"><div class="section-heading"><div><h2>Quick actions</h2><p>Jump back into your study tools.</p></div></div><div class="dashboard-quick-actions"><button type="button" data-view="quizzes"><span>⌁</span><strong>Quiz lab</strong><small>Practice or build a quiz</small></button><button type="button" data-view="notes"><span>▤</span><strong>Notes</strong><small>Review your study notes</small></button><button type="button" data-view="calendar"><span>▦</span><strong>Calendar</strong><small>See your schedule</small></button><button type="button" data-view="assignments"><span>◷</span><strong>Assignments</strong><small>Track what’s due</small></button></div></section>`;
  }
  return "";
}

function renderDashboard() {
  const classes = activeClasses();
  const classIds = new Set(classes.map((item) => item.id));
  const openAssignments = workspace.assignments.filter((item) => !item.done && classIds.has(item.classId));
  const week = dashboardWeekDates();
  const today = dateKey(new Date());
  const weekStart = dateKey(week[0]);
  const weekEnd = dateKey(week[6]);
  const dueToday = openAssignments.filter((item) => item.dueDate === today).length;
  const dueThisWeek = openAssignments.filter((item) => item.dueDate && item.dueDate >= weekStart && item.dueDate <= weekEnd).length;
  const featuredQuiz = getDailyFeaturedQuiz();
  const featuredAction = featuredQuiz
    ? `<button class="button button-primary button-small" data-start-quiz="${escapeHtml(featuredQuiz.id)}">Practice today's quiz <span>↗</span></button>`
    : `<button class="button button-primary button-small" data-view="quizzes">Browse quizzes <span>↗</span></button>`;
  const classRows = classes.slice(0, 4).map((item, index) => `
    <div class="class-row"><span class="class-swatch" style="--course-color:${classColor(item, index)}"></span><div class="class-row-copy"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.instructor || item.details || "Class workspace")}</span></div><span class="class-count">${workspace.assignments.filter((a) => a.classId === item.id && !a.done).length} OPEN</span></div>
  `).join("");
  const assignmentRows = sortedAssignments().filter((item) => classIds.has(item.classId)).slice(0, 5).map((item) => {
    const dateClass = item.dueDate && new Date(`${item.dueDate}T00:00:00`) - new Date(new Date().toDateString()) <= 2 * 86400000 ? "soon" : "";
    return `<div class="assignment-row"><button class="check-button ${item.done ? "done" : ""}" data-toggle-assignment="${escapeHtml(item.id)}" aria-label="${item.done ? "Mark incomplete" : "Mark complete"}">${item.done ? "✓" : ""}</button><div class="assignment-info"><div class="assignment-title ${item.done ? "done-text" : ""}">${escapeHtml(item.title)}</div><div class="assignment-meta">${escapeHtml(className(item.classId))}</div></div><span class="due-pill ${dateClass}">${escapeHtml(formatDueDate(item.dueDate))}</span></div>`;
  }).join("");
  const context = { pending: openAssignments.length, dueToday, dueThisWeek, featuredAction, classRows, assignmentRows };
  const visibleWidgets = workspace.dashboardLayout.order.filter((id) => !workspace.dashboardLayout.hidden.includes(id));
  const widgetMarkup = visibleWidgets.map((id) => renderDashboardWidget(id, context)).join("");

  app.innerHTML = `
    <div class="eyebrow">YOUR STUDY DASHBOARD</div>
    <div class="page-heading dashboard-page-heading"><div><h1>Your study space.</h1><p>Keep classes tidy, track what’s due, and make time to practice.</p></div></div>
    <div class="dashboard-grid">${widgetMarkup || `<section class="section-card dashboard-empty"><h2>Your dashboard is clear.</h2><p>Choose widgets in Settings to bring your study tools back here.</p><button class="button button-primary button-small" type="button" data-view="settings">Open settings <span>↗</span></button></section>`}</div>`;
  if (visibleWidgets.includes("weeklySchedule")) void loadDashboardWeek();
}

function renderDashboardWidgetControls() {
  const controls = document.querySelector("#dashboard-widget-controls");
  if (!controls) return;
  const layout = workspace.dashboardLayout;
  controls.innerHTML = layout.order.map((id, index) => {
    const widget = DASHBOARD_WIDGETS.find((item) => item.id === id);
    if (!widget) return "";
    return `<div class="dashboard-widget-control">
      <div class="dashboard-widget-control-copy"><strong>${escapeHtml(widget.title)}</strong><small>${escapeHtml(widget.description)}</small></div>
      <label class="dashboard-widget-option"><input type="checkbox" data-dashboard-widget-id="${id}" data-dashboard-widget-setting="visible" ${layout.hidden.includes(id) ? "" : "checked"}> Show</label>
      <label class="dashboard-widget-option"><input type="checkbox" data-dashboard-widget-id="${id}" data-dashboard-widget-setting="wide" ${layout.wide.includes(id) ? "checked" : ""}> Full width</label>
      <div class="dashboard-widget-move">
        <button class="icon-button" type="button" data-move-dashboard-widget="${id}" data-move-direction="up" aria-label="Move ${escapeHtml(widget.title)} up" ${index === 0 ? "disabled" : ""}>↑</button>
        <button class="icon-button" type="button" data-move-dashboard-widget="${id}" data-move-direction="down" aria-label="Move ${escapeHtml(widget.title)} down" ${index === layout.order.length - 1 ? "disabled" : ""}>↓</button>
      </div>
    </div>`;
  }).join("");
}

function saveDashboardLayout(refreshControls = false) {
  const save = async () => {
    try {
      const response = await fetch("/api/settings/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dashboardLayout: workspace.dashboardLayout })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the dashboard layout.");
      if (Number.isInteger(data.revision)) workspace.revision = data.revision;
      if (page === "dashboard") renderDashboard();
      if (refreshControls) renderDashboardWidgetControls();
      return true;
    } catch (error) {
      console.error("Could not save dashboard layout.", error);
      showErrorToast(error.message);
      renderDashboardWidgetControls();
      return false;
    }
  };
  dashboardLayoutSaveQueue = dashboardLayoutSaveQueue.then(save, save);
  return dashboardLayoutSaveQueue;
}

async function moveDashboardWidget(widgetId, direction) {
  const order = [...workspace.dashboardLayout.order];
  const index = order.indexOf(widgetId);
  const destination = index + (direction === "up" ? -1 : 1);
  if (index < 0 || destination < 0 || destination >= order.length) return;
  [order[index], order[destination]] = [order[destination], order[index]];
  workspace.dashboardLayout = { ...workspace.dashboardLayout, order };
  await saveDashboardLayout(true);
}

function renderClasses() {
  const archived = classArchiveView === "archived";
  const items = archived ? archivedClasses() : activeClasses();
  const cards = items.map((item, index) => {
    const open = workspace.assignments.filter((a) => a.classId === item.id && !a.done).length;
    const assignments = workspace.assignments.filter((assignment) => assignment.classId === item.id).length;
    const quizzes = workspace.quizzes.filter((quiz) => workspace.quizClasses[quiz.id] === item.id).length;
    const primaryAction = archived
      ? `<button class="icon-button course-restore-button" type="button" data-unarchive-class="${escapeHtml(item.id)}" aria-label="Restore ${escapeHtml(item.name)}" title="Restore class"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h16V20H4zM3 4h18v3.5H3z"/><path d="M12 17V11m-3 3 3-3 3 3"/></svg></button>`
      : `<button class="icon-button course-archive-button" type="button" data-archive-class="${escapeHtml(item.id)}" aria-label="Archive ${escapeHtml(item.name)}" title="Archive class"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h16V20H4zM3 4h18v3.5H3zM9 11h6v3H9z"/></svg></button>`;
    const status = archived ? `<span class="course-archive-status">ARCHIVED</span>` : "";
    const summary = archived
      ? `${assignments} assignments · ${quizzes} quizzes retained`
      : `${open} OPEN · ${quizzes} QUIZZES`;
    const details = item.details?.trim()
      ? item.details
      : archived
        ? "Course materials are preserved in Archived notes."
        : "No room or details added";
    const cardMeta = archived
      ? `<div class="course-card-meta"><div><span>Assignments</span><strong>${assignments}</strong></div><div><span>Quizzes</span><strong>${quizzes}</strong></div></div>`
      : `<div class="course-card-meta"><div><span>Open assignments</span><strong>${open}</strong></div><div><span>Quizzes</span><strong>${quizzes}</strong></div></div>`;
    return `<article class="course-card"><div class="course-accent" style="--course-color:${classColor(item, index)}"></div><div class="course-card-body"><div class="course-card-top"><div class="course-card-heading">${status}<h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.instructor || "Instructor not added")}</p></div><div class="row-actions">${primaryAction}${archived ? "" : `<button class="icon-button" data-edit-class="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.name)}">✎</button>`}<button class="icon-button" data-delete-class="${escapeHtml(item.id)}" aria-label="Delete ${escapeHtml(item.name)}">×</button></div></div><div class="course-card-details">${escapeHtml(details)}</div>${cardMeta}</div></article>`;
  }).join("");
  const action = archived ? "" : `<button class="button button-primary" data-add-class>＋ Add a course</button>`;
  const emptyMessage = archived
    ? "No archived courses. Archive a course when you finish the semester."
    : "No courses here yet. Add a course to start organizing your semester.";
  app.innerHTML = `${pageHeading("YOUR COURSE LIST", "My courses.", "A tidy place for the courses you’re taking.", action)}
    <div class="course-archive-switch" role="group" aria-label="Course archive view"><button class="button button-small ${archived ? "button-quiet" : "button-primary"}" type="button" data-class-archive-view="active" aria-pressed="${!archived}">Active (${activeClasses().length})</button><button class="button button-small ${archived ? "button-primary" : "button-quiet"}" type="button" data-class-archive-view="archived" aria-pressed="${archived}">Archived (${archivedClasses().length})</button></div>
    <div class="course-grid">${cards || `<div class="section-card empty-state">${emptyMessage}</div>`}</div>`;
}

function renderAssignments() {
  const classes = activeClasses();
  const classIds = new Set(classes.map((item) => item.id));
  const assignments = sortedAssignments().filter((item) => classIds.has(item.classId));
  const renderAssignmentRow = (item) => {
    let link = null;
    if (item.link) {
      try {
        const url = new URL(item.link);
        if (url.protocol === "http:" || url.protocol === "https:") link = url;
      } catch (error) {
        console.warn("An assignment has an invalid saved link.", error);
      }
    }
    return `<div class="assignment-page-row">
      <button class="check-button ${item.done ? "done" : ""}" data-toggle-assignment="${escapeHtml(item.id)}" aria-label="${item.done ? "Mark incomplete" : "Mark complete"}">${item.done ? "✓" : ""}</button>
      <div class="assignment-info">
        <div class="assignment-title ${item.done ? "done-text" : ""}">${escapeHtml(item.title)}</div>
        ${item.notes ? `<p class="assignment-note">${escapeHtml(item.notes)}</p>` : ""}
        ${link ? `<a class="assignment-link" href="${escapeHtml(link.href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(item.link)}">Open link ↗</a>` : ""}
      </div>
      <span class="due-pill">${escapeHtml(formatDueDate(item.dueDate))}</span>
      <div class="row-actions">
        <button class="icon-button" data-edit-assignment="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.title)}" title="Edit assignment">✎</button>
        <button class="icon-button" data-delete-assignment="${escapeHtml(item.id)}" aria-label="Delete ${escapeHtml(item.title)}" title="Delete assignment">×</button>
      </div>
    </div>`;
  };
  const groups = classes.flatMap((item, index) => {
    const classAssignments = assignments.filter((assignment) => assignment.classId === item.id);
    if (!classAssignments.length) return [];
    const rows = classAssignments.map(renderAssignmentRow).join("");
    const count = classAssignments.length;
    return [`<section class="assignment-class-group">
      <header class="assignment-class-heading">
        <span class="class-swatch" style="--course-color:${classColor(item, index)}"></span>
        <div class="assignment-class-heading-copy"><h2>${escapeHtml(item.name)}</h2><span class="assignment-class-count">${count} ${count === 1 ? "assignment" : "assignments"}</span></div>
      </header>
      <div class="assignment-class-rows">${rows || `<p class="assignment-class-empty">No assignments for this course yet.</p>`}</div>
    </section>`];
  });
  const knownClassIds = new Set(workspace.classes.map((item) => item.id));
  const ungroupedAssignments = assignments.filter((item) => !knownClassIds.has(item.classId));
  if (ungroupedAssignments.length) {
    groups.push(`<section class="assignment-class-group">
      <header class="assignment-class-heading"><div class="assignment-class-heading-copy"><h2>Other assignments</h2><span class="assignment-class-count">${ungroupedAssignments.length} ${ungroupedAssignments.length === 1 ? "assignment" : "assignments"}</span></div></header>
      <div class="assignment-class-rows">${ungroupedAssignments.map(renderAssignmentRow).join("")}</div>
    </section>`);
  }
  const action = classes.length ? `<button class="button button-primary" data-add-assignment>＋ Add an assignment</button>` : "";
  const emptyMessage = classes.length
    ? "No assignments yet. Add one to organize it under a course."
    : "No assignments yet. Add a course first, then add your upcoming work here.";
  app.innerHTML = `${pageHeading("THE LITTLE THINGS ADD UP", "Assignments.", "Keep due dates in sight and check things off as you go.", action)}
    <div class="assignment-page-list">${groups.join("") || `<div class="section-card empty-state assignment-empty-state">${emptyMessage}</div>`}</div>`;
}

function readQuizDrafts() {
  return workspace.quizDrafts;
}

async function writeQuizDrafts(drafts) {
  workspace.quizDrafts = drafts;
  return persistWorkspace();
}

function renderQuizDrafts() {
  const drafts = readQuizDrafts();
  if (!drafts.length) return "";
  const cards = drafts.map((draft) => `
    <article class="quiz-draft-card">
      <div class="quiz-draft-copy"><strong>${escapeHtml(draft.title || "Untitled quiz draft")}</strong><span>${draft.questions.length} ${draft.questions.length === 1 ? "question" : "questions"} · Saved ${escapeHtml(new Date(draft.savedAt || Date.now()).toLocaleString())}</span></div>
      <div class="quiz-draft-actions"><button class="button button-primary button-small" type="button" data-resume-quiz-draft="${escapeHtml(draft.id)}">Continue editing</button><button class="button button-danger button-small" type="button" data-delete-quiz-draft="${escapeHtml(draft.id)}">Delete draft</button></div>
    </article>`).join("");
  return `<section class="quiz-drafts section-card"><div class="section-heading"><div><h2>Quiz drafts</h2><p>Saved to your study workspace. Continue writing whenever you’re ready.</p></div></div><div class="quiz-draft-list">${cards}</div></section>`;
}

function quizFingerprint(quiz) {
  const serialized = JSON.stringify(quiz);
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function createEmptyQuizAnswers(quiz) {
  return quiz.questions.map((question) => ({
    value: question.type === "multiple-select" ? [] : "",
    manualCorrect: null
  }));
}

function readPausedQuizRuns() {
  return workspace.pausedQuizRuns;
}

function getPausedQuizProgress(quiz) {
  const progress = readPausedQuizRuns()[quiz.id];
  if (!progress || progress.fingerprint !== quizFingerprint(quiz)
    || !Number.isInteger(progress.index) || progress.index < 0 || progress.index >= quiz.questions.length
    || !Array.isArray(progress.answers) || progress.answers.length !== quiz.questions.length) {
    return null;
  }
  return progress;
}

async function writePausedQuizProgress(quizId, progress) {
  try {
    const response = await fetch("/api/quizzes/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quizId, progress })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not save quiz progress.");
    const runs = readPausedQuizRuns();
    if (progress) runs[quizId] = progress;
    else delete runs[quizId];
    if (Number.isInteger(data.revision)) workspace.revision = data.revision;
    return true;
  } catch (error) {
    console.error("Could not save quiz progress.", error);
    showErrorToast(error.message);
    return false;
  }
}

async function clearPausedQuizProgress(quizId) {
  if (!readPausedQuizRuns()[quizId]) return true;
  return writePausedQuizProgress(quizId, null);
}

function renderQuizzes() {
  const classes = quizArchiveView === "archived" ? archivedClasses() : activeClasses();
  const classIds = new Set(classes.map((item) => item.id));
  const visibleQuizzes = quizLibrary.filter((quiz) => {
    const assignedClass = workspace.classes.find((item) => item.id === workspace.quizClasses[quiz.id]);
    return assignedClass
      ? classIds.has(assignedClass.id)
      : quizArchiveView === "active";
  });
  if (quizClassFilter !== "all" && quizClassFilter !== "unassigned"
    && !classes.some((item) => item.id === quizClassFilter)) {
    quizClassFilter = "all";
  }
  const filterOptions = [
    `<option value="all" ${quizClassFilter === "all" ? "selected" : ""}>All courses</option>`,
    ...(quizArchiveView === "active" ? [`<option value="unassigned" ${quizClassFilter === "unassigned" ? "selected" : ""}>Unassigned</option>`] : []),
    ...classes.map((item) => `<option value="${escapeHtml(item.id)}" ${quizClassFilter === item.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`)
  ].join("");
  const filteredQuizzes = visibleQuizzes.filter((quiz) => {
    const assignedClass = workspace.quizClasses[quiz.id] ?? "";
    if (quizClassFilter === "all") return true;
    if (quizClassFilter === "unassigned") return !assignedClass;
    return assignedClass === quizClassFilter;
  });
  const renderQuizCard = (quiz) => {
    const assignedClass = workspace.quizClasses[quiz.id] ?? "";
    const quizClass = workspace.classes.find((item) => item.id === assignedClass);
    const bestResult = workspace.bestQuizResults[quiz.id];
    const pausedProgress = getPausedQuizProgress(quiz);
    const badgeLabel = quizClass?.name || quiz.category || "Practice quiz";
    const quizStatus = pausedProgress
      ? { label: "In progress", className: "is-in-progress" }
      : bestResult
        ? { label: "Complete", className: "is-complete" }
        : { label: "Not started", className: "is-not-started" };
    const classOptions = workspace.classes
      .filter((item) => !item.archived || quizArchiveView === "archived")
      .map((item) => `<option value="${escapeHtml(item.id)}" ${assignedClass === item.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("");
    const cardClass = quizClass ? " has-class-color" : "";
    const cardStyle = quizClass ? ` style="--course-color:${classColor(quizClass)}"` : "";
    const bestResultPercent = bestResult ? quizScorePercent(bestResult) : null;
    const bestResultButton = bestResult
      ? `<button class="button button-quiet button-small quiz-best-result-button" data-view-best-result="${escapeHtml(quiz.id)}">View best · ${bestResult.correct}/${bestResult.total}${bestResultPercent === null ? "" : ` · ${bestResultPercent}%`}</button>`
      : "";
    const exporter = typeof quiz.exportedBy === "string" && quiz.exportedBy.trim()
      ? `<div class="quiz-exported-by">Exported by ${escapeHtml(quiz.exportedBy)}</div>`
      : "";
    const practiceActions = pausedProgress
      ? `<button class="button button-primary button-small quiz-resume-button" data-resume-quiz="${escapeHtml(quiz.id)}">Resume quiz <span>↗</span></button><button class="button button-quiet button-small" data-start-quiz="${escapeHtml(quiz.id)}">Start over</button>`
      : `<button class="button button-primary button-small" data-start-quiz="${escapeHtml(quiz.id)}">Start practice <span>↗</span></button>`;
    return `<article class="quiz-card${cardClass}"${cardStyle}><div class="quiz-card-labels"><div class="quiz-tag">${escapeHtml(badgeLabel)}</div><span class="quiz-status ${quizStatus.className}">${quizStatus.label}</span></div><h3>${escapeHtml(quiz.title)}</h3><p>${escapeHtml(quiz.description || "A quick practice session to help it stick.")}</p><div class="quiz-meta"><span>${quiz.questions.length} QUESTIONS</span><span>·</span><span>SELF-PACED</span></div>${exporter}<div class="quiz-assignment"><label>Course<select data-quiz-class="${escapeHtml(quiz.id)}"><option value="">Unassigned</option>${classOptions}</select></label></div><div class="quiz-card-actions">${practiceActions}<button class="button button-quiet button-small" data-edit-quiz="${escapeHtml(quiz.id)}">Edit</button></div><div class="quiz-card-secondary-actions"><button class="button button-quiet button-small" data-export-quiz="${escapeHtml(quiz.id)}">↓ Export .quiz</button>${bestResultButton}<button class="button button-danger button-small" data-delete-quiz="${escapeHtml(quiz.id)}" aria-label="Delete ${escapeHtml(quiz.title)}">Delete</button></div>${quiz.answerKeyNote ? `<div class="quiz-warning">${escapeHtml(quiz.answerKeyNote)}</div>` : ""}</article>`;
  };
  const cards = filteredQuizzes.map(renderQuizCard).join("");
  const emptyMessage = visibleQuizzes.length
    ? "No quizzes match this class category."
    : quizArchiveView === "archived"
      ? "No quizzes are assigned to archived classes."
      : "No quizzes available. Import a .quiz or .json file below.";
  const quizGroups = quizClassFilter === "all"
    ? classes.map((item) => ({
      key: `class-${item.id}`,
      name: item.name,
      classItem: item,
      quizzes: filteredQuizzes.filter((quiz) => workspace.quizClasses[quiz.id] === item.id)
    })).filter((group) => group.quizzes.length)
    : [];
  const knownClassIds = new Set(workspace.classes.map((item) => item.id));
  const unassignedQuizzes = filteredQuizzes.filter((quiz) => !knownClassIds.has(workspace.quizClasses[quiz.id] ?? ""));
  if (quizClassFilter === "all" && unassignedQuizzes.length) {
    quizGroups.push({
      key: "unassigned",
      name: "Unassigned",
      classItem: null,
      quizzes: unassignedQuizzes
    });
  }
  const groupedCards = quizGroups.map((group) => {
    const collapsed = collapsedQuizClassGroups.has(group.key);
    const sectionId = `quiz-class-group-${group.key}`;
    const classSwatch = group.classItem
      ? `<span class="class-swatch" aria-hidden="true"></span>`
      : `<span class="quiz-class-group-neutral" aria-hidden="true">⌁</span>`;
    const classStyle = group.classItem ? ` style="--course-color:${classColor(group.classItem)}"` : "";
    return `<section class="quiz-class-group">
      <h2 class="quiz-class-group-heading"><button class="quiz-class-group-toggle" type="button" data-toggle-quiz-class="${escapeHtml(group.key)}" aria-expanded="${!collapsed}" aria-controls="${escapeHtml(sectionId)}"${classStyle}>
        ${classSwatch}<span class="quiz-class-group-name">${escapeHtml(group.name)}</span><span class="quiz-class-group-rule" aria-hidden="true"></span><span class="quiz-class-group-count">${group.quizzes.length} ${group.quizzes.length === 1 ? "quiz" : "quizzes"}</span><span class="quiz-class-group-chevron" aria-hidden="true">${collapsed ? "›" : "⌄"}</span>
      </button></h2>
      <div id="${escapeHtml(sectionId)}" class="quiz-grid quiz-class-group-grid"${collapsed ? " hidden" : ""}>${group.quizzes.map(renderQuizCard).join("")}</div>
    </section>`;
  }).join("");
  const emptyState = `<div class="section-card empty-state">${emptyMessage}</div>`;
  const quizContent = quizClassFilter === "all"
    ? `<div class="quiz-class-groups">${groupedCards || emptyState}</div>`
    : `<div class="quiz-grid">${cards || emptyState}</div>`;
  const filteredClass = classes.find((item) => item.id === quizClassFilter);
  const filteredClassQuizzes = filteredClass
    ? quizLibrary.filter((quiz) => workspace.quizClasses[quiz.id] === filteredClass.id)
    : [];
  const bulkDeleteButton = filteredClass && filteredClassQuizzes.length
    ? `<button class="button button-danger button-small" type="button" data-delete-class-quizzes="${escapeHtml(filteredClass.id)}">Delete all ${filteredClassQuizzes.length} ${filteredClassQuizzes.length === 1 ? "quiz" : "quizzes"} for ${escapeHtml(filteredClass.name)}</button>`
    : "";
  const actions = quizArchiveView === "active"
    ? `<div class="quiz-page-actions"><button class="button button-primary" type="button" data-create-manual-quiz>＋ Create quiz</button><button class="button button-quiet" type="button" data-open-quiz-import>Import quiz <span>↗</span></button><button class="button button-quiet" type="button" data-quiz-help>How to create & add a quiz</button></div>`
    : "";
  const archiveButton = quizArchiveView === "active"
    ? `<button class="button button-quiet button-small" type="button" data-toggle-quiz-archive>Show archived quizzes</button>`
    : `<button class="button button-quiet button-small" type="button" data-toggle-quiz-archive>Show active quizzes</button>`;
  app.innerHTML = `${pageHeading("PRACTICE MAKES IT STICK", "Quiz lab.", "Low-pressure practice to help the ideas click.", actions)}
    ${renderQuizDrafts()}
    <div class="quiz-filter-bar"><label>Course category<select id="quiz-class-filter">${filterOptions}</select></label>${bulkDeleteButton}${archiveButton}</div>
    ${quizContent}`;
}

function renderQuizQuestionEditor(question, index) {
  const isManualReview = question.manualReview === true;
  const options = Array.isArray(question.options) ? question.options : [];
  const answer = Array.isArray(question.answer) ? question.answer.join("\n") : question.answer ?? "";
  const maxSelections = Number.isInteger(question.maxSelections) ? question.maxSelections : "";
  const summary = question.text?.trim() || "New question";
  return `<details class="quiz-editor-question" data-quiz-question>
    <summary>
      <span class="quiz-question-summary-number">QUESTION ${index + 1}</span>
      <span class="quiz-question-summary-text" data-question-summary>${escapeHtml(summary)}</span>
      <span class="quiz-question-chevron" aria-hidden="true">⌄</span>
    </summary>
    <fieldset class="quiz-editor-question-fields">
      <label>Question text<textarea data-question-text rows="2" required>${escapeHtml(question.text ?? "")}</textarea></label>
      <label>Question type<select data-question-type>
        <option value="multiple-choice" ${question.type === "multiple-choice" ? "selected" : ""}>Multiple choice</option>
        <option value="multiple-select" ${question.type === "multiple-select" ? "selected" : ""}>Select all that apply</option>
        <option value="boolean" ${question.type === "boolean" ? "selected" : ""}>True / false</option>
        <option value="short-answer" ${question.type === "short-answer" ? "selected" : ""}>Short answer</option>
      </select></label>
      <label class="question-options-row">Options<textarea data-question-options rows="3" placeholder="One option per line">${escapeHtml(options.join("\n"))}</textarea><span class="form-hint">Enter one choice per line.</span></label>
      <label class="question-max-selections-row">Maximum selections <span class="optional">(optional)</span><input data-question-max-selections type="number" min="1" step="1" value="${escapeHtml(maxSelections)}" placeholder="No limit"><span class="form-hint">Leave blank to allow unlimited selections.</span></label>
      <label class="question-answer-row">Correct answer<input data-question-choice-answer value="${escapeHtml(Array.isArray(question.answer) ? question.answer[0] ?? "" : question.answer ?? "")}" placeholder="Must match one option exactly"></label>
      <label class="question-answer-row">Correct answers<textarea data-question-multi-answer rows="3" placeholder="One correct option per line">${escapeHtml(Array.isArray(question.answer) ? question.answer.join("\n") : "")}</textarea><span class="form-hint">Enter every correct option exactly as it appears above, one per line.</span></label>
      <label class="question-answer-row">Correct answer<select data-question-boolean-answer><option value="True" ${question.answer === "True" ? "selected" : ""}>True</option><option value="False" ${question.answer === "False" ? "selected" : ""}>False</option></select></label>
      <label class="question-answer-row">Accepted answers<textarea data-question-short-answer rows="2" placeholder="One accepted answer per line">${escapeHtml(answer)}</textarea><span class="form-hint">Answer matching ignores case and punctuation.</span></label>
      <label class="question-review-toggle"><input data-question-manual type="checkbox" ${isManualReview ? "checked" : ""}> Learner will self-review this question</label>
      <label class="question-review-prompt-row">Self-review prompt<textarea data-question-review-prompt rows="2" placeholder="What should the learner check?">${escapeHtml(question.reviewPrompt ?? "")}</textarea></label>
      <label>Image file path <span class="optional">(optional)</span><input data-question-image value="${escapeHtml(question.image ?? "")}" placeholder="network-topologies.png"></label>
      <div class="quiz-image-upload">
        <input class="quiz-image-file-input" data-question-image-file type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp">
        <button class="button button-quiet button-small" type="button" data-upload-quiz-image>Choose image from device</button>
        <span class="form-hint" data-question-image-upload-status>Upload an image directly to this quiz.</span>
      </div>
      <label class="quiz-image-alt-row">Image description <span class="optional">(required when image is set)</span><input data-question-image-alt value="${escapeHtml(question.imageAlt ?? "")}" placeholder="Describe what the image shows"></label>
      <label>Explanation <span class="optional">(optional)</span><textarea data-question-explanation rows="2">${escapeHtml(question.explanation ?? "")}</textarea></label>
      <div class="quiz-editor-question-actions">
        <button class="button button-danger button-small" type="button" data-remove-quiz-question>Remove question</button>
        <button class="button button-primary button-small" type="button" data-save-quiz-question>Save question</button>
      </div>
    </fieldset>
  </details>`;
}

function updateQuizQuestionEditorFields(card) {
  const type = card.querySelector("[data-question-type]").value;
  const manual = card.querySelector("[data-question-manual]").checked;
  card.querySelector(".question-options-row").hidden = type === "short-answer";
  card.querySelector(".question-max-selections-row").hidden = type !== "multiple-select";
  updateQuizMaxSelectionsLimit(card);
  card.querySelector("[data-question-choice-answer]").closest("label").hidden = type !== "multiple-choice" || manual;
  card.querySelector("[data-question-multi-answer]").closest("label").hidden = type !== "multiple-select" || manual;
  card.querySelector("[data-question-boolean-answer]").closest("label").hidden = type !== "boolean" || manual;
  card.querySelector("[data-question-short-answer]").closest("label").hidden = type !== "short-answer" || manual;
  card.querySelector(".question-review-prompt-row").hidden = !manual;
  updateQuizImageAltField(card);
}

function updateQuizImageAltField(card) {
  const imagePath = card.querySelector("[data-question-image]").value.trim();
  const imageAlt = card.querySelector("[data-question-image-alt]");
  const missingDescription = Boolean(imagePath) && !imageAlt.value.trim();
  imageAlt.closest("label").classList.toggle("image-alt-missing", missingDescription);
  imageAlt.setAttribute("aria-invalid", String(missingDescription));
}

function updateQuizMaxSelectionsLimit(card) {
  const maxInput = card.querySelector("[data-question-max-selections]");
  if (!maxInput) return;
  const optionCount = card.querySelector("[data-question-options]")
    .value.split("\n").map((option) => option.trim()).filter(Boolean)
    .filter((option, index, options) => options.indexOf(option) === index).length;
  if (optionCount > 0) maxInput.max = String(optionCount);
  else maxInput.removeAttribute("max");
}

function readQuizQuestionEditor(card) {
  const type = card.querySelector("[data-question-type]").value;
  const text = card.querySelector("[data-question-text]").value.trim();
  const manualReview = card.querySelector("[data-question-manual]").checked;
  let originalQuestion = {};
  try {
    originalQuestion = JSON.parse(card.dataset.originalQuestion || "{}");
  } catch (error) {
    console.error("Could not read the quiz question being edited.", error);
  }
  const question = {
    ...originalQuestion,
    type,
    text,
    explanation: card.querySelector("[data-question-explanation]").value.trim()
  };
  delete question.options;
  delete question.answer;
  delete question.manualReview;
  delete question.reviewPrompt;
  delete question.image;
  delete question.imageAlt;
  delete question.maxSelections;
  if (type !== "short-answer") {
    question.options = type === "boolean"
      ? ["True", "False"]
      : card.querySelector("[data-question-options]").value.split("\n").map((option) => option.trim()).filter(Boolean);
  }
  if (manualReview) {
    question.manualReview = true;
    question.reviewPrompt = card.querySelector("[data-question-review-prompt]").value.trim();
  } else if (type === "multiple-choice") {
    question.answer = card.querySelector("[data-question-choice-answer]").value.trim();
  } else if (type === "multiple-select") {
    question.answer = card.querySelector("[data-question-multi-answer]").value.split("\n").map((answer) => answer.trim()).filter(Boolean);
  } else if (type === "boolean") {
    question.answer = card.querySelector("[data-question-boolean-answer]").value;
  } else {
    const answers = card.querySelector("[data-question-short-answer]").value.split("\n").map((answer) => answer.trim()).filter(Boolean);
    question.answer = answers.length === 1 ? answers[0] : answers;
  }
  if (type === "multiple-select") {
    const maxSelectionsValue = card.querySelector("[data-question-max-selections]").value.trim();
    if (maxSelectionsValue) question.maxSelections = Number(maxSelectionsValue);
  }
  const image = card.querySelector("[data-question-image]").value.trim();
  const imageAlt = card.querySelector("[data-question-image-alt]").value.trim();
  if (image) {
    question.image = image.replace(/\\/g, "/").replace(/^\/+/, "");
    question.imageAlt = imageAlt;
  }
  return question;
}

function validateQuizQuestion(question) {
  if (!question.text) return "Enter question text.";
  if (question.type === "multiple-choice") {
    if (question.options.length < 2 || new Set(question.options).size !== question.options.length) {
      return "Multiple-choice questions need at least two unique options.";
    }
    if (!question.manualReview && !question.options.includes(question.answer)) {
      return "The correct answer must match one of the options exactly.";
    }
  } else if (question.type === "multiple-select") {
    if (question.options.length < 2 || new Set(question.options).size !== question.options.length) {
      return "Select-all questions need at least two unique options.";
    }
    if (question.maxSelections != null
      && (!Number.isInteger(question.maxSelections) || question.maxSelections < 1 || question.maxSelections > question.options.length)) {
      return "Maximum selections must be a whole number from 1 to the number of options.";
    }
    if (!question.manualReview && question.maxSelections != null
      && Array.isArray(question.answer) && question.answer.length > question.maxSelections) {
      return "Maximum selections cannot be lower than the number of correct answers.";
    }
    if (!question.manualReview && (!Array.isArray(question.answer) || !question.answer.length
      || new Set(question.answer).size !== question.answer.length
      || question.answer.some((answer) => !question.options.includes(answer)))) {
      return "Enter one or more correct answers that match the options exactly.";
    }
  } else if (question.type === "boolean" && !question.manualReview && !["True", "False"].includes(question.answer)) {
    return "Choose True or False as the correct answer.";
  } else if (question.type === "short-answer" && !question.manualReview
    && !(Array.isArray(question.answer) ? question.answer.length : Boolean(question.answer))) {
    return "Enter at least one accepted answer.";
  }
  if (question.image) {
    if (!isValidQuizImagePath(question.image)) return "The image path must be under images/.";
    if (!question.imageAlt) return "Enter an image description.";
  } else if (question.imageAlt) {
    return "Remove the image description or add an image path.";
  }
  return "";
}

function openQuizEditor(quizId) {
  const quiz = quizLibrary.find((item) => item.id === quizId);
  if (!quiz) return;
  editingQuizId = quiz.id;
  editingQuizDraftId = "";
  populateQuizEditor(quiz, false);
}

function populateQuizEditor(quiz, isDraft) {
  const form = document.querySelector("#quiz-edit-form");
  form.reset();
  form.elements.title.value = quiz.title;
  form.elements.description.value = quiz.description ?? "";
  form.elements.answerKeyNote.value = quiz.answerKeyNote ?? "";
  const questions = document.querySelector("#quiz-editor-questions");
  questions.innerHTML = quiz.questions.map(renderQuizQuestionEditor).join("");
  questions.querySelectorAll("[data-quiz-question]").forEach((card, index) => {
    card.dataset.originalQuestion = JSON.stringify(quiz.questions[index]);
    updateQuizQuestionEditorFields(card);
  });
  const dialog = document.querySelector("#quiz-edit-dialog");
  dialog.querySelector("#quiz-editor-title").textContent = isDraft ? "Create a quiz" : "Edit quiz";
  dialog.querySelector("[data-save-quiz-draft]").hidden = !isDraft;
  dialog.querySelector("[data-finish-manual-quiz]").textContent = isDraft ? "Add to Quiz Lab ↗" : "Save quiz ↗";
  dialog.querySelector("[data-edit-quiz-hint]").hidden = isDraft;
  dialog.showModal();
  form.elements.title.focus();
}

function openManualQuizEditor(draft) {
  editingQuizId = "";
  editingQuizDraftId = draft?.id || makeId();
  const baseQuiz = draft ?? {
    id: editingQuizDraftId,
    title: "",
    description: "",
    category: "Manual quiz",
    questions: [{
      type: "multiple-choice",
      text: "",
      options: ["Option 1", "Option 2"],
      answer: "Option 1",
      explanation: ""
    }]
  };
  populateQuizEditor(baseQuiz, true);
}

function readQuizEditor(form, originalQuiz) {
  const updatedQuiz = {
    ...originalQuiz,
    title: form.elements.title.value.trim(),
    description: form.elements.description.value.trim(),
    answerKeyNote: form.elements.answerKeyNote.value.trim(),
    questions: []
  };
  for (const card of form.querySelectorAll("[data-quiz-question]")) {
    updatedQuiz.questions.push(readQuizQuestionEditor(card));
  }
  return updatedQuiz;
}

async function uploadQuizQuestionImage(card, file) {
  const quizId = editingQuizId || editingQuizDraftId;
  if (!quizId) throw new Error("Save or reopen this quiz before adding an image.");
  const button = card.querySelector("[data-upload-quiz-image]");
  const status = card.querySelector("[data-question-image-upload-status]");
  button.disabled = true;
  status.textContent = `Uploading ${file.name}…`;
  try {
    const response = await fetch(`/api/quizzes/images?quizId=${encodeURIComponent(quizId)}`, {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Image upload failed with status ${response.status}.`);
    if (typeof data.image !== "string" || !isValidQuizImagePath(data.image)) {
      throw new Error("The server returned an invalid image path.");
    }
    card.querySelector("[data-question-image]").value = data.image;
    updateQuizImageAltField(card);
    const imageAlt = card.querySelector("[data-question-image-alt]");
    status.textContent = `Uploaded ${file.name}. Add an image description before saving.`;
    if (!imageAlt.value.trim()) imageAlt.focus();
    showToast("Image added to this quiz.");
  } finally {
    button.disabled = false;
  }
}

async function saveQuizEdits(form) {
  const quizIndexInWorkspace = workspace.quizzes.findIndex((quiz) => quiz.id === editingQuizId);
  const quizIndexInLibrary = quizLibrary.findIndex((quiz) => quiz.id === editingQuizId);
  if (editingQuizId && (quizIndexInWorkspace < 0 || quizIndexInLibrary < 0)) {
    showToast("That quiz could not be found.");
    return;
  }
  const originalQuiz = editingQuizId
    ? workspace.quizzes[quizIndexInWorkspace]
    : readQuizDrafts().find((draft) => draft.id === editingQuizDraftId) ?? {
      id: editingQuizDraftId,
      category: "Manual quiz",
      questions: []
    };
  const updatedQuiz = readQuizEditor(form, originalQuiz);
  if (!updatedQuiz.title) {
    showErrorToast("Enter a title for this quiz.");
    form.elements.title.focus();
    return;
  }
  if (!updatedQuiz.questions.length) {
    showErrorToast("A quiz must have at least one question.");
    return;
  }
  for (const [index, question] of updatedQuiz.questions.entries()) {
    if (!question.text) {
      showErrorToast(`Enter text for question ${index + 1}.`);
      return;
    }
    if (question.type === "multiple-choice") {
      if (question.options.length < 2 || new Set(question.options).size !== question.options.length) {
        showErrorToast(`Question ${index + 1} needs at least two unique options.`);
        return;
      }
      if (!question.manualReview && !question.options.includes(question.answer)) {
        showErrorToast(`Question ${index + 1}’s correct answer must match one of its options.`);
        return;
      }
    }
    if (question.type === "multiple-select") {
      if (question.options.length < 2 || new Set(question.options).size !== question.options.length) {
        showErrorToast(`Question ${index + 1} needs at least two unique options.`);
        return;
      }
      if (!question.manualReview && (!Array.isArray(question.answer) || !question.answer.length
        || new Set(question.answer).size !== question.answer.length
        || question.answer.some((answer) => !question.options.includes(answer)))) {
        showErrorToast(`Question ${index + 1} needs one or more correct answers that match its options exactly.`);
        return;
      }
    }
    if (question.type === "boolean" && !question.manualReview && !["True", "False"].includes(question.answer)) {
      showErrorToast(`Choose a correct answer for question ${index + 1}.`);
      return;
    }
    if (question.type === "short-answer" && !question.manualReview
      && !(Array.isArray(question.answer) ? question.answer.length : Boolean(question.answer))) {
      showErrorToast(`Add at least one accepted answer for question ${index + 1}.`);
      return;
    }
    if (question.image) {
      if (!isValidQuizImagePath(question.image)) {
        showErrorToast(`Question ${index + 1} image must be a relative file path under images/.`);
        return;
      }
      if (!question.imageAlt) {
        showErrorToast(`Question ${index + 1} needs an image description.`);
        return;
      }
    } else if (question.imageAlt) {
      showErrorToast(`Question ${index + 1} has an image description but no image path.`);
      return;
    }
  }
  if (!validateQuiz(updatedQuiz)) {
    showErrorToast("Some quiz details are invalid. Check the question types and answers.");
    return;
  }
  if (!editingQuizId) {
    if (quizLibrary.some((quiz) => quiz.id === updatedQuiz.id)) updatedQuiz.id = makeId();
    workspace.quizzes.push(updatedQuiz);
    workspace.quizDrafts = readQuizDrafts().filter((draft) => draft.id !== editingQuizDraftId);
    if (!await persistWorkspace()) return;
    quizLibrary.push(updatedQuiz);
    form.closest("dialog").close();
    editingQuizDraftId = "";
    renderQuizzes();
    showToast("Your quiz was added to Quiz Lab.");
    return;
  }
  workspace.quizzes[quizIndexInWorkspace] = updatedQuiz;
  delete workspace.bestQuizResults[editingQuizId];
  delete workspace.pausedQuizRuns[editingQuizId];
  if (!await persistWorkspace()) return;
  quizLibrary[quizIndexInLibrary] = updatedQuiz;
  form.closest("dialog").close();
  editingQuizId = "";
  renderQuizzes();
  showToast("Quiz changes saved. Its previous best result was cleared.");
}

async function saveQuizDraft(form) {
  if (!editingQuizDraftId) return;
  const existingDraft = readQuizDrafts().find((draft) => draft.id === editingQuizDraftId);
  const draft = readQuizEditor(form, existingDraft ?? {
    id: editingQuizDraftId,
    category: "Manual quiz",
    questions: []
  });
  draft.savedAt = new Date().toISOString();
  const drafts = readQuizDrafts().filter((item) => item.id !== draft.id);
  drafts.unshift(draft);
  if (!await writeQuizDrafts(drafts)) return;
  form.closest("dialog").close();
  editingQuizDraftId = "";
  renderQuizzes();
  showToast("Quiz draft saved. You can continue it later from Quiz Lab.");
}

async function deleteQuizDraft(draftId) {
  const draft = readQuizDrafts().find((item) => item.id === draftId);
  if (!draft || !await confirmAction("Delete quiz draft?", `Permanently delete "${draft.title || "Untitled quiz draft"}"?`, "Delete draft")) return;
  const drafts = readQuizDrafts().filter((item) => item.id !== draftId);
  if (!await writeQuizDrafts(drafts)) return;
  renderQuizzes();
  showToast("Quiz draft deleted.");
}

function openQuizImportDialog() {
  const form = document.querySelector("#quiz-import-form");
  form.reset();
  form.elements.classId.innerHTML = `<option value="">Unassigned</option>${activeClasses().map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("")}`;
  document.querySelector("#quiz-file-name").textContent = "No quiz file selected";
  document.querySelector("#quiz-import-confirm").disabled = true;
  document.querySelector("#quiz-import-dialog").showModal();
}

async function importQuiz(form) {
  const files = [...(form.elements.file.files ?? [])];
  if (!files.length) return;
  const confirmButton = document.querySelector("#quiz-import-confirm");
  confirmButton.disabled = true;
  const classId = form.elements.classId.value;
  const imported = [];
  const failed = [];
  try {
    for (const file of files) {
      try {
        const response = await fetch(`/api/quizzes/import?classId=${encodeURIComponent(classId)}`, {
          method: "POST",
          headers: { "X-Fieldnotes-File-Name": file.name },
          body: file
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Quiz import failed with status ${response.status}.`);
        if (!validateQuiz(data.quiz)) throw new Error("The imported quiz failed validation.");
        imported.push(file.name);
      } catch (error) {
        failed.push(`${file.name}: ${error.message}`);
      }
    }
    if (imported.length) {
      workspace = await readServerWorkspace();
      quizLibrary = workspace.quizzes.filter(validateQuiz);
      form.closest("dialog").close();
      renderQuizzes();
      if (failed.length) showErrorToast(`Imported ${imported.length}. Failed ${failed.length}: ${failed[0]}`);
      else showToast(`${imported.length} ${imported.length === 1 ? "quiz" : "quizzes"} imported and saved.`);
    } else {
      showErrorToast(failed[0] || "No quiz files could be imported.");
    }
  } catch (error) {
    console.error("Quiz import failed.", error);
    showErrorToast(error.message);
  } finally {
    confirmButton.disabled = false;
  }
}

function confirmAction(title, message, actionLabel) {
  const dialog = document.querySelector("#confirm-dialog");
  dialog.querySelector("#confirm-dialog-title").textContent = title;
  dialog.querySelector("#confirm-dialog-message").textContent = message;
  dialog.querySelector("#confirm-dialog-action").textContent = actionLabel;
  dialog.returnValue = "";
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), { once: true });
    dialog.showModal();
  });
}

async function deleteQuizzes(quizIds, confirmation, title = "Delete quizzes?") {
  const ids = new Set(quizIds);
  if (!ids.size || !await confirmAction(title, confirmation, "Delete")) return;
  workspace.quizzes = workspace.quizzes.filter((quiz) => !ids.has(quiz.id));
  for (const id of ids) {
    delete workspace.quizClasses[id];
    delete workspace.bestQuizResults[id];
    delete workspace.pausedQuizRuns[id];
  }
  if (!await persistWorkspace()) return;
  quizLibrary = workspace.quizzes.filter(validateQuiz);
  renderQuizzes();
  showToast(`${ids.size} ${ids.size === 1 ? "quiz" : "quizzes"} deleted.`);
}

async function setClassArchived(classId, archived) {
  const item = workspace.classes.find((entry) => entry.id === classId);
  if (!item) return;
  const action = archived ? "Archive" : "Restore";
  const message = archived
    ? `Archive "${item.name}"? Its notes will move to the pinned Archived folder. Assignments, calendar events, and quizzes will be kept with the class.`
    : `Restore "${item.name}"? Its notes will move back to the class folder, and its related items will return to active views.`;
  if (!await confirmAction(`${action} class?`, message, action)) return;
  try {
    const response = await fetch("/api/classes/archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId, archived })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `${action} class failed with status ${response.status}.`);
    workspace = await readServerWorkspace();
    quizLibrary = workspace.quizzes.filter(validateQuiz);
    if (!archived) classArchiveView = "active";
    render();
    showToast(archived ? "Course archived with its related items." : "Course restored.");
  } catch (error) {
    console.error(`Could not ${archived ? "archive" : "restore"} class.`, error);
    showToast(error.message);
  }
}

function applyTheme(themeId) {
  const theme = THEME_PALETTES.find((option) => option.id === themeId);
  if (!theme) throw new Error("That color palette is not available.");
  activeTheme = theme.id;
  document.documentElement.dataset.theme = theme.id;
  return true;
}

function applyMobileNavSide(side) {
  if (!["left", "right"].includes(side)) throw new Error("That mobile navigation position is not available.");
  workspace.mobileNavSide = side;
  document.documentElement.dataset.mobileNavSide = side;
}

function setMobileNavOpen(isOpen) {
  document.documentElement.classList.toggle("mobile-nav-open", isOpen);
  const toggle = document.querySelector("#mobile-nav-toggle");
  toggle.setAttribute("aria-expanded", String(isOpen));
  toggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  toggle.textContent = isOpen ? "×" : "☰";
  syncMobileNavAccessibility();
  if (window.matchMedia("(max-width: 700px)").matches) {
    if (isOpen) document.querySelector("#sidebar .mobile-nav-close").focus();
    else toggle.focus();
  }
}

function closeMobileNav() {
  setMobileNavOpen(false);
}

function syncMobileNavAccessibility() {
  const sidebar = document.querySelector("#sidebar");
  const isMobile = window.matchMedia("(max-width: 700px)").matches;
  const isOpen = document.documentElement.classList.contains("mobile-nav-open");
  sidebar.inert = isMobile && !isOpen;
  if (isMobile) sidebar.setAttribute("aria-hidden", String(!isOpen));
  else sidebar.removeAttribute("aria-hidden");
}

window.addEventListener("resize", () => {
  if (!window.matchMedia("(max-width: 700px)").matches) closeMobileNav();
  else syncMobileNavAccessibility();
});

function renderAccount() {
  app.innerHTML = `${pageHeading("YOUR ACCOUNT", "Account.", "Manage your Fieldnotes sign-in.")}
    <section class="section-card account-settings-card">
      <div class="section-heading"><div><h2>Username</h2><p>Change the owner account username.</p></div></div>
      <form id="account-username-form" class="account-username-form">
        <label>Username
          <input name="username" type="text" minlength="3" maxlength="32" pattern="[A-Za-z0-9_-]{3,32}" autocomplete="username" required>
        </label>
        <label>Current password
          <input name="currentPassword" type="password" minlength="1" maxlength="128" autocomplete="current-password" required>
        </label>
        <button class="button button-primary" type="submit">Save username</button>
        <p class="auth-status" data-account-status role="status" aria-live="polite"></p>
      </form>
    </section>
    <section class="section-card account-settings-card">
      <div class="section-heading"><div><h2>Password</h2><p>Choose a new owner account password.</p></div></div>
      <form id="account-password-form" class="account-password-form">
        <label>Current password
          <input name="currentPassword" type="password" minlength="1" maxlength="128" autocomplete="current-password" required>
        </label>
        <label>New password
          <input name="newPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" required>
        </label>
        <label>Confirm new password
          <input name="confirmPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" required>
        </label>
        <button class="button button-primary" type="submit">Save password</button>
        <p class="auth-status" data-account-password-status role="status" aria-live="polite"></p>
      </form>
    </section>`;
  void loadAccountSettings();
}

function renderSettings() {
  const themeOptions = THEME_PALETTES.map((theme) => `
    <button class="theme-choice" type="button" data-theme-option="${theme.id}" aria-pressed="${activeTheme === theme.id}">
      <span class="theme-preview" aria-hidden="true">
        <span class="theme-preview-sidebar"></span>
        <span class="theme-preview-content"><i></i><i></i></span>
        <span class="theme-preview-accent"></span>
      </span>
      <span class="theme-choice-copy"><strong>${theme.name}</strong><small>${theme.description}</small></span>
      <span class="theme-choice-selected">${activeTheme === theme.id ? "Selected" : ""}</span>
    </button>`).join("");
  app.innerHTML = `${pageHeading("MAKE IT YOURS", "Settings.", "Personalize how Fieldnotes looks and what appears on your Overview.")}
    <section class="section-card app-version-card">
      <div class="section-heading"><div><h2>Fieldnotes version</h2><p>Check the installed build against the latest GitHub release.</p></div></div>
      <div class="app-version-details">
        <div><span>Installed</span><strong id="installed-app-version">Checking…</strong></div>
        <div><span>Latest release</span><strong id="latest-app-version">Checking…</strong></div>
        <span class="app-version-status" id="app-version-status" role="status" aria-live="polite">Checking for updates…</span>
        <a id="latest-release-link" class="text-button" href="https://github.com/VolumeZero/personal-study-page/releases" target="_blank" rel="noreferrer">View releases →</a>
      </div>
    </section>
    <section class="section-card mobile-nav-settings-card">
      <div class="section-heading"><div><h2>Mobile navigation</h2><p>Choose which side the navigation drawer opens from on smaller screens.</p></div></div>
      <div class="mobile-nav-side-options" role="group" aria-label="Mobile navigation side">
        <button class="button ${workspace.mobileNavSide === "left" ? "button-primary" : "button-quiet"}" type="button" data-mobile-nav-side="left" aria-pressed="${workspace.mobileNavSide === "left"}">Left side</button>
        <button class="button ${workspace.mobileNavSide === "right" ? "button-primary" : "button-quiet"}" type="button" data-mobile-nav-side="right" aria-pressed="${workspace.mobileNavSide === "right"}">Right side</button>
      </div>
    </section>
    <section class="section-card dashboard-settings-card">
      <div class="section-heading"><div><h2>Overview widgets</h2><p>Choose which widgets to show, set their width, and arrange their order. Changes save automatically.</p></div></div>
      <div id="dashboard-widget-controls" class="dashboard-widget-controls"></div>
      <div class="dashboard-settings-actions"><button class="button button-quiet" type="button" data-reset-dashboard-layout>Reset layout</button></div>
    </section>
    <section class="section-card theme-settings-card">
      <div class="theme-settings-heading"><div><h2>Theme colors</h2><p>Your choice is saved to your study workspace and applies across devices.</p></div></div>
      <div class="theme-options" role="group" aria-label="Color palettes">${themeOptions}</div>
    </section>
    <section class="section-card collabora-settings-card">
      <div class="section-heading"><div><h2>Collabora Online</h2><p>Configure online editing for supported office documents.</p></div></div>
      <p class="collabora-settings-warning"${window.location.protocol === "https:" ? " hidden" : ""}>Collabora is unavailable over HTTP. Open Fieldnotes using HTTPS to edit documents. Both the Collabora server URL and WOPI base URL must use HTTPS.</p>
      <form id="collabora-settings-form">
        <fieldset class="collabora-settings-fields" disabled>
          <label class="collabora-settings-field">Collabora server URL
            <input class="file-converter-name-input" name="collaboraUrl" type="url" inputmode="url" placeholder="https://office.example.com" autocomplete="url">
          </label>
          <label class="collabora-settings-field">WOPI base URL (reachable by Collabora)
            <input class="file-converter-name-input" name="wopiBaseUrl" type="url" inputmode="url" placeholder="https://fieldnotes.example.com" autocomplete="url">
          </label>
          <label class="collabora-settings-field">WOPI secret
            <input class="file-converter-name-input" name="secret" type="password" minlength="32" maxlength="4096" autocomplete="new-password" placeholder="Enter a random secret (at least 32 characters)">
          </label>
          <p class="collabora-settings-help" data-collabora-secret-state>Loading saved secret status…</p>
          <label class="collabora-settings-checkbox"><input name="clearSecret" type="checkbox"> Clear the saved WOPI secret</label>
          <p class="collabora-settings-help">Leave the secret field blank to keep the saved secret. Use the same secret in your Collabora configuration.</p>
          <div class="collabora-settings-actions">
            <button class="button button-primary" type="submit">Save Collabora settings</button>
            <button class="button button-quiet" type="button" data-test-collabora-connection>Test connection</button>
          </div>
        </fieldset>
        <p class="collabora-settings-warning">The WOPI secret is stored in this app’s SQLite database. Fieldnotes has no sign-in, so only use these settings on a trusted private network.</p>
        <p class="collabora-settings-help">Save settings before testing. The test checks the saved Collabora discovery endpoint from this server; it cannot confirm Collabora can reach the WOPI URL. Opening documents also requires Fieldnotes to be served over HTTPS.</p>
        <p class="collabora-settings-status" data-collabora-settings-status role="status" aria-live="polite">Loading Collabora settings…</p>
        <div class="collabora-test-result" data-collabora-test-result role="status" aria-live="polite" hidden></div>
      </form>
    </section>`;
  renderDashboardWidgetControls();
  void loadCollaboraSettings();
  void loadAppVersion();
}

function setSidebarUpdateIndicator(available) {
  const label = document.querySelector("#sidebar-update-label");
  if (!label) return;
  label.hidden = !available;
  if (!available) label.textContent = "";
}

function normalizeVersion(value) {
  return value.replace(/^v/i, "").split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(installed, latest) {
  const installedParts = normalizeVersion(installed);
  const latestParts = normalizeVersion(latest);
  const length = Math.max(installedParts.length, latestParts.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (installedParts[index] ?? 0) - (latestParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

async function checkLatestReleaseForSidebar(installedVersion) {
  try {
    const response = await fetch("https://api.github.com/repos/VolumeZero/personal-study-page/releases/latest", {
      headers: { "Accept": "application/vnd.github+json" }
    });
    if (!response.ok) {
      setSidebarUpdateIndicator(false);
      return;
    }
    const release = await response.json();
    if (typeof release.tag_name !== "string" || !release.tag_name.trim()) {
      setSidebarUpdateIndicator(false);
      return;
    }
    const updateAvailable = compareVersions(installedVersion, release.tag_name) < 0;
    setSidebarUpdateIndicator(updateAvailable);
    if (updateAvailable) {
      const label = document.querySelector("#sidebar-update-label");
      if (label) label.textContent = release.tag_name.replace(/^v/i, "");
    }
  } catch (error) {
    console.error("Could not check for a Fieldnotes update.", error);
    setSidebarUpdateIndicator(false);
  }
}

async function loadAppVersion() {
  const installed = app.querySelector("#installed-app-version");
  const latest = app.querySelector("#latest-app-version");
  const status = app.querySelector("#app-version-status");
  const releaseLink = app.querySelector("#latest-release-link");
  if (!installed || !latest || !status || !releaseLink) return;

  let installedVersion = "Unknown";
  try {
    const response = await fetch("/api/server-status");
    const data = await response.json();
    if (response.ok && typeof data.version === "string" && data.version.trim()) {
      installedVersion = data.version.trim();
    }
  } catch (error) {
    console.error("Could not determine the installed version.", error);
  }
  installed.textContent = `v${installedVersion.replace(/^v/i, "")}`;

  try {
    const response = await fetch("https://api.github.com/repos/VolumeZero/personal-study-page/releases/latest", {
      headers: { "Accept": "application/vnd.github+json" }
    });
    if (response.status === 404) {
      latest.textContent = "Not published";
      status.textContent = "No GitHub release has been published yet.";
      setSidebarUpdateIndicator(false);
      return;
    }
    if (!response.ok) throw new Error(`GitHub release request failed with status ${response.status}.`);
    const release = await response.json();
    if (typeof release.tag_name !== "string" || !release.tag_name.trim()) {
      throw new Error("The latest GitHub release has no version tag.");
    }

    const latestVersion = release.tag_name.trim();
    const latestLabel = latestVersion.replace(/^v/i, "");
    latest.textContent = `v${latestLabel}`;
    if (typeof release.html_url === "string") releaseLink.href = release.html_url;

    const comparison = compareVersions(installedVersion, latestVersion);

    status.textContent = comparison < 0
      ? "An update is available."
      : "Fieldnotes is up to date.";
    setSidebarUpdateIndicator(comparison < 0);
    if (comparison < 0) {
      const label = document.querySelector("#sidebar-update-label");
      if (label) label.textContent = latestLabel;
    }
  } catch (error) {
    console.error("Could not check the latest GitHub release.", error);
    latest.textContent = "Unavailable";
    status.textContent = "Could not check for updates.";
    setSidebarUpdateIndicator(false);
  }
}

async function loadAccountSettings() {
  const form = app.querySelector("#account-username-form");
  if (!form) return;
  try {
    const response = await fetch("/api/auth/account");
    const account = await response.json();
    if (!response.ok) throw new Error(account.error || "Could not load account.");
    form.elements.username.value = account.username;
  } catch (error) {
    form.querySelector("[data-account-status]").textContent = error.message;
  }
}

async function saveAccountPassword(form) {
  const status = form.querySelector("[data-account-password-status]");
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  status.textContent = "Saving…";
  try {
    const newPassword = form.elements.newPassword.value;
    const confirmPassword = form.elements.confirmPassword.value;
    if (newPassword !== confirmPassword) throw new Error("New passwords do not match.");
    const validPassword = newPassword.length >= 8
      && newPassword.length <= 128
      && /[A-Za-z]/.test(newPassword)
      && /\d/.test(newPassword)
      && /[^A-Za-z0-9\s]/.test(newPassword);
    if (!validPassword) {
      throw new Error("Password must include at least 8 characters, a letter, a number, and a special character.");
    }
    const response = await fetch("/api/auth/account/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword: form.elements.currentPassword.value,
        newPassword,
        confirmPassword,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not update password.");
    form.reset();
    status.textContent = "Password changed.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
}

async function saveAccountUsername(form) {
  const status = form.querySelector("[data-account-status]");
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  status.textContent = "Saving…";
  try {
    const response = await fetch("/api/auth/account/username", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: form.elements.username.value.trim(),
        currentPassword: form.elements.currentPassword.value,
      }),
    });
    const account = await response.json();
    if (!response.ok) throw new Error(account.error || "Could not update username.");
    form.elements.currentPassword.value = "";
    setAccountAvatar(account.username);
    status.textContent = `Username changed to ${account.username}.`;
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
}

async function loadCollaboraSettings() {
  const form = app.querySelector("#collabora-settings-form");
  if (!form) return;
  const status = form.querySelector("[data-collabora-settings-status]");
  try {
    const response = await fetch("/api/settings/collabora");
    const settings = await response.json();
    if (!response.ok) throw new Error(settings.error || `Settings request failed with status ${response.status}.`);
    if (
      typeof settings.collaboraUrl !== "string"
      || typeof settings.wopiBaseUrl !== "string"
      || typeof settings.secretConfigured !== "boolean"
      || typeof settings.enabled !== "boolean"
      || typeof settings.message !== "string"
    ) {
      throw new Error("The server returned Collabora settings in an unexpected format.");
    }
    if (!form.isConnected) return;
    form.querySelector('[name="collaboraUrl"]').value = settings.collaboraUrl;
    form.querySelector('[name="wopiBaseUrl"]').value = settings.wopiBaseUrl;
    form.querySelector('[name="secret"]').value = "";
    form.querySelector('[name="clearSecret"]').checked = false;
    form.querySelector("[data-collabora-secret-state]").textContent = settings.secretConfigured
      ? "A WOPI secret is saved."
      : "No WOPI secret is saved yet.";
    status.textContent = settings.enabled
      ? window.location.protocol === "https:"
        ? "Collabora is configured and ready for supported documents."
        : "Settings are configured, but open Fieldnotes over HTTPS to use Collabora."
      : settings.message;
    status.dataset.error = "false";
    form.querySelector("fieldset").disabled = false;
  } catch (error) {
    console.error("Could not load Collabora settings.", error);
    if (!form.isConnected) return;
    status.textContent = error.message;
    status.dataset.error = "true";
  }
}

async function saveCollaboraSettings(form) {
  const fieldset = form.querySelector("fieldset");
  const status = form.querySelector("[data-collabora-settings-status]");
  const submitButton = form.querySelector('button[type="submit"]');
  fieldset.disabled = true;
  status.textContent = "Saving Collabora settings…";
  status.dataset.error = "false";
  try {
    const response = await fetch("/api/settings/collabora", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        collaboraUrl: form.querySelector('[name="collaboraUrl"]').value,
        wopiBaseUrl: form.querySelector('[name="wopiBaseUrl"]').value,
        secret: form.querySelector('[name="secret"]').value,
        clearSecret: form.querySelector('[name="clearSecret"]').checked,
      }),
    });
    const settings = await response.json();
    if (!response.ok) throw new Error(settings.error || `Settings save failed with status ${response.status}.`);
    form.querySelector('[name="secret"]').value = "";
    form.querySelector('[name="clearSecret"]').checked = false;
    form.querySelector("[data-collabora-secret-state]").textContent = settings.secretConfigured
      ? "A WOPI secret is saved."
      : "No WOPI secret is saved yet.";
    status.textContent = settings.enabled
      ? window.location.protocol === "https:"
        ? "Settings saved. Collabora is ready for supported documents."
        : "Settings saved. Open Fieldnotes over HTTPS to use Collabora."
      : `Settings saved. ${settings.message}`;
    showToast("Collabora settings saved.");
  } catch (error) {
    console.error("Could not save Collabora settings.", error);
    status.textContent = error.message;
    status.dataset.error = "true";
    showToast(error.message);
  } finally {
    if (form.isConnected) {
      fieldset.disabled = false;
      submitButton.disabled = false;
    }
  }
}

async function testCollaboraConnection(button) {
  const result = app.querySelector("[data-collabora-test-result]");
  if (!result) return;
  button.disabled = true;
  result.hidden = false;
  result.className = "collabora-test-result";
  result.replaceChildren();
  const addLine = (text, className = "") => {
    const line = document.createElement("p");
    line.textContent = text;
    if (className) line.className = className;
    result.append(line);
  };
  addLine("Testing the saved Collabora settings…");
  try {
    const response = await fetch("/api/settings/collabora/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const settings = await response.json();
    if (!response.ok) {
      const error = new Error(settings.error || `Connection test failed with status ${response.status}.`);
      error.testSettings = settings;
      throw error;
    }

    result.replaceChildren();
    result.classList.add("is-success");
    addLine("Collabora Online server is reachable.", "collabora-test-result-title");
    const version = [settings.productVersion, settings.productVersionHash].filter(Boolean).join(" ");
    addLine(`${settings.productName || "Collabora Online"}${version ? ` ${version}` : ""}`);
    if (settings.capabilitiesMessage) addLine(settings.capabilitiesMessage);
    addLine(`URL used by the browser: ${settings.browserUrl}`);
    addLine(`WOPI URL configured for Collabora: ${settings.wopiBaseUrl || "Not set"}`);
    addLine(`DOCX editing support: ${settings.supportsDocx ? "Found" : "Not found in discovery"}`);
    addLine("This test runs from Fieldnotes and does not verify Collabora-to-WOPI connectivity.");
  } catch (error) {
    console.error("Collabora connection test failed.", error);
    result.replaceChildren();
    result.classList.add("is-error");
    addLine("Collabora connection test failed.", "collabora-test-result-title");
    addLine(error.message);
    const settings = error.testSettings;
    if (settings?.browserUrl) addLine(`URL used by the browser: ${settings.browserUrl}`);
    if (settings?.wopiBaseUrl) addLine(`WOPI URL configured for Collabora: ${settings.wopiBaseUrl}`);
  } finally {
    if (result.isConnected) {
      addLine(
        "Warning: Browser-based Collabora editing requires opening Fieldnotes over HTTPS.",
        "collabora-test-result-warning"
      );
    }
    if (button.isConnected) button.disabled = false;
  }
}

function renderFileConverter() {
  selectedImageFiles = [];
  app.innerHTML = `${pageHeading("FILE UTILITIES", "File converter.", "Convert Word documents or photos to PDF. Files are processed on your server and discarded after conversion.")}
    <section class="section-card file-converter-card">
      <section class="file-converter-tool">
        <div class="section-heading"><div><h2>Word to PDF</h2><p>Upload a .docx document and download the converted PDF.</p></div></div>
        <div class="file-converter-form">
          <label class="file-converter-label" for="docx-file-input">Choose a Word document</label>
          <input id="docx-file-input" class="file-converter-input" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" aria-describedby="docx-converter-help docx-converter-status">
          <p id="docx-converter-help" class="file-converter-help">DOCX only. Maximum file size: 25 MB.</p>
          <label class="file-converter-label" for="docx-output-name">PDF output name (optional)</label>
          <input id="docx-output-name" class="file-converter-name-input" type="text" maxlength="100" placeholder="Defaults to the document name" autocomplete="off">
          <button class="button button-primary" type="button" data-convert-docx disabled>Convert to PDF</button>
          <p id="docx-converter-status" class="file-converter-status" role="status" aria-live="polite">Choose a file to begin.</p>
        </div>
      </section>
      <section class="file-converter-tool">
        <div class="section-heading"><div><h2>Images to PDF</h2><p>Combine photos or scans into a printable, multi-page PDF.</p></div></div>
        <div class="file-converter-form">
          <label class="file-converter-label" for="image-files-input">Choose images</label>
          <input id="image-files-input" class="file-converter-input" type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/bmp,image/tiff" multiple aria-describedby="image-converter-help image-converter-status">
          <p id="image-converter-help" class="file-converter-help">JPG, PNG, GIF, WebP, BMP, or TIFF. Up to 20 images, 20 MB each, 100 MB total. Use the arrows to set page order.</p>
          <ol id="image-converter-file-list" class="file-converter-file-list" aria-label="Selected image page order" hidden></ol>
          <label class="file-converter-label" for="image-output-name">PDF output name (optional)</label>
          <input id="image-output-name" class="file-converter-name-input" type="text" maxlength="100" placeholder="Leave blank for a unique name" autocomplete="off">
          <button class="button button-primary" type="button" data-convert-images disabled>Convert images to PDF</button>
          <p id="image-converter-status" class="file-converter-status" role="status" aria-live="polite">Choose one or more images to begin.</p>
        </div>
      </section>
    </section>`;
}

function ipv4Text(address) {
  return [24n, 16n, 8n, 0n].map((shift) => Number((address >> shift) & 255n)).join(".");
}

function parseIpv4Address(addressText) {
  const octets = addressText.split(".");
  if (octets.length !== 4 || octets.some((octet) => !/^\d{1,3}$/.test(octet) || Number(octet) > 255)) {
    throw new Error("Enter a valid IPv4 address with four octets from 0 to 255.");
  }
  return octets.reduce((value, octet) => (value << 8n) | BigInt(octet), 0n);
}

function parseSubnetMask(maskText) {
  const normalized = maskText.trim().replace(/^\//, "");
  if (/^\d+$/.test(normalized)) {
    const prefix = Number(normalized);
    if (prefix > 32) throw new Error("The prefix must be a number from 0 to 32.");
    const mask = prefix === 0 ? 0n : (0xffffffffn << BigInt(32 - prefix)) & 0xffffffffn;
    return { prefix, mask };
  }
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(normalized)) {
    throw new Error("Enter a CIDR prefix from 0 to 32 or a dotted-decimal subnet mask.");
  }

  const mask = parseIpv4Address(normalized);
  let prefix = 0;
  let foundZero = false;
  for (let bit = 31n; bit >= 0n; bit -= 1n) {
    const isSet = ((mask >> bit) & 1n) === 1n;
    if (isSet && foundZero) {
      throw new Error("Subnet masks must have contiguous 1 bits, such as 255.255.255.0.");
    }
    if (isSet) prefix += 1;
    else foundZero = true;
  }
  return { prefix, mask };
}

function binarySubnetMask(mask) {
  return [24n, 16n, 8n, 0n]
    .map((shift) => Number((mask >> shift) & 255n).toString(2).padStart(8, "0"))
    .join(".");
}

function classifyIpv4Address(address) {
  const ranges = [
    { network: "255.255.255.255", prefix: 32, label: "Limited broadcast", detail: "Broadcast to all hosts on the local network." },
    { network: "0.0.0.0", prefix: 8, label: "Current network / unspecified", detail: "Special-purpose range used to represent the local network or an unspecified source." },
    { network: "10.0.0.0", prefix: 8, label: "Private (RFC 1918)", detail: "Private-use address; not globally routed on the public internet." },
    { network: "100.64.0.0", prefix: 10, label: "Shared address space (RFC 6598)", detail: "Often used by carrier-grade NAT providers." },
    { network: "127.0.0.0", prefix: 8, label: "Loopback", detail: "Routes back to the local device." },
    { network: "169.254.0.0", prefix: 16, label: "Link-local", detail: "Typically self-assigned when a device cannot obtain an address from DHCP." },
    { network: "172.16.0.0", prefix: 12, label: "Private (RFC 1918)", detail: "Private-use address; not globally routed on the public internet." },
    { network: "192.0.0.0", prefix: 24, label: "IETF protocol assignments", detail: "Special-purpose range reserved for protocol assignments." },
    { network: "192.0.2.0", prefix: 24, label: "Documentation (TEST-NET-1)", detail: "Reserved for examples and documentation." },
    { network: "192.88.99.0", prefix: 24, label: "Deprecated 6to4 relay anycast", detail: "Reserved for a deprecated transition mechanism." },
    { network: "192.168.0.0", prefix: 16, label: "Private (RFC 1918)", detail: "Private-use address; not globally routed on the public internet." },
    { network: "198.18.0.0", prefix: 15, label: "Benchmark testing", detail: "Reserved for network device benchmarking." },
    { network: "198.51.100.0", prefix: 24, label: "Documentation (TEST-NET-2)", detail: "Reserved for examples and documentation." },
    { network: "203.0.113.0", prefix: 24, label: "Documentation (TEST-NET-3)", detail: "Reserved for examples and documentation." },
    { network: "224.0.0.0", prefix: 4, label: "Multicast", detail: "Used to deliver traffic to a group of hosts." },
    { network: "240.0.0.0", prefix: 4, label: "Reserved", detail: "Reserved for future use and limited broadcast." }
  ];

  for (const range of ranges) {
    const network = parseIpv4Address(range.network);
    const mask = range.prefix === 0 ? 0n : (0xffffffffn << BigInt(32 - range.prefix)) & 0xffffffffn;
    if ((address & mask) === network) {
      return { label: range.label, detail: range.detail, range: `${range.network}/${range.prefix}` };
    }
  }
  return { label: "Public unicast", detail: "Not in a commonly used private or special-purpose IPv4 range.", range: "Other unicast ranges" };
}

function calculateSubnet(cidr) {
  const [addressText, prefixText, ...extra] = cidr.trim().split("/");
  if (extra.length || !addressText) {
    throw new Error("Enter a valid IPv4 address and prefix, such as 192.168.10.0/24.");
  }
  const address = parseIpv4Address(addressText);
  const { prefix, mask } = parseSubnetMask(prefixText ?? "");
  const classification = classifyIpv4Address(address);
  const network = address & mask;
  const addressCount = 1n << BigInt(32 - prefix);
  const broadcast = network + addressCount - 1n;
  const firstUsable = prefix <= 30 ? network + 1n : network;
  const lastUsable = prefix <= 30 ? broadcast - 1n : broadcast;
  const usableCount = prefix <= 30 ? addressCount - 2n : addressCount;

  return {
    address: ipv4Text(address),
    network: `${ipv4Text(network)}/${prefix}`,
    prefix,
    mask: ipv4Text(mask),
    binaryMask: binarySubnetMask(mask),
    wildcard: ipv4Text(0xffffffffn ^ mask),
    classification,
    firstUsable: ipv4Text(firstUsable),
    lastUsable: ipv4Text(lastUsable),
    broadcast: prefix >= 31 ? "Not applicable" : ipv4Text(broadcast),
    addressCount: addressCount.toString(),
    usableCount: usableCount.toString(),
    rangeNote: prefix === 31 ? "Both addresses are usable on a point-to-point /31 subnet." : prefix === 32 ? "A /32 identifies one host address." : ""
  };
}

function parseIpv6Address(addressText) {
  let normalized = addressText.trim().toLowerCase();
  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    if (lastColon < 0) throw new Error("Enter a valid IPv6 address.");
    const ipv4 = parseIpv4Address(normalized.slice(lastColon + 1));
    const high = Number((ipv4 >> 16n) & 0xffffn).toString(16);
    const low = Number(ipv4 & 0xffffn).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${high}:${low}`;
  }
  if (!/^[0-9a-f:]+$/.test(normalized) || normalized.includes(":::")) {
    throw new Error("Enter a valid IPv6 address using hexadecimal groups.");
  }

  const compressedParts = normalized.split("::");
  if (compressedParts.length > 2) throw new Error("An IPv6 address can contain only one :: compression.");
  const left = compressedParts[0] ? compressedParts[0].split(":") : [];
  const right = compressedParts.length === 2 && compressedParts[1] ? compressedParts[1].split(":") : [];
  const groups = [...left, ...right];
  if (groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) {
    throw new Error("Each IPv6 group must contain one to four hexadecimal digits.");
  }
  if ((compressedParts.length === 1 && groups.length !== 8) || (compressedParts.length === 2 && groups.length >= 8)) {
    throw new Error("Enter eight IPv6 groups, or use :: to compress one or more zero groups.");
  }
  const expandedGroups = compressedParts.length === 2
    ? [...left, ...Array(8 - groups.length).fill("0"), ...right]
    : groups;
  return expandedGroups.reduce((value, group) => (value << 16n) | BigInt(`0x${group}`), 0n);
}

function ipv6Text(address) {
  const groups = Array.from({ length: 8 }, (_, index) =>
    ((address >> BigInt((7 - index) * 16)) & 0xffffn).toString(16)
  );
  let bestStart = -1;
  let bestLength = 1;
  for (let index = 0; index < groups.length;) {
    if (groups[index] !== "0") {
      index += 1;
      continue;
    }
    let end = index;
    while (end < groups.length && groups[end] === "0") end += 1;
    if (end - index > bestLength) {
      bestStart = index;
      bestLength = end - index;
    }
    index = end;
  }
  if (bestStart < 0) return groups.join(":");
  return `${groups.slice(0, bestStart).join(":")}::${groups.slice(bestStart + bestLength).join(":")}`;
}

function calculateIpv6Subnet(cidr) {
  const [addressText, prefixText, ...extra] = cidr.trim().split("/");
  if (extra.length || !addressText || !prefixText || !/^\d{1,3}$/.test(prefixText)) {
    throw new Error("Enter an IPv6 address and prefix, such as 2001:db8::1/64.");
  }
  const prefix = Number(prefixText);
  if (prefix > 128) throw new Error("The IPv6 prefix must be a number from 0 to 128.");
  const address = parseIpv6Address(addressText);
  const fullMask = (1n << 128n) - 1n;
  const mask = prefix === 0 ? 0n : (fullMask << BigInt(128 - prefix)) & fullMask;
  const network = address & mask;
  const lastAddress = network | (fullMask ^ mask);
  const addressCount = 1n << BigInt(128 - prefix);
  return {
    address: ipv6Text(address),
    network: ipv6Text(network),
    prefix,
    mask: ipv6Text(mask),
    firstAddress: ipv6Text(network),
    lastAddress: ipv6Text(lastAddress),
    addressCount: addressCount.toString()
  };
}

function calculateVlsmPlan(cidr, requirementsText) {
  const parent = calculateSubnet(cidr);
  const parentNetwork = parseIpv4Address(parent.network.split("/")[0]);
  const parentEnd = parentNetwork + (1n << BigInt(32 - parent.prefix)) - 1n;
  const requirements = requirementsText.split(/\r?\n/).map((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return null;
    const namedMatch = trimmed.match(/^(.*?)(?:\s*:\s*|\s*=\s*)(\d+)$/);
    const countMatch = trimmed.match(/^(\d+)$/);
    if (!namedMatch && !countMatch) throw new Error(`Line ${index + 1}: use “Subnet name: host count”, such as “Office: 50”.`);
    const name = namedMatch ? namedMatch[1].trim() || `Subnet ${index + 1}` : `Subnet ${index + 1}`;
    const hosts = Number(namedMatch ? namedMatch[2] : countMatch[1]);
    if (!Number.isSafeInteger(hosts) || hosts < 1) throw new Error(`Line ${index + 1}: enter a host count from 1 to 4,294,967,294.`);
    let prefix = 30;
    while (prefix > 0 && (1n << BigInt(32 - prefix)) - 2n < BigInt(hosts)) prefix -= 1;
    if ((1n << BigInt(32 - prefix)) - 2n < BigInt(hosts)) {
      throw new Error(`Line ${index + 1}: ${hosts} hosts exceed the largest conventional IPv4 subnet.`);
    }
    return { name, hosts, prefix, index };
  }).filter(Boolean);
  if (!requirements.length) throw new Error("Add at least one subnet and its required host count.");

  requirements.sort((first, second) => second.hosts - first.hosts || first.index - second.index);
  let cursor = parentNetwork;
  return requirements.map((requirement) => {
    const addressCount = 1n << BigInt(32 - requirement.prefix);
    const network = ((cursor + addressCount - 1n) / addressCount) * addressCount;
    const broadcast = network + addressCount - 1n;
    if (network < parentNetwork || broadcast > parentEnd || requirement.prefix < parent.prefix) {
      throw new Error(`Not enough address space in ${parent.network} for all requested subnets.`);
    }
    cursor = broadcast + 1n;
    const mask = requirement.prefix === 0 ? 0n : (0xffffffffn << BigInt(32 - requirement.prefix)) & 0xffffffffn;
    return {
      name: requirement.name,
      hosts: requirement.hosts,
      prefix: requirement.prefix,
      network: ipv4Text(network),
      mask: ipv4Text(mask),
      firstHost: ipv4Text(network + 1n),
      lastHost: ipv4Text(broadcast - 1n),
      broadcast: ipv4Text(broadcast),
      usableHosts: (addressCount - 2n).toString()
    };
  });
}

function renderSubnetCalculator() {
  app.innerHTML = `${pageHeading("NETWORKING TOOL", "IPv4 subnet calculator.", "Calculate IPv4 network details, identify address ranges, convert masks, and plan variable-length subnets.")}
    <section class="section-card subnet-calculator-card">
      <form class="subnet-calculator-form" data-subnet-calculator-form>
        <label for="subnet-cidr">IPv4 address / prefix or subnet mask</label>
        <div class="subnet-calculator-input-row">
          <input id="subnet-cidr" name="cidr" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="192.168.10.0/24" aria-describedby="subnet-calculator-help subnet-calculator-error">
          <button class="button button-primary" type="submit">Calculate</button>
        </div>
        <p id="subnet-calculator-help" class="file-converter-help">Use 192.168.10.25/24 or 192.168.10.25/255.255.255.0. Prefixes from /0 to /32 are supported.</p>
        <p id="subnet-calculator-error" class="subnet-calculator-error" role="alert"></p>
      </form>
      <div class="subnet-calculator-results" data-subnet-calculator-results aria-live="polite">
        <p class="subnet-calculator-empty">Subnet details will appear here after you calculate a network.</p>
      </div>
      <section class="subnet-mask-converter" aria-labelledby="subnet-mask-converter-title">
        <h2 id="subnet-mask-converter-title">Subnet mask converter</h2>
        <p>Convert between CIDR prefix length and dotted-decimal subnet mask.</p>
        <form class="subnet-calculator-form" data-subnet-mask-form>
          <label for="subnet-mask-input">CIDR prefix or subnet mask</label>
          <div class="subnet-calculator-input-row">
            <input id="subnet-mask-input" name="mask" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="/24 or 255.255.255.0" aria-describedby="subnet-mask-error">
            <button class="button button-quiet" type="submit">Convert</button>
          </div>
          <p id="subnet-mask-error" class="subnet-calculator-error" role="alert"></p>
        </form>
        <div class="subnet-calculator-results" data-subnet-mask-results aria-live="polite">
          <p class="subnet-calculator-empty">Enter a prefix or mask to see its conversions.</p>
        </div>
      </section>
    </section>`;
  app.querySelector(".subnet-calculator-card").insertAdjacentHTML("afterend", `
    <section class="section-card subnet-calculator-card subnet-extra-card">
      <h2>VLSM subnet planner</h2>
      <p class="subnet-tool-description">Enter a parent network and required host counts. The planner allocates the largest subnet first using conventional network and broadcast reservations.</p>
      <form class="subnet-calculator-form" data-vlsm-planner-form>
        <label for="vlsm-network">Parent IPv4 network</label>
        <input id="vlsm-network" name="network" type="text" autocomplete="off" spellcheck="false" value="192.168.10.0/24" aria-describedby="vlsm-planner-help vlsm-planner-error">
        <label for="vlsm-requirements">Subnet name and required hosts (one per line)</label>
        <textarea id="vlsm-requirements" name="requirements" rows="5" spellcheck="false" aria-describedby="vlsm-planner-help vlsm-planner-error">Office: 50
Workshop: 25
Management: 10
Point-to-point: 2</textarea>
        <p id="vlsm-planner-help" class="file-converter-help">Example: “Office: 50”. Subnets are allocated from largest to smallest.</p>
        <button class="button button-primary" type="submit">Plan subnets</button>
        <p id="vlsm-planner-error" class="subnet-calculator-error" role="alert"></p>
      </form>
      <div class="subnet-calculator-results" data-vlsm-planner-results aria-live="polite">
        <p class="subnet-calculator-empty">Your subnet allocation will appear here.</p>
      </div>
    </section>`);
}

function renderIpv6Calculator() {
  app.innerHTML = `${pageHeading("NETWORKING TOOL", "IPv6 calculator.", "Calculate an IPv6 network range from an address and prefix. Compressed and IPv4-mapped addresses are supported.")}
    <section class="section-card subnet-calculator-card">
      <form class="subnet-calculator-form" data-ipv6-calculator-form>
        <label for="ipv6-cidr">IPv6 address / prefix</label>
        <div class="subnet-calculator-input-row">
          <input id="ipv6-cidr" name="cidr" type="text" autocomplete="off" spellcheck="false" placeholder="2001:db8::1/64" aria-describedby="ipv6-calculator-error">
          <button class="button button-primary" type="submit">Calculate</button>
        </div>
        <p id="ipv6-calculator-error" class="subnet-calculator-error" role="alert"></p>
      </form>
      <div class="subnet-calculator-results" data-ipv6-calculator-results aria-live="polite">
        <p class="subnet-calculator-empty">IPv6 network details will appear here.</p>
      </div>
    </section>`;
}

function renderSubnetResults(results) {
  const rangeNote = results.rangeNote ? `<p class="subnet-calculator-note">${results.rangeNote}</p>` : "";
  app.querySelector("[data-subnet-calculator-results]").innerHTML = `
    <dl class="subnet-results-grid">
      <div><dt>Address analyzed</dt><dd>${escapeHtml(results.address)}</dd></div>
      <div><dt>Network address</dt><dd>${escapeHtml(results.network)}</dd></div>
      <div><dt>CIDR prefix</dt><dd>/${results.prefix}</dd></div>
      <div><dt>Subnet mask</dt><dd>${escapeHtml(results.mask)}</dd></div>
      <div><dt>Binary subnet mask</dt><dd>${escapeHtml(results.binaryMask)}</dd></div>
      <div><dt>Wildcard mask</dt><dd>${escapeHtml(results.wildcard)}</dd></div>
      <div><dt>Address classification</dt><dd>${escapeHtml(results.classification.label)}</dd><p class="subnet-result-detail">${escapeHtml(results.classification.detail)} (${escapeHtml(results.classification.range)})</p></div>
      <div><dt>First usable address</dt><dd>${escapeHtml(results.firstUsable)}</dd></div>
      <div><dt>Last usable address</dt><dd>${escapeHtml(results.lastUsable)}</dd></div>
      <div><dt>Broadcast address</dt><dd>${escapeHtml(results.broadcast)}</dd></div>
      <div><dt>Total addresses</dt><dd>${escapeHtml(results.addressCount)}</dd></div>
      <div><dt>Usable host addresses</dt><dd>${escapeHtml(results.usableCount)}</dd></div>
    </dl>${rangeNote}`;
}

function renderIpv6Results(results) {
  app.querySelector("[data-ipv6-calculator-results]").innerHTML = `
    <dl class="subnet-results-grid">
      <div><dt>Normalized address</dt><dd>${escapeHtml(results.address)}</dd></div>
      <div><dt>Network prefix</dt><dd>${escapeHtml(`${results.network}/${results.prefix}`)}</dd></div>
      <div><dt>Subnet mask</dt><dd>${escapeHtml(results.mask)}</dd></div>
      <div><dt>First address</dt><dd>${escapeHtml(results.firstAddress)}</dd></div>
      <div><dt>Last address</dt><dd>${escapeHtml(results.lastAddress)}</dd></div>
      <div><dt>Total addresses</dt><dd>${escapeHtml(results.addressCount)}</dd></div>
    </dl>
    <p class="subnet-calculator-note">IPv6 has no broadcast address; the range endpoints above are address boundaries, not reserved network or broadcast addresses.</p>`;
}

function renderVlsmResults(results) {
  app.querySelector("[data-vlsm-planner-results]").innerHTML = `
    <div class="subnet-vlsm-table-wrap">
      <table class="subnet-vlsm-table">
        <thead><tr><th>Subnet</th><th>Hosts needed</th><th>Network / prefix</th><th>Mask</th><th>Usable range</th><th>Broadcast</th><th>Usable hosts</th></tr></thead>
        <tbody>${results.map((result) => `
          <tr>
            <th scope="row">${escapeHtml(result.name)}</th>
            <td>${result.hosts}</td>
            <td>${escapeHtml(`${result.network}/${result.prefix}`)}</td>
            <td>${escapeHtml(result.mask)}</td>
            <td>${escapeHtml(`${result.firstHost} - ${result.lastHost}`)}</td>
            <td>${escapeHtml(result.broadcast)}</td>
            <td>${escapeHtml(result.usableHosts)}</td>
          </tr>`).join("")}</tbody>
      </table>
    </div>`;
}

function renderSubnetMaskConversion(maskText) {
  const { prefix, mask } = parseSubnetMask(maskText);
  const results = app.querySelector("[data-subnet-mask-results]");
  results.innerHTML = `
    <dl class="subnet-results-grid">
      <div><dt>CIDR prefix</dt><dd>/${prefix}</dd></div>
      <div><dt>Dotted-decimal mask</dt><dd>${ipv4Text(mask)}</dd></div>
      <div><dt>Wildcard mask</dt><dd>${ipv4Text(0xffffffffn ^ mask)}</dd></div>
      <div><dt>Binary subnet mask</dt><dd>${binarySubnetMask(mask)}</dd></div>
    </dl>`;
}

function isSupportedImageFile(file) {
  const extension = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
  return IMAGE_PDF_EXTENSIONS.has(extension);
}

function imageConversionValidationError(files) {
  if (!files.length) return "Choose at least one image.";
  if (files.length > MAX_IMAGE_PDF_FILE_COUNT) return "Choose no more than 20 images at a time.";
  if (files.some((file) => !isSupportedImageFile(file))) {
    return "Choose JPG, PNG, GIF, WebP, BMP, or TIFF images.";
  }
  if (files.some((file) => file.size > MAX_IMAGE_PDF_FILE_SIZE)) {
    return "Each image must be 20 MB or smaller.";
  }
  if (files.reduce((total, file) => total + file.size, 0) > MAX_IMAGE_PDF_TOTAL_SIZE) {
    return "The combined image upload must not exceed 100 MB.";
  }
  return "";
}

function pdfDownloadName(input, fallback) {
  const requestedName = input?.value.trim() || fallback;
  const safeName = requestedName
    .replace(/\.pdf$/i, "")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "")
    .slice(0, 100)
    .trim() || "converted-file";
  if (input?.value.trim()) input.value = safeName;
  return `${safeName}.pdf`;
}

function uniqueImagePdfName() {
  const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `images-to-pdf-${id}`;
}

function updateImageSelectionUi() {
  const button = app.querySelector("[data-convert-images]");
  const status = app.querySelector("#image-converter-status");
  if (!button || !status) return;
  renderImageFileList(selectedImageFiles);
  const validationError = imageConversionValidationError(selectedImageFiles);
  button.disabled = Boolean(validationError);
  status.dataset.error = selectedImageFiles.length && validationError ? "true" : "false";
  status.textContent = selectedImageFiles.length
    ? validationError || `Ready to convert ${selectedImageFiles.length} image${selectedImageFiles.length === 1 ? "" : "s"} in the listed order.`
    : "Choose one or more images to begin.";
}

function moveSelectedImage(index, direction) {
  const nextIndex = index + direction;
  if (
    !Number.isInteger(index)
    || ![-1, 1].includes(direction)
    || index < 0
    || nextIndex < 0
    || nextIndex >= selectedImageFiles.length
  ) return;
  [selectedImageFiles[index], selectedImageFiles[nextIndex]] = [
    selectedImageFiles[nextIndex],
    selectedImageFiles[index]
  ];
  updateImageSelectionUi();
  const focusDirection = nextIndex === 0 ? 1 : nextIndex === selectedImageFiles.length - 1 ? -1 : direction;
  app.querySelector(
    `[data-move-image-file="${nextIndex}"][data-move-direction="${focusDirection}"]`
  )?.focus();
}

async function convertSelectedImages() {
  const fileInput = app.querySelector("#image-files-input");
  const button = app.querySelector("[data-convert-images]");
  const status = app.querySelector("#image-converter-status");
  const files = [...selectedImageFiles];
  if (!fileInput || !button || !status) return;
  const validationError = imageConversionValidationError(files);
  if (validationError) {
    status.dataset.error = "true";
    status.textContent = validationError;
    return;
  }

  fileInput.disabled = true;
  button.disabled = true;
  button.textContent = "Converting…";
  app.querySelectorAll("[data-remove-image-file]").forEach((removeButton) => {
    removeButton.disabled = true;
  });
  status.dataset.error = "false";
  status.textContent = `Converting ${files.length} image${files.length === 1 ? "" : "s"}…`;
  try {
    const formData = new FormData();
    files.forEach((file) => formData.append("images", file, file.name));
    const response = await fetch("/api/convert/images-to-pdf", {
      method: "POST",
      body: formData
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || `Conversion failed with status ${response.status}.`);
    }
    const pdf = await response.blob();
    if (!pdf.size || pdf.type !== "application/pdf") {
      throw new Error("The server did not return a valid PDF.");
    }
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    link.href = url;
    link.download = pdfDownloadName(app.querySelector("#image-output-name"), uniqueImagePdfName());
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `Converted ${files.length} image${files.length === 1 ? "" : "s"} and downloaded the PDF.`;
  } catch (error) {
    console.error("Image to PDF conversion failed.", error);
    status.dataset.error = "true";
    status.textContent = error.message || "The selected images could not be converted.";
    showToast(status.textContent);
  } finally {
    fileInput.disabled = false;
    button.disabled = Boolean(imageConversionValidationError(selectedImageFiles));
    button.textContent = "Convert images to PDF";
    app.querySelectorAll("[data-remove-image-file]").forEach((removeButton) => {
      removeButton.disabled = false;
    });
  }
}

function renderImageFileList(files) {
  const list = app.querySelector("#image-converter-file-list");
  if (!list) return;
  list.replaceChildren(...files.map((file, index) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = `${index + 1}. ${file.name}`;
    const controls = document.createElement("div");
    controls.className = "file-converter-order-controls";
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", `Actions for page ${index + 1}`);
    const moveUpButton = document.createElement("button");
    moveUpButton.type = "button";
    moveUpButton.dataset.moveImageFile = String(index);
    moveUpButton.dataset.moveDirection = "-1";
    moveUpButton.setAttribute("aria-label", `Move page ${index + 1} up`);
    moveUpButton.textContent = "↑";
    moveUpButton.disabled = index === 0;
    const moveDownButton = document.createElement("button");
    moveDownButton.type = "button";
    moveDownButton.dataset.moveImageFile = String(index);
    moveDownButton.dataset.moveDirection = "1";
    moveDownButton.setAttribute("aria-label", `Move page ${index + 1} down`);
    moveDownButton.textContent = "↓";
    moveDownButton.disabled = index === files.length - 1;
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "file-converter-remove";
    removeButton.dataset.removeImageFile = String(index);
    removeButton.setAttribute("aria-label", `Remove page ${index + 1}: ${file.name}`);
    removeButton.textContent = "Remove";
    controls.append(moveUpButton, moveDownButton, removeButton);
    item.append(name, controls);
    return item;
  }));
  list.hidden = files.length === 0;
}

async function convertSelectedDocx() {
  const fileInput = app.querySelector("#docx-file-input");
  const button = app.querySelector("[data-convert-docx]");
  const status = app.querySelector("#docx-converter-status");
  const file = fileInput?.files?.[0];
  if (!file || !button || !status) return;
  if (!file.name.toLowerCase().endsWith(".docx") || file.size > MAX_DOCX_FILE_SIZE) {
    status.dataset.error = "true";
    status.textContent = file.size > MAX_DOCX_FILE_SIZE
      ? "This file is larger than the 25 MB limit."
      : "Choose a .docx Word document.";
    return;
  }

  fileInput.disabled = true;
  button.disabled = true;
  button.textContent = "Converting…";
  status.dataset.error = "false";
  status.textContent = `Converting ${file.name}…`;
  try {
    const response = await fetch("/api/convert/docx-to-pdf", {
      method: "POST",
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "X-Fieldnotes-File-Name": encodeURIComponent(file.name)
      },
      body: file
    });
    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || `Conversion failed with status ${response.status}.`);
    }
    const pdf = await response.blob();
    if (!pdf.size || pdf.type !== "application/pdf") {
      throw new Error("The server did not return a valid PDF.");
    }
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    link.href = url;
    link.download = pdfDownloadName(
      app.querySelector("#docx-output-name"),
      file.name.replace(/\.docx$/i, "") || "converted-document"
    );
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `Converted ${file.name} and downloaded the PDF.`;
  } catch (error) {
    console.error("DOCX to PDF conversion failed.", error);
    status.dataset.error = "true";
    status.textContent = error.message || "The document could not be converted.";
    showToast(status.textContent);
  } finally {
    fileInput.disabled = false;
    button.disabled = !fileInput.files?.[0] || fileInput.files[0].size > MAX_DOCX_FILE_SIZE;
    button.textContent = "Convert to PDF";
  }
}

function renderQuizQuestion() {
  const question = activeQuiz.questions[quizIndex];
  if (!question) {
    showToast("This quiz has no questions to practice.");
    setPage("quizzes");
    return;
  }
  const value = quizAnswers[quizIndex]?.value ?? "";
  const isChoiceQuestion = question.type === "multiple-choice" || question.type === "multiple-select";
  const options = isChoiceQuestion
    ? activeQuizOptionOrders[quizIndex] ?? question.options
    : question.options;
  const maxSelections = getQuizMaxSelections(question);
  const selectedValues = Array.isArray(value) ? value : [];
  const body = isChoiceQuestion || question.type === "boolean"
    ? `${question.type === "multiple-select" ? `<p class="question-select-hint">${maxSelections ? `Select up to ${maxSelections}.` : "Select all that apply."}</p>` : ""}<div class="question-options">${options.map((option) => {
      const checked = question.type === "multiple-select"
        ? selectedValues.includes(option)
        : value === option;
      const disabled = question.type === "multiple-select" && maxSelections
        ? !checked && selectedValues.length >= maxSelections
        : false;
      return `<label class="option-row"><input type="${question.type === "multiple-select" ? "checkbox" : "radio"}" name="answer" value="${escapeHtml(option)}" ${checked ? "checked" : ""}${disabled ? " disabled" : ""}><span>${escapeHtml(option)}</span></label>`;
    }).join("")}</div>`
    : `<textarea class="answer-input" name="answer" placeholder="Write what you remember…">${escapeHtml(value)}</textarea>`;
  const image = renderQuizQuestionImage(activeQuiz, question);
  const percent = Math.round(((quizIndex + 1) / activeQuiz.questions.length) * 100);
  const exporter = typeof activeQuiz.exportedBy === "string" && activeQuiz.exportedBy.trim()
    ? ` · Exported by ${escapeHtml(activeQuiz.exportedBy)}`
    : "";
  app.innerHTML = `${pageHeading(quizReviewMode ? "A LITTLE MORE PRACTICE" : "TAKE A BREATH · YOU’VE GOT THIS", escapeHtml(activeQuiz.title), `${escapeHtml(activeQuiz.description || "Take your time. You can move back and forth through the questions.")}${exporter}`)}
    <section class="quiz-run-card"><div class="quiz-run-top"><span>QUESTION ${quizIndex + 1} OF ${activeQuiz.questions.length}</span><span>${percent}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div>
      <div class="quiz-study-toolbar"><button class="button button-quiet button-small" type="button" data-open-quiz-study>⌕ Study notes &amp; documents</button><span data-quiz-progress-status role="status">${quizReviewMode ? "Temporary review round." : "Progress saves automatically."}</span></div>
      <h2 class="question-prompt">${escapeHtml(question.text)}</h2>${image}${body}<div class="quiz-nav"><button class="button button-quiet" data-pause-quiz>${quizReviewMode ? "End review" : "Save &amp; exit"}</button><div class="quiz-nav-steps"><button class="button button-quiet" data-quiz-prev ${quizIndex === 0 ? "disabled" : ""}>← Previous</button><button class="button button-primary" data-quiz-next>${quizIndex === activeQuiz.questions.length - 1 ? "See my results" : "Next question"} <span>→</span></button></div></div>
      <dialog class="quiz-study-dialog" aria-labelledby="quiz-study-title">
        <div class="quiz-study-heading"><div class="quiz-study-heading-main"><div class="quiz-study-title-row"><button class="quiz-study-mobile-back" type="button" data-quiz-study-back aria-label="Back to study files">‹ Files</button><h2 id="quiz-study-title">Study references</h2></div><p>Search your saved notes and documents without leaving this quiz.</p></div><button class="notes-collapse-button" type="button" data-close-quiz-study aria-label="Close study references">×</button></div>
        <label class="sr-only" for="quiz-study-search">Search notes and documents</label>
        <input id="quiz-study-search" class="quiz-study-search" type="search" maxlength="200" placeholder="Search notes and document names…" value="${escapeHtml(quizStudyQuery)}">
        <div class="quiz-study-tabs" role="tablist" aria-label="Reference type">
          <button type="button" role="tab" data-quiz-study-tab="notes" aria-selected="${quizStudyTab === "notes"}">Notes</button>
          <button type="button" role="tab" data-quiz-study-tab="documents" aria-selected="${quizStudyTab === "documents"}">Documents</button>
        </div>
        <div class="quiz-study-body">
          <section class="quiz-study-browser" aria-label="Study files">
            <div class="quiz-study-location" data-quiz-study-location></div>
            <div class="quiz-study-results" data-quiz-study-results role="list"></div>
          </section>
          <section class="quiz-study-preview" data-quiz-study-preview aria-live="polite"><div class="quiz-study-empty-preview"><span aria-hidden="true">▤</span><strong>Choose a file to preview</strong><p>Your reference will open here, so you can keep your place in the quiz.</p></div></section>
        </div>
      </dialog>
    </section>`;
  const dialog = app.querySelector(".quiz-study-dialog");
  const preview = dialog.querySelector("[data-quiz-study-preview]");
  preview.addEventListener("scroll", () => {
    saveQuizStudyNoteScrollPosition(preview);
  }, { passive: true });
  dialog.addEventListener("close", () => {
    clearQuizStudyViewer();
    dialog.classList.remove("is-previewing");
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    closeQuizStudyPanel();
  });
  renderQuizStudyLocation();
  renderQuizStudyResults();
}

function renderQuizStudyResults() {
  const list = app.querySelector("[data-quiz-study-results]");
  if (!list) return;
  const query = quizStudyQuery.trim();
  if (quizStudySearchError) {
    list.innerHTML = `<p class="quiz-study-placeholder">${escapeHtml(quizStudySearchError)}</p>`;
    return;
  }
  const browsing = !query;
  const results = browsing
    ? quizStudyDirectoryResults[quizStudyTab]
    : quizStudySearchResults[quizStudyTab];
  if (!results.length) {
    const emptyMessage = browsing
      ? "No files or folders in this directory."
      : `No ${quizStudyTab} match “${escapeHtml(query)}”.`;
    list.innerHTML = `<p class="quiz-study-placeholder">${emptyMessage}</p>`;
    return;
  }
  list.innerHTML = results.map((item) => {
    const isFolder = item.type === "folder";
    const isNote = item.type === "note" || (query && quizStudyTab === "notes");
    const noteClass = quizStudyTab === "notes" ? classForNotesFolder(item.path.split("/")[0]) : null;
    const label = item.detail || (isNote ? item.path : `${formatBytes(item.size)} · ${item.extension || "file"}`);
    const matches = query && isNote
      ? (item.matches || []).map((match) => `<small>Line ${match.line}: ${escapeHtml(match.text)}</small>`).join("")
      : "";
    const classStyle = noteClass ? ` style="--course-color:${classColor(noteClass)}"` : "";
    const attributes = isFolder
      ? `data-quiz-study-folder="${escapeHtml(item.path)}"`
      : `data-quiz-study-open="${isNote ? "note" : "document"}" data-quiz-study-path="${escapeHtml(item.path)}"`;
    return `<button class="quiz-study-result ${isFolder ? "is-folder" : ""}${noteClass ? " is-class-note" : ""}" type="button" role="listitem"${classStyle} ${attributes}>
      <span class="quiz-study-result-icon" aria-hidden="true">${isFolder ? "▰" : isNote ? "▤" : item.extension === ".pdf" ? "▧" : "▤"}</span>
      <span class="quiz-study-result-copy"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(label)}</small>${matches}</span>
      ${isFolder ? `<span class="quiz-study-result-arrow" aria-hidden="true">›</span>` : ""}
    </button>`;
  }).join("");
}

function renderQuizStudyLocation() {
  const location = app.querySelector("[data-quiz-study-location]");
  if (!location) return;
  const rootName = quizStudyTab === "notes" ? "Notes" : "Documents";
  const folder = quizStudyFolders[quizStudyTab];
  if (quizStudyQuery.trim()) {
    location.innerHTML = `<span class="quiz-study-location-root">⌕</span><span>Search all ${rootName.toLowerCase()}</span>`;
    return;
  }
  const parts = folder ? folder.split("/") : [];
  const root = parts.length
    ? `<button type="button" data-quiz-study-folder="">${rootName}</button>`
    : `<strong>${rootName}</strong>`;
  const crumbs = parts.map((part, index) => {
    const path = parts.slice(0, index + 1).join("/");
    const crumb = index === parts.length - 1
      ? `<strong aria-current="page">${escapeHtml(part)}</strong>`
      : `<button type="button" data-quiz-study-folder="${escapeHtml(path)}">${escapeHtml(part)}</button>`;
    return `<span aria-hidden="true">/</span>${crumb}`;
  }).join("");
  const count = quizStudyDirectoryResults[quizStudyTab].length;
  location.innerHTML = `<nav class="quiz-study-breadcrumbs" aria-label="Current folder">${root}${crumbs}</nav><small>${count} ${count === 1 ? "item" : "items"}</small>`;
}

async function browseQuizStudyDirectory() {
  const requestId = ++quizStudyBrowseRequestId;
  quizStudySearchRequestId += 1;
  quizStudySearchError = "";
  quizStudyDirectoryResults[quizStudyTab] = [];
  const list = app.querySelector("[data-quiz-study-results]");
  if (list) list.innerHTML = `<p class="quiz-study-placeholder">Loading ${quizStudyTab.toLowerCase()}…</p>`;
  renderQuizStudyLocation();
  try {
    let results;
    if (quizStudyTab === "notes") {
      const data = await fetchNotesIndex();
      const folder = quizStudyFolders.notes;
      const isImmediateChild = (path) => {
        if (folder && !path.startsWith(`${folder}/`)) return false;
        const relative = folder ? path.slice(folder.length + 1) : path;
        return relative && !relative.includes("/");
      };
      results = [
        ...data.folders.filter(isImmediateChild).map((path) => ({
          type: "folder",
          path,
          name: path.split("/").pop(),
          detail: "Folder"
        })),
        ...data.files.filter((file) => isImmediateChild(file.path)).map((file) => ({
          type: "note",
          path: file.path,
          name: file.name,
          detail: new Date(file.modified * 1000).toLocaleDateString()
        }))
      ];
      results.sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: "base" }));
    } else {
      const folder = quizStudyFolders.documents;
      const response = await fetch(`/api/documents?path=${encodeURIComponent(folder)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Document request failed with status ${response.status}.`);
      if (!data || !Array.isArray(data.folders) || !Array.isArray(data.files)) {
        throw new Error("The server returned documents in an unexpected format.");
      }
      if (!data.collabora || typeof data.collabora.enabled !== "boolean") {
        throw new Error("The server returned invalid Collabora settings.");
      }
      documentIndex.collabora = data.collabora;
      results = [
        ...data.folders.map((item) => ({
          type: "folder",
          path: item.path,
          name: item.name,
          detail: `${formatBytes(item.size)} · folder`
        })),
        ...data.files.map((item) => ({
          type: "document",
          path: item.path,
          name: item.name,
          size: item.size,
          extension: item.extension,
          canEdit: item.canEdit,
          detail: `${formatBytes(item.size)} · ${item.extension || "file"}`
        }))
      ];
    }
    if (requestId !== quizStudyBrowseRequestId || page !== "quiz-run") return;
    quizStudyDirectoryResults[quizStudyTab] = results;
    renderQuizStudyLocation();
    renderQuizStudyResults();
  } catch (error) {
    if (requestId !== quizStudyBrowseRequestId) return;
    console.error(`Could not browse quiz ${quizStudyTab}.`, error);
    quizStudySearchError = error.message;
    renderQuizStudyLocation();
    renderQuizStudyResults();
  }
}

function clearQuizStudyViewer() {
  if (quizStudyViewer) {
    quizStudyViewer.destroy();
    quizStudyViewer = null;
  }
}

function closeQuizStudyPanel() {
  const dialog = app.querySelector(".quiz-study-dialog");
  const preview = dialog?.querySelector("[data-quiz-study-preview]");
  if (preview) saveQuizStudyNoteScrollPosition(preview);
  dialog?.classList.remove("is-previewing");
  if (dialog?.open) dialog.close();
  clearQuizStudyViewer();
}

function quizStudyNoteScrollKey(reference) {
  if (!reference) return "";
  const isMarkdown = reference.type === "note"
    || (reference.type === "document" && reference.path.toLowerCase().endsWith(".md"));
  return isMarkdown ? `${reference.type}:${reference.path}` : "";
}

function saveQuizStudyNoteScrollPosition(preview) {
  const key = quizStudyNoteScrollKey(quizStudyReference);
  if (key) quizStudyScrollPositions.set(key, preview.scrollTop);
}

function resetQuizStudyState() {
  clearTimeout(quizStudySearchTimer);
  quizStudySearchTimer = null;
  quizStudySearchRequestId += 1;
  quizStudyBrowseRequestId += 1;
  quizStudyViewRequestId += 1;
  quizStudyQuery = "";
  quizStudyTab = "notes";
  quizStudySearchResults = { notes: [], documents: [] };
  quizStudyDirectoryResults = { notes: [], documents: [] };
  quizStudyFolders = { notes: "", documents: "" };
  quizStudySearchError = "";
  quizStudyReference = null;
  quizStudyScrollPositions = new Map();
}

function setQuizStudyPreviewMode(isPreviewing) {
  app.querySelector(".quiz-study-dialog")?.classList.toggle("is-previewing", isPreviewing);
}

async function searchQuizStudyReferences() {
  const query = quizStudyQuery.trim();
  quizStudyBrowseRequestId += 1;
  quizStudySearchRequestId += 1;
  const requestId = quizStudySearchRequestId;
  quizStudySearchError = "";
  if (!query) {
    quizStudySearchResults[quizStudyTab] = [];
    renderQuizStudyResults();
    return;
  }
  const list = app.querySelector("[data-quiz-study-results]");
  if (list) list.innerHTML = `<p class="quiz-study-placeholder">Searching…</p>`;
  try {
    const endpoint = quizStudyTab === "notes" ? "/api/notes/search" : "/api/documents/search";
    const params = new URLSearchParams({ q: query });
    if (quizStudyTab === "notes") params.set("folder", "");
    const response = await fetch(`${endpoint}?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Search failed with status ${response.status}.`);
    if (requestId !== quizStudySearchRequestId || page !== "quiz-run") return;
    const results = data.results;
    if (!Array.isArray(results)) throw new Error("The server returned invalid search results.");
    if (quizStudyTab === "documents") {
      if (!data.collabora || typeof data.collabora.enabled !== "boolean") {
        throw new Error("The server returned invalid Collabora settings.");
      }
      documentIndex.collabora = data.collabora;
    }
    quizStudySearchResults[quizStudyTab] = results;
    renderQuizStudyResults();
  } catch (error) {
    if (requestId !== quizStudySearchRequestId) return;
    console.error(`Could not search quiz ${quizStudyTab}.`, error);
    quizStudySearchError = error.message;
    renderQuizStudyResults();
  }
}

async function openQuizStudyReference(type, path) {
  const preview = app.querySelector("[data-quiz-study-preview]");
  if (!preview) return;
  const nextReference = { type, path };
  if (
    app.querySelector(".quiz-study-dialog")?.open
    && quizStudyNoteScrollKey(quizStudyReference) !== quizStudyNoteScrollKey(nextReference)
  ) {
    saveQuizStudyNoteScrollPosition(preview);
  }
  quizStudyReference = nextReference;
  const scrollKey = quizStudyNoteScrollKey(quizStudyReference);
  const savedScrollTop = quizStudyScrollPositions.get(scrollKey) ?? 0;
  preview.scrollTop = 0;
  setQuizStudyPreviewMode(true);
  const requestId = ++quizStudyViewRequestId;
  clearQuizStudyViewer();
  preview.innerHTML = `<p class="quiz-study-placeholder">Loading reference…</p>`;
  try {
    if (type === "note" || (type === "document" && path.toLowerCase().endsWith(".md"))) {
      const endpoint = type === "note" ? "/api/notes/file" : "/api/documents/markdown";
      const response = await fetch(`${endpoint}?path=${encodeURIComponent(path)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Reference request failed with status ${response.status}.`);
      if (requestId !== quizStudyViewRequestId || page !== "quiz-run") return;
      preview.innerHTML = `<div class="quiz-study-markdown"></div>`;
      quizStudyViewer = window.createNotesViewer(preview.querySelector(".quiz-study-markdown"), data.content);
      requestAnimationFrame(() => {
        if (requestId === quizStudyViewRequestId && preview.isConnected) {
          preview.scrollTop = savedScrollTop;
        }
      });
      return;
    }

    if (type === "document" && path.toLowerCase().endsWith(".pdf")) {
      if (requestId !== quizStudyViewRequestId) return;
      preview.innerHTML = `<iframe class="quiz-study-document-frame" title="PDF preview: ${escapeHtml(path)}" src="/api/documents/content?path=${encodeURIComponent(path)}"></iframe>`;
      return;
    }

    if (type === "document") {
      const file = [...quizStudyDirectoryResults.documents, ...quizStudySearchResults.documents]
        .find((item) => item.path === path);
      if (!file?.canEdit || !collaboraIsAvailable()) {
        const message = file?.canEdit ? collaboraUnavailableMessage() : "This document can’t be previewed here.";
        preview.innerHTML = `<div class="quiz-study-placeholder"><p>${escapeHtml(message)}</p><a class="text-button" href="/api/documents/download?path=${encodeURIComponent(path)}" download>Download document</a></div>`;
        return;
      }
      const params = new URLSearchParams({ path, mode: "view" });
      const response = await fetch(`/api/documents/editor?${params}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Collabora request failed with status ${response.status}.`);
      if (requestId !== quizStudyViewRequestId || page !== "quiz-run") return;
      const frameName = `quiz-study-document-${Date.now()}`;
      preview.innerHTML = `<iframe class="quiz-study-document-frame" name="${frameName}" title="Viewing ${escapeHtml(path)} in Collabora"></iframe>`;
      const frame = preview.querySelector("iframe");
      const actionUrl = new URL(data.actionUrl);
      actionUrl.searchParams.set("WOPISrc", data.wopiSrc);
      const form = document.createElement("form");
      form.method = "post";
      form.action = actionUrl.toString();
      form.target = frame.name;
      form.hidden = true;
      for (const [name, value] of Object.entries({
        access_token: data.accessToken,
        access_token_ttl: String(data.accessTokenTtl),
      })) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.append(input);
      }
      frame.addEventListener("load", () => form.remove(), { once: true });
      document.body.append(form);
      form.submit();
      return;
    }
    throw new Error("This reference type can’t be previewed.");
  } catch (error) {
    if (requestId !== quizStudyViewRequestId) return;
    console.error("Could not open quiz study reference.", error);
    preview.innerHTML = `<p class="quiz-study-placeholder" role="alert">${escapeHtml(error.message)}</p>`;
  }
}

function normalizeAnswer(value) {
  return String(value ?? "").toLowerCase().trim().replace(/[.,!?;:()[\]{}]/g, "").replace(/\s+/g, " ");
}

function isCorrect(question, answer) {
  if (question.type === "multiple-select") {
    if (!Array.isArray(answer) || !Array.isArray(question.answer) || answer.length !== question.answer.length) return false;
    const selected = new Set(answer);
    return selected.size === answer.length && question.answer.every((item) => selected.has(item));
  }
  if (Array.isArray(question.answer)) return question.answer.some((item) => normalizeAnswer(item) === normalizeAnswer(answer));
  return normalizeAnswer(question.answer) === normalizeAnswer(answer);
}

function scoreSummary() {
  const scored = activeQuiz.questions.filter((q) => !q.manualReview);
  const manual = activeQuiz.questions.filter((q) => q.manualReview);
  const correct = scored.filter((q) => isCorrect(q, quizAnswers[activeQuiz.questions.indexOf(q)]?.value)).length
    + manual.filter((q) => quizAnswers[activeQuiz.questions.indexOf(q)]?.manualCorrect === true).length;
  const waiting = manual.filter((q) => quizAnswers[activeQuiz.questions.indexOf(q)]?.manualCorrect == null).length;
  const graded = scored.length + manual.length - waiting;
  return { correct, waiting, graded, total: activeQuiz.questions.length };
}

function quizScorePercent(score) {
  if (!Number.isInteger(score?.correct) || !Number.isInteger(score?.total) || score.total <= 0) {
    return null;
  }
  return Math.round((score.correct / score.total) * 100);
}

async function saveBestQuizResult() {
  if (quizReviewMode) return false;
  const score = scoreSummary();
  const existing = workspace.bestQuizResults[activeQuiz.id];
  const isBetter = !existing
    || score.correct * existing.total > existing.correct * score.total
    || (score.correct * existing.total === existing.correct * score.total && score.graded > existing.graded);
  if (!isBetter) return false;
  workspace.bestQuizResults[activeQuiz.id] = {
    correct: score.correct,
    graded: score.graded,
    waiting: score.waiting,
    total: score.total,
    completedAt: new Date().toISOString(),
    answers: quizAnswers.map((answer) => ({
      value: answer?.value ?? "",
      manualCorrect: answer?.manualCorrect ?? null
    }))
  };
  try {
    const response = await fetch("/api/quizzes/result", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quizId: activeQuiz.id,
        result: workspace.bestQuizResults[activeQuiz.id]
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not save the quiz result.");
    if (Number.isInteger(data.revision)) workspace.revision = data.revision;
  } catch (error) {
    console.error("Could not save quiz result.", error);
    workspace.bestQuizResults = await readServerWorkspace().then((latest) => latest.bestQuizResults).catch(() => workspace.bestQuizResults);
    showErrorToast(error.message);
    return false;
  }
  return true;
}

function viewBestQuizResult(quizId) {
  const quiz = quizLibrary.find((item) => item.id === quizId);
  const result = workspace.bestQuizResults[quizId];
  if (!quiz || !result) {
    showToast("There is no saved result for this quiz.");
    return;
  }
  activeQuiz = quiz;
  quizAnswers = result.answers.map((answer) => ({ ...answer }));
  viewingBestResult = true;
  quizReviewMode = false;
  setPage("quiz-results");
}

function missedQuizQuestionIndices(quiz, answers) {
  return quiz.questions.flatMap((question, index) => {
    const response = answers[index];
    const needsReview = question.manualReview
      ? response?.manualCorrect !== true
      : !isCorrect(question, response?.value);
    return needsReview ? [index] : [];
  });
}

function startMissedQuestionReview() {
  const answers = viewingBestResult ? workspace.bestQuizResults[activeQuiz.id]?.answers ?? quizAnswers : quizAnswers;
  const missedQuestions = missedQuizQuestionIndices(activeQuiz, answers).map((index) => activeQuiz.questions[index]);
  if (!missedQuestions.length) {
    showToast("There are no missed questions to review.");
    return;
  }
  activeQuiz = {
    ...activeQuiz,
    id: `${activeQuiz.id}-review-${Date.now()}`,
    title: `${activeQuiz.title} · Missed questions`,
    description: "Practice the questions that need another look.",
    questions: missedQuestions
  };
  viewingBestResult = false;
  quizReviewMode = true;
  quizIndex = 0;
  activeQuizOptionOrders = createQuizOptionOrders(activeQuiz);
  quizAnswers = createEmptyQuizAnswers(activeQuiz);
  setPage("quiz-run");
}

function renderQuizResults() {
  const bestResult = viewingBestResult ? workspace.bestQuizResults[activeQuiz.id] : null;
  const score = bestResult ?? scoreSummary();
  const resultAnswers = bestResult?.answers ?? quizAnswers;
  const resultRows = activeQuiz.questions.map((question, index) => {
    const response = resultAnswers[index];
    const answer = response?.value ?? "";
    const correct = question.manualReview ? response?.manualCorrect : isCorrect(question, answer);
    const status = correct == null ? "pending" : correct ? "correct" : "incorrect";
    const statusText = correct == null ? "SELF-REVIEW NEEDED" : correct ? "CORRECT" : "REVIEW THIS ONE";
    const answerText = Array.isArray(answer) ? answer.join(", ") : answer;
    const key = Array.isArray(question.answer) ? question.answer.join(question.type === "multiple-select" ? ", " : " / ") : question.answer;
    const manualActions = viewingBestResult ? "" : `<div class="manual-actions"><button class="${response?.manualCorrect === true ? "selected" : ""}" data-manual-grade="${index}" data-grade="true">I got it right</button><button class="${response?.manualCorrect === false ? "selected" : ""}" data-manual-grade="${index}" data-grade="false">I need to review</button></div>`;
    const image = renderQuizQuestionImage(activeQuiz, question);
    return `<article class="result-row"><h3>${index + 1}. ${escapeHtml(question.text)}</h3>${image}<p class="result-answer"><strong>Your answer:</strong> ${escapeHtml(answerText || "No answer")}</p>${question.manualReview ? `<p class="result-answer"><strong>Study prompt:</strong> ${escapeHtml(question.reviewPrompt || "Check your course notes for the expected answer.")}</p>${manualActions}` : `<p class="result-answer"><strong>Answer:</strong> ${escapeHtml(key || "Check your notes")}</p>`}${question.explanation ? `<p class="result-answer">${escapeHtml(question.explanation)}</p>` : ""}<span class="result-feedback ${status}">${statusText}</span></article>`;
  }).join("");
  const scoreText = score.waiting ? `${score.correct} correct so far · ${score.waiting} need self-review` : `${score.correct} of ${score.total} correct`;
  const scorePercent = quizScorePercent(score);
  const scorePercentText = scorePercent === null ? "" : ` · ${scorePercent}%`;
  const resultDate = bestResult ? new Date(bestResult.completedAt).toLocaleString() : "";
  const heading = viewingBestResult ? "Your best result." : quizReviewMode ? "Review round results." : "Your results.";
  const exporter = typeof activeQuiz.exportedBy === "string" && activeQuiz.exportedBy.trim()
    ? ` Exported by ${escapeHtml(activeQuiz.exportedBy)}.`
    : "";
  const description = viewingBestResult
    ? `Best saved result${resultDate ? ` · completed ${escapeHtml(resultDate)}` : ""}.${exporter}`
    : quizReviewMode
      ? "This review round is temporary and won’t replace your saved best result."
      : "Review what you know and use the tricky bits to guide your next study session.";
  const missedCount = missedQuizQuestionIndices(activeQuiz, resultAnswers).length;
  const missedButton = missedCount
    ? `<button class="button button-quiet" data-review-missed>Review missed questions (${missedCount})</button>`
    : "";
  const practiceLabel = quizReviewMode ? "Try this set again" : "Practice again";
  app.innerHTML = `${pageHeading("NICE WORK SHOWING UP", heading, description, `<button class="button button-quiet" data-view="quizzes">Back to quiz lab</button>`)}
    <section class="result-summary"><h2>${scoreText}${scorePercentText}</h2><p>${score.graded} of ${score.total} questions graded. Take a moment with the self-review questions below.</p></section>
    <section class="section-card">${resultRows}</section>
    <div class="quiz-result-actions">${missedButton}<button class="button button-primary" data-restart-quiz>${practiceLabel} <span>↗</span></button></div>`;
}

function openClassDialog(item) {
  const dialog = document.querySelector("#class-dialog");
  const form = document.querySelector("#class-form");
  form.reset();
  form.elements.id.value = item?.id ?? "";
  form.elements.name.value = item?.name ?? "";
  const itemIndex = item ? workspace.classes.findIndex((entry) => entry.id === item.id) : workspace.classes.length;
  form.elements.color.value = classColor(item, Math.max(itemIndex, 0));
  form.elements.instructor.value = item?.instructor ?? "";
  form.elements.details.value = item?.details ?? "";
  document.querySelector("#class-dialog-title").textContent = item ? "Edit course" : "Add a course";
  dialog.showModal();
  form.elements.name.focus();
}

function openAssignmentDialog(assignment = null) {
  const classes = activeClasses();
  if (!classes.length) {
    showToast("Add a course before creating an assignment.");
    return;
  }
  const form = document.querySelector("#assignment-form");
  form.reset();
  form.elements.id.value = assignment?.id ?? "";
  form.elements.title.value = assignment?.title ?? "";
  form.elements.classId.innerHTML = classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("");
  form.elements.classId.value = assignment?.classId ?? classes[0].id;
  form.elements.dueDate.value = assignment?.dueDate ?? "";
  form.elements.notes.value = assignment?.notes ?? "";
  form.elements.link.value = assignment?.link ?? "";
  document.querySelector("#assignment-dialog-title").textContent = assignment ? "Edit assignment" : "Add an assignment";
  document.querySelector("#assignment-submit-button").textContent = assignment ? "Save changes" : "Add assignment";
  document.querySelector("#assignment-dialog").showModal();
  form.elements.title.focus();
}

function openCalendarEventDialog(eventItem = null, selectedDate = dateKey(calendarDate)) {
  const classes = activeClasses();
  if (!classes.length) {
    showToast("Add a course before creating a calendar event.");
    return;
  }
  const form = document.querySelector("#calendar-event-form");
  form.reset();
  form.elements.id.value = eventItem?.eventId ?? "";
  form.elements.title.value = eventItem?.title ?? "";
  form.elements.classId.innerHTML = classes.map((item, index) =>
    `<option value="${escapeHtml(item.id)}" ${eventItem?.classId === item.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`
  ).join("");
  form.elements.type.value = eventItem?.type ?? "lecture";
  form.elements.startDate.value = eventItem?.startDate ?? selectedDate;
  form.elements.startTime.value = eventItem?.startTime ?? "09:00";
  form.elements.endTime.value = eventItem?.endTime ?? "10:00";
  form.elements.recurrence.value = eventItem?.recurrence ?? "none";
  form.elements.recurrenceEndDate.value = eventItem?.recurrenceEndDate ?? "";
  document.querySelector("#calendar-event-dialog-title").textContent = eventItem ? "Edit calendar event" : "Add a calendar event";
  const deleteButton = document.querySelector("[data-delete-calendar-event]");
  deleteButton.hidden = !eventItem;
  deleteButton.textContent = eventItem?.recurrence === "weekly" ? "Delete series" : "Delete event";
  updateRecurrenceFields();
  document.querySelector("#calendar-event-dialog").showModal();
  form.elements.title.focus();
}

function updateRecurrenceFields() {
  const weekly = document.querySelector("#calendar-event-form").elements.recurrence.value === "weekly";
  document.querySelector("#recurrence-end-row").hidden = !weekly;
  document.querySelector("#recurrence-help").hidden = !weekly;
}

async function saveCalendarEvent(form) {
  const id = form.elements.id.value;
  const payload = {
    title: form.elements.title.value.trim(),
    classId: form.elements.classId.value,
    type: form.elements.type.value,
    startDate: form.elements.startDate.value,
    startTime: form.elements.startTime.value,
    endTime: form.elements.endTime.value,
    recurrence: form.elements.recurrence.value,
    recurrenceEndDate: form.elements.recurrenceEndDate.value
  };
  if (id) payload.id = id;
  try {
    const response = await fetch("/api/calendar/events", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Calendar event save failed with status ${response.status}.`);
    form.closest("dialog").close();
    await renderCalendar();
    showToast(id ? "Calendar event updated." : "Calendar event added.");
  } catch (error) {
    console.error("Could not save calendar event.", error);
    showToast(error.message);
  }
}

async function deleteCalendarEvent(eventId) {
  try {
    const response = await fetch(`/api/calendar/events?id=${encodeURIComponent(eventId)}`, { method: "DELETE" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Calendar event delete failed with status ${response.status}.`);
    document.querySelector("#calendar-event-dialog").close();
    await renderCalendar();
    showToast("Calendar event deleted.");
  } catch (error) {
    console.error("Could not delete calendar event.", error);
    showToast(error.message);
  }
}

function validateQuiz(quiz) {
  if (!quiz || typeof quiz !== "object" || typeof quiz.title !== "string" || !Array.isArray(quiz.questions) || !quiz.questions.length) return false;
  return quiz.questions.every((question) => {
    const validType = ["multiple-choice", "multiple-select", "boolean", "short-answer"].includes(question.type);
    const validText = typeof question.text === "string" && question.text.trim().length > 0;
    const validOptions = question.type === "short-answer" || (Array.isArray(question.options) && question.options.length > 1 && question.options.every((option) => typeof option === "string"));
    const validAnswer = question.manualReview === true || typeof question.answer === "string" || Array.isArray(question.answer);
    const validMaxSelections = question.type !== "multiple-select" || question.maxSelections == null
      || (Number.isInteger(question.maxSelections) && question.maxSelections >= 1
        && Array.isArray(question.options) && question.maxSelections <= question.options.length
        && (question.manualReview === true || !Array.isArray(question.answer)
          || question.answer.length <= question.maxSelections));
    const validMultiSelectAnswer = question.type !== "multiple-select" || question.manualReview === true
      || (Array.isArray(question.answer) && question.answer.length > 0
        && new Set(question.answer).size === question.answer.length
        && question.answer.every((answer) => typeof answer === "string" && question.options?.includes(answer)));
    const validImage = question.image == null
      ? !question.imageAlt
      : isValidQuizImagePath(question.image) && typeof question.imageAlt === "string" && question.imageAlt.trim().length > 0;
    return validType && validText && validOptions && validAnswer && validMaxSelections && validMultiSelectAnswer && validImage;
  });
}

async function loadQuizLibrary() {
  quizLibrary = workspace.quizzes.filter(validateQuiz);
  render();
}

async function startQuiz(quizId) {
  activeQuiz = quizLibrary.find((quiz) => quiz.id === quizId);
  if (!activeQuiz) {
    showToast("That quiz could not be found.");
    return;
  }
  if (!await clearPausedQuizProgress(quizId)) return;
  viewingBestResult = false;
  quizReviewMode = false;
  quizIndex = 0;
  activeQuizOptionOrders = createQuizOptionOrders(activeQuiz);
  quizAnswers = createEmptyQuizAnswers(activeQuiz);
  setPage("quiz-run");
  await saveActiveQuizProgress();
}

function shuffleOptions(options) {
  const shuffled = [...options];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  if (shuffled.length > 1 && shuffled.every((option, index) => option === options[index])) {
    shuffled.push(shuffled.shift());
  }
  return shuffled;
}

function createQuizOptionOrders(quiz) {
  return quiz.questions.map((question) =>
    ["multiple-choice", "multiple-select"].includes(question.type) ? shuffleOptions(question.options) : null
  );
}

function isValidQuizOptionOrders(quiz, orders) {
  return Array.isArray(orders)
    && orders.length === quiz.questions.length
    && orders.every((options, index) => {
      const question = quiz.questions[index];
      if (!["multiple-choice", "multiple-select"].includes(question.type)) return options === null;
      if (!Array.isArray(options) || options.length !== question.options.length) return false;
      const sortedOptions = [...options].sort();
      const sortedQuestionOptions = [...question.options].sort();
      return sortedOptions.every((option, optionIndex) => option === sortedQuestionOptions[optionIndex]);
    });
}

async function resumeQuiz(quizId) {
  const quiz = quizLibrary.find((item) => item.id === quizId);
  if (!quiz) {
    showToast("That quiz could not be found.");
    return;
  }
  const progress = getPausedQuizProgress(quiz);
  if (!progress) {
    if (!await clearPausedQuizProgress(quizId)) return;
    showToast("That saved quiz progress is no longer available.");
    renderQuizzes();
    return;
  }
  activeQuiz = quiz;
  viewingBestResult = false;
  quizReviewMode = false;
  activeQuizOptionOrders = isValidQuizOptionOrders(quiz, progress.optionOrders)
    ? progress.optionOrders
    : createQuizOptionOrders(quiz);
  quizIndex = progress.index;
  quizAnswers = progress.answers.map((answer, index) => {
    const value = quiz.questions[index]?.type === "multiple-select"
      ? Array.isArray(answer?.value) && answer.value.every((item) => typeof item === "string") ? answer.value : []
      : typeof answer?.value === "string" ? answer.value : "";
    const resumedValue = quiz.questions[index]?.type === "multiple-select"
      ? (getQuizMaxSelections(quiz.questions[index])
        ? value.slice(0, getQuizMaxSelections(quiz.questions[index]))
        : value)
      : value;
    return {
      value: resumedValue,
      manualCorrect: typeof answer?.manualCorrect === "boolean" ? answer.manualCorrect : null
    };
  });
  setPage("quiz-run");
}

async function saveActiveQuizProgress() {
  if (!activeQuiz || page !== "quiz-run" || !quizAnswers.length) return true;
  clearTimeout(quizProgressSaveTimer);
  quizProgressSaveTimer = null;
  collectCurrentAnswer();
  if (quizReviewMode) return true;
  const quizId = activeQuiz.id;
  const progress = {
    fingerprint: quizFingerprint(activeQuiz),
    index: quizIndex,
    answers: quizAnswers.map((answer) => ({
      value: answer?.value ?? "",
      manualCorrect: answer?.manualCorrect ?? null
    })),
    optionOrders: activeQuizOptionOrders,
    savedAt: new Date().toISOString()
  };
  quizProgressSaveQueue = quizProgressSaveQueue.then(
    () => writePausedQuizProgress(quizId, progress),
    () => writePausedQuizProgress(quizId, progress)
  );
  const saved = await quizProgressSaveQueue;
  const status = app.querySelector("[data-quiz-progress-status]");
  if (status && activeQuiz?.id === quizId) {
    status.textContent = saved ? "Progress saved automatically." : "Progress could not be saved.";
    status.dataset.error = String(!saved);
  }
  return saved;
}

function scheduleQuizProgressSave() {
  if (!activeQuiz || page !== "quiz-run") return;
  collectCurrentAnswer();
  clearTimeout(quizProgressSaveTimer);
  quizProgressSaveTimer = setTimeout(() => {
    quizProgressSaveTimer = null;
    void saveActiveQuizProgress();
  }, 350);
}

async function pauseQuiz() {
  if (!activeQuiz) return;
  if (quizReviewMode) {
    collectCurrentAnswer();
    setPage("quiz-results");
    return;
  }
  const saved = await saveActiveQuizProgress();
  if (!saved) return;
  await setPage("quizzes", "", false);
  showToast("Quiz progress saved. You can resume it from Quiz Lab.");
}

function downloadQuiz(quizId) {
  const quiz = quizLibrary.find((item) => item.id === quizId);
  if (!quiz) {
    showToast("That quiz could not be found.");
    return;
  }
  void (async () => {
    try {
      const response = await fetch(`/api/quizzes/export?id=${encodeURIComponent(quiz.id)}`);
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || `Quiz export failed with status ${response.status}.`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${quiz.id || "fieldnotes-quiz"}.quiz`;
      link.click();
      URL.revokeObjectURL(url);
      workspace = await readServerWorkspace();
      quizLibrary = workspace.quizzes.filter(validateQuiz);
      render();
    } catch (error) {
      console.error("Quiz export failed.", error);
      showToast(error.message);
    }
  })();
}

function closeFileContextMenus(exceptWrap = null) {
  document.querySelectorAll(".file-context-menu-wrap").forEach((wrap) => {
    if (wrap === exceptWrap) return;
    wrap.querySelector(".file-context-menu")?.setAttribute("hidden", "");
    wrap.querySelector("[data-file-context-menu]")?.setAttribute("aria-expanded", "false");
  });
}

document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest(".file-context-menu-wrap")) closeFileContextMenus();
});

document.addEventListener("click", async (event) => {
  if (event.target instanceof HTMLDialogElement && event.target.open) {
    const bounds = event.target.getBoundingClientRect();
    const clickedOutside = event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom;
    if (clickedOutside) {
      event.target.close();
      return;
    }
  }
  const target = event.target.closest("button, a, [data-close-dialog]");
  if (!target) return;
  if (target.hasAttribute("data-file-context-menu")) {
    const wrap = target.closest(".file-context-menu-wrap");
    const panel = wrap?.querySelector(".file-context-menu");
    if (!wrap || !panel) return;
    const opening = panel.hidden;
    closeFileContextMenus(wrap);
    panel.hidden = !opening;
    target.setAttribute("aria-expanded", String(opening));
    if (opening) {
      panel.style.visibility = "hidden";
      const buttonRect = target.getBoundingClientRect();
      panel.style.left = `${Math.max(8, Math.min(buttonRect.right - 150, window.innerWidth - 158))}px`;
      panel.style.top = `${buttonRect.bottom + 4}px`;
      panel.style.visibility = "";
      const menuRect = panel.getBoundingClientRect();
      if (menuRect.bottom > window.innerHeight - 8) {
        panel.style.top = `${Math.max(8, buttonRect.top - menuRect.height - 4)}px`;
      }
    }
    return;
  }
  if (target.closest(".file-context-menu")) closeFileContextMenus();
  else if (!target.closest(".file-context-menu-wrap")) closeFileContextMenus();
  if (target.dataset.startDocumentCreate) {
    const menu = target.closest("[data-document-create-menu]");
    menu.querySelector("[data-document-create-options]").hidden = true;
    const form = target.dataset.startDocumentCreate === "folder"
      ? menu.querySelector("[data-create-document-folder-form]")
      : menu.querySelector("[data-create-document-form]");
    form.hidden = false;
    form.elements.name.focus();
    return;
  }
  if (target.hasAttribute("data-cancel-document-create")) {
    const menu = target.closest("[data-document-create-menu]");
    menu.querySelectorAll(".note-create-entry").forEach((form) => {
      form.reset();
      form.hidden = true;
    });
    menu.querySelector("[data-document-create-options]").hidden = false;
    menu.querySelector("[data-start-document-create]").focus();
    return;
  }
  if (target.dataset.startNoteCreate) {
    const menu = target.closest("[data-note-create-menu]");
    menu.querySelector("[data-note-create-options]").hidden = true;
    const form = menu.querySelector(`[data-create-${target.dataset.startNoteCreate}-form]`);
    form.hidden = false;
    form.elements.name.focus();
    return;
  }
  if (target.hasAttribute("data-cancel-note-create")) {
    const menu = target.closest("[data-note-create-menu]");
    menu.querySelectorAll(".note-create-entry").forEach((form) => {
      form.reset();
      form.hidden = true;
    });
    menu.querySelector("[data-note-create-options]").hidden = false;
    menu.querySelector("[data-start-note-create]").focus();
    return;
  }
  if (target.hasAttribute("data-toggle-quiz-class")) {
    const groupKey = target.dataset.toggleQuizClass;
    const collapsed = !collapsedQuizClassGroups.has(groupKey);
    if (collapsed) collapsedQuizClassGroups.add(groupKey);
    else collapsedQuizClassGroups.delete(groupKey);
    target.setAttribute("aria-expanded", String(!collapsed));
    target.querySelector(".quiz-class-group-chevron").textContent = collapsed ? "›" : "⌄";
    target.closest(".quiz-class-group").querySelector(".quiz-class-group-grid").hidden = collapsed;
    return;
  }
  if (!target.hasAttribute("data-open-document")) cancelPendingDocumentOpen();
  if (target.hasAttribute("data-close-quiz-study")) {
    closeQuizStudyPanel();
    return;
  }
  if (target.hasAttribute("data-open-quiz-study")) {
    if (!await saveActiveQuizProgress()) return;
    const dialog = app.querySelector(".quiz-study-dialog");
    setQuizStudyPreviewMode(false);
    dialog?.showModal();
    app.querySelector("#quiz-study-search")?.focus();
    if (quizStudyReference) void openQuizStudyReference(quizStudyReference.type, quizStudyReference.path);
    else if (quizStudyQuery.trim()) void searchQuizStudyReferences();
    else void browseQuizStudyDirectory();
    return;
  }
  if (target.hasAttribute("data-quiz-study-back")) {
    setQuizStudyPreviewMode(false);
    app.querySelector(".quiz-study-results [data-quiz-study-open]")?.focus();
    return;
  }
  if (target.dataset.quizStudyTab) {
    if (!["notes", "documents"].includes(target.dataset.quizStudyTab)) return;
    setQuizStudyPreviewMode(false);
    quizStudyTab = target.dataset.quizStudyTab;
    quizStudySearchResults[quizStudyTab] = [];
    app.querySelectorAll("[data-quiz-study-tab]").forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.quizStudyTab === quizStudyTab));
    });
    quizStudySearchError = "";
    renderQuizStudyResults();
    if (quizStudyQuery.trim()) void searchQuizStudyReferences();
    else void browseQuizStudyDirectory();
    return;
  }
  if (target.hasAttribute("data-quiz-study-folder")) {
    setQuizStudyPreviewMode(false);
    const folder = target.dataset.quizStudyFolder || "";
    quizStudyFolders[quizStudyTab] = folder;
    quizStudyQuery = "";
    quizStudySearchError = "";
    app.querySelector("#quiz-study-search").value = "";
    quizStudyDirectoryResults[quizStudyTab] = [];
    void browseQuizStudyDirectory();
    return;
  }
  if (target.dataset.quizStudyOpen) {
    await openQuizStudyReference(target.dataset.quizStudyOpen, target.dataset.quizStudyPath);
    return;
  }
  if (target.id === "mobile-nav-toggle") {
    setMobileNavOpen(target.getAttribute("aria-expanded") !== "true");
    return;
  }
  if (target.hasAttribute("data-mobile-nav-close")) {
    closeMobileNav();
    return;
  }
  if (target.hasAttribute("data-move-image-file")) {
    moveSelectedImage(
      Number(target.dataset.moveImageFile),
      Number(target.dataset.moveDirection)
    );
    return;
  }
  if (target.hasAttribute("data-remove-image-file")) {
    const index = Number(target.dataset.removeImageFile);
    if (Number.isInteger(index) && index >= 0 && index < selectedImageFiles.length) {
      selectedImageFiles.splice(index, 1);
      updateImageSelectionUi();
    }
    return;
  }
  if (target.hasAttribute("data-convert-docx")) {
    await convertSelectedDocx();
    return;
  }
  if (target.hasAttribute("data-convert-images")) {
    await convertSelectedImages();
    return;
  }
  if (target.dataset.moveDashboardWidget) {
    await moveDashboardWidget(target.dataset.moveDashboardWidget, target.dataset.moveDirection);
    return;
  }
  if (target.hasAttribute("data-reset-dashboard-layout")) {
    workspace.dashboardLayout = cloneDashboardLayout();
    if (await saveDashboardLayout(true)) showToast("Dashboard layout reset.");
    return;
  }
  if (target.hasAttribute("data-test-collabora-connection")) {
    await testCollaboraConnection(target);
    return;
  }
  if (target.hasAttribute("data-retry-dashboard-week")) {
    await loadDashboardWeek();
    return;
  }
  if (target.hasAttribute("data-retry")) {
    await initialize();
    return;
  }
  if (target.hasAttribute("data-retry-notes")) {
    await renderNotes();
    return;
  }
  if (target.hasAttribute("data-retry-calendar")) {
    await renderCalendar();
    return;
  }
  if (target.hasAttribute("data-calendar-prev")) {
    calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1);
    await renderCalendar();
    return;
  }
  if (target.hasAttribute("data-calendar-next")) {
    calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1);
    await renderCalendar();
    return;
  }
  if (target.hasAttribute("data-calendar-today")) {
    calendarDate = new Date();
    await renderCalendar();
    return;
  }
  if (target.hasAttribute("data-add-calendar-event")) {
    openCalendarEventDialog(null, target.dataset.calendarDate || dateKey(new Date()));
    return;
  }
  if (target.dataset.editCalendarEvent) {
    const eventItem = calendarEvents.find((item) => item.eventId === target.dataset.editCalendarEvent);
    if (eventItem) openCalendarEventDialog(eventItem);
    return;
  }
  if (target.hasAttribute("data-delete-calendar-event")) {
    const eventId = document.querySelector("#calendar-event-form").elements.id.value;
    if (eventId && await confirmAction("Delete calendar event?", "Delete this event and all its weekly occurrences? This cannot be undone.", "Delete event")) {
      await deleteCalendarEvent(eventId);
    }
    return;
  }
  if (target.hasAttribute("data-retry-documents")) {
    await renderDocuments();
    return;
  }
  if (target.hasAttribute("data-refresh-document-browser")) {
    await refreshDocumentBrowser(true);
    return;
  }
  if (target.dataset.moveDocument) {
    await openDocumentMoveDialog(target.dataset.moveDocument);
    return;
  }
  if (target.hasAttribute("data-browse-documents")) {
    app.querySelector("#document-upload-input")?.click();
    return;
  }
  if (target.hasAttribute("data-open-linked-notes")) {
    currentNoteFolder = "";
    resetNoteSearch();
    await setPage("notes");
    return;
  }
  if (target.dataset.openDocumentFolder !== undefined) {
    documentFolder = target.dataset.openDocumentFolder;
    activeDocumentPath = "";
    activeDocumentMode = "";
    if (documentViewer) {
      documentViewer.destroy();
      documentViewer = null;
    }
    await renderDocuments();
    return;
  }
  if (target.dataset.openDocument) {
    const path = target.dataset.openDocument;
    const file = documentIndex.files.find((item) => item.path === path);
    if (file?.canEdit && collaboraIsAvailable() && event.detail > 0) {
      if (event.detail >= 2) {
        cancelPendingDocumentOpen();
        await openDocumentInCollabora(path);
      } else {
        cancelPendingDocumentOpen();
        pendingDocumentOpenPath = path;
        documentOpenTimer = setTimeout(() => {
          const pendingPath = pendingDocumentOpenPath;
          cancelPendingDocumentOpen();
          if (page === "documents" && pendingPath) void openDocument(pendingPath);
        }, 250);
      }
    } else {
      cancelPendingDocumentOpen();
      await openDocument(path);
    }
    return;
  }
  if (target.hasAttribute("data-edit-document")) {
    await openDocumentInCollabora(activeDocumentPath);
    return;
  }
  if (target.hasAttribute("data-delete-document")) {
    await deleteDocument(target.dataset.deleteDocument);
    return;
  }
  if (target.hasAttribute("data-delete-document-folder")) {
    await deleteDocumentFolder(target.dataset.deleteDocumentFolder);
    return;
  }
  if (target.hasAttribute("data-toggle-document-browser")) {
    documentBrowserVisible = !documentBrowserVisible;
    const layout = app.querySelector(".documents-layout");
    layout?.classList.toggle("browser-hidden", !documentBrowserVisible);
    app.querySelectorAll("[data-toggle-document-browser]").forEach((button) => {
      button.setAttribute("aria-expanded", String(documentBrowserVisible));
    });
    return;
  }
  if (target.hasAttribute("data-close-document")) {
    activeDocumentPath = "";
    activeDocumentMode = "";
    if (documentViewer) {
      documentViewer.destroy();
      documentViewer = null;
    }
    renderDocumentsWorkspace();
    return;
  }
  if (target.dataset.openNoteFolder !== undefined) {
    currentNoteFolder = target.dataset.openNoteFolder;
    resetNoteSearch();
    renderNotesWorkspace();
  }
  if (target.hasAttribute("data-refresh-notes-browser")) {
    await refreshNotesBrowser(true);
    return;
  }
  if (target.dataset.moveNote) {
    openNoteMoveDialog(target.dataset.moveNote);
    return;
  }
  if (target.dataset.deleteNote) {
    await deleteNoteFile(target.dataset.deleteNote);
    return;
  }
  if (target.dataset.deleteNoteFolder) {
    await deleteNoteFolder(target.dataset.deleteNoteFolder);
    return;
  }
  if (target.dataset.togglePinnedNote !== undefined) {
    await togglePinnedNote(target.dataset.togglePinnedNote);
    return;
  }
  if (target.dataset.togglePinnedNoteFolder !== undefined) {
    await togglePinnedNoteFolder(target.dataset.togglePinnedNoteFolder);
    return;
  }
  if (target.dataset.openDashboardNote) {
    await setPage("notes", target.dataset.openDashboardNote);
    return;
  }
  if (target.dataset.openDashboardFolder) {
    currentNoteFolder = target.dataset.openDashboardFolder;
    noteBrowserVisible = true;
    await setPage("notes");
    return;
  }
  if (target.hasAttribute("data-toggle-note-browser")) {
    noteBrowserVisible = !noteBrowserVisible;
    const layout = app.querySelector(".notes-layout");
    layout?.classList.toggle("browser-hidden", !noteBrowserVisible);
    app.querySelectorAll("[data-toggle-note-browser]").forEach((button) => {
      button.setAttribute("aria-expanded", String(noteBrowserVisible));
    });
  }
  if (target.dataset.openNote) await openNote(target.dataset.openNote);
  if (target.hasAttribute("data-note-heading-index")) {
    const headingIndex = Number(target.dataset.noteHeadingIndex);
    const headings = app.querySelectorAll("#note-wysiwyg h1, #note-wysiwyg h2, #note-wysiwyg h3, #note-wysiwyg h4, #note-wysiwyg h5, #note-wysiwyg h6");
    if (Number.isInteger(headingIndex) && headingIndex >= 0 && headingIndex < headings.length) {
      headings[headingIndex].scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return;
  }
  if (target.dataset.noteCommand) runNoteCommand(target.dataset.noteCommand);
  if (target.hasAttribute("data-export-note")) {
    await downloadActiveNote();
    return;
  }
  if (target.hasAttribute("data-save-note")) await saveActiveNote();
  if (target.dataset.themeOption) {
    const theme = THEME_PALETTES.find((option) => option.id === target.dataset.themeOption);
    if (!theme) {
      console.error("An unavailable theme palette was selected.");
      return;
    }
    try {
      const response = await fetch("/api/settings/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: theme.id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the theme.");
      workspace.theme = theme.id;
      if (Number.isInteger(data.revision)) workspace.revision = data.revision;
      applyTheme(theme.id);
      renderSettings();
      showToast(`${theme.name} theme saved to your study workspace.`);
    } catch (error) {
      console.error("Could not save theme.", error);
      showErrorToast(error.message);
    }
    return;
  }
  if (target.dataset.mobileNavSide) {
    const side = target.dataset.mobileNavSide;
    if (!["left", "right"].includes(side)) {
      console.error("An unavailable mobile navigation position was selected.");
      return;
    }
    try {
      const response = await fetch("/api/settings/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobileNavSide: side })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the mobile navigation position.");
      workspace.mobileNavSide = side;
      if (Number.isInteger(data.revision)) workspace.revision = data.revision;
      applyMobileNavSide(side);
      renderSettings();
      showToast(`Mobile navigation set to the ${side} side.`);
    } catch (error) {
      console.error("Could not save mobile navigation position.", error);
      showErrorToast(error.message);
    }
    return;
  }
  if (target.hasAttribute("data-refresh-notes")) {
    if (await saveActiveNote()) {
      try {
        notesIndex = await fetchNotesIndex();
        if (activeNotePath) {
          const response = await fetch(`/api/notes/file?path=${encodeURIComponent(activeNotePath)}`);
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || `Note request failed with status ${response.status}.`);
          activeNoteContent = data.content;
        }
        renderNotesWorkspace();
        if (noteSearchQuery.trim()) void performNoteSearch();
        showToast("Notes refreshed from disk.");
      } catch (error) {
        console.error("Could not refresh Markdown notes.", error);
        showToast(error.message);
      }
    }
  }
  if (target.dataset.view) {
    event.preventDefault();
    setPage(target.dataset.view);
  }
  if (target.hasAttribute("data-add-class")) openClassDialog();
  if (target.dataset.classArchiveView) {
    classArchiveView = target.dataset.classArchiveView;
    renderClasses();
    return;
  }
  if (target.dataset.archiveClass) {
    await setClassArchived(target.dataset.archiveClass, true);
    return;
  }
  if (target.dataset.unarchiveClass) {
    await setClassArchived(target.dataset.unarchiveClass, false);
    return;
  }
  if (target.hasAttribute("data-toggle-quiz-archive")) {
    quizArchiveView = quizArchiveView === "active" ? "archived" : "active";
    quizClassFilter = "all";
    renderQuizzes();
    return;
  }
  if (target.hasAttribute("data-quiz-help")) {
    document.querySelector("#quiz-help-dialog").showModal();
  }
  if (target.hasAttribute("data-open-quiz-import")) openQuizImportDialog();
  if (target.hasAttribute("data-create-manual-quiz")) {
    openManualQuizEditor();
    return;
  }
  if (target.dataset.resumeQuizDraft) {
    const draft = readQuizDrafts().find((item) => item.id === target.dataset.resumeQuizDraft);
    if (!draft) {
      showToast("That quiz draft could not be found.");
      renderQuizzes();
      return;
    }
    openManualQuizEditor(draft);
    return;
  }
  if (target.dataset.deleteQuizDraft) {
    await deleteQuizDraft(target.dataset.deleteQuizDraft);
    return;
  }
  if (target.hasAttribute("data-save-quiz-draft")) {
    await saveQuizDraft(document.querySelector("#quiz-edit-form"));
    return;
  }
  if (target.dataset.editQuiz) openQuizEditor(target.dataset.editQuiz);
  if (target.hasAttribute("data-add-quiz-question")) {
    const questions = document.querySelector("#quiz-editor-questions");
    const index = questions.querySelectorAll("[data-quiz-question]").length;
    const card = document.createElement("div");
    card.innerHTML = renderQuizQuestionEditor({
      type: "multiple-choice",
      text: "",
      options: ["Option 1", "Option 2"],
      answer: "Option 1"
    }, index);
    const question = card.firstElementChild;
    question.dataset.originalQuestion = "{}";
    questions.append(question);
    updateQuizQuestionEditorFields(question);
    return;
  }
  if (target.hasAttribute("data-save-quiz-question")) {
    const card = target.closest("[data-quiz-question]");
    if (!card) return;
    const question = readQuizQuestionEditor(card);
    const index = Array.from(document.querySelectorAll("#quiz-editor-questions [data-quiz-question]")).indexOf(card);
    const validationError = validateQuizQuestion(question);
    if (validationError) {
      showErrorToast(`Question ${index + 1}: ${validationError}`);
      card.open = true;
      card.querySelector("[data-question-text]").focus();
      return;
    }
    target.disabled = true;
    try {
      const form = document.querySelector("#quiz-edit-form");
      if (editingQuizId) {
        const workspaceIndex = workspace.quizzes.findIndex((quiz) => quiz.id === editingQuizId);
        const libraryIndex = quizLibrary.findIndex((quiz) => quiz.id === editingQuizId);
        if (workspaceIndex < 0 || libraryIndex < 0) {
          showErrorToast("That quiz could not be found.");
          return;
        }
        const baseQuiz = workspace.quizzes[workspaceIndex];
        const questions = [...baseQuiz.questions];
        if (index >= questions.length) questions.push(question);
        else questions[index] = question;
        const updatedQuiz = {
          ...baseQuiz,
          title: form.elements.title.value.trim() || baseQuiz.title,
          description: form.elements.description.value.trim(),
          answerKeyNote: form.elements.answerKeyNote.value.trim(),
          questions
        };
        workspace.quizzes[workspaceIndex] = updatedQuiz;
        delete workspace.bestQuizResults[editingQuizId];
        delete workspace.pausedQuizRuns[editingQuizId];
        if (!await persistWorkspace()) return;
        quizLibrary[libraryIndex] = updatedQuiz;
      } else if (editingQuizDraftId) {
        const drafts = readQuizDrafts();
        const draftIndex = drafts.findIndex((draft) => draft.id === editingQuizDraftId);
        const baseDraft = draftIndex >= 0
          ? drafts[draftIndex]
          : { id: editingQuizDraftId, category: "Manual quiz", questions: [] };
        const questions = [...(baseDraft.questions || [])];
        if (index >= questions.length) questions.push(question);
        else questions[index] = question;
        const updatedDraft = {
          ...baseDraft,
          title: form.elements.title.value.trim(),
          description: form.elements.description.value.trim(),
          answerKeyNote: form.elements.answerKeyNote.value.trim(),
          questions,
          savedAt: new Date().toISOString()
        };
        const nextDrafts = drafts.filter((draft) => draft.id !== editingQuizDraftId);
        nextDrafts.unshift(updatedDraft);
        if (!await writeQuizDrafts(nextDrafts)) return;
      } else {
        showErrorToast("Save or reopen this quiz before saving a question.");
        return;
      }
      card.dataset.originalQuestion = JSON.stringify(question);
      card.querySelector("[data-question-summary]").textContent = question.text;
      card.open = false;
      showToast(`Question ${index + 1} saved.`);
    } finally {
      target.disabled = false;
    }
    return;
  }
  if (target.hasAttribute("data-upload-quiz-image")) {
    const fileInput = target.closest("[data-quiz-question]")?.querySelector("[data-question-image-file]");
    if (fileInput) fileInput.click();
    return;
  }
  if (target.hasAttribute("data-remove-quiz-question")) {
    const questions = document.querySelectorAll("#quiz-editor-questions [data-quiz-question]");
    if (questions.length <= 1) {
      showToast("A quiz must have at least one question.");
      return;
    }
    target.closest("[data-quiz-question]").remove();
    document.querySelectorAll("#quiz-editor-questions [data-quiz-question]").forEach((card, index) => {
      card.querySelector(".quiz-question-summary-number").textContent = `QUESTION ${index + 1}`;
    });
    return;
  }
  if (target.dataset.editClass) openClassDialog(workspace.classes.find((item) => item.id === target.dataset.editClass));
  if (target.dataset.deleteClass) {
    const item = workspace.classes.find((existing) => existing.id === target.dataset.deleteClass);
    if (!item) return;
    const classQuizIds = workspace.quizzes
      .filter((quiz) => workspace.quizClasses[quiz.id] === item.id)
      .map((quiz) => quiz.id);
    const quizCount = classQuizIds.length;
    const quizLabel = `${quizCount} assigned ${quizCount === 1 ? "quiz" : "quizzes"}`;
    if (!await confirmAction("Delete class?", `Delete "${item.name}" and its assignments, calendar events, and ${quizLabel}? Its notes will be moved to Archived. This cannot be undone.`, "Delete class")) return;
    const quizIds = new Set(classQuizIds);
    workspace.classes = workspace.classes.filter((existing) => existing.id !== item.id);
    workspace.assignments = workspace.assignments.filter((assignment) => assignment.classId !== item.id);
    workspace.quizzes = workspace.quizzes.filter((quiz) => !quizIds.has(quiz.id));
    for (const [quizId, classId] of Object.entries(workspace.quizClasses)) {
      if (classId === item.id) {
        delete workspace.quizClasses[quizId];
        delete workspace.bestQuizResults[quizId];
        delete workspace.pausedQuizRuns[quizId];
      }
    }
    const sourceNotesFolder = item.archived
      ? `Archived/${classNotesFolderName(item.name)}`
      : item.notesFolder ?? classNotesFolderName(item.name);
    if (sourceNotesFolder !== "Archived") {
      const archiveNotesFolder = `Archived/${classNotesFolderName(item.name)}`;
      const movePinnedPath = (path) => (
        path === sourceNotesFolder
          ? archiveNotesFolder
          : path.startsWith(`${sourceNotesFolder}/`)
            ? `${archiveNotesFolder}${path.slice(sourceNotesFolder.length)}`
            : path
      );
      workspace.pinnedNotes = workspace.pinnedNotes.map(movePinnedPath);
      workspace.pinnedNoteFolders = workspace.pinnedNoteFolders.map(movePinnedPath);
    }
    if (quizClassFilter === item.id) quizClassFilter = "all";
    if (!await persistWorkspace()) return;
    quizLibrary = workspace.quizzes.filter(validateQuiz);
    render();
    showToast("Course and its related items removed. Its notes were moved to Archived.");
    return;
  }
  if (target.dataset.deleteQuiz) {
    const quiz = quizLibrary.find((item) => item.id === target.dataset.deleteQuiz);
    if (quiz) await deleteQuizzes([quiz.id], `Delete "${quiz.title}"? This cannot be undone.`, "Delete quiz?");
    return;
  }
  if (target.dataset.deleteClassQuizzes) {
    const item = workspace.classes.find((existing) => existing.id === target.dataset.deleteClassQuizzes);
    if (!item) return;
    const quizIds = workspace.quizzes
      .filter((quiz) => workspace.quizClasses[quiz.id] === item.id)
      .map((quiz) => quiz.id);
    const quizCount = quizIds.length;
    if (quizCount) {
      await deleteQuizzes(
        quizIds,
        `Delete all ${quizCount} ${quizCount === 1 ? "quiz" : "quizzes"} assigned to "${item.name}"? This cannot be undone.`,
        "Delete quizzes?"
      );
    }
    return;
  }
  if (target.dataset.viewBestResult) {
    viewBestQuizResult(target.dataset.viewBestResult);
    return;
  }
  if (target.dataset.editAssignment) {
    const assignment = workspace.assignments.find((item) => item.id === target.dataset.editAssignment);
    if (assignment) openAssignmentDialog(assignment);
    return;
  }
  if (target.hasAttribute("data-add-assignment")) openAssignmentDialog();
  if (target.hasAttribute("data-close-dialog")) target.closest("dialog").close();
  if (target.dataset.toggleAssignment) {
    const item = workspace.assignments.find((assignment) => assignment.id === target.dataset.toggleAssignment);
    if (item) {
      item.done = !item.done;
      if (!await persistWorkspace()) return;
      render();
    }
  }
  if (target.dataset.deleteAssignment) {
    const assignment = workspace.assignments.find((item) => item.id === target.dataset.deleteAssignment);
    if (!assignment || !await confirmAction("Delete assignment?", `Delete "${assignment.title}"? This cannot be undone.`, "Delete assignment")) return;
    workspace.assignments = workspace.assignments.filter((item) => item.id !== target.dataset.deleteAssignment);
    if (!await persistWorkspace()) return;
    render();
    showToast("Assignment removed.");
    return;
  }
  if (target.dataset.resumeQuiz) {
    await resumeQuiz(target.dataset.resumeQuiz);
    return;
  }
  if (target.dataset.startQuiz) await startQuiz(target.dataset.startQuiz);
  if (target.dataset.exportQuiz) downloadQuiz(target.dataset.exportQuiz);
  if (target.hasAttribute("data-pause-quiz")) {
    await pauseQuiz();
    return;
  }
  if (target.hasAttribute("data-quiz-prev") && quizIndex > 0) {
    collectCurrentAnswer();
    if (!await saveActiveQuizProgress()) return;
    quizIndex -= 1;
    renderQuizQuestion();
    await saveActiveQuizProgress();
    return;
  }
  if (target.hasAttribute("data-quiz-next")) {
    collectCurrentAnswer();
    if (!await saveActiveQuizProgress()) return;
    if (quizIndex < activeQuiz.questions.length - 1) {
      quizIndex += 1;
      renderQuizQuestion();
      await saveActiveQuizProgress();
    } else {
      if (!quizReviewMode && !await clearPausedQuizProgress(activeQuiz.id)) return;
      const completedReview = quizReviewMode;
      setPage("quiz-results");
      if (!completedReview) await saveBestQuizResult();
      renderQuizResults();
    }
  }
  if (target.dataset.manualGrade !== undefined) {
    quizAnswers[Number(target.dataset.manualGrade)].manualCorrect = target.dataset.grade === "true";
    if (!quizReviewMode) await saveBestQuizResult();
    renderQuizResults();
  }
  if (target.hasAttribute("data-review-missed")) startMissedQuestionReview();
  if (target.hasAttribute("data-restart-quiz")) {
    if (quizReviewMode) {
      viewingBestResult = false;
      quizIndex = 0;
      activeQuizOptionOrders = createQuizOptionOrders(activeQuiz);
      quizAnswers = createEmptyQuizAnswers(activeQuiz);
      setPage("quiz-run");
    } else {
      await startQuiz(activeQuiz.id);
    }
  }
});

document.addEventListener("submit", async (event) => {
  if (event.target.matches("#account-password-form")) {
    event.preventDefault();
    await saveAccountPassword(event.target);
    return;
  }
  if (event.target.matches("#account-username-form")) {
    event.preventDefault();
    await saveAccountUsername(event.target);
    return;
  }
  if (event.target.matches("[data-move-document-form]")) {
    event.preventDefault();
    await moveDocumentFile(event.target);
    return;
  }
  if (event.target.matches("[data-move-note-form]")) {
    event.preventDefault();
    await moveNoteFile(event.target);
    return;
  }
  if (event.target.matches("[data-subnet-calculator-form]")) {
    event.preventDefault();
    const form = event.target;
    const error = form.querySelector("#subnet-calculator-error");
    try {
      const results = calculateSubnet(form.elements.cidr.value);
      error.textContent = "";
      renderSubnetResults(results);
    } catch (validationError) {
      error.textContent = validationError.message;
      app.querySelector("[data-subnet-calculator-results]").innerHTML = `<p class="subnet-calculator-empty">Correct the address or prefix to see subnet details.</p>`;
    }
    return;
  }
  if (event.target.matches("[data-subnet-mask-form]")) {
    event.preventDefault();
    const form = event.target;
    const error = form.querySelector("#subnet-mask-error");
    try {
      renderSubnetMaskConversion(form.elements.mask.value);
      error.textContent = "";
    } catch (validationError) {
      error.textContent = validationError.message;
      app.querySelector("[data-subnet-mask-results]").innerHTML = `<p class="subnet-calculator-empty">Enter a valid CIDR prefix or contiguous subnet mask.</p>`;
    }
    return;
  }
  if (event.target.matches("[data-ipv6-calculator-form]")) {
    event.preventDefault();
    const form = event.target;
    const error = form.querySelector("#ipv6-calculator-error");
    try {
      renderIpv6Results(calculateIpv6Subnet(form.elements.cidr.value));
      error.textContent = "";
    } catch (validationError) {
      error.textContent = validationError.message;
      app.querySelector("[data-ipv6-calculator-results]").innerHTML = `<p class="subnet-calculator-empty">Correct the IPv6 address or prefix to see network details.</p>`;
    }
    return;
  }
  if (event.target.matches("[data-vlsm-planner-form]")) {
    event.preventDefault();
    const form = event.target;
    const error = form.querySelector("#vlsm-planner-error");
    try {
      renderVlsmResults(calculateVlsmPlan(form.elements.network.value, form.elements.requirements.value));
      error.textContent = "";
    } catch (validationError) {
      error.textContent = validationError.message;
      app.querySelector("[data-vlsm-planner-results]").innerHTML = `<p class="subnet-calculator-empty">Correct the parent network or host requirements to plan subnets.</p>`;
    }
    return;
  }
  if (event.target.matches("#collabora-settings-form")) {
    event.preventDefault();
    await saveCollaboraSettings(event.target);
    return;
  }
  if (event.target.matches("#quiz-edit-form")) {
    event.preventDefault();
    await saveQuizEdits(event.target);
    return;
  }
  if (event.target.matches("#quiz-import-form")) {
    event.preventDefault();
    await importQuiz(event.target);
    return;
  }
  if (event.target.matches("#calendar-event-form")) {
    event.preventDefault();
    await saveCalendarEvent(event.target);
  }
  if (event.target.matches("[data-create-folder-form]")) {
    event.preventDefault();
    await createNoteFolder(event.target);
  }
  if (event.target.matches("[data-create-note-form]")) {
    event.preventDefault();
    await createNoteFile(event.target);
    return;
  }
  if (event.target.matches("[data-create-document-folder-form]")) {
    event.preventDefault();
    await createDocumentFolder(event.target);
    return;
  }
  if (event.target.matches("[data-create-document-form]")) {
    event.preventDefault();
    await createCollaboraDocument(event.target);
  }
});

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-question-options]")) {
    updateQuizMaxSelectionsLimit(event.target.closest("[data-quiz-question]"));
    return;
  }
  if (event.target.matches("[data-question-image], [data-question-image-alt]")) {
    updateQuizImageAltField(event.target.closest("[data-quiz-question]"));
    return;
  }
  if (page === "quiz-run" && event.target.matches('[name="answer"]')) {
    if (activeQuiz?.questions[quizIndex]?.type === "multiple-select") enforceQuizSelectionLimit();
    scheduleQuizProgressSave();
    return;
  }
  if (page === "quiz-run" && event.target.matches("#quiz-study-search")) {
    quizStudyQuery = event.target.value;
    setQuizStudyPreviewMode(false);
    quizStudySearchRequestId += 1;
    quizStudySearchError = "";
    quizStudySearchResults[quizStudyTab] = [];
    clearTimeout(quizStudySearchTimer);
    const list = app.querySelector("[data-quiz-study-results]");
    if (list) {
      list.innerHTML = quizStudyQuery.trim()
        ? `<p class="quiz-study-placeholder">Searching…</p>`
        : `<p class="quiz-study-placeholder">Loading ${quizStudyTab.toLowerCase()}…</p>`;
    }
    renderQuizStudyLocation();
    if (quizStudyQuery.trim()) {
      quizStudySearchTimer = setTimeout(() => void searchQuizStudyReferences(), 250);
    } else {
      void browseQuizStudyDirectory();
    }
    return;
  }
  if (event.target.id !== "notes-search") return;
  noteSearchQuery = event.target.value;
  noteSearchRequestId += 1;
  clearTimeout(noteSearchTimer);
  noteSearchResults = [];
  noteSearchError = "";
  noteSearchLoading = Boolean(noteSearchQuery.trim());
  const list = app.querySelector("#notes-list");
  if (list) list.innerHTML = renderNoteList();
  if (noteSearchQuery.trim()) noteSearchTimer = setTimeout(() => void performNoteSearch(), 250);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeFileContextMenus();
  if (event.key === "Escape" && document.documentElement.classList.contains("mobile-nav-open")) {
    closeMobileNav();
    return;
  }
  const isSaveShortcut = (event.ctrlKey || event.metaKey)
    && !event.shiftKey
    && !event.altKey
    && event.key.toLowerCase() === "s";
  if (!isSaveShortcut || page !== "notes" || !noteEditor) return;
  event.preventDefault();
  void saveActiveNote();
});

function getQuizMaxSelections(question) {
  return question?.type === "multiple-select"
    && Number.isInteger(question.maxSelections)
    && question.maxSelections > 0
    ? question.maxSelections
    : null;
}

function enforceQuizSelectionLimit() {
  const question = activeQuiz?.questions[quizIndex];
  const maxSelections = getQuizMaxSelections(question);
  if (!maxSelections) return;
  const inputs = Array.from(app.querySelectorAll('input[name="answer"][type="checkbox"]'));
  const checked = inputs.filter((input) => input.checked);
  if (checked.length > maxSelections) {
    const lastChecked = document.activeElement?.matches?.('input[name="answer"][type="checkbox"]')
      ? document.activeElement
      : checked[checked.length - 1];
    if (lastChecked) lastChecked.checked = false;
    showErrorToast(`Choose no more than ${maxSelections} options.`);
  }
  const remainingChecked = inputs.filter((input) => input.checked).length;
  inputs.forEach((input) => {
    input.disabled = !input.checked && remainingChecked >= maxSelections;
  });
}

function collectCurrentAnswer() {
  const question = activeQuiz.questions[quizIndex];
  if (question.type === "multiple-select") {
    const maxSelections = getQuizMaxSelections(question);
    const selected = Array.from(app.querySelectorAll('input[name="answer"]:checked'), (input) => input.value);
    quizAnswers[quizIndex].value = maxSelections ? selected.slice(0, maxSelections) : selected;
    if (!question.manualReview) quizAnswers[quizIndex].manualCorrect = null;
    return;
  }
  const selected = app.querySelector('input[name="answer"]:checked');
  const typed = app.querySelector('[name="answer"]:not([type="radio"])');
  quizAnswers[quizIndex].value = selected?.value ?? typed?.value.trim() ?? "";
  if (!question.manualReview) quizAnswers[quizIndex].manualCorrect = null;
}

document.querySelector("#class-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;
  const item = {
    id: id || makeId(),
    name: form.elements.name.value.trim(),
    color: form.elements.color.value,
    instructor: form.elements.instructor.value.trim(),
    details: form.elements.details.value.trim(),
    archived: workspace.classes.find((existing) => existing.id === id)?.archived ?? false,
    notesFolder: workspace.classes.find((existing) => existing.id === id)?.notesFolder
      ?? classNotesFolderName(form.elements.name.value.trim())
  };
  if (!item.name) return;
  const duplicateClass = workspace.classes.find((existing) => (
    existing.id !== id && existing.name.trim().toLowerCase() === item.name.toLowerCase()
  ));
  if (duplicateClass) {
    showToast(`A course named "${duplicateClass.name}" already exists.`);
    form.elements.name.focus();
    return;
  }
  if (id) workspace.classes = workspace.classes.map((existing) => existing.id === id ? item : existing);
  else workspace.classes.push(item);
  if (!await persistWorkspace()) return;
  form.closest("dialog").close();
  setPage("classes");
  showToast(id ? "Course updated." : "Course added.");
});

document.querySelector("#assignment-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;
  const assignment = {
    id: id || makeId(),
    title: form.elements.title.value.trim(),
    classId: form.elements.classId.value,
    dueDate: form.elements.dueDate.value,
    notes: form.elements.notes.value.trim(),
    link: form.elements.link.value.trim(),
    done: false
  };
  if (id) {
    const assignmentIndex = workspace.assignments.findIndex((item) => item.id === id);
    if (assignmentIndex < 0) {
      showToast("That assignment could not be found.");
      return;
    }
    assignment.done = workspace.assignments[assignmentIndex].done;
    workspace.assignments[assignmentIndex] = assignment;
  } else {
    workspace.assignments.push(assignment);
  }
  if (!await persistWorkspace()) return;
  form.closest("dialog").close();
  setPage("assignments");
  showToast(id ? "Assignment updated." : "Assignment added.");
});

document.addEventListener("change", async (event) => {
  if (page === "quiz-run" && event.target.matches('[name="answer"]')) {
    if (activeQuiz?.questions[quizIndex]?.type === "multiple-select") enforceQuizSelectionLimit();
    scheduleQuizProgressSave();
    return;
  }
  if (event.target.matches("#document-upload-input")) {
    await uploadDocuments(event.target.files || []);
    return;
  }
  if (event.target.matches("#image-files-input")) {
    selectedImageFiles.push(...Array.from(event.target.files || []));
    event.target.value = "";
    updateImageSelectionUi();
    return;
  }
  if (event.target.matches("#docx-file-input")) {
    const file = event.target.files?.[0];
    const button = app.querySelector("[data-convert-docx]");
    const status = app.querySelector("#docx-converter-status");
    if (!button || !status) return;
    const validFile = file?.name.toLowerCase().endsWith(".docx") && file.size <= MAX_DOCX_FILE_SIZE;
    button.disabled = !validFile;
    status.dataset.error = file && !validFile ? "true" : "false";
    status.textContent = !file
      ? "Choose a file to begin."
      : file.size > MAX_DOCX_FILE_SIZE
        ? "This file is larger than the 25 MB limit."
        : !file.name.toLowerCase().endsWith(".docx")
          ? "Choose a .docx Word document."
          : `Ready to convert ${file.name}.`;
    return;
  }
  const dashboardControl = event.target.closest("[data-dashboard-widget-setting]");
  if (dashboardControl) {
    const widgetId = dashboardControl.dataset.dashboardWidgetId;
    const setting = dashboardControl.dataset.dashboardWidgetSetting;
    if (!DASHBOARD_WIDGETS.some((widget) => widget.id === widgetId) || !["visible", "wide"].includes(setting)) {
      console.error("An invalid dashboard widget setting was changed.");
      return;
    }
    const layout = cloneDashboardLayout(workspace.dashboardLayout);
    const key = setting === "visible" ? "hidden" : "wide";
    const shouldContain = setting === "visible" ? !dashboardControl.checked : dashboardControl.checked;
    layout[key] = shouldContain
      ? [...new Set([...layout[key], widgetId])]
      : layout[key].filter((id) => id !== widgetId);
    workspace.dashboardLayout = layout;
    await saveDashboardLayout();
    return;
  }
  if (event.target.matches("[data-question-image-file]")) {
    const file = event.target.files?.[0];
    const card = event.target.closest("[data-quiz-question]");
    if (!file || !card) return;
    try {
      await uploadQuizQuestionImage(card, file);
    } catch (error) {
      console.error("Quiz image upload failed.", error);
      card.querySelector("[data-question-image-upload-status]").textContent = error.message;
      showToast(error.message);
    } finally {
      event.target.value = "";
    }
    return;
  }
  if (event.target.matches("[data-question-type], [data-question-manual]")) {
    updateQuizQuestionEditorFields(event.target.closest("[data-quiz-question]"));
    return;
  }
  if (event.target.matches('#calendar-event-form [name="recurrence"]')) {
    updateRecurrenceFields();
    return;
  }
  if (event.target.id === "quiz-class-filter") {
    quizClassFilter = event.target.value;
    renderQuizzes();
    return;
  }
  if (event.target.matches("[data-quiz-class]")) {
    const quizId = event.target.dataset.quizClass;
    if (event.target.value) workspace.quizClasses[quizId] = event.target.value;
    else delete workspace.quizClasses[quizId];
    if (!await persistWorkspace()) return;
    renderQuizzes();
    showToast("Quiz course updated.");
    return;
  }
  if (event.target.id !== "quiz-file") return;
  const files = [...(event.target.files ?? [])];
  document.querySelector("#quiz-file-name").textContent = files.length
    ? `${files.length} ${files.length === 1 ? "file" : "files"} selected`
    : "No quiz file selected";
  document.querySelector("#quiz-import-confirm").disabled = files.length === 0;
});

function documentDropLayout(event) {
  const layout = app.querySelector(".documents-layout");
  return page === "documents"
    && layout
    && event.target instanceof Node
    && layout.contains(event.target)
    && event.dataTransfer
    && Array.from(event.dataTransfer.types).includes("Files")
    ? layout
    : null;
}

function noteDropLayout(event) {
  const layout = app.querySelector(".notes-layout:not(.documents-layout)");
  return page === "notes"
    && layout
    && event.target instanceof Node
    && layout.contains(event.target)
    && event.dataTransfer
    && Array.from(event.dataTransfer.types).includes("Files")
    ? layout
    : null;
}

document.addEventListener("dragenter", (event) => {
  const layout = noteDropLayout(event);
  if (!layout) return;
  event.preventDefault();
  noteDragDepth += 1;
  layout.classList.add("dragging-markdown");
});

document.addEventListener("dragover", (event) => {
  if (!noteDropLayout(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
});

document.addEventListener("dragleave", (event) => {
  const layout = app.querySelector(".notes-layout:not(.documents-layout)");
  if (page !== "notes" || !layout || !(event.target instanceof Node) || !layout.contains(event.target)) return;
  noteDragDepth = Math.max(0, noteDragDepth - 1);
  if (noteDragDepth === 0) layout.classList.remove("dragging-markdown");
});

document.addEventListener("drop", (event) => {
  const layout = noteDropLayout(event);
  if (!layout) return;
  event.preventDefault();
  noteDragDepth = 0;
  layout.classList.remove("dragging-markdown");
  void importMarkdownNotes(event.dataTransfer.files);
});

document.addEventListener("dragenter", (event) => {
  const layout = documentDropLayout(event);
  if (!layout) return;
  event.preventDefault();
  documentDragDepth += 1;
  layout.classList.add("dragging-files");
});

document.addEventListener("dragover", (event) => {
  if (!documentDropLayout(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
});

document.addEventListener("dragleave", (event) => {
  const layout = app.querySelector(".documents-layout");
  if (page !== "documents" || !layout || !(event.target instanceof Node) || !layout.contains(event.target)) return;
  documentDragDepth = Math.max(0, documentDragDepth - 1);
  if (documentDragDepth === 0) layout.classList.remove("dragging-files");
});

document.addEventListener("drop", (event) => {
  const layout = documentDropLayout(event);
  if (!layout) return;
  event.preventDefault();
  documentDragDepth = 0;
  layout.classList.remove("dragging-files");
  void uploadDocuments(event.dataTransfer.files);
});

function setAccountAvatar(username) {
  const profileMenu = document.querySelector("#profile-menu");
  const profileButton = document.querySelector("#profile-button");
  const profileName = document.querySelector("#profile-menu-name");
  const topbarUsername = document.querySelector("#topbar-username");
  if (!profileMenu || !profileButton) return;
  const safeUsername = String(username || "").trim();
  const initials = safeUsername
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "FN";
  profileMenu.hidden = false;
  profileButton.textContent = initials;
  profileButton.setAttribute("aria-label", `${safeUsername} account menu`);
  profileButton.title = `${safeUsername} account menu`;
  if (profileName) profileName.textContent = safeUsername;
  if (topbarUsername) {
    topbarUsername.textContent = safeUsername;
    topbarUsername.hidden = !safeUsername;
  }
}

function renderAuthScreen(session) {
  const appShell = document.querySelector("#app-shell");
  if (appShell) appShell.hidden = true;
  const setup = !session.configured;
  document.querySelector("#auth-screen")?.remove();
  const screen = document.createElement("div");
  screen.id = "auth-screen";
  screen.className = "auth-screen";
  screen.innerHTML = `
    <main class="auth-card" aria-labelledby="auth-title">
      <div class="auth-brand" aria-label="Fieldnotes">
        <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
        <span class="auth-brand-name">fieldnotes<span class="brand-dot">.</span></span>
      </div>
      <h1 id="auth-title">${setup ? "Set up Fieldnotes" : "Sign in to Fieldnotes"}</h1>
      <p>${setup ? "Create the owner account for this workspace." : "Sign in to your Fieldnotes workspace."}</p>
      <form id="auth-form">
        <label>Username
          <input name="username" type="text" autocomplete="${setup ? "username" : "username"}" minlength="3" maxlength="32" pattern="[A-Za-z0-9_-]{3,32}" required>
        </label>
        <label>Password
          <input name="password" type="password" autocomplete="${setup ? "new-password" : "current-password"}" minlength="${setup ? "8" : "1"}" maxlength="128" required>
        </label>
        ${setup ? `
          <p class="auth-help">Use 3–32 letters, numbers, underscores, or hyphens. Passwords need at least 8 characters with a letter, number, and special character.</p>
          <label>Confirm password
            <input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required>
          </label>` : ""}
        <button class="button button-primary" type="submit">${setup ? "Create password" : "Sign in"}</button>
        <p class="auth-status auth-error" role="alert"></p>
      </form>
    </main>`;
  document.body.append(screen);
  screen.querySelector("input").focus();
}

async function submitAuthentication(event) {
  const form = event.target;
  if (!form.matches("#auth-form")) return;
  event.preventDefault();
  const status = form.querySelector(".auth-error");
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  status.textContent = "Please wait…";
  try {
    const setup = Boolean(form.elements.confirmPassword);
    const username = form.elements.username.value.trim();
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(username)) {
      throw new Error("Username must be 3–32 characters using only letters, numbers, underscores, or hyphens.");
    }
    if (setup) {
      const password = form.elements.password.value;
      const validPassword = password.length >= 8
        && password.length <= 128
        && /[A-Za-z]/.test(password)
        && /\d/.test(password)
        && /[^A-Za-z0-9\s]/.test(password);
      if (!validPassword) {
        throw new Error("Password must include at least 8 characters, a letter, a number, and a special character.");
      }
      if (password !== form.elements.confirmPassword.value) {
        throw new Error("Passwords do not match.");
      }
    }
    const response = await fetch(setup ? "/api/auth/setup" : "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username,
        password: form.elements.password.value,
        ...(setup ? { confirmPassword: form.elements.confirmPassword.value } : {})
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Authentication failed.");
    document.querySelector("#auth-screen")?.remove();
    const appShell = document.querySelector("#app-shell");
    if (appShell) appShell.hidden = false;
    setAccountAvatar(data.username || username);
    await initializeWorkspace();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
}

async function logout() {
  try {
    await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  } finally {
    window.location.reload();
  }
}

async function initializeWorkspace() {
  try {
    await loadWorkspace();
    await loadQuizLibrary();
    loadServerStatus();
  } catch (error) {
    console.error("Could not initialize the study workspace.", error);
    const connectionUnavailable = !navigator.onLine
      || Boolean(navigator.serviceWorker?.controller && error instanceof TypeError);
    const heading = connectionUnavailable ? "Connection unavailable" : "Can’t reach your study workspace";
    const message = connectionUnavailable
      ? "The app shell is available offline, but your courses, notes, and assignments need a connection."
      : escapeHtml(error.message);
    app.innerHTML = `<section class="section-card"><div class="section-heading"><div><h2>${heading}</h2><p>${message}</p></div></div><div class="assignment-list"><button class="button button-primary" data-retry>Try again</button></div></section>`;
    showToast(connectionUnavailable ? "Reconnect to load your workspace." : "Check that the Docker Compose app is running, then try again.");
  }
}

async function initialize() {
  try {
    const response = await fetch("/api/auth/session");
    const session = await response.json();
    if (!response.ok) throw new Error(session.error || "Could not check authentication.");
    if (!session.authenticated) {
      renderAuthScreen(session);
      return;
    }
    setAccountAvatar(session.username);
    await initializeWorkspace();
  } catch (error) {
    app.innerHTML = `<section class="section-card"><div class="section-heading"><div><h2>Can’t reach your study workspace</h2><p>${escapeHtml(error.message)}</p></div></div></section>`;
  }
}

async function refreshFocusedFileBrowser() {
  if (document.visibilityState !== "visible" || Date.now() - lastFileBrowserRefresh < 1500) return;
  lastFileBrowserRefresh = Date.now();
  if (page === "notes") await refreshNotesBrowser();
  else if (page === "documents") await refreshDocumentBrowser();
}

async function refreshWorkspaceSnapshot() {
  if (document.visibilityState !== "visible") return;
  try {
    const latest = await readServerWorkspace();
    if (latest.revision === workspace.revision) return;
    workspace = latest;
    quizLibrary = workspace.quizzes.filter(validateQuiz);
    normalizeClassColors();
    render();
    showToast("Workspace updated from another device.");
  } catch (error) {
    console.error("Could not refresh the workspace snapshot.", error);
  }
}

window.addEventListener("focus", () => {
  void refreshWorkspaceSnapshot();
  void refreshFocusedFileBrowser();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    void refreshWorkspaceSnapshot();
    void refreshFocusedFileBrowser();
  }
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/service-worker.js").catch((error) => {
    console.error("Could not register the Fieldnotes service worker.", error);
  });
}

document.addEventListener("submit", (event) => {
  if (event.target.matches("#auth-form")) void submitAuthentication(event);
});

const profileButton = document.querySelector("#profile-button");
const profileDropdown = document.querySelector("#profile-menu-dropdown");

function closeProfileMenu() {
  if (!profileDropdown || !profileButton) return;
  profileDropdown.hidden = true;
  profileButton.setAttribute("aria-expanded", "false");
}

profileButton?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (!profileDropdown) return;
  const opening = profileDropdown.hidden;
  profileDropdown.hidden = !opening;
  profileButton.setAttribute("aria-expanded", String(opening));
});

profileDropdown?.querySelector('[data-view="account"]')?.addEventListener("click", closeProfileMenu);

document.querySelector("#logout-button")?.addEventListener("click", () => {
  closeProfileMenu();
  void logout();
});

document.addEventListener("click", (event) => {
  if (!document.querySelector("#profile-menu")?.contains(event.target)) closeProfileMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeProfileMenu();
});

syncMobileNavAccessibility();
initialize();
window.setInterval(() => {
  if (!document.querySelector("#app-shell")?.hidden) loadServerStatus();
}, 60_000);

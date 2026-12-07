const LEGACY_STORAGE_KEY = "fieldnotes-workspace-v1";
const app = document.querySelector("#app");
const toast = document.querySelector("#toast");
const titles = { dashboard: "Overview", classes: "My classes", assignments: "Assignments", quizzes: "Quiz lab", "quiz-run": "Quiz lab", "quiz-results": "Quiz results" };
let page = "dashboard";
let workspace = { classes: [], assignments: [], quizzes: [], quizClasses: {} };
let quizLibrary = [];
let activeQuiz = null;
let quizIndex = 0;
let quizAnswers = [];
let toastTimer;

async function readServerWorkspace() {
  const response = await fetch("/api/state");
  if (!response.ok) throw new Error(`Workspace request failed with status ${response.status}.`);
  const data = await response.json();
  if (!data || !Array.isArray(data.classes) || !Array.isArray(data.assignments) || !Array.isArray(data.quizzes)) {
    throw new Error("The server returned workspace data in an unexpected format.");
  }
  if (data.quizClasses == null) data.quizClasses = {};
  if (typeof data.quizClasses !== "object" || Array.isArray(data.quizClasses)) {
    throw new Error("The server returned quiz class assignments in an unexpected format.");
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
    workspace = readLegacyWorkspace() ?? {
      classes: [{ id: "ict-networking", name: "ICT / Networking", instructor: "", details: "Cabling, networking & infrastructure" }],
      assignments: [],
      quizzes: [],
      quizClasses: {}
    };
    if (!await saveWorkspace()) throw new Error("The initial workspace could not be saved to the server.");
  } else {
    workspace = savedWorkspace;
  }

  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch (error) {
    console.warn("The old browser workspace could not be cleared after migration.", error);
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function saveWorkspace() {
  try {
    const response = await fetch("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(workspace)
    });
    if (!response.ok) throw new Error(`Workspace save failed with status ${response.status}.`);
    return true;
  } catch (error) {
    console.error("Could not save workspace data to the server.", error);
    showToast("Your changes could not be saved to the server. Check your connection and try again.");
    return false;
  }
}

async function persistWorkspace() {
  if (await saveWorkspace()) return true;
  try {
    workspace = await readServerWorkspace();
    render();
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

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3800);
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
  return workspace.classes.find((item) => item.id === id)?.name ?? "Class removed";
}

function sortedAssignments() {
  return [...workspace.assignments].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
}

function setPage(nextPage) {
  page = nextPage;
  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === (page === "quiz-run" || page === "quiz-results" ? "quizzes" : page));
  });
  document.querySelector("#page-label").textContent = titles[page] ?? "Overview";
  render();
}

function render() {
  if (page === "dashboard") renderDashboard();
  else if (page === "classes") renderClasses();
  else if (page === "assignments") renderAssignments();
  else if (page === "quizzes") renderQuizzes();
  else if (page === "quiz-run") renderQuizQuestion();
  else if (page === "quiz-results") renderQuizResults();
}

function pageHeading(kicker, title, description, action = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function getDailyFeaturedQuiz() {
  if (!quizLibrary.length) return null;
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  let hash = 2166136261;
  for (const character of dayKey) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return quizLibrary[(hash >>> 0) % quizLibrary.length];
}

function renderDashboard() {
  const pending = workspace.assignments.filter((item) => !item.done).length;
  const featuredQuiz = getDailyFeaturedQuiz();
  const featuredClassId = featuredQuiz ? workspace.quizClasses[featuredQuiz.id] : "";
  const featuredClassName = workspace.classes.find((item) => item.id === featuredClassId)?.name
    || featuredQuiz?.category
    || "ICT / NETWORKING";
  const featuredAction = featuredQuiz
    ? `<button class="button button-primary button-small" data-start-quiz="${escapeHtml(featuredQuiz.id)}">Practice today's quiz <span>↗</span></button>`
    : `<button class="button button-primary button-small" data-view="quizzes">Browse quizzes <span>↗</span></button>`;
  const classRows = workspace.classes.slice(0, 4).map((item) => `
    <div class="class-row"><span class="class-swatch"></span><div class="class-row-copy"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.instructor || item.details || "Class workspace")}</span></div><span class="class-count">${workspace.assignments.filter((a) => a.classId === item.id && !a.done).length} OPEN</span></div>
  `).join("");
  const assignmentRows = sortedAssignments().slice(0, 5).map((item) => {
    const dateClass = item.dueDate && new Date(`${item.dueDate}T00:00:00`) - new Date(new Date().toDateString()) <= 2 * 86400000 ? "soon" : "";
    return `<div class="assignment-row"><button class="check-button ${item.done ? "done" : ""}" data-toggle-assignment="${escapeHtml(item.id)}" aria-label="${item.done ? "Mark incomplete" : "Mark complete"}">${item.done ? "✓" : ""}</button><div class="assignment-info"><div class="assignment-title ${item.done ? "done-text" : ""}">${escapeHtml(item.title)}</div><div class="assignment-meta">${escapeHtml(className(item.classId))}</div></div><span class="due-pill ${dateClass}">${escapeHtml(formatDueDate(item.dueDate))}</span></div>`;
  }).join("");

  app.innerHTML = `
    <div class="eyebrow">MONDAY, YOUR WAY</div>
    <div class="page-heading"><div><h1>Your study space.</h1><p>Keep classes tidy, track what’s due, and make time to practice.</p></div><button class="button button-primary" data-view="quizzes">Go to quiz lab <span>↗</span></button></div>
    <div class="welcome-grid">
      <section class="hero-card"><div class="hero-copy"><div class="eyebrow">${escapeHtml(featuredClassName)}</div><h2>Make connections.<br>Know your stuff.</h2><p>A little practice today goes a long way in the field.</p>${featuredAction}</div><div class="hero-art" aria-hidden="true"><i class="hero-link link-a"></i><i class="hero-link link-b"></i><i class="hero-link link-c"></i><i class="hero-link link-d"></i><i class="hero-node node-a"></i><i class="hero-node node-b"></i><i class="hero-node node-c"></i><i class="hero-node node-d"></i><span class="hero-core">RJ</span></div></section>
      <section class="stats-card"><div class="stats-top"><span class="stats-label">Your class load</span><span class="stats-mark">⌁</span></div><div class="stats-number">${workspace.classes.length.toString().padStart(2, "0")}</div><div class="stats-detail">${workspace.classes.length === 1 ? "class in your workspace" : "classes in your workspace"}</div><div class="stats-rule"></div><div class="stats-secondary"><span>Open assignments</span><strong>${pending.toString().padStart(2, "0")}</strong></div></section>
    </div>
    <div class="dashboard-lower">
      <section class="section-card"><div class="section-heading"><div><h2>On your radar</h2><p>Your next things to tackle.</p></div><button class="text-button" data-view="assignments">All assignments →</button></div><div class="assignment-list">${assignmentRows || `<div class="empty-state">Nothing due yet. Add an assignment to keep track of what’s next.</div>`}</div></section>
      <section class="section-card"><div class="section-heading"><div><h2>Your classes</h2><p>A home for every course.</p></div><button class="text-button" data-view="classes">View all →</button></div><div class="class-list">${classRows || `<div class="empty-state">Add your first class to get organized.</div>`}</div></section>
    </div>`;
}

function renderClasses() {
  const cards = workspace.classes.map((item) => {
    const open = workspace.assignments.filter((a) => a.classId === item.id && !a.done).length;
    return `<article class="course-card"><div class="course-accent"></div><div class="course-card-body"><div class="course-card-top"><div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(item.instructor || "Instructor not added")}</p></div><div class="row-actions"><button class="icon-button" data-edit-class="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.name)}">✎</button><button class="icon-button" data-delete-class="${escapeHtml(item.id)}" aria-label="Delete ${escapeHtml(item.name)}">×</button></div></div><div class="course-card-bottom"><span>${escapeHtml(item.details || "No room or notes yet")}</span><span>${open} OPEN</span></div></div></article>`;
  }).join("");
  app.innerHTML = `${pageHeading("YOUR COURSE LIST", "My classes.", "A tidy place for the courses you’re taking.", `<button class="button button-primary" data-add-class>＋ Add a class</button>`)}
    <div class="course-grid">${cards || `<div class="section-card empty-state">No classes here yet. Add a class to start organizing your semester.</div>`}</div>`;
}

function renderAssignments() {
  const rows = sortedAssignments().map((item) => `<div class="assignment-page-row"><button class="check-button ${item.done ? "done" : ""}" data-toggle-assignment="${escapeHtml(item.id)}" aria-label="${item.done ? "Mark incomplete" : "Mark complete"}">${item.done ? "✓" : ""}</button><div class="assignment-info"><div class="assignment-title ${item.done ? "done-text" : ""}">${escapeHtml(item.title)}</div><div class="assignment-meta">${escapeHtml(className(item.classId))}</div></div><span class="due-pill">${escapeHtml(formatDueDate(item.dueDate))}</span><div class="row-actions"><button class="icon-button" data-delete-assignment="${escapeHtml(item.id)}" aria-label="Delete ${escapeHtml(item.title)}">×</button></div></div>`).join("");
  const action = workspace.classes.length ? `<button class="button button-primary" data-add-assignment>＋ Add an assignment</button>` : "";
  app.innerHTML = `${pageHeading("THE LITTLE THINGS ADD UP", "Assignments.", "Keep due dates in sight and check things off as you go.", action)}
    <div class="assignment-page-list">${rows || `<div class="empty-state" style="padding:24px">No assignments yet. Add a class first, then add your upcoming work here.</div>`}</div>`;
}

function renderQuizzes() {
  const cards = quizLibrary.map((quiz) => {
    const assignedClass = workspace.quizClasses[quiz.id] ?? "";
    const badgeLabel = workspace.classes.find((item) => item.id === assignedClass)?.name || quiz.category || "Practice quiz";
    const classOptions = workspace.classes.map((item) => `<option value="${escapeHtml(item.id)}" ${assignedClass === item.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("");
    return `<article class="quiz-card"><div class="quiz-tag">${escapeHtml(badgeLabel)}</div><h3>${escapeHtml(quiz.title)}</h3><p>${escapeHtml(quiz.description || "A quick practice session to help it stick.")}</p><div class="quiz-meta"><span>${quiz.questions.length} QUESTIONS</span><span>·</span><span>SELF-PACED</span></div><div class="quiz-assignment"><label>Class<select data-quiz-class="${escapeHtml(quiz.id)}"><option value="">Unassigned</option>${classOptions}</select></label></div><button class="button button-primary button-small" data-start-quiz="${escapeHtml(quiz.id)}">Start practice <span>↗</span></button>${quiz.answerKeyNote ? `<div class="quiz-warning">${escapeHtml(quiz.answerKeyNote)}</div>` : ""}</article>`;
  }).join("");
  const importClassOptions = workspace.classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("");
  app.innerHTML = `${pageHeading("PRACTICE MAKES IT STICK", "Quiz lab.", "Low-pressure practice to help the ideas click.", `<button class="button button-quiet" data-export-quiz>↓ Export quiz JSON</button>`)}
    <div class="quiz-grid">${cards || `<div class="section-card empty-state">No quizzes available. Import a quiz JSON file below.</div>`}</div>
    <div class="import-panel"><div><strong>Bring in another quiz</strong>Choose which class this quiz belongs to. You can change this later.</div><div class="import-controls"><label>Assign to class<select id="quiz-import-class"><option value="">Unassigned</option>${importClassOptions}</select></label><label class="button button-quiet button-small" for="quiz-file">Choose JSON file <span>↗</span></label><input id="quiz-file" class="file-input" type="file" accept=".json,application/json"></div></div>`;
}

function renderQuizQuestion() {
  const question = activeQuiz.questions[quizIndex];
  if (!question) {
    showToast("This quiz has no questions to practice.");
    setPage("quizzes");
    return;
  }
  const value = quizAnswers[quizIndex]?.value ?? "";
  const body = question.type === "multiple-choice" || question.type === "boolean"
    ? `<div class="question-options">${question.options.map((option, index) => `<label class="option-row"><input type="radio" name="answer" value="${escapeHtml(option)}" ${value === option ? "checked" : ""}><span>${escapeHtml(option)}</span></label>`).join("")}</div>`
    : `<textarea class="answer-input" name="answer" placeholder="Write what you remember…">${escapeHtml(value)}</textarea>`;
  const percent = Math.round(((quizIndex + 1) / activeQuiz.questions.length) * 100);
  app.innerHTML = `${pageHeading("TAKE A BREATH · YOU’VE GOT THIS", escapeHtml(activeQuiz.title), escapeHtml(activeQuiz.description || "Take your time. You can move back and forth through the questions."))}
    <section class="quiz-run-card"><div class="quiz-run-top"><span>QUESTION ${quizIndex + 1} OF ${activeQuiz.questions.length}</span><span>${percent}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div><h2 class="question-prompt">${escapeHtml(question.text)}</h2>${body}<div class="quiz-nav"><button class="button button-quiet" data-quiz-prev ${quizIndex === 0 ? "disabled" : ""}>← Previous</button><button class="button button-primary" data-quiz-next>${quizIndex === activeQuiz.questions.length - 1 ? "See my results" : "Next question"} <span>→</span></button></div></section>`;
}

function normalizeAnswer(value) {
  return String(value ?? "").toLowerCase().trim().replace(/[.,!?;:()[\]{}]/g, "").replace(/\s+/g, " ");
}

function isCorrect(question, answer) {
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

function renderQuizResults() {
  const score = scoreSummary();
  const resultRows = activeQuiz.questions.map((question, index) => {
    const response = quizAnswers[index];
    const answer = response?.value ?? "";
    const correct = question.manualReview ? response?.manualCorrect : isCorrect(question, answer);
    const status = correct == null ? "pending" : correct ? "correct" : "incorrect";
    const statusText = correct == null ? "SELF-REVIEW NEEDED" : correct ? "CORRECT" : "REVIEW THIS ONE";
    const key = Array.isArray(question.answer) ? question.answer.join(" / ") : question.answer;
    return `<article class="result-row"><h3>${index + 1}. ${escapeHtml(question.text)}</h3><p class="result-answer"><strong>Your answer:</strong> ${escapeHtml(answer || "No answer")}</p>${question.manualReview ? `<p class="result-answer"><strong>Study prompt:</strong> ${escapeHtml(question.reviewPrompt || "Check your course notes for the expected answer.")}</p><div class="manual-actions"><button class="${response?.manualCorrect === true ? "selected" : ""}" data-manual-grade="${index}" data-grade="true">I got it right</button><button class="${response?.manualCorrect === false ? "selected" : ""}" data-manual-grade="${index}" data-grade="false">I need to review</button></div>` : `<p class="result-answer"><strong>Answer:</strong> ${escapeHtml(key || "Check your notes")}</p>`}${question.explanation ? `<p class="result-answer">${escapeHtml(question.explanation)}</p>` : ""}<span class="result-feedback ${status}">${statusText}</span></article>`;
  }).join("");
  const scoreText = score.waiting ? `${score.correct} correct so far · ${score.waiting} need self-review` : `${score.correct} of ${score.total} correct`;
  app.innerHTML = `${pageHeading("NICE WORK SHOWING UP", "Your results.", "Review what you know and use the tricky bits to guide your next study session.", `<button class="button button-quiet" data-view="quizzes">Back to quiz lab</button>`)}
    <section class="result-summary"><h2>${scoreText}</h2><p>${score.graded} of ${score.total} questions graded. Take a moment with the self-review questions below.</p></section>
    <section class="section-card">${resultRows}</section>
    <div style="margin-top:16px"><button class="button button-primary" data-restart-quiz>Try again <span>↗</span></button></div>`;
}

function openClassDialog(item) {
  const dialog = document.querySelector("#class-dialog");
  const form = document.querySelector("#class-form");
  form.reset();
  form.elements.id.value = item?.id ?? "";
  form.elements.name.value = item?.name ?? "";
  form.elements.instructor.value = item?.instructor ?? "";
  form.elements.details.value = item?.details ?? "";
  document.querySelector("#class-dialog-title").textContent = item ? "Edit class" : "Add a class";
  dialog.showModal();
  form.elements.name.focus();
}

function openAssignmentDialog() {
  if (!workspace.classes.length) {
    showToast("Add a class before creating an assignment.");
    return;
  }
  const form = document.querySelector("#assignment-form");
  form.reset();
  form.elements.classId.innerHTML = workspace.classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("");
  document.querySelector("#assignment-dialog").showModal();
  form.elements.title.focus();
}

function validateQuiz(quiz) {
  if (!quiz || typeof quiz !== "object" || typeof quiz.title !== "string" || !Array.isArray(quiz.questions) || !quiz.questions.length) return false;
  return quiz.questions.every((question) => {
    const validType = ["multiple-choice", "boolean", "short-answer"].includes(question.type);
    const validText = typeof question.text === "string" && question.text.trim().length > 0;
    const validOptions = question.type === "short-answer" || (Array.isArray(question.options) && question.options.length > 1 && question.options.every((option) => typeof option === "string"));
    const validAnswer = question.manualReview === true || typeof question.answer === "string" || Array.isArray(question.answer);
    return validType && validText && validOptions && validAnswer;
  });
}

async function loadQuizLibrary() {
  try {
    const response = await fetch("/data/cabling-safety-quiz-2026.json");
    if (!response.ok) throw new Error(`Quiz file request failed with status ${response.status}.`);
    const builtIn = await response.json();
    if (!validateQuiz(builtIn)) throw new Error("The included quiz JSON does not match the expected format.");
    quizLibrary = [builtIn, ...workspace.quizzes.filter(validateQuiz)];
    render();
  } catch (error) {
    console.error("Could not load quiz library.", error);
    showToast("The included quiz could not be loaded. Check the app files and refresh.");
    quizLibrary = workspace.quizzes.filter(validateQuiz);
    render();
  }
}

function startQuiz(quizId) {
  activeQuiz = quizLibrary.find((quiz) => quiz.id === quizId);
  if (!activeQuiz) {
    showToast("That quiz could not be found.");
    return;
  }
  quizIndex = 0;
  quizAnswers = activeQuiz.questions.map(() => ({ value: "", manualCorrect: null }));
  setPage("quiz-run");
}

function downloadQuiz() {
  const quiz = quizLibrary[0];
  if (!quiz) {
    showToast("There is no quiz available to export.");
    return;
  }
  const blob = new Blob([`${JSON.stringify(quiz, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${quiz.id || "fieldnotes-quiz"}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button, a, [data-close-dialog]");
  if (!target) return;
  if (target.hasAttribute("data-retry")) {
    await initialize();
    return;
  }
  if (target.dataset.view) {
    event.preventDefault();
    setPage(target.dataset.view);
  }
  if (target.hasAttribute("data-add-class")) openClassDialog();
  if (target.dataset.editClass) openClassDialog(workspace.classes.find((item) => item.id === target.dataset.editClass));
  if (target.dataset.deleteClass) {
    const item = workspace.classes.find((existing) => existing.id === target.dataset.deleteClass);
    if (item && window.confirm(`Delete "${item.name}" and its assignments?`)) {
      workspace.classes = workspace.classes.filter((existing) => existing.id !== item.id);
      workspace.assignments = workspace.assignments.filter((assignment) => assignment.classId !== item.id);
      for (const [quizId, classId] of Object.entries(workspace.quizClasses)) {
        if (classId === item.id) delete workspace.quizClasses[quizId];
      }
      if (!await persistWorkspace()) return;
      render();
      showToast("Class and its assignments removed.");
    }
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
    workspace.assignments = workspace.assignments.filter((item) => item.id !== target.dataset.deleteAssignment);
    if (!await persistWorkspace()) return;
    render();
    showToast("Assignment removed.");
  }
  if (target.dataset.startQuiz) startQuiz(target.dataset.startQuiz);
  if (target.hasAttribute("data-export-quiz")) downloadQuiz();
  if (target.hasAttribute("data-quiz-prev") && quizIndex > 0) {
    collectCurrentAnswer();
    quizIndex -= 1;
    renderQuizQuestion();
  }
  if (target.hasAttribute("data-quiz-next")) {
    collectCurrentAnswer();
    if (quizIndex < activeQuiz.questions.length - 1) {
      quizIndex += 1;
      renderQuizQuestion();
    } else {
      setPage("quiz-results");
    }
  }
  if (target.dataset.manualGrade !== undefined) {
    quizAnswers[Number(target.dataset.manualGrade)].manualCorrect = target.dataset.grade === "true";
    renderQuizResults();
  }
  if (target.hasAttribute("data-restart-quiz")) startQuiz(activeQuiz.id);
});

function collectCurrentAnswer() {
  const question = activeQuiz.questions[quizIndex];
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
    instructor: form.elements.instructor.value.trim(),
    details: form.elements.details.value.trim()
  };
  if (!item.name) return;
  if (id) workspace.classes = workspace.classes.map((existing) => existing.id === id ? item : existing);
  else workspace.classes.push(item);
  if (!await persistWorkspace()) return;
  form.closest("dialog").close();
  setPage("classes");
  showToast(id ? "Class updated." : "Class added.");
});

document.querySelector("#assignment-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  workspace.assignments.push({
    id: makeId(),
    title: form.elements.title.value.trim(),
    classId: form.elements.classId.value,
    dueDate: form.elements.dueDate.value,
    done: false
  });
  if (!await persistWorkspace()) return;
  form.closest("dialog").close();
  setPage("assignments");
  showToast("Assignment added.");
});

document.addEventListener("change", async (event) => {
  if (event.target.matches("[data-quiz-class]")) {
    const quizId = event.target.dataset.quizClass;
    if (event.target.value) workspace.quizClasses[quizId] = event.target.value;
    else delete workspace.quizClasses[quizId];
    if (!await persistWorkspace()) return;
    renderQuizzes();
    showToast("Quiz class updated.");
    return;
  }
  if (event.target.id !== "quiz-file") return;
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const quiz = JSON.parse(await file.text());
    if (!validateQuiz(quiz)) throw new Error("This file is not a valid Fieldnotes quiz. Check the quiz JSON format.");
    quiz.id = quiz.id || makeId();
    if (quizLibrary.some((item) => item.id === quiz.id)) quiz.id = makeId();
    const classId = document.querySelector("#quiz-import-class")?.value ?? "";
    workspace.quizzes.push(quiz);
    if (classId) workspace.quizClasses[quiz.id] = classId;
    if (!await persistWorkspace()) return;
    quizLibrary.push(quiz);
    renderQuizzes();
    showToast("Quiz imported and saved to your server.");
  } catch (error) {
    console.error("Quiz import failed.", error);
    showToast(error instanceof SyntaxError ? "That file is not valid JSON." : error.message);
  } finally {
    input.value = "";
  }
});

async function initialize() {
  try {
    await loadWorkspace();
    await loadQuizLibrary();
  } catch (error) {
    console.error("Could not initialize the study workspace.", error);
    app.innerHTML = `<section class="section-card"><div class="section-heading"><div><h2>Can’t reach your study workspace</h2><p>${escapeHtml(error.message)}</p></div></div><div class="assignment-list"><button class="button button-primary" data-retry>Try again</button></div></section>`;
    showToast("Check that the Docker Compose app is running, then try again.");
  }
}

initialize();

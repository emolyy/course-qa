const API_BASE = "http://localhost:3001/api";
const TEACHER_PASSWORD = "teacher";

let currentFile = null;
let contextLoaded = false;
let thinking = false;
let isTeacher = false;
const pendingQuestions = {};

// ── Student ID ─────────────────────────────────────────────────────────────

function getStudentId() {
  let id = localStorage.getItem("courseqa_studentId");
  if (!id) {
    id = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    localStorage.setItem("courseqa_studentId", id);
  }
  return id;
}

// ── Init ───────────────────────────────────────────────────────────────────

async function init() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    const data = await res.json();
    if (data.hasContext) {
      contextLoaded = true;
      document.getElementById("locked-msg")?.remove();
      document.getElementById("input-section").style.display = "block";
      document.getElementById("question-input").focus();
    }
  } catch (_) {}
}

init();

// ── Role switching ─────────────────────────────────────────────────────────

function toggleRole() {
  if (isTeacher) {
    isTeacher = false;
    document.getElementById("teacher-view").style.display = "none";
    document.getElementById("student-view").style.display = "block";
    document.getElementById("role-badge").textContent = "Student";
    document.getElementById("role-badge").classList.remove("teacher");
    document.getElementById("role-btn").textContent = "Teacher Login";
  } else {
    const pwd = prompt("Enter teacher password:");
    if (pwd === null) return;
    if (pwd !== TEACHER_PASSWORD) { alert("Incorrect password."); return; }
    isTeacher = true;
    document.getElementById("teacher-view").style.display = "block";
    document.getElementById("student-view").style.display = "none";
    document.getElementById("role-badge").textContent = "Teacher";
    document.getElementById("role-badge").classList.add("teacher");
    document.getElementById("role-btn").textContent = "Logout";
  }
}

// ── Teacher tabs ───────────────────────────────────────────────────────────

function switchTab(tab) {
  ["upload", "questions"].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle("active", t === tab);
    document.getElementById(`panel-${t}`).style.display = t === tab ? "block" : "none";
  });
  if (tab === "questions") loadFlaggedQuestions();
}

// ── Student tabs ───────────────────────────────────────────────────────────

function switchStudentTab(tab) {
  ["chat", "myquestions"].forEach(t => {
    document.getElementById(`stab-${t}`).classList.toggle("active", t === tab);
    document.getElementById(`spanel-${t}`).style.display = t === tab ? "block" : "none";
  });
  if (tab === "myquestions") loadMyQuestions();
}

// ── Teacher: flagged questions ─────────────────────────────────────────────

async function loadFlaggedQuestions() {
  const list = document.getElementById("flagged-list");
  list.innerHTML = '<div class="empty-msg">Loading…</div>';
  try {
    const res = await fetch(`${API_BASE}/flagged-questions`);
    const data = await res.json();
    renderFlaggedQuestions(data.questions);
    const unanswered = data.questions.filter(q => !q.answer).length;
    updateBadge(unanswered);
  } catch (_) {
    list.innerHTML = '<div class="empty-msg">Failed to load questions.</div>';
  }
}

function renderFlaggedQuestions(questions) {
  const list = document.getElementById("flagged-list");
  if (!questions.length) {
    list.innerHTML = '<div class="empty-msg">No student questions yet.</div>';
    return;
  }
  list.innerHTML = questions.map(q => `
    <div class="flagged-item" id="flagged-${q.id}">
      <div class="flagged-question">${escapeHtml(q.question)}</div>
      <div class="flagged-meta">Asked ${new Date(q.flaggedAt).toLocaleString()}</div>
      <div id="answer-section-${q.id}">
        ${q.answer
          ? `<div class="answered-tag">✓ Answered</div>
             <div class="teacher-answer-display">${escapeHtml(q.answer)}</div>`
          : `<button class="answer-btn" onclick="showAnswerBox(${q.id})">Answer</button>`
        }
      </div>
      <button class="dismiss-btn" onclick="dismissQuestion(${q.id})">Dismiss</button>
    </div>
  `).join("");
}

function showAnswerBox(id) {
  document.getElementById(`answer-section-${id}`).innerHTML = `
    <textarea class="answer-input" id="answer-input-${id}" placeholder="Type your answer…" rows="3"></textarea>
    <div class="answer-actions">
      <button class="flag-yes" onclick="submitAnswer(${id})">Send Answer</button>
      <button class="flag-no" onclick="cancelAnswer(${id})">Cancel</button>
    </div>`;
  document.getElementById(`answer-input-${id}`).focus();
}

function cancelAnswer(id) {
  document.getElementById(`answer-section-${id}`).innerHTML =
    `<button class="answer-btn" onclick="showAnswerBox(${id})">Answer</button>`;
}

async function submitAnswer(id) {
  const input = document.getElementById(`answer-input-${id}`);
  const answer = input.value.trim();
  if (!answer) return;
  try {
    const res = await fetch(`${API_BASE}/flagged-questions/${id}/answer`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer }),
    });
    if (!res.ok) throw new Error();
    document.getElementById(`answer-section-${id}`).innerHTML = `
      <div class="answered-tag">✓ Answered</div>
      <div class="teacher-answer-display">${escapeHtml(answer)}</div>`;
    const unanswered = document.querySelectorAll(".answer-btn").length;
    updateBadge(unanswered);
  } catch (_) {}
}

async function dismissQuestion(id) {
  try {
    await fetch(`${API_BASE}/flagged-questions/${id}`, { method: "DELETE" });
    document.getElementById(`flagged-${id}`)?.remove();
    const remaining = document.querySelectorAll(".flagged-item").length;
    if (remaining === 0) {
      document.getElementById("flagged-list").innerHTML = '<div class="empty-msg">No student questions yet.</div>';
    }
    const unanswered = document.querySelectorAll(".answer-btn").length;
    updateBadge(unanswered);
  } catch (_) {}
}

function updateBadge(count) {
  const badge = document.getElementById("questions-badge");
  if (count > 0) {
    badge.textContent = count;
    badge.style.display = "inline-flex";
  } else {
    badge.style.display = "none";
  }
}

// ── Student: My Questions ──────────────────────────────────────────────────

async function loadMyQuestions() {
  const list = document.getElementById("my-questions-list");
  list.innerHTML = '<div class="empty-msg">Loading…</div>';
  try {
    const res = await fetch(`${API_BASE}/my-questions/${getStudentId()}`);
    const data = await res.json();
    renderMyQuestions(data.questions);
  } catch (_) {
    list.innerHTML = '<div class="empty-msg">Failed to load questions.</div>';
  }
}

function renderMyQuestions(questions) {
  const list = document.getElementById("my-questions-list");
  if (!questions.length) {
    list.innerHTML = '<div class="empty-msg">You haven\'t sent any questions to your instructor yet.</div>';
    return;
  }
  list.innerHTML = questions.map(q => `
    <div class="my-question-item ${q.answer ? 'answered' : ''}">
      <div class="flagged-question">${escapeHtml(q.question)}</div>
      <div class="flagged-meta">Asked ${new Date(q.flaggedAt).toLocaleString()}</div>
      ${q.answer
        ? `<div class="my-answer">
             <div class="my-answer-label">Instructor's answer</div>
             <div class="my-answer-text">${escapeHtml(q.answer)}</div>
           </div>`
        : `<div class="pending-tag">Awaiting instructor response</div>`
      }
    </div>
  `).join("");
}

// ── File selection ─────────────────────────────────────────────────────────

const fileInput = document.getElementById("file-input");
const uploadZone = document.getElementById("upload-zone");

fileInput.addEventListener("change", (e) => {
  if (e.target.files[0]) setFile(e.target.files[0]);
});

uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadZone.classList.add("dragover");
});

uploadZone.addEventListener("dragleave", () => {
  uploadZone.classList.remove("dragover");
});

uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("dragover");
  if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
});

function setFile(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  const allowed = ["pdf", "txt", "md", "docx"];
  if (!allowed.includes(ext)) {
    showError("upload-error", `Unsupported type: .${ext}. Allowed: PDF, TXT, MD, DOCX`);
    return;
  }
  currentFile = file;
  hideError("upload-error");
  const icons = { pdf: "📕", docx: "📘", txt: "📄", md: "📄" };
  document.getElementById("file-icon").textContent = icons[ext] || "📄";
  document.getElementById("file-name").textContent = file.name;
  document.getElementById("file-size").textContent = formatSize(file.size);
  document.getElementById("file-status").classList.add("show");
  document.getElementById("save-btn").disabled = false;
  document.getElementById("saved-banner").classList.remove("show");
}

function removeFile() {
  currentFile = null;
  fileInput.value = "";
  document.getElementById("file-status").classList.remove("show");
  document.getElementById("save-btn").disabled = true;
  hideError("upload-error");
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// ── Upload ─────────────────────────────────────────────────────────────────

async function uploadFile() {
  if (!currentFile) return;
  const btn = document.getElementById("save-btn");
  const progress = document.getElementById("progress-bar");
  const fill = document.getElementById("progress-fill");
  const pill = document.getElementById("status-pill");

  btn.disabled = true;
  btn.textContent = "Processing…";
  progress.classList.add("show");
  fill.style.width = "20%";
  pill.style.display = "inline-flex";
  pill.className = "status-pill loading";
  pill.textContent = "Parsing…";
  hideError("upload-error");

  const formData = new FormData();
  formData.append("file", currentFile);

  const fakeProgress = setInterval(() => {
    const current = parseFloat(fill.style.width);
    if (current < 85) fill.style.width = current + 5 + "%";
  }, 300);

  try {
    const res = await fetch(`${API_BASE}/upload`, { method: "POST", body: formData });
    clearInterval(fakeProgress);
    fill.style.width = "100%";
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Upload failed");
    setTimeout(() => { progress.classList.remove("show"); fill.style.width = "0%"; }, 400);
    contextLoaded = true;
    pill.className = "status-pill ready";
    pill.textContent = "Ready";
    document.getElementById("saved-text").textContent =
      `"${data.filename}" loaded (${data.charCount.toLocaleString()} chars)`;
    document.getElementById("saved-banner").classList.add("show");
    document.getElementById("locked-msg")?.remove();
    document.getElementById("input-section").style.display = "block";
    btn.textContent = "Re-process file";
    btn.disabled = false;
  } catch (err) {
    clearInterval(fakeProgress);
    fill.style.width = "0%";
    setTimeout(() => progress.classList.remove("show"), 300);
    pill.style.display = "none";
    showError("upload-error", err.message);
    btn.textContent = "Process & save";
    btn.disabled = false;
  }
}

// ── Clear context ──────────────────────────────────────────────────────────

async function clearContext() {
  try { await fetch(`${API_BASE}/context`, { method: "DELETE" }); } catch (_) {}
  contextLoaded = false;
  currentFile = null;
  fileInput.value = "";
  document.getElementById("file-status").classList.remove("show");
  document.getElementById("saved-banner").classList.remove("show");
  document.getElementById("save-btn").disabled = true;
  document.getElementById("save-btn").textContent = "Process & save";
  document.getElementById("status-pill").style.display = "none";
  document.getElementById("input-section").style.display = "none";
  document.getElementById("chat-messages").innerHTML =
    '<div class="locked-msg" id="locked-msg">Course materials are being loaded — check back shortly.</div>';
}

// ── Chat ───────────────────────────────────────────────────────────────────

function handleKey(e) {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); }
}

function autoResize(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 110) + "px";
}

function addMessage(role, text, noAnswer = false, originalQuestion = null) {
  const area = document.getElementById("chat-messages");

  const wrap = document.createElement("div");
  wrap.className = `message ${role}`;

  const roleEl = document.createElement("div");
  roleEl.className = "msg-role";
  roleEl.textContent = role === "user" ? "You" : "Assistant";

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble" + (noAnswer ? " no-answer" : "");

  if (noAnswer && originalQuestion) {
    if (text) {
      bubble.innerHTML = renderMarkdown(text);
    } else {
      bubble.textContent = "There isn't enough information in the course materials to answer this question.";
    }
    const flagId = Date.now();
    pendingQuestions[flagId] = originalQuestion;
    const promptEl = document.createElement("div");
    promptEl.className = "flag-prompt";
    promptEl.innerHTML = `
      <span>Would you like to let your instructor know?</span>
      <div class="flag-btns">
        <button class="flag-yes" onclick="flagQuestion(this, ${flagId})">Yes</button>
        <button class="flag-no" onclick="this.closest('.flag-prompt').remove()">No</button>
      </div>`;
    bubble.appendChild(promptEl);
  } else if (noAnswer) {
    bubble.textContent = text;
  } else if (role === "assistant") {
    bubble.innerHTML = renderMarkdown(text);
  } else {
    bubble.textContent = text;
  }

  wrap.appendChild(roleEl);
  wrap.appendChild(bubble);
  area.appendChild(wrap);
  area.scrollTop = area.scrollHeight;
}

async function flagQuestion(btn, flagId) {
  const question = pendingQuestions[flagId];
  delete pendingQuestions[flagId];
  btn.closest(".flag-prompt").innerHTML = '<span class="flag-sent">✓ Sent to your instructor.</span>';
  try {
    await fetch(`${API_BASE}/flag-question`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, studentId: getStudentId() }),
    });
  } catch (_) {}
}

function addTyping() {
  const area = document.getElementById("chat-messages");
  const wrap = document.createElement("div");
  wrap.className = "message assistant";
  wrap.id = "typing-wrap";
  const roleEl = document.createElement("div");
  roleEl.className = "msg-role";
  roleEl.textContent = "Assistant";
  const typing = document.createElement("div");
  typing.className = "typing";
  typing.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div>';
  wrap.appendChild(roleEl);
  wrap.appendChild(typing);
  area.appendChild(wrap);
  area.scrollTop = area.scrollHeight;
}

function removeTyping() {
  document.getElementById("typing-wrap")?.remove();
}

async function ask() {
  if (thinking || !contextLoaded) return;
  const input = document.getElementById("question-input");
  const question = input.value.trim();
  if (!question) return;

  input.value = "";
  input.style.height = "auto";
  input.disabled = true;
  document.getElementById("ask-btn").disabled = true;
  thinking = true;
  hideError("chat-error");

  addMessage("user", question);
  addTyping();

  try {
    const res = await fetch(`${API_BASE}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");
    removeTyping();
    const noAnswer = data.answer.startsWith("No response available.");
    const displayAnswer = noAnswer
      ? data.answer.replace(/^No response available\.\s*/i, "").trim()
      : data.answer;
    addMessage("assistant", displayAnswer, noAnswer, noAnswer ? question : null);
  } catch (err) {
    removeTyping();
    const isRateLimit = err.message.includes("rate_limit") || err.message.includes("429");
    if (isRateLimit) {
      addMessage("assistant", "Too many requests — please wait a moment and try again.", true);
    } else {
      showError("chat-error", "Error: " + err.message);
      addMessage("assistant", "No response available.", true);
    }
  }

  thinking = false;
  input.disabled = false;
  document.getElementById("ask-btn").disabled = false;
  input.focus();
}

// ── Markdown renderer ──────────────────────────────────────────────────────

function renderMarkdown(text) {
  const lines = text.split("\n");
  let html = "";
  let inList = false;
  let inSubList = false;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^  - /.test(line)) {
      if (!inSubList) { html += "<ul>"; inSubList = true; }
      html += `<li>${inlineMd(line.replace(/^  - /, ""))}</li>`;
    } else if (/^- /.test(line)) {
      if (inSubList) { html += "</ul>"; inSubList = false; }
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${inlineMd(line.replace(/^- /, ""))}</li>`;
    } else {
      if (inSubList) { html += "</ul>"; inSubList = false; }
      if (inList) { html += "</ul>"; inList = false; }
      if (line.trim()) html += `<p>${inlineMd(line)}</p>`;
    }
  }
  if (inSubList) html += "</ul>";
  if (inList) html += "</ul>";
  return html;
}

function inlineMd(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>");
}

// ── Helpers ────────────────────────────────────────────────────────────────

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
}

function hideError(id) {
  document.getElementById(id)?.classList.remove("show");
}

// ---------- Guard: must be logged in to view this page ----------
if (!localStorage.getItem("token")) {
  window.location.href = "index.html";
}

let user = {};
try { user = JSON.parse(localStorage.getItem("user") || "{}"); } catch (e) { user = {}; }

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

const state = { tasks: [], view: "all", priority: "", search: "", editingId: null };

const VIEW_TITLES = { all: "All tasks", pending: "Pending", completed: "Completed", high: "High priority" };
const EMPTY_TEXT = {
  all: ["No tasks yet", "Add your first task with the New task button."],
  pending: ["Nothing pending", "You're all caught up."],
  completed: ["Nothing completed yet", "Finished tasks will show up here."],
  high: ["No high priority tasks", "Mark a task as High priority and it will appear here."],
  filtered: ["No matching tasks", "Try a different search or filter."],
};

// ---------- small helpers ----------
function icon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "icon");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#i-${name}`);
  svg.appendChild(use);
  return svg;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toast(message, type = "info") {
  const node = el("div", `toast ${type === "error" ? "error" : ""}`, message);
  $("toasts").appendChild(node);
  setTimeout(() => node.remove(), 3200);
}

// Dates come back as midnight UTC, so they're shown and compared as plain calendar days
const dayOf = (iso) => iso.slice(0, 10);
const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const formatDay = (iso) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const isOverdue = (task) => task.status !== "Completed" && task.dueDate && dayOf(task.dueDate) < todayKey();

function countUp(node, target) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || target === 0) {
    node.textContent = target;
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 800);
    node.textContent = Math.round(target * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- header / sidebar ----------
const hour = new Date().getHours();
const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
const firstName = (user.name || "there").split(" ")[0];
$("greeting").textContent = `${part}, ${firstName}`;
$("today").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
$("userName").textContent = user.name || "Your account";
$("userEmail").textContent = user.email || "";
$("avatar").textContent = (user.name || "?").trim().charAt(0).toUpperCase();

document.querySelectorAll("[data-i]").forEach((node) => node.style.setProperty("--i", node.dataset.i));

const pill = $("pill");
function movePill() {
  const active = document.querySelector(".side-link.is-active");
  if (!active) return;
  pill.style.height = `${active.offsetHeight}px`;
  pill.style.transform = `translateY(${active.offsetTop}px)`;
}
window.addEventListener("resize", movePill);

document.querySelectorAll(".side-link").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.view = btn.dataset.view;
    document.querySelectorAll(".side-link").forEach((b) => b.classList.toggle("is-active", b === btn));
    movePill();
    closeMenu();
    render();
  });
});

// mobile menu
const side = $("side");
const scrim = $("scrim");
function closeMenu() { side.classList.remove("open"); scrim.classList.remove("open"); }
$("menuBtn").addEventListener("click", () => { side.classList.add("open"); scrim.classList.add("open"); });
scrim.addEventListener("click", closeMenu);

$("logoutBtn").addEventListener("click", () => {
  clearSession();
  window.location.href = "index.html";
});

// ---------- load tasks ----------
async function loadTasks() {
  try {
    state.tasks = await apiRequest("/tasks", "GET");
    render();
  } catch (error) {
    if (error.status === 401) {
      clearSession();
      window.location.href = "index.html";
      return;
    }
    $("heroLine").textContent = "Couldn't reach the server. Check your connection and refresh.";
    toast(error.message, "error");
  }
}

// ---------- render ----------
let firstRender = true;

function renderSummary() {
  const total = state.tasks.length;
  const completed = state.tasks.filter((t) => t.status === "Completed").length;
  const pending = total - completed;
  const overdue = state.tasks.filter(isOverdue).length;
  const high = state.tasks.filter((t) => t.priority === "High" && t.status !== "Completed").length;
  const percent = total ? Math.round((completed / total) * 100) : 0;

  const numbers = { "stat-total": total, "stat-pending": pending, "stat-completed": completed, "stat-overdue": overdue };
  Object.keys(numbers).forEach((id) => {
    if (firstRender) countUp($(id), numbers[id]);
    else $(id).textContent = numbers[id];
  });
  $("overdueTile").classList.toggle("is-alert", overdue > 0);

  $("count-all").textContent = total;
  $("count-pending").textContent = pending;
  $("count-completed").textContent = completed;
  $("count-high").textContent = high;

  $("ringPercent").textContent = `${percent}%`;
  $("ring").setAttribute("aria-label", `${percent}% of tasks completed`);
  $("ringBar").style.strokeDashoffset = 326.7 * (1 - percent / 100);

  const next = state.tasks
    .filter((t) => t.status !== "Completed" && t.dueDate)
    .sort((a, b) => dayOf(a.dueDate).localeCompare(dayOf(b.dueDate)))[0];

  if (!total) $("heroLine").textContent = "You have no tasks yet. Add one to get started.";
  else if (!pending) $("heroLine").textContent = `All ${total} tasks are done. Nice work.`;
  else {
    const left = `${pending} of ${total} tasks still to do.`;
    $("heroLine").textContent = next ? `${left} Next due: ${next.title} on ${formatDay(next.dueDate)}.` : left;
  }
}

function visibleTasks() {
  const query = state.search.trim().toLowerCase();
  return state.tasks.filter((t) => {
    if (state.view === "pending" && t.status !== "Pending") return false;
    if (state.view === "completed" && t.status !== "Completed") return false;
    if (state.view === "high" && t.priority !== "High") return false;
    if (state.priority && t.priority !== state.priority) return false;
    if (query && !t.title.toLowerCase().includes(query)) return false;
    return true;
  });
}

function buildTask(task, index) {
  const li = el("li", `task ${task.status === "Completed" ? "done" : ""}`);
  li.style.setProperty("--n", Math.min(index, 12));

  const check = el("button", "check");
  check.type = "button";
  check.setAttribute("aria-label", task.status === "Completed" ? "Mark as pending" : "Mark as completed");
  check.appendChild(icon("check"));
  check.addEventListener("click", () => toggleTask(task));

  const main = el("div", "task-main");
  main.appendChild(el("div", "task-title", task.title));
  if (task.description) main.appendChild(el("div", "task-desc", task.description));

  const meta = el("div", "task-meta");
  meta.appendChild(el("span", `tag ${["Low", "Medium", "High"].includes(task.priority) ? task.priority : ""}`, task.priority));
  const due = el("span", `task-due ${isOverdue(task) ? "late" : ""}`);
  due.appendChild(icon("calendar"));
  due.appendChild(document.createTextNode(task.dueDate ? ` ${isOverdue(task) ? "Overdue, " : ""}${formatDay(task.dueDate)}` : " No due date"));
  meta.appendChild(due);

  const actions = el("div", "task-actions");
  const edit = el("button", "icon-btn");
  edit.type = "button";
  edit.setAttribute("aria-label", `Edit ${task.title}`);
  edit.appendChild(icon("edit"));
  edit.addEventListener("click", () => openDrawer(task));
  const del = el("button", "icon-btn danger");
  del.type = "button";
  del.setAttribute("aria-label", `Delete ${task.title}`);
  del.appendChild(icon("trash"));
  del.addEventListener("click", () => askDelete(task));
  actions.append(edit, del);

  li.append(check, main, meta, actions);
  return li;
}

function render() {
  renderSummary();

  const tasks = visibleTasks();
  const list = $("taskList");
  list.replaceChildren(...tasks.map(buildTask));

  $("viewTitle").textContent = VIEW_TITLES[state.view];
  $("viewCount").textContent = `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`;

  const empty = $("emptyState");
  empty.hidden = tasks.length > 0;
  if (!tasks.length) {
    const filtered = state.search.trim() || state.priority;
    const [title, text] = filtered ? EMPTY_TEXT.filtered : EMPTY_TEXT[state.view];
    $("emptyTitle").textContent = title;
    $("emptyText").textContent = text;
  }

  movePill();
  firstRender = false;
}

// ---------- actions ----------
async function toggleTask(task) {
  const status = task.status === "Completed" ? "Pending" : "Completed";
  try {
    const updated = await apiRequest(`/tasks/${task._id}`, "PUT", { status });
    state.tasks = state.tasks.map((t) => (t._id === updated._id ? updated : t));
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

// custom confirm dialog instead of window.confirm
let pendingDelete = null;
function askDelete(task) {
  pendingDelete = task;
  $("confirmText").textContent = `"${task.title}" will be removed for good.`;
  $("confirm").hidden = false;
  $("confirmNo").focus();
}
function closeConfirm() { $("confirm").hidden = true; pendingDelete = null; }
$("confirmNo").addEventListener("click", closeConfirm);
$("confirmYes").addEventListener("click", async () => {
  const task = pendingDelete;
  closeConfirm();
  if (!task) return;
  try {
    await apiRequest(`/tasks/${task._id}`, "DELETE");
    state.tasks = state.tasks.filter((t) => t._id !== task._id);
    render();
    toast("Task deleted");
  } catch (error) {
    toast(error.message, "error");
  }
});

// ---------- drawer (add / edit) ----------
const drawer = $("drawer");
const overlay = $("overlay");
const form = $("taskForm");
let lastFocus = null;

function openDrawer(task) {
  lastFocus = document.activeElement;
  state.editingId = task ? task._id : null;
  form.reset();
  $("formError").textContent = "";

  $("title").value = task ? task.title : "";
  $("description").value = task ? task.description || "" : "";
  $("dueDate").value = task && task.dueDate ? dayOf(task.dueDate) : "";
  $("status").value = task ? task.status : "Pending";
  form.elements.priority.value = task ? task.priority : "Medium";

  $("formTitle").textContent = task ? "Edit task" : "New task";
  $("submitBtn").textContent = task ? "Save changes" : "Add task";

  drawer.classList.add("open");
  overlay.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
  setTimeout(() => $("title").focus(), 120);
}

function closeDrawer() {
  drawer.classList.remove("open");
  overlay.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
  state.editingId = null;
  if (lastFocus) lastFocus.focus();
}

$("newTaskBtn").addEventListener("click", () => openDrawer(null));
$("closeDrawer").addEventListener("click", closeDrawer);
$("cancelBtn").addEventListener("click", closeDrawer);
overlay.addEventListener("click", closeDrawer);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("confirm").hidden) closeConfirm();
  else if (drawer.classList.contains("open")) closeDrawer();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("title").value.trim();
  if (!title) {
    $("formError").textContent = "Give the task a title.";
    $("title").focus();
    return;
  }

  const payload = {
    title,
    description: $("description").value.trim(),
    priority: form.elements.priority.value,
    dueDate: $("dueDate").value || null,
    status: $("status").value,
  };

  const btn = $("submitBtn");
  btn.disabled = true;
  try {
    if (state.editingId) {
      const updated = await apiRequest(`/tasks/${state.editingId}`, "PUT", payload);
      state.tasks = state.tasks.map((t) => (t._id === updated._id ? updated : t));
      toast("Task updated");
    } else {
      const created = await apiRequest("/tasks", "POST", payload);
      state.tasks = [created, ...state.tasks];
      toast("Task added");
    }
    closeDrawer();
    render();
  } catch (error) {
    $("formError").textContent = error.message;
  } finally {
    btn.disabled = false;
  }
});

// ---------- filters ----------
let searchTimer;
$("searchInput").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { state.search = e.target.value; render(); }, 200);
});
$("filterPriority").addEventListener("change", (e) => { state.priority = e.target.value; render(); });

// ---------- go ----------
loadTasks();

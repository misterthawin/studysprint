import {
  buildStats,
  createTask,
  filterTasks,
  localDateKey,
  parseBackup,
  serializeBackup,
  sortTasks,
} from "./core.js";
import { deleteRecord, loadAll, replaceAll, saveRecord } from "./storage.js";

const $ = (selector) => document.querySelector(selector);
const timerDefaults = () => ({
  mode: "focus",
  status: "idle",
  durationMinutes: 25,
  remainingSeconds: 25 * 60,
  endsAt: null,
  startedAt: null,
});

const ui = {
  today: $("#today-label"),
  openCount: $("#stat-open"),
  dueCount: $("#stat-due"),
  focusMinutes: $("#stat-focus"),
  streak: $("#stat-streak"),
  taskForm: $("#task-form"),
  taskTitle: $("#task-title"),
  taskCourse: $("#task-course"),
  taskDue: $("#task-due"),
  taskPriority: $("#task-priority"),
  taskError: $("#task-error"),
  taskQuery: $("#task-query"),
  taskStatus: $("#task-status"),
  taskList: $("#task-list"),
  taskEmpty: $("#task-empty"),
  taskCount: $("#task-count"),
  focusMode: $("#focus-mode"),
  focusTime: $("#focus-time"),
  focusMessage: $("#focus-message"),
  focusStart: $("#focus-start"),
  focusReset: $("#focus-reset"),
  focusPresets: document.querySelectorAll("[data-focus-minutes]"),
  weeklyChart: $("#weekly-chart"),
  weeklyTotal: $("#weekly-total"),
  exportButton: $("#export-button"),
  importInput: $("#import-input"),
  themeToggle: $("#theme-toggle"),
  appError: $("#app-error"),
  toastRegion: $("#toast-region"),
};

const state = {
  tasks: [],
  sessions: [],
  timer: timerDefaults(),
  selectedFocusMinutes: 25,
  timerInterval: null,
};

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  ui.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 3500);
}

function setAppError(message) {
  ui.appError.hidden = !message;
  ui.appError.textContent = message;
}

function render() {
  renderStats();
  renderTasks();
  renderWeeklyChart();
}

function renderStats() {
  const stats = buildStats(state.tasks, state.sessions);
  ui.openCount.textContent = stats.totalOpen;
  ui.dueCount.textContent = stats.dueToday;
  ui.focusMinutes.textContent = stats.focusToday;
  ui.streak.textContent = stats.streak;
}

function renderTasks() {
  const visibleTasks = sortTasks(
    filterTasks(state.tasks, {
      query: ui.taskQuery.value,
      status: ui.taskStatus.value,
    }),
  );
  ui.taskList.replaceChildren();
  ui.taskCount.textContent = `${state.tasks.length} ${state.tasks.length === 1 ? "task" : "tasks"}`;
  ui.taskEmpty.hidden = visibleTasks.length > 0;

  if (visibleTasks.length === 0) {
    const heading = ui.taskEmpty.querySelector("h3");
    const message = ui.taskEmpty.querySelector("p");
    if (state.tasks.length === 0) {
      heading.textContent = "A fresh page";
      message.textContent = "Add a task above. Your plan stays on this device.";
    } else {
      heading.textContent = "Nothing to show";
      message.textContent = "Try another search or task filter.";
    }
    return;
  }

  for (const task of visibleTasks) {
    ui.taskList.append(createTaskElement(task));
  }
}

function createTaskElement(task) {
  const item = document.createElement("article");
  item.className = `task-item${task.completed ? " is-completed" : ""}`;

  const checkbox = document.createElement("input");
  checkbox.className = "task-check";
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.setAttribute(
    "aria-label",
    `${task.completed ? "Reopen" : "Complete"} task: ${task.title}`,
  );
  checkbox.addEventListener("change", () => toggleTask(task.id, checkbox.checked));

  const content = document.createElement("div");
  content.className = "task-content";
  const title = document.createElement("div");
  title.className = "task-title";
  title.textContent = task.title;

  const metadata = document.createElement("div");
  metadata.className = "task-meta";
  if (task.course) {
    const course = document.createElement("span");
    course.textContent = task.course;
    metadata.append(course);
  }
  if (task.dueDate) {
    const due = document.createElement("span");
    due.textContent = `Due ${formatDate(task.dueDate)}`;
    metadata.append(due);
  }
  const priority = document.createElement("span");
  priority.className = `task-priority priority-${task.priority}`;
  const dot = document.createElement("span");
  dot.className = "priority-dot";
  dot.setAttribute("aria-hidden", "true");
  priority.append(dot, document.createTextNode(`${task.priority} priority`));
  metadata.append(priority);
  content.append(title, metadata);

  const actions = document.createElement("div");
  actions.className = "task-actions";
  const deleteButton = document.createElement("button");
  deleteButton.className = "task-action";
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  deleteButton.textContent = "×";
  deleteButton.setAttribute("aria-label", `Delete task: ${task.title}`);
  deleteButton.addEventListener("click", () => removeTask(task));
  actions.append(deleteButton);

  item.append(checkbox, content, actions);
  return item;
}

function formatDate(dateKey) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(`${dateKey}T12:00:00`));
}

async function addTask(event) {
  event.preventDefault();
  ui.taskError.textContent = "";

  try {
    const task = createTask(
      {
        title: ui.taskTitle.value,
        course: ui.taskCourse.value,
        dueDate: ui.taskDue.value,
        priority: ui.taskPriority.value,
      },
      { id: crypto.randomUUID() },
    );
    await saveRecord("tasks", task);
    state.tasks.push(task);
    ui.taskForm.reset();
    ui.taskTitle.focus();
    render();
    showToast("Task added to your plan.");
  } catch (error) {
    ui.taskError.textContent = error.message;
    ui.taskTitle.focus();
  }
}

async function toggleTask(id, completed) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) {
    showToast("That task is no longer available.");
    renderTasks();
    return;
  }

  const updated = {
    ...task,
    completed,
    completedAt: completed ? new Date().toISOString() : null,
  };
  try {
    await saveRecord("tasks", updated);
    state.tasks = state.tasks.map((item) => (item.id === id ? updated : item));
    render();
  } catch (error) {
    renderTasks();
    showToast(`Could not save that change: ${error.message}`);
  }
}

async function removeTask(task) {
  if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) {
    return;
  }
  try {
    await deleteRecord("tasks", task.id);
    state.tasks = state.tasks.filter((item) => item.id !== task.id);
    render();
    showToast("Task deleted.");
  } catch (error) {
    showToast(`Could not delete that task: ${error.message}`);
  }
}

function renderWeeklyChart() {
  const stats = buildStats(state.tasks, state.sessions);
  const maxMinutes = Math.max(0, ...stats.week.map((day) => day.minutes));
  const totalMinutes = stats.week.reduce((total, day) => total + day.minutes, 0);
  const today = localDateKey();
  ui.weeklyTotal.textContent = totalMinutes;
  ui.weeklyChart.setAttribute(
    "aria-label",
    totalMinutes
      ? `${totalMinutes} focus minutes in the last seven days.`
      : "No focus sessions recorded in the last seven days yet.",
  );
  ui.weeklyChart.replaceChildren();

  for (const day of stats.week) {
    const column = document.createElement("div");
    column.className = "chart-day";
    const track = document.createElement("div");
    track.className = "chart-track";
    const bar = document.createElement("div");
    bar.className = `chart-bar${day.date === today ? " is-today" : ""}`;
    const percent = maxMinutes
      ? Math.max(day.minutes ? 7 : 3, (day.minutes / maxMinutes) * 100)
      : 3;
    bar.style.height = `${percent}%`;
    bar.setAttribute("aria-hidden", "true");
    track.append(bar);
    const label = document.createElement("span");
    label.className = "chart-day-label";
    label.textContent = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
    }).format(new Date(`${day.date}T12:00:00`));
    column.setAttribute(
      "aria-label",
      `${label.textContent}: ${day.minutes} focus minutes`,
    );
    column.append(track, label);
    ui.weeklyChart.append(column);
  }
}

function setTheme(theme) {
  document.body.dataset.theme = theme;
  const light = theme === "light";
  ui.themeToggle.setAttribute(
    "aria-label",
    light ? "Switch to dark theme" : "Switch to light theme",
  );
  ui.themeToggle.title = light ? "Switch to dark theme" : "Switch to light theme";
}

function initTheme() {
  try {
    const savedTheme = localStorage.getItem("studysprint.theme");
    setTheme(savedTheme === "light" ? "light" : "dark");
  } catch (error) {
    console.error("Could not read the saved color theme.", error);
    setTheme("dark");
  }

  ui.themeToggle.addEventListener("click", () => {
    const theme = document.body.dataset.theme === "light" ? "dark" : "light";
    setTheme(theme);
    try {
      localStorage.setItem("studysprint.theme", theme);
    } catch (error) {
      console.error("Could not save the color theme.", error);
      showToast("The theme changed, but this browser could not save the preference.");
    }
  });
}

function renderTimer() {
  const timer = state.timer;
  const remaining = timer.status === "running"
    ? Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000))
    : timer.remainingSeconds;
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const label = `${minutes} minute${minutes === 1 ? "" : "s"} ${seconds} seconds remaining`;

  ui.focusTime.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  ui.focusTime.setAttribute("aria-label", label);
  ui.focusMode.textContent = timer.mode === "focus" ? "FOCUS SESSION" : "SHORT BREAK";
  ui.focusMessage.textContent = timer.mode === "focus"
    ? "One thing at a time."
    : "Take a breath. You earned it.";
  ui.focusStart.textContent = timer.status === "running"
    ? `Pause ${timer.mode === "focus" ? "focus" : "break"}`
    : timer.status === "paused"
      ? `Resume ${timer.mode === "focus" ? "focus" : "break"}`
      : timer.mode === "break"
        ? "Start break"
        : "Start focus";
  ui.focusPresets.forEach((button) => {
    const selected = Number(button.dataset.focusMinutes) === state.selectedFocusMinutes;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = timer.status === "running" || timer.mode === "break";
  });
}

function saveTimerState() {
  try {
    localStorage.setItem("studysprint.timer", JSON.stringify(state.timer));
  } catch (error) {
    console.error("Could not save the timer state.", error);
    showToast("The timer is running, but its state could not be saved.");
  }
}

function restoreTimerState() {
  try {
    const saved = JSON.parse(localStorage.getItem("studysprint.timer") || "null");
    const validDuration = saved?.mode === "focus"
      ? [25, 50].includes(saved.durationMinutes)
      : saved?.mode === "break" && saved.durationMinutes === 5;
    const validStart = saved?.startedAt == null ||
      (typeof saved.startedAt === "string" &&
        Number.isFinite(Date.parse(saved.startedAt)));
    const validRunningTimer = saved?.status !== "running" ||
      (Number.isFinite(saved.endsAt) &&
        typeof saved.startedAt === "string" &&
        Number.isFinite(Date.parse(saved.startedAt)));
    if (
      !saved ||
      !["focus", "break"].includes(saved.mode) ||
      !["idle", "paused", "running"].includes(saved.status) ||
      !validDuration ||
      !validStart ||
      !validRunningTimer ||
      !Number.isFinite(saved.remainingSeconds) ||
      saved.remainingSeconds < 0 ||
      saved.remainingSeconds > saved.durationMinutes * 60
    ) {
      return;
    }

    state.timer = { ...timerDefaults(), ...saved };
    if (state.timer.mode === "focus") {
      state.selectedFocusMinutes = state.timer.durationMinutes;
    }
    if (state.timer.status === "running") {
      state.timer.remainingSeconds = Math.max(
        0,
        Math.ceil((state.timer.endsAt - Date.now()) / 1000),
      );
    }
  } catch (error) {
    console.error("Could not restore the timer state.", error);
    showToast("The previous timer could not be restored.");
  }
}

function startTimer() {
  if (state.timer.status === "running") {
    state.timer.remainingSeconds = Math.max(
      0,
      Math.ceil((state.timer.endsAt - Date.now()) / 1000),
    );
    state.timer.status = "paused";
    state.timer.endsAt = null;
    window.clearInterval(state.timerInterval);
    state.timerInterval = null;
    saveTimerState();
    renderTimer();
    return;
  }

  if (state.timer.remainingSeconds <= 0) {
    resetTimer();
  }
  if (!state.timer.startedAt) {
    state.timer.startedAt = new Date().toISOString();
  }
  state.timer.status = "running";
  state.timer.endsAt = Date.now() + state.timer.remainingSeconds * 1000;
  saveTimerState();
  window.clearInterval(state.timerInterval);
  state.timerInterval = window.setInterval(tickTimer, 250);
  renderTimer();
}

function tickTimer() {
  if (state.timer.status !== "running") {
    return;
  }
  const remaining = Math.max(0, Math.ceil((state.timer.endsAt - Date.now()) / 1000));
  state.timer.remainingSeconds = remaining;
  renderTimer();
  if (remaining === 0) {
    window.clearInterval(state.timerInterval);
    state.timerInterval = null;
    void finishTimer();
  }
}

async function finishTimer() {
  const completedMode = state.timer.mode;
  if (completedMode === "focus") {
    const startedAt = state.timer.startedAt;
    const record = {
      id: crypto.randomUUID(),
      startedAt,
      date: localDateKey(new Date(startedAt)),
      durationMinutes: state.timer.durationMinutes,
    };
    try {
      await saveRecord("sessions", record);
      state.sessions.push(record);
      showToast("Focus session complete. Take a short break.");
      render();
    } catch (error) {
      console.error("Could not save the completed focus session.", error);
      showToast("Session ended, but this browser could not save it.");
    }
    state.timer = {
      ...timerDefaults(),
      mode: "break",
      durationMinutes: 5,
      remainingSeconds: 5 * 60,
    };
  } else {
    state.timer = {
      ...timerDefaults(),
      durationMinutes: state.selectedFocusMinutes,
      remainingSeconds: state.selectedFocusMinutes * 60,
    };
    showToast("Break complete. Ready for another sprint?");
  }
  saveTimerState();
  renderTimer();
}

function resetTimer() {
  window.clearInterval(state.timerInterval);
  state.timerInterval = null;
  state.timer = timerDefaults();
  state.timer.durationMinutes = state.selectedFocusMinutes;
  state.timer.remainingSeconds = state.selectedFocusMinutes * 60;
  saveTimerState();
  renderTimer();
}

function initTimer() {
  restoreTimerState();
  ui.focusPresets.forEach((button) => {
    button.addEventListener("click", () => {
      if (state.timer.status === "running" || state.timer.mode === "break") {
        return;
      }
      state.selectedFocusMinutes = Number(button.dataset.focusMinutes);
      resetTimer();
    });
  });
  ui.focusStart.addEventListener("click", startTimer);
  ui.focusReset.addEventListener("click", resetTimer);

  if (state.timer.status === "running") {
    if (state.timer.remainingSeconds === 0) {
      void finishTimer();
    } else {
      state.timerInterval = window.setInterval(tickTimer, 250);
    }
  }
  renderTimer();
}

function exportBackup() {
  const contents = serializeBackup({
    tasks: state.tasks,
    sessions: state.sessions,
  });
  const file = new Blob([contents], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `studysprint-backup-${localDateKey()}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("Your backup file is ready.");
}

async function importBackup(file) {
  try {
    if (file.size > 10 * 1024 * 1024) {
      throw new RangeError("Backup files must be 10 MB or smaller.");
    }
    const backup = parseBackup(await file.text());
    if (
      !window.confirm(
        `Replace your current ${state.tasks.length} tasks and ${state.sessions.length} focus sessions with ${backup.tasks.length} tasks and ${backup.sessions.length} sessions from this backup?`,
      )
    ) {
      return;
    }
    await replaceAll(backup);
    state.tasks = backup.tasks;
    state.sessions = backup.sessions;
    render();
    showToast("Backup restored on this device.");
  } catch (error) {
    showToast(`Could not import that backup: ${error.message}`);
  } finally {
    ui.importInput.value = "";
  }
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }
  try {
    await navigator.serviceWorker.register("./sw.js");
  } catch (error) {
    console.error("Could not register offline support.", error);
    showToast("Offline support could not be enabled in this browser.");
  }
}

async function init() {
  ui.today.textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date()).toLocaleUpperCase();
  initTheme();
  ui.taskForm.addEventListener("submit", addTask);
  ui.taskQuery.addEventListener("input", renderTasks);
  ui.taskStatus.addEventListener("change", renderTasks);
  ui.exportButton.addEventListener("click", exportBackup);
  ui.importInput.addEventListener("change", () => {
    const [file] = ui.importInput.files ?? [];
    if (file) {
      void importBackup(file);
    }
  });

  const data = await loadAll();
  state.tasks = data.tasks;
  state.sessions = data.sessions;
  render();
  initTimer();
  await registerServiceWorker();
}

init().catch((error) => {
  console.error("StudySprint could not start.", error);
  setAppError(
    `StudySprint could not load your saved data. Check your browser storage settings and reload. ${error.message}`,
  );
});

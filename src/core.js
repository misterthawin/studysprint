export const BACKUP_FORMAT = "studysprint-backup";
export const BACKUP_VERSION = 1;

const PRIORITIES = new Set(["low", "medium", "high"]);
const MAX_TASKS = 10_000;
const MAX_SESSIONS = 20_000;

export function isDateKey(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateKeyOffset(dateKey, offset) {
  if (!isDateKey(dateKey) || !Number.isInteger(offset)) {
    throw new TypeError("A valid date and whole-day offset are required.");
  }

  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day + offset);
  return localDateKey(date);
}

export function createTask(input, { id, now = new Date().toISOString() } = {}) {
  const title = String(input.title ?? "").trim();
  const course = String(input.course ?? "").trim();
  const dueDate = input.dueDate || "";
  const priority = input.priority || "medium";

  if (!title) {
    throw new TypeError("Add a task title.");
  }
  if (title.length > 120) {
    throw new RangeError("Task titles must be 120 characters or fewer.");
  }
  if (course.length > 48) {
    throw new RangeError("Course names must be 48 characters or fewer.");
  }
  if (dueDate && !isDateKey(dueDate)) {
    throw new TypeError("Choose a valid due date.");
  }
  if (!PRIORITIES.has(priority)) {
    throw new TypeError("Choose low, medium, or high priority.");
  }
  if (!id || !isTimestamp(now)) {
    throw new TypeError("A task ID and valid creation time are required.");
  }

  return {
    id,
    title,
    course,
    dueDate,
    priority,
    completed: false,
    createdAt: now,
    completedAt: null,
  };
}

export function sortTasks(tasks, mode = "due") {
  const priorityRank = { high: 0, medium: 1, low: 2 };
  return [...tasks].sort((a, b) => {
    if (mode === "priority" && priorityRank[a.priority] !== priorityRank[b.priority]) {
      return priorityRank[a.priority] - priorityRank[b.priority];
    }

    const aDue = a.dueDate || "9999-12-31";
    const bDue = b.dueDate || "9999-12-31";
    if (aDue !== bDue) {
      return aDue.localeCompare(bDue);
    }
    if (priorityRank[a.priority] !== priorityRank[b.priority]) {
      return priorityRank[a.priority] - priorityRank[b.priority];
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function filterTasks(tasks, { query = "", status = "open" } = {}) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return tasks.filter((task) => {
    const matchesStatus =
      status === "all" ||
      (status === "done" ? task.completed : !task.completed);
    const searchableText = `${task.title} ${task.course}`.toLocaleLowerCase();
    return matchesStatus && searchableText.includes(normalizedQuery);
  });
}

export function buildStats(tasks, sessions, today = localDateKey()) {
  if (!isDateKey(today)) {
    throw new TypeError("A valid date is required to calculate study stats.");
  }

  const completedToday = tasks.filter(
    (task) =>
      task.completedAt && localDateKey(new Date(task.completedAt)) === today,
  ).length;
  const dueToday = tasks.filter(
    (task) => !task.completed && task.dueDate === today,
  ).length;
  const focusToday = sessions
    .filter((session) => session.date === today)
    .reduce((total, session) => total + session.durationMinutes, 0);

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = dateKeyOffset(today, index - 6);
    const minutes = sessions
      .filter((session) => session.date === date)
      .reduce((total, session) => total + session.durationMinutes, 0);
    return { date, minutes };
  });

  const studyDays = new Set(sessions.map((session) => session.date));
  let streak = 0;
  let streakDate = studyDays.has(today) ? today : dateKeyOffset(today, -1);
  while (studyDays.has(streakDate)) {
    streak += 1;
    streakDate = dateKeyOffset(streakDate, -1);
  }

  return {
    completedToday,
    dueToday,
    focusToday,
    streak,
    week,
    totalOpen: tasks.filter((task) => !task.completed).length,
  };
}

export function serializeBackup({ tasks, sessions }, exportedAt = new Date().toISOString()) {
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt,
      tasks,
      sessions,
    },
    null,
    2,
  );
}

export function parseBackup(serialized) {
  let data;
  try {
    data = JSON.parse(serialized);
  } catch {
    throw new TypeError("This file is not valid JSON.");
  }

  if (
    data?.format !== BACKUP_FORMAT ||
    data?.version !== BACKUP_VERSION ||
    !Array.isArray(data.tasks) ||
    !Array.isArray(data.sessions)
  ) {
    throw new TypeError("This is not a supported StudySprint backup.");
  }
  if (data.tasks.length > MAX_TASKS || data.sessions.length > MAX_SESSIONS) {
    throw new RangeError("This backup contains more records than StudySprint supports.");
  }

  const tasks = data.tasks.map(validateTask);
  const sessions = data.sessions.map(validateSession);
  assertUniqueIds(tasks, "task");
  assertUniqueIds(sessions, "focus session");
  return { tasks, sessions };
}

function validateTask(task) {
  if (
    !task ||
    typeof task.id !== "string" ||
    !task.id ||
    typeof task.title !== "string" ||
    !task.title.trim() ||
    task.title.length > 120 ||
    typeof task.course !== "string" ||
    task.course.length > 48 ||
    typeof task.completed !== "boolean" ||
    !PRIORITIES.has(task.priority) ||
    (task.dueDate !== "" && !isDateKey(task.dueDate)) ||
    !isTimestamp(task.createdAt) ||
    (task.completedAt !== null && !isTimestamp(task.completedAt))
  ) {
    throw new TypeError("The backup contains an invalid task.");
  }

  return {
    id: task.id,
    title: task.title.trim(),
    course: task.course.trim(),
    dueDate: task.dueDate,
    priority: task.priority,
    completed: task.completed,
    createdAt: task.createdAt,
    completedAt: task.completedAt,
  };
}

function validateSession(session) {
  if (
    !session ||
    typeof session.id !== "string" ||
    !session.id ||
    !isTimestamp(session.startedAt) ||
    !isDateKey(session.date) ||
    !Number.isInteger(session.durationMinutes) ||
    session.durationMinutes < 1 ||
    session.durationMinutes > 180
  ) {
    throw new TypeError("The backup contains an invalid focus session.");
  }

  return {
    id: session.id,
    startedAt: session.startedAt,
    date: session.date,
    durationMinutes: session.durationMinutes,
  };
}

function assertUniqueIds(records, label) {
  const ids = records.map((record) => record.id);
  if (new Set(ids).size !== ids.length) {
    throw new TypeError(`The backup contains duplicate ${label} IDs.`);
  }
}

function isTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

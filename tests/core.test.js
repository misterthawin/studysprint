import test from "node:test";
import assert from "node:assert/strict";

import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  buildStats,
  createTask,
  dateKeyOffset,
  filterTasks,
  isDateKey,
  localDateKey,
  parseBackup,
  serializeBackup,
  sortTasks,
} from "../src/core.js";

const task = (overrides = {}) => ({
  id: "task-1",
  title: "Read chapter",
  course: "Biology",
  dueDate: "2026-06-03",
  priority: "medium",
  completed: false,
  createdAt: "2026-06-01T10:00:00.000Z",
  completedAt: null,
  ...overrides,
});

const session = (overrides = {}) => ({
  id: "session-1",
  startedAt: "2026-06-03T10:00:00.000Z",
  date: "2026-06-03",
  durationMinutes: 25,
  ...overrides,
});

test("date helpers reject impossible days and handle month boundaries", () => {
  assert.equal(isDateKey("2026-02-29"), false);
  assert.equal(isDateKey("2028-02-29"), true);
  assert.equal(dateKeyOffset("2026-03-01", -1), "2026-02-28");
});

test("createTask trims input and rejects invalid values", () => {
  assert.deepEqual(
    createTask(
      { title: "  Read chapter  ", course: " Biology ", priority: "high" },
      { id: "t-1", now: "2026-06-03T10:00:00.000Z" },
    ),
    {
      id: "t-1",
      title: "Read chapter",
      course: "Biology",
      dueDate: "",
      priority: "high",
      completed: false,
      createdAt: "2026-06-03T10:00:00.000Z",
      completedAt: null,
    },
  );
  assert.throws(() => createTask({ title: " " }, { id: "t-2" }), /title/i);
  assert.throws(
    () => createTask({ title: "Task", dueDate: "2026-02-30" }, { id: "t-3" }),
    /due date/i,
  );
});

test("task sorting is stable in intent and puts undated work last", () => {
  const tasks = [
    task({ id: "undated", dueDate: "" }),
    task({ id: "later", dueDate: "2026-06-05" }),
    task({ id: "urgent", priority: "high" }),
  ];
  assert.deepEqual(
    sortTasks(tasks).map(({ id }) => id),
    ["urgent", "later", "undated"],
  );
  assert.deepEqual(
    sortTasks(tasks, "priority").map(({ id }) => id),
    ["urgent", "later", "undated"],
  );
});

test("task filters combine status and case-insensitive title/course search", () => {
  const tasks = [
    task({ id: "open" }),
    task({ id: "done", completed: true }),
    task({ id: "other", course: "Physics" }),
  ];
  assert.deepEqual(
    filterTasks(tasks, { query: "BIO", status: "open" }).map(({ id }) => id),
    ["open"],
  );
  assert.deepEqual(
    filterTasks(tasks, { query: "chapter", status: "done" }).map(({ id }) => id),
    ["done"],
  );
});

test("stats calculate due work, focus minutes, weekly totals, and streak", () => {
  const tasks = [
    task({ id: "due" }),
    task({
      id: "completed",
      completed: true,
      completedAt: "2026-06-03T11:00:00.000Z",
    }),
  ];
  const sessions = [
    session({ id: "today-1" }),
    session({ id: "today-2", durationMinutes: 15 }),
    session({ id: "yesterday", date: "2026-06-02" }),
    session({ id: "outside-week", date: "2026-05-01" }),
  ];
  const stats = buildStats(tasks, sessions, "2026-06-03");

  assert.equal(stats.completedToday, 1);
  assert.equal(stats.dueToday, 1);
  assert.equal(stats.focusToday, 40);
  assert.equal(stats.streak, 2);
  assert.equal(stats.totalOpen, 1);
  assert.equal(stats.week.at(-1).date, "2026-06-03");
  assert.equal(stats.week.at(-1).minutes, 40);
});

test("completion totals use the local day of an ISO timestamp", () => {
  const completedAt = "2026-06-03T23:30:00-03:00";
  const today = localDateKey(new Date(completedAt));
  const stats = buildStats(
    [task({ completed: true, completedAt })],
    [],
    today,
  );

  assert.equal(stats.completedToday, 1);
});

test("backup round-trips valid data and rejects corrupt or duplicate records", () => {
  const original = {
    tasks: [task()],
    sessions: [session()],
  };
  const serialized = serializeBackup(original, "2026-06-03T12:00:00.000Z");
  const parsed = parseBackup(serialized);

  assert.deepEqual(parsed, original);
  assert.equal(JSON.parse(serialized).format, BACKUP_FORMAT);
  assert.equal(JSON.parse(serialized).version, BACKUP_VERSION);
  assert.throws(() => parseBackup("{broken"), /valid JSON/i);
  assert.throws(
    () => parseBackup(serializeBackup({ tasks: [task(), task()], sessions: [] })),
    /duplicate task IDs/i,
  );
});

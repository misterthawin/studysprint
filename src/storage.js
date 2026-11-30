const DATABASE_NAME = "studysprint";
const DATABASE_VERSION = 1;
const STORES = ["tasks", "sessions"];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      for (const store of STORES) {
        if (!database.objectStoreNames.contains(store)) {
          database.createObjectStore(store, { keyPath: "id" });
        }
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open local study storage."));
    request.onblocked = () =>
      reject(new Error("StudySprint storage is blocked by another open tab."));
  });
}

function transact(database, stores, mode, action) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stores, mode);
    let result;

    try {
      result = action(transaction);
    } catch (error) {
      transaction.abort();
      reject(error);
      return;
    }

    transaction.oncomplete = () => {
      database.close();
      resolve(result);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("The storage transaction failed."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("The storage transaction was cancelled."));
    };
  });
}

export async function loadAll() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORES, "readonly");
    const taskRequest = transaction.objectStore("tasks").getAll();
    const sessionRequest = transaction.objectStore("sessions").getAll();
    let tasks;
    let sessions;

    taskRequest.onsuccess = () => {
      tasks = taskRequest.result;
    };
    sessionRequest.onsuccess = () => {
      sessions = sessionRequest.result;
    };
    transaction.oncomplete = () => {
      database.close();
      resolve({ tasks, sessions });
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not load saved study data."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Loading saved study data was cancelled."));
    };
  });
}

export async function saveRecord(store, record) {
  if (!STORES.includes(store)) {
    throw new TypeError(`Unknown storage collection: ${store}`);
  }
  const database = await openDatabase();
  return transact(database, [store], "readwrite", (transaction) => {
    transaction.objectStore(store).put(record);
  });
}

export async function deleteRecord(store, id) {
  if (!STORES.includes(store)) {
    throw new TypeError(`Unknown storage collection: ${store}`);
  }
  const database = await openDatabase();
  return transact(database, [store], "readwrite", (transaction) => {
    transaction.objectStore(store).delete(id);
  });
}

export async function replaceAll({ tasks, sessions }) {
  const database = await openDatabase();
  return transact(database, STORES, "readwrite", (transaction) => {
    for (const store of STORES) {
      transaction.objectStore(store).clear();
    }
    for (const task of tasks) {
      transaction.objectStore("tasks").add(task);
    }
    for (const session of sessions) {
      transaction.objectStore("sessions").add(session);
    }
  });
}

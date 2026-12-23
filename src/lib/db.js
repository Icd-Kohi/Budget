export const DB_NAME = 'budget-local';
export const DB_VERSION = 1;

export const STORE = {
  studio: 'studio',
  clients: 'clients',
  services: 'services',
  quotes: 'quotes',
};

export function createDefaultStudio() {
  return {
    id: 1,
    name: '',
    legalName: null,
    document: null,
    email: null,
    phone: null,
    website: null,
    address: null,
    city: null,
    defaultValidityDays: 15,
    defaultConditions: null,
    footerNote: null,
    logoPng: null,
    updatedAt: new Date().toISOString(),
  };
}

function openRawDatabase() {
  return new Promise((resolve, reject) => {
    const factory = globalThis.indexedDB;
    if (!factory) {
      reject(new Error('IndexedDB is unavailable.'));
      return;
    }

    let request;
    try {
      request = factory.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      const tx = request.transaction;

      if (!db.objectStoreNames.contains(STORE.studio)) {
        const studio = db.createObjectStore(STORE.studio, { keyPath: 'id' });
        studio.put(createDefaultStudio());
      }
      if (!db.objectStoreNames.contains(STORE.clients)) {
        db.createObjectStore(STORE.clients, { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(STORE.services)) {
        db.createObjectStore(STORE.services, { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(STORE.quotes)) {
        db.createObjectStore(STORE.quotes, { keyPath: 'id', autoIncrement: true });
      }

      // Keep the upgrade transaction alive until every store exists.
      void tx;
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Could not open the local IndexedDB database.'));
    request.onblocked = () =>
      reject(new Error('The local IndexedDB database is blocked by another tab.'));
  });
}

async function ensureStudio(db) {
  await new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(STORE.studio, 'readwrite');
    } catch (error) {
      reject(error);
      return;
    }
    const store = tx.objectStore(STORE.studio);
    const request = store.get(1);
    request.onsuccess = () => {
      if (!request.result) {
        store.put(createDefaultStudio());
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || request.error);
    tx.onabort = () => reject(tx.error || request.error || new Error('Studio setup aborted.'));
  });
}

let ready = null;

export function openDb() {
  if (!ready) {
    ready = openRawDatabase()
      .then(async (db) => {
        db.onversionchange = () => {
          db.close();
          ready = null;
        };
        db.onclose = () => {
          ready = null;
        };
        await ensureStudio(db);
        return db;
      })
      .catch((error) => {
        ready = null;
        throw error;
      });
  }
  return ready;
}

export async function closeDatabase() {
  const pending = ready;
  ready = null;
  if (!pending) return;
  try {
    const db = await pending;
    db.close();
  } catch {
    // A failed open has no connection to close.
  }
}

export function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('The local IndexedDB request failed.'));
  });
}

/**
 * Run `work(tx)` inside one IndexedDB transaction. The promise settles only
 * after the transaction commits, so validation errors and failed writes never
 * leave partially applied changes behind.
 */
export async function transact(storeNames, mode, work) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(storeNames, mode);
    } catch (error) {
      reject(error);
      return;
    }

    let result;
    let failure = null;
    let settled = false;

    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    tx.onerror = () => {
      failure = failure || tx.error;
    };
    tx.onabort = () => {
      fail(failure || tx.error || new Error('The local IndexedDB transaction was aborted.'));
    };

    Promise.resolve()
      .then(() => work(tx))
      .then(
        (value) => {
          result = value;
        },
        (error) => {
          failure = error;
          try {
            tx.abort();
          } catch {
            fail(error);
          }
        },
      );
  });
}

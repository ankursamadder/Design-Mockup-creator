// Zero-dependency IndexedDB storage for STAGE uploaded asset Blobs
const DB_NAME = 'stage_studio_assets_v1';
const DB_VERSION = 1;
const STORE_NAME = 'assets';

let dbPromise = null;

export function isStorageQuotaError(err) {
  if (!err) return false;
  return (
    err.name === 'QuotaExceededError'
    || err.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || err.code === 22
    || err.code === 1014
    || /quota/i.test(String(err.message || ''))
  );
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

export async function saveAssetRecord(record) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({ ...record, updatedAt: Date.now() });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('Failed to save asset to IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
  });
}

export async function getAllAssetRecords() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error || new Error('Failed to read assets from IndexedDB'));
  });
}

export async function deleteAssetRecord(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('Failed to delete asset from IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB delete aborted'));
  });
}

export async function clearUnusedAssetRecords(keepIdsSet) {
  const db = await openDb();
  const all = await getAllAssetRecords();
  const stale = all.filter((rec) => !keepIdsSet.has(rec.id)).map((rec) => rec.id);
  if (!stale.length) return 0;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    stale.forEach((id) => store.delete(id));
    tx.oncomplete = () => resolve(stale.length);
    tx.onerror = () => reject(tx.error || new Error('Failed to prune unused IndexedDB assets'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB prune aborted'));
  });
}

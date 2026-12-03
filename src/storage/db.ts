/**
 * IndexedDB Database Connection & Transaction Manager.
 */

export const DB_NAME = 'antigravity_vault';
export const DB_VERSION = 1;

export const STORES = {
  META: 'vault_meta',
  ITEMS: 'vault_items',
  SYNC_QUEUE: 'sync_queue',
} as const;

let dbInstance: IDBDatabase | null = null;

/**
 * Returns the IndexedDB factory (handling browser vs Node/Vitest environments).
 */
export function getIDBFactory(): IDBFactory {
  if (typeof indexedDB !== 'undefined') {
    return indexedDB;
  }
  if (typeof window !== 'undefined' && window.indexedDB) {
    return window.indexedDB;
  }
  throw new Error('IndexedDB is not available in the current environment');
}

/**
 * Opens or retrieves the singleton IndexedDB database connection.
 */
export function openVaultDB(): Promise<IDBDatabase> {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  return new Promise((resolve, reject) => {
    const factory = getIDBFactory();
    const request = factory.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // 1. Vault Metadata Store (Canary, Salt, Client Preferences)
      if (!db.objectStoreNames.contains(STORES.META)) {
        db.createObjectStore(STORES.META, { keyPath: 'key' });
      }

      // 2. Vault Items Store (Strictly encrypted ciphertext records)
      if (!db.objectStoreNames.contains(STORES.ITEMS)) {
        const itemStore = db.createObjectStore(STORES.ITEMS, { keyPath: 'id' });
        itemStore.createIndex('by_updatedAt', 'updatedAt', { unique: false });
        itemStore.createIndex('by_syncStatus', 'syncStatus', { unique: false });
      }

      // 3. Offline Sync Queue (Pending network mutations)
      if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
        const queueStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id' });
        queueStore.createIndex('by_enqueuedAt', 'enqueuedAt', { unique: false });
      }
    };

    request.onsuccess = (event: Event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      
      // Auto-reset cached instance if connection is closed
      dbInstance.onclose = () => {
        dbInstance = null;
      };
      
      resolve(dbInstance);
    };

    request.onerror = (event: Event) => {
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}

/**
 * Closes and resets the cached database connection.
 */
export function closeVaultDB(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

/**
 * Executes a database transaction and returns the target object store.
 */
export async function getStore(
  storeName: typeof STORES[keyof typeof STORES],
  mode: IDBTransactionMode = 'readonly'
): Promise<{ store: IDBObjectStore; tx: IDBTransaction }> {
  const db = await openVaultDB();
  const tx = db.transaction(storeName, mode);
  const store = tx.objectStore(storeName);
  return { store, tx };
}

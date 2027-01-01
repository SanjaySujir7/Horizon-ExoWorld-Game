const DB_NAME = 'horizon-exoworld'
const DB_VERSION = 1

export const STORES = {
    worlds: 'worlds',
    chunks: 'chunks',
    meta: 'meta',
} as const

let connection: Promise<IDBDatabase> | null = null

/** Opens (and creates on first use) the shared IndexedDB save database. */
export function openDatabase(): Promise<IDBDatabase> {
    if (!connection) {
        connection = new Promise<IDBDatabase>((resolve, reject) => {
            if (typeof indexedDB === 'undefined') {
                reject(new Error('IndexedDB is unavailable'))
                return
            }
            const request = indexedDB.open(DB_NAME, DB_VERSION)
            request.onupgradeneeded = () => {
                const db = request.result
                if (!db.objectStoreNames.contains(STORES.worlds)) {
                    db.createObjectStore(STORES.worlds, { keyPath: 'id' })
                }
                if (!db.objectStoreNames.contains(STORES.chunks)) {
                    db.createObjectStore(STORES.chunks, { keyPath: ['worldId', 'chunkKey'] })
                }
                if (!db.objectStoreNames.contains(STORES.meta)) {
                    db.createObjectStore(STORES.meta)
                }
            }
            request.onsuccess = () => {
                const db = request.result
                // Another tab is upgrading the schema; reopen on next use.
                db.onversionchange = () => {
                    db.close()
                    connection = null
                }
                resolve(db)
            }
            request.onerror = () => reject(request.error ?? new Error('Could not open the save database'))
        })
        void connection.catch(() => { connection = null })
    }
    return connection
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('Save database request failed'))
    })
}

export function transactionComplete(transaction: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => reject(transaction.error ?? new Error('Save database transaction failed'))
        transaction.onabort = () => reject(transaction.error ?? new Error('Save database transaction aborted'))
    })
}

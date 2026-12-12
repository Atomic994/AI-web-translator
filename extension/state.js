const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("transstack-extension", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("configuration");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// IndexedDB belongs to the extension origin here. Content scripts run on the page's origin
// and neither import this module nor receive tokens through extension messages.
export async function read() {
  const db = await database;
  return new Promise((resolve, reject) => {
    const request = db.transaction("configuration").objectStore("configuration").get("active");
    request.onsuccess = () => resolve(request.result ?? {});
    request.onerror = () => reject(request.error);
  });
}

export async function write(config) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("configuration", "readwrite");
    transaction.objectStore("configuration").put(config, "active");
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

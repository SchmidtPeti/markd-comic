import type { ComicProject } from "@/src/project/types";

const DB_NAME = "markd-comic-maker";
const DB_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("project")) db.createObjectStore("project");
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage request failed."));
  });
}

export async function saveProject(project: ComicProject): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction("project", "readwrite");
  tx.objectStore("project").put(project, "current");
  await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
  db.close();
}

export async function loadProject(): Promise<ComicProject | undefined> {
  const db = await openDatabase();
  const result = await requestResult(db.transaction("project").objectStore("project").get("current")) as ComicProject | undefined;
  db.close();
  return result;
}

export async function saveAssetBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction("assets", "readwrite");
  tx.objectStore("assets").put(blob, id);
  await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
  db.close();
}

export async function loadAssetBlobs(ids: string[]): Promise<Record<string, Blob>> {
  const db = await openDatabase();
  const store = db.transaction("assets").objectStore("assets");
  const entries = await Promise.all(ids.map(async (id) => [id, await requestResult(store.get(id)) as Blob | undefined] as const));
  db.close();
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, Blob] => entry[1] instanceof Blob));
}

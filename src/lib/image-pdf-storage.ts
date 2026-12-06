import { MAX_PDF_IMAGES, type PdfImage } from './image-pdf';

export type ImagePdfDraft = { name: string; images: PdfImage[]; revision: string };
const DATABASE = 'pdfotostudio-image-pdf-v1';
const STORE = 'drafts';

function isDraft(value: unknown): value is ImagePdfDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as ImagePdfDraft;
  return typeof draft.name === 'string' && typeof draft.revision === 'string'
    && Array.isArray(draft.images) && draft.images.length <= MAX_PDF_IMAGES
    && draft.images.every((image) => image && typeof image.id === 'string' && typeof image.name === 'string'
      && image.blob instanceof Blob && image.blob.type === 'image/jpeg'
      && Number.isInteger(image.width) && image.width > 0 && image.width <= 2400
      && Number.isInteger(image.height) && image.height > 0 && image.height <= 2400
      && [0, 90, 180, 270].includes(image.rotation));
}

async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Der lokale Gerätespeicher ist nicht verfügbar.'));
  });
}

export async function loadImagePdfDraft(ownerId: string): Promise<ImagePdfDraft | null> {
  if (!ownerId) throw new Error('Für den Entwurf fehlt das Benutzerkonto.');
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readonly');
      const request = transaction.objectStore(STORE).get(ownerId);
      transaction.oncomplete = () => {
        if (request.result === undefined) resolve(null);
        else if (isDraft(request.result)) resolve(request.result);
        else reject(new Error('Der lokale Entwurf ist beschädigt und wird nicht überschrieben.'));
      };
      transaction.onabort = () => reject(new Error('Der lokale Entwurf konnte nicht geladen werden.'));
    });
  } finally { db.close(); }
}

/** Compare revisions within one transaction; a second tab cannot overwrite unseen edits. */
export async function saveImagePdfDraft(ownerId: string, draft: Omit<ImagePdfDraft, 'revision'>, expectedRevision: string | null): Promise<string> {
  if (!ownerId) throw new Error('Für den Entwurf fehlt das Benutzerkonto.');
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      const request = store.get(ownerId);
      const revision = crypto.randomUUID();
      let conflict = false;
      request.onsuccess = () => {
        if ((request.result?.revision ?? null) !== expectedRevision) {
          conflict = true;
          transaction.abort();
          return;
        }
        store.put({ ...draft, revision }, ownerId);
      };
      transaction.oncomplete = () => resolve(revision);
      transaction.onabort = () => reject(new Error(conflict
        ? 'Der Entwurf wurde in einem anderen Tab geändert. Lade deine aktuelle PDF herunter, bevor du das Tool erneut öffnest.'
        : 'Der Entwurf konnte nicht gespeichert werden. Möglicherweise ist der Gerätespeicher voll. Du kannst die PDF trotzdem herunterladen.'));
    });
  } finally { db.close(); }
}

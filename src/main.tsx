import './lib/firebase';
import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  preparePdfImage,
  createImagePdf,
  downloadImagePdf,
  pdfFilename,
  MAX_PDF_IMAGES,
  type PdfImage,
} from './lib/image-pdf';
import './style.css';

type Entry = {
  id: string;
  name: string;
  blob: Blob;
  date: number;
  pages: number;
};

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open('pdfotostudio-history', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pdfs', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

async function history(entry?: Entry, remove?: string): Promise<Entry[]> {
  const d = await db();
  try {
    return await new Promise((ok, fail) => {
      const t = d.transaction('pdfs', entry || remove ? 'readwrite' : 'readonly');
      const s = t.objectStore('pdfs');
      if (entry) s.put(entry);
      if (remove) s.delete(remove);
      const r = s.getAll();
      t.oncomplete = () => ok((r.result as Entry[]).sort((a, b) => b.date - a.date));
      t.onabort = () => fail(t.error);
    });
  } finally {
    d.close();
  }
}

function isStandaloneApp(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const Icons = {
  Camera: () => (
    <Icon>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </Icon>
  ),
  ImagePlus: () => (
    <Icon>
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" />
      <line x1="16" x2="22" y1="5" y2="5" />
      <line x1="19" x2="19" y1="2" y2="8" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </Icon>
  ),
  FileText: () => (
    <Icon>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </Icon>
  ),
  Download: () => (
    <Icon>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" x2="12" y1="15" y2="3" />
    </Icon>
  ),
  Share: () => (
    <Icon>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />
      <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />
    </Icon>
  ),
  ArrowUp: () => (
    <Icon size={16}>
      <path d="m5 12 7-7 7 7" />
      <path d="M12 19V5" />
    </Icon>
  ),
  ArrowDown: () => (
    <Icon size={16}>
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </Icon>
  ),
  RotateCw: () => (
    <Icon size={16}>
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </Icon>
  ),
  Trash: () => (
    <Icon size={16}>
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </Icon>
  ),
  Smartphone: () => (
    <Icon>
      <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
      <path d="M12 18h.01" />
    </Icon>
  ),
  Close: () => (
    <Icon size={16}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </Icon>
  ),
  Check: () => (
    <Icon size={16}>
      <path d="M20 6 9 17l-5-5" />
    </Icon>
  ),
  Eye: () => (
    <Icon size={16}>
      <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  ),
  More: () => (
    <Icon size={16}>
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </Icon>
  ),
  ExternalLink: () => (
    <Icon size={16}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </Icon>
  ),
};

function Preview({ image }: { image: PdfImage }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(image.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [image.blob]);

  return (
    <img
      src={url}
      alt={image.name}
      style={{ transform: `rotate(${image.rotation}deg)` }}
    />
  );
}

function App() {
  const [tab, setTab] = useState<'home' | 'recent'>('home');
  const [images, setImages] = useState<PdfImage[]>([]);
  const [name, setName] = useState('Mein Dokument');
  const [recent, setRecent] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState<Entry | null>(null);
  const [dragging, setDragging] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [previewEntry, setPreviewEntry] = useState<{ name: string; url: string } | null>(null);

  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [showInstallToast, setShowInstallToast] = useState(
    () => !localStorage.getItem('install-hint') && !isStandaloneApp(),
  );
  const [manualInstallNote, setManualInstallNote] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    history()
      .then(setRecent)
      .catch(() => setMessage('Lokaler Speicher nicht verfügbar'));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };

    const onInstalled = () => {
      setInstall(null);
      setShowInstallToast(false);
      localStorage.setItem('install-hint', '1');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!openMenuId) return;
    const closeMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.dropdown-wrap')) {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', closeMenu);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', closeMenu);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  useEffect(() => {
    return () => {
      if (previewEntry) URL.revokeObjectURL(previewEntry.url);
    };
  }, [previewEntry]);

  function openPreview(entry: Entry) {
    setOpenMenuId(null);
    setConfirmDeleteId(null);
    setPreviewEntry({ name: entry.name, url: URL.createObjectURL(entry.blob) });
  }

  function closePreview() {
    setPreviewEntry(null);
  }

  function dismissInstallToast() {
    setShowInstallToast(false);
    localStorage.setItem('install-hint', '1');
  }

  async function handleInstallClick() {
    if (install) {
      await install.prompt();
      const choice = await install.userChoice;
      if (choice.outcome === 'accepted') {
        dismissInstallToast();
      }
    } else {
      setManualInstallNote(true);
    }
  }

  async function add(files: FileList | null) {
    if (!files || busy) return;
    setBusy(true);
    setMessage('');
    setReady(null);
    const next = [...images];
    for (const file of Array.from(files).slice(0, MAX_PDF_IMAGES - next.length)) {
      try {
        next.push(await preparePdfImage(file));
      } catch (e) {
        setMessage(e instanceof Error ? e.message : String(e));
      }
    }
    setImages(next);
    setBusy(false);
    setTab('home');
  }

  function change(next: PdfImage[]) {
    setImages(next);
    setReady(null);
  }

  function moveImage(from: number, to: number) {
    if (from === to || to < 0 || to >= images.length) return;
    const next = [...images];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    change(next);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      void add(e.dataTransfer.files);
    }
  }

  async function generate() {
    setBusy(true);
    setMessage('');
    try {
      const blob = await createImagePdf(images, name, (p) =>
        setMessage(`Seite ${p} von ${images.length}`),
      );
      const entry: Entry = {
        id: crypto.randomUUID(),
        name: pdfFilename(name),
        blob,
        date: Date.now(),
        pages: images.length,
      };
      setReady(entry);
      setMessage('PDF erstellt');
      try {
        setRecent(await history(entry));
      } catch {
        setMessage('PDF erstellt, Verlauf konnte nicht gespeichert werden');
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function share(entry: Entry) {
    const file = new File([entry.blob], entry.name, { type: 'application/pdf' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        downloadImagePdf(entry.blob, entry.name);
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setMessage('Teilen fehlgeschlagen, bitte herunterladen');
      }
    }
  }

  async function removeRecent(id: string) {
    try {
      setRecent(await history(undefined, id));
      setConfirmDeleteId(null);
    } catch {
      setMessage('Löschen fehlgeschlagen');
    }
  }

  return (
    <div className="studio-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <img src="/icon.svg" alt="" width={32} height={32} />
          </div>
          <div className="brand-text">
            <h1>pdFotostudio</h1>
          </div>
        </div>

        <nav className="tabs" aria-label="Ansicht">
          <button
            type="button"
            className="tab-btn"
            onClick={() => setTab('home')}
            aria-pressed={tab === 'home'}
          >
            <span>Studio</span>
            {images.length > 0 && <span className="tab-count">{images.length}</span>}
          </button>
          <button
            type="button"
            className="tab-btn"
            onClick={() => setTab('recent')}
            aria-pressed={tab === 'recent'}
          >
            <span>Zuletzt</span>
            {recent.length > 0 && <span className="tab-count">{recent.length}</span>}
          </button>
        </nav>
      </header>

      <input
        hidden
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          void add(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        hidden
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          void add(e.target.files);
          e.target.value = '';
        }}
      />

      {tab === 'home' ? (
        <main
          className="workspace"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <section
            className={`toolbar${images.length === 0 ? ' is-single' : ''}`}
            aria-label="Dokumenteinstellungen"
          >
            <label className="field">
              <span className="field-label">Dokumentname</span>
              <div className="input-group">
                <input
                  className="text-input"
                  value={name}
                  disabled={busy}
                  onChange={(e) => {
                    setName(e.target.value);
                    setReady(null);
                  }}
                />
                <span className="input-suffix" aria-hidden="true">
                  .pdf
                </span>
              </div>
            </label>

            {images.length > 0 && (
              <div className="toolbar-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={busy || images.length >= MAX_PDF_IMAGES}
                  onClick={() => cameraRef.current?.click()}
                >
                  <Icons.Camera />
                  <span>Foto aufnehmen</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy || images.length >= MAX_PDF_IMAGES}
                  onClick={() => inputRef.current?.click()}
                >
                  <Icons.ImagePlus />
                  <span>Bilder importieren</span>
                </button>
              </div>
            )}
          </section>

          {images.length === 0 ? (
            <section className={`empty-sheet${dragging ? ' is-dragging' : ''}`}>
              <div className="empty-icon">
                <Icons.ImagePlus />
              </div>
              <div className="empty-copy">
                <h2>Noch keine Seiten auf dem Lichttisch</h2>
                <p>
                  Nimm ein Foto auf oder importiere bis zu {MAX_PDF_IMAGES} Bilder. Du kannst
                  Dateien auch direkt hierher ziehen.
                </p>
              </div>
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                >
                  <Icons.ImagePlus />
                  <span>Bilder auswählen</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => cameraRef.current?.click()}
                >
                  <Icons.Camera />
                  <span>Kamera öffnen</span>
                </button>
              </div>
            </section>
          ) : (
            <>
              <div className="sheet-header">
                <h2 className="sheet-title">Seitenreihenfolge</h2>
                <span className="page-counter">
                  <strong>{String(images.length).padStart(2, '0')}</strong> / {MAX_PDF_IMAGES}{' '}
                  Seiten
                </span>
              </div>

              <section className="pages-grid" aria-label="Ausgewählte Seiten">
                {images.map((im, i) => (
                  <article key={im.id} className="page-card">
                    <div className="page-mat">
                      {images.length > 1 ? (
                        <select
                          className="page-index page-index-select"
                          aria-label={`Seitenzahl für ${im.name} ändern`}
                          title="Seite wechseln"
                          disabled={busy}
                          value={i + 1}
                          onChange={(e) => moveImage(i, Number(e.target.value) - 1)}
                        >
                          {images.map((_, targetIdx) => (
                            <option key={targetIdx + 1} value={targetIdx + 1}>
                              {String(targetIdx + 1).padStart(2, '0')}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="page-index">{String(i + 1).padStart(2, '0')}</span>
                      )}
                      <Preview image={im} />
                    </div>
                    <div className="page-meta">
                      <span className="page-name" title={im.name}>
                        {im.name}
                      </span>
                      <div className="page-controls">
                        <button
                          type="button"
                          className="btn btn-icon"
                          aria-label={`Seite ${i + 1} nach oben`}
                          title="Nach oben"
                          disabled={busy || i === 0}
                          onClick={() => {
                            const n = [...images];
                            [n[i - 1], n[i]] = [n[i], n[i - 1]];
                            change(n);
                          }}
                        >
                          <Icons.ArrowUp />
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon"
                          aria-label={`Seite ${i + 1} nach unten`}
                          title="Nach unten"
                          disabled={busy || i === images.length - 1}
                          onClick={() => {
                            const n = [...images];
                            [n[i + 1], n[i]] = [n[i], n[i + 1]];
                            change(n);
                          }}
                        >
                          <Icons.ArrowDown />
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon"
                          aria-label={`Seite ${i + 1} drehen`}
                          title="Um 90° drehen"
                          disabled={busy}
                          onClick={() =>
                            change(
                              images.map((x) =>
                                x.id === im.id
                                  ? {
                                    ...x,
                                    rotation: ((x.rotation + 90) % 360) as PdfImage['rotation'],
                                  }
                                  : x,
                              ),
                            )
                          }
                        >
                          <Icons.RotateCw />
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon btn-danger"
                          aria-label={`Seite ${i + 1} entfernen`}
                          title="Entfernen"
                          disabled={busy}
                          onClick={() => change(images.filter((x) => x.id !== im.id))}
                        >
                          <Icons.Trash />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </section>
            </>
          )}

          {(images.length > 0 || message) && (
            <section className="export-bar" aria-label="PDF Export">
              <div className={`export-status${ready ? ' is-ready' : ''}`} role="status">
                {ready && <Icons.Check />}
                <span>{message || 'Bereit für den Export'}</span>
              </div>

              {images.length > 0 && (
                <div className="export-actions">
                  {ready && (
                    <>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => downloadImagePdf(ready.blob, ready.name)}
                      >
                        <Icons.Download />
                        <span>Herunterladen</span>
                      </button>
                      <button type="button" className="btn" onClick={() => void share(ready)}>
                        <Icons.Share />
                        <span>Teilen</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void generate()}
                  >
                    <Icons.FileText />
                    <span>{busy ? 'Wird erstellt…' : 'PDF erstellen'}</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </main>
      ) : (
        <main className="workspace">
          <div className="sheet-header">
            <h2 className="sheet-title">Zuletzt erstellt</h2>
            <span className="page-counter">{recent.length} Dokumente</span>
          </div>

          {recent.length === 0 ? (
            <section className="empty-sheet">
              <div className="empty-icon">
                <Icons.FileText />
              </div>
              <div className="empty-copy">
                <h2>Noch keine Dokumente</h2>
                <p>Erstellte PDFs werden lokal in diesem Browser gespeichert.</p>
              </div>
            </section>
          ) : (
            <section className="recent-list" aria-label="Gespeicherte PDFs">
              {recent.map((entry) => {
                const isOpen = openMenuId === entry.id;
                return (
                  <article key={entry.id} className="recent-card">
                    <div className="recent-info">
                      <div className="recent-icon" aria-hidden="true">
                        <img src="/icon.svg" alt="" width={28} height={28} />
                      </div>
                      <div className="recent-text">
                        <h3 className="recent-title" title={entry.name}>
                          {entry.name}
                        </h3>
                        <p className="recent-meta">
                          {entry.pages} {entry.pages === 1 ? 'Seite' : 'Seiten'} ·{' '}
                          {new Date(entry.date).toLocaleString('de-DE', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </p>
                      </div>
                    </div>

                    <div className="recent-actions">
                      <button
                        type="button"
                        className="btn btn-compact"
                        onClick={() => openPreview(entry)}
                      >
                        <Icons.Eye />
                        <span>Vorschau</span>
                      </button>

                      <div className="dropdown-wrap">
                        <button
                          type="button"
                          className="btn btn-icon"
                          aria-label={`Aktionen für ${entry.name}`}
                          aria-haspopup="menu"
                          aria-expanded={isOpen}
                          onClick={() => {
                            setOpenMenuId(isOpen ? null : entry.id);
                            setConfirmDeleteId(null);
                          }}
                        >
                          <Icons.More />
                        </button>

                        {isOpen && (
                          <div className="dropdown-menu" role="menu">
                            <button
                              type="button"
                              className="dropdown-item"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                downloadImagePdf(entry.blob, entry.name);
                              }}
                            >
                              <Icons.Download />
                              <span>Download</span>
                            </button>
                            <button
                              type="button"
                              className="dropdown-item"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                void share(entry);
                              }}
                            >
                              <Icons.Share />
                              <span>Teilen</span>
                            </button>
                            <div className="dropdown-divider" role="separator" />
                            {confirmDeleteId === entry.id ? (
                              <button
                                type="button"
                                className="dropdown-item is-confirm"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void removeRecent(entry.id);
                                }}
                              >
                                <Icons.Trash />
                                <span>Wirklich löschen</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="dropdown-item is-danger"
                                role="menuitem"
                                onClick={() => setConfirmDeleteId(entry.id)}
                              >
                                <Icons.Trash />
                                <span>Löschen</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </main>
      )}

      <footer className="studio-footer">
        <span>Dokumente bleiben vollständig auf diesem Gerät</span>
        <span>Max. {MAX_PDF_IMAGES} Seiten pro PDF</span>
      </footer>

      {previewEntry && (
        <div
          className="preview-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Vorschau: ${previewEntry.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closePreview();
          }}
        >
          <div className="preview-dialog">
            <div className="preview-header">
              <h2 className="preview-title">{previewEntry.name}</h2>
              <div className="preview-header-actions">
                <a
                  className="btn btn-compact"
                  href={previewEntry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icons.ExternalLink />
                  <span>Im Tab öffnen</span>
                </a>
                <button
                  type="button"
                  className="btn btn-icon"
                  aria-label="Vorschau schließen"
                  onClick={closePreview}
                >
                  <Icons.Close />
                </button>
              </div>
            </div>
            <iframe
              className="preview-frame"
              src={previewEntry.url}
              title={`PDF-Vorschau: ${previewEntry.name}`}
            />
          </div>
        </div>
      )}

      {showInstallToast && (
        <aside className="install-toast" role="status" aria-label="App installieren">
          <div className="toast-row">
            <div className="toast-icon">
              <Icons.Smartphone />
            </div>
            <div className="toast-body">
              <p className="toast-title">Als App installieren</p>
              <p className="toast-desc">
                {manualInstallNote
                  ? 'Im Browsermenü „Zum Startbildschirm hinzufügen“ wählen'
                  : 'Direkt vom Startbildschirm öffnen, auch offline'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Hinweis schließen"
              onClick={dismissInstallToast}
            >
              <Icons.Close />
            </button>
          </div>
          <div className="toast-actions">
            <button type="button" className="btn" onClick={dismissInstallToast}>
              Später
            </button>
            {!manualInstallNote && (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => void handleInstallClick()}
              >
                Installieren
              </button>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);

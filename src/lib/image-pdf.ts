export const MAX_PDF_IMAGES = 20;
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_EDGE = 2400;

export type PdfImage = {
  id: string;
  name: string;
  blob: Blob;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
};

/** Compare editable state, including page order, without serialising image blobs. */
export function imagePdfDraftKey(name: string, images: Pick<PdfImage, 'id' | 'rotation'>[]): string {
  return JSON.stringify([name, images.map((image) => [image.id, image.rotation])]);
}

export function pdfFilename(name: string): string {
  const base = name.trim().replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/g, '').slice(0, 100).trim();
  return `${base || 'Mein Dokument'}.pdf`;
}

export function imagePlacement(width: number, height: number) {
  if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) {
    throw new Error('Das Bild hat ungültige Abmessungen.');
  }
  const landscape = width > height;
  const pageWidth = landscape ? 297 : 210;
  const pageHeight = landscape ? 210 : 297;
  const scale = Math.min((pageWidth - 20) / width, (pageHeight - 20) / height);
  return { landscape, x: (pageWidth - width * scale) / 2, y: (pageHeight - height * scale) / 2, width: width * scale, height: height * scale };
}

async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Dieses Bild konnte nicht gelesen werden. Wähle eine JPG-, PNG- oder WebP-Datei. Bei HEIC-Fotos hängt die Unterstützung vom Browser ab.'));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function preparePdfImage(file: File): Promise<PdfImage> {
  if (!/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name) && !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) {
    throw new Error('Bitte wähle JPG-, PNG- oder WebP-Bilder. HEIC wird unterstützt, wenn dein Browser es öffnen kann.');
  }
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Ein Bild darf höchstens 15 MB groß sein.');
  const image = await loadImage(file);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Dein Browser kann das Bild nicht verarbeiten.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Das Bild konnte nicht verarbeitet werden.')), 'image/jpeg', 0.9);
    });
    return { id: crypto.randomUUID(), name: file.name, blob, width, height, rotation: 0 };
  } finally {
    canvas.width = canvas.height = 0;
    image.src = '';
  }
}

/** Each image is processed sequentially to keep memory use bounded on phones. */
export async function createImagePdf(images: PdfImage[], name: string, onProgress?: (page: number) => void): Promise<Blob> {
  if (!images.length) throw new Error('Wähle zuerst mindestens ein Bild.');
  if (images.length > MAX_PDF_IMAGES) throw new Error(`Es sind höchstens ${MAX_PDF_IMAGES} Bilder möglich.`);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  pdf.setProperties({ title: pdfFilename(name).replace(/\.pdf$/, ''), creator: 'pdFotostudio' });
  for (const [index, entry] of images.entries()) {
    const image = await loadImage(entry.blob);
    const sideways = entry.rotation === 90 || entry.rotation === 270;
    const canvas = document.createElement('canvas');
    canvas.width = sideways ? entry.height : entry.width;
    canvas.height = sideways ? entry.width : entry.height;
    try {
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Dein Browser kann die PDF nicht erstellen.');
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate(entry.rotation * Math.PI / 180);
      context.drawImage(image, -entry.width / 2, -entry.height / 2, entry.width, entry.height);
      const placement = imagePlacement(canvas.width, canvas.height);
      const orientation = placement.landscape ? 'landscape' : 'portrait';
      if (index === 0) pdf.deletePage(1);
      pdf.addPage('a4', orientation);
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', placement.x, placement.y, placement.width, placement.height);
    } finally {
      canvas.width = canvas.height = 0;
      image.src = '';
    }
    onProgress?.(index + 1);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return pdf.output('blob');
}

export function downloadImagePdf(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = pdfFilename(name);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Mobile browsers may consume the URL after the click handler returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}


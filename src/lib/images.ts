const MAX_EDGE = 1200;
const TARGET_BYTES = 300 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Das Bild konnte nicht gelesen werden.'));
    };
    img.src = url;
  });
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Komprimierung fehlgeschlagen.'))), 'image/jpeg', quality),
  );

/**
 * Verkleinert ein Foto auf max. 1200 px Kantenlänge und komprimiert es als
 * JPEG auf ca. 300 KB. Die Ausrichtung (EXIF) wenden aktuelle Browser beim
 * Laden selbst an.
 */
export async function compressImage(file: File): Promise<Blob> {
  const img = await loadImage(file);
  let scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  let blob: Blob | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Komprimierung wird von diesem Browser nicht unterstützt.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    for (const q of [0.82, 0.72, 0.62, 0.52]) {
      blob = await toBlob(canvas, q);
      if (blob.size <= TARGET_BYTES) return blob;
    }
    scale *= 0.8; // noch zu groß → kleiner rechnen
  }
  return blob!;
}

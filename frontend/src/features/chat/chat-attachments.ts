// Reads an allowed file from the browser and prepares it for chat. Both assistants share these
// local checks before the backend applies its own attachment rules.

import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
/** Reads files only in this tab. Extracted content is sent with one turn, never persisted. */
export interface ChatAttachment {
  id: string;
  name: string;
  kind: 'text' | 'image';
  sourceType?: 'photo' | 'document';
  text?: string;
  mimeType?: string;
  data?: string;
  thumbnail?: string;
}
// Bound both pixel dimensions and encoded bytes before any image leaves the tab.
async function compressCanvas(canvas: HTMLCanvasElement): Promise<string> {
  let quality = 0.85;
  for (let attempt = 0; attempt < 8; attempt++) {
    const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
    if (data.length <= 750 * 1024) return data;
    quality = Math.max(0.5, quality - 0.1);
    const copy = document.createElement('canvas');
    copy.width = Math.max(1, Math.round(canvas.width * 0.85));
    copy.height = Math.max(1, Math.round(canvas.height * 0.85));
    copy.getContext('2d')!.drawImage(canvas, 0, 0, copy.width, copy.height);
    canvas.width = copy.width;
    canvas.height = copy.height;
    canvas.getContext('2d')!.drawImage(copy, 0, 0);
  }
  throw new Error('This image is too detailed. Crop to the relevant text and try again.');
}

function imageCanvas(width: number, height: number) {
  const scale = Math.min(1, 1400 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  return canvas;
}

export async function readChatAttachment(file: File): Promise<ChatAttachment[]> {
  const name = file.name.slice(0, 100);
  const image = async (data: string, suffix = ''): Promise<ChatAttachment> => {
    const picture = new Image();
    picture.src = 'data:image/jpeg;base64,' + data;
    await picture.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(
      1,
      160 / Math.max(picture.naturalWidth, picture.naturalHeight),
    );
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const thumbnail = canvas.toDataURL('image/jpeg', 0.45);
    return {
      id: crypto.randomUUID(),
      name: name + suffix,
      kind: 'image',
      // Carry only the file category, never a potentially identifying filename.
      sourceType: suffix ? 'document' : 'photo',
      mimeType: 'image/jpeg',
      data,
      thumbnail: thumbnail.length <= 30000 ? thumbnail : undefined,
    };
  };
  if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    if (file.size > 15 * 1024 * 1024)
      throw new Error('Choose a photo smaller than 15 MB.');
    const url = URL.createObjectURL(file);
    try {
      const photo = new Image();
      photo.src = url;
      await photo.decode();
      const canvas = imageCanvas(photo.naturalWidth, photo.naturalHeight);
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(photo, 0, 0, canvas.width, canvas.height);
      return [await image(await compressCanvas(canvas))];
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (file.size > 15 * 1024 * 1024)
    throw new Error('Choose a document smaller than 15 MB.');
  let text = '';
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const pdf = await task.promise;
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const content = await (await pdf.getPage(i)).getTextContent();
        text +=
          content.items.map((item) => ('str' in item ? item.str : '')).join(' ') + '\n';
        if (text.length > 8000)
          throw new Error('Use a PDF excerpt with at most 8,000 characters.');
      }
      if (text.trim().length < 40) {
        const pages: ChatAttachment[] = [];
        for (let i = 1; i <= Math.min(2, pdf.numPages); i++) {
          const page = await pdf.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(2, 1400 / Math.max(base.width, base.height)),
          });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport })
            .promise;
          pages.push(
            await image(
              await compressCanvas(canvas),
              ' — page ' + i + ' (first 2 pages only)',
            ),
          );
          page.cleanup();
        }
        return pages;
      }
    } finally {
      await task.destroy();
    }
  } else if (file.type === 'text/plain' || /\.txt$/i.test(file.name))
    text = await file.text();
  else throw new Error('Choose PNG, JPG, WEBP, PDF or TXT.');
  if (!text.trim()) throw new Error('No readable text found.');
  if (text.length > 8000)
    throw new Error('Use a document with at most 8,000 characters.');
  return [{ id: crypto.randomUUID(), name, kind: 'text', text }];
}

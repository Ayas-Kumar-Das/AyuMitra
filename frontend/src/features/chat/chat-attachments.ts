// Prepares whole PDFs and mixed photos locally before sending a bounded, transient upload.
// Both assistants share these limits; the backend separately checks consent and content.
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const maxChatAttachments = 12;
const maxDocumentCharacters = 60000;
const maxImageDimension = 1050;
const maxImageEncodedBytes = 260 * 1024;
const maxBatchBytes = 2800000;

export interface ChatAttachment {
  id: string;
  name: string;
  kind: 'text' | 'image';
  sourceType?: 'photo' | 'document';
  isDocument?: boolean;
  text?: string;
  mimeType?: string;
  data?: string;
  thumbnail?: string;
  notice?: string;
}

// Limit encoded bytes as well as pixels, so base64 expansion stays inside the proxy limit.
async function compressCanvas(
  canvas: HTMLCanvasElement,
  encodedBudget = maxImageEncodedBytes,
): Promise<string> {
  let quality = 0.88;
  for (let attempt = 0; attempt < 10; attempt++) {
    const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
    if (data.length <= encodedBudget) return data;
    quality = Math.max(0.5, quality - 0.08);
    const copy = document.createElement('canvas');
    copy.width = Math.max(1, Math.round(canvas.width * 0.85));
    copy.height = Math.max(1, Math.round(canvas.height * 0.85));
    copy.getContext('2d')!.drawImage(canvas, 0, 0, copy.width, copy.height);
    canvas.width = copy.width;
    canvas.height = copy.height;
    canvas.getContext('2d')!.drawImage(copy, 0, 0);
  }
  throw new Error('This image could not fit safely. Try a clearer, less detailed photo.');
}

function imageCanvas(width: number, height: number) {
  const scale = Math.min(1, maxImageDimension / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  return canvas;
}

function encodedBatchBytes(items: ChatAttachment[]) {
  return new TextEncoder().encode(JSON.stringify(items.map((item) =>
    item.kind === 'text'
      ? { kind: item.kind, text: item.text }
      : { kind: item.kind, mimeType: item.mimeType, data: item.data,
          sourceType: item.sourceType, isDocument: item.isDocument },
  ))).length;
}

// Recompress a large mixed selection as a batch rather than asking the user to split files.
// Full document text is retained, and filenames/thumbnails never count as provider content.
export async function fitChatAttachmentBatch(items: ChatAttachment[]) {
  if (items.length > maxChatAttachments)
    throw new Error('Attach up to 12 photos/pages or documents per turn.');
  if (encodedBatchBytes(items) <= maxBatchBytes) return items;
  const images = items.filter((item) => item.kind === 'image');
  const textBytes = encodedBatchBytes(items.filter((item) => item.kind === 'text'));
  const imageBudget = Math.min(maxImageEncodedBytes,
    Math.floor((maxBatchBytes - textBytes - 12000) / Math.max(1, images.length)));
  if (!images.length || imageBudget < 12000)
    throw new Error('This combined upload exceeds the safe request size. Remove a file and try again.');
  const fitted: ChatAttachment[] = [];
  for (const item of items) {
    if (item.kind !== 'image' || (item.data?.length ?? 0) <= imageBudget) {
      fitted.push(item);
      continue;
    }
    const photo = new Image();
    photo.src = 'data:' + item.mimeType + ';base64,' + item.data;
    await photo.decode();
    const canvas = imageCanvas(photo.naturalWidth, photo.naturalHeight);
    canvas.getContext('2d')!.drawImage(photo, 0, 0, canvas.width, canvas.height);
    fitted.push({ ...item, mimeType: 'image/jpeg',
      data: await compressCanvas(canvas, imageBudget) });
  }
  if (encodedBatchBytes(fitted) > maxBatchBytes)
    throw new Error('This combined upload is too large to send safely. Remove a file and try again.');
  return fitted;
}

export async function readChatAttachment(file: File): Promise<ChatAttachment[]> {
  if (file.size > 15 * 1024 * 1024)
    throw new Error('Choose a file smaller than 15 MB.');
  const name = file.name.slice(0, 100);
  const image = async (data: string, suffix = ''): Promise<ChatAttachment> => {
    const picture = new Image();
    picture.src = 'data:image/jpeg;base64,' + data;
    await picture.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 160 / Math.max(picture.naturalWidth, picture.naturalHeight));
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const thumbnail = canvas.toDataURL('image/jpeg', 0.45);
    return {
      id: crypto.randomUUID(), name: name + suffix, kind: 'image',
      sourceType: suffix ? 'document' : 'photo', isDocument: Boolean(suffix),
      mimeType: 'image/jpeg', data,
      thumbnail: thumbnail.length <= 30000 ? thumbnail : undefined,
    };
  };
  if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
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
  let text = '';
  const pages: ChatAttachment[] = [];
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const pdf = await task.promise;
      const pageTexts: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pageTexts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
        text = pageTexts.join('\n');
        page.cleanup();
        if (text.length > maxDocumentCharacters)
          throw new Error('This PDF exceeds 60,000 extracted characters per document.');
      }
      const scanned = text.trim().length < 150;
      // Mixed PDFs retain all selectable text and also render their low-text/scanned pages.
      const renderPages = pageTexts.flatMap((page, index) =>
        scanned || page.trim().length < 150 ? [index + 1] : [],
      );
      const pageLimit = maxChatAttachments - (scanned ? 0 : 1);
      for (const number of renderPages.slice(0, pageLimit)) {
        const page = await pdf.getPage(number);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(2, maxImageDimension / Math.max(base.width, base.height)),
        });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
        pages.push(await image(await compressCanvas(canvas), ' — page ' + number + ' of ' + pdf.numPages));
        page.cleanup();
      }
      if (renderPages.length > pageLimit) {
        pages[0].notice = 'This PDF has ' + renderPages.length + ' scanned/low-text pages. Only the first ' + pageLimit + ' are attached; the remaining pages have not been read.';
      }
      if (scanned) return fitChatAttachmentBatch(pages);
    } finally {
      await task.destroy();
    }
  } else if (file.type === 'text/plain' || /\.txt$/i.test(file.name)) {
    text = await file.text();
  } else throw new Error('Choose PNG, JPG, WEBP, PDF or TXT.');
  if (!text.trim()) throw new Error('No readable text found.');
  if (text.length > maxDocumentCharacters)
    throw new Error('Use a document with at most 60,000 characters.');
  return fitChatAttachmentBatch([
    { id: crypto.randomUUID(), name, kind: 'text', text, isDocument: true },
    ...pages,
  ]);
}

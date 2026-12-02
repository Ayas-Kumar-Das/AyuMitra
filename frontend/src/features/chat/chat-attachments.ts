// Removes identifiers from report text while retaining clinical readings and dates.
export function redactAttachmentText(input: string) {
  return input
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu, '[redacted]')
    .replace(/\b(?:my name is|i am called)[ \t]+[^.\r\n]+/giu, '[redacted]')
    .replace(
      /\b(?:patient[ \t]*name|name)[ \t]*[:=][ \t]*[^\n\r]*?(?=[ \t]+\b(?:age|sex|gender|date|dob|medical record(?:[ \t]*(?:number|no|id))?|uhid|mrn|patient[ \t]*id|hemoglobin|haemoglobin|platelet|test|result)\b|[\r\n]|$)/giu,
      '[redacted]',
    )
    .replace(
      /\b(?:medical record(?:[ \t]*(?:number|no|id))?|uhid|mrn|patient[ \t]*id|lab[ \t]*id|hospital[ \t]*id|passport(?:[ \t]*(?:no|number))?|aadha?ar(?:[ \t]*(?:no|number))?)[ \t]*[:=#-]?[ \t]*[a-z0-9][a-z0-9/-]*/giu,
      '[redacted]',
    )
    .replace(
      /\b(?:phone|mobile|tel)[ \t]*[:=]?[ \t]*(?:\+91[ -]?)?\d[\d ()-]{8,16}\d/giu,
      '[redacted]',
    )
    .replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[redacted]')
    .replace(/(?<!\w)(?:\+91[ -]?)?\d{10}\b/g, '[redacted]')
    .replace(/\b[A-Z]\d{7}\b/g, '[redacted]')
    .replace(/\b(?:address|residential address)[ \t]*[:=][ \t]*[^\r\n]*/giu, '[redacted]')
    .replace(/\b(?:pin(?:[ \t]*code)?|postal code)[ \t]*[:=-]?[ \t]*\d{6}\b/giu, '[redacted]');
}

// Prepares whole PDFs and mixed photos locally before sending a bounded, transient upload.
// Both assistants share these limits; the backend separately checks consent and content.
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const maxChatAttachments = 29;
export const maxPhotoFiles = 12;
export const maxDocumentFiles = 5;
const maxDocumentCharacters = 60000;
const maxImageDimension = 1050;
const maxImageEncodedBytes = 260 * 1024;
const maxBatchBytes = 2800000;

export interface ChatAttachment {
  id: string;
  fileId?: string;
  fileKind?: 'photo' | 'document';
  name: string;
  originalName?: string;
  pageCount?: number;
  kind: 'text' | 'image';
  sourceType?: 'photo' | 'document';
  isDocument?: boolean;
  text?: string;
  mimeType?: string;
  data?: string;
  thumbnail?: string;
  /** Browser-only link to the original file for the viewer; never sent to a server. */
  previewUrl?: string;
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
  return new TextEncoder().encode(
    JSON.stringify(
      items.map((item) =>
        item.kind === 'text'
          ? { kind: item.kind, text: item.text }
          : {
              kind: item.kind,
              mimeType: item.mimeType,
              data: item.data,
              sourceType: item.sourceType,
              isDocument: item.isDocument,
            },
      ),
    ),
  ).length;
}

// Recompress a large mixed selection as a batch rather than asking the user to split files.
// Full document text is retained, and filenames/thumbnails never count as provider content.
export async function fitChatAttachmentBatch(items: ChatAttachment[]) {
  if (items.length > maxChatAttachments)
    throw new Error('Attach up to 12 images and 5 documents per turn.');
  if (encodedBatchBytes(items) <= maxBatchBytes) return items;
  const images = items.filter((item) => item.kind === 'image');
  const textBytes = encodedBatchBytes(items.filter((item) => item.kind === 'text'));
  const imageBudget = Math.min(
    maxImageEncodedBytes,
    Math.floor((maxBatchBytes - textBytes - 12000) / Math.max(1, images.length)),
  );
  if (!images.length || imageBudget < 12000)
    throw new Error(
      'This combined upload exceeds the safe request size. Remove a file and try again.',
    );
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
    fitted.push({
      ...item,
      mimeType: 'image/jpeg',
      data: await compressCanvas(canvas, imageBudget),
    });
  }
  if (encodedBatchBytes(fitted) > maxBatchBytes)
    throw new Error(
      'This combined upload is too large to send safely. Remove a file and try again.',
    );
  return fitted;
}

export async function readChatAttachment(file: File, renderLimit = 12): Promise<ChatAttachment[]> {
  const parts = await readAttachmentParts(file, renderLimit);
  // The first part stands for the whole file in the viewer.
  if (parts[0]) parts[0] = { ...parts[0], previewUrl: URL.createObjectURL(file) };
  return parts;
}

async function readAttachmentParts(file: File, renderLimit: number): Promise<ChatAttachment[]> {
  const fileId = crypto.randomUUID();
  if (file.size > 15 * 1024 * 1024) throw new Error('Choose a file smaller than 15 MB.');
  const originalName = file.name.slice(0, 100);
  const name = file.type.startsWith('image/')
    ? 'image-1.jpg'
    : /\.pdf$/i.test(file.name)
      ? 'document-1.pdf'
      : 'document-1.txt';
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
      id: crypto.randomUUID(),
      fileId,
      fileKind: suffix ? 'document' : 'photo',
      name: name + suffix,
      originalName,
      kind: 'image',
      sourceType: suffix ? 'document' : 'photo',
      isDocument: Boolean(suffix),
      mimeType: 'image/jpeg',
      data,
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
      const lowText: number[] = [];
      // Visit every page, retaining a fair text allowance for each rather than rejecting large
      // PDFs.
      const allowance = Math.max(1, Math.floor((maxDocumentCharacters - 1000) / pdf.numPages));
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        try {
          const content = await page.getTextContent();
          const raw = content.items
            .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
            .join('');
          if (raw.trim().length < 150) lowText.push(i);
          const label = '[Page ' + i + '] ';
          const available = Math.max(0, allowance - label.length - 1);
          pageTexts.push(label + redactAttachmentText(raw).slice(0, available));
        } finally {
          page.cleanup();
        }
      }
      text = pageTexts.join('\n').slice(0, maxDocumentCharacters);
      // Low-text pages need visual analysis most. Opening pages provide document context.
      const selected = [...new Set([...lowText, 1, 2, 3])]
        .filter((number) => number <= pdf.numPages)
        .slice(0, renderLimit);
      for (const number of selected) {
        const page = await pdf.getPage(number);
        try {
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(2, maxImageDimension / Math.max(base.width, base.height)),
          });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
          pages.push(
            await image(await compressCanvas(canvas), ' — page ' + number + ' of ' + pdf.numPages),
          );
        } finally {
          page.cleanup();
        }
      }
      return [
        {
          id: crypto.randomUUID(),
          fileId,
          fileKind: 'document',
          name,
          originalName,
          pageCount: pdf.numPages,
          kind: 'text',
          isDocument: true,
          text: text.slice(0, maxDocumentCharacters),
        },
        ...pages,
      ];
    } finally {
      await task.destroy();
    }
  } else if (file.type === 'text/plain' || /\.txt$/i.test(file.name)) {
    text = await file.text();
  } else throw new Error('Choose PNG, JPG, WEBP, PDF or TXT.');
  if (!text.trim()) throw new Error('No readable text found.');

  return fitChatAttachmentBatch([
    {
      id: crypto.randomUUID(),
      fileId,
      fileKind: 'document',
      name,
      originalName,
      kind: 'text',
      text: redactAttachmentText(text).slice(0, maxDocumentCharacters),
      isDocument: true,
    },
    ...pages,
  ]);
}

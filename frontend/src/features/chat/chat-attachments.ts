// Reads an allowed file from the browser and prepares it for chat. Both assistants share these
// local checks before the backend applies its own attachment rules.

import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
/** Reads files only in this tab. Extracted content is sent with one turn, never persisted. */
export interface ChatAttachment {
  id: string;
  name: string;
  kind: 'text' | 'image';
  text?: string;
  mimeType?: string;
  data?: string;
}
export async function readChatAttachment(file: File): Promise<ChatAttachment> {
  const id = crypto.randomUUID();
  const name = file.name.slice(0, 100);
  if (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    if (file.size > 512 * 1024) throw new Error('Choose an image smaller than 512 KB.');
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('Could not read the image.'));
      reader.readAsDataURL(file);
    });
    return { id, name, kind: 'image', mimeType: file.type, data };
  }
  if (file.size > 2 * 1024 * 1024)
    throw new Error('Choose a document smaller than 2 MB.');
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
          throw new Error(
            'This PDF has more than 8,000 characters. Use a shorter excerpt.',
          );
      }
    } finally {
      await task.destroy();
    }
  } else if (file.type === 'text/plain' || /\.txt$/i.test(file.name))
    text = await file.text();
  else throw new Error('Choose PNG, JPG, WEBP, PDF or TXT.');
  if (!text.trim())
    throw new Error('No readable text found. Scanned PDFs need a text version or image.');
  if (text.length > 8000)
    throw new Error('Use a document with at most 8,000 characters.');
  return { id, name, kind: 'text', text };
}

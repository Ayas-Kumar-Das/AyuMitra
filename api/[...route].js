// Vercel Node entry point. It never launches the loopback development server.
import { waitUntil } from '@vercel/functions';
import { createPreviewApi } from '../backend/src/preview/preview-api.js';

let preview;
export default async function handler(request, response) {
  const url = new URL(request.url, 'https://preview.invalid');
  if (['/api/[...route]', '/api/%5B...route%5D'].includes(url.pathname)) {
    const route = request.query?.ayuPath ?? url.searchParams.get('ayuPath');
    if (typeof route === 'string') {
      url.searchParams.delete('ayuPath');
      request.url =
        (route === 'health' ? '/health' : '/api/' + route) +
        (url.searchParams.size ? '?' + url.searchParams : '');
    }
  }
  preview ??= createPreviewApi({ background: waitUntil });
  return preview.handle(request, response);
}

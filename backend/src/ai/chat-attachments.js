import { redactAttachmentText } from './attachment-redaction.js';
// Checks that a file attached to a chat has an allowed type and size. The chat routes use
// these checks to decide which attachments AyuTann and AyuMann can receive.

/** Bounded transient attachments; nothing here writes files, objects or database rows. */
import { z } from 'zod';
import { ApiError } from '../routes/api-error.js';
import { requireHostedInput } from './hosted-input-policy.js';
export const attachmentsSchema = z
  .array(
    z.discriminatedUnion('kind', [
      z
        .object({ kind: z.literal('text'), text: z.string().trim().min(1).max(60000) })
        .strict(),
      z
        .object({
          kind: z.literal('image'),
          mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
          sourceType: z.enum(['photo', 'document']).optional(),
          isDocument: z.boolean().optional(),
          data: z
            .string()
            .min(4)
            .max(354988)
            .regex(/^[A-Za-z0-9+/]*={0,2}$/),
        })
        .strict(),
    ]),
  )
  .max(29)
  .default([]);
export function validateAttachments(
  input,
  module,
  externalConsent,
  { hosted = true } = {},
) {
  const parsed = attachmentsSchema.safeParse(input);
  if (!parsed.success)
    throw new ApiError(
      400,
      'invalid_attachment',
      'Use up to 12 photos, 12 rendered PDF pages and 5 documents, at most 260 KB per image and 60,000 extracted characters per document.',
    );
  const textCount = parsed.data.filter(item => item.kind === 'text').length;
  const documentImages = parsed.data.filter(item => item.kind === 'image' && (item.isDocument || item.sourceType === 'document')).length;
  const photos = parsed.data.filter(item => item.kind === 'image').length - documentImages;
  if (textCount > 5 || documentImages > 12 || photos > 12)
    throw new ApiError(400, 'invalid_attachment', 'Use up to 12 photos, 5 PDFs and 12 rendered PDF pages.');
  if (parsed.data.length && !externalConsent)
    throw new ApiError(
      403,
      'consent_required',
      'Allow external processing before sending attachments.',
    );
  // Count encoded JSON bytes, including base64 expansion, not just image bytes.
  // Leave room for history and profile context inside the existing 3.2 MB request limit.
  if (Buffer.byteLength(JSON.stringify(parsed.data)) > 2900000)
    throw new ApiError(
      413,
      'attachment_limit',
      'The combined upload is too large. Use a smaller image batch.',
    );
  for (const item of parsed.data) {
    if (item.kind === 'text') {
      item.text = redactAttachmentText(item.text);
      if (hosted)
        item.text = requireHostedInput(module, item.text, { maxLength: 60000, isAttachment: true }).text;
      continue;
    }
    const bytes = Buffer.from(item.data, 'base64');
    const png = bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
      jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
      webp =
        bytes.toString('ascii', 0, 4) === 'RIFF' &&
        bytes.toString('ascii', 8, 12) === 'WEBP';
    if (
      bytes.length > 260 * 1024 ||
      !(item.mimeType === 'image/png'
        ? png
        : item.mimeType === 'image/jpeg'
          ? jpeg
          : webp)
    )
      throw new ApiError(400, 'invalid_attachment', 'The image type or size is invalid.');
  }
  return parsed.data;
}

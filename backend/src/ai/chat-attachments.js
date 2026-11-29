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
        .object({ kind: z.literal('text'), text: z.string().trim().min(1).max(8000) })
        .strict(),
      z
        .object({
          kind: z.literal('image'),
          mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
          sourceType: z.enum(['photo', 'document']).optional(),
          data: z
            .string()
            .min(4)
            .max(2097152)
            .regex(/^[A-Za-z0-9+/]*={0,2}$/),
        })
        .strict(),
    ]),
  )
  .max(2)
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
      'Use up to two supported attachments, at most 1.5 MB per image and 8,000 extracted characters per document.',
    );
  if (parsed.data.length && !externalConsent)
    throw new ApiError(
      403,
      'consent_required',
      'Allow external processing before sending attachments.',
    );
  for (const item of parsed.data) {
    if (item.kind === 'text') {
      if (hosted)
        requireHostedInput(module, item.text, { maxLength: 8000, isAttachment: true });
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
      bytes.length > 1.5 * 1024 * 1024 ||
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

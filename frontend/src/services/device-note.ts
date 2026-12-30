// Makes a short code from the kind of device in use, so the free guest messages do not start again
// after clearing the browser. The details themselves never leave the browser, only the code does.

type Hints = {
  deviceMemory?: number;
  userAgentData?: { getHighEntropyValues(names: string[]): Promise<{ model?: string }> };
};
let note: Promise<string> | undefined;

async function make() {
  const device = navigator as Navigator & Hints;
  const hints = await device.userAgentData?.getHighEntropyValues(['model']).catch(() => null);
  const details = [
    hints?.model,
    navigator.platform,
    ...[screen.width, screen.height].sort((a, b) => a - b),
    navigator.maxTouchPoints,
    navigator.hardwareConcurrency,
    device.deviceMemory,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    navigator.language,
  ];
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(details.join('|')));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
/** The code for this device, or an empty text when the browser cannot make one. */
export const deviceNote = () => (note ??= make().catch(() => ''));

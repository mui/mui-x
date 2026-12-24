/**
 * Returns a random UUID. The server can use it to recognize what it already saved, so two users
 * must never get the same one. `crypto.randomUUID` does not exist on pages served over HTTP.
 */
export function generateUniqueId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // The version and the variant of a random UUID.
  bytes[6] = 0x40 + (bytes[6] % 0x10);
  bytes[8] = 0x80 + (bytes[8] % 0x40);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

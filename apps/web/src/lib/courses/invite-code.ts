/**
 * Generates a memorable, easy-to-remember invite code incorporating the course code
 * (e.g. "COMP204-K7M9") so shareable links (/join/COMP204-K7M9) are clear and human-friendly.
 */
export function generateMemorableJoinCode(courseCode: string): string {
  const prefix =
    courseCode
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8) || 'PEARS';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${prefix}-${suffix}`;
}

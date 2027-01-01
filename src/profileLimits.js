export const FULL_NAME_MIN = 2;
export const FULL_NAME_MAX = 30;

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

export function normalizeUsername(raw = '') {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, USERNAME_MAX);
}

export function sanitizeFullName(raw = '') {
  return raw.replace(/\s+/g, ' ').slice(0, FULL_NAME_MAX);
}

export function validateProfileFields({ name, username }) {
  const cleanName = sanitizeFullName(name).trim();
  const cleanUsername = normalizeUsername(username);

  if (cleanName.length < FULL_NAME_MIN) {
    return `Full name must be at least ${FULL_NAME_MIN} characters.`;
  }
  if (cleanName.length > FULL_NAME_MAX) {
    return `Full name cannot exceed ${FULL_NAME_MAX} characters.`;
  }
  if (cleanUsername.length < USERNAME_MIN) {
    return `Username must be at least ${USERNAME_MIN} characters (a-z, 0-9, ., _).`;
  }
  if (cleanUsername.length > USERNAME_MAX) {
    return `Username cannot exceed ${USERNAME_MAX} characters.`;
  }
  return '';
}

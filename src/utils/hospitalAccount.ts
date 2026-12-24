export const HOSPITAL_ACCOUNT_DOMAIN = '@hospitals.gov.bh';
export const MIN_PASSWORD_LENGTH = 6;
export const DEFAULT_STAFF_PASSWORD = '123456';
export const DEFAULT_ADMIN_PASSWORD = 'admin123';

export function isValidAccountPassword(password: string): boolean {
  return password.trim().length >= MIN_PASSWORD_LENGTH;
}

/**
 * Derives a clean lowercase account local-part (e.g., "aqeela.jassim") from a full display name.
 */
export function deriveHospitalLocalPart(displayName: string, fallback = 'staff'): string {
  const cleaned = displayName
    .trim()
    .replace(/^(RN|Dr\.?|Sr\.?|Mr\.?|Ms\.?|Mrs\.?)\s+/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s_-]+/g, '')
    .replace(/\s+/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '');
  return cleaned || fallback;
}

/**
 * Checks whether an account name ends with @hospitals.gov.bh and has a valid non-empty local part.
 */
export function isHospitalAccountEmail(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed.endsWith(HOSPITAL_ACCOUNT_DOMAIN)) return false;
  const local = trimmed.slice(0, -HOSPITAL_ACCOUNT_DOMAIN.length);
  return local.length > 0 && !local.includes('@') && !/\s/.test(local);
}

/**
 * Normalizes any raw account name / username / email into a valid lowercase
 * `<local>@hospitals.gov.bh` account name.
 */
export function ensureHospitalAccountEmail(raw: string, fallbackPrefix = 'user'): string {
  const trimmed = raw.trim().toLowerCase();
  const baseSource = trimmed.includes('@') ? trimmed.split('@')[0] : trimmed;
  const local = baseSource
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '');
  return `${local || deriveHospitalLocalPart(fallbackPrefix, 'user')}${HOSPITAL_ACCOUNT_DOMAIN}`;
}

/**
 * Extracts the editable prefix before @hospitals.gov.bh for domain-locked input fields.
 */
export function extractHospitalLocalPart(accountName: string): string {
  const trimmed = accountName.trim().toLowerCase();
  if (trimmed.endsWith(HOSPITAL_ACCOUNT_DOMAIN)) {
    return trimmed.slice(0, -HOSPITAL_ACCOUNT_DOMAIN.length);
  }
  return trimmed.includes('@') ? trimmed.split('@')[0] : trimmed;
}

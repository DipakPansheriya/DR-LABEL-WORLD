export const SIGNATURE_IMAGE_PATH = 'assets/images/dummy-signature.png';

function toTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val.toDate === 'function') return val.toDate().getTime();
  if (val.seconds) return val.seconds * 1000;
  const d = new Date(val);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

/**
 * Sorts firms deterministically so the primary/first firm is always index 0.
 * Rank 0: explicitly marked isPrimary === true
 * Rank 1: legacy firms without isPrimary flag (existing single-firm records)
 * Rank 2: secondary firms explicitly added with isPrimary === false
 */
export function sortFirms(firms: any[]): any[] {
  if (!Array.isArray(firms)) return [];
  return [...firms].sort((a, b) => {
    const rank = (f: any) =>
      f?.isPrimary === true ? 0 : f?.isPrimary === false ? 2 : 1;
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return toTimestampMs(a?.createdAt) - toTimestampMs(b?.createdAt);
  });
}

/**
 * Returns true only for the First (primary) firm; returns false for 2nd, 3rd, and all other firms.
 */
export function isPrimaryFirm(firm: any, firms: any[]): boolean {
  if (!Array.isArray(firms) || firms.length === 0) return true;
  const sorted = sortFirms(firms);
  const firstFirm = sorted[0];
  if (!firm || !firm.id) return true;
  return firm.id === firstFirm?.id;
}

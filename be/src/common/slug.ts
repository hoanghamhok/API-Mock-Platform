/** "Thời tiết Đà Nẵng" becomes "thoi-tiet-da-nang". */
export function toSlug(source: string) {
  return source
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

/** Adds -2, -3 and so on until the slug is free. */
export async function findFreeSlug(
  source: string,
  fallback: string,
  isTaken: (slug: string) => Promise<boolean>,
) {
  const base = toSlug(source) || fallback;
  let slug = base;
  for (let suffix = 2; await isTaken(slug); suffix += 1) {
    slug = `${base}-${suffix}`;
  }
  return slug;
}

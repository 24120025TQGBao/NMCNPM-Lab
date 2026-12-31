const CATEGORY_GROUPS = new Set(['LOAI_MON', 'LOAI', 'CATEGORY', 'TYPE']);
const FLAVOR_GROUPS = new Set(['KHAU_VI', 'KHAUVI', 'FLAVOR', 'TASTE']);

export function normalizeTaxonomyText(value) {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toUpperCase()
    .replace(/\s+/g, '_');
}

export function normalizeAttributeGroup(rawGroup) {
  const code = normalizeTaxonomyText(rawGroup);
  if (CATEGORY_GROUPS.has(code)) return 'CATEGORY';
  if (FLAVOR_GROUPS.has(code)) return 'FLAVOR';
  return null;
}

export function mapDishAttributeRow(row) {
  if (!row || typeof row !== 'object') return null;
  const id = Number(row.ma_tt);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const group = normalizeAttributeGroup(row.nhom_tt);
  if (!group) return null;
  const name = typeof row.gia_tri === 'string' ? row.gia_tri.trim() : '';
  if (!name) return null;
  return { id, group, name };
}

export function sortDishAttributes(attributes) {
  const groupOrder = { CATEGORY: 0, FLAVOR: 1 };
  return [...attributes].sort(
    (a, b) =>
      (groupOrder[a.group] ?? 9) - (groupOrder[b.group] ?? 9) ||
      a.name.localeCompare(b.name, 'vi') ||
      a.id - b.id
  );
}

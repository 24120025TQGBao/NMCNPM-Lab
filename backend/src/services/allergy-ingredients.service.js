export async function getUnknownAllergyIngredients(client, ids) {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return new Map();
  const { data, error } = await client.from('nguyen_lieu')
    .select('ma_nl, ten_nl')
    .in('ma_nl', uniqueIds);
  if (error) throw error;
  const names = new Map((data ?? []).map(row => [Number(row.ma_nl), row.ten_nl]));
  if (uniqueIds.some(id => typeof names.get(id) !== 'string')) {
    throw new Error('Missing allergy ingredient name');
  }
  return names;
}

export function describeUnknownAllergyIngredients(ids, names) {
  return ids.map(id => ({ id, name: names.get(id) }));
}


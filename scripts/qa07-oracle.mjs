// Independent expected values from reviewed fixture ingredients; never derive expected from match response.
export function calculateExpected({ ingredients, selectedIds, pantryIds = [], pantry = false }) {
  if (!Array.isArray(ingredients) || !ingredients.length) throw Error('Reviewed recipe ingredients required')
  if (!Array.isArray(selectedIds) || !selectedIds.length) throw Error('At least one selected ingredient required')
  const ids = ingredients.map(x => x.id)
  if (new Set(ids).size !== ids.length) throw Error('Canonical ingredient IDs must be unique')
  for (const x of ingredients) if (!Number.isSafeInteger(x.id) || x.id <= 0 || !['PRIMARY', 'SECONDARY'].includes(x.role)) throw Error('Explicit canonical ID and role required')
  for (const id of [...selectedIds, ...pantryIds]) if (!Number.isSafeInteger(id) || id <= 0) throw Error('Positive canonical ID required')
  const available = new Set([...selectedIds, ...(pantry ? pantryIds : [])])
  const weight = x => x.role === 'PRIMARY' ? 2 : 1
  const totalWeight = ingredients.reduce((n,x) => n + weight(x), 0)
  const have = ingredients.filter(x => available.has(x.id))
  const missingIds = ingredients.filter(x => !available.has(x.id)).map(x => x.id).sort((a,b) => a-b)
  return { totalWeight, haveWeight: have.reduce((n,x) => n+weight(x),0), matchRatio: have.reduce((n,x) => n+weight(x),0)/totalWeight, haveCount: have.length, totalCount: ids.length, missingIds }
}

export function compareActual(expected, actual) {
  const errors=[]
  if (!actual) return ['Dish absent: check Q4, visibility, allergy and fixture prerequisites']
  if (Math.abs(actual.match_ratio - expected.matchRatio) > 0.00011 || !Number.isFinite(actual.match_ratio)) errors.push('weighted ratio mismatch')
  if (actual.have_count !== expected.haveCount) errors.push('have_count mismatch')
  if (actual.total_count !== expected.totalCount) errors.push('total_count mismatch')
  const got = (actual.missing ?? []).map(x=>x.id).sort((a,b)=>a-b)
  if (JSON.stringify(got)!==JSON.stringify(expected.missingIds)) errors.push('canonical missing IDs mismatch')
  return errors
}

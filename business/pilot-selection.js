// The pilot and the public directory can have different row IDs. Never guess
// at a category or drop custom fields when switching a filled form.
export function pilotSelection(directory, group, category) {
  if (!group) return {groupId:'', categoryId:''}
  const sameGroup = directory.groups.filter(g => g.name === group.name)
  if (sameGroup.length !== 1) return null
  const [target] = sameGroup
  const fields = target.fields || []
  if ((group.fields || []).some(key => !fields.includes(key))) return null
  if (!category) return {groupId:target.id, categoryId:''}
  const matches = directory.categories.filter(c => c.group_id === target.id && c.name === category.name)
  if (matches.length !== 1) return null
  return {groupId:target.id, categoryId:matches[0].id}
}

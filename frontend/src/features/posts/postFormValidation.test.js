import { describe, expect, it } from 'vitest'
import { parseQuantity, toPostInput, validateIngredientList, validatePostForm } from './postFormValidation'

const valid = () => ({
  dishId: 3, title: 'Phở bò', content: '',
  ingredients: [{ name: 'Xương bò', quantity: '1,5', unit: 'kg', toTaste: false, role: 'PRIMARY' }],
  steps: [{ content: 'Ninh xương' }],
})

describe('validatePostForm', () => {
  it('accepts a valid form', () => {
    expect(validatePostForm(valid())).toEqual({})
  })
  it('requires an explicit primary on the ingredient list', () => {
    const f = valid()
    f.ingredients[0].role = 'SECONDARY'
    expect(validateIngredientList(f.ingredients)).toBe('Chọn ít nhất một nguyên liệu chính.')
    expect(validateIngredientList([{ role: 'SECONDARY' }, { role: 'PRIMARY' }])).toBe('')
    expect(validatePostForm(f)).toEqual({ ingredients: 'Chọn ít nhất một nguyên liệu chính.' })
  })
  it('reports errors keyed by API field names', () => {
    const f = valid()
    f.dishId = null
    f.title = 'ab'
    f.ingredients = [{ name: ' ', quantity: '0', unit: 'x'.repeat(31), toTaste: false, role: 'PRIMARY' }]
    f.steps = [{ content: '   ' }]
    expect(Object.keys(validatePostForm(f)).sort()).toEqual([
      'dish_id', 'ingredients[0].name', 'ingredients[0].quantity', 'ingredients[0].unit', 'steps[0].content', 'title',
    ])
  })
  it('does not require quantity when "Tùy khẩu vị" is chosen', () => {
    const f = valid()
    f.ingredients = [{ name: 'Muối', quantity: '', unit: '', toTaste: true, role: 'PRIMARY' }]
    expect(validatePostForm(f)).toEqual({})
  })
  it('requires at least one ingredient and one step', () => {
    const f = { ...valid(), ingredients: [], steps: [] }
    expect(validatePostForm(f)).toMatchObject({ ingredients: expect.any(String), steps: expect.any(String) })
  })
  it('rejects non-numeric and negative quantities', () => {
    for (const q of ['abc', '-1', '', 'Infinity']) {
      const f = valid()
      f.ingredients[0].quantity = q
      expect(validatePostForm(f)).toHaveProperty('ingredients[0].quantity')
    }
  })
})

describe('parseQuantity / toPostInput', () => {
  it('parses decimal comma', () => expect(parseQuantity('1,5')).toBe(1.5))
  it('builds service input, omitting empty content and nulling to-taste quantity', () => {
    const f = valid()
    f.ingredients.push({ name: ' Muối ', quantity: '5', unit: '', toTaste: true, role: 'SECONDARY' })
    expect(toPostInput(f)).toEqual({
      dishId: 3, title: 'Phở bò',
      ingredients: [
        { name: 'Xương bò', quantity: 1.5, unit: 'kg', toTaste: false, role: 'PRIMARY' },
        { name: 'Muối', quantity: null, unit: null, toTaste: true, role: 'SECONDARY' },
      ],
      steps: [{ content: 'Ninh xương' }],
    })
  })
})

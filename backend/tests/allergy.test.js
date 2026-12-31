import { describe, expect, it, vi } from 'vitest';

import {
  parseAllergyGroupIds
} from '../src/utils/allergy.js';

import {
  validateAllergyGroups
} from '../src/services/allergy.service.js';

describe('parseAllergyGroupIds', () => {
  it('returns empty array when omitted', () => {
    expect(parseAllergyGroupIds(undefined)).toEqual([]);
  });

  it('parses one group', () => {
    expect(parseAllergyGroupIds('2')).toEqual([2]);
  });

  it('parses multiple groups', () => {
    expect(parseAllergyGroupIds('1,2,5')).toEqual([1, 2, 5]);
  });

  it.each([
    '',
    'abc',
    '0',
    '-1',
    '1.5',
    '2,,5',
    '2,2',
    '2, 5',
    ['1', '2'],
    '9007199254740992'
  ])('rejects invalid input %j', value => {
    expect(() => parseAllergyGroupIds(value)).toThrow();
  });

  it('rejects more than 1000 groups', () => {
    const value = Array.from(
      { length: 1001 },
      (_, i) => i + 1
    ).join(',');

    expect(() => parseAllergyGroupIds(value)).toThrow();
  });
});

describe('validateAllergyGroups', () => {
  it('skips when no group is provided', async () => {
    const client = {
      rpc: vi.fn()
    };

    await validateAllergyGroups(client, []);

    expect(client.rpc).not.toHaveBeenCalled();
  });

  it('validates existing groups', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: [{
          excluded: false,
          unknown_ingredient_ids: []
        }],
        error: null
      })
    };

    await validateAllergyGroups(client, [2]);

    expect(client.rpc).toHaveBeenCalledWith(
      'recipe_allergy_assessment',
      {
        p_recipe_id: null,
        p_group_ids: [2]
      }
    );
  });

  it('rejects unknown groups', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: {
          code: '22023'
        }
      })
    };

    await expect(
      validateAllergyGroups(client, [999999])
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR'
    });
  });

  it('does not ignore database errors', async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: {
          code: '42501'
        }
      })
    };

    await expect(
      validateAllergyGroups(client, [2])
    ).rejects.toMatchObject({
      code: '42501'
    });
  });
});
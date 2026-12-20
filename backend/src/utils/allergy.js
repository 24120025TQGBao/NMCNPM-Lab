import {
  getAnonClient,
  createUserClient,
  getServiceRoleClient
} from '../lib/supabase.js';

import {
  getCurrentProfile
} from '../services/me.service.js';

export function parseAllergyGroupIds(raw) {
  if (raw === undefined) {
    return [];
  }

  if (typeof raw !== 'string' || raw === '') {
    throw new Error(
      'allergy_group_ids phải là danh sách ID nhóm dị ứng'
    );
  }

  const parts = raw.split(',');

  if (parts.length > 1000) {
    throw new Error(
      'Tối đa 1000 nhóm dị ứng'
    );
  }

  if (parts.some(id => !/^[1-9][0-9]*$/.test(id))) {
    throw new Error(
      'ID nhóm dị ứng phải là số nguyên dương'
    );
  }

  const ids = parts.map(Number);

  if (ids.some(id => !Number.isSafeInteger(id))) {
    throw new Error(
      'ID nhóm dị ứng không hợp lệ'
    );
  }

  if (new Set(ids).size !== ids.length) {
    throw new Error(
      'ID nhóm dị ứng không được trùng'
    );
  }

  return ids;
}

export async function getAllergyClient(req) {
  if (req.auth?.accessToken) {

    await getCurrentProfile(
      getServiceRoleClient(),
      req.auth.userId
    );

    return createUserClient(
      req.auth.accessToken
    );
  }

  return getAnonClient();
}
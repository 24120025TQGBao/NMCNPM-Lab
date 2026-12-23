import { createUserClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { hasPrimaryIngredient, primaryIngredientRequiredError } from '../utils/primaryIngredient.js';
import { parseDraftBody, parseDraftForPublish } from '../schemas/drafts.schema.js';
import { RPC_ERRORS } from './posts.service.js';
import { getCurrentProfile } from './me.service.js';

// Nháp của người khác, nháp đã xóa hoặc đã đăng và bài không phải nháp đều trả 404.
const draftNotFound = () => new AppError(404, 'NOT_FOUND', 'Không tìm thấy bản nháp');

const DRAFT_RPC_ERRORS = { ...RPC_ERRORS, ERR_DRAFT_NOT_FOUND: draftNotFound };

// Kiểm tra hồ sơ như các route ghi khác, rồi gọi RPC bằng token của người dùng (RLS áp dụng).
async function callDraftRpc({ userId, accessToken }, rpc, params, operation) {
  const client = createUserClient(accessToken);
  await getCurrentProfile(client, userId);
  const { data, error } = await client.rpc(rpc, params);
  if (error) {
    const key = Object.keys(DRAFT_RPC_ERRORS).find(k => error.message?.includes(k));
    if (key) throw DRAFT_RPC_ERRORS[key]();
    console.error(`[DRAFTS SERVICE ERROR - ${operation}]`, error.code);
    throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi xử lý bản nháp');
  }
  return data;
}

export async function createDraft(auth, body) {
  const data = parseDraftBody(body);
  return callDraftRpc(auth, 'create_recipe_draft', { p_data: data }, 'createDraft');
}

export async function listDrafts(auth, { page = 1, limit = 20 }) {
  const result = await callDraftRpc(auth, 'list_recipe_drafts', { p_page: page, p_limit: limit }, 'listDrafts');
  return { data: result?.data ?? [], meta: { page, limit, total: Number(result?.total ?? 0) } };
}

export async function getDraft(auth, id) {
  const draft = await callDraftRpc(auth, 'get_recipe_draft', { p_id: id }, 'getDraft');
  if (!draft) throw draftNotFound();
  return draft;
}

export async function updateDraft(auth, id, body) {
  const data = parseDraftBody(body);
  return callDraftRpc(auth, 'update_recipe_draft', { p_id: id, p_data: data }, 'updateDraft');
}

export async function deleteDraft(auth, id) {
  await callDraftRpc(auth, 'delete_recipe_draft', { p_id: id }, 'deleteDraft');
}

// Đọc nháp để trả lỗi 400 có chi tiết từng trường theo đúng schema của POST /api/posts. Bước ghi
// nằm trong RPC, nơi kiểm tra lại dữ liệu đã khóa nên nháp đổi giữa hai bước vẫn không lọt qua.
export async function publishDraft(auth, id) {
  const draft = await getDraft(auth, id);
  const input = parseDraftForPublish(draft.data);
  if (!hasPrimaryIngredient(input.ingredients)) throw primaryIngredientRequiredError();
  return callDraftRpc(auth, 'publish_recipe_draft', { p_id: id }, 'publishDraft');
}

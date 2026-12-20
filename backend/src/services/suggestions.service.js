import { AppError } from '../utils/AppError.js';
import { slugToTagCode, tagCodeToSlug } from '../utils/tagCodes.js';
import { getEligibleDishes } from './allergy.service.js';

const INTERNAL_MESSAGE = 'Đã xảy ra lỗi hệ thống khi gợi ý món';

function internalError(context, error) {
  console.error(`[SUGGESTIONS SERVICE ERROR] ${context}`, error);
  return new AppError(500, 'INTERNAL_ERROR', INTERNAL_MESSAGE);
}

async function query(context, builder) {
  const { data, error } = await builder;

  if (error) {
    throw internalError(context, error);
  }

  if (!Array.isArray(data)) {
    throw internalError(
      context,
      new Error('Supabase returned a non-array result')
    );
  }

  return data;
}

// Q16: Món đủ điều kiện gợi ý phải có ảnh và mô tả không rỗng.
function hasText(value) {
  return typeof value === 'string' && /\S/.test(value);
}

function shuffle(items, random) {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

/**
 * Gợi ý món (BE08) và lọc dị ứng.
 *
 * - Chỉ món ACTIVE có ảnh và mô tả không rỗng.
 * - Lọc AND theo tất cả tag được chọn.
 * - Loại các ID trong exclude.
 * - Lọc theo vùng miền.
 * - Lọc dị ứng trước random và limit.
 * - Không nới điều kiện khi hết món phù hợp.
 * - Trả cảnh báo nguyên liệu chưa rõ dị ứng.
 * - flavor luôn null theo contract hiện tại.
 * - Không lọc dị ứng: lấy thời gian nhỏ nhất
 *   trong các công thức ACTIVE.
 * - Có đánh giá dị ứng: lấy thời gian của
 *   công thức được RPC lựa chọn.
 */

export function createSuggestionsService(
  client,
  { random = Math.random } = {}
) {

  async function findDishIdsWithAllTags(codes) {
    const slugs = codes.map(tagCodeToSlug);

    const tags = await query(
      'tag',
      client
        .from('tag')
        .select('ma_tag, slug')
        .in('slug', slugs)
    );

    const tagIds = [
      ...new Set(tags.map(row => row.ma_tag))
    ];

    if (tagIds.length < slugs.length) {
      return new Set();
    }

    const links = await query(
      'mon_an_tag',
      client
        .from('mon_an_tag')
        .select('ma_mon, ma_tag')
        .in('ma_tag', tagIds)
    );

    const tagsByDish = new Map();

    for (const {
      ma_mon: dishId,
      ma_tag: tagId
    } of links) {

      if (!tagsByDish.has(dishId)) {
        tagsByDish.set(dishId, new Set());
      }

      tagsByDish.get(dishId).add(tagId);
    }

    return new Set(
      [...tagsByDish]
        .filter(([, set]) => set.size === tagIds.length)
        .map(([dishId]) => dishId)
    );
  }

  async function loadTagCodes(dishIds) {
    const links = await query(
      'mon_an_tag',
      client
        .from('mon_an_tag')
        .select('ma_mon, ma_tag')
        .in('ma_mon', dishIds)
    );

    const tagIds = [
      ...new Set(links.map(row => row.ma_tag))
    ];

    const codeById = new Map();

    if (tagIds.length > 0) {
      const tags = await query(
        'tag',
        client
          .from('tag')
          .select('ma_tag, slug')
          .in('ma_tag', tagIds)
      );

      for (const row of tags) {
        codeById.set(
          row.ma_tag,
          slugToTagCode(row.slug)
        );
      }
    }

    const codesByDish = new Map(
      dishIds.map(id => [id, []])
    );

    for (const {
      ma_mon: dishId,
      ma_tag: tagId
    } of links) {

      const code = codeById.get(tagId);

      if (code !== undefined) {
        codesByDish.get(dishId)?.push(code);
      }
    }

    for (const codes of codesByDish.values()) {
      codes.sort();
    }

    return codesByDish;
  }

  // Lấy thời gian nhỏ nhất của các công thức ACTIVE.
  async function loadCookTimes(dishIds) {
    const recipes = await query(
      'cong_thuc',
      client
        .from('cong_thuc')
        .select('ma_mon, thoi_gian_phut')
        .eq('trang_thai', 'ACTIVE')
        .in('ma_mon', dishIds)
    );

    const minByDish = new Map();

    for (const {
      ma_mon: dishId,
      thoi_gian_phut: minutes
    } of recipes) {

      if (!Number.isInteger(minutes)) {
        continue;
      }

      const current = minByDish.get(dishId);

      if (current === undefined || minutes < current) {
        minByDish.set(dishId, minutes);
      }
    }

    return minByDish;
  }

  // Lấy thời gian của đúng công thức được chọn
  // sau khi lọc dị ứng.
  async function loadSelectedRecipeTimes(recipeIds) {
    const ids = [
      ...new Set(
        recipeIds.filter(id => id !== null)
      )
    ];

    const times = new Map();

    if (ids.length === 0) {
      return times;
    }

    const recipes = await query(
      'selected recipes',
      client
        .from('cong_thuc')
        .select('ma_ct, thoi_gian_phut')
        .eq('trang_thai', 'ACTIVE')
        .in('ma_ct', ids)
    );

    for (const recipe of recipes) {
      times.set(
        Number(recipe.ma_ct),
        Number.isInteger(recipe.thoi_gian_phut)
          ? recipe.thoi_gian_phut
          : null
      );
    }

    return times;
  }

  // Đếm số thuộc tính sở thích khớp của từng món (chỉ dùng cho thành viên đã đăng nhập).
  async function loadPreferenceMatchCounts(dishIds, userId) {
    const prefRows = await query(
      'so_thich_nguoi_dung',
      client
        .from('so_thich_nguoi_dung')
        .select('ma_tt')
        .eq('ma_nd', userId)
    );

    const prefIds = [
      ...new Set(
        prefRows
          .map(row => Number(row.ma_tt))
          .filter(id => Number.isSafeInteger(id) && id > 0)
      )
    ];

    if (prefIds.length === 0) {
      return new Map();
    }

    const links = await query(
      'mon_an_thuoc_tinh',
      client
        .from('mon_an_thuoc_tinh')
        .select('ma_mon, ma_tt')
        .in('ma_mon', dishIds)
        .in('ma_tt', prefIds)
    );

    const matchedByDish = new Map();

    for (const row of links) {
      const dishId = Number(row.ma_mon);
      const attrId = Number(row.ma_tt);
      if (!matchedByDish.has(dishId)) {
        matchedByDish.set(dishId, new Set());
      }
      matchedByDish.get(dishId).add(attrId);
    }

    const counts = new Map();
    for (const [dishId, attrSet] of matchedByDish) {
      counts.set(dishId, attrSet.size);
    }

    return counts;
  }

  function orderEligibleDishes(eligible, preferenceScores, useRandom) {
    if (preferenceScores.size === 0) {
      return useRandom
        ? shuffle(eligible, random)
        : [...eligible].sort((a, b) => a.ma_mon - b.ma_mon);
    }

    if (useRandom) {
      // Gom món theo số thuộc tính khớp giảm dần và xáo trộn trong từng nhóm.
      const tiers = new Map();
      for (const dish of eligible) {
        const score = preferenceScores.get(Number(dish.ma_mon)) ?? 0;
        if (!tiers.has(score)) {
          tiers.set(score, []);
        }
        tiers.get(score).push(dish);
      }

      const sortedScores = [...tiers.keys()].sort((a, b) => b - a);
      return sortedScores.flatMap(score => shuffle(tiers.get(score), random));
    }

    return [...eligible].sort((a, b) => {
      const scoreDiff =
        (preferenceScores.get(Number(b.ma_mon)) ?? 0) -
        (preferenceScores.get(Number(a.ma_mon)) ?? 0);
      return scoreDiff !== 0 ? scoreDiff : a.ma_mon - b.ma_mon;
    });
  }

  return {

    async getSuggestions({
      exclude,
      the,
      random: useRandom,
      limit,
      vung_mien: region,
      allergy_group_ids = [],
      filterAllergies = false,
      userId = null,
      prioritizePreferences = false
    }) {

      // 1. Lọc món theo tất cả tag được chọn.
      let allowedByTags = null;

      if (the.length > 0) {
        allowedByTags = await findDishIdsWithAllTags(the);

        if (allowedByTags.size === 0) {
          return [];
        }
      }

      // 2. Lấy danh sách món ACTIVE.
      let dishesQuery = client
        .from('mon_an')
        .select(
          'ma_mon, ten_mon, mo_ta_ngan, hinh_anh, vung_mien'
        )
        .eq('trang_thai', 'ACTIVE');

      // 3. Lọc theo vùng miền.
      if (region) {
        dishesQuery = dishesQuery.eq(
          'vung_mien',
          region
        );
      }

      // 4. Chỉ giữ món thỏa tất cả tag.
      if (allowedByTags) {
        dishesQuery = dishesQuery.in(
          'ma_mon',
          [...allowedByTags]
        );
      }

      // 5. Loại món trong exclude hoặc thiếu ảnh, mô tả.
      const excluded = new Set(exclude);

      const candidates = (
        await query('mon_an', dishesQuery)
      ).filter(dish =>
        hasText(dish.hinh_anh) &&
        hasText(dish.mo_ta_ngan) &&
        !excluded.has(dish.ma_mon)
      );

      if (candidates.length === 0) {
        return [];
      }

      // 6. Lọc dị ứng.
      let eligible = candidates;
      let assessments = new Map();

      if (filterAllergies) {
        assessments = await getEligibleDishes(
          client,
          allergy_group_ids
        );

        eligible = candidates.filter(dish =>
          assessments.has(Number(dish.ma_mon))
        );
      }

      // Không nới điều kiện nếu hết món phù hợp.
      if (eligible.length === 0) {
        return [];
      }

      // 7. Ưu tiên theo sở thích đã lưu (chỉ khi đã đăng nhập), rồi random hoặc sắp xếp theo ID.
      let preferenceScores = new Map();

      if (prioritizePreferences && userId) {
        preferenceScores = await loadPreferenceMatchCounts(
          eligible.map(dish => dish.ma_mon),
          userId
        );
      }

      const ordered = orderEligibleDishes(
        eligible,
        preferenceScores,
        useRandom
      );

      // 8. Giới hạn số lượng món trả về.
      const picked = ordered.slice(0, limit);

      const pickedIds = picked.map(
        dish => dish.ma_mon
      );

      // 9. Lấy thông tin tag và thời gian chế biến.
      const [codesByDish, cookTimes] = await Promise.all([
        loadTagCodes(pickedIds),

        filterAllergies
          ? loadSelectedRecipeTimes(
              picked.map(dish =>
                assessments.get(
                  Number(dish.ma_mon)
                ).recipe_id
              )
            )
          : loadCookTimes(pickedIds)
      ]);

      // 10. Chuẩn hóa dữ liệu trả về.
      return picked.map(dish => {
        const assessment = assessments.get(
          Number(dish.ma_mon)
        );

        const timeKey = filterAllergies
          ? assessment.recipe_id
          : dish.ma_mon;

        return {
          id: dish.ma_mon,
          name: dish.ten_mon,

          short_description:
            dish.mo_ta_ngan ?? null,

          image_url:
            dish.hinh_anh ?? null,

          cook_time_minutes:
            cookTimes.get(timeKey) ?? null,

          flavor: null,

          tags:
            codesByDish.get(dish.ma_mon) ?? [],

          region:
            dish.vung_mien ?? null,

          unknown_allergy_ingredient_ids:
            assessment?.unknown_allergy_ingredient_ids ?? [],
          unknown_allergy_ingredients:
            assessment?.unknown_allergy_ingredients ?? [],

          ...(assessment
            ? {
                recipe_id: assessment.recipe_id,
                is_incomplete: assessment.is_incomplete
              }
            : {})
        };
      });
    }
  };
}
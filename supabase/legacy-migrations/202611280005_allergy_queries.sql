-- DB15: allergy query contract. One-time, after profiles and community.
BEGIN;
CREATE FUNCTION public.recipe_allergy_assessment(p_recipe_id bigint,p_group_ids bigint[] DEFAULT '{}'::bigint[])
RETURNS TABLE(excluded boolean,unknown_ingredient_ids bigint[])
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE effective_groups bigint[]; filtering boolean;
BEGIN
 IF p_group_ids IS NULL OR cardinality(p_group_ids)>1000 OR EXISTS (
   SELECT 1 FROM unnest(p_group_ids) x(id) WHERE id IS NULL OR NOT EXISTS (
     SELECT 1 FROM public.nhom_di_ung g WHERE g.ma_nhom=x.id)
 ) THEN RAISE EXCEPTION 'Use up to 1000 valid allergy group IDs' USING ERRCODE='22023'; END IF;
 IF p_recipe_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.cong_thuc c WHERE c.ma_ct=p_recipe_id) THEN
   RETURN;
 END IF;
 SELECT coalesce(array_agg(DISTINCT id),'{}'::bigint[]) INTO effective_groups FROM (
   SELECT unnest(p_group_ids) id UNION SELECT h.ma_nhom FROM public.di_ung_ho_so h WHERE h.ma_nd=auth.uid()
 ) g;
 filtering:=cardinality(effective_groups)>0 OR EXISTS (
   SELECT 1 FROM public.han_che_nguyen_lieu h WHERE h.ma_nd=auth.uid());
 RETURN QUERY SELECT EXISTS (
   SELECT 1 FROM public.ct_nguyen_lieu i WHERE i.ma_ct=p_recipe_id AND (
     EXISTS (SELECT 1 FROM public.han_che_nguyen_lieu h WHERE h.ma_nd=auth.uid() AND h.ma_nl=i.ma_nl)
     OR EXISTS (SELECT 1 FROM public.nguyen_lieu_nhom_di_ung a
       WHERE a.ma_nl=i.ma_nl AND a.ma_nhom=ANY(effective_groups) AND NOT a.chua_ro)
   )
 ), CASE WHEN filtering THEN ARRAY(
   SELECT i.ma_nl FROM public.ct_nguyen_lieu i WHERE i.ma_ct=p_recipe_id AND (
     NOT EXISTS (SELECT 1 FROM public.nguyen_lieu_nhom_di_ung a WHERE a.ma_nl=i.ma_nl)
     OR EXISTS (SELECT 1 FROM public.nguyen_lieu_nhom_di_ung a WHERE a.ma_nl=i.ma_nl AND a.chua_ro)
   ) ORDER BY i.ma_nl
 ) ELSE '{}'::bigint[] END;
END $$;
REVOKE ALL ON FUNCTION public.recipe_allergy_assessment(bigint,bigint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recipe_allergy_assessment(bigint,bigint[]) TO anon,authenticated,service_role;
COMMENT ON FUNCTION public.recipe_allergy_assessment(bigint,bigint[]) IS
 'Known direct/group exclusions and unknown ingredient IDs under caller RLS. Guest temporary groups union saved own groups; never a safety assertion.';
CREATE OR REPLACE FUNCTION public.match_dishes_v2(
 p_ingredient_ids bigint[], p_include_pantry boolean DEFAULT false,
 p_limit integer DEFAULT 100, p_offset integer DEFAULT 0,
 p_allergy_group_ids bigint[] DEFAULT '{}'::bigint[]
)
RETURNS TABLE(
 ma_mon bigint, ten_mon text, ma_ct bigint, ten_ct text,
 match_percent numeric, matched_weight bigint, total_weight bigint,
 missing_count integer, missing_ingredients jsonb,
 readiness text, is_incomplete boolean, unknown_allergy_ingredients bigint[]
)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_ingredient_ids IS NULL OR cardinality(p_ingredient_ids)>1000 OR EXISTS (
   SELECT 1 FROM unnest(p_ingredient_ids) x(id)
   WHERE id IS NULL OR NOT EXISTS (SELECT 1 FROM public.nguyen_lieu n WHERE n.ma_nl=x.id)
 ) THEN
   RAISE EXCEPTION 'Use 0..1000 canonical ingredient IDs; null/unknown IDs are invalid' USING ERRCODE='22023';
 END IF;
 IF p_include_pantry IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500
   OR p_offset IS NULL OR p_offset<0 THEN
   RAISE EXCEPTION 'Pantry must be boolean; limit 1..500; offset >= 0' USING ERRCODE='22023';
 END IF;
 PERFORM * FROM public.recipe_allergy_assessment(NULL,p_allergy_group_ids);
 RETURN QUERY
 WITH available AS MATERIALIZED (
   SELECT unnest(p_ingredient_ids) AS id
   UNION SELECT n.ma_nl FROM public.nguyen_lieu n WHERE p_include_pantry AND n.la_gia_vi_co_ban
 ), candidates AS (
   SELECT m.ma_mon,m.ten_mon,c.ma_ct,c.ten_ct,c.thoi_gian_phut,c.trang_thai_thanh_phan,c.ma_nguoi_tao
   FROM public.mon_an m
   LEFT JOIN public.cong_thuc c ON c.ma_mon=m.ma_mon AND c.trang_thai='ACTIVE'
   WHERE m.trang_thai='ACTIVE'
     AND (SELECT NOT a.excluded FROM public.recipe_allergy_assessment(c.ma_ct,p_allergy_group_ids) a)
 ), scored AS (
   SELECT c.ma_mon,c.ten_mon,c.ma_ct,c.ten_ct,
     coalesce(sum(CASE WHEN a.id IS NOT NULL THEN CASE i.vai_tro_nl WHEN 'PRIMARY' THEN 2 ELSE 1 END ELSE 0 END),0)::bigint AS matched,
     coalesce(sum(CASE WHEN i.ma_nl IS NOT NULL THEN CASE i.vai_tro_nl WHEN 'PRIMARY' THEN 2 ELSE 1 END ELSE 0 END),0)::bigint AS total,
     count(*) FILTER (WHERE i.ma_nl IS NOT NULL AND a.id IS NULL)::integer AS missing,
     coalesce(jsonb_agg(jsonb_build_object('ma_nl',i.ma_nl,'ten_nl',n.ten_nl,
       'role',i.vai_tro_nl,'so_luong',i.so_luong,'don_vi',i.don_vi,'ghi_chu',i.ghi_chu) ORDER BY i.ma_nl)
       FILTER (WHERE i.ma_nl IS NOT NULL AND a.id IS NULL),'[]'::jsonb) AS missing_list,
     (c.ma_ct IS NULL OR c.trang_thai_thanh_phan IS DISTINCT FROM 'COMPLETE'
       OR count(i.ma_nl)=0 OR c.thoi_gian_phut IS NULL
       OR (c.ma_nguoi_tao IS NOT NULL AND NOT coalesce(bool_or(i.vai_tro_nl='PRIMARY'),false))
       OR NOT EXISTS (SELECT 1 FROM public.buoc_cong_thuc b WHERE b.ma_ct=c.ma_ct)
       OR coalesce(bool_or(i.ma_nl IS NOT NULL AND NOT (
         (i.so_luong IS NOT NULL AND i.so_luong>0 AND coalesce(i.don_vi ~ '[^[:space:]]',false))
         OR (i.so_luong IS NULL AND coalesce(i.ghi_chu ~ '[^[:space:]]',false))
       )),false)) AS incomplete
   FROM candidates c LEFT JOIN public.ct_nguyen_lieu i ON i.ma_ct=c.ma_ct
   LEFT JOIN public.nguyen_lieu n ON n.ma_nl=i.ma_nl
   LEFT JOIN available a ON a.id=i.ma_nl
   GROUP BY c.ma_mon,c.ten_mon,c.ma_ct,c.ten_ct,c.thoi_gian_phut,c.trang_thai_thanh_phan,c.ma_nguoi_tao
 ), ranked AS (
   SELECT s.*,100::numeric*s.matched/nullif(s.total,0) AS percent,
     row_number() OVER (PARTITION BY s.ma_mon ORDER BY s.incomplete,
       100::numeric*s.matched/nullif(s.total,0) DESC NULLS LAST,s.missing,s.ma_ct) AS choice
   FROM scored s
 )
 SELECT r.ma_mon,r.ten_mon,r.ma_ct,r.ten_ct,round(r.percent,2),r.matched,r.total,
   r.missing,r.missing_list,
   CASE WHEN r.incomplete THEN 'INCOMPLETE' WHEN r.missing=0 THEN 'COOK_NOW'
     WHEN r.missing<=2 THEN 'MISSING_1_2' ELSE 'NEED_SHOPPING' END,
   r.incomplete,a.unknown_ingredient_ids
 FROM ranked r CROSS JOIN LATERAL public.recipe_allergy_assessment(r.ma_ct,p_allergy_group_ids) a WHERE r.choice=1
 ORDER BY r.incomplete,r.percent DESC NULLS LAST,r.missing,r.ma_mon
 LIMIT p_limit OFFSET p_offset;
END $$;

REVOKE ALL ON FUNCTION public.match_dishes_v2(bigint[],boolean,integer,integer,bigint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_dishes_v2(bigint[],boolean,integer,integer,bigint[]) TO anon,authenticated,service_role;
-- Preserve the established response/signature. New consumers use v2 for warnings and guest groups.
CREATE OR REPLACE FUNCTION public.match_dishes(
 p_ingredient_ids bigint[],p_include_pantry boolean DEFAULT false,p_limit integer DEFAULT 100,p_offset integer DEFAULT 0
) RETURNS TABLE(ma_mon bigint,ten_mon text,ma_ct bigint,ten_ct text,match_percent numeric,
 matched_weight bigint,total_weight bigint,missing_count integer,missing_ingredients jsonb,readiness text,is_incomplete boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT v.ma_mon,v.ten_mon,v.ma_ct,v.ten_ct,v.match_percent,v.matched_weight,v.total_weight,
 v.missing_count,v.missing_ingredients,v.readiness,v.is_incomplete
 FROM public.match_dishes_v2(p_ingredient_ids,p_include_pantry,p_limit,p_offset,'{}'::bigint[]) v
$$;
CREATE OR REPLACE FUNCTION public.match_recipes(ingredient_ids bigint[],primary_weight numeric DEFAULT 2,secondary_weight numeric DEFAULT 1)
RETURNS TABLE(ma_ct bigint,ma_mon bigint,ten_ct text,match_score numeric,missing_ingredients jsonb,ingredient_information_complete boolean)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF ingredient_ids IS NULL OR cardinality(ingredient_ids)=0 OR EXISTS (
    SELECT 1 FROM unnest(ingredient_ids) x(id) WHERE id IS NULL OR NOT EXISTS (SELECT 1 FROM public.nguyen_lieu n WHERE n.ma_nl=x.id)
  ) THEN RAISE EXCEPTION 'Provide at least one valid ingredient; unknown IDs are rejected' USING ERRCODE='22023'; END IF;
  IF primary_weight IS NULL OR secondary_weight IS NULL OR primary_weight<=0 OR secondary_weight<=0 THEN
    RAISE EXCEPTION 'Weights must be positive' USING ERRCODE='22023'; END IF;
  RETURN QUERY SELECT c.ma_ct,c.ma_mon,c.ten_ct,
    round(100*sum(CASE WHEN i.ma_nl=ANY(ingredient_ids) THEN CASE i.vai_tro_nl WHEN 'PRIMARY' THEN primary_weight ELSE secondary_weight END ELSE 0 END)
      /sum(CASE i.vai_tro_nl WHEN 'PRIMARY' THEN primary_weight ELSE secondary_weight END),2),
    coalesce(jsonb_agg(jsonb_build_object('ma_nl',i.ma_nl,'ten_nl',n.ten_nl,'so_luong',i.so_luong,'don_vi',i.don_vi,'ghi_chu',i.ghi_chu) ORDER BY i.ma_nl)
      FILTER (WHERE NOT i.ma_nl=ANY(ingredient_ids)),'[]'::jsonb),c.trang_thai_thanh_phan='COMPLETE'
  FROM public.cong_thuc c JOIN public.mon_an m ON m.ma_mon=c.ma_mon
    JOIN public.ct_nguyen_lieu i ON i.ma_ct=c.ma_ct JOIN public.nguyen_lieu n ON n.ma_nl=i.ma_nl
  WHERE c.trang_thai='ACTIVE' AND m.trang_thai='ACTIVE'
    AND (SELECT NOT a.excluded FROM public.recipe_allergy_assessment(c.ma_ct) a)
  GROUP BY c.ma_ct,c.ma_mon,c.ten_ct,c.trang_thai_thanh_phan
  HAVING bool_or(i.ma_nl=ANY(ingredient_ids)) ORDER BY 4 DESC,c.ma_ct;
END $$;


NOTIFY pgrst,'reload schema';
COMMIT;

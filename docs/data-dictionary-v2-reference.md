# Tham chiếu cột và ràng buộc schema v2

Sinh bằng `node supabase/tools/export_v2_dictionary.mjs` từ fixture Sprint 2 và toàn bộ migration trong repo. Đây là schema tham chiếu local, không phải bản kiểm kê Supabase đã triển khai. Xem [data dictionary v2](data-dictionary-v2.md) để biết ý nghĩa nghiệp vụ, quyền và bàn giao TV4. Không sửa tay file sinh này.

## app_private.du_lieu_tho

RLS: bật. DB20: private crawler snapshots for DA05/DA08; never expose app_private via PostgREST.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `id` | `bigint` | Không | `IDENTITY ALWAYS` | — |
| `nguon` | `text` | Không | — | — |
| `url_nguon` | `text` | Không | — | — |
| `loai_noi_dung` | `text` | Không | — | — |
| `noi_dung_tho` | `text` | Không | — | Original HTML/JSON text, preserved without parsing or JSONB reserialization. |
| `ngay_thu_thap` | `timestamp with time zone` | Không | `now()` | — |
| `trang_thai_xu_ly` | `text` | Không | `'CHUA_CHUAN_HOA'::text` | — |
| `giay_phep` | `text` | Có | — | Source license text or URL; NULL means unknown, not permission to publish. |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `du_lieu_tho_giay_phep_check` | `CHECK (((giay_phep IS NULL) OR (giay_phep ~ '[^[:space:]]'::text)))` |
| `du_lieu_tho_id_not_null` | `NOT NULL id` |
| `du_lieu_tho_loai_noi_dung_check` | `CHECK ((loai_noi_dung = ANY (ARRAY['HTML'::text, 'JSON'::text])))` |
| `du_lieu_tho_loai_noi_dung_not_null` | `NOT NULL loai_noi_dung` |
| `du_lieu_tho_ngay_thu_thap_not_null` | `NOT NULL ngay_thu_thap` |
| `du_lieu_tho_nguon_check` | `CHECK ((nguon ~ '[^[:space:]]'::text))` |
| `du_lieu_tho_nguon_not_null` | `NOT NULL nguon` |
| `du_lieu_tho_noi_dung_tho_check` | `CHECK ((noi_dung_tho ~ '[^[:space:]]'::text))` |
| `du_lieu_tho_noi_dung_tho_not_null` | `NOT NULL noi_dung_tho` |
| `du_lieu_tho_pkey` | `PRIMARY KEY (id)` |
| `du_lieu_tho_trang_thai_xu_ly_check` | `CHECK ((trang_thai_xu_ly = ANY (ARRAY['CHUA_CHUAN_HOA'::text, 'DA_CHUAN_HOA'::text, 'LOI'::text])))` |
| `du_lieu_tho_trang_thai_xu_ly_not_null` | `NOT NULL trang_thai_xu_ly` |
| `du_lieu_tho_url_nguon_check` | `CHECK ((url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'::text))` |
| `du_lieu_tho_url_nguon_not_null` | `NOT NULL url_nguon` |

Index:

- `CREATE UNIQUE INDEX du_lieu_tho_pkey ON app_private.du_lieu_tho USING btree (id)`
- `CREATE INDEX du_lieu_tho_processing_queue ON app_private.du_lieu_tho USING btree (trang_thai_xu_ly, ngay_thu_thap, id)`

## app_private.ingredient_merge_audit

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `old_id` | `bigint` | Không | — | — |
| `canonical_id` | `bigint` | Không | — | — |
| `original_ingredient` | `jsonb` | Không | — | — |
| `recipe_rows` | `jsonb` | Không | — | — |
| `restriction_rows` | `jsonb` | Không | — | — |
| `merged_at` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `ingredient_merge_audit_canonical_id_not_null` | `NOT NULL canonical_id` |
| `ingredient_merge_audit_merged_at_not_null` | `NOT NULL merged_at` |
| `ingredient_merge_audit_old_id_not_null` | `NOT NULL old_id` |
| `ingredient_merge_audit_original_ingredient_not_null` | `NOT NULL original_ingredient` |
| `ingredient_merge_audit_pkey` | `PRIMARY KEY (old_id)` |
| `ingredient_merge_audit_recipe_rows_not_null` | `NOT NULL recipe_rows` |
| `ingredient_merge_audit_restriction_rows_not_null` | `NOT NULL restriction_rows` |

Index:

- `CREATE UNIQUE INDEX ingredient_merge_audit_pkey ON app_private.ingredient_merge_audit USING btree (old_id)`

## public.bai_dang

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_bai` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ma_tac_gia` | `uuid` | Không | — | — |
| `loai_bai` | `text` | Không | — | — |
| `ma_ct` | `bigint` | Có | — | — |
| `ma_quan` | `bigint` | Có | — | — |
| `ma_mon_da_dung` | `bigint` | Có | — | — |
| `tieu_de` | `text` | Không | — | — |
| `noi_dung` | `text` | Không | — | — |
| `gia_da_tra` | `numeric` | Có | — | — |
| `trang_thai` | `text` | Không | `'DRAFT'::text` | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |
| `sua_luc` | `timestamp with time zone` | Có | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `bai_dang_loai_bai_domain` | `CHECK ((loai_bai = ANY ('{RECIPE,REVIEW}'::text[])))` |
| `bai_dang_loai_bai_not_null` | `NOT NULL loai_bai` |
| `bai_dang_ma_bai_not_null` | `NOT NULL ma_bai` |
| `bai_dang_ma_ct_fkey` | `FOREIGN KEY (ma_ct) REFERENCES cong_thuc(ma_ct)` |
| `bai_dang_ma_mon_da_dung_fkey` | `FOREIGN KEY (ma_mon_da_dung) REFERENCES mon_an(ma_mon)` |
| `bai_dang_ma_quan_fkey` | `FOREIGN KEY (ma_quan) REFERENCES quan_an(ma_quan)` |
| `bai_dang_ma_tac_gia_fkey` | `FOREIGN KEY (ma_tac_gia) REFERENCES nguoi_dung(ma_nd)` |
| `bai_dang_ma_tac_gia_not_null` | `NOT NULL ma_tac_gia` |
| `bai_dang_noi_dung_nonblank` | `CHECK (((noi_dung IS NOT NULL) AND (noi_dung ~ '[^[:space:]]'::text)))` |
| `bai_dang_noi_dung_not_null` | `NOT NULL noi_dung` |
| `bai_dang_pkey` | `PRIMARY KEY (ma_bai)` |
| `bai_dang_tao_luc_not_null` | `NOT NULL tao_luc` |
| `bai_dang_target` | `CHECK ((((loai_bai = 'RECIPE'::text) AND (ma_quan IS NULL) AND (ma_mon_da_dung IS NULL) AND (gia_da_tra IS NULL) AND ((trang_thai = 'DRAFT'::text) OR (ma_ct IS NOT NULL))) OR ((loai_bai = 'REVIEW'::text) AND (ma_ct IS NULL) AND ((trang_thai = 'DRAFT'::text) OR (ma_quan IS NOT NULL)))))` |
| `bai_dang_tieu_de_nonblank` | `CHECK (((tieu_de IS NOT NULL) AND (tieu_de ~ '[^[:space:]]'::text)))` |
| `bai_dang_tieu_de_not_null` | `NOT NULL tieu_de` |
| `bai_dang_trang_thai_domain` | `CHECK ((trang_thai = ANY ('{DRAFT,PUBLIC,HIDDEN,DELETED}'::text[])))` |
| `bai_dang_trang_thai_not_null` | `NOT NULL trang_thai` |
| `review_price_nonnegative` | `CHECK (((gia_da_tra >= (0)::numeric) AND (gia_da_tra < 'Infinity'::numeric)))` |

Index:

- `CREATE UNIQUE INDEX bai_dang_pkey ON public.bai_dang USING btree (ma_bai)`
- `CREATE INDEX bai_dang_public_recent ON public.bai_dang USING btree (tao_luc DESC) WHERE (trang_thai = 'PUBLIC'::text)`

## public.ban_nhap_cong_thuc

RLS: bật. Private unvalidated recipe form payload, separate from published structured recipe data.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_bai` | `bigint` | Không | — | — |
| `du_lieu` | `jsonb` | Không | `'{}'::jsonb` | — |
| `sua_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `ban_nhap_cong_thuc_du_lieu_check` | `CHECK ((jsonb_typeof(du_lieu) = 'object'::text))` |
| `ban_nhap_cong_thuc_du_lieu_not_null` | `NOT NULL du_lieu` |
| `ban_nhap_cong_thuc_ma_bai_fkey` | `FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai)` |
| `ban_nhap_cong_thuc_ma_bai_not_null` | `NOT NULL ma_bai` |
| `ban_nhap_cong_thuc_pkey` | `PRIMARY KEY (ma_bai)` |
| `ban_nhap_cong_thuc_sua_luc_not_null` | `NOT NULL sua_luc` |

Index:

- `CREATE UNIQUE INDEX ban_nhap_cong_thuc_pkey ON public.ban_nhap_cong_thuc USING btree (ma_bai)`

## public.bao_cao

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_bao_cao` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ma_nguoi_bao_cao` | `uuid` | Không | — | — |
| `ma_bai` | `bigint` | Có | — | — |
| `ma_bl` | `bigint` | Có | — | — |
| `ly_do` | `text` | Không | — | — |
| `trang_thai` | `text` | Không | `'PENDING'::text` | — |
| `ma_nguoi_xu_ly` | `uuid` | Có | — | — |
| `thoi_diem_xu_ly` | `timestamp with time zone` | Có | — | — |
| `ly_do_xu_ly` | `text` | Có | — | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |
| `an_luc` | `timestamp with time zone` | Có | — | Soft deletion by an active admin. Hidden reports remain available to admins and retain their resolution and audit history. |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `bao_cao_ly_do_nonblank` | `CHECK (((ly_do IS NOT NULL) AND (ly_do ~ '[^[:space:]]'::text)))` |
| `bao_cao_ly_do_not_null` | `NOT NULL ly_do` |
| `bao_cao_ma_bai_fkey` | `FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai)` |
| `bao_cao_ma_bao_cao_not_null` | `NOT NULL ma_bao_cao` |
| `bao_cao_ma_bl_fkey` | `FOREIGN KEY (ma_bl) REFERENCES binh_luan(ma_bl)` |
| `bao_cao_ma_nguoi_bao_cao_fkey` | `FOREIGN KEY (ma_nguoi_bao_cao) REFERENCES nguoi_dung(ma_nd)` |
| `bao_cao_ma_nguoi_bao_cao_not_null` | `NOT NULL ma_nguoi_bao_cao` |
| `bao_cao_ma_nguoi_xu_ly_fkey` | `FOREIGN KEY (ma_nguoi_xu_ly) REFERENCES nguoi_dung(ma_nd)` |
| `bao_cao_one_target` | `CHECK ((num_nonnulls(ma_bai, ma_bl) = 1))` |
| `bao_cao_pkey` | `PRIMARY KEY (ma_bao_cao)` |
| `bao_cao_resolution` | `CHECK ((((trang_thai = 'PENDING'::text) AND (num_nonnulls(ma_nguoi_xu_ly, thoi_diem_xu_ly, ly_do_xu_ly) = 0)) OR ((trang_thai = ANY (ARRAY['RESOLVED'::text, 'DISMISSED'::text])) AND (ma_nguoi_xu_ly IS NOT NULL) AND (thoi_diem_xu_ly IS NOT NULL) AND (ly_do_xu_ly IS NOT NULL) AND (ly_do_xu_ly ~ '[^[:space:]]'::text))))` |
| `bao_cao_tao_luc_not_null` | `NOT NULL tao_luc` |
| `bao_cao_trang_thai_domain` | `CHECK ((trang_thai = ANY ('{PENDING,RESOLVED,DISMISSED}'::text[])))` |
| `bao_cao_trang_thai_not_null` | `NOT NULL trang_thai` |

Index:

- `CREATE UNIQUE INDEX bao_cao_once_comment ON public.bao_cao USING btree (ma_nguoi_bao_cao, ma_bl) WHERE (ma_bl IS NOT NULL)`
- `CREATE UNIQUE INDEX bao_cao_once_post ON public.bao_cao USING btree (ma_nguoi_bao_cao, ma_bai) WHERE (ma_bai IS NOT NULL)`
- `CREATE UNIQUE INDEX bao_cao_pkey ON public.bao_cao USING btree (ma_bao_cao)`

## public.binh_luan

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_bl` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ma_bai` | `bigint` | Không | — | — |
| `ma_tac_gia` | `uuid` | Không | — | — |
| `noi_dung` | `text` | Không | — | — |
| `trang_thai` | `text` | Không | `'PUBLIC'::text` | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |
| `sua_luc` | `timestamp with time zone` | Có | — | — |
| `parent_id` | `bigint` | Có | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `binh_luan_ma_bai_fkey` | `FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai)` |
| `binh_luan_ma_bai_not_null` | `NOT NULL ma_bai` |
| `binh_luan_ma_bl_not_null` | `NOT NULL ma_bl` |
| `binh_luan_ma_tac_gia_fkey` | `FOREIGN KEY (ma_tac_gia) REFERENCES nguoi_dung(ma_nd)` |
| `binh_luan_ma_tac_gia_not_null` | `NOT NULL ma_tac_gia` |
| `binh_luan_noi_dung_nonblank` | `CHECK (((noi_dung IS NOT NULL) AND (noi_dung ~ '[^[:space:]]'::text)))` |
| `binh_luan_noi_dung_not_null` | `NOT NULL noi_dung` |
| `binh_luan_parent_id_fkey` | `FOREIGN KEY (parent_id) REFERENCES binh_luan(ma_bl)` |
| `binh_luan_pkey` | `PRIMARY KEY (ma_bl)` |
| `binh_luan_tao_luc_not_null` | `NOT NULL tao_luc` |
| `binh_luan_trang_thai_domain` | `CHECK ((trang_thai = ANY ('{PUBLIC,HIDDEN,DELETED}'::text[])))` |
| `binh_luan_trang_thai_not_null` | `NOT NULL trang_thai` |
| `db15_comment_not_self` | `CHECK ((parent_id IS DISTINCT FROM ma_bl))` |

Index:

- `CREATE UNIQUE INDEX binh_luan_pkey ON public.binh_luan USING btree (ma_bl)`
- `CREATE INDEX binh_luan_post ON public.binh_luan USING btree (ma_bai)`
- `CREATE INDEX comment_thread ON public.binh_luan USING btree (ma_bai, parent_id, tao_luc, ma_bl)`

## public.buoc_cong_thuc

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_ct` | `bigint` | Không | — | — |
| `stt` | `integer` | Không | — | — |
| `noi_dung` | `text` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `buoc_cong_thuc_ma_ct_fkey` | `FOREIGN KEY (ma_ct) REFERENCES cong_thuc(ma_ct)` |
| `buoc_cong_thuc_ma_ct_not_null` | `NOT NULL ma_ct` |
| `buoc_cong_thuc_noi_dung_nonblank` | `CHECK (((noi_dung IS NOT NULL) AND (noi_dung ~ '[^[:space:]]'::text)))` |
| `buoc_cong_thuc_noi_dung_not_null` | `NOT NULL noi_dung` |
| `buoc_cong_thuc_pkey` | `PRIMARY KEY (ma_ct, stt)` |
| `buoc_cong_thuc_stt_not_null` | `NOT NULL stt` |
| `recipe_step_positive` | `CHECK ((stt > 0))` |

Index:

- `CREATE UNIQUE INDEX buoc_cong_thuc_pkey ON public.buoc_cong_thuc USING btree (ma_ct, stt)`

## public.cam_xuc

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nd` | `uuid` | Không | — | — |
| `ma_bai` | `bigint` | Không | — | — |
| `loai_cam_xuc` | `text` | Không | — | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `cam_xuc_loai_cam_xuc_domain` | `CHECK ((loai_cam_xuc = ANY ('{LIKE,DISLIKE}'::text[])))` |
| `cam_xuc_loai_cam_xuc_not_null` | `NOT NULL loai_cam_xuc` |
| `cam_xuc_ma_bai_fkey` | `FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai)` |
| `cam_xuc_ma_bai_not_null` | `NOT NULL ma_bai` |
| `cam_xuc_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd)` |
| `cam_xuc_ma_nd_not_null` | `NOT NULL ma_nd` |
| `cam_xuc_pkey` | `PRIMARY KEY (ma_nd, ma_bai, loai_cam_xuc)` |
| `cam_xuc_tao_luc_not_null` | `NOT NULL tao_luc` |

Index:

- `CREATE UNIQUE INDEX cam_xuc_pkey ON public.cam_xuc USING btree (ma_nd, ma_bai, loai_cam_xuc)`

## public.cong_thuc

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_ct` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ma_mon` | `bigint` | Không | — | — |
| `ma_nguoi_tao` | `uuid` | Có | — | — |
| `ten_ct` | `text` | Không | — | — |
| `thoi_gian_phut` | `integer` | Có | — | — |
| `trang_thai_thanh_phan` | `text` | Không | `'INCOMPLETE'::text` | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |
| `trang_thai` | `text` | Không | `'ACTIVE'::text` | — |
| `nguon` | `text` | Có | — | Source of this particular recipe; not inherited from the dish. |
| `url_nguon` | `text` | Có | — | Original HTTP/HTTPS recipe source URL; NULL when unknown or not applicable. |
| `giay_phep` | `text` | Có | — | License text/name/URL; NULL means unknown, not permission to publish. |
| `ngay_thu_thap` | `timestamp with time zone` | Có | — | Actual collection timestamp; NULL for unknown legacy history. |
| `trang_thai_du_lieu` | `text` | Không | `'CHUA_RA_SOAT'::text` | Data review status; independent of visibility and ingredient completeness. Not a publication or safety approval. |
| `servings` | `integer` | Có | — | Positive integer serving count; NULL means unknown, including legacy recipes. |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `cong_thuc_ma_ct_not_null` | `NOT NULL ma_ct` |
| `cong_thuc_ma_mon_fkey` | `FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon)` |
| `cong_thuc_ma_mon_not_null` | `NOT NULL ma_mon` |
| `cong_thuc_ma_nguoi_tao_fkey` | `FOREIGN KEY (ma_nguoi_tao) REFERENCES nguoi_dung(ma_nd)` |
| `cong_thuc_pkey` | `PRIMARY KEY (ma_ct)` |
| `cong_thuc_tao_luc_not_null` | `NOT NULL tao_luc` |
| `cong_thuc_ten_ct_nonblank` | `CHECK (((ten_ct IS NOT NULL) AND (ten_ct ~ '[^[:space:]]'::text)))` |
| `cong_thuc_ten_ct_not_null` | `NOT NULL ten_ct` |
| `cong_thuc_trang_thai_du_lieu_not_null` | `NOT NULL trang_thai_du_lieu` |
| `cong_thuc_trang_thai_not_null` | `NOT NULL trang_thai` |
| `cong_thuc_trang_thai_thanh_phan_domain` | `CHECK ((trang_thai_thanh_phan = ANY ('{COMPLETE,INCOMPLETE}'::text[])))` |
| `cong_thuc_trang_thai_thanh_phan_not_null` | `NOT NULL trang_thai_thanh_phan` |
| `cong_thuc_visibility` | `CHECK ((trang_thai = ANY (ARRAY['ACTIVE'::text, 'HIDDEN'::text, 'DELETED'::text])))` |
| `db15a_recipe_data_status` | `CHECK ((trang_thai_du_lieu = ANY (ARRAY['CHUA_RA_SOAT'::text, 'CAN_BO_SUNG'::text, 'DA_RA_SOAT'::text])))` |
| `db15a_recipe_license_nonblank` | `CHECK (((giay_phep IS NULL) OR (giay_phep ~ '[^[:space:]]'::text)))` |
| `db15a_recipe_servings_positive` | `CHECK ((servings > 0))` |
| `db15a_recipe_source_nonblank` | `CHECK (((nguon IS NULL) OR (nguon ~ '[^[:space:]]'::text)))` |
| `db15a_recipe_source_url` | `CHECK (((url_nguon IS NULL) OR (url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'::text)))` |
| `recipe_time_positive` | `CHECK ((thoi_gian_phut > 0))` |
| `refresh_ingredient_completeness` | `TRIGGER DEFERRABLE INITIALLY DEFERRED` |

Index:

- `CREATE INDEX cong_thuc_dish ON public.cong_thuc USING btree (ma_mon)`
- `CREATE UNIQUE INDEX cong_thuc_pkey ON public.cong_thuc USING btree (ma_ct)`
- `CREATE INDEX matching_active_recipe ON public.cong_thuc USING btree (ma_mon, ma_ct) WHERE (trang_thai = 'ACTIVE'::text)`

## public.ct_nguyen_lieu

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_ct` | `bigint` | Không | — | — |
| `ma_nl` | `bigint` | Không | — | — |
| `so_luong` | `numeric` | Có | — | — |
| `don_vi` | `text` | Có | — | — |
| `vai_tro_nl` | `text` | Không | `'SECONDARY'::text` | Per-recipe matching role: PRIMARY or SECONDARY (default). Independent of pantry staple flag. |
| `ghi_chu` | `text` | Có | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `ct_nguyen_lieu_ma_ct_fkey` | `FOREIGN KEY (ma_ct) REFERENCES cong_thuc(ma_ct)` |
| `ct_nguyen_lieu_ma_ct_not_null` | `NOT NULL ma_ct` |
| `ct_nguyen_lieu_ma_nl_fkey` | `FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl)` |
| `ct_nguyen_lieu_ma_nl_not_null` | `NOT NULL ma_nl` |
| `ct_nguyen_lieu_pkey` | `PRIMARY KEY (ma_ct, ma_nl)` |
| `ct_nguyen_lieu_vai_tro_nl_domain` | `CHECK ((vai_tro_nl = ANY ('{PRIMARY,SECONDARY}'::text[])))` |
| `ct_nguyen_lieu_vai_tro_nl_not_null` | `NOT NULL vai_tro_nl` |
| `discovery_ingredient_role_check` | `CHECK ((vai_tro_nl = ANY (ARRAY['PRIMARY'::text, 'SECONDARY'::text])))` |
| `ingredient_quantity_positive` | `CHECK (((so_luong > (0)::numeric) AND (so_luong < 'Infinity'::numeric)))` |
| `refresh_ingredient_completeness` | `TRIGGER DEFERRABLE INITIALLY DEFERRED` |

Index:

- `CREATE INDEX ct_nguyen_lieu_ingredient ON public.ct_nguyen_lieu USING btree (ma_nl, ma_ct)`
- `CREATE UNIQUE INDEX ct_nguyen_lieu_pkey ON public.ct_nguyen_lieu USING btree (ma_ct, ma_nl)`

## public.di_ung_ho_so

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nd` | `uuid` | Không | — | — |
| `ma_nhom` | `bigint` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `di_ung_ho_so_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES ho_so_an_uong(ma_nd) ON DELETE CASCADE` |
| `di_ung_ho_so_ma_nd_not_null` | `NOT NULL ma_nd` |
| `di_ung_ho_so_ma_nhom_fkey` | `FOREIGN KEY (ma_nhom) REFERENCES nhom_di_ung(ma_nhom)` |
| `di_ung_ho_so_ma_nhom_not_null` | `NOT NULL ma_nhom` |
| `di_ung_ho_so_pkey` | `PRIMARY KEY (ma_nd, ma_nhom)` |

Index:

- `CREATE INDEX allergy_group_profiles ON public.di_ung_ho_so USING btree (ma_nhom, ma_nd)`
- `CREATE UNIQUE INDEX di_ung_ho_so_pkey ON public.di_ung_ho_so USING btree (ma_nd, ma_nhom)`

## public.han_che_nguyen_lieu

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nd` | `uuid` | Không | — | — |
| `ma_nl` | `bigint` | Không | — | — |
| `loai_han_che` | `text` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `han_che_nguyen_lieu_loai_han_che_domain` | `CHECK ((loai_han_che = ANY ('{ALLERGY,AVOID}'::text[])))` |
| `han_che_nguyen_lieu_loai_han_che_not_null` | `NOT NULL loai_han_che` |
| `han_che_nguyen_lieu_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd)` |
| `han_che_nguyen_lieu_ma_nd_not_null` | `NOT NULL ma_nd` |
| `han_che_nguyen_lieu_ma_nl_fkey` | `FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl)` |
| `han_che_nguyen_lieu_ma_nl_not_null` | `NOT NULL ma_nl` |
| `han_che_nguyen_lieu_pkey` | `PRIMARY KEY (ma_nd, ma_nl)` |

Index:

- `CREATE UNIQUE INDEX han_che_nguyen_lieu_pkey ON public.han_che_nguyen_lieu USING btree (ma_nd, ma_nl)`

## public.ho_so_an_uong

RLS: bật. One private eating profile per account. Existing preferences/favorites remain in their original tables.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nd` | `uuid` | Không | — | — |
| `ghi_chu_an_uong` | `text` | Có | — | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |
| `sua_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `ho_so_an_uong_ghi_chu_an_uong_check` | `CHECK (((ghi_chu_an_uong IS NULL) OR ((ghi_chu_an_uong ~ '[^[:space:]]'::text) AND (length(ghi_chu_an_uong) <= 2000))))` |
| `ho_so_an_uong_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd) ON DELETE CASCADE` |
| `ho_so_an_uong_ma_nd_not_null` | `NOT NULL ma_nd` |
| `ho_so_an_uong_pkey` | `PRIMARY KEY (ma_nd)` |
| `ho_so_an_uong_sua_luc_not_null` | `NOT NULL sua_luc` |
| `ho_so_an_uong_tao_luc_not_null` | `NOT NULL tao_luc` |

Index:

- `CREATE UNIQUE INDEX ho_so_an_uong_pkey ON public.ho_so_an_uong USING btree (ma_nd)`

## public.luot_chia_se

RLS: bật. Authenticated share-button events; repeated shares are distinct events, not proof of external delivery.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_chia_se` | `bigint` | Không | `IDENTITY ALWAYS` | — |
| `ma_bai` | `bigint` | Không | — | — |
| `ma_nd` | `uuid` | Không | — | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `luot_chia_se_ma_bai_fkey` | `FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai)` |
| `luot_chia_se_ma_bai_not_null` | `NOT NULL ma_bai` |
| `luot_chia_se_ma_chia_se_not_null` | `NOT NULL ma_chia_se` |
| `luot_chia_se_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd)` |
| `luot_chia_se_ma_nd_not_null` | `NOT NULL ma_nd` |
| `luot_chia_se_pkey` | `PRIMARY KEY (ma_chia_se)` |
| `luot_chia_se_tao_luc_not_null` | `NOT NULL tao_luc` |

Index:

- `CREATE UNIQUE INDEX luot_chia_se_pkey ON public.luot_chia_se USING btree (ma_chia_se)`
- `CREATE INDEX shares_by_post ON public.luot_chia_se USING btree (ma_bai, tao_luc)`
- `CREATE INDEX shares_by_user ON public.luot_chia_se USING btree (ma_nd, tao_luc)`

## public.mon_an

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_mon` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ten_mon` | `text` | Không | — | — |
| `mo_ta_ngan` | `text` | Có | — | — |
| `hinh_anh` | `text` | Có | — | — |
| `trang_thai` | `text` | Không | `'ACTIVE'::text` | — |
| `vung_mien` | `text` | Có | — | BAC/TRUNG/NAM/KHAC; NULL means not classified, not all regions. |
| `nguon` | `text` | Có | — | Source of the dish record; NULL means unknown. Does not imply recipe provenance. |
| `url_nguon` | `text` | Có | — | Original HTTP/HTTPS source URL; NULL when unknown or not applicable. |
| `giay_phep` | `text` | Có | — | License text/name/URL; NULL means unknown, not permission to publish. |
| `ngay_thu_thap` | `timestamp with time zone` | Có | — | Actual collection timestamp; NULL for unknown legacy history. |
| `trang_thai_du_lieu` | `text` | Không | `'CHUA_RA_SOAT'::text` | Data review status: CHUA_RA_SOAT, CAN_BO_SUNG, DA_RA_SOAT. Separate from visibility and crawler processing; not a publication or safety approval. |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `db15a_dish_data_status` | `CHECK ((trang_thai_du_lieu = ANY (ARRAY['CHUA_RA_SOAT'::text, 'CAN_BO_SUNG'::text, 'DA_RA_SOAT'::text])))` |
| `db15a_dish_license_nonblank` | `CHECK (((giay_phep IS NULL) OR (giay_phep ~ '[^[:space:]]'::text)))` |
| `db15a_dish_source_nonblank` | `CHECK (((nguon IS NULL) OR (nguon ~ '[^[:space:]]'::text)))` |
| `db15a_dish_source_url` | `CHECK (((url_nguon IS NULL) OR (url_nguon ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'::text)))` |
| `discovery_vung_mien_check` | `CHECK ((vung_mien = ANY (ARRAY['BAC'::text, 'TRUNG'::text, 'NAM'::text, 'KHAC'::text])))` |
| `mon_an_ma_mon_not_null` | `NOT NULL ma_mon` |
| `mon_an_pkey` | `PRIMARY KEY (ma_mon)` |
| `mon_an_ten_mon_nonblank` | `CHECK (((ten_mon IS NOT NULL) AND (ten_mon ~ '[^[:space:]]'::text)))` |
| `mon_an_ten_mon_not_null` | `NOT NULL ten_mon` |
| `mon_an_trang_thai_domain` | `CHECK ((trang_thai = ANY ('{ACTIVE,HIDDEN,DELETED}'::text[])))` |
| `mon_an_trang_thai_du_lieu_not_null` | `NOT NULL trang_thai_du_lieu` |
| `mon_an_trang_thai_not_null` | `NOT NULL trang_thai` |

Index:

- `CREATE INDEX mon_an_by_vung_mien ON public.mon_an USING btree (vung_mien, ma_mon) WHERE (trang_thai = 'ACTIVE'::text)`
- `CREATE UNIQUE INDEX mon_an_pkey ON public.mon_an USING btree (ma_mon)`

## public.mon_an_tag

RLS: bật. Many-to-many dish/occasion tags; unique pair; visible only for ACTIVE dishes to guests.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_mon` | `bigint` | Không | — | — |
| `ma_tag` | `bigint` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `mon_an_tag_ma_mon_fkey` | `FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon) ON DELETE CASCADE` |
| `mon_an_tag_ma_mon_not_null` | `NOT NULL ma_mon` |
| `mon_an_tag_ma_tag_fkey` | `FOREIGN KEY (ma_tag) REFERENCES tag(ma_tag) ON DELETE CASCADE` |
| `mon_an_tag_ma_tag_not_null` | `NOT NULL ma_tag` |
| `mon_an_tag_pkey` | `PRIMARY KEY (ma_mon, ma_tag)` |

Index:

- `CREATE INDEX mon_an_tag_by_tag ON public.mon_an_tag USING btree (ma_tag, ma_mon)`
- `CREATE UNIQUE INDEX mon_an_tag_pkey ON public.mon_an_tag USING btree (ma_mon, ma_tag)`

## public.mon_an_thuoc_tinh

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_mon` | `bigint` | Không | — | — |
| `ma_tt` | `bigint` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `mon_an_thuoc_tinh_ma_mon_fkey` | `FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon)` |
| `mon_an_thuoc_tinh_ma_mon_not_null` | `NOT NULL ma_mon` |
| `mon_an_thuoc_tinh_ma_tt_fkey` | `FOREIGN KEY (ma_tt) REFERENCES thuoc_tinh_mon(ma_tt)` |
| `mon_an_thuoc_tinh_ma_tt_not_null` | `NOT NULL ma_tt` |
| `mon_an_thuoc_tinh_pkey` | `PRIMARY KEY (ma_mon, ma_tt)` |

Index:

- `CREATE UNIQUE INDEX mon_an_thuoc_tinh_pkey ON public.mon_an_thuoc_tinh USING btree (ma_mon, ma_tt)`

## public.mon_yeu_thich

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nd` | `uuid` | Không | — | — |
| `ma_mon` | `bigint` | Không | — | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `mon_yeu_thich_ma_mon_fkey` | `FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon)` |
| `mon_yeu_thich_ma_mon_not_null` | `NOT NULL ma_mon` |
| `mon_yeu_thich_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd)` |
| `mon_yeu_thich_ma_nd_not_null` | `NOT NULL ma_nd` |
| `mon_yeu_thich_pkey` | `PRIMARY KEY (ma_nd, ma_mon)` |
| `mon_yeu_thich_tao_luc_not_null` | `NOT NULL tao_luc` |

Index:

- `CREATE UNIQUE INDEX mon_yeu_thich_pkey ON public.mon_yeu_thich USING btree (ma_nd, ma_mon)`

## public.nguoi_dung

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nd` | `uuid` | Không | — | — |
| `ten_hien_thi` | `text` | Không | `'Người dùng'::text` | — |
| `anh_dai_dien` | `text` | Có | — | — |
| `vai_tro` | `text` | Không | `'USER'::text` | — |
| `trang_thai` | `text` | Không | `'ACTIVE'::text` | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `nguoi_dung_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES auth.users(id)` |
| `nguoi_dung_ma_nd_not_null` | `NOT NULL ma_nd` |
| `nguoi_dung_pkey` | `PRIMARY KEY (ma_nd)` |
| `nguoi_dung_tao_luc_not_null` | `NOT NULL tao_luc` |
| `nguoi_dung_ten_hien_thi_nonblank` | `CHECK (((ten_hien_thi IS NOT NULL) AND (ten_hien_thi ~ '[^[:space:]]'::text)))` |
| `nguoi_dung_ten_hien_thi_not_null` | `NOT NULL ten_hien_thi` |
| `nguoi_dung_trang_thai_domain` | `CHECK ((trang_thai = ANY ('{ACTIVE,LOCKED}'::text[])))` |
| `nguoi_dung_trang_thai_not_null` | `NOT NULL trang_thai` |
| `nguoi_dung_vai_tro_domain` | `CHECK ((vai_tro = ANY ('{USER,ADMIN}'::text[])))` |
| `nguoi_dung_vai_tro_not_null` | `NOT NULL vai_tro` |

Index:

- `CREATE UNIQUE INDEX nguoi_dung_pkey ON public.nguoi_dung USING btree (ma_nd)`

## public.nguyen_lieu

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nl` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ten_nl` | `text` | Không | — | — |
| `la_gia_vi_co_ban` | `boolean` | Không | `false` | Curated pantry staple flag. Does not imply availability or override allergy restrictions or recipe role. |
| `ten_khong_dau` | `text` | Có | `GENERATED normalize_ingredient_name(ten_nl)` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `nguyen_lieu_la_gia_vi_co_ban_not_null` | `NOT NULL la_gia_vi_co_ban` |
| `nguyen_lieu_ma_nl_not_null` | `NOT NULL ma_nl` |
| `nguyen_lieu_pkey` | `PRIMARY KEY (ma_nl)` |
| `nguyen_lieu_ten_nl_nonblank` | `CHECK (((ten_nl IS NOT NULL) AND (ten_nl ~ '[^[:space:]]'::text)))` |
| `nguyen_lieu_ten_nl_not_null` | `NOT NULL ten_nl` |

Index:

- `CREATE INDEX matching_pantry ON public.nguyen_lieu USING btree (ma_nl) WHERE la_gia_vi_co_ban`
- `CREATE UNIQUE INDEX nguyen_lieu_normalized_unique ON public.nguyen_lieu USING btree (lower(btrim(ten_nl)))`
- `CREATE UNIQUE INDEX nguyen_lieu_pkey ON public.nguyen_lieu USING btree (ma_nl)`
- `CREATE UNIQUE INDEX nguyen_lieu_unaccent_unique ON public.nguyen_lieu USING btree (ten_khong_dau)`

## public.nguyen_lieu_dong_nghia

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ten_goi` | `text` | Không | — | — |
| `ten_khong_dau` | `text` | Không | `GENERATED normalize_ingredient_name(ten_goi)` | — |
| `ma_nl` | `bigint` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `nguyen_lieu_dong_nghia_ma_nl_fkey` | `FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl) ON DELETE CASCADE` |
| `nguyen_lieu_dong_nghia_ma_nl_not_null` | `NOT NULL ma_nl` |
| `nguyen_lieu_dong_nghia_pkey` | `PRIMARY KEY (ten_khong_dau)` |
| `nguyen_lieu_dong_nghia_ten_goi_check` | `CHECK ((normalize_ingredient_name(ten_goi) <> ''::text))` |
| `nguyen_lieu_dong_nghia_ten_goi_not_null` | `NOT NULL ten_goi` |
| `nguyen_lieu_dong_nghia_ten_khong_dau_not_null` | `NOT NULL ten_khong_dau` |

Index:

- `CREATE INDEX ingredient_alias_prefix ON public.nguyen_lieu_dong_nghia USING btree (ten_khong_dau text_pattern_ops)`
- `CREATE INDEX ingredient_alias_target ON public.nguyen_lieu_dong_nghia USING btree (ma_nl)`
- `CREATE UNIQUE INDEX nguyen_lieu_dong_nghia_pkey ON public.nguyen_lieu_dong_nghia USING btree (ten_khong_dau)`

## public.nguyen_lieu_nhom_di_ung

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_anh_xa` | `bigint` | Không | `IDENTITY ALWAYS` | — |
| `ma_nl` | `bigint` | Không | — | — |
| `ma_nhom` | `bigint` | Có | — | — |
| `chua_ro` | `boolean` | Không | `true` | true with NULL group = incomplete classification; false with group = known mapping; false with NULL group = reviewed with no known group. No rows also means unknown. Known mappings still apply while an unknown marker exists. |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `nguyen_lieu_nhom_di_ung_check` | `CHECK (((NOT chua_ro) OR (ma_nhom IS NULL)))` |
| `nguyen_lieu_nhom_di_ung_chua_ro_not_null` | `NOT NULL chua_ro` |
| `nguyen_lieu_nhom_di_ung_ma_anh_xa_not_null` | `NOT NULL ma_anh_xa` |
| `nguyen_lieu_nhom_di_ung_ma_nhom_fkey` | `FOREIGN KEY (ma_nhom) REFERENCES nhom_di_ung(ma_nhom)` |
| `nguyen_lieu_nhom_di_ung_ma_nl_fkey` | `FOREIGN KEY (ma_nl) REFERENCES nguyen_lieu(ma_nl) ON DELETE CASCADE` |
| `nguyen_lieu_nhom_di_ung_ma_nl_ma_nhom_key` | `UNIQUE (ma_nl, ma_nhom)` |
| `nguyen_lieu_nhom_di_ung_ma_nl_not_null` | `NOT NULL ma_nl` |
| `nguyen_lieu_nhom_di_ung_pkey` | `PRIMARY KEY (ma_anh_xa)` |

Index:

- `CREATE INDEX allergy_group_ingredients ON public.nguyen_lieu_nhom_di_ung USING btree (ma_nhom, ma_nl)`
- `CREATE UNIQUE INDEX allergy_one_classification_marker ON public.nguyen_lieu_nhom_di_ung USING btree (ma_nl) WHERE (ma_nhom IS NULL)`
- `CREATE UNIQUE INDEX nguyen_lieu_nhom_di_ung_ma_nl_ma_nhom_key ON public.nguyen_lieu_nhom_di_ung USING btree (ma_nl, ma_nhom)`
- `CREATE UNIQUE INDEX nguyen_lieu_nhom_di_ung_pkey ON public.nguyen_lieu_nhom_di_ung USING btree (ma_anh_xa)`

## public.nhat_ky_kiem_duyet

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_su_kien` | `bigint` | Không | `IDENTITY ALWAYS` | — |
| `loai_doi_tuong` | `text` | Không | — | — |
| `ma_doi_tuong` | `text` | Không | — | — |
| `ma_nguoi_thuc_hien` | `uuid` | Có | — | — |
| `vai_tro_luc_xu_ly` | `text` | Có | — | — |
| `trang_thai_truoc` | `text` | Có | — | — |
| `trang_thai_sau` | `text` | Không | — | — |
| `ly_do` | `text` | Có | — | — |
| `thoi_diem` | `timestamp with time zone` | Không | `clock_timestamp()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `nhat_ky_kiem_duyet_loai_doi_tuong_check` | `CHECK ((loai_doi_tuong = ANY (ARRAY['bai_dang'::text, 'binh_luan'::text, 'nguoi_dung'::text, 'bao_cao'::text])))` |
| `nhat_ky_kiem_duyet_loai_doi_tuong_not_null` | `NOT NULL loai_doi_tuong` |
| `nhat_ky_kiem_duyet_ma_doi_tuong_not_null` | `NOT NULL ma_doi_tuong` |
| `nhat_ky_kiem_duyet_ma_nguoi_thuc_hien_fkey` | `FOREIGN KEY (ma_nguoi_thuc_hien) REFERENCES nguoi_dung(ma_nd)` |
| `nhat_ky_kiem_duyet_ma_su_kien_not_null` | `NOT NULL ma_su_kien` |
| `nhat_ky_kiem_duyet_pkey` | `PRIMARY KEY (ma_su_kien)` |
| `nhat_ky_kiem_duyet_thoi_diem_not_null` | `NOT NULL thoi_diem` |
| `nhat_ky_kiem_duyet_trang_thai_sau_not_null` | `NOT NULL trang_thai_sau` |

Index:

- `CREATE UNIQUE INDEX nhat_ky_kiem_duyet_pkey ON public.nhat_ky_kiem_duyet USING btree (ma_su_kien)`

## public.nhom_di_ung

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nhom` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `slug` | `text` | Không | — | — |
| `ten_nhom` | `text` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `nhom_di_ung_ma_nhom_not_null` | `NOT NULL ma_nhom` |
| `nhom_di_ung_pkey` | `PRIMARY KEY (ma_nhom)` |
| `nhom_di_ung_slug_check` | `CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))` |
| `nhom_di_ung_slug_key` | `UNIQUE (slug)` |
| `nhom_di_ung_slug_not_null` | `NOT NULL slug` |
| `nhom_di_ung_ten_nhom_check` | `CHECK ((ten_nhom ~ '[^[:space:]]'::text))` |
| `nhom_di_ung_ten_nhom_not_null` | `NOT NULL ten_nhom` |

Index:

- `CREATE UNIQUE INDEX nhom_di_ung_pkey ON public.nhom_di_ung USING btree (ma_nhom)`
- `CREATE UNIQUE INDEX nhom_di_ung_slug_key ON public.nhom_di_ung USING btree (slug)`

## public.quan_an

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_quan` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ma_chu_so_huu` | `uuid` | Không | — | — |
| `ten_quan` | `text` | Không | — | — |
| `dia_chi` | `text` | Không | — | — |
| `vi_do` | `numeric` | Không | — | — |
| `kinh_do` | `numeric` | Không | — | — |
| `trang_thai` | `text` | Không | `'ACTIVE'::text` | — |
| `tao_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `quan_an_dia_chi_nonblank` | `CHECK (((dia_chi IS NOT NULL) AND (dia_chi ~ '[^[:space:]]'::text)))` |
| `quan_an_dia_chi_not_null` | `NOT NULL dia_chi` |
| `quan_an_kinh_do_not_null` | `NOT NULL kinh_do` |
| `quan_an_ma_chu_so_huu_fkey` | `FOREIGN KEY (ma_chu_so_huu) REFERENCES nguoi_dung(ma_nd)` |
| `quan_an_ma_chu_so_huu_not_null` | `NOT NULL ma_chu_so_huu` |
| `quan_an_ma_quan_not_null` | `NOT NULL ma_quan` |
| `quan_an_pkey` | `PRIMARY KEY (ma_quan)` |
| `quan_an_tao_luc_not_null` | `NOT NULL tao_luc` |
| `quan_an_ten_quan_nonblank` | `CHECK (((ten_quan IS NOT NULL) AND (ten_quan ~ '[^[:space:]]'::text)))` |
| `quan_an_ten_quan_not_null` | `NOT NULL ten_quan` |
| `quan_an_trang_thai_domain` | `CHECK ((trang_thai = ANY ('{ACTIVE,HIDDEN,DELETED}'::text[])))` |
| `quan_an_trang_thai_not_null` | `NOT NULL trang_thai` |
| `quan_an_vi_do_not_null` | `NOT NULL vi_do` |
| `restaurant_coordinates` | `CHECK ((((vi_do >= ('-90'::integer)::numeric) AND (vi_do <= (90)::numeric)) AND ((kinh_do >= ('-180'::integer)::numeric) AND (kinh_do <= (180)::numeric))))` |

Index:

- `CREATE UNIQUE INDEX quan_an_exact_unique ON public.quan_an USING btree (lower(btrim(ten_quan)), vi_do, kinh_do) WHERE (trang_thai <> 'DELETED'::text)`
- `CREATE UNIQUE INDEX quan_an_pkey ON public.quan_an USING btree (ma_quan)`

## public.so_thich_nguoi_dung

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_nd` | `uuid` | Không | — | — |
| `ma_tt` | `bigint` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `so_thich_nguoi_dung_ma_nd_fkey` | `FOREIGN KEY (ma_nd) REFERENCES nguoi_dung(ma_nd)` |
| `so_thich_nguoi_dung_ma_nd_not_null` | `NOT NULL ma_nd` |
| `so_thich_nguoi_dung_ma_tt_fkey` | `FOREIGN KEY (ma_tt) REFERENCES thuoc_tinh_mon(ma_tt)` |
| `so_thich_nguoi_dung_ma_tt_not_null` | `NOT NULL ma_tt` |
| `so_thich_nguoi_dung_pkey` | `PRIMARY KEY (ma_nd, ma_tt)` |

Index:

- `CREATE UNIQUE INDEX so_thich_nguoi_dung_pkey ON public.so_thich_nguoi_dung USING btree (ma_nd, ma_tt)`

## public.tag

RLS: bật. Occasion chips; stable slug for DA04/BE08. Taxonomy curated separately.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_tag` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `slug` | `text` | Không | — | — |
| `ten_tag` | `text` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `tag_ma_tag_not_null` | `NOT NULL ma_tag` |
| `tag_pkey` | `PRIMARY KEY (ma_tag)` |
| `tag_slug_check` | `CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))` |
| `tag_slug_key` | `UNIQUE (slug)` |
| `tag_slug_not_null` | `NOT NULL slug` |
| `tag_ten_tag_check` | `CHECK ((ten_tag ~ '[^[:space:]]'::text))` |
| `tag_ten_tag_not_null` | `NOT NULL ten_tag` |

Index:

- `CREATE UNIQUE INDEX tag_pkey ON public.tag USING btree (ma_tag)`
- `CREATE UNIQUE INDEX tag_slug_key ON public.tag USING btree (slug)`

## public.tep_dinh_kem

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_tep` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `ma_bai` | `bigint` | Có | — | — |
| `ma_bl` | `bigint` | Có | — | — |
| `duong_dan_storage` | `text` | Không | — | — |
| `loai_tep` | `text` | Không | — | — |
| `thu_tu` | `integer` | Không | `0` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `attachment_order_nonnegative` | `CHECK ((thu_tu >= 0))` |
| `tep_dinh_kem_duong_dan_storage_nonblank` | `CHECK (((duong_dan_storage IS NOT NULL) AND (duong_dan_storage ~ '[^[:space:]]'::text)))` |
| `tep_dinh_kem_duong_dan_storage_not_null` | `NOT NULL duong_dan_storage` |
| `tep_dinh_kem_loai_tep_domain` | `CHECK ((loai_tep = ANY ('{IMAGE,VIDEO}'::text[])))` |
| `tep_dinh_kem_loai_tep_not_null` | `NOT NULL loai_tep` |
| `tep_dinh_kem_ma_bai_fkey` | `FOREIGN KEY (ma_bai) REFERENCES bai_dang(ma_bai)` |
| `tep_dinh_kem_ma_bl_fkey` | `FOREIGN KEY (ma_bl) REFERENCES binh_luan(ma_bl)` |
| `tep_dinh_kem_ma_tep_not_null` | `NOT NULL ma_tep` |
| `tep_dinh_kem_pkey` | `PRIMARY KEY (ma_tep)` |
| `tep_dinh_kem_thu_tu_not_null` | `NOT NULL thu_tu` |
| `tep_one_target` | `CHECK ((num_nonnulls(ma_bai, ma_bl) = 1))` |

Index:

- `CREATE UNIQUE INDEX tep_dinh_kem_pkey ON public.tep_dinh_kem USING btree (ma_tep)`

## public.thuc_don

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_quan` | `bigint` | Không | — | — |
| `ma_mon` | `bigint` | Không | — | — |
| `gia_ban` | `numeric` | Không | — | — |
| `cap_nhat_luc` | `timestamp with time zone` | Không | `now()` | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `menu_price_nonnegative` | `CHECK (((gia_ban >= (0)::numeric) AND (gia_ban < 'Infinity'::numeric)))` |
| `thuc_don_cap_nhat_luc_not_null` | `NOT NULL cap_nhat_luc` |
| `thuc_don_gia_ban_not_null` | `NOT NULL gia_ban` |
| `thuc_don_ma_mon_fkey` | `FOREIGN KEY (ma_mon) REFERENCES mon_an(ma_mon)` |
| `thuc_don_ma_mon_not_null` | `NOT NULL ma_mon` |
| `thuc_don_ma_quan_fkey` | `FOREIGN KEY (ma_quan) REFERENCES quan_an(ma_quan)` |
| `thuc_don_ma_quan_not_null` | `NOT NULL ma_quan` |
| `thuc_don_pkey` | `PRIMARY KEY (ma_quan, ma_mon)` |

Index:

- `CREATE INDEX thuc_don_dish_price ON public.thuc_don USING btree (ma_mon, gia_ban)`
- `CREATE UNIQUE INDEX thuc_don_pkey ON public.thuc_don USING btree (ma_quan, ma_mon)`

## public.thuoc_tinh_mon

RLS: bật.

| Cột | Kiểu | NULL | Mặc định hoặc sinh tự động | Chú thích SQL |
|---|---|---|---|---|
| `ma_tt` | `bigint` | Không | `IDENTITY BY DEFAULT` | — |
| `nhom_tt` | `text` | Không | — | — |
| `gia_tri` | `text` | Không | — | — |

| Ràng buộc | Định nghĩa gồm PK FK CHECK UNIQUE |
|---|---|
| `thuoc_tinh_mon_gia_tri_nonblank` | `CHECK (((gia_tri IS NOT NULL) AND (gia_tri ~ '[^[:space:]]'::text)))` |
| `thuoc_tinh_mon_gia_tri_not_null` | `NOT NULL gia_tri` |
| `thuoc_tinh_mon_ma_tt_not_null` | `NOT NULL ma_tt` |
| `thuoc_tinh_mon_nhom_tt_nonblank` | `CHECK (((nhom_tt IS NOT NULL) AND (nhom_tt ~ '[^[:space:]]'::text)))` |
| `thuoc_tinh_mon_nhom_tt_not_null` | `NOT NULL nhom_tt` |
| `thuoc_tinh_mon_pkey` | `PRIMARY KEY (ma_tt)` |

Index:

- `CREATE UNIQUE INDEX thuoc_tinh_mon_pkey ON public.thuoc_tinh_mon USING btree (ma_tt)`
- `CREATE UNIQUE INDEX thuoc_tinh_normalized_unique ON public.thuoc_tinh_mon USING btree (lower(btrim(nhom_tt)), lower(btrim(gia_tri)))`


-- Test fixture only.
-- Không phải migration của database production.

CREATE ROLE anon;
CREATE ROLE authenticated;

CREATE SCHEMA auth;

CREATE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
    SELECT nullif(
        current_setting('request.jwt.claim.sub', true),
        ''
    )::uuid
$$;

GRANT USAGE ON SCHEMA public, auth
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION auth.uid()
TO anon, authenticated;


CREATE TABLE nguoi_dung (
    ma_nd uuid PRIMARY KEY,
    ten_hien_thi text NOT NULL,
    email text,

    vai_tro text NOT NULL DEFAULT 'USER'
        CHECK (vai_tro IN ('USER', 'ADMIN')),

    trang_thai text NOT NULL DEFAULT 'ACTIVE'
        CHECK (trang_thai IN ('ACTIVE', 'LOCKED'))
);


CREATE TABLE mon_an (
    ma_mon bigint PRIMARY KEY,
    ten_mon text NOT NULL,
    trang_thai text NOT NULL DEFAULT 'ACTIVE'
);


CREATE TABLE cong_thuc (
    ma_ct bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ma_mon bigint NOT NULL REFERENCES mon_an,
    ma_nguoi_tao uuid NOT NULL REFERENCES nguoi_dung,
    ten_ct text NOT NULL
);


CREATE TABLE nguyen_lieu (
    ma_nl bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ten_nl text NOT NULL UNIQUE
);


CREATE TABLE ct_nguyen_lieu (
    ma_ct bigint REFERENCES cong_thuc,
    ma_nl bigint REFERENCES nguyen_lieu,

    so_luong numeric CHECK (so_luong > 0),
    don_vi text,

    vai_tro_nl text NOT NULL DEFAULT 'SECONDARY'
        CHECK (vai_tro_nl IN ('PRIMARY', 'SECONDARY')),

    PRIMARY KEY (ma_ct, ma_nl)
);


CREATE TABLE buoc_cong_thuc (
    ma_ct bigint REFERENCES cong_thuc,
    stt int CHECK (stt > 0),

    noi_dung text NOT NULL
        CHECK (length(btrim(noi_dung)) > 0),

    PRIMARY KEY (ma_ct, stt)
);


CREATE TABLE bai_dang (
    ma_bai bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    ma_tac_gia uuid NOT NULL REFERENCES nguoi_dung,

    loai_bai text NOT NULL
        CHECK (loai_bai IN ('RECIPE', 'REVIEW')),

    ma_ct bigint REFERENCES cong_thuc,

    tieu_de text NOT NULL,
    noi_dung text NOT NULL,

    trang_thai text NOT NULL DEFAULT 'DRAFT'
        CHECK (
            trang_thai IN (
                'PUBLIC',
                'HIDDEN',
                'DELETED',
                'DRAFT'
            )
        ),

    tao_luc timestamptz NOT NULL DEFAULT now()
);


-- Bổ sung các bảng để kiểm thử BE19.

CREATE TABLE binh_luan (
    ma_bl bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    ma_bai bigint NOT NULL REFERENCES bai_dang,

    ma_tac_gia uuid NOT NULL REFERENCES nguoi_dung,

    noi_dung text NOT NULL
        CHECK (length(btrim(noi_dung)) > 0),

    trang_thai text NOT NULL DEFAULT 'PUBLIC'
        CHECK (
            trang_thai IN ('PUBLIC', 'HIDDEN', 'DELETED')
        ),

    tao_luc timestamptz NOT NULL DEFAULT now(),

    sua_luc timestamptz,

    parent_id bigint REFERENCES binh_luan,

    CHECK (parent_id IS DISTINCT FROM ma_bl)
);


CREATE TABLE cam_xuc (
    ma_nd uuid NOT NULL REFERENCES nguoi_dung,

    ma_bai bigint NOT NULL REFERENCES bai_dang,

    tao_luc timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (ma_nd, ma_bai)
);


CREATE TABLE luot_chia_se (
    ma_chia_se bigint
        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    ma_bai bigint NOT NULL REFERENCES bai_dang,

    ma_nd uuid NOT NULL REFERENCES nguoi_dung,

    tao_luc timestamptz NOT NULL DEFAULT now()
);


CREATE SCHEMA app_private;


CREATE FUNCTION app_private.active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.nguoi_dung
        WHERE ma_nd = auth.uid()
          AND trang_thai = 'ACTIVE'
    )
$$;
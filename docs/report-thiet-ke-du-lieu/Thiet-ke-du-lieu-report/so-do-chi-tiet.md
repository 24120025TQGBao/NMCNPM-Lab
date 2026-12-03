# Phụ lục — Sơ đồ dữ liệu theo phân hệ

[Sơ đồ tổng thể và đặc tả dữ liệu](Thiet-ke-du-lieu-4.1-4.2.md).

Bảng màu xám chỉ hiển thị PK và một thuộc tính nhận diện. Chỉ các FK của phân hệ đang xét được nối; sơ đồ tổng thể thể hiện toàn bộ 41 quan hệ.

## Tài khoản và cá nhân hóa

```mermaid
erDiagram
    direction TB

    nguoi_dung {
        uuid ma_nd PK
        text ten_hien_thi
    }
    so_thich_nguoi_dung {
        uuid ma_nd PK, FK
        bigint ma_tt PK, FK
    }
    mon_yeu_thich {
        uuid ma_nd PK, FK
        bigint ma_mon PK, FK
        timestamptz tao_luc
    }
    han_che_an_uong {
        bigint ma_han_che PK
        uuid ma_nd FK
        text loai_han_che
        bigint ma_nl FK
        bigint ma_nhom FK
    }
    mon_an {
        bigint ma_mon PK
        text ten_mon
    }
    nguyen_lieu {
        bigint ma_nl PK
        text ten_nl
    }
    nhom_di_ung {
        bigint ma_nhom PK
        text ten_nhom
    }
    thuoc_tinh_mon {
        bigint ma_tt PK
        text gia_tri
    }

    nguoi_dung ||--o{ so_thich_nguoi_dung : ma_nd
    thuoc_tinh_mon ||--o{ so_thich_nguoi_dung : ma_tt
    mon_an ||--o{ mon_yeu_thich : ma_mon
    nguoi_dung ||--o{ mon_yeu_thich : ma_nd
    nguoi_dung ||..o{ han_che_an_uong : ma_nd
    nhom_di_ung |o..o{ han_che_an_uong : ma_nhom
    nguyen_lieu |o..o{ han_che_an_uong : ma_nl
    classDef account fill:#DBEAFE,stroke:#2563EB,color:#111827,stroke-width:2px
    class nguoi_dung,so_thich_nguoi_dung,mon_yeu_thich,han_che_an_uong account
    classDef context fill:#F1F5F9,stroke:#64748B,color:#334155,stroke-dasharray:4 3
    class mon_an,nguyen_lieu,nhom_di_ung,thuoc_tinh_mon context
```

## Món ăn, công thức và danh mục

```mermaid
erDiagram
    direction TB

    mon_an {
        bigint ma_mon PK
        text ten_mon
    }
    cong_thuc {
        bigint ma_ct PK
        bigint ma_mon FK
        uuid ma_nguoi_tao FK
        text ten_ct
    }
    ct_nguyen_lieu {
        bigint ma_ct PK, FK
        bigint ma_nl PK, FK
        numeric so_luong
    }
    buoc_cong_thuc {
        bigint ma_ct PK, FK
        integer stt PK
        text noi_dung
    }
    nguyen_lieu {
        bigint ma_nl PK
        text ten_nl
    }
    nguyen_lieu_dong_nghia {
        text ten_goi
        text ten_khong_dau PK
        bigint ma_nl FK
    }
    thuoc_tinh_mon {
        bigint ma_tt PK
        text gia_tri
    }
    mon_an_thuoc_tinh {
        bigint ma_mon PK, FK
        bigint ma_tt PK, FK
    }
    tag {
        bigint ma_tag PK
        text ten_tag
    }
    mon_an_tag {
        bigint ma_mon PK, FK
        bigint ma_tag PK, FK
    }
    nhom_di_ung {
        bigint ma_nhom PK
        text ten_nhom
    }
    nguyen_lieu_nhom_di_ung {
        bigint ma_anh_xa PK
        bigint ma_nl FK
        bigint ma_nhom FK
        boolean chua_ro
    }
    nguoi_dung {
        uuid ma_nd PK
        text ten_hien_thi
    }

    mon_an ||..o{ cong_thuc : ma_mon
    nguoi_dung |o..o{ cong_thuc : ma_nguoi_tao
    cong_thuc ||--o{ ct_nguyen_lieu : ma_ct
    nguyen_lieu ||--o{ ct_nguyen_lieu : ma_nl
    cong_thuc ||--o{ buoc_cong_thuc : ma_ct
    nguyen_lieu ||..o{ nguyen_lieu_dong_nghia : ma_nl
    mon_an ||--o{ mon_an_thuoc_tinh : ma_mon
    thuoc_tinh_mon ||--o{ mon_an_thuoc_tinh : ma_tt
    mon_an ||--o{ mon_an_tag : ma_mon
    tag ||--o{ mon_an_tag : ma_tag
    nhom_di_ung |o..o{ nguyen_lieu_nhom_di_ung : ma_nhom
    nguyen_lieu ||..o{ nguyen_lieu_nhom_di_ung : ma_nl
    classDef catalog fill:#DCFCE7,stroke:#16A34A,color:#111827,stroke-width:2px
    class mon_an,cong_thuc,ct_nguyen_lieu,buoc_cong_thuc,nguyen_lieu,nguyen_lieu_dong_nghia,thuoc_tinh_mon,mon_an_thuoc_tinh,tag,mon_an_tag,nhom_di_ung,nguyen_lieu_nhom_di_ung catalog
    classDef context fill:#F1F5F9,stroke:#64748B,color:#334155,stroke-dasharray:4 3
    class nguoi_dung context
```

## Quán ăn và thực đơn

```mermaid
erDiagram
    direction TB

    quan_an {
        bigint ma_quan PK
        uuid ma_chu_so_huu FK
        text ten_quan
    }
    thuc_don {
        bigint ma_quan PK, FK
        bigint ma_mon PK, FK
        numeric gia_ban
    }
    mon_an {
        bigint ma_mon PK
        text ten_mon
    }
    nguoi_dung {
        uuid ma_nd PK
        text ten_hien_thi
    }

    nguoi_dung ||..o{ quan_an : ma_chu_so_huu
    mon_an ||--o{ thuc_don : ma_mon
    quan_an ||--o{ thuc_don : ma_quan
    classDef restaurant fill:#FFEDD5,stroke:#EA580C,color:#111827,stroke-width:2px
    class quan_an,thuc_don restaurant
    classDef context fill:#F1F5F9,stroke:#64748B,color:#334155,stroke-dasharray:4 3
    class mon_an,nguoi_dung context
```

## Cộng đồng và tệp đính kèm

```mermaid
erDiagram
    direction TB

    bai_dang {
        bigint ma_bai PK
        uuid ma_tac_gia FK
        bigint ma_ct FK
        bigint ma_quan FK
        bigint ma_mon_da_dung FK
        text tieu_de
    }
    binh_luan {
        bigint ma_bl PK
        bigint ma_bai FK
        uuid ma_tac_gia FK
        text noi_dung
        bigint parent_id FK
    }
    cam_xuc {
        uuid ma_nd PK, FK
        bigint ma_bai PK, FK
        timestamptz tao_luc
    }
    luot_chia_se {
        bigint ma_chia_se PK
        bigint ma_bai FK
        uuid ma_nd FK
        timestamptz tao_luc
    }
    tep_dinh_kem {
        bigint ma_tep PK
        bigint ma_bai FK
        bigint ma_bl FK
        text duong_dan_storage
    }
    ban_nhap_cong_thuc {
        bigint ma_bai PK, FK
        jsonb du_lieu
    }
    cong_thuc {
        bigint ma_ct PK
        text ten_ct
    }
    mon_an {
        bigint ma_mon PK
        text ten_mon
    }
    nguoi_dung {
        uuid ma_nd PK
        text ten_hien_thi
    }
    quan_an {
        bigint ma_quan PK
        text ten_quan
    }

    cong_thuc |o..o{ bai_dang : ma_ct
    mon_an |o..o{ bai_dang : ma_mon_da_dung
    quan_an |o..o{ bai_dang : ma_quan
    nguoi_dung ||..o{ bai_dang : ma_tac_gia
    bai_dang ||..o{ binh_luan : ma_bai
    nguoi_dung ||..o{ binh_luan : ma_tac_gia
    binh_luan |o..o{ binh_luan : parent_id
    bai_dang ||--o{ cam_xuc : ma_bai
    nguoi_dung ||--o{ cam_xuc : ma_nd
    bai_dang ||..o{ luot_chia_se : ma_bai
    nguoi_dung ||..o{ luot_chia_se : ma_nd
    bai_dang |o..o{ tep_dinh_kem : ma_bai
    binh_luan |o..o{ tep_dinh_kem : ma_bl
    bai_dang ||--o| ban_nhap_cong_thuc : ma_bai
    classDef community fill:#F3E8FF,stroke:#9333EA,color:#111827,stroke-width:2px
    class bai_dang,binh_luan,cam_xuc,luot_chia_se,tep_dinh_kem,ban_nhap_cong_thuc community
    classDef context fill:#F1F5F9,stroke:#64748B,color:#334155,stroke-dasharray:4 3
    class cong_thuc,mon_an,nguoi_dung,quan_an context
```

## Báo cáo và kiểm duyệt

```mermaid
erDiagram
    direction TB

    bao_cao {
        bigint ma_bao_cao PK
        uuid ma_nguoi_bao_cao FK
        bigint ma_bai FK
        bigint ma_bl FK
        text ly_do
        uuid ma_nguoi_xu_ly FK
    }
    nhat_ky_kiem_duyet {
        bigint ma_su_kien PK
        text loai_doi_tuong
        uuid ma_nguoi_thuc_hien FK
    }
    bai_dang {
        bigint ma_bai PK
        text tieu_de
    }
    binh_luan {
        bigint ma_bl PK
        text noi_dung
    }
    nguoi_dung {
        uuid ma_nd PK
        text ten_hien_thi
    }

    bai_dang |o..o{ bao_cao : ma_bai
    binh_luan |o..o{ bao_cao : ma_bl
    nguoi_dung ||..o{ bao_cao : ma_nguoi_bao_cao
    nguoi_dung |o..o{ bao_cao : ma_nguoi_xu_ly
    nguoi_dung |o..o{ nhat_ky_kiem_duyet : ma_nguoi_thuc_hien
    classDef moderation fill:#FEE2E2,stroke:#DC2626,color:#111827,stroke-width:2px
    class bao_cao,nhat_ky_kiem_duyet moderation
    classDef context fill:#F1F5F9,stroke:#64748B,color:#334155,stroke-dasharray:4 3
    class bai_dang,binh_luan,nguoi_dung context
```


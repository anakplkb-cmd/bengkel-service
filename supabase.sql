-- =====================================================
-- SERVIS MOTOR & SPAREPART - SKEMA DATABASE SUPABASE
-- Jalankan seluruh file ini di SQL Editor Supabase.
-- =====================================================

create extension if not exists pgcrypto;

-- ---------- TABEL ----------

create table if not exists staff (
  id            uuid primary key default gen_random_uuid(),
  username      text not null unique,
  password_hash text not null,
  nama          text not null,
  role          text not null check (role in ('kasir','mekanik')),
  aktif         boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists pelanggan (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null,
  telepon    text,
  alamat     text,
  created_at timestamptz not null default now()
);

create table if not exists kendaraan (
  id            uuid primary key default gen_random_uuid(),
  pelanggan_id  uuid references pelanggan(id) on delete set null,
  plat_nomor    text not null unique,
  merk          text,
  tipe          text,
  tahun         int,
  km_terakhir   int default 0,
  created_at    timestamptz not null default now()
);

create table if not exists supplier (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null,
  telepon    text,
  alamat     text,
  created_at timestamptz not null default now()
);

create table if not exists sparepart (
  id            uuid primary key default gen_random_uuid(),
  kode          text unique,
  nama          text not null,
  kategori      text,
  satuan        text not null default 'pcs',
  harga_beli    numeric(14,2) not null default 0,
  harga_jual    numeric(14,2) not null default 0,
  stok          int not null default 0,
  stok_minimum  int not null default 0,
  lokasi_rak    text,
  created_at    timestamptz not null default now()
);

create table if not exists servis (
  id             uuid primary key default gen_random_uuid(),
  no_servis      text not null unique,
  kendaraan_id   uuid references kendaraan(id) on delete set null,
  keluhan        text,
  km_masuk       int,
  status         text not null default 'antre'
                 check (status in ('antre','dikerjakan','selesai','diambil')),
  tanggal_masuk  timestamptz not null default now(),
  tanggal_selesai timestamptz,
  total          numeric(14,2) not null default 0,
  dibuat_oleh    uuid references staff(id) on delete set null
);

create table if not exists servis_item (
  id           uuid primary key default gen_random_uuid(),
  servis_id    uuid not null references servis(id) on delete cascade,
  tipe         text not null check (tipe in ('jasa','sparepart')),
  sparepart_id uuid references sparepart(id) on delete set null,
  nama_item    text not null,
  qty          int not null default 1,
  harga        numeric(14,2) not null default 0,
  subtotal     numeric(14,2) not null default 0
);

create table if not exists pengadaan (
  id          uuid primary key default gen_random_uuid(),
  no_po       text not null unique,
  supplier_id uuid references supplier(id) on delete set null,
  tanggal     date not null default current_date,
  status      text not null default 'draft'
              check (status in ('draft','dipesan','diterima sebagian','diterima')),
  total       numeric(14,2) not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists pengadaan_item (
  id           uuid primary key default gen_random_uuid(),
  pengadaan_id uuid not null references pengadaan(id) on delete cascade,
  sparepart_id uuid not null references sparepart(id) on delete cascade,
  qty_pesan    int not null default 0,
  qty_terima   int not null default 0,
  harga_beli   numeric(14,2) not null default 0
);

create table if not exists mutasi_stok (
  id           uuid primary key default gen_random_uuid(),
  sparepart_id uuid not null references sparepart(id) on delete cascade,
  tanggal      timestamptz not null default now(),
  jenis        text not null check (jenis in ('masuk','keluar','penyesuaian')),
  qty          int not null,
  referensi    text,
  catatan      text
);

-- ---------- FUNGSI LOGIN & PEMBUATAN STAF (HASH PASSWORD) ----------

-- Login staff (kasir/mekanik) dengan username + password
create or replace function login_staff(p_username text, p_password text)
returns table(id uuid, username text, nama text, role text)
language sql
security definer
set search_path = public, extensions
as $$
  select s.id, s.username, s.nama, s.role
  from staff s
  where s.username = p_username
    and s.aktif
    and s.password_hash = crypt(p_password, s.password_hash);
$$;

-- Pembuatan staff hanya boleh oleh admin (sesi Supabase Auth)
create or replace function create_staff(p_username text, p_password text, p_nama text, p_role text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare new_id uuid;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Hanya admin yang boleh membuat staff';
  end if;
  insert into staff (username, password_hash, nama, role)
  values (p_username, crypt(p_password, gen_salt('bf')), p_nama, p_role)
  returning id into new_id;
  return new_id;
end;
$$;

-- Ganti password staff (hanya admin)
create or replace function set_staff_password(p_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Hanya admin yang boleh mengganti password';
  end if;
  update staff set password_hash = crypt(p_password, gen_salt('bf')) where id = p_id;
end;
$$;

revoke all on function login_staff(text, text) from public;
revoke all on function create_staff(text, text, text, text) from public;
revoke all on function set_staff_password(uuid, text) from public;
grant execute on function login_staff(text, text) to anon, authenticated;
grant execute on function create_staff(text, text, text, text) to authenticated;
grant execute on function set_staff_password(uuid, text) to authenticated;

-- ---------- TRIGGER STOK ----------

-- Saat servis berubah menjadi 'selesai': kurangi stok sparepart & catat mutasi keluar
create or replace function fn_servis_selesai() returns trigger
language plpgsql as $$
declare r record;
begin
  if new.status = 'selesai' and old.status is distinct from 'selesai' then
    for r in
      select sparepart_id, qty from servis_item
      where servis_id = new.id and tipe = 'sparepart' and sparepart_id is not null
    loop
      update sparepart set stok = stok - r.qty where id = r.sparepart_id;
      insert into mutasi_stok (sparepart_id, jenis, qty, referensi, catatan)
      values (r.sparepart_id, 'keluar', r.qty, new.no_servis, 'Pemakaian servis');
    end loop;
    new.tanggal_selesai := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_servis_selesai on servis;
create trigger trg_servis_selesai
before update of status on servis
for each row execute function fn_servis_selesai();

-- Saat qty_terima pengadaan bertambah: tambah stok & catat mutasi masuk
create or replace function fn_pengadaan_terima() returns trigger
language plpgsql as $$
declare delta int; no_po_ref text;
begin
  delta := new.qty_terima - old.qty_terima;
  if delta > 0 then
    update sparepart set stok = stok + delta where id = new.sparepart_id;
    select no_po into no_po_ref from pengadaan where id = new.pengadaan_id;
    insert into mutasi_stok (sparepart_id, jenis, qty, referensi, catatan)
    values (new.sparepart_id, 'masuk', delta, no_po_ref, 'Penerimaan pengadaan');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_pengadaan_terima on pengadaan_item;
create trigger trg_pengadaan_terima
after update of qty_terima on pengadaan_item
for each row execute function fn_pengadaan_terima();

-- ---------- ROW LEVEL SECURITY ----------

alter table staff         enable row level security;
alter table pelanggan     enable row level security;
alter table kendaraan     enable row level security;
alter table supplier      enable row level security;
alter table sparepart     enable row level security;
alter table servis        enable row level security;
alter table servis_item   enable row level security;
alter table pengadaan     enable row level security;
alter table pengadaan_item enable row level security;
alter table mutasi_stok   enable row level security;

-- Tabel operasional: admin (authenticated) & staff (anon) boleh CRUD penuh
do $$
declare t text;
begin
  foreach t in array array['pelanggan','kendaraan','supplier','sparepart','servis',
                           'servis_item','pengadaan','pengadaan_item','mutasi_stok']
  loop
    execute format('drop policy if exists "akses_%1$s" on %1$s', t);
    execute format('create policy "akses_%1$s" on %1$s for all to anon, authenticated using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on %1$s to anon, authenticated', t);
  end loop;
end $$;

-- Tabel staff: anon hanya boleh membaca kolom aman (tanpa password_hash)
revoke all on staff from anon, authenticated;
grant select (id, username, nama, role, aktif, created_at) on staff to anon, authenticated;
grant update (nama, role, aktif) on staff to authenticated;
grant delete on staff to authenticated;
drop policy if exists "baca_staff" on staff;
create policy "baca_staff" on staff for select to anon, authenticated using (true);
drop policy if exists "kelola_staff" on staff;
create policy "kelola_staff" on staff for update to authenticated using (true) with check (true);
drop policy if exists "hapus_staff" on staff;
create policy "hapus_staff" on staff for delete to authenticated using (true);

-- ---------- SLIDE DASBOR (dikelola admin) ----------

create table if not exists banner_slides (
  id          uuid primary key default gen_random_uuid(),
  judul       text not null,
  subjudul    text,
  tautan      text,
  warna_awal  text not null default '#6C47FF',
  warna_akhir text not null default '#A48BFF',
  gambar_url  text,
  urutan      int not null default 1,
  aktif       boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table banner_slides enable row level security;

drop policy if exists "baca_slide" on banner_slides;
create policy "baca_slide" on banner_slides for select to anon, authenticated using (true);

drop policy if exists "kelola_slide" on banner_slides;
create policy "kelola_slide" on banner_slides for all to authenticated using (true) with check (true);

grant select on banner_slides to anon;
grant select, insert, update, delete on banner_slides to authenticated;

-- ---------- PENGATURAN BENGKEL (nama, logo, alamat untuk login dan nota) ----------

create table if not exists pengaturan (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null default 'Bengkel Anda',
  alamat      text,
  telepon     text,
  footer      text default 'Terima kasih atas kepercayaan Anda.',
  logo        text,              -- gambar logo dalam bentuk data URL (sudah diperkecil di perangkat)
  updated_at  timestamptz not null default now()
);

alter table pengaturan enable row level security;

drop policy if exists "baca_pengaturan" on pengaturan;
create policy "baca_pengaturan" on pengaturan for select to anon, authenticated using (true);

drop policy if exists "kelola_pengaturan" on pengaturan;
create policy "kelola_pengaturan" on pengaturan for all to authenticated using (true) with check (true);

grant select on pengaturan to anon;
grant select, insert, update, delete on pengaturan to authenticated;

insert into pengaturan (nama)
select 'Bengkel Anda' where not exists (select 1 from pengaturan);

-- ---------- BARCODE SPAREPART (v4) ----------
alter table sparepart add column if not exists barcode text;
create unique index if not exists sparepart_barcode_key on sparepart (barcode) where barcode is not null;

-- ---------- STOK OPNAME (v4) ----------
create table if not exists stok_opname (
  id          uuid primary key default gen_random_uuid(),
  no_opname   text not null unique,
  tanggal     date not null default current_date,
  status      text not null default 'draft' check (status in ('draft','selesai')),
  catatan     text,
  created_at  timestamptz not null default now(),
  selesai_at  timestamptz
);

create table if not exists stok_opname_item (
  id           uuid primary key default gen_random_uuid(),
  opname_id    uuid not null references stok_opname(id) on delete cascade,
  sparepart_id uuid not null references sparepart(id) on delete cascade,
  stok_sistem  int not null default 0,
  stok_fisik   int,
  selisih      int,
  unique (opname_id, sparepart_id)
);

alter table stok_opname      enable row level security;
alter table stok_opname_item enable row level security;

drop policy if exists "akses_stok_opname" on stok_opname;
create policy "akses_stok_opname" on stok_opname for all to anon, authenticated using (true) with check (true);
drop policy if exists "akses_stok_opname_item" on stok_opname_item;
create policy "akses_stok_opname_item" on stok_opname_item for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on stok_opname, stok_opname_item to anon, authenticated;

-- Selesaikan opname: stok sparepart diganti stok fisik, selisih dicatat di mutasi_stok.
-- Hanya admin (login Supabase Auth) yang boleh memanggil fungsi ini.
create or replace function selesaikan_opname(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  op      stok_opname%rowtype;
  it      record;
  sp_stok int;
  delta   int;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Hanya admin yang dapat menyelesaikan opname';
  end if;

  select * into op from stok_opname where id = p_id for update;
  if not found then raise exception 'Sesi opname tidak ditemukan'; end if;
  if op.status <> 'draft' then raise exception 'Sesi opname sudah selesai'; end if;

  for it in
    select * from stok_opname_item where opname_id = p_id and stok_fisik is not null
  loop
    select stok into sp_stok from sparepart where id = it.sparepart_id for update;
    delta := it.stok_fisik - sp_stok;
    if delta <> 0 then
      update sparepart set stok = it.stok_fisik where id = it.sparepart_id;
      insert into mutasi_stok (sparepart_id, tanggal, jenis, qty, referensi, catatan)
      values (it.sparepart_id, now(), 'penyesuaian', abs(delta), op.no_opname,
              case when delta > 0 then 'Selisih lebih opname' else 'Selisih kurang opname' end);
    end if;
  end loop;

  update stok_opname set status = 'selesai', selesai_at = now() where id = p_id;
end;
$$;

revoke all on function selesaikan_opname(uuid) from public;
grant execute on function selesaikan_opname(uuid) to authenticated;

-- Catatan: tabel operasional bisa diakses siapa pun yang memegang anon key.
-- Ini batasan dari desain login staff via tabel. Lihat README.md untuk peningkatan keamanan.

-- ---------- GAMBAR PRODUK (v5) ----------
-- Foto produk disimpan sebagai data URL JPEG kecil (sudah diperkecil di perangkat)
alter table sparepart add column if not exists gambar text;

-- ---------- KASIR ETALASE / PENJUALAN (v5) ----------
create sequence if not exists penjualan_no_seq;

create table if not exists penjualan (
  id            uuid primary key default gen_random_uuid(),
  no_nota       text not null unique,
  tanggal       timestamptz not null default now(),
  nama_pembeli  text,
  metode_bayar  text not null default 'tunai' check (metode_bayar in ('tunai','transfer','lainnya')),
  total         numeric(14,2) not null default 0,
  bayar         numeric(14,2) not null default 0,
  kembali       numeric(14,2) not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists penjualan_item (
  id           uuid primary key default gen_random_uuid(),
  penjualan_id uuid not null references penjualan(id) on delete cascade,
  sparepart_id uuid references sparepart(id) on delete set null,
  nama_item    text not null,
  qty          int not null check (qty > 0),
  harga        numeric(14,2) not null default 0,
  subtotal     numeric(14,2) not null default 0
);

alter table penjualan      enable row level security;
alter table penjualan_item enable row level security;

drop policy if exists "baca_penjualan" on penjualan;
create policy "baca_penjualan" on penjualan for select to anon, authenticated using (true);
drop policy if exists "baca_penjualan_item" on penjualan_item;
create policy "baca_penjualan_item" on penjualan_item for select to anon, authenticated using (true);

grant select on penjualan, penjualan_item to anon, authenticated;

-- Penjualan dibuat hanya lewat fungsi ini: harga diambil dari database, stok dicek dan
-- dikurangi, lalu mutasi stok dicatat, semuanya dalam satu transaksi.
create or replace function buat_penjualan(p_nama text, p_metode text, p_bayar numeric, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pj     penjualan%rowtype;
  r      record;
  sp     sparepart%rowtype;
  v_total numeric(14,2) := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang masih kosong';
  end if;
  if p_metode not in ('tunai','transfer','lainnya') then
    raise exception 'Metode bayar tidak valid';
  end if;

  -- Cek stok dan hitung total (barang yang sama digabung)
  for r in
    select x.sparepart_id, sum(x.qty) as qty
    from jsonb_to_recordset(p_items) as x(sparepart_id uuid, qty int)
    group by x.sparepart_id
  loop
    if r.qty is null or r.qty < 1 then raise exception 'Jumlah tidak valid'; end if;
    select * into sp from sparepart where id = r.sparepart_id for update;
    if not found then raise exception 'Sparepart tidak ditemukan'; end if;
    if sp.stok < r.qty then
      raise exception 'Stok % tidak cukup (tersisa %)', sp.nama, sp.stok;
    end if;
    v_total := v_total + sp.harga_jual * r.qty;
  end loop;

  if coalesce(p_bayar, 0) < v_total then
    raise exception 'Uang diterima kurang dari total';
  end if;

  insert into penjualan (no_nota, nama_pembeli, metode_bayar, total, bayar, kembali)
  values (
    'PJ-' || to_char(now(), 'YYMMDD') || '-' || lpad(nextval('penjualan_no_seq')::text, 4, '0'),
    nullif(trim(coalesce(p_nama, '')), ''),
    p_metode, v_total, p_bayar, p_bayar - v_total
  )
  returning * into pj;

  for r in
    select x.sparepart_id, sum(x.qty) as qty
    from jsonb_to_recordset(p_items) as x(sparepart_id uuid, qty int)
    group by x.sparepart_id
  loop
    select * into sp from sparepart where id = r.sparepart_id;
    insert into penjualan_item (penjualan_id, sparepart_id, nama_item, qty, harga, subtotal)
    values (pj.id, sp.id, sp.nama, r.qty, sp.harga_jual, sp.harga_jual * r.qty);
    update sparepart set stok = stok - r.qty where id = sp.id;
    insert into mutasi_stok (sparepart_id, tanggal, jenis, qty, referensi, catatan)
    values (sp.id, now(), 'keluar', r.qty, pj.no_nota, 'Penjualan etalase');
  end loop;

  return to_jsonb(pj);
end;
$$;

revoke all on function buat_penjualan(text, text, numeric, jsonb) from public;
grant execute on function buat_penjualan(text, text, numeric, jsonb) to anon, authenticated;

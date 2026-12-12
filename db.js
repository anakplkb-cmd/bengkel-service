/* =====================================================
   LAPISAN DATA
   - IS_PREVIEW = true  -> data di memori browser (dummy minimal, 1-2 baris/tabel)
   - IS_PREVIEW = false -> query langsung ke Supabase (tanpa dummy)
   Aturan stok (trigger di database) ditiru di mode preview agar perilakunya sama.
   ===================================================== */
(function () {
  const CFG = window.APP_CONFIG || {};
  const PREVIEW = !!CFG.IS_PREVIEW;
  const SESSION_KEY = "sm_session_v1";

  const uid = () =>
    (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(36).slice(2);
  const nowIso = () => new Date().toISOString();
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // Kolom yang boleh dibaca dari sisi klien (password_hash tidak pernah dibaca)
  const COLS = {
    staff: "id,username,nama,role,aktif,created_at"
  };

  function friendly(err) {
    const m = (err && err.message) || String(err);
    if (/permission denied|row-level security/i.test(m)) return "Akses ditolak oleh kebijakan database (RLS).";
    if (/duplicate key|unique/i.test(m)) return "Data sudah ada (duplikat). Periksa kode, plat, atau nomor yang sama.";
    if (/foreign key/i.test(m)) return "Data masih dipakai di tabel lain dan tidak bisa dihapus.";
    if (/Invalid login credentials/i.test(m)) return "Email atau password admin salah.";
    if (/Username atau password salah|login_staff/i.test(m)) return "Username atau password salah.";
    return m;
  }
  function wrap(err) { return new Error(friendly(err)); }

  /* ---------- Data preview (minimal) ---------- */
  const mem = {
    staff: [
      { id: "s1", username: "kasir1", password: "kasir123", nama: "Kasir Demo", role: "kasir", aktif: true, created_at: nowIso() },
      { id: "s2", username: "mekanik1", password: "mekanik123", nama: "Mekanik Demo", role: "mekanik", aktif: true, created_at: nowIso() }
    ],
    pelanggan: [{ id: "p1", nama: "Budi Santoso", telepon: "0812-0000-1111", alamat: "Jl. Melati No. 10", created_at: nowIso() }],
    kendaraan: [{ id: "k1", pelanggan_id: "p1", plat_nomor: "DD 1234 AB", merk: "Honda", tipe: "Beat", tahun: 2019, km_terakhir: 21000, created_at: nowIso() }],
    supplier: [{ id: "sup1", nama: "CV Motor Jaya", telepon: "0821-0000-2222", alamat: "Makassar", created_at: nowIso() }],
    sparepart: [
      { id: "sp1", barcode: "8999909000011", kode: "OLI-MX", nama: "Oli Mesin 1L", kategori: "Oli", satuan: "botol", harga_beli: 45000, harga_jual: 60000, stok: 12, stok_minimum: 5, lokasi_rak: "A1", created_at: nowIso() },
      { id: "sp2", barcode: "8999909000028", kode: "KAMPAS-BEAT", nama: "Kampas Rem Depan", kategori: "Rem", satuan: "pcs", harga_beli: 35000, harga_jual: 55000, stok: 2, stok_minimum: 4, lokasi_rak: "B2", created_at: nowIso() }
    ],
    servis: [{ id: "sv1", no_servis: "SRV-0001", kendaraan_id: "k1", keluhan: "Ganti oli & cek rem", km_masuk: 21000, status: "antre", tanggal_masuk: nowIso(), tanggal_selesai: null, total: 30000, dibuat_oleh: "s1", created_at: nowIso() }],
    servis_item: [{ id: "si1", servis_id: "sv1", tipe: "jasa", sparepart_id: null, nama_item: "Servis rutin", qty: 1, harga: 30000, subtotal: 30000 }],
    pengadaan: [{ id: "pg1", no_po: "PO-0001", supplier_id: "sup1", tanggal: "2026-12-10", status: "dipesan", total: 350000, created_at: nowIso() }],
    pengadaan_item: [{ id: "pi1", pengadaan_id: "pg1", sparepart_id: "sp2", qty_pesan: 10, qty_terima: 0, harga_beli: 35000 }],
    mutasi_stok: [],
    stok_opname: [],
    stok_opname_item: [],
    penjualan: [],
    penjualan_item: []
  };

  // Contoh tambahan (mode preview saja): satu servis selesai agar grafik penjualan terisi
  const hariIni = Date.now();
  mem.servis.push({ id: "sv2", no_servis: "SRV-0002", kendaraan_id: "k1", keluhan: "Ganti oli & kampas rem", km_masuk: 21500, status: "selesai", tanggal_masuk: new Date(hariIni - 3 * 86400000).toISOString(), tanggal_selesai: new Date(hariIni - 86400000).toISOString(), total: 115000, dibuat_oleh: "s1", created_at: nowIso() });
  mem.servis_item.push({ id: "si2", servis_id: "sv2", tipe: "sparepart", sparepart_id: "sp1", nama_item: "Oli Mesin 1L", qty: 1, harga: 60000, subtotal: 60000 });
  mem.servis_item.push({ id: "si3", servis_id: "sv2", tipe: "sparepart", sparepart_id: "sp2", nama_item: "Kampas Rem Depan", qty: 1, harga: 55000, subtotal: 55000 });
  // Slide dasbor contoh (mode preview)
  mem.banner_slides = [
    { id: "b1", judul: "Servis Rutin Lebih Hemat", subjudul: "Ganti oli dan cek rem dalam satu kunjungan", tautan: "servis", warna_awal: "#6C47FF", warna_akhir: "#A48BFF", gambar_url: null, urutan: 1, aktif: true, created_at: nowIso() },
    { id: "b2", judul: "Stok Sparepart Terjaga", subjudul: "Pesan ulang sebelum stok habis", tautan: "pengadaan", warna_awal: "#111827", warna_akhir: "#475569", gambar_url: null, urutan: 2, aktif: true, created_at: nowIso() }
  ];

  // Identitas bengkel contoh (mode preview)
  mem.pengaturan = [
    { id: "cfg1", nama: "Bengkel Motor Jaya", alamat: "Jl. Poros Contoh No. 10, Makassar", telepon: "0812-3456-7890", footer: "Terima kasih atas kepercayaan Anda. Garansi servis 7 hari.", logo: null, created_at: nowIso() }
  ];

  // Emulasi trigger database untuk mode preview
  function previewStockEffects(table, row, patch) {
    if (table === "servis" && patch.status === "selesai" && row.status !== "selesai") {
      mem.servis_item
        .filter((i) => i.servis_id === row.id && i.tipe === "sparepart" && i.sparepart_id)
        .forEach((i) => {
          const sp = mem.sparepart.find((s) => s.id === i.sparepart_id);
          if (sp) sp.stok -= i.qty;
          mem.mutasi_stok.push({ id: uid(), sparepart_id: i.sparepart_id, tanggal: nowIso(), jenis: "keluar", qty: i.qty, referensi: row.no_servis, catatan: "Pemakaian servis" });
        });
      patch.tanggal_selesai = nowIso();
    }
    if (table === "pengadaan_item" && patch.qty_terima !== undefined) {
      const delta = (patch.qty_terima || 0) - (row.qty_terima || 0);
      if (delta > 0) {
        const sp = mem.sparepart.find((s) => s.id === row.sparepart_id);
        if (sp) sp.stok += delta;
        const po = mem.pengadaan.find((p) => p.id === row.pengadaan_id);
        mem.mutasi_stok.push({ id: uid(), sparepart_id: row.sparepart_id, tanggal: nowIso(), jenis: "masuk", qty: delta, referensi: po ? po.no_po : "", catatan: "Penerimaan pengadaan" });
      }
    }
  }

  const CHILDREN = { servis: ["servis_item"], pengadaan: ["pengadaan_item"] };

  /* ---------- Supabase client (produksi) ---------- */
  let sb = null;
  if (!PREVIEW) {
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error("Library Supabase belum termuat. Periksa koneksi internet.");
    }
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  }

  /* ---------- API ---------- */
  const DB = {
    PREVIEW,

    async list(table) {
      if (PREVIEW) {
        return clone(mem[table]).map((r) => { delete r.password; return r; });
      }
      const { data, error } = await sb.from(table).select(COLS[table] || "*");
      if (error) throw wrap(error);
      return data || [];
    },

    async insert(table, row) {
      if (PREVIEW) {
        const r = { id: uid(), created_at: nowIso(), ...row };
        mem[table].push(r);
        return clone(r);
      }
      const { data, error } = await sb.from(table).insert(row).select(COLS[table] || "*").single();
      if (error) throw wrap(error);
      return data;
    },

    async update(table, id, patch) {
      if (PREVIEW) {
        const row = mem[table].find((r) => r.id === id);
        if (!row) throw new Error("Data tidak ditemukan");
        previewStockEffects(table, row, patch);
        Object.assign(row, patch);
        return clone(row);
      }
      const { data, error } = await sb.from(table).update(patch).eq("id", id).select(COLS[table] || "*").single();
      if (error) throw wrap(error);
      return data;
    },

    async remove(table, id) {
      if (PREVIEW) {
        (CHILDREN[table] || []).forEach((c) => {
          mem[c] = mem[c].filter((r) => r[table === "servis" ? "servis_id" : "pengadaan_id"] !== id);
        });
        mem[table] = mem[table].filter((r) => r.id !== id);
        return;
      }
      const { error } = await sb.from(table).delete().eq("id", id);
      if (error) throw wrap(error);
    },

    /* --- Login staff (kasir/mekanik) --- */
    async loginStaff(username, password) {
      if (PREVIEW) {
        const s = mem.staff.find((x) => x.username === username && x.password === password && x.aktif);
        if (!s) throw new Error("Username atau password salah.");
        return { id: s.id, username: s.username, nama: s.nama, role: s.role };
      }
      const { data, error } = await sb.rpc("login_staff", { p_username: username, p_password: password });
      if (error) throw wrap(error);
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error("Username atau password salah.");
      return row;
    },

    /* --- Admin (Supabase Auth) --- */
    async loginAdmin(email, password) {
      if (PREVIEW) return { id: "admin-preview", email: email || "admin@demo", nama: "Admin Demo", role: "admin" };
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw wrap(error);
      return { id: data.user.id, email: data.user.email, nama: data.user.email, role: "admin" };
    },
    async adminSession() {
      if (PREVIEW) return null;
      const { data } = await sb.auth.getSession();
      const u = data && data.session && data.session.user;
      return u ? { id: u.id, email: u.email, nama: u.email, role: "admin" } : null;
    },
    async logoutAdmin() {
      if (!PREVIEW) await sb.auth.signOut();
    },

    /* --- Pembuatan & ganti password staff (hanya admin) --- */
    async createStaff(username, password, nama, role) {
      if (PREVIEW) {
        if (mem.staff.some((s) => s.username === username)) throw new Error("Username sudah dipakai.");
        mem.staff.push({ id: uid(), username, password, nama, role, aktif: true, created_at: nowIso() });
        return;
      }
      const { error } = await sb.rpc("create_staff", { p_username: username, p_password: password, p_nama: nama, p_role: role });
      if (error) throw wrap(error);
    },
    async setStaffPassword(id, password) {
      if (PREVIEW) {
        const s = mem.staff.find((x) => x.id === id);
        if (s) s.password = password;
        return;
      }
      const { error } = await sb.rpc("set_staff_password", { p_id: id, p_password: password });
      if (error) throw wrap(error);
    },

    /* --- Tambah banyak baris sekaligus (dipakai stok opname) --- */
    async insertMany(table, rows) {
      if (PREVIEW) {
        const out = rows.map((row) => ({ id: uid(), created_at: nowIso(), ...row }));
        mem[table].push(...out);
        return clone(out);
      }
      const { data, error } = await sb.from(table).insert(rows).select(COLS[table] || "*");
      if (error) throw wrap(error);
      return data || [];
    },

    /* --- Selesaikan stok opname: stok sparepart diganti stok fisik (hanya admin di produksi) --- */
    async finishOpname(id) {
      if (PREVIEW) {
        const op = mem.stok_opname.find((o) => o.id === id);
        if (!op) throw new Error("Sesi opname tidak ditemukan");
        if (op.status !== "draft") throw new Error("Sesi opname sudah selesai");
        mem.stok_opname_item
          .filter((i) => i.opname_id === id && i.stok_fisik != null)
          .forEach((i) => {
            const sp = mem.sparepart.find((s) => s.id === i.sparepart_id);
            if (!sp) return;
            const delta = Number(i.stok_fisik) - Number(sp.stok);
            if (delta === 0) return;
            sp.stok = Number(i.stok_fisik);
            mem.mutasi_stok.push({
              id: uid(), sparepart_id: sp.id, tanggal: nowIso(), jenis: "penyesuaian",
              qty: Math.abs(delta), referensi: op.no_opname,
              catatan: delta > 0 ? "Selisih lebih opname" : "Selisih kurang opname"
            });
          });
        op.status = "selesai";
        op.selesai_at = nowIso();
        return;
      }
      const { error } = await sb.rpc("selesaikan_opname", { p_id: id });
      if (error) throw wrap(error);
    },

    /* --- Penjualan etalase: stok berkurang dan nota dicatat sekaligus (fungsi buat_penjualan di produksi) --- */
    async buatPenjualan(nama, metode, bayar, items) {
      if (PREVIEW) {
        if (!items || !items.length) throw new Error("Keranjang masih kosong");
        const lines = items.map((it) => {
          const sp = mem.sparepart.find((s) => s.id === it.sparepart_id);
          if (!sp) throw new Error("Sparepart tidak ditemukan");
          const qty = Number(it.qty) || 0;
          if (qty < 1) throw new Error("Jumlah tidak valid");
          if (Number(sp.stok) < qty) throw new Error("Stok " + sp.nama + " tidak cukup (tersisa " + sp.stok + ")");
          return { sp, qty, harga: Number(sp.harga_jual) || 0 };
        });
        const total = lines.reduce((a, l) => a + l.harga * l.qty, 0);
        if (Number(bayar) < total) throw new Error("Uang diterima kurang dari total");
        const no = "PJ-" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + "-" + String(mem.penjualan.length + 1).padStart(4, "0");
        const pj = { id: uid(), no_nota: no, tanggal: nowIso(), nama_pembeli: nama || null, metode_bayar: metode || "tunai", total, bayar: Number(bayar), kembali: Number(bayar) - total, created_at: nowIso() };
        mem.penjualan.push(pj);
        lines.forEach((l) => {
          l.sp.stok = Number(l.sp.stok) - l.qty;
          mem.penjualan_item.push({ id: uid(), penjualan_id: pj.id, sparepart_id: l.sp.id, nama_item: l.sp.nama, qty: l.qty, harga: l.harga, subtotal: l.harga * l.qty });
          mem.mutasi_stok.push({ id: uid(), sparepart_id: l.sp.id, tanggal: nowIso(), jenis: "keluar", qty: l.qty, referensi: no, catatan: "Penjualan etalase" });
        });
        return clone(pj);
      }
      const { data, error } = await sb.rpc("buat_penjualan", { p_nama: nama || null, p_metode: metode || "tunai", p_bayar: bayar, p_items: items });
      if (error) throw wrap(error);
      return data;
    },

    /* --- Session lokal (staff & admin preview) --- */
    saveSession(s) { try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {} },
    loadSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; } },
    clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} }
  };

  /* ---------- Indikator loading global (bar tipis di atas layar) ---------- */
  // Muncul hanya jika operasi lebih dari 120 ms, agar mode preview tidak berkedip
  const loader = document.createElement("div");
  loader.className = "g-loader";
  loader.setAttribute("aria-hidden", "true");
  loader.innerHTML = '<div class="g-loader-bar"></div>';
  let busy = 0;
  let showTimer = null;
  const begin = () => {
    busy++;
    if (!showTimer) showTimer = setTimeout(() => loader.classList.add("on"), 120);
  };
  const end = () => {
    busy = Math.max(0, busy - 1);
    if (!busy) {
      clearTimeout(showTimer);
      showTimer = null;
      loader.classList.remove("on");
    }
  };
  ["list", "insert", "insertMany", "update", "remove", "finishOpname", "buatPenjualan", "loginStaff", "loginAdmin", "adminSession", "logoutAdmin", "createStaff", "setStaffPassword"].forEach((name) => {
    const fn = DB[name];
    DB[name] = async function () {
      begin();
      try { return await fn.apply(DB, arguments); } finally { end(); }
    };
  });
  if (document.body) document.body.appendChild(loader);
  else document.addEventListener("DOMContentLoaded", () => document.body.appendChild(loader));

  window.DB = DB;
})();

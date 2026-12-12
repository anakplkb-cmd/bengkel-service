/* =====================================================
   HALAMAN: PELANGGAN & KENDARAAN, SUPPLIER, LAPORAN, STAF, LAINNYA
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, PAGES, ACT, DB, svg, esc, rp, num, fdate, today, topbar, emptyState, badgeServis, byId, role, can, reload, renderPage, toast, openForm, openSheet, closeSheets, STATUS_SERVIS, ROLE_LABEL } = U;
  const F = (k, d) => S.filter[k] || (S.filter[k] = d);

  /* =====================================================
     PELANGGAN & KENDARAAN
     ===================================================== */
  PAGES.pelanggan = () => {
    const f = F("pl", { q: "" });
    const q = f.q.toLowerCase();
    const list = S.data.pelanggan
      .filter((p) => {
        const plat = S.data.kendaraan.filter((k) => k.pelanggan_id === p.id).map((k) => k.plat_nomor).join(" ");
        return !q || [p.nama, p.telepon, plat].some((x) => String(x || "").toLowerCase().includes(q));
      })
      .sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    const canEdit = can("pelanggan.edit");
    const item = (p) => {
      const kd = S.data.kendaraan.filter((k) => k.pelanggan_id === p.id);
      return `<div class="item" data-act="plDetail" data-id="${p.id}" style="cursor:pointer">
        <div class="thumb">${esc(U.ini(p.nama))}</div>
        <div class="main"><div class="title">${esc(p.nama)}</div>
          <div class="meta">${esc(p.telepon || "-")} · ${kd.length} kendaraan</div></div>
        <div class="right">${svg("search", "")}</div>
      </div>`;
    };
    return topbar("Pelanggan", S.data.pelanggan.length + " pelanggan",
      canEdit ? `<button class="btn btn-primary btn-sm" data-act="plNew">${svg("plus")} Baru</button>` : "") +
      `<div class="content-inner">
         <div class="search">${svg("search")}<input class="input" data-filter="pl_q" placeholder="Cari nama, telepon, atau plat" value="${esc(f.q)}"></div>
         <div class="list">${list.length ? list.map(item).join("") : emptyState("Belum ada pelanggan")}</div>
       </div>`;
  };

  ACT.plNew = () => {
    openForm({
      title: "Pelanggan Baru",
      submitLabel: "Simpan",
      fields: [
        { name: "nama", label: "Nama", required: true },
        { name: "telepon", label: "Telepon", type: "tel" },
        { name: "alamat", label: "Alamat", type: "textarea" },
        { name: "plat_nomor", label: "Plat nomor kendaraan pertama", placeholder: "Contoh: DD 1234 AB" },
        { name: "merk", label: "Merk motor", placeholder: "Honda, Yamaha..." },
        { name: "tipe", label: "Tipe motor", placeholder: "Beat, Vario..." }
      ],
      onSubmit: async (v) => {
        const p = await DB.insert("pelanggan", { nama: v.nama, telepon: v.telepon || null, alamat: v.alamat || null });
        if (v.plat_nomor) {
          await DB.insert("kendaraan", { pelanggan_id: p.id, plat_nomor: v.plat_nomor.toUpperCase(), merk: v.merk || null, tipe: v.tipe || null, tahun: null, km_terakhir: 0 });
        }
        toast("Pelanggan ditambahkan");
        await reload(["pelanggan", "kendaraan"]);
      }
    });
  };

  ACT.plDetail = (id) => {
    const p = byId("pelanggan", id);
    if (!p) return;
    const kd = S.data.kendaraan.filter((k) => k.pelanggan_id === id);
    const sv = S.data.servis.filter((s) => kd.some((k) => k.id === s.kendaraan_id))
      .sort((a, b) => String(b.tanggal_masuk).localeCompare(String(a.tanggal_masuk)));
    const canEdit = can("pelanggan.edit");
    const body = `
      <div class="card" style="margin-bottom:12px">
        <div style="font-weight:800;font-size:16px">${esc(p.nama)}</div>
        <div style="font-size:12px;color:var(--text-2);margin-top:4px">${esc(p.telepon || "-")}</div>
        <div style="font-size:12px;color:var(--text-2)">${esc(p.alamat || "-")}</div>
      </div>
      <div class="section-head"><h3>Kendaraan</h3>${canEdit ? `<a href="#" data-act="kdNew" data-id="${id}">+ Tambah</a>` : ""}</div>
      <div class="list">${kd.length ? kd.map((k) => `<div class="item">
          <div class="thumb">${svg("bike")}</div>
          <div class="main"><div class="title">${esc(k.plat_nomor)}</div>
            <div class="meta">${esc([k.merk, k.tipe, k.tahun].filter(Boolean).join(" "))} · Km ${num(k.km_terakhir)}</div>
            ${canEdit ? `<div class="actions"><button class="btn btn-ghost btn-sm" data-act="kdEdit" data-id="${k.id}">${svg("edit")} Edit</button><button class="btn btn-danger btn-sm" data-act="kdHapus" data-id="${k.id}">${svg("trash")}</button></div>` : ""}
          </div></div>`).join("") : emptyState("Belum ada kendaraan")}</div>
      <div class="section-head"><h3>Riwayat servis</h3></div>
      <div class="list">${sv.length ? sv.map((s) => {
          const k = byId("kendaraan", s.kendaraan_id) || {};
          return `<div class="item" data-act="openServis" data-id="${s.id}" style="cursor:pointer">
            <div class="main"><div class="title">${esc(s.no_servis)} · ${esc(k.plat_nomor || "-")}</div>
              <div class="meta">${fdate(s.tanggal_masuk)} · ${esc(s.keluhan || "-")}</div></div>
            <div class="right">${rp(s.total)}<div style="margin-top:4px">${badgeServis(s.status)}</div></div></div>`;
        }).join("") : emptyState("Belum ada riwayat servis")}</div>
      ${canEdit ? `<div class="sheet-foot"><button class="btn btn-ghost" data-act="plEdit" data-id="${id}">${svg("edit")} Edit</button><button class="btn btn-danger" data-act="plHapus" data-id="${id}">${svg("trash")} Hapus</button></div>` : ""}`;
    openSheet(p.nama, body);
  };

  ACT.plEdit = (id) => {
    const p = byId("pelanggan", id);
    if (!p) return;
    closeSheets();
    openForm({
      title: "Edit Pelanggan", submitLabel: "Perbarui",
      fields: [
        { name: "nama", label: "Nama", required: true, value: p.nama },
        { name: "telepon", label: "Telepon", type: "tel", value: p.telepon },
        { name: "alamat", label: "Alamat", type: "textarea", value: p.alamat }
      ],
      onSubmit: async (v) => {
        await DB.update("pelanggan", id, { nama: v.nama, telepon: v.telepon || null, alamat: v.alamat || null });
        toast("Pelanggan diperbarui");
        await reload(["pelanggan"]);
      }
    });
  };

  ACT.plHapus = async (id) => {
    const kd = S.data.kendaraan.filter((k) => k.pelanggan_id === id);
    if (kd.some((k) => S.data.servis.some((s) => s.kendaraan_id === k.id))) {
      toast("Pelanggan punya riwayat servis dan tidak bisa dihapus");
      return;
    }
    if (!confirm("Hapus pelanggan ini beserta kendaraannya?")) return;
    try {
      for (const k of kd) await DB.remove("kendaraan", k.id);
      await DB.remove("pelanggan", id);
      closeSheets();
      toast("Pelanggan dihapus");
      await reload(["pelanggan", "kendaraan"]);
    } catch (err) { toast(err.message); }
  };

  ACT.kdNew = (pelangganId) => {
    closeSheets();
    openForm({
      title: "Kendaraan Baru", submitLabel: "Simpan",
      fields: [
        { name: "plat_nomor", label: "Plat nomor", required: true, placeholder: "DD 1234 AB" },
        { name: "merk", label: "Merk" },
        { name: "tipe", label: "Tipe" },
        { name: "tahun", label: "Tahun", type: "number", min: 1980 },
        { name: "km_terakhir", label: "Km terakhir", type: "number", value: 0, min: 0 }
      ],
      onSubmit: async (v) => {
        await DB.insert("kendaraan", { pelanggan_id: pelangganId, plat_nomor: v.plat_nomor.toUpperCase(), merk: v.merk || null, tipe: v.tipe || null, tahun: v.tahun, km_terakhir: v.km_terakhir || 0 });
        toast("Kendaraan ditambahkan");
        await reload(["kendaraan"]);
      }
    });
  };

  ACT.kdEdit = (id) => {
    const k = byId("kendaraan", id);
    if (!k) return;
    closeSheets();
    openForm({
      title: "Edit Kendaraan", submitLabel: "Perbarui",
      fields: [
        { name: "plat_nomor", label: "Plat nomor", required: true, value: k.plat_nomor },
        { name: "merk", label: "Merk", value: k.merk },
        { name: "tipe", label: "Tipe", value: k.tipe },
        { name: "tahun", label: "Tahun", type: "number", value: k.tahun },
        { name: "km_terakhir", label: "Km terakhir", type: "number", value: k.km_terakhir, min: 0 }
      ],
      onSubmit: async (v) => {
        await DB.update("kendaraan", id, { plat_nomor: v.plat_nomor.toUpperCase(), merk: v.merk || null, tipe: v.tipe || null, tahun: v.tahun, km_terakhir: v.km_terakhir || 0 });
        toast("Kendaraan diperbarui");
        await reload(["kendaraan"]);
      }
    });
  };

  ACT.kdHapus = async (id) => {
    if (S.data.servis.some((s) => s.kendaraan_id === id)) { toast("Kendaraan punya riwayat servis dan tidak bisa dihapus"); return; }
    if (!confirm("Hapus kendaraan ini?")) return;
    try {
      await DB.remove("kendaraan", id);
      toast("Kendaraan dihapus");
      await reload(["kendaraan"]);
    } catch (err) { toast(err.message); }
  };

  /* =====================================================
     SUPPLIER (admin)
     ===================================================== */
  PAGES.supplier = () => {
    const f = F("sup", { q: "" });
    const q = f.q.toLowerCase();
    const list = S.data.supplier.filter((s) => !q || [s.nama, s.telepon].some((x) => String(x || "").toLowerCase().includes(q)))
      .sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    const item = (s) => `<div class="item" data-act="supDetail" data-id="${s.id}" style="cursor:pointer">
        <div class="thumb">${svg("truck")}</div>
        <div class="main"><div class="title">${esc(s.nama)}</div><div class="meta">${esc(s.telepon || "-")} · ${esc(s.alamat || "-")}</div></div></div>`;
    return topbar("Supplier", S.data.supplier.length + " supplier",
      can("supplier.edit") ? `<button class="btn btn-primary btn-sm" data-act="supNew">${svg("plus")} Baru</button>` : "") +
      `<div class="content-inner">
         <div class="search">${svg("search")}<input class="input" data-filter="sup_q" placeholder="Cari nama atau telepon" value="${esc(f.q)}"></div>
         <div class="list">${list.length ? list.map(item).join("") : emptyState("Belum ada supplier")}</div>
       </div>`;
  };

  function supForm(title, row, onDone) {
    openForm({
      title, submitLabel: "Simpan",
      fields: [
        { name: "nama", label: "Nama supplier", required: true, value: row ? row.nama : "" },
        { name: "telepon", label: "Telepon", type: "tel", value: row ? row.telepon : "" },
        { name: "alamat", label: "Alamat", type: "textarea", value: row ? row.alamat : "" }
      ],
      onSubmit: async (v) => {
        const data = { nama: v.nama, telepon: v.telepon || null, alamat: v.alamat || null };
        if (row) await DB.update("supplier", row.id, data);
        else await DB.insert("supplier", data);
        toast("Supplier disimpan");
        await reload(["supplier"]);
        if (onDone) onDone();
      }
    });
  }
  ACT.supNew = () => supForm("Supplier Baru", null);
  ACT.supDetail = (id) => {
    const s = byId("supplier", id);
    if (!s) return;
    const po = S.data.pengadaan.filter((p) => p.supplier_id === id).sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
    const body = `<div class="card" style="margin-bottom:12px">
        <div style="font-weight:800;font-size:16px">${esc(s.nama)}</div>
        <div style="font-size:12px;color:var(--text-2);margin-top:4px">${esc(s.telepon || "-")}</div>
        <div style="font-size:12px;color:var(--text-2)">${esc(s.alamat || "-")}</div></div>
      <div class="section-head"><h3>Riwayat pengadaan</h3></div>
      <div class="list">${po.length ? po.map((p) => `<div class="item" data-act="pgDetail" data-id="${p.id}" style="cursor:pointer">
          <div class="main"><div class="title">${esc(p.no_po)}</div><div class="meta">${fdate(p.tanggal)}</div></div>
          <div class="right">${rp(p.total)}</div></div>`).join("") : emptyState("Belum ada pengadaan dari supplier ini")}</div>
      <div class="sheet-foot"><button class="btn btn-ghost" data-act="supEdit" data-id="${id}">${svg("edit")} Edit</button><button class="btn btn-danger" data-act="supHapus" data-id="${id}">${svg("trash")} Hapus</button></div>`;
    openSheet(s.nama, body);
  };
  ACT.supEdit = (id) => { closeSheets(); supForm("Edit Supplier", byId("supplier", id)); };
  ACT.supHapus = async (id) => {
    if (S.data.pengadaan.some((p) => p.supplier_id === id)) { toast("Supplier punya riwayat pengadaan dan tidak bisa dihapus"); return; }
    if (!confirm("Hapus supplier ini?")) return;
    try {
      await DB.remove("supplier", id);
      closeSheets();
      toast("Supplier dihapus");
      await reload(["supplier"]);
    } catch (err) { toast(err.message); }
  };

  /* =====================================================
     LAPORAN (admin)
     ===================================================== */
  PAGES.laporan = () => {
    const f = F("lap", { dari: "", sampai: "", jenis: "servis" });
    const d = S.data;
    const inRange = (tgl) => {
      const t = String(tgl || "").slice(0, 10);
      return (!f.dari || t >= f.dari) && (!f.sampai || t <= f.sampai);
    };

    const servisSel = d.servis.filter((s) => (s.status === "selesai" || s.status === "diambil") && inRange(s.tanggal_selesai || s.tanggal_masuk));
    const pembelian = d.pengadaan.filter((p) => p.status === "diterima" || p.status === "diterima sebagian").filter((p) => inRange(p.tanggal));
    const itemServis = d.servis_item.filter((i) => servisSel.some((s) => s.id === i.servis_id));
    const omzetServis = servisSel.reduce((a, s) => a + Number(s.total || 0), 0);
    const modalSparepart = itemServis.filter((i) => i.tipe === "sparepart").reduce((a, i) => {
      const sp = byId("sparepart", i.sparepart_id);
      return a + (sp ? Number(sp.harga_beli || 0) * Number(i.qty || 0) : 0);
    }, 0);
    const jasa = itemServis.filter((i) => i.tipe === "jasa").reduce((a, i) => a + Number(i.subtotal || 0), 0);
    const sparepartJual = itemServis.filter((i) => i.tipe === "sparepart").reduce((a, i) => a + Number(i.subtotal || 0), 0);
    const laba = omzetServis - modalSparepart;
    const belanja = pembelian.reduce((a, p) => a + Number(p.total || 0), 0);

    const stokNilai = d.sparepart.reduce((a, sp) => a + Number(sp.stok || 0) * Number(sp.harga_beli || 0), 0);
    const menipis = d.sparepart.filter((sp) => Number(sp.stok) <= Number(sp.stok_minimum));

    // Sparepart terlaris dari servis
    const topMap = {};
    itemServis.filter((i) => i.tipe === "sparepart").forEach((i) => { topMap[i.nama_item] = (topMap[i.nama_item] || 0) + Number(i.qty || 0); });
    const top = Object.entries(topMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxTop = top.length ? top[0][1] : 1;

    const jenisChip = [["servis", "Servis"], ["pengadaan", "Pengadaan"], ["stok", "Stok"]]
      .map(([k, l]) => `<button class="chip ${f.jenis === k ? "active" : ""}" data-act="lapJenis" data-id="${k}">${l}</button>`).join("");

    let body = "";
    if (f.jenis === "servis") {
      body = `
        <div class="kpi-row">
          <div class="card stat"><div class="k">Omzet servis</div><div class="v" style="font-size:16px">${rp(omzetServis)}</div></div>
          <div class="card stat"><div class="k">Jumlah servis selesai</div><div class="v">${servisSel.length}</div></div>
          <div class="card stat"><div class="k">Pendapatan jasa</div><div class="v" style="font-size:16px">${rp(jasa)}</div></div>
          <div class="card stat"><div class="k">Penjualan sparepart</div><div class="v" style="font-size:16px">${rp(sparepartJual)}</div></div>
        </div>
        <div class="card" style="margin-bottom:12px">
          <div style="font-weight:700">Laba kotor (perkiraan)</div>
          <div style="font-size:12px;color:var(--text-2)">Omzet servis dikurangi harga beli sparepart yang dipakai</div>
          <div style="font-size:22px;font-weight:800;color:${laba >= 0 ? "var(--success)" : "var(--danger)"};margin-top:6px">${rp(laba)}</div>
        </div>
        <div class="section-head"><h3>Sparepart paling sering dipakai</h3></div>
        <div class="list">${top.length ? top.map(([nama, q]) => `<div class="card">
            <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600"><span>${esc(nama)}</span><span>${num(q)}</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((q / maxTop) * 100)}%"></div></div></div>`).join("") : emptyState("Belum ada data pemakaian")}</div>`;
    } else if (f.jenis === "pengadaan") {
      body = `
        <div class="kpi-row">
          <div class="card stat"><div class="k">Total belanja sparepart</div><div class="v" style="font-size:16px">${rp(belanja)}</div></div>
          <div class="card stat"><div class="k">PO diterima</div><div class="v">${pembelian.length}</div></div>
        </div>
        <div class="list">${pembelian.length ? pembelian.map((p) => {
          const sup = byId("supplier", p.supplier_id) || {};
          return `<div class="item" data-act="pgDetail" data-id="${p.id}" style="cursor:pointer">
            <div class="main"><div class="title">${esc(p.no_po)}</div><div class="meta">${esc(sup.nama || "-")} · ${fdate(p.tanggal)}</div></div>
            <div class="right">${rp(p.total)}</div></div>`;
        }).join("") : emptyState("Belum ada penerimaan barang pada periode ini")}</div>`;
    } else {
      body = `
        <div class="kpi-row">
          <div class="card stat"><div class="k">Nilai stok (harga beli)</div><div class="v" style="font-size:16px">${rp(stokNilai)}</div></div>
          <div class="card stat"><div class="k">Stok menipis</div><div class="v" style="color:${menipis.length ? "var(--danger)" : "inherit"}">${menipis.length}</div></div>
        </div>
        <div class="list">${d.sparepart.length ? d.sparepart.slice().sort((a, b) => String(a.nama).localeCompare(String(b.nama))).map((sp) => `
          <div class="item" data-act="spDetail" data-id="${sp.id}" style="cursor:pointer">
            <div class="main"><div class="title">${esc(sp.nama)}</div><div class="meta">${esc(sp.kode || "-")} · min ${num(sp.stok_minimum)}</div></div>
            <div class="right" style="color:${Number(sp.stok) <= Number(sp.stok_minimum) ? "var(--danger)" : "inherit"}">${num(sp.stok)} ${esc(sp.satuan || "")}</div></div>`).join("") : emptyState("Belum ada sparepart")}</div>`;
    }

    return topbar("Laporan", "Periode " + (f.dari || "awal") + " s/d " + (f.sampai || "hari ini"), '<button type="button" class="btn btn-primary btn-sm" data-act="lapCetak">' + svg("printer") + ' PDF</button>') +
      `<div class="content-inner">
         <div class="row2" style="margin-bottom:10px">
           <div class="field" style="margin:0"><label for="lap_dari">Dari</label><input class="input" type="date" id="lap_dari" value="${esc(f.dari)}" data-change="lapDari"></div>
           <div class="field" style="margin:0"><label for="lap_sampai">Sampai</label><input class="input" type="date" id="lap_sampai" value="${esc(f.sampai)}" data-change="lapSampai"></div>
         </div>
         <div class="chips">${jenisChip}</div>
         ${body}
       </div>`;
  };
  ACT.lapJenis = (id) => { F("lap", {}).jenis = id; renderPage(); };
  ACT.lapDari = (v) => { F("lap", {}).dari = v; renderPage(); };
  ACT.lapSampai = (v) => { F("lap", {}).sampai = v; renderPage(); };

  /* =====================================================
     STAF & PENGGUNA (admin)
     ===================================================== */
  PAGES.staf = () => {
    const list = S.data.staff.slice().sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    const item = (s) => `<div class="item">
        <div class="thumb">${esc(U.ini(s.nama))}</div>
        <div class="main"><div class="title">${esc(s.nama)} ${s.aktif ? "" : "(nonaktif)"}</div>
          <div class="meta">@${esc(s.username)} · ${esc(ROLE_LABEL[s.role] || s.role)}</div>
          <div class="actions">
            <button class="btn btn-ghost btn-sm" data-act="stEdit" data-id="${s.id}">${svg("edit")} Edit</button>
            <button class="btn btn-ghost btn-sm" data-act="stPass" data-id="${s.id}">Ganti password</button>
          </div></div></div>`;
    return topbar("Pengguna & Staf", list.length + " staf",
      `<button class="btn btn-primary btn-sm" data-act="stNew">${svg("plus")} Tambah</button>`) +
      `<div class="content-inner">
         <div class="card" style="margin-bottom:12px;font-size:12px;color:var(--text-2)">
           Admin login memakai email dan password Supabase Auth (dikelola di dashboard Supabase). Staf (kasir/mekanik) login dengan username di sini.
         </div>
         <div class="list">${list.length ? list.map(item).join("") : emptyState("Belum ada staf")}</div>
       </div>`;
  };

  ACT.stNew = () => {
    openForm({
      title: "Staf Baru", submitLabel: "Buat Akun",
      fields: [
        { name: "nama", label: "Nama lengkap", required: true },
        { name: "username", label: "Username", required: true, autocomplete: "off" },
        { name: "password", label: "Password awal", type: "password", required: true, autocomplete: "new-password" },
        { name: "role", label: "Peran", type: "select", value: "kasir", options: [{ value: "kasir", label: "Kasir" }, { value: "mekanik", label: "Mekanik" }] }
      ],
      onSubmit: async (v) => {
        if (v.password.length < 6) throw new Error("Password minimal 6 karakter");
        await DB.createStaff(v.username.trim(), v.password, v.nama, v.role);
        toast("Akun staf dibuat");
        await reload(["staff"]);
      }
    });
  };

  ACT.stEdit = (id) => {
    const s = byId("staff", id);
    if (!s) return;
    openForm({
      title: "Edit Staf", submitLabel: "Perbarui",
      fields: [
        { name: "nama", label: "Nama lengkap", required: true, value: s.nama },
        { name: "role", label: "Peran", type: "select", value: s.role, options: [{ value: "kasir", label: "Kasir" }, { value: "mekanik", label: "Mekanik" }] },
        { name: "aktif", label: "Akun aktif", type: "checkbox", value: s.aktif }
      ],
      onSubmit: async (v) => {
        await DB.update("staff", id, { nama: v.nama, role: v.role, aktif: v.aktif });
        toast("Staf diperbarui");
        await reload(["staff"]);
      }
    });
  };

  ACT.stPass = (id) => {
    openForm({
      title: "Ganti Password", submitLabel: "Simpan",
      fields: [{ name: "password", label: "Password baru", type: "password", required: true, autocomplete: "new-password" }],
      onSubmit: async (v) => {
        if (v.password.length < 6) throw new Error("Password minimal 6 karakter");
        await DB.setStaffPassword(id, v.password);
        toast("Password diganti");
      }
    });
  };

  /* =====================================================
     LAINNYA (menu hub)
     ===================================================== */
  PAGES.lainnya = () => {
    const r = role();
    const items = [
      ["pelanggan", "Pelanggan & Kendaraan", "Data pelanggan dan plat motor", "user", ["admin", "kasir", "mekanik"]],
      ["supplier", "Supplier", "Daftar pemasok sparepart", "truck", ["admin"]],
      ["laporan", "Laporan", "Omzet, laba kotor, belanja, stok", "chart", ["admin"]],
      ["staf", "Pengguna & Staf", "Kelola akun kasir dan mekanik", "users", ["admin"]],
      ["pengaturan", "Pengaturan Bengkel", "Nama, logo, dan data pada nota", "building", ["admin"]],
      ["opname", "Stok Opname", "Hitung fisik dan selisih stok", "clipboard", ["admin", "kasir"]]
    ].filter((x) => x[4].includes(r));
    const menu = items.map(([key, title, desc, ic]) => `<div class="item" data-act="go" data-id="${key}" style="cursor:pointer">
        <div class="thumb">${svg(ic)}</div>
        <div class="main"><div class="title">${esc(title)}</div><div class="meta">${esc(desc)}</div></div>
        <div class="right" style="color:var(--muted)">&rsaquo;</div></div>`).join("");
    return topbar("Lainnya", S.session.nama + " · " + (U.ROLE_LABEL[r] || r),
      `<button class="btn btn-ghost btn-sm" data-act="logout">Keluar</button>`) +
      `<div class="content-inner"><div class="list">${menu}</div>
         <div class="card" style="margin-top:16px;font-size:12px;color:var(--text-2)">
           <b>Cara pakai singkat:</b> buat servis baru di menu Servis, tambahkan jasa atau sparepart, lalu ubah status sampai "Diambil". Stok berkurang otomatis saat servis selesai, dan bertambah saat barang pengadaan diterima.
         </div></div>`;
  };
})();

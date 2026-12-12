/* =====================================================
   HALAMAN: SERVIS (antrean, detail, item, status) & PENGADAAN (PO ke supplier)
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, PAGES, ACT, DB, svg, esc, rp, num, fdate, today, noBaru, topbar, emptyState, badge, badgeServis, byId, role, can, reload, renderPage, toast, openForm, closeSheets, STATUS_SERVIS, STATUS_PO, BADGE_PO } = U;

  const F = (k, d) => S.filter[k] || (S.filter[k] = d);

  /* ---------- Aturan status servis ---------- */
  const NEXT = { antre: "dikerjakan", dikerjakan: "selesai", selesai: "diambil" };
  const NEXT_LABEL = { dikerjakan: "Mulai dikerjakan", selesai: "Tandai selesai", diambil: "Tandai sudah diambil" };
  const canMove = (to) => (to === "diambil" ? ["admin", "kasir"].includes(role()) : can("servis.edit"));
  const canCreateServis = () => ["admin", "kasir"].includes(role());

  // Hitung ulang total servis dari item (dipakai setelah tambah/hapus item)
  async function recalcServis(servisId) {
    const items = (await DB.list("servis_item")).filter((i) => i.servis_id === servisId);
    const total = items.reduce((a, i) => a + Number(i.subtotal || 0), 0);
    await DB.update("servis", servisId, { total });
  }

  /* ---------- Daftar servis ---------- */
  PAGES.servis = () => {
    const f = F("sv", { q: "", chip: "all" });
    const q = f.q.toLowerCase();
    const list = S.data.servis
      .filter((s) => {
        const kd = byId("kendaraan", s.kendaraan_id) || {};
        const hay = [s.no_servis, kd.plat_nomor, kd.merk, s.keluhan].join(" ").toLowerCase();
        return (!q || hay.includes(q)) && (f.chip === "all" || s.status === f.chip);
      })
      .sort((a, b) => String(b.tanggal_masuk).localeCompare(String(a.tanggal_masuk)));
    const chips = [["all", "Semua"], ["antre", "Antre"], ["dikerjakan", "Dikerjakan"], ["selesai", "Selesai"], ["diambil", "Diambil"]]
      .map(([k, l]) => `<button class="chip ${f.chip === k ? "active" : ""}" data-act="svChip" data-id="${k}">${l}</button>`).join("");
    const addBtn = canCreateServis() ? `<button class="btn btn-primary btn-sm" data-act="servisNew">${svg("plus")} Baru</button>` : "";
    return topbar("Servis", S.data.servis.length + " servis", addBtn) +
      `<div class="content-inner">
         <div class="search">${svg("search")}<input class="input" data-filter="sv_q" placeholder="Cari plat, nomor servis, keluhan" value="${esc(f.q)}"></div>
         <div class="chips">${chips}</div>
         <div class="list">${list.length ? list.map(U.servisItemHtml).join("") : emptyState("Belum ada servis")}</div>
       </div>`;
  };
  ACT.svChip = (id) => { F("sv", {}).chip = id; renderPage(); };

  /* ---------- Servis baru ---------- */
  ACT.servisNew = () => {
    if (!canCreateServis()) { toast("Hanya admin dan kasir yang bisa membuat servis"); return; }
    if (!S.data.kendaraan.length) {
      toast("Tambahkan pelanggan dan kendaraan dulu");
      U.go("pelanggan");
      return;
    }
    const opts = S.data.kendaraan.map((k) => {
      const p = byId("pelanggan", k.pelanggan_id);
      return { value: k.id, label: k.plat_nomor + " - " + (k.merk || "") + " " + (k.tipe || "") + (p ? " (" + p.nama + ")" : "") };
    });
    openForm({
      title: "Servis Baru",
      submitLabel: "Buat Servis",
      fields: [
        { name: "kendaraan_id", label: "Kendaraan", type: "select", options: opts, value: opts[0].value, required: true },
        { name: "keluhan", label: "Keluhan", type: "textarea", placeholder: "Contoh: ganti oli, rem bunyi" },
        { name: "km_masuk", label: "Kilometer masuk", type: "number", min: 0 }
      ],
      onSubmit: async (v) => {
        const row = await DB.insert("servis", {
          no_servis: noBaru("SRV"),
          kendaraan_id: v.kendaraan_id,
          keluhan: v.keluhan || null,
          km_masuk: v.km_masuk,
          status: "antre",
          tanggal_masuk: new Date().toISOString(),
          total: 0,
          // Admin login via Supabase Auth tidak ada di tabel staff, jadi dibuat_oleh dikosongkan
          dibuat_oleh: role() === "admin" ? null : S.session.id
        });
        if (v.km_masuk != null) await DB.update("kendaraan", v.kendaraan_id, { km_terakhir: v.km_masuk });
        toast("Servis dibuat");
        await reload(["servis", "kendaraan"]);
        U.go("servis-detail", { id: row.id });
      }
    });
  };

  ACT.openServis = (id) => { closeSheets(); U.go("servis-detail", { id }); };

  /* ---------- Detail servis ---------- */
  PAGES["servis-detail"] = () => {
    const back = `<button class="btn btn-ghost btn-sm" data-act="go" data-id="servis">&larr; Kembali</button>`;
    const sv = byId("servis", S.params.id);
    if (!sv) return topbar("Servis", "", back) + emptyState("Data servis tidak ditemukan");

    const kd = byId("kendaraan", sv.kendaraan_id) || {};
    const pl = byId("pelanggan", kd.pelanggan_id) || {};
    const items = S.data.servis_item.filter((i) => i.servis_id === sv.id);
    const total = items.reduce((a, i) => a + Number(i.subtotal || 0), 0);
    const editable = can("servis.edit") && (sv.status === "antre" || sv.status === "dikerjakan");
    const nxt = NEXT[sv.status];
    const statusBtn = nxt && canMove(nxt)
      ? `<button class="btn btn-primary btn-block" data-act="svStatus" data-id="${sv.id}" data-status="${nxt}">${NEXT_LABEL[nxt]}</button>`
      : "";

    const itemsHtml = items.length
      ? items.map((i) => `<div class="item">
            <div class="thumb">${svg(i.tipe === "jasa" ? "wrench" : "box")}</div>
            <div class="main">
              <div class="title">${esc(i.nama_item)}</div>
              <div class="meta">${i.tipe === "jasa" ? "Jasa" : "Sparepart"} · ${num(i.qty)} x ${rp(i.harga)}</div>
              ${editable ? `<div class="actions"><button class="btn btn-danger btn-sm" data-act="svDelItem" data-id="${i.id}" data-sv="${sv.id}">${svg("trash")} Hapus</button></div>` : ""}
            </div>
            <div class="right">${rp(i.subtotal)}</div>
          </div>`).join("")
      : emptyState("Belum ada jasa atau sparepart");

    return topbar(sv.no_servis, "", back) +
      `<div class="content-inner">
         <div class="card" style="margin-bottom:12px">
           <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
             <div>
               <div style="font-weight:800;font-size:16px">${esc(kd.plat_nomor || "-")}</div>
               <div style="font-size:12px;color:var(--text-2)">${esc([kd.merk, kd.tipe, kd.tahun].filter(Boolean).join(" "))}</div>
             </div>
             ${badgeServis(sv.status)}
           </div>
           <div class="row2" style="margin-top:12px;font-size:12px">
             <div><div style="color:var(--text-2)">Pelanggan</div><div style="font-weight:700">${esc(pl.nama || "-")}</div><div>${esc(pl.telepon || "")}</div></div>
             <div><div style="color:var(--text-2)">Km masuk</div><div style="font-weight:700">${num(sv.km_masuk)}</div><div style="color:var(--text-2)">Masuk ${fdate(sv.tanggal_masuk)}</div></div>
           </div>
           <div style="margin-top:12px;font-size:13px"><span style="color:var(--text-2)">Keluhan:</span> ${esc(sv.keluhan || "-")}</div>
         </div>
         ${statusBtn ? `<div style="margin-bottom:12px">${statusBtn}</div>` : ""}
         <div class="section-head"><h3>Rincian pengerjaan</h3>${editable ? `<a href="#" data-act="svAddItem" data-id="${sv.id}">+ Tambah</a>` : ""}</div>
         <div class="list">${itemsHtml}</div>
         <div class="total-bar"><span>Total</span><span>${rp(total)}</span></div>
         <div style="display:flex;gap:8px;margin-top:8px">
           <button class="btn btn-primary" style="flex:1" data-act="svCetak" data-id="${sv.id}">${svg("printer")} Cetak nota</button>
           <button class="btn btn-ghost" style="flex:1" data-act="svShare" data-id="${sv.id}">${svg("share")} Bagikan</button>
           ${["admin", "kasir"].includes(role()) ? `<button class="btn btn-danger" data-act="svHapus" data-id="${sv.id}">${svg("trash")}</button>` : ""}
         </div>
       </div>`;
  };

  ACT.svStatus = async (id, el) => {
    const to = el.dataset.status;
    if (!canMove(to)) { toast("Peran Anda tidak bisa mengubah ke status ini"); return; }
    if (to === "selesai") {
      // Cegah stok minus: cek ketersediaan sparepart sebelum servis ditandai selesai
      const kurang = S.data.servis_item
        .filter((i) => i.servis_id === id && i.tipe === "sparepart" && i.sparepart_id)
        .map((i) => ({ i, sp: byId("sparepart", i.sparepart_id) }))
        .filter(({ i, sp }) => sp && Number(sp.stok) < Number(i.qty));
      if (kurang.length) { toast("Stok kurang: " + kurang.map((x) => x.sp.nama).join(", ")); return; }
    }
    try {
      await DB.update("servis", id, { status: to });
      toast("Status: " + STATUS_SERVIS[to]);
      await reload(["servis", "sparepart", "mutasi_stok"]);
    } catch (err) { toast(err.message); }
  };

  ACT.svAddItem = (id) => {
    const sv = byId("servis", id);
    if (!sv) return;
    if (!(sv.status === "antre" || sv.status === "dikerjakan")) { toast("Item hanya bisa ditambah sebelum servis selesai"); return; }
    const spOpts = [{ value: "", label: "Jasa (tanpa sparepart)" }]
      .concat(S.data.sparepart.map((sp) => ({ value: sp.id, label: sp.nama + " (stok " + sp.stok + ")" })));
    openForm({
      title: "Tambah Jasa / Sparepart",
      submitLabel: "Tambahkan",
      fields: [
        { name: "sparepart_id", label: "Sparepart (kosongkan jika jasa)", type: "select", options: spOpts, value: "" },
        { name: "nama_item", label: "Nama jasa (jika bukan sparepart)", placeholder: "Contoh: Servis rutin" },
        { name: "qty", label: "Jumlah", type: "number", required: true, value: 1, min: 1 },
        { name: "harga", label: "Harga satuan (Rp), kosongkan = harga jual", type: "number", min: 0 }
      ],
      onSubmit: async (v) => {
        if (v.qty == null || v.qty < 1) throw new Error("Jumlah minimal 1");
        const isSp = !!v.sparepart_id;
        let nama = v.nama_item;
        let harga = v.harga;
        let sp = null;
        if (isSp) {
          sp = byId("sparepart", v.sparepart_id);
          if (!sp) throw new Error("Sparepart tidak ditemukan");
          if (v.qty > Number(sp.stok)) throw new Error("Stok tidak cukup (tersedia " + sp.stok + ")");
          nama = sp.nama;
          if (harga == null) harga = sp.harga_jual;
        } else if (!nama) {
          throw new Error("Isi nama jasa");
        }
        if (harga == null) harga = 0;
        await DB.insert("servis_item", {
          servis_id: id,
          tipe: isSp ? "sparepart" : "jasa",
          sparepart_id: isSp ? sp.id : null,
          nama_item: nama,
          qty: v.qty,
          harga: harga,
          subtotal: v.qty * harga
        });
        await recalcServis(id);
        toast("Item ditambahkan");
        await reload(["servis", "servis_item"]);
      }
    });
  };

  ACT.svDelItem = async (id, el) => {
    if (!confirm("Hapus item ini dari servis?")) return;
    try {
      await DB.remove("servis_item", id);
      await recalcServis(el.dataset.sv);
      toast("Item dihapus");
      await reload(["servis", "servis_item"]);
    } catch (err) { toast(err.message); }
  };

  ACT.svShare = async (id) => {
    const sv = byId("servis", id);
    if (!sv) return;
    const kd = byId("kendaraan", sv.kendaraan_id) || {};
    const items = S.data.servis_item.filter((i) => i.servis_id === id);
    const total = items.reduce((a, i) => a + Number(i.subtotal || 0), 0);
    const lines = items.map((i) => "- " + i.nama_item + " (" + i.qty + " x " + rp(i.harga) + ") = " + rp(i.subtotal)).join("\n");
    const text = "NOTA " + sv.no_servis + "\nPlat: " + (kd.plat_nomor || "-") + "\nTanggal: " + fdate(sv.tanggal_masuk) +
      "\n\n" + (lines || "-") + "\n\nTOTAL: " + rp(total) + "\nTerima kasih.";
    try {
      if (navigator.share) await navigator.share({ text });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(text); toast("Nota disalin ke papan klip"); }
      else toast("Browser ini tidak mendukung berbagi");
    } catch (err) { /* dibatalkan pengguna */ }
  };

  ACT.svHapus = async (id) => {
    if (!confirm("Hapus servis ini beserta seluruh itemnya?")) return;
    try {
      const items = S.data.servis_item.filter((i) => i.servis_id === id);
      for (const i of items) await DB.remove("servis_item", i.id);
      await DB.remove("servis", id);
      toast("Servis dihapus");
      await reload(["servis", "servis_item"]);
      U.go("servis");
    } catch (err) { toast(err.message); }
  };

  /* =====================================================
     PENGADAAN (hanya admin)
     ===================================================== */
  const PO_CHIPS = [["all", "Semua"], ["draft", "Draft"], ["dipesan", "Dipesan"], ["diterima sebagian", "Sebagian"], ["diterima", "Diterima"]];

  async function recalcPO(poId) {
    const items = (await DB.list("pengadaan_item")).filter((i) => i.pengadaan_id === poId);
    const total = items.reduce((a, i) => a + Number(i.qty_pesan || 0) * Number(i.harga_beli || 0), 0);
    await DB.update("pengadaan", poId, { total });
  }
  async function syncPOStatus(poId) {
    const items = (await DB.list("pengadaan_item")).filter((i) => i.pengadaan_id === poId);
    if (!items.length) return;
    const semua = items.every((i) => Number(i.qty_terima) >= Number(i.qty_pesan));
    const sebagian = items.some((i) => Number(i.qty_terima) > 0);
    const status = semua ? "diterima" : sebagian ? "diterima sebagian" : "dipesan";
    await DB.update("pengadaan", poId, { status });
  }

  PAGES.pengadaan = () => {
    const f = F("pg", { q: "", chip: "all" });
    const q = f.q.toLowerCase();
    const list = S.data.pengadaan
      .filter((p) => {
        const sup = byId("supplier", p.supplier_id) || {};
        return (!q || [p.no_po, sup.nama].some((x) => String(x || "").toLowerCase().includes(q))) &&
          (f.chip === "all" || p.status === f.chip);
      })
      .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
    const chips = PO_CHIPS.map(([k, l]) => `<button class="chip ${f.chip === k ? "active" : ""}" data-act="pgChip" data-id="${k}">${l}</button>`).join("");
    const item = (p) => {
      const sup = byId("supplier", p.supplier_id) || {};
      return `<div class="item" data-act="pgDetail" data-id="${p.id}" style="cursor:pointer">
        <div class="thumb">${svg("truck")}</div>
        <div class="main"><div class="title">${esc(p.no_po)}</div><div class="meta">${esc(sup.nama || "-")} · ${fdate(p.tanggal)}</div></div>
        <div class="right">${rp(p.total)}<div style="margin-top:4px">${badge(BADGE_PO[p.status] || "", STATUS_PO[p.status] || p.status)}</div></div>
      </div>`;
    };
    return topbar("Pengadaan", S.data.pengadaan.length + " pesanan",
      `<button class="btn btn-primary btn-sm" data-act="pgNew">${svg("plus")} Baru</button>`) +
      `<div class="content-inner">
         <div class="search">${svg("search")}<input class="input" data-filter="pg_q" placeholder="Cari nomor PO atau supplier" value="${esc(f.q)}"></div>
         <div class="chips">${chips}</div>
         <div class="list">${list.length ? list.map(item).join("") : emptyState("Belum ada pengadaan")}</div>
       </div>`;
  };
  ACT.pgChip = (id) => { F("pg", {}).chip = id; renderPage(); };
  ACT.pgDetail = (id) => { closeSheets(); U.go("pengadaan-detail", { id }); };

  ACT.pgNew = () => {
    if (!S.data.supplier.length) { toast("Tambahkan supplier dulu"); U.go("supplier"); return; }
    openForm({
      title: "Pengadaan Baru",
      submitLabel: "Buat PO",
      fields: [
        { name: "supplier_id", label: "Supplier", type: "select", required: true, options: S.data.supplier.map((s) => ({ value: s.id, label: s.nama })), value: S.data.supplier[0].id },
        { name: "tanggal", label: "Tanggal", type: "date", value: today() }
      ],
      onSubmit: async (v) => {
        const row = await DB.insert("pengadaan", { no_po: noBaru("PO"), supplier_id: v.supplier_id, tanggal: v.tanggal, status: "draft", total: 0 });
        await reload(["pengadaan"]);
        U.go("pengadaan-detail", { id: row.id });
      }
    });
  };

  PAGES["pengadaan-detail"] = () => {
    const back = `<button class="btn btn-ghost btn-sm" data-act="go" data-id="pengadaan">&larr; Kembali</button>`;
    const p = byId("pengadaan", S.params.id);
    if (!p) return topbar("Pengadaan", "", back) + emptyState("Data pengadaan tidak ditemukan");
    const sup = byId("supplier", p.supplier_id) || {};
    const items = S.data.pengadaan_item.filter((i) => i.pengadaan_id === p.id);
    const editable = can("pengadaan.edit");
    const canReceive = editable && p.status !== "draft" && p.status !== "diterima";
    const addOk = editable && p.status !== "diterima";
    const total = items.reduce((a, i) => a + Number(i.qty_pesan || 0) * Number(i.harga_beli || 0), 0);

    const actions = editable
      ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">
           ${p.status === "draft" ? `<button class="btn btn-primary" style="flex:1" data-act="pgStatus" data-id="${p.id}" data-status="dipesan">Tandai dipesan ke supplier</button>` : ""}
           ${addOk ? `<button class="btn btn-ghost" data-act="pgAddItem" data-id="${p.id}">${svg("plus")} Item</button>` : ""}
           ${p.status === "draft" ? `<button class="btn btn-danger" data-act="pgHapus" data-id="${p.id}">${svg("trash")}</button>` : ""}
         </div>`
      : "";

    const itemsHtml = items.length
      ? items.map((i) => {
          const sp = byId("sparepart", i.sparepart_id) || {};
          const sisa = Number(i.qty_pesan) - Number(i.qty_terima);
          return `<div class="item">
            <div class="thumb">${esc(U.ini(sp.nama))}</div>
            <div class="main">
              <div class="title">${esc(sp.nama || "-")}</div>
              <div class="meta">Pesan ${num(i.qty_pesan)} · Terima ${num(i.qty_terima)} · ${rp(i.harga_beli)}/${esc(sp.satuan || "pcs")}</div>
              <div class="actions">
                ${canReceive && sisa > 0 ? `<button class="btn btn-primary btn-sm" data-act="pgTerima" data-id="${i.id}" data-pg="${p.id}">Terima barang</button>` : ""}
                ${editable && p.status === "draft" ? `<button class="btn btn-danger btn-sm" data-act="pgDelItem" data-id="${i.id}" data-pg="${p.id}">${svg("trash")}</button>` : ""}
              </div>
            </div>
            <div class="right">${rp(Number(i.qty_pesan) * Number(i.harga_beli))}</div>
          </div>`;
        }).join("")
      : emptyState("Belum ada item. Tambahkan sparepart yang dipesan.");

    return topbar(p.no_po, "", back) +
      `<div class="content-inner">
         <div class="card">
           <div class="row2" style="font-size:12px">
             <div><div style="color:var(--text-2)">Supplier</div><div style="font-weight:700">${esc(sup.nama || "-")}</div><div>${esc(sup.telepon || "")}</div></div>
             <div><div style="color:var(--text-2)">Tanggal</div><div style="font-weight:700">${fdate(p.tanggal)}</div>
               <div style="margin-top:4px">${badge(BADGE_PO[p.status] || "", STATUS_PO[p.status] || p.status)}</div></div>
           </div>
         </div>
         ${actions}
         <div class="section-head"><h3>Item pesanan</h3></div>
         <div class="list">${itemsHtml}</div>
         <div class="total-bar"><span>Total pesanan</span><span>${rp(total)}</span></div>
       </div>`;
  };

  ACT.pgStatus = async (id, el) => {
    try {
      await DB.update("pengadaan", id, { status: el.dataset.status });
      toast("Status diperbarui");
      await reload(["pengadaan"]);
    } catch (err) { toast(err.message); }
  };

  ACT.pgAddItem = (id) => {
    if (!S.data.sparepart.length) { toast("Tambahkan sparepart dulu"); return; }
    openForm({
      title: "Tambah Item Pesanan",
      submitLabel: "Tambahkan",
      fields: [
        { name: "sparepart_id", label: "Sparepart", type: "select", required: true, options: S.data.sparepart.map((sp) => ({ value: sp.id, label: sp.nama + (sp.kode ? " (" + sp.kode + ")" : "") })), value: S.data.sparepart[0].id },
        { name: "qty_pesan", label: "Jumlah dipesan", type: "number", required: true, min: 1, value: 1 },
        { name: "harga_beli", label: "Harga beli satuan (Rp), kosongkan = harga master", type: "number", min: 0 }
      ],
      onSubmit: async (v) => {
        const sp = byId("sparepart", v.sparepart_id);
        const harga = v.harga_beli == null ? Number(sp.harga_beli || 0) : v.harga_beli;
        await DB.insert("pengadaan_item", { pengadaan_id: id, sparepart_id: v.sparepart_id, qty_pesan: v.qty_pesan, qty_terima: 0, harga_beli: harga });
        await recalcPO(id);
        toast("Item ditambahkan");
        await reload(["pengadaan", "pengadaan_item"]);
      }
    });
  };

  ACT.pgTerima = (itemId, el) => {
    const poId = el.dataset.pg;
    const it = byId("pengadaan_item", itemId);
    if (!it) return;
    const sp = byId("sparepart", it.sparepart_id) || {};
    const sisa = Number(it.qty_pesan) - Number(it.qty_terima);
    if (sisa <= 0) { toast("Sudah diterima semua"); return; }
    openForm({
      title: "Terima barang: " + (sp.nama || ""),
      submitLabel: "Simpan penerimaan",
      fields: [{ name: "qty", label: "Jumlah diterima (sisa " + sisa + ")", type: "number", required: true, min: 1, value: sisa }],
      onSubmit: async (v) => {
        if (v.qty < 1 || v.qty > sisa) throw new Error("Jumlah harus antara 1 dan " + sisa);
        // Trigger database menambah stok & mencatat mutasi masuk
        await DB.update("pengadaan_item", itemId, { qty_terima: Number(it.qty_terima) + v.qty });
        await syncPOStatus(poId);
        toast("Barang diterima, stok bertambah");
        await reload(["pengadaan", "pengadaan_item", "sparepart", "mutasi_stok"]);
      }
    });
  };

  ACT.pgDelItem = async (id, el) => {
    if (!confirm("Hapus item dari pesanan?")) return;
    try {
      await DB.remove("pengadaan_item", id);
      await recalcPO(el.dataset.pg);
      toast("Item dihapus");
      await reload(["pengadaan", "pengadaan_item"]);
    } catch (err) { toast(err.message); }
  };

  ACT.pgHapus = async (id) => {
    if (!confirm("Hapus PO draft ini beserta itemnya?")) return;
    try {
      const items = S.data.pengadaan_item.filter((i) => i.pengadaan_id === id);
      for (const i of items) await DB.remove("pengadaan_item", i.id);
      await DB.remove("pengadaan", id);
      toast("PO dihapus");
      await reload(["pengadaan", "pengadaan_item"]);
      U.go("pengadaan");
    } catch (err) { toast(err.message); }
  };
})();

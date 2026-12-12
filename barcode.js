/* =====================================================
   INTEGRASI BARCODE: sparepart (cari, tambah, dan ubah barcode serta gambar produk),
   servis (scan tambah sparepart), dan pengadaan (scan barang datang)
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, PAGES, ACT, DB, svg, esc, topbar, openSheet, closeSheets, toast, role, byId } = U;
  const clean = (s) => String(s == null ? "" : s).trim() || null;

  /* ---------- Sparepart: tombol scan di daftar ---------- */
  const origSparepart = PAGES.sparepart;
  PAGES.sparepart = () => origSparepart().replace(
    '<div class="content-inner">',
    `<div class="content-inner"><button class="scan-cta" data-act="scanSparepart">${svg("scan")} Scan barcode sparepart</button>`
  );

  ACT.scanSparepart = () => {
    window.Scanner.open({
      title: "Cari sparepart",
      hint: "Scan barcode untuk membuka detail sparepart",
      onCode: (code, api) => {
        const sp = U.findSparepart(code);
        api.close();
        if (sp) return ACT.spDetail(sp.id);
        openSheet("Barcode belum terdaftar",
          `<p class="hint" style="text-align:left;margin-top:0">Barcode <b>${esc(code)}</b> belum ada di daftar sparepart.</p>
           <div class="sheet-foot"><button class="btn btn-primary btn-block" data-act="spNewBarcode" data-id="${esc(code)}">${svg("plus")} Tambah sparepart dengan barcode ini</button></div>`);
      }
    });
  };
  ACT.spNewBarcode = (code) => { closeSheets(); ACT.spNew(code); };

  /* ---------- Formulir sparepart: barcode, scan, dan gambar produk ---------- */
  function spFields(sp, barcodeAwal) {
    const fields = [
      { name: "barcode", label: "Barcode (opsional)", value: sp ? sp.barcode || "" : barcodeAwal || "", placeholder: "Scan atau ketik kode barcode" },
      { name: "kode", label: "Kode", value: sp ? sp.kode || "" : "", placeholder: "Contoh: OLI-MX" },
      { name: "nama", label: "Nama sparepart", required: true, value: sp ? sp.nama : "" },
      { name: "kategori", label: "Kategori", value: sp ? sp.kategori || "" : "", placeholder: "Oli, Ban, Rem, Kelistrikan..." },
      { name: "satuan", label: "Satuan", value: sp ? sp.satuan : "pcs", placeholder: "pcs, botol, set" },
      { name: "harga_beli", label: "Harga beli (Rp)", type: "number", value: sp ? sp.harga_beli : 0, min: 0 },
      { name: "harga_jual", label: "Harga jual (Rp)", type: "number", value: sp ? sp.harga_jual : 0, min: 0 }
    ];
    if (!sp) fields.push({ name: "stok", label: "Stok awal", type: "number", value: 0, min: 0 });
    fields.push({ name: "stok_minimum", label: "Stok minimum", type: "number", value: sp ? sp.stok_minimum : 0, min: 0 });
    fields.push({ name: "lokasi_rak", label: "Lokasi rak", value: sp ? sp.lokasi_rak || "" : "" });
    return fields;
  }

  // Tombol "Scan barcode" di samping kolom barcode pada formulir sparepart
  function attachScanButton() {
    const input = document.getElementById("f_barcode");
    if (!input) return;
    const field = input.closest(".field");
    if (!field || field.querySelector(".field-scan")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "field-scan";
    btn.innerHTML = svg("scan") + " Scan barcode";
    btn.addEventListener("click", async () => {
      const code = await window.Scanner.pick("Scan barcode sparepart", "Arahkan kamera ke barcode pada kemasan");
      if (code) {
        input.value = code;
        input.focus();
      }
    });
    field.appendChild(btn);
  }

  // Gambar produk: state untuk formulir yang sedang terbuka
  let imgState = null;

  function attachImagePicker(gambar) {
    imgState = { value: gambar || null, changed: false };
    const form = document.getElementById("__form");
    if (!form) return;
    const foot = form.querySelector(".sheet-foot");
    if (foot) {
      foot.insertAdjacentHTML("beforebegin", `
        <div class="field img-field">
          <label>Gambar produk (opsional)</label>
          <div class="img-pick">
            <div class="img-prev">${imgState.value ? `<img src="${imgState.value}" alt="">` : svg("package")}</div>
            <div class="img-btns">
              <label class="btn btn-ghost btn-sm img-upload">${svg("upload")} Pilih dari perangkat
                <input type="file" accept="image/*" hidden>
              </label>
              <button type="button" class="btn btn-ghost btn-sm" data-imgdel ${imgState.value ? "" : "hidden"}>${svg("trash")} Hapus gambar</button>
            </div>
          </div>
          <p class="hint">Bisa dari kamera atau galeri. Gambar dikecilkan otomatis sebelum disimpan.</p>
        </div>`);
    }
    const refreshPrev = () => {
      const prev = form.querySelector(".img-prev");
      if (prev) prev.innerHTML = imgState.value ? `<img src="${imgState.value}" alt="">` : svg("package");
      const del = form.querySelector("[data-imgdel]");
      if (del) del.hidden = !imgState.value;
    };
    form.addEventListener("change", async (e) => {
      if (!imgState || !e.target || e.target.type !== "file") return;
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        imgState.value = await U.resizeImage(file, 640);
        imgState.changed = true;
        refreshPrev();
      } catch (err) {
        toast(err.message);
      }
      e.target.value = "";
    });
    form.addEventListener("click", (e) => {
      if (imgState && e.target.closest && e.target.closest("[data-imgdel]")) {
        imgState.value = null;
        imgState.changed = true;
        refreshPrev();
      }
    });
  }

  // Kolom gambar hanya ikut disimpan jika admin memilih atau menghapus gambar
  const gambarPayload = () => (imgState && imgState.changed ? { gambar: imgState.value } : {});

  ACT.spNew = (prefill) => {
    if (!U.can("sparepart.edit")) return toast("Hanya admin yang dapat menambah sparepart");
    const awal = typeof prefill === "string" ? prefill : "";
    U.openForm({
      title: "Tambah Sparepart",
      submitLabel: "Simpan",
      fields: spFields(null, awal),
      onSubmit: async (v) => {
        const row = await DB.insert("sparepart", Object.assign({
          barcode: clean(v.barcode), kode: clean(v.kode), nama: v.nama, kategori: clean(v.kategori),
          satuan: v.satuan || "pcs", harga_beli: v.harga_beli || 0, harga_jual: v.harga_jual || 0,
          stok: v.stok || 0, stok_minimum: v.stok_minimum || 0, lokasi_rak: clean(v.lokasi_rak)
        }, gambarPayload()));
        if (row.stok > 0) {
          await DB.insert("mutasi_stok", { sparepart_id: row.id, tanggal: new Date().toISOString(), jenis: "masuk", qty: row.stok, referensi: "Stok awal", catatan: "Input sparepart baru" });
        }
        imgState = null;
        toast("Sparepart ditambahkan");
        await U.reload(["sparepart", "mutasi_stok"]);
      }
    });
    attachScanButton();
    attachImagePicker(null);
  };

  ACT.spEdit = (id) => {
    if (!U.can("sparepart.edit")) return;
    const sp = byId("sparepart", id);
    if (!sp) return;
    closeSheets();
    U.openForm({
      title: "Ubah Sparepart",
      submitLabel: "Perbarui",
      fields: spFields(sp),
      onSubmit: async (v) => {
        await DB.update("sparepart", id, Object.assign({
          barcode: clean(v.barcode), kode: clean(v.kode), nama: v.nama, kategori: clean(v.kategori),
          satuan: v.satuan || "pcs", harga_beli: v.harga_beli || 0, harga_jual: v.harga_jual || 0,
          stok_minimum: v.stok_minimum || 0, lokasi_rak: clean(v.lokasi_rak)
        }, gambarPayload()));
        imgState = null;
        toast("Sparepart diperbarui");
        await U.reload(["sparepart"]);
      }
    });
    attachScanButton();
    attachImagePicker(sp.gambar);
  };

  /* ---------- Servis: scan untuk menambah sparepart ---------- */
  const origSvDetail = PAGES["servis-detail"];
  PAGES["servis-detail"] = () => {
    const html = origSvDetail();
    const sv = byId("servis", S.params.id);
    if (!sv || !["antre", "dikerjakan"].includes(sv.status)) return html;
    return html.replace(
      '<div class="list">',
      `<div style="display:flex;justify-content:flex-end;margin:-6px 2px 8px"><a href="#" class="scan-link" data-act="svScanAdd" data-id="${sv.id}">${svg("scan")} Scan barcode</a></div><div class="list">`
    );
  };

  let svQueue = Promise.resolve();

  async function recalcServis(svId) {
    const items = (await DB.list("servis_item")).filter((i) => i.servis_id === svId);
    const total = items.reduce((a, i) => a + Number(i.subtotal || 0), 0);
    await DB.update("servis", svId, { total });
  }

  async function addSparepartToServis(svId, code, api) {
    const sv = byId("servis", svId);
    if (!sv || !["antre", "dikerjakan"].includes(sv.status)) throw new Error("Servis ini sudah tidak bisa diubah");
    const sp = U.findSparepart(code);
    if (!sp) throw new Error("Barcode " + code + " tidak terdaftar");
    const items = S.data.servis_item.filter((i) => i.servis_id === svId);
    const existing = items.find((i) => i.tipe === "sparepart" && i.sparepart_id === sp.id);
    const dipakai = items.filter((i) => i.tipe === "sparepart" && i.sparepart_id === sp.id)
      .reduce((a, i) => a + Number(i.qty || 0), 0);
    if (dipakai + 1 > Number(sp.stok)) throw new Error("Stok " + sp.nama + " habis (tersisa " + sp.stok + ")");
    const harga = Number(sp.harga_jual) || 0;
    if (existing) {
      const qty = Number(existing.qty) + 1;
      await DB.update("servis_item", existing.id, { qty, subtotal: qty * Number(existing.harga) });
    } else {
      await DB.insert("servis_item", { servis_id: svId, tipe: "sparepart", sparepart_id: sp.id, nama_item: sp.nama, qty: 1, harga, subtotal: harga });
    }
    await recalcServis(svId);
    api.say(sp.nama + " ditambahkan");
    await U.refresh(["servis", "servis_item"]);
  }

  ACT.svScanAdd = (svId) => {
    window.Scanner.open({
      title: "Scan sparepart servis",
      hint: "Setiap scan menambah 1 sparepart ke servis",
      onCode: (code, api) => {
        svQueue = svQueue.then(() => addSparepartToServis(svId, code, api)).catch((err) => api.say(err.message));
      }
    });
  };

  /* ---------- Pengadaan: scan barang datang ---------- */
  const origPgDetail = PAGES["pengadaan-detail"];
  PAGES["pengadaan-detail"] = () => {
    const html = origPgDetail();
    const p = byId("pengadaan", S.params.id);
    if (!p || p.status === "draft" || p.status === "diterima" || role() !== "admin") return html;
    return html.replace(
      '<div class="list">',
      `<div style="display:flex;justify-content:flex-end;margin:-6px 2px 8px"><a href="#" class="scan-link" data-act="pgScanTerima" data-id="${p.id}">${svg("scan")} Scan barang datang</a></div><div class="list">`
    );
  };

  let pgQueue = Promise.resolve();

  async function terimaByCode(poId, code, api) {
    const p = byId("pengadaan", poId);
    if (!p || p.status === "diterima") throw new Error("PO ini sudah diterima lengkap");
    const sp = U.findSparepart(code);
    if (!sp) throw new Error("Barcode " + code + " tidak terdaftar");
    const it = S.data.pengadaan_item.find((i) => i.pengadaan_id === poId && i.sparepart_id === sp.id);
    if (!it) throw new Error(sp.nama + " tidak ada di PO ini");
    if (Number(it.qty_terima) >= Number(it.qty_pesan)) throw new Error(sp.nama + " sudah diterima lengkap");
    // Trigger database menambah stok dan mencatat mutasi masuk
    await DB.update("pengadaan_item", it.id, { qty_terima: Number(it.qty_terima) + 1 });
    const items = (await DB.list("pengadaan_item")).filter((i) => i.pengadaan_id === poId);
    const semua = items.every((i) => Number(i.qty_terima) >= Number(i.qty_pesan));
    const sebagian = items.some((i) => Number(i.qty_terima) > 0);
    await DB.update("pengadaan", poId, { status: semua ? "diterima" : sebagian ? "diterima sebagian" : "dipesan" });
    api.say(sp.nama + " diterima (" + (Number(it.qty_terima) + 1) + "/" + it.qty_pesan + ")");
    await U.refresh(["pengadaan", "pengadaan_item", "sparepart", "mutasi_stok"]);
  }

  ACT.pgScanTerima = (poId) => {
    window.Scanner.open({
      title: "Scan barang datang",
      hint: "Setiap scan menambah 1 barang diterima",
      onCode: (code, api) => {
        pgQueue = pgQueue.then(() => terimaByCode(poId, code, api)).catch((err) => api.say(err.message));
      }
    });
  };
})();

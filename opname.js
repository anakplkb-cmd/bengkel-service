/* =====================================================
   STOK OPNAME: hitung fisik sparepart, lihat selisih, lalu selesaikan (admin)
   Hitung bisa dilakukan dengan scan barcode (1 scan = +1) atau input manual.
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, PAGES, ACT, DB, svg, esc, num, fdate, topbar, emptyState, openForm, toast, role, renderPage, go, noBaru, today, badge, byId } = U;
  const F = (k, d) => S.filter[k] || (S.filter[k] = d);
  const isAdmin = () => role() === "admin";
  const canCount = () => ["admin", "kasir"].includes(role());

  /* ---------- Util ---------- */
  // Cari sparepart dari barcode atau kode (tanpa membedakan huruf besar/kecil)
  function findSparepart(code) {
    const c = String(code || "").trim().toLowerCase();
    if (!c) return null;
    return S.data.sparepart.find((s) =>
      (s.barcode && String(s.barcode).trim().toLowerCase() === c) ||
      (s.kode && String(s.kode).trim().toLowerCase() === c)
    ) || null;
  }
  U.findSparepart = findSparepart;

  // Muat ulang data lalu kembalikan posisi gulir halaman
  async function refresh(names) {
    const p = document.getElementById("page");
    const top = p ? p.scrollTop : 0;
    await U.reload(names);
    const p2 = document.getElementById("page");
    if (p2) p2.scrollTop = top;
  }
  U.refresh = refresh;

  const opItems = (id) => S.data.stok_opname_item.filter((i) => i.opname_id === id);
  const opStat = (id) => {
    const items = opItems(id);
    const counted = items.filter((i) => i.stok_fisik != null);
    return {
      total: items.length,
      counted: counted.length,
      diff: counted.filter((i) => Number(i.selisih || 0) !== 0).length
    };
  };
  const pct = (st) => (st.total ? Math.round((st.counted / st.total) * 100) : 0);

  /* ---------- Daftar sesi ---------- */
  PAGES.opname = () => {
    const list = S.data.stok_opname.slice().sort((a, b) =>
      String(b.tanggal).localeCompare(String(a.tanggal)) || String(b.no_opname).localeCompare(String(a.no_opname)));
    const addBtn = canCount() ? `<button class="btn btn-primary btn-sm" data-act="opBaru">${svg("plus")} Baru</button>` : "";
    const rows = list.map((o) => {
      const st = opStat(o.id);
      const selesai = o.status === "selesai";
      return `<div class="item" data-act="opDetail" data-id="${o.id}">
        <div class="thumb">${svg("clipboard")}</div>
        <div class="main">
          <div class="title">${esc(o.no_opname)}</div>
          <div class="meta">${fdate(o.tanggal)} · ${esc(o.catatan || "Stok opname")}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct(st)}%"></div></div>
        </div>
        <div class="right">
          <div style="font-size:12px;color:var(--ink-2);font-weight:700">${st.counted}/${st.total} dihitung</div>
          <div style="margin-top:5px">${selesai ? badge("b-selesai", "Selesai") : badge("b-dikerjakan", "Berjalan")}</div>
        </div>
      </div>`;
    }).join("");
    return topbar("Stok Opname", list.length + " sesi", addBtn) +
      `<div class="content-inner"><div class="list">${rows || emptyState("Belum ada sesi stok opname. Tekan Baru untuk memulai.")}</div></div>`;
  };

  ACT.opDetail = (id) => go("opname-detail", { id });

  ACT.opBaru = () => {
    if (!canCount()) return;
    openForm({
      title: "Stok Opname Baru",
      submitLabel: "Mulai opname",
      fields: [
        { name: "tanggal", label: "Tanggal", type: "date", value: today(), required: true },
        { name: "catatan", label: "Catatan", placeholder: "Contoh: opname bulanan Desember" }
      ],
      onSubmit: async (v) => {
        if (!S.data.sparepart.length) throw new Error("Belum ada sparepart untuk dihitung");
        const op = await DB.insert("stok_opname", { no_opname: noBaru("OP"), tanggal: v.tanggal, status: "draft", catatan: v.catatan || null });
        await DB.insertMany("stok_opname_item", S.data.sparepart.map((sp) => ({
          opname_id: op.id, sparepart_id: sp.id, stok_sistem: Number(sp.stok) || 0, stok_fisik: null, selisih: null
        })));
        toast("Sesi opname dibuat");
        await U.reload(["stok_opname", "stok_opname_item"]);
        go("opname-detail", { id: op.id });
      }
    });
  };

  /* ---------- Detail sesi ---------- */
  function opItemHtml(item, editable) {
    const sp = item.sp;
    const counted = item.stok_fisik != null;
    const sel = counted ? Number(item.stok_fisik) - Number(item.stok_sistem) : null;
    const selBadge = !counted ? badge("b-draft", "Belum")
      : sel === 0 ? badge("b-selesai", "Sesuai")
      : sel > 0 ? badge("b-dipesan", "+" + sel)
      : badge("b-low", String(sel));
    return `<div class="item" ${editable ? `data-act="opCount" data-id="${item.id}"` : ""}>
      <div class="thumb">${esc(U.ini(sp.nama))}</div>
      <div class="main">
        <div class="title">${esc(sp.nama || "-")}</div>
        <div class="meta">${esc(sp.kode || "-")}${sp.barcode ? " · " + esc(sp.barcode) : ""} · Sistem ${num(item.stok_sistem)}</div>
      </div>
      <div class="right">
        <div style="font-size:15px">${counted ? num(item.stok_fisik) : "—"}</div>
        <div style="margin-top:4px">${selBadge}</div>
      </div>
    </div>`;
  }

  PAGES["opname-detail"] = () => {
    const back = `<button class="btn btn-ghost btn-sm" data-act="go" data-id="opname">&larr; Kembali</button>`;
    const o = S.data.stok_opname.find((x) => x.id === S.params.id);
    if (!o) return topbar("Stok Opname", "", back) + emptyState("Sesi opname tidak ditemukan");

    const st = opStat(o.id);
    const draft = o.status === "draft";
    const editable = draft && canCount();
    const f = F("op", { q: "", chip: "all" });
    const q = f.q.toLowerCase();
    const items = opItems(o.id)
      .map((i) => Object.assign({}, i, { sp: byId("sparepart", i.sparepart_id) || {} }))
      .filter((i) => {
        const hay = [i.sp.nama, i.sp.kode, i.sp.barcode].map((x) => String(x || "").toLowerCase()).join(" ");
        if (q && !hay.includes(q)) return false;
        if (f.chip === "belum") return i.stok_fisik == null;
        if (f.chip === "selisih") return i.stok_fisik != null && Number(i.selisih || 0) !== 0;
        return true;
      })
      .sort((a, b) => String(a.sp.nama || "").localeCompare(String(b.sp.nama || "")));

    const chips = [["all", "Semua"], ["belum", "Belum dihitung"], ["selisih", "Berselisih"]]
      .map(([k, l]) => `<button class="chip ${f.chip === k ? "active" : ""}" data-act="opChip" data-id="${k}">${l}</button>`).join("");

    const scanBtn = editable
      ? `<button class="scan-cta" data-act="opScan" data-id="${o.id}">${svg("scan")} Scan barcode untuk menghitung</button>`
      : "";
    const bawah = draft
      ? `<div class="sheet-foot" style="margin-top:16px">
           ${editable ? `<button class="btn btn-ghost" data-act="opTambah" data-id="${o.id}">${svg("plus")} Tambah item</button>` : ""}
           ${isAdmin() ? `<button class="btn btn-danger" data-act="opHapus" data-id="${o.id}">${svg("trash")} Hapus</button>` : ""}
         </div>
         ${isAdmin()
           ? `<button class="btn btn-primary btn-block" style="margin-top:12px" data-act="opSelesai" data-id="${o.id}">${svg("check")} Selesaikan opname</button>`
           : `<p class="hint">Hanya admin yang dapat menyelesaikan opname dan menyesuaikan stok.</p>`}`
      : `<p class="hint">Sesi ini sudah selesai dan stok sudah disesuaikan.</p>`;

    return topbar(o.no_opname, fdate(o.tanggal) + (draft ? " · Berjalan" : " · Selesai"), back) +
      `<div class="content-inner">
         ${o.catatan ? `<p style="font-size:12.5px;color:var(--ink-2);margin:0 2px 12px">${esc(o.catatan)}</p>` : ""}
         <div class="stat-grid">
           <div class="card stat"><div class="k">Dihitung</div><div class="v">${st.counted}<span style="font-size:13px;color:var(--ink-2)"> / ${st.total}</span></div></div>
           <div class="card stat"><div class="k">Berselisih</div><div class="v" style="color:${st.diff ? "var(--danger)" : "inherit"}">${st.diff}</div></div>
         </div>
         <div class="bar-track" style="margin-top:12px"><div class="bar-fill" style="width:${pct(st)}%"></div></div>
         ${scanBtn ? `<div style="margin-top:14px">${scanBtn}</div>` : ""}
         <div class="search" style="margin-top:4px">${svg("search")}<input class="input" data-opfilter="q" placeholder="Cari nama, kode, atau barcode" value="${esc(f.q)}"></div>
         <div class="chips">${chips}</div>
         <div class="list">${items.length ? items.map((i) => opItemHtml(i, editable)).join("") : emptyState("Tidak ada item yang cocok")}</div>
         ${bawah}
       </div>`;
  };

  ACT.opChip = (id) => { F("op", {}).chip = id; renderPage(); };

  // Pencarian sesi opname: tidak memakai data-filter bawaan agar fokus kolom tetap di tempatnya
  document.addEventListener("input", (e) => {
    const el = e.target.closest && e.target.closest("[data-opfilter]");
    if (!el) return;
    F("op", { q: "", chip: "all" }).q = el.value;
    const pos = el.selectionStart;
    renderPage();
    const again = document.querySelector("[data-opfilter]");
    if (again) {
      again.focus();
      again.setSelectionRange(pos, pos);
    }
  });

  /* ---------- Hitung manual ---------- */
  async function saveCount(item, fisik) {
    const val = Number(fisik);
    await DB.update("stok_opname_item", item.id, { stok_fisik: val, selisih: val - Number(item.stok_sistem) });
  }

  ACT.opCount = (itemId) => {
    const it = S.data.stok_opname_item.find((i) => i.id === itemId);
    if (!it || !canCount()) return;
    const sp = byId("sparepart", it.sparepart_id) || {};
    openForm({
      title: "Hitung: " + (sp.nama || ""),
      submitLabel: "Simpan hitungan",
      fields: [{
        name: "fisik",
        label: "Stok fisik (sistem " + num(it.stok_sistem) + " " + (sp.satuan || "") + ")",
        type: "number", required: true, min: 0,
        value: it.stok_fisik == null ? "" : it.stok_fisik
      }],
      onSubmit: async (v) => {
        await saveCount(it, v.fisik);
        toast("Hitungan disimpan");
        await refresh(["stok_opname_item"]);
      }
    });
  };

  /* ---------- Hitung dengan scan barcode ---------- */
  let scanQueue = Promise.resolve();

  async function countByCode(opId, code, api) {
    const sp = findSparepart(code);
    if (!sp) throw new Error("Barcode " + code + " tidak terdaftar");
    let it = S.data.stok_opname_item.find((i) => i.opname_id === opId && i.sparepart_id === sp.id);
    if (!it) {
      // Sparepart baru setelah sesi dibuat: masukkan ke sesi dengan stok sistem saat ini
      const stokSistem = Number(sp.stok) || 0;
      const [row] = await DB.insertMany("stok_opname_item", [{ opname_id: opId, sparepart_id: sp.id, stok_sistem: stokSistem, stok_fisik: 0, selisih: -stokSistem }]);
      it = row;
    }
    const fisik = Number(it.stok_fisik || 0) + 1;
    await saveCount(it, fisik);
    api.say(sp.nama + ": " + fisik + " " + (sp.satuan || ""));
    await refresh(["stok_opname_item"]);
  }

  ACT.opScan = (opId) => {
    const o = S.data.stok_opname.find((x) => x.id === opId);
    if (!o || o.status !== "draft" || !canCount()) return toast("Sesi ini tidak bisa diubah");
    window.Scanner.open({
      title: "Hitung • " + o.no_opname,
      hint: "Setiap scan menambah 1 hitungan. Jauhkan barcode dari kamera sebentar untuk scan berikutnya.",
      onCode: (code, api) => {
        scanQueue = scanQueue.then(() => countByCode(opId, code, api)).catch((err) => api.say(err.message));
      }
    });
  };

  /* ---------- Tambah item ke sesi ---------- */
  ACT.opTambah = (id) => {
    const sudah = new Set(opItems(id).map((i) => i.sparepart_id));
    const opts = S.data.sparepart.filter((sp) => !sudah.has(sp.id))
      .map((sp) => ({ value: sp.id, label: sp.nama + (sp.kode ? " (" + sp.kode + ")" : "") }));
    if (!opts.length) return toast("Semua sparepart sudah ada di sesi ini");
    openForm({
      title: "Tambah item ke opname",
      submitLabel: "Tambahkan",
      fields: [
        { name: "sparepart_id", label: "Sparepart", type: "select", options: opts, value: opts[0].value, required: true },
        { name: "fisik", label: "Stok fisik (kosongkan jika belum dihitung)", type: "number", min: 0 }
      ],
      onSubmit: async (v) => {
        const sp = byId("sparepart", v.sparepart_id);
        const sistem = Number(sp.stok) || 0;
        const fisik = v.fisik == null ? null : v.fisik;
        await DB.insertMany("stok_opname_item", [{
          opname_id: id, sparepart_id: sp.id, stok_sistem: sistem,
          stok_fisik: fisik, selisih: fisik == null ? null : fisik - sistem
        }]);
        toast("Item ditambahkan");
        await refresh(["stok_opname_item"]);
      }
    });
  };

  /* ---------- Selesaikan & hapus ---------- */
  ACT.opSelesai = async (id) => {
    if (!isAdmin()) return toast("Hanya admin yang dapat menyelesaikan opname");
    const o = S.data.stok_opname.find((x) => x.id === id);
    if (!o) return;
    const st = opStat(id);
    const belum = st.total - st.counted;
    const pesan = "Selesaikan " + o.no_opname + "?\n\n" +
      "Dihitung: " + st.counted + " dari " + st.total + " item\n" +
      "Berselisih: " + st.diff + " item\n" +
      (belum ? belum + " item belum dihitung dan tidak akan diubah.\n" : "") +
      "\nStok sistem akan disesuaikan dengan stok fisik. Tindakan ini tidak bisa dibatalkan.";
    if (!confirm(pesan)) return;
    try {
      await DB.finishOpname(id);
      toast("Opname selesai, stok disesuaikan");
      await U.reload(["stok_opname", "stok_opname_item", "sparepart", "mutasi_stok"]);
    } catch (err) {
      toast(err.message);
    }
  };

  ACT.opHapus = async (id) => {
    if (!isAdmin()) return;
    if (!confirm("Hapus sesi opname draft ini? Data hitungan ikut terhapus.")) return;
    try {
      for (const i of opItems(id)) await DB.remove("stok_opname_item", i.id);
      await DB.remove("stok_opname", id);
      toast("Sesi opname dihapus");
      await U.reload(["stok_opname", "stok_opname_item"]);
      go("opname");
    } catch (err) {
      toast(err.message);
    }
  };
})();

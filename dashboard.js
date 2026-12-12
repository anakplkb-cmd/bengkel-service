/* =====================================================
   DASBOR ADMIN
   - Slide berganti yang dikelola admin (tambah, ubah, urutkan, tampil/sembunyi, hapus)
   - Grafik penjualan sparepart per periode; ketuk item untuk detail penjualan
   Kasir & mekanik tetap memakai beranda biasa.
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, PAGES, ACT, DB, svg, esc, rp, num, fdate, topbar, sectionHead, emptyState, byId, role, reload, renderPage, toast, openForm, openSheet, closeSheets, isLow, ini } = U;
  const origBeranda = PAGES.beranda;
  const F = (k, d) => S.filter[k] || (S.filter[k] = d);

  const PERIODS = [["7", "7 hari"], ["30", "30 hari"], ["12", "12 bulan"]];
  const TAUTAN = [["", "Tanpa tombol"], ["servis", "Menu Servis"], ["sparepart", "Menu Sparepart"], ["pengadaan", "Menu Pengadaan"], ["laporan", "Menu Laporan"], ["pelanggan", "Menu Pelanggan"]];
  const TAUTAN_LABEL = { servis: "Servis", sparepart: "Sparepart", pengadaan: "Pengadaan", laporan: "Laporan", pelanggan: "Pelanggan" };
  const TAUTAN_ROLE = { servis: ["admin", "kasir", "mekanik"], sparepart: ["admin", "kasir", "mekanik"], pelanggan: ["admin", "kasir"], pengadaan: ["admin"], laporan: ["admin"] };
  const canTautan = (t) => !!TAUTAN_ROLE[t] && TAUTAN_ROLE[t].includes(role());

  /* ---------- Tanggal & angka ---------- */
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const ym = (d) => ymd(d).slice(0, 7);
  const hex = (v, def) => (/^#[0-9a-f]{6}$/i.test(v || "") ? v : def);
  const periodLabel = (p) => (PERIODS.find((x) => x[0] === p) || PERIODS[1])[1];

  function startOf(p) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (p === "12") return new Date(d.getFullYear(), d.getMonth() - 11, 1);
    d.setDate(d.getDate() - (Number(p) - 1));
    return d;
  }

  function fmtK(v) {
    v = Number(v) || 0;
    if (v >= 1000000) return (v / 1000000).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "jt";
    if (v >= 1000) return Math.round(v / 1000) + "rb";
    return String(Math.round(v));
  }
  function niceMax(v) {
    if (v <= 0) return 100000;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const s = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return s * p;
  }

  /* ---------- Data penjualan (sparepart yang dipakai servis selesai/diambil) ---------- */
  // Penjualan servis + penjualan etalase, dipakai grafik dan daftar penjualan
  function saleRows() {
    return servisRows().concat(etalaseRows());
  }

  function etalaseRows() {
    const pj = {};
    (S.data.penjualan || []).forEach((p) => (pj[p.id] = p));
    return (S.data.penjualan_item || []).filter((i) => pj[i.penjualan_id]).map((i) => {
      const p = pj[i.penjualan_id];
      const sp = (S.data.sparepart || []).find((x) => x.id === i.sparepart_id) || {};
      const qty = Number(i.qty) || 0;
      const rev = Number(i.subtotal) || 0;
      const hpp = Number(sp.harga_beli || 0) * qty;
      return {
        id: i.id, spId: i.sparepart_id, nama: sp.nama || i.nama_item, kode: sp.kode, satuan: sp.satuan || "pcs",
        no: p.no_nota, plat: "Etalase", date: new Date(p.tanggal),
        qty, harga: Number(i.harga) || 0, rev, laba: rev - hpp
      };
    });
  }

  function servisRows() {
    const sv = {};
    S.data.servis.forEach((s) => (sv[s.id] = s));
    return S.data.servis_item
      .filter((i) => i.tipe === "sparepart" && i.sparepart_id && sv[i.servis_id] && ["selesai", "diambil"].includes(sv[i.servis_id].status))
      .map((i) => {
        const s = sv[i.servis_id];
        const sp = byId("sparepart", i.sparepart_id) || {};
        const kd = byId("kendaraan", s.kendaraan_id) || {};
        const qty = Number(i.qty) || 0;
        const rev = Number(i.subtotal) || 0;
        const hpp = Number(sp.harga_beli || 0) * qty;
        return {
          id: i.id, spId: i.sparepart_id, nama: sp.nama || i.nama_item, kode: sp.kode, satuan: sp.satuan || "pcs",
          no: s.no_servis, plat: kd.plat_nomor || "-", date: new Date(s.tanggal_selesai || s.tanggal_masuk),
          qty, harga: Number(i.harga) || 0, rev, laba: rev - hpp
        };
      });
  }

  function totals(rows) {
    return rows.reduce((a, r) => ({ qty: a.qty + r.qty, rev: a.rev + r.rev, laba: a.laba + r.laba, trx: a.trx + 1 }), { qty: 0, rev: 0, laba: 0, trx: 0 });
  }

  // Deret waktu: 7/30 hari (harian) atau 12 bulan (bulanan)
  function series(rows, p) {
    const now = new Date();
    const buckets = [];
    if (p === "12") {
      for (let k = 11; k >= 0; k--) {
        const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
        buckets.push({ key: ym(d), label: d.toLocaleDateString("id-ID", { month: "short" }), value: 0 });
      }
    } else {
      for (let k = Number(p) - 1; k >= 0; k--) {
        const d = new Date();
        d.setDate(d.getDate() - k);
        buckets.push({ key: ymd(d), label: d.getDate() + "/" + (d.getMonth() + 1), value: 0 });
      }
    }
    const map = {};
    buckets.forEach((b) => (map[b.key] = b));
    rows.forEach((r) => {
      const b = map[p === "12" ? ym(r.date) : ymd(r.date)];
      if (b) b.value += r.rev;
    });
    return buckets;
  }

  // Ringkasan per sparepart, urut dari omzet terbesar
  function products(rows) {
    const map = {};
    rows.forEach((r) => {
      const m = map[r.spId] || (map[r.spId] = { id: r.spId, nama: r.nama, satuan: r.satuan, qty: 0, rev: 0, laba: 0, trx: 0 });
      m.qty += r.qty;
      m.rev += r.rev;
      m.laba += r.laba;
      m.trx++;
    });
    return Object.values(map).sort((a, b) => b.rev - a.rev);
  }

  /* ---------- Komponen grafik (SVG murni, tanpa library luar) ---------- */
  function areaChart(data) {
    const W = 340, H = 190, pl = 42, pr = 12, pt = 14, pb = 28;
    const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
    const n = data.length;
    const x = (i) => (n === 1 ? pl + (W - pl - pr) / 2 : pl + (i * (W - pl - pr)) / (n - 1));
    const y = (v) => pt + (H - pt - pb) * (1 - v / max);

    let grid = "";
    for (let t = 0; t <= 4; t++) {
      const val = (max * t) / 4;
      const yy = y(val).toFixed(1);
      grid += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" class="gl"/><text x="${pl - 6}" y="${Number(yy) + 3.5}" class="ax" text-anchor="end">${fmtK(val)}</text>`;
    }
    const pts = data.map((d, i) => [x(i), y(d.value)]);
    const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const area = line + ` L${pts[n - 1][0].toFixed(1)} ${H - pb} L${pts[0][0].toFixed(1)} ${H - pb} Z`;
    const step = Math.max(1, Math.ceil(n / 6));
    let labels = "";
    data.forEach((d, i) => {
      if (i % step === 0 || i === n - 1) labels += `<text x="${x(i).toFixed(1)}" y="${H - 8}" class="ax" text-anchor="middle">${esc(d.label)}</text>`;
    });
    let dots = "";
    data.forEach((d, i) => {
      dots += `<circle cx="${x(i).toFixed(1)}" cy="${y(d.value).toFixed(1)}" r="3.5" class="dot"><title>${esc(d.label)}: ${rp(d.value)}</title></circle>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Grafik penjualan sparepart">
      <defs><linearGradient id="gArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6C47FF" stop-opacity=".28"/><stop offset="1" stop-color="#6C47FF" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#gArea)"/><path d="${line}" class="ln"/>${dots}${labels}
    </svg>`;
  }

  function barList(list) {
    const max = Math.max(1, ...list.map((x) => x.rev));
    return `<div class="bar-list">${list.map((x) => `<button class="bar-row" data-act="spSales" data-id="${x.id}">
        <div class="bar-top"><span class="bar-name">${esc(x.nama)}</span><span class="bar-val">${rp(x.rev)}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${((x.rev / max) * 100).toFixed(1)}%"></div></div>
        <div class="bar-sub"><span>${num(x.qty)} ${esc(x.satuan)} terjual</span><span>${x.trx} transaksi</span></div>
      </button>`).join("")}</div>`;
  }

  const kpi = (label, val, sub, icon, c, bg) =>
    `<div class="card kpi"><div class="ico" style="--c:${c};--c-bg:${bg}">${svg(icon)}</div><div><div class="k">${label}</div><div class="v">${val}</div><div class="d">${sub}</div></div></div>`;

  /* ---------- Slide dasbor ---------- */
  function slideBg(s) {
    const a = hex(s.warna_awal, "#6C47FF");
    const b = hex(s.warna_akhir, "#A48BFF");
    if (s.gambar_url && (/^https:\/\//i.test(s.gambar_url) || /^data:image\/(jpeg|png);base64,/i.test(s.gambar_url))) {
      const safe = s.gambar_url.replace(/["'()\\\s]/g, "");
      return `background-image:linear-gradient(125deg,${a}E6 0%,${b}99 100%),url('${safe}')`;
    }
    return `background-image:linear-gradient(125deg,${a} 0%,${b} 100%)`;
  }

  function sliderHtml() {
    const isAdmin = role() === "admin";
    const slides = (S.data.banner_slides || []).filter((s) => s.aktif).sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
    if (!slides.length) {
      if (!isAdmin) return "";
      return `<section class="card slider-empty" style="margin-top:4px"><p>Belum ada slide yang tampil di dasbor.</p>
        <button class="btn btn-primary btn-sm" data-act="slideNew">${svg("plus")} Tambah slide</button></section>`;
    }
    const items = slides.map((s) => {
      const cta = s.tautan && canTautan(s.tautan)
        ? `<button class="slide-cta" data-act="go" data-id="${esc(s.tautan)}">Buka ${esc(TAUTAN_LABEL[s.tautan])} ${svg("arrowRight")}</button>`
        : "";
      return `<article class="slide" style="${slideBg(s)}">
        <div class="slide-body"><h2>${esc(s.judul)}</h2>${s.subjudul ? `<p>${esc(s.subjudul)}</p>` : ""}${cta}</div>
      </article>`;
    }).join("");
    const dots = slides.length > 1 ? `<div class="dots">${slides.map((_, i) => `<button class="${i === 0 ? "active" : ""}" data-act="slideTo" data-id="${i}" aria-label="Slide ${i + 1}"></button>`).join("")}</div>` : "<span></span>";
    const navBtns = slides.length > 1
      ? `<button class="nav-round" data-act="slidePrev" aria-label="Sebelumnya">${svg("chevronLeft")}</button>
         <button class="nav-round" data-act="slideNext" aria-label="Berikutnya">${svg("chevronRight")}</button>`
      : "";
    const manage = isAdmin ? `<button class="btn btn-ghost btn-sm" data-act="slideManage">${svg("settings")} Kelola slide</button>` : "";
    return `<section class="slider-wrap">
      <div class="slider">${items}</div>
      <div class="slider-foot">${dots}<div class="slider-actions">${manage}${navBtns}</div></div>
    </section>`;
  }

  // Pergantian slide: tombol, otomatis setiap 5 detik (jeda saat disentuh)
  const sliderEl = () => document.querySelector(".slider");
  ACT.slideTo = (i) => {
    const s = sliderEl();
    if (s) s.scrollTo({ left: Number(i) * s.clientWidth, behavior: "smooth" });
  };
  ACT.slideNext = () => {
    const s = sliderEl();
    if (!s) return;
    const idx = Math.round(s.scrollLeft / Math.max(1, s.clientWidth));
    ACT.slideTo((idx + 1) % s.children.length);
  };
  ACT.slidePrev = () => {
    const s = sliderEl();
    if (!s) return;
    const idx = Math.round(s.scrollLeft / Math.max(1, s.clientWidth));
    ACT.slideTo((idx - 1 + s.children.length) % s.children.length);
  };

  document.addEventListener("scroll", (e) => {
    const s = e.target;
    if (!s || !s.classList || !s.classList.contains("slider")) return;
    const idx = Math.round(s.scrollLeft / Math.max(1, s.clientWidth));
    document.querySelectorAll(".dots button").forEach((b, i) => b.classList.toggle("active", i === idx));
  }, true);

  let pauseUntil = 0;
  ["pointerdown", "touchstart", "wheel"].forEach((ev) =>
    document.addEventListener(ev, (e) => {
      if (e.target && e.target.closest && e.target.closest(".slider-wrap")) pauseUntil = Date.now() + 8000;
    }, { passive: true, capture: true })
  );
  setInterval(() => {
    if (Date.now() < pauseUntil) return;
    const s = sliderEl();
    if (!s || s.children.length < 2) return;
    const idx = Math.round(s.scrollLeft / Math.max(1, s.clientWidth));
    ACT.slideTo((idx + 1) % s.children.length);
  }, 5000);

  /* ---------- Kelola slide (admin) ---------- */
  const sortedSlides = () => (S.data.banner_slides || []).slice().sort((a, b) => (a.urutan || 0) - (b.urutan || 0));

  ACT.slideManage = () => {
    const list = sortedSlides();
    const rowHtml = (s, i) => `<div class="item">
        <div class="thumb" style="background:linear-gradient(135deg,${hex(s.warna_awal, "#6C47FF")},${hex(s.warna_akhir, "#A48BFF")});color:#fff">${svg("image")}</div>
        <div class="main">
          <div class="title">${esc(s.judul)}</div>
          <div class="meta">${s.aktif ? "Tampil" : "Disembunyikan"} · Urutan ${Number(s.urutan) || i + 1}${s.tautan ? " · Tombol " + esc(TAUTAN_LABEL[s.tautan] || s.tautan) : ""}</div>
          <div class="actions">
            <button class="btn btn-ghost btn-sm" data-act="slideMove" data-id="${s.id}" data-dir="up" ${i === 0 ? "disabled" : ""} aria-label="Naikkan">${svg("chevronUp")}</button>
            <button class="btn btn-ghost btn-sm" data-act="slideMove" data-id="${s.id}" data-dir="down" ${i === list.length - 1 ? "disabled" : ""} aria-label="Turunkan">${svg("chevronDown")}</button>
            <button class="btn btn-ghost btn-sm" data-act="slideToggle" data-id="${s.id}">${s.aktif ? "Sembunyikan" : "Tampilkan"}</button>
            <button class="btn btn-ghost btn-sm" data-act="slideEdit" data-id="${s.id}">${svg("edit")} Ubah</button>
            <button class="btn btn-danger btn-sm" data-act="slideDelete" data-id="${s.id}" aria-label="Hapus">${svg("trash")}</button>
          </div>
        </div>
      </div>`;
    const body = `<p style="font-size:12.5px;color:var(--ink-2);margin-bottom:12px">Slide tampil berurutan dari atas. Staf hanya melihat slide yang sedang tampil.</p>
      <div class="list">${list.length ? list.map(rowHtml).join("") : emptyState("Belum ada slide")}</div>
      <div class="sheet-foot"><button class="btn btn-primary btn-block" data-act="slideNew">${svg("plus")} Tambah slide</button></div>`;
    openSheet("Kelola slide dasbor", body);
  };

  // Gambar slide dari perangkat: state untuk formulir yang sedang terbuka
  let slideImg = null;

  function attachSlideImage(current) {
    const U = window.UIX;
    slideImg = { value: current || null, changed: false };
    const form = document.getElementById("__form");
    if (!form) return;
    const preview = () => (slideImg.value ? `<img src="${slideImg.value}" alt="">` : U.svg("image"));
    const foot = form.querySelector(".sheet-foot");
    if (foot) {
      foot.insertAdjacentHTML("beforebegin", `
        <div class="field img-field">
          <label>Gambar latar dari perangkat</label>
          <div class="img-pick">
            <div class="img-prev">${preview()}</div>
            <div class="img-btns">
              <label class="btn btn-ghost btn-sm img-upload">${U.svg("upload")} Pilih dari perangkat
                <input type="file" accept="image/*" hidden>
              </label>
              <button type="button" class="btn btn-ghost btn-sm" data-imgdel ${slideImg.value ? "" : "hidden"}>${U.svg("trash")} Hapus gambar</button>
            </div>
          </div>
          <p class="hint">Gambar dari perangkat dipakai lebih dulu. Jika tidak ada, alamat https di atas yang dipakai.</p>
        </div>`);
    }
    const refresh = () => {
      const prev = form.querySelector(".img-prev");
      if (prev) prev.innerHTML = preview();
      const del = form.querySelector("[data-imgdel]");
      if (del) del.hidden = !slideImg.value;
    };
    form.addEventListener("change", async (e) => {
      if (!slideImg || !e.target || e.target.type !== "file") return;
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        slideImg.value = await U.resizeImage(file, 1280, 450000);
        slideImg.changed = true;
        refresh();
      } catch (err) {
        U.toast(err.message);
      }
      e.target.value = "";
    });
    form.addEventListener("click", (e) => {
      if (slideImg && e.target.closest && e.target.closest("[data-imgdel]")) {
        slideImg.value = null;
        slideImg.changed = true;
        const txt = form.querySelector('[name="gambar_url"]');
        if (txt) txt.value = "";
        refresh();
      }
    });
  }

  function slideForm(row) {
    openForm({
      title: row ? "Ubah Slide" : "Slide Baru",
      submitLabel: "Simpan",
      fields: [
        { name: "judul", label: "Judul", required: true, value: row ? row.judul : "", placeholder: "Contoh: Promo Ganti Oli" },
        { name: "subjudul", label: "Keterangan singkat", type: "textarea", value: row ? row.subjudul || "" : "", placeholder: "Contoh: Diskon jasa servis rutin" },
        { name: "tautan", label: "Tombol menuju", type: "select", value: row ? row.tautan || "" : "", options: TAUTAN.map(([v, l]) => ({ value: v, label: l })) },
        { name: "warna_awal", label: "Warna awal", type: "color", value: hex(row && row.warna_awal, "#6C47FF") },
        { name: "warna_akhir", label: "Warna akhir", type: "color", value: hex(row && row.warna_akhir, "#A48BFF") },
        { name: "gambar_url", label: "Atau alamat gambar https (opsional)", value: row && /^https:/i.test(row.gambar_url || "") ? row.gambar_url : "", placeholder: "https://..." },
        { name: "urutan", label: "Urutan tampil", type: "number", min: 1, value: row ? row.urutan : (S.data.banner_slides || []).length + 1 },
        { name: "aktif", label: "Tampilkan di dasbor", type: "checkbox", value: row ? !!row.aktif : true }
      ],
      onSubmit: async (v) => {
        const teks = (v.gambar_url || "").trim();
        if (teks && !/^https:\/\//i.test(teks)) throw new Error("Alamat gambar harus diawali https://");
        // Gambar dari perangkat dipakai lebih dulu, lalu alamat https, lalu tanpa gambar
        const gambar = slideImg && slideImg.changed ? slideImg.value : (teks || (slideImg && slideImg.value) || null);
        const data = {
          judul: v.judul.trim(),
          subjudul: (v.subjudul || "").trim() || null,
          tautan: v.tautan || null,
          warna_awal: hex(v.warna_awal, "#6C47FF"),
          warna_akhir: hex(v.warna_akhir, "#A48BFF"),
          gambar_url: gambar || null,
          urutan: Number(v.urutan) || 1,
          aktif: !!v.aktif
        };
        if (row) await DB.update("banner_slides", row.id, data);
        else await DB.insert("banner_slides", data);
        slideImg = null;
        toast("Slide disimpan");
        await reload(["banner_slides"]);
      }
    });
    attachSlideImage(row ? row.gambar_url : null);
  }

  ACT.slideNew = () => { closeSheets(); slideForm(null); };
  ACT.slideEdit = (id) => { closeSheets(); slideForm(byId("banner_slides", id)); };

  ACT.slideToggle = async (id) => {
    try {
      const s = byId("banner_slides", id);
      await DB.update("banner_slides", id, { aktif: !s.aktif });
      toast(s.aktif ? "Slide disembunyikan" : "Slide ditampilkan");
      await reload(["banner_slides"]);
      closeSheets();
      ACT.slideManage();
    } catch (err) { toast(err.message); }
  };

  ACT.slideMove = async (id, el) => {
    const order = sortedSlides();
    const i = order.findIndex((x) => x.id === id);
    const j = el.dataset.dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    try {
      for (let k = 0; k < order.length; k++) {
        if (Number(order[k].urutan) !== k + 1) await DB.update("banner_slides", order[k].id, { urutan: k + 1 });
      }
      await reload(["banner_slides"]);
      closeSheets();
      ACT.slideManage();
    } catch (err) { toast(err.message); }
  };

  ACT.slideDelete = async (id) => {
    if (!confirm("Hapus slide ini?")) return;
    try {
      await DB.remove("banner_slides", id);
      toast("Slide dihapus");
      await reload(["banner_slides"]);
      closeSheets();
      ACT.slideManage();
    } catch (err) { toast(err.message); }
  };

  /* ---------- Detail penjualan per sparepart ---------- */
  ACT.dashPeriod = (id) => {
    F("dash", { p: "30" }).p = id;
    renderPage();
  };

  ACT.spSales = (id) => {
    const p = F("dash", { p: "30" }).p;
    const sp = byId("sparepart", id) || { nama: "Sparepart" };
    const rows = saleRows().filter((r) => r.spId === id && r.date >= startOf(p)).sort((a, b) => b.date - a.date);
    const t = totals(rows);
    const avg = t.qty ? t.rev / t.qty : 0;
    const body = `
      <div class="card" style="margin-bottom:12px">
        <div style="font-weight:800;font-size:16px;letter-spacing:-.01em">${esc(sp.nama)}</div>
        <div style="font-size:12px;color:var(--ink-2);margin-top:4px">${esc(sp.kode || "-")} · ${esc(sp.kategori || "-")} · Stok sekarang ${num(sp.stok)} ${esc(sp.satuan || "")}</div>
      </div>
      <div class="kpi-grid">
        ${kpi("Terjual", num(t.qty) + " " + esc(sp.satuan || ""), t.trx + " transaksi", "package", "#6C47FF", "#F0ECFF")}
        ${kpi("Omzet", rp(t.rev), periodLabel(p) + " terakhir", "wallet", "#FF7A2F", "#FFF1E8")}
        ${kpi("Laba kotor", rp(t.laba), "Harga beli saat ini", "trend", "#16A34A", "#DCFCE7")}
        ${kpi("Rata-rata harga", rp(avg), "Per " + esc(sp.satuan || "unit"), "cart", "#2563EB", "#DBEAFE")}
      </div>
      <div class="card chart-card" style="margin-top:12px">
        <div class="card-head"><div><h4>Tren penjualan</h4><p>${periodLabel(p)} terakhir</p></div></div>
        ${rows.length ? areaChart(series(rows, p)) : emptyState("Tidak ada penjualan pada periode ini")}
      </div>
      <div class="section-head"><h3>Riwayat transaksi</h3><span style="font-size:12px;color:var(--ink-2);font-weight:600">${t.trx} transaksi</span></div>
      <div class="list">${rows.map((r) => `<div class="item">
          <div class="thumb">${svg("receipt")}</div>
          <div class="main">
            <div class="title">${esc(r.no)} · ${esc(r.plat)}</div>
            <div class="meta">${fdate(r.date)} · ${num(r.qty)} ${esc(r.satuan)} × ${rp(r.harga)}</div>
          </div>
          <div class="right">${rp(r.rev)}<div style="font-size:11px;font-weight:700;color:${r.laba >= 0 ? "var(--success)" : "var(--danger)"};margin-top:3px">Laba ${rp(r.laba)}</div></div>
        </div>`).join("") || emptyState("Belum ada transaksi")}</div>
      <p style="font-size:11.5px;color:var(--muted);margin-top:14px">Laba dihitung dari omzet dikurangi harga beli sparepart saat ini.</p>`;
    openSheet("Detail penjualan", body);
  };

  /* ---------- Beranda admin ---------- */
  PAGES.beranda = () => {
    if (role() !== "admin") {
      // Staf melihat slide yang sedang tampil (tanpa tombol kelola) di atas beranda biasa
      return origBeranda().replace('<div class="content-inner">', '<div class="content-inner">' + sliderHtml());
    }

    const d = S.data;
    const p = F("dash", { p: "30" }).p;
    const start = startOf(p);
    const rows = saleRows().filter((r) => r.date >= start);
    const t = totals(rows);
    const list = products(rows);
    const menipis = d.sparepart.filter(isLow);
    const aktif = d.servis.filter((s) => s.status === "antre" || s.status === "dikerjakan");
    const terbaru = d.servis.slice().sort((a, b) => String(b.tanggal_masuk).localeCompare(String(a.tanggal_masuk))).slice(0, 4);
    const margin = t.rev ? Math.round((t.laba / t.rev) * 100) : 0;
    const jam = new Date().getHours();
    const sapa = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";

    const quick = [
      ["Servis baru", "servisNew", "plus", "#6C47FF", "#F0ECFF"],
      ["Sparepart", "sparepart", "package", "#FF7A2F", "#FFF1E8"],
      ["Pengadaan", "pengadaan", "truck", "#2563EB", "#DBEAFE"],
      ["Pelanggan", "pelanggan", "user", "#16A34A", "#DCFCE7"],
      ["Laporan", "laporan", "chart", "#6C47FF", "#F0ECFF"],
      ["Staf", "staf", "users", "#2563EB", "#DBEAFE"]
    ];
    const quickHtml = quick.map(([label, key, ic, c, bg]) => {
      const isAct = key === "servisNew";
      return `<button class="service-icon" data-act="${isAct ? "servisNew" : "go"}" data-id="${isAct ? "" : key}" style="--c:${c};--c-bg:${bg}">
        <span class="ico">${svg(ic)}</span>${esc(label)}</button>`;
    }).join("");

    const hari = fdate(new Date());
    return topbar("Hai, Admin", sapa + " · " + hari, `<div class="avatar">${esc(ini(S.session.nama))}</div>`) +
      sliderHtml() +
      sectionHead("Menu cepat") +
      `<div class="service-grid">${quickHtml}</div>` +

      `<div class="kpi-grid" style="margin-top:18px">
        ${kpi("Omzet sparepart", rp(t.rev), periodLabel(p), "wallet", "#6C47FF", "#F0ECFF")}
        ${kpi("Item terjual", num(t.qty), t.trx + " transaksi", "package", "#FF7A2F", "#FFF1E8")}
        ${kpi("Laba kotor", rp(t.laba), margin + "% dari omzet", "trend", "#16A34A", "#DCFCE7")}
        ${kpi("Servis aktif", num(aktif.length), menipis.length + " stok menipis", "wrench", "#2563EB", "#DBEAFE")}
      </div>` +

      `<section class="card chart-card" style="margin-top:14px">
        <div class="card-head">
          <div><h4>Penjualan sparepart</h4><p>Omzet harian dari sparepart yang dipakai servis</p></div>
          <div class="seg">${PERIODS.map(([k, l]) => `<button class="${k === p ? "active" : ""}" data-act="dashPeriod" data-id="${k}">${l}</button>`).join("")}</div>
        </div>
        ${rows.length ? areaChart(series(rows, p)) : emptyState("Belum ada penjualan sparepart pada periode ini")}
      </section>` +

      `<section class="card" style="margin-top:14px">
        <div class="card-head"><div><h4>Penjualan per sparepart</h4><p>Ketuk item untuk melihat detail penjualan</p></div></div>
        ${list.length ? barList(list) : emptyState("Belum ada item yang terjual pada periode ini")}
      </section>` +

      sectionHead("Servis terbaru", `<a href="#" data-act="go" data-id="servis">Lihat semua</a>`) +
      `<div class="list">${terbaru.length ? terbaru.map(U.servisItemHtml).join("") : emptyState("Belum ada servis")}</div>` +
      sectionHead("Stok menipis", `<a href="#" data-act="go" data-id="sparepart">Lihat semua</a>`) +
      `<div class="list">${menipis.length ? menipis.slice(0, 4).map(U.spItemHtml).join("") : emptyState("Semua stok aman")}</div>`;
  };
})();

/* =====================================================
   KASIR ETALASE: pilih sparepart (oli, ban, kampas, dan lain-lain), keranjang,
   pembayaran, nota penjualan, dan riwayat penjualan.
   Juga menyediakan pengecilan gambar (U.resizeImage) untuk foto produk.
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, PAGES, ACT, DB, svg, esc, rp, num, fdate, topbar, emptyState, toast, role, renderPage, closeSheets, byId, isLow } = U;

  const METODE = [["tunai", "Tunai"], ["transfer", "Transfer"], ["lainnya", "Lainnya"]];
  const F = () => S.filter.et || (S.filter.et = { q: "", kat: "all", tab: "jual", cart: {}, nama: "", metode: "tunai", bayar: "" });
  let busyPay = false;

  /* ---------- Gambar: diperkecil di perangkat sebelum disimpan ke database ---------- */
  function resizeImage(file, max, budget) {
    const maxSide = max || 640;
    const limit = budget || 200000;
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) return reject(new Error("File harus berupa gambar"));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * k));
        const h = Math.max(1, Math.round(img.naturalHeight * k));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let q = 0.82;
        let out = c.toDataURL("image/jpeg", q);
        while (out.length > limit && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
        URL.revokeObjectURL(url);
        if (out.length > limit * 1.4) reject(new Error("Gambar masih terlalu besar, pilih gambar lain"));
        else resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Gambar tidak bisa dibaca, coba format JPG atau PNG")); };
      img.src = url;
    });
  }
  U.resizeImage = resizeImage;

  /* ---------- Keranjang ---------- */
  function cartLines() {
    const cart = F().cart;
    return Object.keys(cart)
      .map((id) => { const sp = byId("sparepart", id); return sp && cart[id] > 0 ? { sp, qty: cart[id] } : null; })
      .filter(Boolean);
  }
  const cartTotal = () => cartLines().reduce((a, l) => a + Number(l.sp.harga_jual || 0) * l.qty, 0);
  const cartCount = () => cartLines().reduce((a, l) => a + l.qty, 0);

  function addToCart(id) {
    const sp = byId("sparepart", id);
    if (!sp) throw new Error("Sparepart tidak ditemukan");
    const f = F();
    const have = f.cart[id] || 0;
    if (have + 1 > Number(sp.stok)) throw new Error("Stok " + sp.nama + " tersisa " + sp.stok);
    f.cart[id] = have + 1;
    return sp;
  }

  function setQty(id, qty) {
    if (qty <= 0) delete F().cart[id];
    else F().cart[id] = qty;
  }

  /* ---------- Tampilan produk ---------- */
  function productCard(sp) {
    const inCart = F().cart[sp.id] || 0;
    const stok = Number(sp.stok) || 0;
    const habis = stok <= 0;
    const bisaTambah = !habis && inCart < stok;
    const img = sp.gambar
      ? `<img src="${sp.gambar}" alt="" loading="lazy">`
      : `<span class="et-ph">${svg("package")}</span>`;
    const stokCls = habis ? "bad" : isLow(sp) ? "warn" : "";
    return `<article class="et-card${habis ? " is-out" : ""}">
      <div class="et-img">${img}${inCart ? `<span class="et-badge">${inCart}</span>` : ""}</div>
      <div class="et-body">
        <div class="et-cat">${esc(sp.kategori || "Umum")}</div>
        <div class="et-name">${esc(sp.nama)}</div>
        <div class="et-price">${rp(sp.harga_jual)}</div>
        <div class="et-foot">
          <span class="et-stok ${stokCls}">${habis ? "Habis" : "Stok " + num(stok)}</span>
          <button type="button" class="et-add" data-act="etAdd" data-id="${sp.id}" ${bisaTambah ? "" : "disabled"} aria-label="Tambah ${esc(sp.nama)}">${svg("plus")}</button>
        </div>
      </div>
    </article>`;
  }

  function jualHtml() {
    const f = F();
    const q = f.q.trim().toLowerCase();
    const kats = [...new Set(S.data.sparepart.map((s) => s.kategori).filter(Boolean))].sort();
    const list = S.data.sparepart
      .filter((sp) => f.kat === "all" || sp.kategori === f.kat)
      .filter((sp) => !q || [sp.nama, sp.kode, sp.barcode, sp.kategori].some((x) => String(x || "").toLowerCase().includes(q)))
      .sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    const chips = ["all"].concat(kats).map((k) =>
      `<button type="button" class="chip ${f.kat === k ? "active" : ""}" data-act="etKat" data-id="${esc(k)}">${k === "all" ? "Semua" : esc(k)}</button>`
    ).join("");
    return `<div class="search">${svg("search")}<input class="input" data-etq placeholder="Cari oli, ban, kampas, atau barcode" value="${esc(f.q)}" aria-label="Cari produk"></div>
      <div class="chips et-chips">${chips}</div>
      ${list.length ? `<div class="et-grid">${list.map(productCard).join("")}</div>` : emptyState("Produk tidak ditemukan")}`;
  }

  function todayStat() {
    const hari = new Date().toDateString();
    const list = (S.data.penjualan || []).filter((p) => new Date(p.tanggal).toDateString() === hari);
    return { n: list.length, total: list.reduce((a, p) => a + Number(p.total || 0), 0) };
  }

  function riwayatHtml() {
    const list = (S.data.penjualan || []).slice()
      .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))
      .slice(0, 80);
    if (!list.length) return emptyState("Belum ada penjualan etalase");
    return `<div class="list">${list.map((p) => `<div class="item et-row" data-act="pjCetak" data-id="${p.id}">
        <div class="thumb">${svg("receipt")}</div>
        <div class="main">
          <div class="title">${esc(p.no_nota)}</div>
          <div class="meta">${fdate(p.tanggal)} · ${esc(p.nama_pembeli || "Umum")} · ${esc(p.metode_bayar || "tunai")}</div>
        </div>
        <div class="right"><b>${rp(p.total)}</b></div>
      </div>`).join("")}</div>`;
  }

  PAGES.etalase = () => {
    const f = F();
    const jual = f.tab === "jual";
    const today = todayStat();
    const sub = jual ? (cartCount() ? cartCount() + " item di keranjang" : "Etalase sparepart") : "Riwayat penjualan";
    const scanBtn = `<button type="button" class="btn btn-primary btn-sm" data-act="etScan">${svg("scan")} Scan</button>`;
    const tabs = `<div class="et-tabs" role="tablist">
        <button type="button" role="tab" class="${jual ? "on" : ""}" data-act="etTab" data-id="jual">${svg("cart")} Jual</button>
        <button type="button" role="tab" class="${!jual ? "on" : ""}" data-act="etTab" data-id="riwayat">${svg("receipt")} Riwayat</button>
      </div>`;
    const stat = `<div class="et-stat"><span>Hari ini</span><b>${today.n} transaksi</b><b>${rp(today.total)}</b></div>`;
    const bar = jual && cartCount()
      ? `<button type="button" class="et-bar" data-act="etCart">
           <span class="et-bar-l">${svg("cart")}<span>${cartCount()} item</span></span>
           <b>${rp(cartTotal())}</b>
           <span class="et-bar-go">Bayar ${svg("arrowRight")}</span>
         </button>`
      : "";
    return topbar("Kasir Etalase", sub, scanBtn) +
      `<div class="content-inner et-wrap">${tabs}${stat}${jual ? jualHtml() : riwayatHtml()}</div>${bar}`;
  };

  /* ---------- Aksi halaman ---------- */
  ACT.etTab = (id) => { F().tab = id === "riwayat" ? "riwayat" : "jual"; renderPage(); };
  ACT.etKat = (id) => { F().kat = id; renderPage(); };

  ACT.etAdd = (id) => {
    try { addToCart(id); renderPage(); }
    catch (e) { toast(e.message); }
  };

  ACT.etScan = () => {
    window.Scanner.open({
      title: "Scan untuk kasir",
      hint: "Setiap scan menambah 1 item ke keranjang",
      onCode: (code, api) => {
        const sp = U.findSparepart(code);
        if (!sp) return api.say("Barcode " + code + " tidak terdaftar");
        try {
          addToCart(sp.id);
          api.say(sp.nama + " · " + F().cart[sp.id] + " di keranjang");
          renderPage();
        } catch (e) {
          api.say(e.message);
        }
      }
    });
  };

  /* ---------- Keranjang & pembayaran ---------- */
  function updateKembali() {
    const total = cartTotal();
    const k = (Number(F().bayar) || 0) - total;
    const box = document.querySelector(".et-kembali");
    if (box) {
      box.classList.toggle("bad", k < 0);
      const lbl = box.querySelector("span");
      if (lbl) lbl.textContent = k < 0 ? "Kurang" : "Kembali";
      const val = box.querySelector("b");
      if (val) val.textContent = rp(Math.abs(k));
    }
    const btn = document.getElementById("etBayarBtn");
    if (btn) btn.disabled = k < 0 || !cartLines().length || busyPay;
  }

  function renderCart() {
    const body = document.getElementById("etBody");
    if (!body) return;
    const f = F();
    const lines = cartLines();
    if (!lines.length) {
      body.innerHTML = emptyState("Keranjang masih kosong. Pilih sparepart dari etalase.");
      return;
    }
    const total = cartTotal();
    const kembali = (Number(f.bayar) || 0) - total;
    body.innerHTML = `
      <div class="et-lines">${lines.map((l) => `<div class="et-line">
          <div class="et-line-img">${l.sp.gambar ? `<img src="${l.sp.gambar}" alt="">` : svg("package")}</div>
          <div class="et-line-main">
            <div class="et-line-name">${esc(l.sp.nama)}</div>
            <div class="et-line-sub">${rp(l.sp.harga_jual)} · stok ${num(l.sp.stok)}</div>
          </div>
          <div class="et-line-end">
            <div class="et-stepper">
              <button type="button" data-act="etMinus" data-id="${l.sp.id}" aria-label="Kurangi">${svg("minus")}</button>
              <b>${l.qty}</b>
              <button type="button" data-act="etPlus" data-id="${l.sp.id}" aria-label="Tambah" ${l.qty >= Number(l.sp.stok) ? "disabled" : ""}>${svg("plus")}</button>
            </div>
            <div class="et-line-sum">${rp(Number(l.sp.harga_jual) * l.qty)}</div>
          </div>
        </div>`).join("")}
      </div>
      <div class="et-pay">
        <div class="field"><label for="etNama">Nama pembeli (opsional)</label>
          <input class="input" id="etNama" value="${esc(f.nama)}" placeholder="Kosongkan jika umum"></div>
        <div class="et-metode">${METODE.map(([k, l]) =>
          `<button type="button" class="chip ${f.metode === k ? "active" : ""}" data-act="etMetode" data-id="${k}">${l}</button>`).join("")}</div>
        <div class="et-total"><span>Total</span><b>${rp(total)}</b></div>
        <div class="field"><label for="etBayar">Uang diterima (Rp)</label>
          <div class="et-bayar">
            <input class="input" id="etBayar" type="number" inputmode="numeric" min="0" value="${esc(f.bayar)}" placeholder="0">
            <button type="button" class="btn btn-ghost btn-sm" data-act="etPas">Uang pas</button>
          </div>
        </div>
        <div class="et-kembali ${kembali < 0 ? "bad" : ""}"><span>${kembali < 0 ? "Kurang" : "Kembali"}</span><b>${rp(Math.abs(kembali))}</b></div>
        <button type="button" class="btn btn-primary btn-block btn-lg" id="etBayarBtn" data-act="etBayarGo" ${kembali < 0 ? "disabled" : ""}>${svg("check")} Bayar & cetak nota</button>
      </div>`;
  }

  function openCartSheet() {
    const old = document.getElementById("etOverlay");
    if (old) old.remove();
    const ov = document.createElement("div");
    ov.className = "overlay";
    ov.id = "etOverlay";
    ov.innerHTML = `<div class="sheet et-sheet" role="dialog" aria-label="Keranjang dan pembayaran">
        <div class="sheet-head"><h2>Keranjang & Pembayaran</h2><button type="button" class="x" data-close aria-label="Tutup">&times;</button></div>
        <div id="etBody"></div>
      </div>`;
    ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest("[data-close]")) ov.remove(); });
    document.getElementById("app").appendChild(ov);
    renderCart();
  }

  function refreshCart() {
    renderCart();
    renderPage();
  }

  ACT.etCart = () => { closeSheets(); openCartSheet(); };
  ACT.etPlus = (id) => {
    const sp = byId("sparepart", id);
    const q = F().cart[id] || 0;
    if (!sp || q + 1 > Number(sp.stok)) return toast("Stok tidak cukup");
    setQty(id, q + 1);
    refreshCart();
  };
  ACT.etMinus = (id) => { setQty(id, (F().cart[id] || 0) - 1); refreshCart(); };
  ACT.etMetode = (id) => { F().metode = id; renderCart(); };
  ACT.etPas = () => { F().bayar = String(cartTotal()); renderCart(); };

  ACT.etBayarGo = async () => {
    const f = F();
    const lines = cartLines();
    if (busyPay || !lines.length) return;
    const total = cartTotal();
    const bayar = Number(f.bayar) || 0;
    if (bayar < total) return toast("Uang diterima kurang dari total");
    busyPay = true;
    updateKembali();
    try {
      const pj = await DB.buatPenjualan(
        (f.nama || "").trim(),
        f.metode,
        bayar,
        lines.map((l) => ({ sparepart_id: l.sp.id, qty: l.qty }))
      );
      f.cart = {};
      f.bayar = "";
      f.nama = "";
      f.metode = "tunai";
      await U.reload(["sparepart", "mutasi_stok", "penjualan", "penjualan_item"]);
      const ov = document.getElementById("etOverlay");
      if (ov) ov.remove();
      toast("Penjualan " + pj.no_nota + " tersimpan");
      ACT.pjCetak(pj.id);
    } catch (err) {
      toast(err.message || "Pembayaran gagal");
      try { await U.reload(["sparepart"]); } catch (e) { /* data tetap dipakai apa adanya */ }
      renderCart();
    } finally {
      busyPay = false;
      updateKembali();
    }
  };

  /* ---------- Input: pencarian, nama pembeli, uang diterima ---------- */
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.id === "etBayar") { F().bayar = t.value; updateKembali(); return; }
    if (t.id === "etNama") { F().nama = t.value; return; }
    if (t.hasAttribute("data-etq")) {
      F().q = t.value;
      const pos = t.selectionStart;
      renderPage();
      const again = document.querySelector("[data-etq]");
      if (again) {
        again.focus();
        try { again.setSelectionRange(pos, pos); } catch (err) { /* abaikan */ }
      }
    }
  });
})();

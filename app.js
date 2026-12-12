/* =====================================================
   INTI APLIKASI: sesi, navigasi, login, identitas bengkel, komponen bersama
   Halaman lain: screens.js, pages.js, dashboard.js, nota.js, settings.js
   ===================================================== */
(function () {
  const TABLES = ["staff", "pelanggan", "kendaraan", "supplier", "sparepart", "servis", "servis_item", "pengadaan", "pengadaan_item", "mutasi_stok", "banner_slides", "pengaturan", "stok_opname", "stok_opname_item", "penjualan", "penjualan_item"];
  // Tabel yang boleh belum ada di database (jika SQL versi terbaru belum dijalankan, aplikasi tetap berjalan)
  const OPTIONAL = ["pengaturan", "stok_opname", "stok_opname_item", "penjualan", "penjualan_item"];
  const S = { session: null, data: {}, route: "beranda", params: {}, filter: {}, loginTab: "staf" };
  const ACT = {};
  const PAGES = {};

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
  const num = (n) => Number(n || 0).toLocaleString("id-ID");
  const fdate = (d) => (d ? new Date(d).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "-");
  const ini = (s) => (String(s || "?").trim()[0] || "?").toUpperCase();
  const today = () => new Date().toISOString().slice(0, 10);
  const noBaru = (p) => {
    const d = new Date();
    const yy = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    return p + "-" + yy + "-" + String(Math.floor(Math.random() * 900) + 100);
  };
  const DB = window.DB;
  const PREVIEW = DB.PREVIEW;

  const STATUS_SERVIS = { antre: "Antre", dikerjakan: "Dikerjakan", selesai: "Selesai", diambil: "Diambil" };
  const STATUS_PO = { draft: "Draft", dipesan: "Dipesan", "diterima sebagian": "Diterima sebagian", diterima: "Diterima" };
  const BADGE_PO = { draft: "b-draft", dipesan: "b-dipesan", "diterima sebagian": "b-sebagian", diterima: "b-diterima" };
  const badge = (cls, text) => `<span class="badge ${cls}">${esc(text)}</span>`;
  const badgeServis = (st) => badge("b-" + st, STATUS_SERVIS[st] || st);
  const isLow = (sp) => Number(sp.stok) <= Number(sp.stok_minimum);

  /* Ikon dari icons.js + ui.js (window.ICONS) */
  const svg = (n, cls) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="${cls || ""}">${(window.ICONS && window.ICONS[n]) || ""}</svg>`;

  /* ---------- Hak akses ---------- */
  const ROUTE_ROLES = {
    beranda: ["admin", "kasir", "mekanik"],
    servis: ["admin", "kasir", "mekanik"],
    "servis-detail": ["admin", "kasir", "mekanik"],
    sparepart: ["admin", "kasir", "mekanik"],
    pengadaan: ["admin"],
    "pengadaan-detail": ["admin"],
    pelanggan: ["admin", "kasir"],
    lainnya: ["admin", "kasir", "mekanik"],
    supplier: ["admin"],
    laporan: ["admin"],
    staf: ["admin"],
    pengaturan: ["admin"],
    opname: ["admin", "kasir"],
    "opname-detail": ["admin", "kasir"],
    etalase: ["admin", "kasir"]
  };
  const CAN = {
    "sparepart.edit": ["admin"],
    "servis.edit": ["admin", "kasir", "mekanik"],
    "servis.delete": ["admin", "kasir"],
    "servis.bayar": ["admin", "kasir"],
    "pelanggan.edit": ["admin", "kasir"],
    "pengadaan.edit": ["admin"],
    "supplier.edit": ["admin"],
    "staf.edit": ["admin"]
  };
  const role = () => (S.session ? S.session.role : null);
  const can = (action) => (CAN[action] || []).includes(role());
  const canRoute = (r) => (ROUTE_ROLES[r] || []).includes(role());

  const MENU = {
    admin: [["beranda", "Beranda", "home"], ["etalase", "Kasir", "cart"], ["servis", "Servis", "wrench"], ["sparepart", "Sparepart", "package"], ["pengadaan", "Pengadaan", "truck"], ["lainnya", "Lainnya", "grid"]],
    kasir: [["beranda", "Beranda", "home"], ["etalase", "Kasir", "cart"], ["servis", "Servis", "wrench"], ["sparepart", "Sparepart", "package"], ["pelanggan", "Pelanggan", "user"], ["lainnya", "Lainnya", "grid"]],
    mekanik: [["beranda", "Beranda", "home"], ["servis", "Servis", "wrench"], ["sparepart", "Sparepart", "package"], ["lainnya", "Lainnya", "grid"]]
  };
  const ROLE_LABEL = { admin: "Admin / Pemilik", kasir: "Kasir", mekanik: "Mekanik" };

  /* ---------- Identitas bengkel (nama, logo, alamat) ---------- */
  const BRAND_DEFAULT = { nama: "Bengkel Anda", alamat: "", telepon: "", footer: "Terima kasih atas kepercayaan Anda.", logo: null };
  function brand() {
    const r = (S.data.pengaturan || [])[0];
    if (!r) return Object.assign({}, BRAND_DEFAULT);
    return {
      nama: r.nama || BRAND_DEFAULT.nama,
      alamat: r.alamat || "",
      telepon: r.telepon || "",
      footer: r.footer || "",
      logo: r.logo || null
    };
  }
  const markHtml = (b) => `<div class="brand-mark">${b.logo ? `<img src="${b.logo}" alt="">` : svg("wrench")}</div>`;

  /* ---------- Overlay / form / toast ---------- */
  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast";
    t.setAttribute("role", "status");
    t.textContent = msg;
    ($("#app") || document.body).appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  function closeSheets() { document.querySelectorAll("#app .overlay").forEach((o) => o.remove()); }

  function fieldHtml(f) {
    const id = "f_" + f.name;
    const req = f.required ? " *" : "";
    let input;
    if (f.type === "textarea") input = `<textarea class="input" id="${id}" name="${f.name}" placeholder="${esc(f.placeholder || "")}">${esc(f.value)}</textarea>`;
    else if (f.type === "select") {
      input = `<select class="input" id="${id}" name="${f.name}">` +
        (f.options || []).map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(f.value) ? "selected" : ""}>${esc(o.label)}</option>`).join("") +
        `</select>`;
    } else if (f.type === "checkbox") {
      return `<div class="field" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="${id}" name="${f.name}" ${f.value ? "checked" : ""}><label for="${id}">${esc(f.label)}</label></div>`;
    } else {
      input = `<input class="input" id="${id}" name="${f.name}" type="${f.type || "text"}" value="${esc(f.value == null ? "" : f.value)}" placeholder="${esc(f.placeholder || "")}" ${f.step ? `step="${f.step}"` : ""} ${f.min != null ? `min="${f.min}"` : ""} ${f.autocomplete ? `autocomplete="${f.autocomplete}"` : ""}>`;
    }
    return `<div class="field"><label for="${id}">${esc(f.label)}${req}</label>${input}</div>`;
  }

  function openForm(opt) {
    const ov = document.createElement("div");
    ov.className = "overlay";
    ov.innerHTML =
      `<div class="sheet" role="dialog">
         <div class="sheet-head"><h2>${esc(opt.title)}</h2><button type="button" class="x" data-close aria-label="Tutup">&times;</button></div>
         <form id="__form" novalidate>
           ${opt.fields.map(fieldHtml).join("")}
           <div class="sheet-foot">
             <button type="button" class="btn btn-ghost" data-close>Batal</button>
             <button type="submit" class="btn btn-primary">${esc(opt.submitLabel || "Simpan")}</button>
           </div>
         </form>
       </div>`;
    $("#app").appendChild(ov);
    const close = () => ov.remove();
    ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest("[data-close]")) close(); });
    const form = ov.querySelector("#__form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const vals = {};
      for (const f of opt.fields) {
        const el = form.elements[f.name];
        let v = f.type === "checkbox" ? el.checked : el.value;
        if (f.type === "number") v = v === "" ? null : Number(v);
        if (f.required && (v === "" || v == null)) { toast(f.label + " wajib diisi"); el.focus(); return; }
        if (f.type === "number" && v != null && isNaN(v)) { toast(f.label + " harus berupa angka"); el.focus(); return; }
        vals[f.name] = v;
      }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      try {
        const r = await opt.onSubmit(vals, close);
        if (r !== false) close();
      } catch (err) {
        toast(err.message || "Terjadi kesalahan");
        btn.disabled = false;
      }
    };
    setTimeout(() => { const first = form.querySelector("input,select,textarea"); if (first) first.focus(); }, 60);
    return { close };
  }

  function openSheet(title, bodyHtml) {
    const ov = document.createElement("div");
    ov.className = "overlay";
    ov.innerHTML =
      `<div class="sheet" role="dialog">
         <div class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="x" data-close aria-label="Tutup">&times;</button></div>
         <div>${bodyHtml}</div>
       </div>`;
    $("#app").appendChild(ov);
    ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest("[data-close]")) ov.remove(); });
    return { el: ov, close: () => ov.remove() };
  }

  /* ---------- Data ---------- */
  // Tabel pengaturan dibaca terpisah: jika belum dibuat di database, aplikasi tetap berjalan dengan nilai standar
  async function fetchTables(list) {
    const res = await Promise.all(list.map((t) => (OPTIONAL.includes(t) ? DB.list(t).catch(() => []) : DB.list(t))));
    list.forEach((t, i) => (S.data[t] = res[i]));
  }
  const loadAll = () => fetchTables(TABLES);
  async function reload(names) {
    await fetchTables(names && names.length ? names : TABLES);
    renderPage();
  }
  const byId = (table, id) => (S.data[table] || []).find((r) => r.id === id);

  /* ---------- Navigasi ---------- */
  function go(route, params) {
    if (!canRoute(route)) { toast("Menu ini tidak tersedia untuk peran Anda."); return; }
    S.route = route;
    S.params = params || {};
    render();
    const page = $("#page");
    if (page) page.scrollTop = 0;
  }

  function topbar(title, sub, right) {
    return `<div class="topbar"><div><h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</div><div>${right || ""}</div></div>`;
  }
  function sectionHead(title, linkHtml) {
    return `<div class="section-head"><h3>${esc(title)}</h3>${linkHtml || ""}</div>`;
  }
  function emptyState(text) {
    return `<div class="empty"><div class="ico-empty">${svg("package")}</div>${esc(text)}</div>`;
  }

  /* ---------- Login ---------- */
  function renderLogin() {
    const b = brand();
    const isStaf = S.loginTab === "staf";
    const logo = b.logo ? `<img class="auth-logo-img" src="${b.logo}" alt="">` : svg("wrench");
    const quick = PREVIEW
      ? `<div class="auth-quick"><span>Coba cepat:</span>
           <button type="button" data-act="quick" data-id="admin">Admin</button>
           <button type="button" data-act="quick" data-id="kasir">Kasir</button>
           <button type="button" data-act="quick" data-id="mekanik">Mekanik</button>
         </div>`
      : "";
    $("#app").innerHTML =
      (PREVIEW ? `<div class="preview-banner">Mode Preview - data uji coba, belum terhubung ke Supabase</div>` : "") +
      `<div class="auth">
         <aside class="auth-hero">
           <div class="auth-brand">
             <div class="auth-logo">${logo}</div>
             <div><div class="auth-name">${esc(b.nama)}</div><div class="auth-tag">Servis motor &amp; pengadaan sparepart</div></div>
           </div>
           <ul class="auth-points">
             <li>${svg("wrench")}<span>Antrean dan status servis terpantau</span></li>
             <li>${svg("package")}<span>Stok sparepart berkurang dan bertambah otomatis</span></li>
             <li>${svg("receipt")}<span>Nota siap cetak untuk printer 58 mm dan 80 mm</span></li>
           </ul>
           <div class="auth-foot">&copy; ${new Date().getFullYear()} ${esc(b.nama)}</div>
         </aside>
         <main class="auth-main">
           <div class="auth-card">
             <div class="auth-card-head">
               <h1>Selamat datang</h1>
               <p>Masuk untuk melanjutkan ke dasbor bengkel.</p>
             </div>
             <div class="auth-tabs" role="tablist">
               <button type="button" role="tab" class="${isStaf ? "on" : ""}" data-act="tab" data-id="staf">${svg("users")} Staf</button>
               <button type="button" role="tab" class="${!isStaf ? "on" : ""}" data-act="tab" data-id="admin">${svg("shield")} Admin</button>
             </div>
             ${quick}
             <form id="loginForm" class="auth-form" novalidate>
               <label class="auth-field"><span>${isStaf ? "Username" : "Email"}</span>
                 <div class="auth-input">${svg("user")}
                   <input id="lg_user" name="user" type="${isStaf ? "text" : "email"}" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="${isStaf ? "Masukkan username" : "nama@email.com"}">
                 </div>
               </label>
               <label class="auth-field"><span>Password</span>
                 <div class="auth-input">${svg("lock")}
                   <input id="lg_pass" name="pass" type="password" autocomplete="current-password" placeholder="Masukkan password">
                   <button type="button" class="auth-eye" data-act="togglePw" aria-label="Tampilkan password">${svg("eye")}</button>
                 </div>
               </label>
               <div class="auth-err" id="lgErr" role="alert" hidden></div>
               <button class="btn btn-primary btn-block btn-lg" id="lgBtn" type="submit">
                 <span class="spin-sm" hidden></span><span class="lbl">Masuk</span>
               </button>
             </form>
           </div>
           <p class="auth-copy">Servis Motor &amp; Sparepart &middot; v2</p>
         </main>
       </div>`;

    const showErr = (m) => { const el = $("#lgErr"); el.textContent = m; el.hidden = false; };
    const setBusy = (on) => {
      const btn = $("#lgBtn");
      btn.disabled = on;
      btn.querySelector(".spin-sm").hidden = !on;
      btn.querySelector(".lbl").textContent = on ? "Memeriksa..." : "Masuk";
    };
    $("#loginForm").onsubmit = async (e) => {
      e.preventDefault();
      const u = $("#lg_user").value.trim();
      const p = $("#lg_pass").value;
      $("#lgErr").hidden = true;
      if (!u || !p) { showErr("Isi " + (isStaf ? "username" : "email") + " dan password terlebih dahulu."); return; }
      setBusy(true);
      try {
        const sess = isStaf ? await DB.loginStaff(u, p) : await DB.loginAdmin(u, p);
        await startSession(sess);
      } catch (err) {
        showErr(err.message || "Gagal masuk. Coba lagi.");
        setBusy(false);
      }
    };
    setTimeout(() => { const el = $("#lg_user"); if (el && !el.value) el.focus(); }, 60);
  }

  async function startSession(sess) {
    S.session = sess;
    DB.saveSession(sess);
    S.route = "beranda";
    try { await loadAll(); } catch (err) { toast(err.message); }
    render();
  }

  async function logout() {
    try { if (role() === "admin") await DB.logoutAdmin(); } catch (e) {}
    DB.clearSession();
    S.session = null;
    S.route = "beranda";
    render();
  }

  /* ---------- Shell ---------- */
  function renderShell() {
    const menu = MENU[role()] || MENU.kasir;
    const b = brand();
    const navHtml = (cls) => menu.map(([r, label, ic]) => {
      const active = S.route === r ||
        (S.route === "servis-detail" && r === "servis") ||
        (S.route === "pengadaan-detail" && r === "pengadaan") ||
        (["supplier", "laporan", "staf", "pengaturan", "opname", "opname-detail"].includes(S.route) && r === "lainnya");
      return `<button class="nav-item ${cls || ""} ${active ? "active" : ""}" data-act="go" data-id="${r}">${svg(ic)}<span>${label}</span></button>`;
    }).join("");
    $("#app").innerHTML =
      `<aside class="sidebar">
         <div class="brand">${markHtml(b)}<div class="brand-text">${esc(b.nama)}<small>Servis &amp; Sparepart</small></div></div>
         ${navHtml()}
         <div class="side-user">
           <div class="avatar">${esc(ini(S.session.nama))}</div>
           <div class="su-info"><div class="su-name">${esc(S.session.nama)}</div><div class="su-role">${esc(ROLE_LABEL[role()] || role())}</div></div>
         </div>
       </aside>
       <div class="main-col">
         ${PREVIEW ? `<div class="preview-banner">Mode Preview - data uji coba, belum terhubung ke Supabase</div>` : ""}
         <main id="page" class="content"></main>
       </div>
       <nav class="bottom-nav" style="grid-template-columns:repeat(${menu.length},1fr)">${navHtml()}</nav>`;
  }

  function renderPage() {
    const page = $("#page");
    if (!page) return;
    const fn = PAGES[S.route] || PAGES.beranda;
    try {
      page.innerHTML = fn();
    } catch (err) {
      page.innerHTML = `<div class="empty">Terjadi kesalahan tampilan: ${esc(err.message)}</div>`;
    }
    // Pulihkan fokus pada kolom pencarian setelah render ulang
    const f = S.focusFilter;
    if (f) {
      const el = page.querySelector(`[data-filter="${f}"]`);
      if (el) { el.focus(); const v = el.value; el.value = ""; el.value = v; }
    }
  }

  function render() {
    document.title = brand().nama + " · Servis Motor";
    if (!S.session) { renderLogin(); return; }
    renderShell();
    renderPage();
  }

  /* ---------- Beranda staf (kasir & mekanik); admin memakai dashboard.js ---------- */
  PAGES.beranda = () => {
    const d = S.data;
    const aktif = d.servis.filter((s) => s.status === "antre" || s.status === "dikerjakan");
    const menipis = d.sparepart.filter(isLow);
    const selesaiHariIni = d.servis.filter((s) => (s.status === "selesai" || s.status === "diambil") && String(s.tanggal_selesai || "").slice(0, 10) === today()).length;
    const antre = d.servis.filter((s) => s.status === "antre").length;
    const terbaru = [...d.servis].sort((a, b) => String(b.tanggal_masuk).localeCompare(String(a.tanggal_masuk))).slice(0, 5);

    const quick = role() === "mekanik"
      ? [["Antrean", "servis", "wrench", "#6C47FF", "#F0ECFF"], ["Sparepart", "sparepart", "package", "#FF7A2F", "#FFF1E8"]]
      : [["Servis baru", "servisNew", "plus", "#6C47FF", "#F0ECFF"], ["Pelanggan", "pelanggan", "user", "#16A34A", "#DCFCE7"], ["Sparepart", "sparepart", "package", "#FF7A2F", "#FFF1E8"], ["Servis", "servis", "wrench", "#2563EB", "#DBEAFE"]];
    const quickHtml = quick.map(([label, key, ic, c, bg]) => {
      const isAct = key === "servisNew";
      return `<button class="service-icon" data-act="${isAct ? "servisNew" : "go"}" data-id="${isAct ? "" : key}" style="--c:${c};--c-bg:${bg}"><span class="ico">${svg(ic)}</span>${esc(label)}</button>`;
    }).join("");

    return topbar("Halo, " + (S.session.nama || ""), "Ringkasan bengkel hari ini") +
      `<div class="content-inner">
         <div class="promo">
           <span class="tag">Hari ini</span>
           <h2>${antre} motor menunggu servis</h2>
           <p>${menipis.length} sparepart perlu segera diisi ulang</p>
         </div>
         ${sectionHead("Menu cepat")}
         <div class="service-grid">${quickHtml}</div>
         <div class="stat-grid" style="margin-top:16px">
           <div class="card stat"><div class="k">Servis aktif</div><div class="v">${aktif.length}</div></div>
           <div class="card stat"><div class="k">Selesai hari ini</div><div class="v">${selesaiHariIni}</div></div>
           <div class="card stat"><div class="k">Stok menipis</div><div class="v" style="color:${menipis.length ? "var(--danger)" : "inherit"}">${menipis.length}</div></div>
           <div class="card stat"><div class="k">Total sparepart</div><div class="v">${d.sparepart.length}</div></div>
         </div>
         ${sectionHead("Servis terbaru", `<a href="#" data-act="go" data-id="servis">Lihat semua</a>`)}
         <div class="list">${terbaru.length ? terbaru.map(servisItemHtml).join("") : emptyState("Belum ada servis")}</div>
         ${sectionHead("Stok menipis", `<a href="#" data-act="go" data-id="sparepart">Lihat semua</a>`)}
         <div class="list">${menipis.length ? menipis.slice(0, 4).map(spItemHtml).join("") : emptyState("Semua stok aman")}</div>
       </div>`;
  };

  /* ---------- Komponen daftar ---------- */
  function servisItemHtml(s) {
    const kd = byId("kendaraan", s.kendaraan_id) || {};
    const plat = kd.plat_nomor || "Tanpa plat";
    return `<div class="item" data-act="openServis" data-id="${s.id}">
      <div class="thumb">${svg("bike")}</div>
      <div class="main"><div class="title">${esc(plat)} ${kd.merk ? "· " + esc(kd.merk) : ""}</div>
        <div class="meta">${esc(s.no_servis)} · ${esc(s.keluhan || "-")}</div></div>
      <div class="right">${rp(s.total)}<div style="margin-top:5px">${badgeServis(s.status)}</div></div>
    </div>`;
  }
  // Foto produk jika ada, jika tidak inisial nama
  function thumbSp(sp) {
    return sp.gambar
      ? `<div class="thumb thumb-img"><img src="${sp.gambar}" alt=""></div>`
      : `<div class="thumb">${esc(ini(sp.nama))}</div>`;
  }

  function spItemHtml(sp) {
    return `<div class="item" data-act="spDetail" data-id="${sp.id}">
      ${thumbSp(sp)}
      <div class="main"><div class="title">${esc(sp.nama)}</div>
        <div class="meta">${esc(sp.kode || "-")} · ${esc(sp.kategori || "-")} · Rak ${esc(sp.lokasi_rak || "-")}</div></div>
      <div class="right">${num(sp.stok)} ${esc(sp.satuan || "")}<div style="margin-top:5px">${isLow(sp) ? badge("b-low", "Menipis") : ""}</div></div>
    </div>`;
  }

  /* ---------- Sparepart ---------- */
  PAGES.sparepart = () => {
    const f = S.filter.sp || (S.filter.sp = { q: "", chip: "all" });
    const q = f.q.toLowerCase();
    const list = S.data.sparepart.filter((sp) =>
      (!q || [sp.nama, sp.kode, sp.kategori, sp.lokasi_rak].some((x) => String(x || "").toLowerCase().includes(q))) &&
      (f.chip === "all" || isLow(sp))
    ).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    const addBtn = can("sparepart.edit") ? `<button class="btn btn-primary btn-sm" data-act="spNew">${svg("plus")} Tambah</button>` : "";
    return topbar("Sparepart", S.data.sparepart.length + " item", addBtn) +
      `<div class="content-inner">
         <div class="search">${svg("search")}<input class="input" data-filter="sp_q" placeholder="Cari nama, kode, atau rak" value="${esc(f.q)}"></div>
         <div class="chips">
           <button class="chip ${f.chip === "all" ? "active" : ""}" data-act="spChip" data-id="all">Semua</button>
           <button class="chip ${f.chip === "low" ? "active" : ""}" data-act="spChip" data-id="low">Stok menipis</button>
         </div>
         <div class="list">${list.length ? list.map(spItemHtml).join("") : emptyState("Belum ada sparepart")}</div>
       </div>`;
  };
  ACT.spChip = (id) => { S.filter.sp.chip = id; renderPage(); };

  ACT.spNew = () => {
    openForm({
      title: "Tambah Sparepart",
      submitLabel: "Simpan",
      fields: [
        { name: "kode", label: "Kode", placeholder: "Contoh: OLI-MX" },
        { name: "nama", label: "Nama sparepart", required: true },
        { name: "kategori", label: "Kategori", placeholder: "Oli, Rem, Kelistrikan..." },
        { name: "satuan", label: "Satuan", value: "pcs", placeholder: "pcs, botol, set" },
        { name: "harga_beli", label: "Harga beli (Rp)", type: "number", value: 0, min: 0 },
        { name: "harga_jual", label: "Harga jual (Rp)", type: "number", value: 0, min: 0 },
        { name: "stok", label: "Stok awal", type: "number", value: 0, min: 0 },
        { name: "stok_minimum", label: "Stok minimum", type: "number", value: 0, min: 0 },
        { name: "lokasi_rak", label: "Lokasi rak" }
      ],
      onSubmit: async (v) => {
        const row = await DB.insert("sparepart", {
          kode: v.kode || null, nama: v.nama, kategori: v.kategori || null, satuan: v.satuan || "pcs",
          harga_beli: v.harga_beli || 0, harga_jual: v.harga_jual || 0,
          stok: v.stok || 0, stok_minimum: v.stok_minimum || 0, lokasi_rak: v.lokasi_rak || null
        });
        if (row.stok > 0) {
          await DB.insert("mutasi_stok", { sparepart_id: row.id, tanggal: new Date().toISOString(), jenis: "masuk", qty: row.stok, referensi: "Stok awal", catatan: "Input sparepart baru" });
        }
        toast("Sparepart ditambahkan");
        await reload(["sparepart", "mutasi_stok"]);
      }
    });
  };

  ACT.spDetail = (id) => {
    const sp = byId("sparepart", id);
    if (!sp) return;
    const riwayat = S.data.mutasi_stok.filter((m) => m.sparepart_id === id)
      .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal))).slice(0, 8);
    const aksi = can("sparepart.edit")
      ? `<div class="sheet-foot" style="margin-top:14px">
           <button class="btn btn-ghost" data-act="spStok" data-id="${id}">Penyesuaian stok</button>
           <button class="btn btn-ghost" data-act="spEdit" data-id="${id}">${svg("edit")} Ubah</button>
           <button class="btn btn-danger" data-act="spHapus" data-id="${id}">${svg("trash")} Hapus</button>
         </div>` : "";
    const body = `
      ${sp.gambar ? `<img class="sp-hero" src="${sp.gambar}" alt="">` : ""}
      <div class="card" style="margin-bottom:12px">
        <div style="font-weight:800;font-size:16px;letter-spacing:-.01em">${esc(sp.nama)}</div>
        <div style="font-size:12px;color:var(--ink-2);margin-top:4px">${esc(sp.kode || "-")} · ${esc(sp.kategori || "-")} · Rak ${esc(sp.lokasi_rak || "-")}</div>
        <div class="stat-grid" style="margin-top:12px">
          <div class="card stat"><div class="k">Stok</div><div class="v" style="color:${isLow(sp) ? "var(--danger)" : "inherit"}">${num(sp.stok)} ${esc(sp.satuan || "")}</div></div>
          <div class="card stat"><div class="k">Stok minimum</div><div class="v">${num(sp.stok_minimum)}</div></div>
          <div class="card stat"><div class="k">Harga beli</div><div class="v" style="font-size:15px">${rp(sp.harga_beli)}</div></div>
          <div class="card stat"><div class="k">Harga jual</div><div class="v" style="font-size:15px">${rp(sp.harga_jual)}</div></div>
        </div>
      </div>
      <div class="section-head"><h3>Riwayat stok</h3></div>
      <div class="list">${riwayat.length ? riwayat.map((m) =>
        `<div class="item"><div class="main"><div class="title">${m.jenis === "masuk" ? "+" : m.jenis === "keluar" ? "-" : "="} ${num(m.qty)} ${esc(m.jenis)}</div>
          <div class="meta">${fdate(m.tanggal)} · ${esc(m.referensi || "-")} · ${esc(m.catatan || "")}</div></div></div>`).join("") : emptyState("Belum ada riwayat")}</div>
      ${aksi}`;
    openSheet("Detail Sparepart", body);
  };

  ACT.spEdit = (id) => {
    const sp = byId("sparepart", id);
    if (!sp) return;
    closeSheets();
    openForm({
      title: "Ubah Sparepart", submitLabel: "Perbarui",
      fields: [
        { name: "kode", label: "Kode", value: sp.kode },
        { name: "nama", label: "Nama sparepart", required: true, value: sp.nama },
        { name: "kategori", label: "Kategori", value: sp.kategori },
        { name: "satuan", label: "Satuan", value: sp.satuan },
        { name: "harga_beli", label: "Harga beli (Rp)", type: "number", value: sp.harga_beli, min: 0 },
        { name: "harga_jual", label: "Harga jual (Rp)", type: "number", value: sp.harga_jual, min: 0 },
        { name: "stok_minimum", label: "Stok minimum", type: "number", value: sp.stok_minimum, min: 0 },
        { name: "lokasi_rak", label: "Lokasi rak", value: sp.lokasi_rak }
      ],
      onSubmit: async (v) => {
        await DB.update("sparepart", id, {
          kode: v.kode || null, nama: v.nama, kategori: v.kategori || null, satuan: v.satuan || "pcs",
          harga_beli: v.harga_beli || 0, harga_jual: v.harga_jual || 0,
          stok_minimum: v.stok_minimum || 0, lokasi_rak: v.lokasi_rak || null
        });
        toast("Sparepart diperbarui");
        await reload(["sparepart"]);
      }
    });
  };

  ACT.spStok = (id) => {
    const sp = byId("sparepart", id);
    if (!sp) return;
    closeSheets();
    openForm({
      title: "Penyesuaian stok: " + sp.nama, submitLabel: "Terapkan",
      fields: [
        { name: "jenis", label: "Jenis", type: "select", value: "masuk", options: [
          { value: "masuk", label: "Masuk (tambah stok)" },
          { value: "keluar", label: "Keluar (kurangi stok)" },
          { value: "penyesuaian", label: "Hitung ulang (set stok ke jumlah ini)" }] },
        { name: "qty", label: "Jumlah", type: "number", required: true, min: 0 },
        { name: "catatan", label: "Catatan", placeholder: "Opname, rusak, hilang..." }
      ],
      onSubmit: async (v) => {
        let baru;
        if (v.jenis === "masuk") baru = Number(sp.stok) + v.qty;
        else if (v.jenis === "keluar") {
          if (v.qty > Number(sp.stok)) throw new Error("Stok tidak cukup (tersedia " + sp.stok + ")");
          baru = Number(sp.stok) - v.qty;
        } else baru = v.qty;
        const delta = Math.abs(baru - Number(sp.stok));
        await DB.update("sparepart", id, { stok: baru });
        await DB.insert("mutasi_stok", { sparepart_id: id, tanggal: new Date().toISOString(), jenis: v.jenis === "penyesuaian" ? "penyesuaian" : v.jenis, qty: v.jenis === "penyesuaian" ? delta : v.qty, referensi: "Manual", catatan: v.catatan || null });
        toast("Stok diperbarui");
        await reload(["sparepart", "mutasi_stok"]);
      }
    });
  };

  ACT.spHapus = async (id) => {
    if (!confirm("Hapus sparepart ini? Riwayat stoknya ikut terhapus.")) return;
    try {
      await DB.remove("sparepart", id);
      closeSheets();
      toast("Sparepart dihapus");
      await reload();
    } catch (err) { toast(err.message); }
  };

  /* ---------- Penyediaan helper bersama untuk file lain ---------- */
  const UIX = {
    S, PAGES, ACT, DB, svg, esc, rp, num, fdate, ini, today, noBaru, topbar, sectionHead, emptyState,
    badge, badgeServis, isLow, byId, role, can, go, reload, renderPage, render, toast, openForm, openSheet,
    closeSheets, STATUS_SERVIS, STATUS_PO, BADGE_PO, servisItemHtml, spItemHtml, logout, startSession, ROLE_LABEL, brand
  };
  window.UIX = UIX;

  /* ---------- Aksi global ---------- */
  ACT.go = (id) => { closeSheets(); go(id); };
  ACT.tab = (id) => { S.loginTab = id; renderLogin(); };
  ACT.logout = () => logout();
  ACT.togglePw = (id, el) => {
    const inp = $("#lg_pass");
    if (!inp) return;
    const tampil = inp.type === "password";
    inp.type = tampil ? "text" : "password";
    el.innerHTML = svg(tampil ? "eyeOff" : "eye");
    el.setAttribute("aria-label", tampil ? "Sembunyikan password" : "Tampilkan password");
  };
  ACT.quick = async (id) => {
    try {
      if (id === "admin") await startSession(await DB.loginAdmin("admin@demo", "preview"));
      else if (id === "kasir") await startSession(await DB.loginStaff("kasir1", "kasir123"));
      else await startSession(await DB.loginStaff("mekanik1", "mekanik123"));
    } catch (err) { toast(err.message); }
  };

  /* ---------- Boot ---------- */
  async function boot() {
    try {
      let sess = null;
      if (!PREVIEW) sess = await DB.adminSession();
      if (!sess) {
        const s = DB.loadSession();
        if (s && (PREVIEW || s.role !== "admin")) sess = s;
      }
      S.session = sess;
      if (sess) await loadAll();
      else await fetchTables(["pengaturan"]); // identitas bengkel untuk halaman masuk
    } catch (err) {
      toast(err.message);
    }
    render();
  }

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const fn = ACT[el.dataset.act];
    if (!fn) return;
    e.preventDefault();
    fn(el.dataset.id, el, e);
  });
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-filter]");
    if (!el) return;
    const key = el.dataset.filter;
    if (key === "sp_q") S.filter.sp.q = el.value;
    else if (key === "sv_q") S.filter.sv.q = el.value;
    else if (key === "pg_q") S.filter.pg.q = el.value;
    else if (key === "pl_q") S.filter.pl.q = el.value;
    else if (key === "sup_q") S.filter.sup.q = el.value;
    S.focusFilter = key;
    renderPage();
    S.focusFilter = null;
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-change]");
    if (el && ACT[el.dataset.change]) ACT[el.dataset.change](el.value, el);
  });

  window.addEventListener("load", boot);
})();

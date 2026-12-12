/* =====================================================
   PENGATURAN BENGKEL (admin): nama, logo dari perangkat, alamat, telepon, pesan kaki nota
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, PAGES, ACT, DB, svg, esc, topbar, emptyState, toast, role, brand, render } = U;

  const LOGO_MAX_PX = 320;
  const LOGO_MAX_CHARS = 280000; // batas ukuran logo tersimpan (karakter base64)

  /* ---------- Simpan ke tabel pengaturan (satu baris) ---------- */
  async function persist(patch) {
    const row = (S.data.pengaturan || [])[0];
    if (row) await DB.update("pengaturan", row.id, patch);
    else await DB.insert("pengaturan", Object.assign({ nama: "Bengkel Anda", footer: "Terima kasih atas kepercayaan Anda." }, patch));
    S.data.pengaturan = await DB.list("pengaturan");
    render(); // perbarui sidebar, halaman masuk, dan judul aplikasi
  }

  /* ---------- Proses gambar dari perangkat: diperkecil, latar putih ---------- */
  function fileToLogo(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const skala = Math.min(1, LOGO_MAX_PX / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * skala));
        c.height = Math.max(1, Math.round(img.naturalHeight * skala));
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let out = c.toDataURL("image/png");
        if (out.length > LOGO_MAX_CHARS) out = c.toDataURL("image/jpeg", 0.85);
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Gambar tidak bisa dibaca. Pilih file JPG atau PNG lain.")); };
      img.src = url;
    });
  }

  /* ---------- Halaman ---------- */
  PAGES.pengaturan = () => {
    const back = `<button class="btn btn-ghost btn-sm" data-act="go" data-id="lainnya">&larr; Kembali</button>`;
    if (role() !== "admin") return topbar("Pengaturan", "", back) + emptyState("Hanya admin yang bisa mengubah pengaturan");
    const b = brand();
    const logo = b.logo ? `<img src="${b.logo}" alt="Logo bengkel">` : `<span class="logo-ph">${svg("building")}</span>`;
    return topbar("Pengaturan Bengkel", "Nama, logo, dan data pada nota", back) +
      `<div class="content-inner">
         <section class="card set-logo">
           <div class="logo-box">${logo}</div>
           <div class="set-logo-info">
             <h4>Logo bengkel</h4>
             <p>Pilih gambar dari galeri atau kamera perangkat. Logo tampil di halaman masuk, menu, dan nota.</p>
             <div class="set-actions">
               <label class="btn btn-primary btn-sm file-btn">${svg("upload")} Pilih logo
                 <input type="file" accept="image/*" data-change="logoPick" hidden>
               </label>
               ${b.logo ? `<button class="btn btn-ghost btn-sm" data-act="logoRemove">${svg("trash")} Hapus</button>` : ""}
             </div>
             <small>Gambar otomatis diperkecil. Format JPG atau PNG.</small>
           </div>
         </section>
         <form id="brandForm" class="card set-form" novalidate>
           <div class="field"><label for="b_nama">Nama bengkel *</label>
             <input class="input" id="b_nama" name="nama" maxlength="60" value="${esc(b.nama)}"></div>
           <div class="field"><label for="b_alamat">Alamat</label>
             <textarea class="input" id="b_alamat" name="alamat" maxlength="200" placeholder="Jalan, kelurahan, kota">${esc(b.alamat)}</textarea></div>
           <div class="field"><label for="b_telp">Telepon</label>
             <input class="input" id="b_telp" name="telepon" type="tel" maxlength="30" value="${esc(b.telepon)}"></div>
           <div class="field"><label for="b_footer">Pesan di kaki nota</label>
             <textarea class="input" id="b_footer" name="footer" maxlength="160" placeholder="Contoh: Garansi servis 7 hari">${esc(b.footer)}</textarea></div>
           <button class="btn btn-primary btn-block" type="submit">Simpan pengaturan</button>
         </form>
       </div>`;
  };

  // Simpan formulir pengaturan (delegasi event karena halaman dirender ulang)
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "brandForm") return;
    e.preventDefault();
    const f = e.target;
    const v = {
      nama: f.nama.value.trim(),
      alamat: f.alamat.value.trim() || null,
      telepon: f.telepon.value.trim() || null,
      footer: f.footer.value.trim() || null
    };
    if (!v.nama) { toast("Nama bengkel wajib diisi"); f.nama.focus(); return; }
    const btn = f.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      await persist(v);
      toast("Pengaturan disimpan");
    } catch (err) {
      toast(err.message || "Gagal menyimpan");
    } finally {
      btn.disabled = false;
    }
  });

  // Pilih logo dari perangkat (galeri atau kamera)
  ACT.logoPick = async (_nilai, el) => {
    const file = el.files && el.files[0];
    el.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast("Pilih file gambar (JPG atau PNG)"); return; }
    if (file.size > 10 * 1024 * 1024) { toast("Ukuran gambar maksimal 10 MB"); return; }
    try {
      toast("Memproses logo...");
      const logo = await fileToLogo(file);
      await persist({ logo });
      toast("Logo diperbarui");
    } catch (err) {
      toast(err.message || "Logo gagal diproses");
    }
  };

  ACT.logoRemove = async () => {
    if (!confirm("Hapus logo bengkel?")) return;
    try {
      await persist({ logo: null });
      toast("Logo dihapus");
    } catch (err) { toast(err.message); }
  };
})();

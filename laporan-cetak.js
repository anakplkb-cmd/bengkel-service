/* =====================================================
   CETAK LAPORAN (PDF): laporan servis, pengadaan, dan stok dalam format A4.
   Tombol PDF membuka pratinjau. Di dialog cetak, pilih "Simpan sebagai PDF"
   untuk menyimpan file PDF, atau pilih printer.
   Perhitungan sama dengan halaman Laporan di pages.js.
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, ACT, svg, esc, rp, num, fdate, byId, openSheet, brand } = U;

  const JUDUL = {
    servis: "Laporan Servis",
    pengadaan: "Laporan Pengadaan Sparepart",
    stok: "Laporan Stok Sparepart"
  };

  const inRange = (f, tgl) => {
    const t = String(tgl || "").slice(0, 10);
    return (!f.dari || t >= f.dari) && (!f.sampai || t <= f.sampai);
  };

  function isiLaporan(f) {
    const d = S.data;
    const servisSel = d.servis.filter((s) => (s.status === "selesai" || s.status === "diambil") && inRange(f, s.tanggal_selesai || s.tanggal_masuk));
    const pembelian = d.pengadaan
      .filter((p) => p.status === "diterima" || p.status === "diterima sebagian")
      .filter((p) => inRange(f, p.tanggal));
    const itemServis = d.servis_item.filter((i) => servisSel.some((s) => s.id === i.servis_id));
    const omzet = servisSel.reduce((a, s) => a + Number(s.total || 0), 0);
    const modal = itemServis.filter((i) => i.tipe === "sparepart").reduce((a, i) => {
      const sp = byId("sparepart", i.sparepart_id);
      return a + (sp ? Number(sp.harga_beli || 0) * Number(i.qty || 0) : 0);
    }, 0);
    const jasa = itemServis.filter((i) => i.tipe === "jasa").reduce((a, i) => a + Number(i.subtotal || 0), 0);
    const sparepartJual = itemServis.filter((i) => i.tipe === "sparepart").reduce((a, i) => a + Number(i.subtotal || 0), 0);
    const topMap = {};
    itemServis.filter((i) => i.tipe === "sparepart").forEach((i) => {
      topMap[i.nama_item] = (topMap[i.nama_item] || 0) + Number(i.qty || 0);
    });
    const top = Object.entries(topMap).sort((a, b) => b[1] - a[1]);
    const belanja = pembelian.reduce((a, p) => a + Number(p.total || 0), 0);
    return { servisSel, pembelian, omzet, modal, laba: omzet - modal, jasa, sparepartJual, top, belanja };
  }

  function kepala(judul, f) {
    const b = brand();
    const periode = (f.dari || "awal") + " s/d " + (f.sampai || "hari ini");
    return `<div class="rpt-head">
        <div>
          <div class="rpt-brand">${esc(b.nama)}</div>
          ${b.alamat ? `<div class="rpt-sub">${esc(b.alamat)}</div>` : ""}
          ${b.telepon ? `<div class="rpt-sub">Telp. ${esc(b.telepon)}</div>` : ""}
        </div>
        <div class="rpt-right">
          <div class="rpt-title">${esc(judul)}</div>
          <div class="rpt-sub">Periode ${esc(periode)}</div>
          <div class="rpt-sub">Dicetak ${fdate(new Date())}</div>
        </div>
      </div>`;
  }

  const kpi = (items) => `<div class="rpt-kpi">${items.map(([k, v]) => `<div><span>${esc(k)}</span><b>${v}</b></div>`).join("")}</div>`;

  function tabel(heads, rowsHtml, colsRight, colspan) {
    const th = heads.map((h, i) => `<th class="${colsRight.includes(i) ? "r" : ""}">${esc(h)}</th>`).join("");
    const body = rowsHtml || `<tr><td colspan="${colspan || heads.length}">Tidak ada data pada periode ini</td></tr>`;
    return `<table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function bodyServis(x) {
    const rows = x.servisSel.slice()
      .sort((a, b) => String(a.tanggal_selesai || a.tanggal_masuk).localeCompare(String(b.tanggal_selesai || b.tanggal_masuk)))
      .map((s) => {
        const kd = byId("kendaraan", s.kendaraan_id) || {};
        const pl = byId("pelanggan", kd.pelanggan_id) || {};
        return `<tr><td>${esc(s.no_servis || "-")}</td><td>${fdate(s.tanggal_selesai || s.tanggal_masuk)}</td><td>${esc(kd.plat_nomor || "-")}</td><td>${esc(pl.nama || "-")}</td><td class="r">${rp(s.total)}</td></tr>`;
      }).join("");
    const pakai = x.top.map(([nama, q]) => `<tr><td>${esc(nama)}</td><td class="r">${num(q)}</td></tr>`).join("");
    return kpi([
      ["Omzet servis", rp(x.omzet)],
      ["Jumlah servis selesai", num(x.servisSel.length)],
      ["Pendapatan jasa", rp(x.jasa)],
      ["Penjualan sparepart servis", rp(x.sparepartJual)],
      ["Modal sparepart", rp(x.modal)],
      ["Laba kotor (perkiraan)", rp(x.laba)]
    ]) +
      `<h3>Daftar servis selesai</h3>` + tabel(["No servis", "Tanggal", "Plat", "Pelanggan", "Total"], rows, [4], 5) +
      `<h3>Sparepart paling sering dipakai</h3>` + tabel(["Sparepart", "Jumlah"], pakai, [1], 2);
  }

  function bodyPengadaan(x) {
    const rows = x.pembelian.slice()
      .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)))
      .map((p) => {
        const sup = byId("supplier", p.supplier_id) || {};
        return `<tr><td>${esc(p.no_po || "-")}</td><td>${fdate(p.tanggal)}</td><td>${esc(sup.nama || "-")}</td><td class="r">${rp(p.total)}</td></tr>`;
      }).join("");
    return kpi([
      ["Total belanja sparepart", rp(x.belanja)],
      ["PO diterima", num(x.pembelian.length)]
    ]) +
      `<h3>Daftar penerimaan barang</h3>` + tabel(["No PO", "Tanggal", "Supplier", "Total"], rows, [3], 4);
  }

  function bodyStok() {
    const list = S.data.sparepart.slice().sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    const nilai = list.reduce((a, sp) => a + Number(sp.stok || 0) * Number(sp.harga_beli || 0), 0);
    const menipis = list.filter((sp) => Number(sp.stok) <= Number(sp.stok_minimum)).length;
    const rows = list.map((sp) => {
      const low = Number(sp.stok) <= Number(sp.stok_minimum);
      return `<tr><td>${esc(sp.kode || "-")}</td><td>${esc(sp.nama)}</td><td>${esc(sp.kategori || "-")}</td>
        <td class="r ${low ? "warn" : ""}">${num(sp.stok)}</td><td class="r">${num(sp.stok_minimum)}</td><td>${esc(sp.satuan || "")}</td>
        <td class="r">${rp(sp.harga_beli)}</td><td class="r">${rp(Number(sp.stok || 0) * Number(sp.harga_beli || 0))}</td></tr>`;
    }).join("");
    return kpi([
      ["Jenis sparepart", num(list.length)],
      ["Stok menipis", num(menipis)],
      ["Nilai stok (harga beli)", rp(nilai)]
    ]) +
      `<h3>Daftar stok sparepart</h3>` +
      tabel(["Kode", "Nama", "Kategori", "Stok", "Min", "Satuan", "Harga beli", "Nilai"], rows, [3, 4, 6, 7], 8);
  }

  // Isi lengkap laporan sesuai jenis dan periode yang sedang dipilih di halaman Laporan
  function htmlLaporan() {
    const f = S.filter.lap || {};
    const jenis = JUDUL[f.jenis] ? f.jenis : "servis";
    const periode = { dari: f.dari || "", sampai: f.sampai || "" };
    let isi;
    if (jenis === "servis") isi = bodyServis(isiLaporan(periode));
    else if (jenis === "pengadaan") isi = bodyPengadaan(isiLaporan(periode));
    else isi = bodyStok();
    return `<div class="rpt">${kepala(JUDUL[jenis], periode)}${isi}
      <div class="rpt-foot">Dibuat otomatis oleh aplikasi servis motor</div></div>`;
  }

  function printRoot() {
    let r = document.getElementById("print-root");
    if (!r) {
      r = document.createElement("div");
      r.id = "print-root";
      document.body.appendChild(r);
    }
    return r;
  }

  ACT.lapCetak = () => {
    openSheet("Cetak laporan", `
      <div class="rpt-stage">${htmlLaporan()}</div>
      <p class="hint">Di dialog cetak, pilih "Simpan sebagai PDF" untuk menyimpan file PDF, atau pilih printer.</p>
      <div class="sheet-foot">
        <button type="button" class="btn btn-ghost" data-close>Tutup</button>
        <button type="button" class="btn btn-primary" data-act="lapPrint">${svg("printer")} Cetak / PDF</button>
      </div>`);
  };

  ACT.lapPrint = () => {
    const root = printRoot();
    root.innerHTML = htmlLaporan();
    let st = document.getElementById("print-page");
    if (!st) {
      st = document.createElement("style");
      st.id = "print-page";
      document.head.appendChild(st);
    }
    st.textContent = "@page { size: A4; margin: 14mm; }";
    window.addEventListener("afterprint", () => { root.innerHTML = ""; }, { once: true });
    setTimeout(() => window.print(), 80);
  };
})();

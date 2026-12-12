/* =====================================================
   CETAK NOTA: nota servis dan nota penjualan etalase, ukuran kertas 80 mm dan 58 mm
   Nota dicetak lewat dialog cetak perangkat (pilih printer, atau "Simpan sebagai PDF").
   ===================================================== */
(function () {
  const U = window.UIX;
  const { S, ACT, svg, esc, rp, num, fdate, byId, openSheet, brand } = U;

  const PAPER = {
    "80": { cls: "p80", label: "80 mm", desc: "Struk lebar, printer kasir" },
    "58": { cls: "p58", label: "58 mm", desc: "Struk kecil, printer portable" }
  };
  const PAPER_KEY = "sm_paper_nota";
  const getPaper = () => {
    try { return localStorage.getItem(PAPER_KEY) === "58" ? "58" : "80"; } catch (e) { return "80"; }
  };
  const setPaper = (v) => { try { localStorage.setItem(PAPER_KEY, v); } catch (e) {} };

  const dtime = (d) => new Date(d).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const line = (l, r) => `<div class="rl"><span>${esc(l)}</span><span>${esc(r)}</span></div>`;

  function printRoot() {
    let r = document.getElementById("print-root");
    if (!r) {
      r = document.createElement("div");
      r.id = "print-root";
      document.body.appendChild(r);
    }
    return r;
  }

  // Kepala nota: logo, nama, alamat, dan telepon bengkel
  function headHtml(b) {
    return `${b.logo ? `<div class="r-logo"><img src="${b.logo}" alt=""></div>` : ""}
      <div class="r-head">
        <div class="r-name">${esc(b.nama)}</div>
        ${b.alamat ? `<div class="rc">${esc(b.alamat)}</div>` : ""}
        ${b.telepon ? `<div class="rc">Telp. ${esc(b.telepon)}</div>` : ""}
      </div>
      <div class="r-sep"></div>`;
  }

  function itemsHtml(items) {
    return items.length
      ? items.map((i) => `<div class="ri">
            <div class="ri-name">${esc(i.nama_item)}</div>
            <div class="rl sub"><span>${num(i.qty)} x ${rp(i.harga)}</span><span>${rp(i.subtotal)}</span></div>
          </div>`).join("")
      : `<div class="rc">- belum ada item -</div>`;
  }

  // Nota servis
  function servisHtml(svId, paper) {
    const sv = byId("servis", svId);
    if (!sv) return "";
    const kd = byId("kendaraan", sv.kendaraan_id) || {};
    const pl = byId("pelanggan", kd.pelanggan_id) || {};
    const b = brand();
    const items = S.data.servis_item.filter((i) => i.servis_id === svId);
    const total = items.reduce((a, i) => a + Number(i.subtotal || 0), 0);
    const motor = [kd.merk, kd.tipe].filter(Boolean).join(" ") || "-";
    return `<div class="receipt ${PAPER[paper].cls}">
      ${headHtml(b)}
      <div class="r-title">NOTA SERVIS</div>
      ${line("No", sv.no_servis)}
      ${line("Tanggal", fdate(sv.tanggal_masuk))}
      ${line("Plat", kd.plat_nomor || "-")}
      ${line("Motor", motor)}
      ${line("Pelanggan", pl.nama || "-")}
      ${sv.km_masuk != null ? line("Km", num(sv.km_masuk)) : ""}
      <div class="r-sep"></div>
      ${itemsHtml(items)}
      <div class="r-sep"></div>
      <div class="rl r-total"><span>TOTAL</span><span>${rp(total)}</span></div>
      <div class="r-sep"></div>
      ${sv.keluhan ? `<div class="rc small">Keluhan: ${esc(sv.keluhan)}</div>` : ""}
      ${b.footer ? `<div class="rc r-foot">${esc(b.footer)}</div>` : ""}
      <div class="rc small">Dicetak ${fdate(new Date())}</div>
      <div class="r-feed"></div>
    </div>`;
  }

  // Nota penjualan etalase
  function penjualanHtml(pjId, paper) {
    const pj = byId("penjualan", pjId);
    if (!pj) return "";
    const b = brand();
    const items = (S.data.penjualan_item || []).filter((i) => i.penjualan_id === pjId);
    return `<div class="receipt ${PAPER[paper].cls}">
      ${headHtml(b)}
      <div class="r-title">NOTA PENJUALAN</div>
      ${line("No", pj.no_nota)}
      ${line("Waktu", dtime(pj.tanggal))}
      ${line("Pembeli", pj.nama_pembeli || "Umum")}
      ${line("Metode", pj.metode_bayar || "tunai")}
      <div class="r-sep"></div>
      ${itemsHtml(items)}
      <div class="r-sep"></div>
      <div class="rl r-total"><span>TOTAL</span><span>${rp(pj.total)}</span></div>
      ${line("Diterima", rp(pj.bayar))}
      ${line("Kembali", rp(pj.kembali))}
      <div class="r-sep"></div>
      ${b.footer ? `<div class="rc r-foot">${esc(b.footer)}</div>` : ""}
      <div class="rc small">Dicetak ${dtime(new Date())}</div>
      <div class="r-feed"></div>
    </div>`;
  }

  function htmlFor(kind, id, paper) {
    return kind === "penjualan" ? penjualanHtml(id, paper) : servisHtml(id, paper);
  }

  // Ukuran halaman cetak: lebar sesuai kertas (58 atau 80 mm), tinggi mengikuti panjang nota seperti gulungan thermal
  function setPageSize(paper, root) {
    root.style.display = "block";
    const r = root.querySelector(".receipt");
    const hPx = r ? r.getBoundingClientRect().height : 0;
    root.style.display = "";
    const hMm = Math.ceil((hPx * 25.4) / 96) + 6;
    let st = document.getElementById("print-page");
    if (!st) {
      st = document.createElement("style");
      st.id = "print-page";
      document.head.appendChild(st);
    }
    st.textContent = `@page { size: ${paper}mm ${hMm}mm; margin: 0; }`;
  }

  function printHtml(html, paper) {
    const root = printRoot();
    root.innerHTML = html;
    const img = root.querySelector("img");
    const go = () => { setPageSize(paper, root); setTimeout(() => window.print(), 80); };
    window.addEventListener("afterprint", () => { root.innerHTML = ""; }, { once: true });
    if (img && !img.complete) { img.onload = go; img.onerror = go; }
    else go();
  }

  // Lembar pilih kertas + pratinjau nota
  function paperSheet(kind, id) {
    const paper = getPaper();
    S.filter.nota = { kind, id, paper };
    openSheet(kind === "penjualan" ? "Cetak nota penjualan" : "Cetak nota", `
      <div class="paper-pick">
        ${Object.keys(PAPER).map((k) => `<button class="pp ${k === paper ? "active" : ""}" data-act="notaPaper" data-id="${k}">
          <b>${PAPER[k].label}</b><span>${PAPER[k].desc}</span></button>`).join("")}
      </div>
      <div class="nota-stage" id="notaStage">${htmlFor(kind, id, paper)}</div>
      <p class="hint">Pilih printer di dialog cetak. Untuk menyimpan sebagai file, pilih "Simpan sebagai PDF".</p>
      <div class="sheet-foot">
        <button type="button" class="btn btn-ghost" data-close>Tutup</button>
        <button type="button" class="btn btn-primary" data-act="notaPrint">${svg("printer")} Cetak</button>
      </div>`);
  }

  ACT.svCetak = (id) => paperSheet("servis", id);
  ACT.pjCetak = (id) => paperSheet("penjualan", id);

  ACT.notaPaper = (p) => {
    const n = S.filter.nota;
    if (!PAPER[p] || !n) return;
    n.paper = p;
    setPaper(p);
    document.querySelectorAll(".paper-pick .pp").forEach((b) => b.classList.toggle("active", b.dataset.id === p));
    const st = document.getElementById("notaStage");
    if (st) st.innerHTML = htmlFor(n.kind, n.id, p);
  };

  ACT.notaPrint = () => {
    const n = S.filter.nota;
    if (!n) return;
    printHtml(htmlFor(n.kind, n.id, n.paper), n.paper);
  };
})();

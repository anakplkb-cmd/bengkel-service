/* =====================================================
   PEMINDAI BARCODE (kamera HP, input manual, scanner USB/Bluetooth)
   - Jika browser punya BarcodeDetector (Chrome Android), itu yang dipakai
   - Jika tidak (Samsung Internet, Firefox, browser lain), pembaca ZXing (JavaScript)
     dimuat otomatis sehingga kamera tetap bisa memindai
   ===================================================== */
(function () {
  Object.assign(window.ICONS || (window.ICONS = {}), {
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    barcode: '<path d="M3 5v14"/><path d="M7 5v14"/><path d="M11 5v14"/><path d="M15 5v14"/><path d="M19 5v14"/>',
    minus: '<path d="M5 12h14"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>'
  });

  const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];
  const ZXING_URL = "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js";
  const esc = (s) => window.UIX.esc(s);
  const canCamera = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const supported = () => canCamera();

  // Memuat ZXing sekali saja; jika gagal, percobaan berikutnya boleh diulang
  let zxingLoading = null;
  function loadZxing() {
    if (window.ZXing) return Promise.resolve(window.ZXing);
    if (zxingLoading) return zxingLoading;
    zxingLoading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = ZXING_URL;
      s.async = true;
      s.onload = () => (window.ZXing ? resolve(window.ZXing) : fail(new Error("ZXing tidak tersedia")));
      s.onerror = () => fail(new Error("Gagal memuat pemindai cadangan"));
      function fail(err) {
        zxingLoading = null;
        s.remove();
        reject(err);
      }
      document.head.appendChild(s);
    });
    return zxingLoading;
  }

  // Pembaca barcode untuk satu frame video. Mengembalikan teks kode atau null.
  async function makeDecoder() {
    if (typeof window.BarcodeDetector === "function") {
      try {
        const det = new window.BarcodeDetector({ formats: FORMATS });
        return {
          name: "native",
          detect: async (video) => {
            const r = await det.detect(video);
            return r && r.length ? r[0].rawValue : null;
          }
        };
      } catch (e) {
        // format tidak didukung browser ini, lanjut ke ZXing
      }
    }
    const Z = await loadZxing();
    const hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [
      Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E,
      Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.QR_CODE
    ]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const reader = new Z.MultiFormatReader();
    reader.setHints(hints);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    return {
      name: "zxing",
      detect: async (video) => {
        if (!video.videoWidth) return null;
        // Frame diperkecil sampai lebar 720 px agar cepat di HP
        const k = Math.min(1, 720 / video.videoWidth);
        canvas.width = Math.max(1, Math.round(video.videoWidth * k));
        canvas.height = Math.max(1, Math.round(video.videoHeight * k));
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        try {
          const src = new Z.HTMLCanvasElementLuminanceSource(canvas);
          const res = reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(src)));
          return res ? res.getText() : null;
        } catch (e) {
          return null; // tidak ada barcode pada frame ini
        } finally {
          reader.reset();
        }
      }
    };
  }

  function camError(err) {
    const n = err && err.name;
    if (n === "NotAllowedError" || n === "SecurityError") return "Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, lalu coba lagi.";
    if (n === "NotFoundError" || n === "OverconstrainedError") return "Kamera tidak ditemukan di perangkat ini.";
    if (n === "NotReadableError") return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.";
    return "Kamera tidak bisa dibuka. Coba lagi, atau ketik kode di bawah.";
  }

  /* opts: title, hint, onCode(code, api), onClose()
     api: { say(pesan), close() } - onCode dipanggil setiap kode terbaca; panggil api.close() untuk menutup */
  function open(opts) {
    opts = opts || {};
    const ov = document.createElement("div");
    ov.className = "scanner";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-label", opts.title || "Scan barcode");
    ov.innerHTML = `
      <div class="sc-top">
        <h2>${esc(opts.title || "Scan barcode")}</h2>
        <button type="button" class="sc-x" aria-label="Tutup">&times;</button>
      </div>
      <div class="sc-view">
        <video playsinline muted autoplay></video>
        <div class="sc-frame"></div>
        <div class="sc-line"></div>
        <div class="sc-nocam" hidden></div>
      </div>
      <div class="sc-bottom">
        <div class="sc-say" aria-live="polite">${esc(opts.hint || "Arahkan kamera ke barcode")}</div>
        <form class="sc-manual" autocomplete="off">
          <input type="text" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="Ketik kode, atau scan dengan alat USB" aria-label="Kode barcode">
          <button type="submit">OK</button>
        </form>
        <div class="sc-note">${canCamera() ? "Arahkan kamera ke barcode, atau ketik kode lalu tekan OK." : "Kamera tidak tersedia di browser ini. Ketik kode lalu tekan OK."}</div>
      </div>`;
    document.body.appendChild(ov);

    const video = ov.querySelector("video");
    const nocam = ov.querySelector(".sc-nocam");
    const sayEl = ov.querySelector(".sc-say");
    const say = (t) => { sayEl.textContent = t; };
    const form = ov.querySelector(".sc-manual");
    const inp = form.querySelector("input");
    let stream = null, timer = null, busy = false, closed = false, camLast = "", camSeen = 0;

    function onKey(e) { if (e.key === "Escape") close(); }

    function stopStream() {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
      video.srcObject = null;
    }

    function close() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      stopStream();
      document.removeEventListener("keydown", onKey);
      ov.remove();
      if (opts.onClose) opts.onClose();
    }
    const api = { say, close };

    function handle(raw) {
      const code = String(raw == null ? "" : raw).trim();
      if (!code || closed) return;
      if (navigator.vibrate) navigator.vibrate(60);
      if (opts.onCode) {
        try { opts.onCode(code, api); } catch (e) { say(e.message || "Terjadi kesalahan"); }
      }
    }

    function showNoCam(msg, retry) {
      nocam.hidden = false;
      nocam.innerHTML = `<div><p>${esc(msg)}</p>${retry ? '<button type="button" class="sc-retry">Coba kamera lagi</button>' : ""}</div>`;
      const b = nocam.querySelector(".sc-retry");
      if (b) b.addEventListener("click", () => { nocam.hidden = true; startCamera(); });
    }

    async function startCamera() {
      stopStream();
      clearInterval(timer);
      timer = null;
      if (closed) return;
      if (!canCamera()) {
        showNoCam(window.isSecureContext
          ? "Browser ini tidak mendukung kamera. Ketik kode di bawah, atau pakai scanner USB/Bluetooth."
          : "Kamera hanya bisa dipakai lewat HTTPS. Buka aplikasi lewat alamat https://, atau ketik kode di bawah.", false);
        inp.focus();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
      } catch (err) {
        showNoCam(camError(err), true);
        return;
      }
      if (closed) { stopStream(); return; }
      nocam.hidden = true;
      video.srcObject = stream;
      await video.play().catch(() => {});
      say("Menyiapkan pemindai...");
      let decoder;
      try {
        decoder = await makeDecoder();
      } catch (e) {
        stopStream();
        showNoCam("Pemindai barcode tidak bisa dimuat. Periksa koneksi internet, atau ketik kode di bawah.", true);
        return;
      }
      if (closed) { stopStream(); return; }
      say(opts.hint || "Arahkan kamera ke barcode");
      timer = setInterval(async () => {
        if (busy || closed || video.readyState < 2) return;
        busy = true;
        try {
          const code = await decoder.detect(video);
          const now = Date.now();
          if (code) {
            // Barcode yang masih terlihat tidak dihitung ulang. Kode yang sama dihitung lagi
            // hanya setelah tidak terlihat selama 1,2 detik (kamera membaca setiap frame).
            if (code !== camLast || now - camSeen > 1200) { camLast = code; handle(code); }
            camSeen = now;
          } else if (camLast && now - camSeen > 1200) {
            camLast = "";
          }
        } catch (e) {
          // frame belum siap, coba lagi pada putaran berikutnya
        } finally {
          busy = false;
        }
      }, decoder.name === "zxing" ? 300 : 220);
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = inp.value;
      inp.value = "";
      handle(v);
      inp.focus();
    });
    ov.querySelector(".sc-x").addEventListener("click", close);
    document.addEventListener("keydown", onKey);

    startCamera();
    return api;
  }

  window.Scanner = {
    open,
    supported,
    // Menunggu satu kode terbaca. Hasil null jika pemindai ditutup tanpa membaca kode.
    pick(title, hint) {
      return new Promise((resolve) => {
        let done = false;
        open({
          title,
          hint,
          onCode: (code, api) => { done = true; api.close(); resolve(code); },
          onClose: () => { if (!done) resolve(null); }
        });
      });
    }
  };
})();

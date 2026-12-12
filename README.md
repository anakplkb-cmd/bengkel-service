# Servis Motor & Sparepart - PWA Android

Aplikasi web (PWA) untuk servis motor dan pengadaan sparepart. Bisa di-install di HP Android seperti aplikasi biasa.

## Isi paket

| File | Fungsi |
|---|---|
| `index.html` | Halaman utama (satu-satunya halaman) |
| `styles.css` | Tampilan (flat, aksen ungu, responsif HP & desktop) |
| `config.js` | **Konfigurasi**: `IS_PREVIEW`, URL dan anon key Supabase |
| `db.js` | Lapisan data (mode preview di memori, mode produksi ke Supabase) |
| `icons.js` | Set ikon garis yang dipakai seluruh aplikasi |
| `app.js` | Login, navigasi, beranda staf, sparepart, identitas bengkel |
| `ui.js` | Ikon tambahan (login, cetak, pengaturan) |
| `nota.js` | Cetak nota kertas 80 mm dan 58 mm |
| `settings.js` | Pengaturan bengkel: nama, logo dari perangkat, alamat, telepon |
| `auth.css` | Tampilan layar masuk, loading, pengaturan, dan nota cetak |
| `dashboard.js` | Dasbor admin: slide berganti, grafik penjualan sparepart, detail penjualan, kelola slide |
| `screens.js` | Servis (antrean, detail, item, status) dan pengadaan |
| `pages.js` | Pelanggan & kendaraan, supplier, laporan, staf, menu Lainnya |
| `scanner.js` | Pemindai barcode (kamera HP, input manual, scanner USB/Bluetooth) |
| `opname.js` | Stok opname: sesi, hitung dengan scan atau manual, selesaikan |
| `barcode.js` | Integrasi barcode ke sparepart, servis, dan pengadaan |
| `scan.css` | Tampilan pemindai dan tombol scan |
| `etalase.js` | Kasir etalase: katalog, keranjang, pembayaran, riwayat penjualan, pengecilan gambar |
| `etalase.css` | Tampilan katalog, keranjang, dan gambar produk |
| `supabase.sql` | Tabel, fungsi login/staf, trigger stok, stok opname, penjualan etalase, gambar produk, dan RLS |
| `manifest.json` | Identitas aplikasi untuk instalasi PWA |
| `sw.js` | Service worker (cache shell aplikasi, data Supabase tidak di-cache) |
| `icon.svg`, `icon-192.png`, `icon-512.png` | Ikon aplikasi (sumber SVG dan PNG) |

## Langkah 1: Siapkan database Supabase

1. Buat project baru di supabase.com.
2. Buka **SQL Editor**, tempel seluruh isi `supabase.sql`, lalu jalankan (Run).
3. Buka **Authentication > Users > Add user**, buat akun **admin** (email dan password).

## Langkah 2: Isi konfigurasi

Buka `config.js`, lalu:

- Ganti `IS_PREVIEW` menjadi `false`.
- Isi `SUPABASE_URL` dengan **Project URL** (Settings > API).
- Isi `SUPABASE_ANON_KEY` dengan **anon public key** (Settings > API).

Saat `IS_PREVIEW = false`, data dummy dan tombol login cepat tidak tampil sama sekali.

## Langkah 3: Pasang di hosting (wajib HTTPS)

PWA harus dibuka dari alamat HTTPS agar bisa di-install. Pilih salah satu:

- **Netlify Drop** (paling mudah): buka app.netlify.com/drop, seret folder ini ke halaman itu. Anda langsung dapat link `https://...`.
- **GitHub Pages**: upload file ke repository, lalu aktifkan Pages di Settings.

Blogger tidak bisa dipakai untuk PWA ini karena `manifest.json` dan `sw.js` harus berada di alamat sendiri.

## Langkah 4: Install di HP Android

1. Buka link di Chrome Android.
2. Tekan menu (titik tiga) > **Tambahkan ke layar utama** / **Install app**.
3. Ikon kunci pas berwarna ungu akan muncul di layar utama dan aplikasi dibuka layar penuh.

## Langkah 5: Buat akun staf

Login sebagai admin, buka menu **Lainnya > Pengguna & Staf > Tambah**. Isi nama, username, password awal (minimal 6 karakter), dan peran (kasir atau mekanik). Staf login lewat tab **Staf** dengan username dan password tersebut.

## Pengaturan bengkel dan logo

Admin membuka **Lainnya > Pengaturan Bengkel** untuk mengubah:

- **Nama bengkel**, alamat, dan telepon. Data ini tampil di halaman masuk, sidebar, dan kepala nota.
- **Logo** dari galeri atau kamera perangkat. Gambar otomatis diperkecil sebelum disimpan.
- **Pesan di kaki nota**, misalnya garansi servis.

Perubahan langsung tersimpan dan tampil di seluruh aplikasi. Tabel `pengaturan` dibuat oleh `supabase.sql`.

## Cetak nota (58 mm dan 80 mm)

1. Buka servis, lalu tekan **Cetak nota**.
2. Pilih ukuran kertas **80 mm** atau **58 mm**. Pilihan ini diingat di perangkat tersebut.
3. Periksa pratinjau, lalu tekan **Cetak**. Dialog cetak Android akan terbuka.

Pilih printer thermal di dialog cetak. Untuk menyimpan sebagai file, pilih **Simpan sebagai PDF**. Printer Bluetooth harus mendukung layanan cetak Android (Mopria atau aplikasi printer dari pabrikan). Printer thermal yang hanya menerima perintah ESC/POS langsung dari browser tidak didukung.

## Dasbor admin

- **Slide berganti** di atas dasbor. Admin mengatur lewat tombol **Kelola slide**: tambah, ubah judul dan warna, pasang gambar latar (alamat https), atur urutan, tampilkan atau sembunyikan, dan hapus. Staf juga melihat slide yang sedang tampil.
- **Grafik penjualan sparepart** untuk 7 hari, 30 hari, atau 12 bulan. Penjualan dihitung dari sparepart yang dipakai pada servis berstatus Selesai atau Diambil.
- **Ketuk item** di daftar "Penjualan per sparepart" untuk melihat tren, jumlah terjual, omzet, laba kotor, dan riwayat transaksi.

## Barcode dan stok opname

- **Scan sparepart**: di menu Sparepart, tekan **Scan barcode sparepart**. Jika barcode sudah terdaftar, detail sparepart langsung terbuka. Jika belum, aplikasi menawarkan menambah sparepart dengan barcode itu. Admin juga bisa mengisi barcode di formulir sparepart lewat tombol **Scan barcode** di samping kolom barcode.
- **Scan saat servis**: di detail servis yang berstatus Antre atau Dikerjakan, tekan **Scan barcode**. Setiap scan menambah 1 sparepart ke servis. Aplikasi menolak jika stok sudah habis.
- **Scan barang datang**: di detail pengadaan (admin), tekan **Scan barang datang**. Setiap scan menambah 1 barang diterima, dan stok bertambah otomatis.
- **Stok opname**: menu Lainnya > Stok Opname. Buat sesi baru, lalu semua sparepart masuk dengan stok sistem saat ini. Hitung dengan scan (setiap scan menambah 1) atau ketuk item untuk mengisi stok fisik. Kasir dan admin bisa menghitung. Hanya admin yang bisa menekan **Selesaikan opname**. Saat diselesaikan, stok sistem diganti stok fisik dan setiap selisih dicatat di riwayat mutasi sebagai penyesuaian.
- Untuk barcode yang sama, jauhkan kamera sebentar sebelum memindainya lagi, agar tidak terhitung dua kali.
- Pemindai memakai kamera HP. Di Chrome Android dipakai pembaca bawaan browser (BarcodeDetector). Di browser lain, pembaca cadangan ZXing dimuat otomatis dari internet, sehingga kamera tetap bisa dipakai. Kamera hanya bisa dibuka lewat HTTPS. Jika izin kamera ditolak atau kamera gagal, tekan **Coba kamera lagi** atau gunakan kolom input manual, atau scanner USB/Bluetooth yang bekerja seperti keyboard (ketik kode lalu Enter).
- Setelah memperbarui aplikasi, jalankan ulang seluruh isi `supabase.sql` di SQL Editor. Bagian v4 dan v5 memakai `if not exists`, sehingga aman dijalankan ulang.

## Kasir etalase

- Menu **Kasir** (admin dan kasir) menampilkan katalog sparepart dengan foto, harga, dan stok. Cari dengan nama, kode, atau barcode, lalu saring per kategori.
- Tekan **+** pada produk, atau **Scan** untuk memindai barcode. Keranjang muncul di bilah bawah. Jumlah tidak bisa melebihi stok.
- **Bayar** membuka keranjang: isi nama pembeli (opsional), pilih metode bayar, lalu isi uang diterima. Kembalian dihitung otomatis. Tekan **Bayar & cetak nota** untuk menyimpan transaksi dan membuka nota 80 mm atau 58 mm.
- Harga diambil dari database saat transaksi disimpan. Stok berkurang dan mutasi stok keluar tercatat otomatis.
- Tab **Riwayat** menampilkan transaksi terakhir. Ketuk satu transaksi untuk mencetak ulang nota.
- Penjualan etalase ikut masuk ke grafik dan daftar penjualan di dasbor admin.

## Gambar produk

- Admin dapat menambahkan gambar sparepart di formulir **Tambah** atau **Ubah** Sparepart: tekan **Pilih dari perangkat**, lalu pilih dari kamera atau galeri.
- Gambar dikecilkan di perangkat (sekitar 640 px, JPEG) lalu disimpan di database. Foto muncul di katalog etalase, daftar sparepart, dan detail sparepart.
- Format HEIC dari iPhone mungkin tidak bisa dibaca di semua browser. Jika terjadi, pilih format JPG atau PNG.

## Hak akses

| Menu | Admin | Kasir | Mekanik |
|---|:-:|:-:|:-:|
| Kasir etalase, penjualan, nota | ✔ | ✔ | ✘ |
| Beranda, Servis (lihat & update status) | ✔ | ✔ | ✔ |
| Servis baru, tambah jasa/sparepart, bayar | ✔ | ✔ | - |
| Sparepart | ✔ | lihat | lihat |
| Pelanggan & kendaraan | ✔ | ✔ | - |
| Pengadaan, Supplier, Laporan, Staf | ✔ | - | - |

## Alur stok

- Servis ditandai **Selesai** -> stok sparepart yang dipakai berkurang otomatis.
- Barang pengadaan **diterima** -> stok bertambah otomatis.
- Setiap perubahan tercatat di riwayat stok.

## Catatan keamanan

Desain login staf memakai tabel dan fungsi di database, sehingga tabel operasional bisa diakses oleh siapa pun yang memegang anon key. Anon key ada di kode aplikasi, jadi siapa pun yang membuka sumber halaman bisa membacanya. Untuk pemakaian serius, tingkatkan RLS agar akses dibatasi per peran (misalnya staf login melalui Supabase Auth dengan custom claim).

## Mode preview

Dengan `IS_PREVIEW = true`, aplikasi berjalan di memori browser tanpa Supabase, dengan 1-2 data contoh dan tombol login cepat. Berguna untuk mencoba tampilan sebelum database siap. Perubahan tidak tersimpan setelah halaman ditutup.

## Deploy ke Vercel

Aplikasi ini berupa situs statis tanpa proses build, jadi Vercel cukup menayangkan folder ini apa adanya.

1. Unggah isi folder ini ke GitHub (atau siapkan zip-nya).
2. Buka vercel.com, pilih **Add New > Project**, lalu impor repo tersebut. Jika tidak memakai GitHub, pilih **Deploy** dan unggah folder secara manual.
3. Pada pengaturan proyek, pilih **Framework Preset: Other**. Biarkan **Build Command** kosong dan **Output Directory** kosong atau `.`.
4. Tekan **Deploy**. Vercel memberi alamat HTTPS, yang wajib agar kamera dan instalasi PWA berfungsi.
5. Sebelum deploy, pastikan `config.js` sudah berisi `IS_PREVIEW: false` dan URL serta anon key Supabase.

`vercel.json` mengatur agar `sw.js` tidak di-cache browser, sehingga pembaruan aplikasi langsung terpasang.

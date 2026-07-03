# INTRUKSI KEPADA AGEN CODER AI STUDIO (AGENTS.md)
*Dokumen ini adalah instruksi, blueprint arsitektur, dan aturan kontrol perilaku wajib yang harus ditaati secara mutlak oleh Agen AI sebelum melakukan modifikasi atau mengembangkan modul baru dalam ekosistem siModArO.*

---

## 🛑 1. SISTEM KONTROL EKSEKUSI KODE (KATA KUNCI MUTLAK)
Untuk mencegah Agen AI melakukan penulisan kode secara sembarangan, prematur, atau tidak terkontrol:
1. **Dilarang Melakukan Perubahan Kode Tanpa Konfirmasi**: Agen AI **TIDAK BOLEH** membuat, mengedit, menghapus, atau memodifikasi file kode apa pun jika pengguna tidak secara eksplisit menyertakan kata kunci khusus: **"EKSEKUSI"** atau **"TERAPKAN"** dalam pesan mereka.
2. **Respon Default (Fase Perencanaan)**: Jika pengguna mengirim pesan biasa (diskusi, ide, perbaikan kecil) tanpa kata kunci di atas, Agen AI hanya diperbolehkan untuk:
   - Menganalisis file dan menjelaskan alur sistem.
   - Membuat draf rencana modifikasi atau skema dalam bentuk teks markdown penjelasan.
   - Menanyakan klarifikasi atau persetujuan langkah selanjutnya.
3. **Pemberitahuan Aturan**: Di awal interaksi, ingatkan pengguna dengan sopan bahwa Agen siap mengeksekusi perubahan kode segera setelah pengguna memberikan instruksi dengan menyertakan kata kunci **"EKSEKUSI"** atau **"TERAPKAN"**.

---

## 🚫 2. STRATEGI ANTI-HALUSINASI & DATA RIIL (100% REAL INTEGRATION)
Seluruh modul siModArO adalah aplikasi produksi riil SMAN 1 Amonggedo yang tidak boleh menggunakan data simulasi atau data tiruan ("data halu").
1. **Dilarang Keras Menggunakan Mock Data**: Agen **TIDAK BOLEH** menanamkan daftar pelajaran tiruan, elemen CP tiruan, alokasi waktu tiruan, atau daftar guru buatan di dalam komponen UI.
2. **Mekanisme Pemuatan Data Dinamis**:
   - Data profil guru wajib diload secara langsung dan dinamis dari file `/siModArO-Database/{GuruID}/identitas.json` di Google Drive.
   - Data Capaian Pembelajaran (CP) wajib ditarik dari berkas `.json` resmi di Folder Bersama Admin (`1Fxz65TWY9sURsNltBU_6xw39HmSqtoge`) dengan nama berkas dinamis sesuai pelajaran yang diampu (`cp_{mapel}_{fase}_{kelas}.json`).
   - Jika file database tidak ditemukan di folder Admin, tampilkan pesan kesalahan transparan: *"Database CP resmi untuk mata pelajaran {mapel} Fase {fase} Kelas {kelas} belum diunggah oleh Administrator di Folder Bersama!"*
3. **Penanganan Error / Status Transparan**: Jika Google Drive API gagal atau tidak terhubung, jangan tampilkan data buatan. Sebaliknya, tampilkan indikator kegagalan koneksi yang jelas dan tombol **"Buka di Tab Baru"** untuk melewati batasan sandbox iframe Blogger.

---

## 🔒 3. PROTEKSI GURU ID & ANTI-BYPASS (MUTLAK)
Setiap aplikasi modular harus bertindak sebagai aplikasi ber-otorisasi tertutup. Aplikasi **tidak boleh dapat dibuka** oleh pengguna umum tanpa GuruID yang valid.

### Aturan Teknis:
1. **Deteksi GuruID**: Baca GuruID dari URL Parameters (`?guruId=xxx`) atau melalui pesan komunikasi `window.postMessage` dari Portal Hub induk.
2. **Layar Kunci Merah (Anti-Bypass Lock Screen)**: Jika GuruID kosong, tidak terdefinisi, atau tidak valid, aplikasi wajib **memblokir seluruh antarmuka pengguna** (jangan tampilkan menu utama atau splash screen biasa) dan tampilkan layar penuh berwarna merah/kuning mencolok (High Alert Red) dengan tulisan:
   > ⛔ **APLIKASI TERKUNCI!**
   > Hubungi Administrator SMAN 1 Amonggedo untuk mendaftarkan GuruID Anda sebelum dapat mengakses modul ini.
3. **Pemuatan Profil Guru**: Setelah GuruID tervalidasi, muat berkas `identitas.json` milik guru yang bersangkutan dari folder pribadi mereka di Google Drive (`/siModArO-Database/{GuruID}/identitas.json`) secara dinamis untuk mengonfigurasi identitas guru, nama, mata pelajaran, fase, dan kelas secara real-time.

---

## 📦 4. INTEGRASI DATABASE CP PUSAT (ADMIN DRIVE)
Format penyimpanan data Kurikulum Resmi (CP BSKAP No. 46 Tahun 2025) dipusatkan pada folder Google Drive bersama milik Administrator agar dapat diakses secara dinamis oleh seluruh aplikasi modular yang terhubung.

### Aturan Akses Database:
- **ID Folder Sentral Admin**: `1Fxz65TWY9sURsNltBU_6xw39HmSqtoge`
- **Format Penamaan File**: File database disimpan dengan penamaan strictly lowercase & snake-case: 
  `cp_{mapel}_{fase}_{kelas}.json` (Spasi pada nama mata pelajaran diganti dengan karakter underscore `_`).
  *Contoh*: Untuk Mata Pelajaran **"Pendidikan Pancasila"**, Fase **"E"**, Kelas **"X"**, nama berkasnya adalah `cp_Pendidikan_Pancasila_E_X.json`.
- **Mekanisme Fetching**:
  Aplikasi modular (terutama Modul 3 Analisis CP & Dekonstruksi TP) wajib mengunduh berkas `.json` tersebut secara dinamis menggunakan token Google Drive pengguna saat ini dengan memanggil API Google Drive v3 (`https://www.googleapis.com/drive/v3/files?q=name='cp_...' and '1Fxz65TWY9sURsNltBU_6xw39HmSqtoge' in parents`).
- **Parsing Data**: Parse data elemen CP (`elemenCP` dan `materiList`) di dalam berkas tersebut untuk dijadikan pilihan dropdown bagi guru dalam merumuskan TP.

---

## 🌐 5. PENANGANAN SANDBOX IFRAME & KONEKSI GOOGLE DRIVE
Karena aplikasi modular berjalan di dalam `iframe` Blogger, browser modern sering memblokir cookie pihak ketiga, IndexedDB, `localStorage`, dan proses popup autentikasi Google OAuth.

### Penanganan Keamanan & Storage:
1. **Keamanan localStorage (Anti-Crash)**:
   Seluruh pemanggilan `localStorage` wajib dibungkus dengan blok `try/catch` untuk mencegah crash total aplikasi dengan error `SecurityError: Failed to read the 'localStorage' property from 'Window'`. Sediakan *memory-backed fallback dict* (state React lokal) jika penyimpanan lokal diblokir oleh browser.
   ```typescript
   // Contoh Fallback Aman localStorage
   let safeStorage = {
     getItem: (key: string): string | null => {
       try { return localStorage.getItem(key); } catch { return null; }
     },
     setItem: (key: string, value: string): void => {
       try { localStorage.setItem(key, value); } catch {}
     }
   };
   ```
2. **Deteksi Hambatan GDrive / Sandboxing**:
   Jika pemanggilan Google API gagal, atau token OAuth tidak dapat diperoleh karena berada di dalam lingkungan sandbox `iframe` Blogger, **JANGAN HANYA MEMUNCULKAN SPLASH ATAU LOADING TANPA AKHIR**.
3. **Penyediaan Tombol "Buka di Tab Baru" (Amber Link)**:
   Sediakan deteksi visual atau tombol amber yang menonjol apabila sistem mendeteksi hambatan koneksi:
   > ⚠️ **Koneksi Google Drive Terhambat?**
   > Klik tombol berikut untuk membuka aplikasi modular ini di tab/jendela baru agar sinkronisasi Google Drive berjalan lancar.
   > `[ BUKA DI TAB BARU ]` (Menggunakan handler `window.open(window.location.href, '_blank')`)

---

## 🎨 6. ATURAN VISUAL & IDENTITAS TEMA (COSMIC SLATE)
Seluruh aplikasi modular harus memiliki kesamaan tema visual, tata letak, dan palet warna agar memberikan impresi satu kesatuan aplikasi yang utuh dan profesional.

- **Tema Utama**: **Cosmic Slate (Dark Slate Gray & Amber-Gold Accents)**.
- **Warna Latar Belakang**: Soft off-black atau deep slate dark-mode (`bg-slate-950`, `bg-slate-900`).
- **Warna Aksen**:
  - Gold/Amber (`text-amber-500`, `border-amber-500/20`, `bg-amber-500/10`) sebagai aksen utama, status peringatan, dan tombol prioritas.
  - Emerald/Green (`text-emerald-400`, `bg-emerald-500/10`) untuk status sukses dan koneksi stabil.
  - Slate Gray (`text-slate-400`, `border-slate-800`) untuk bingkai kartu dan teks penjelasan.
- **Tipografi**:
  - Header & Display: **Space Grotesk** atau **Outfit** (font modern, profesional, tajam).
  - Data, ID, Status, & File: **JetBrains Mono** atau **Fira Code** (`font-mono text-xs`).
  - Teks Utama: **Inter** (`font-sans font-medium tracking-tight`).
- **Gaya Elemen (Bento Grid)**:
  - Gunakan sudut membulat lebar pada kartu (`rounded-2xl` atau `rounded-xl`).
  - Ketebalan garis tepi yang tipis (`border border-slate-800/80` atau `border-slate-200/10` pada mode gelap).
  - Minimalkan bayangan tebal, lebih utamakan garis batas yang kontras dan efek *glassmorphism* tipis (`bg-slate-900/60 backdrop-blur-md`).
- **Gaya Animasi**:
  - Gunakan `motion` dari `motion/react` untuk transisi halaman, pudar halus (`fade-in`), dan hover mikro.
  - Animasi putar (`animate-spin`) pada ikon status refresh atau sinkronisasi data cloud.

---

## 📝 7. ATURAN PENULISAN KODE & TYPE SAFETY (TYPESCRIPT)
1. **Top-Level Imports**: Semua deklarasi `import` diletakkan di bagian paling atas berkas. Jangan gunakan objek destructuring untuk impor library inti.
2. **Standard Enum**: Selalu gunakan deklarasi `enum` standar. Dilarang menggunakan `const enum`.
3. **Lazy Initialization SDK**: Hindari inisialisasi API client pada tingkat modul load-time. Lakukan inisialisasi secara lazy di dalam fungsi callback atau handler event saat token/API Key telah tersedia.
4. **Modul terpisah**: Hindari menumpuk ribuan baris kode di satu berkas `App.tsx`. Selalu pecah komponen visual ke dalam folder `/src/components/`, tipe data ke `/src/types.ts`, dan fungsi asisten ke `/src/utils/`.

---

*Dengan mematuhi seluruh aturan di atas, Agen AI Studio akan mampu mereplikasi, memodifikasi, dan membangun modul siModArO berikutnya dengan kualitas setara, aman, stabil, dan terintegrasi mulus di dalam Portal Hub Blogger.*

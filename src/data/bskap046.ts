import { MataPelajaran } from "../types";

export const BSKAP_SUBJECTS: MataPelajaran[] = [
  {
    id: "matematika_e",
    nama: "Matematika",
    fase: "E",
    kelas: "X",
    elemenList: [
      {
        id: "mat_bilangan",
        namaElemen: "Bilangan",
        deskripsiCP: "Pada akhir fase E, peserta didik dapat menggeneralisasi sifat-sifat operasi bilangan berpangkat (eksponen) dan logaritma, serta menggunakan barisan dan deret (aritmetika dan geometri) dalam pemecahan masalah kontekstual secara logis."
      },
      {
        id: "mat_aljabar",
        namaElemen: "Aljabar dan Fungsi",
        deskripsiCP: "Pada akhir fase E, peserta didik dapat menyelesaikan masalah yang berkaitan dengan sistem persamaan linear tiga variabel dan sistem pertidaksamaan linear dua variabel. Mereka dapat menyelesaikan masalah yang berkaitan dengan persamaan dan fungsi kuadrat (termasuk akar-akarnya) serta fungsi eksponensial."
      },
      {
        id: "mat_geometri",
        namaElemen: "Geometri",
        deskripsiCP: "Pada akhir fase E, peserta didik dapat menentukan perbandingan trigonometri dan memecahkan masalah yang melibatkan segitiga siku-siku secara kritis dan kreatif."
      },
      {
        id: "mat_analisis",
        namaElemen: "Analisis Data dan Peluang",
        deskripsiCP: "Pada akhir fase E, peserta didik dapat menampilkan dan menginterpretasikan data menggunakan diagram pencar, membandingkan himpunan data menggunakan boxplot (box-and-whisker plots), serta memahami konsep peluang kejadian saling lepas dan saling bebas."
      }
    ]
  },
  {
    id: "bing_e",
    nama: "Bahasa Inggris",
    fase: "E",
    kelas: "X",
    elemenList: [
      {
        id: "bing_listening",
        namaElemen: "Menyimak - Berbicara (Listening - Speaking)",
        deskripsiCP: "Pada akhir Fase E, peserta didik menggunakan bahasa Inggris untuk berkomunikasi dengan guru, teman sebaya, dan orang lain dalam berbagai macam situasi dan tujuan. Mereka menggunakan dan merespon pertanyaan serta menggunakan strategi untuk memulai, mempertahankan, dan menyimpulkan percakapan serta diskusi secara aktif."
      },
      {
        id: "bing_reading",
        namaElemen: "Membaca - Memirsa (Reading - Viewing)",
        deskripsiCP: "Pada akhir Fase E, peserta didik membaca dan merespon berbagai macam teks seperti narasi, deskripsi, prosedur, eksposisi, recount, dan report. Mereka membaca untuk mempelajari sesuatu atau untuk mendapatkan informasi secara mandiri, kritis, dan analitis."
      },
      {
        id: "bing_writing",
        namaElemen: "Menulis - Presentasi (Writing - Presenting)",
        deskripsiCP: "Pada akhir Fase E, peserta didik menulis berbagai jenis teks fiksi dan non-fiksi secara mandiri, merencanakan, menulis, mengulas, dan menulis ulang dengan struktur organisasi dan tata bahasa yang tepat serta mempresentasikan ide secara visual dan lisan."
      }
    ]
  },
  {
    id: "fisika_f",
    nama: "Fisika",
    fase: "F",
    kelas: "XI",
    elemenList: [
      {
        id: "fis_pemahaman",
        namaElemen: "Pemahaman Fisika",
        deskripsiCP: "Peserta didik mampu menerapkan konsep dan prinsip gejala alam dalam cakupan kinematika gerak, dinamika gerak (Hukum Newton), fluida statis dan dinamis, termodinamika, gelombang mekanik, optik fisis, listrik statis dan dinamis, serta fisika modern dalam menyelesaikan masalah sehari-hari."
      },
      {
        id: "fis_keterampilan",
        namaElemen: "Keterampilan Proses",
        deskripsiCP: "Peserta didik mampu mengamati, mempertanyakan dan memprediksi, merencanakan dan melakukan penyelidikan ilmiah, memproses, menganalisis data dan informasi, mengevaluasi dan merefleksikan proses eksperimen, serta mengomunikasikan hasil penyelidikan secara tertulis maupun lisan."
      }
    ]
  },
  {
    id: "ekonomi_f",
    nama: "Ekonomi",
    fase: "F",
    kelas: "XI",
    elemenList: [
      {
        id: "eko_konsep",
        namaElemen: "Pemahaman Konsep",
        deskripsiCP: "Pada akhir fase F, peserta didik mampu mengidentifikasi, menjelaskan, dan menganalisis secara kritis konsep badan usaha (BUMN, BUMS, Koperasi), ketenagakerjaan, pendapatan nasional, inflasi, kebijakan moneter dan kebijakan fiskal, APBN dan APBD, serta perdagangan internasional."
      },
      {
        id: "eko_proses",
        namaElemen: "Keterampilan Proses",
        deskripsiCP: "Peserta didik mampu melakukan penyelidikan tentang fenomena ekonomi di lingkungan sekitar, merumuskan pertanyaan, mengumpulkan dan menganalisis data keuangan, menyusun laporan analisis ekonomi, serta merefleksikan rekomendasi solusi masalah ekonomi lokal secara kritis."
      }
    ]
  },
  {
    id: "kimia_f",
    nama: "Kimia",
    fase: "F",
    kelas: "XI",
    elemenList: [
      {
        id: "kim_pemahaman",
        namaElemen: "Pemahaman Kimia",
        deskripsiCP: "Peserta didik mampu menerapkan konsep stoikiometri (perhitungan kimia), struktur atom dan sistem periodik unsur, teori ikatan kimia, hukum termokimia, laju reaksi dan faktor yang mempengaruhinya, teori kesetimbangan kimia, larutan asam-basa (pH), serta dasar kimia organik."
      },
      {
        id: "kim_proses",
        namaElemen: "Keterampilan Proses",
        deskripsiCP: "Peserta didik mampu melakukan eksperimen kimia sederhana secara aman, mengamati perubahan zat, mengumpulkan data eksperimen kuantitatif, menyimpulkan hipotesis, mengevaluasi validitas prosedur kerja, dan menyusun laporan ilmiah yang presisi."
      }
    ]
  }
];

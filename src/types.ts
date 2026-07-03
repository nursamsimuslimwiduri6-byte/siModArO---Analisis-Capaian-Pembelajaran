export interface CPElement {
  id: string;
  namaElemen: string;
  deskripsiCP: string;
}

export interface TPItem {
  id: string;
  elemenId: string;
  tpText: string;
  lingkupMateri: string;
  alokasiWaktu: number;
  semester: "Ganjil" | "Genap";
  tingkatSOLO: "Unistructural" | "Multistructural" | "Relational" | "Extended Abstract";
  atpText?: string;
  iktpList?: string[]; // Indikator Ketercapaian
}

export interface MataPelajaran {
  id: string;
  nama: string;
  fase: "E" | "F";
  kelas: string;
  elemenList: CPElement[];
}

export interface TeacherProfile {
  guruId: string;
  nama: string;
  nip?: string;
  mataPelajaranId: string;
  fase: "E" | "F";
  kelas: string;
}

export interface SyncLog {
  timestamp: string;
  message: string;
  type: "info" | "success" | "error";
}

export interface SaranKomentar {
  id: string;
  guruId: string;
  namaGuru: string;
  text: string;
  timestamp: string;
}

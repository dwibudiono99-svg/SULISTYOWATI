export type ServiceCategoryId =
  | 'surat-aktif'
  | 'legalisir'
  | 'mutasi'
  | 'rekomendasi'
  | 'izin-kegiatan'
  | 'perbaikan-data'
  | 'surat-tugas';

export type ApplicantRole = 'Siswa' | 'Alumni' | 'Guru / Tendik' | 'Orang Tua / Wali';

export type RequestStatus =
  | 'Diajukan'
  | 'Verifikasi Berkas'
  | 'Proses Pengetikan'
  | 'Menunggu TTD Kepala Sekolah'
  | 'Siap Diambil'
  | 'Selesai'
  | 'Perlu Perbaikan';

export type AgendaType = 'Surat Masuk' | 'Surat Keluar';

export type LetterClassification = 'Biasa' | 'Penting' | 'Segera';

export type WorkspaceTab =
  | 'beranda'
  | 'ajukan'
  | 'antrean'
  | 'dapodik'
  | 'gtk'
  | 'presensi'
  | 'rombel'
  | 'agenda'
  | 'cetak'
  | 'backup';

export type UserMode = 'pemohon' | 'petugas';

export type StudentGender = 'L' | 'P';

export type StudentStatus = 'Aktif' | 'Mutasi Keluar' | 'Lulus' | 'Mengundurkan Diri';

export type DapodikValidationLevel = 'Valid' | 'Residu' | 'Invalid';

export interface DapodikStudent {
  id: string;
  // 1. Identitas Peserta Didik
  nama: string;
  nipd: string;
  jk: StudentGender;
  nisn: string;
  tempatLahir: string;
  tanggalLahir: string;
  nik: string;
  noKk: string;
  noAktaLahir: string;
  agama: 'Islam' | 'Kristen' | 'Katolik' | 'Hindu' | 'Buddha' | 'Konghucu';
  kewarganegaraan: 'WNI' | 'WNA';
  berkebutuhanKhusus: string;
  anakKeBerapa: number;
  // 2. Alamat & Periodik & Kesejahteraan
  alamatJalan: string;
  rt: string;
  rw: string;
  dusun: string;
  kelurahan: string;
  kecamatan: string;
  kodePos: string;
  lintang: string;
  bujur: string;
  jenisTinggal: 'Bersama Orang Tua' | 'Wali' | 'Kos' | 'Asrama' | 'Panti Asuhan';
  alatTransportasi: 'Jalan Kaki' | 'Sepeda' | 'Sepeda Motor' | 'Angkutan Umum' | 'Mobil Pribadi';
  telepon: string;
  hp: string;
  email: string;
  tinggiBadanCm: number;
  beratBadanKg: number;
  lingkarKepalaCm: number;
  jarakSekolahKm: number;
  waktuTempuhMenit: number;
  jumlahSaudaraKandung: number;
  penerimaKps: boolean;
  noKps: string;
  penerimaKip: boolean;
  noKip: string;
  namaDiKip: string;
  nomorKks: string;
  layakPip: boolean;
  alasanLayakPip: string;
  bank: string;
  nomorRekeningBank: string;
  rekeningAtasNama: string;
  // 3. Data Orang Tua / Wali
  namaAyah: string;
  nikAyah: string;
  tahunLahirAyah: string;
  pendidikanAyah: string;
  pekerjaanAyah: string;
  penghasilanAyah: string;
  namaIbu: string; // Wajib di Dapodik (kunci VervalPD)
  nikIbu: string;
  tahunLahirIbu: string;
  pendidikanIbu: string;
  pekerjaanIbu: string;
  penghasilanIbu: string;
  namaWali: string;
  tahunLahirWali: string;
  pendidikanWali: string;
  pekerjaanWali: string;
  penghasilanWali: string;
  nikWali: string;
  // 4. Registrasi & Rombel
  rombelSaatIni: string;
  tingkatKelas: 'X' | 'XI' | 'XII' | 'Alumni';
  kurikulum: 'Kurikulum Merdeka' | 'Kurikulum 2013';
  jenisPendaftaran: 'Siswa Baru' | 'Pindahan';
  tanggalMasuk: string;
  asalSmp: string;
  skhun: string;
  noPesertaUn: string;
  noSeriIjazahSmp: string;
  statusSiswa: StudentStatus;
  vervalPdSyncAt: string;
  databaseSlotId?: string;
  tahunPelajaran?: string;
  lockedToAcademicYear?: boolean;
  lockedAt?: string;
  lockedBy?: string;
}

export interface StudentDatabaseSlot {
  id: string;
  tahunPelajaran: string;
  databaseName: string;
  offsetFromCurrent: number;
  isLocked: boolean;
  lockedAt: string;
  lockedBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface DapodikValidationResult {
  level: DapodikValidationLevel;
  invalidFields: string[];
  warningFields: string[];
}

export interface ServiceCatalogItem {
  id: ServiceCategoryId;
  code: string;
  title: string;
  shortTitle: string;
  slaDays: number;
  targetAudience: string;
  description: string;
  requirements: string[];
  samplePurposes: string[];
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  status: RequestStatus;
  actor: string;
  note: string;
}

export interface RequestParticipant {
  id: string;
  nama: string;
  identityNumber: string;
  classOrCohort: string;
  roleLabel?: string;
}

export interface ServiceRequest {
  id: string;
  serviceId: ServiceCategoryId;
  serviceTitle: string;
  applicantName: string;
  applicantRole: ApplicantRole;
  identityNumber: string;
  classOrCohort: string;
  phone: string;
  purpose: string;
  notes: string;
  participants?: RequestParticipant[];
  submittedRequirements: string[];
  status: RequestStatus;
  letterNumber?: string;
  assignedStaff: string;
  createdAt: string;
  updatedAt: string;
  estimatedReadyAt: string;
  revisionNote?: string;
  timeline: TimelineEvent[];
}

export interface AgendaEntry {
  id: string;
  type: AgendaType;
  agendaNumber: string;
  letterNumber: string;
  letterDate: string;
  recordedDate: string;
  counterparty: string;
  subject: string;
  classification: LetterClassification;
  disposition: string;
  relatedTicketId?: string;
}

export type KopSuratMode = 'custom' | 'upload-banner';

export type KopDividerStyle = 'double' | 'thick-thin' | 'single';

export interface KopSuratConfig {
  showKopSurat: boolean;
  mode: KopSuratMode;
  bannerImageDataUrl: string;
  leftLogoDataUrl: string;
  rightLogoDataUrl: string;
  provinceLine: string;
  departmentLine: string;
  schoolNameLine: string;
  addressLine: string;
  contactLine: string;
  websiteLine: string;
  dividerStyle: KopDividerStyle;
  cityName: string;
  principalTitle: string;
  principalName: string;
  principalNip: string;
}

export interface ReportingPortalConfig {
  isOpen: boolean;
  closedMessage: string;
  updatedAt: string;
  updatedBy: string;
}

export interface TuStaffOperator {
  gtkId: string;
  nama: string;
  nip: string;
  jabatan: string;
  fotoDataUrl?: string;
  isActive: boolean;
  updatedAt: string;
}

export interface TuStaffConfig {
  isEnabled: boolean;
  activeGtkId: string | null;
  activeStaffName: string;
  activeStaffNip: string;
  activeStaffRole: string;
  activeStaffPhoto: string;
  deactivatedReason: string;
  operators: TuStaffOperator[];
  updatedAt: string;
  updatedBy: string;
}

export interface PublicTuStaffInfo {
  isEnabled: boolean;
  activeStaffName: string;
  activeStaffRole: string;
  activeStaffPhoto: string;
  deactivatedReason: string;
  updatedAt: string;
}

export type DukcapilMatchStatus = 'Padan Dispendukcapil' | 'Residu Data' | 'Tidak Padan NIK';

export interface DapodikGtk {
  id: string;
  nama: string;
  nuptk: string;
  jk: StudentGender;
  tempatLahir: string;
  tanggalLahir: string;
  nip: string;
  statusKepegawaian:
    | 'PNS'
    | 'PPPK'
    | 'PPPK Paruh Waktu'
    | 'CPNS'
    | 'GTY/PTY'
    | 'Guru Honor Sekolah'
    | 'Tenaga Honor Sekolah';
  jenisPtk:
    | 'Guru'
    | 'Guru Mapel'
    | 'Guru BK'
    | 'Kepala Sekolah'
    | 'Tenaga Kependidikan'
    | 'Tenaga Administrasi Sekolah'
    | 'Pustakawan'
    | 'Laboran'
    | 'Penjaga Sekolah';
  agama: 'Islam' | 'Kristen' | 'Katolik' | 'Hindu' | 'Buddha' | 'Konghucu';
  alamatJalan: string;
  rt: string;
  rw: string;
  kelurahan: string;
  kecamatan: string;
  kodePos: string;
  hp: string;
  email: string;
  tugasTambahan: string;
  statusTugas: 'Induk' | 'Non-Induk';
  skPengangkatan: string;
  tmtPengangkatan: string;
  pangkatGolongan: string;
  nik: string;
  noKk: string;
  namaIbuKandung: string;
  npwp: string;
  fotoDataUrl?: string;
  gelarDepan?: string;
  gelarBelakang?: string;
  jenjang?: string;
  jurusanProdi?: string;
  sertifikasi?: string;
  tmtKerja?: string;
  mengajar?: string;
  jamTugasTambahan?: string;
  jjm?: string;
  totalJjm?: string;
  jumlahSiswa?: string;
  kompetensi?: string;
  jabatanPtk?: string;
  dukcapilStatus: DukcapilMatchStatus;
  dukcapilNotes: string;
  dukcapilCheckedAt: string;
  tahunPelajaran?: string;
  lockedToAcademicYear?: boolean;
  lockedAt?: string;
  lockedBy?: string;
}

export interface DapodikRombel {
  id: string;
  namaRombel: string;
  tingkatKelas: '10' | '11' | '12';
  jumlahL: number;
  jumlahP: number;
  jumlahTotal: number;
  waliKelasId?: string;
  waliKelasNama: string;
  kurikulum: string;
  ruangan: string;
  updatedAt?: string;
}

export interface AcademicYearLockConfig {
  tahunPelajaran: string;
  studentsLocked: boolean;
  studentsLockedAt: string;
  studentsLockedBy: string;
  gtkLocked: boolean;
  gtkLockedAt: string;
  gtkLockedBy: string;
  updatedAt: string;
  updatedBy: string;
}

export type DataMovementDomain = 'siswa' | 'gtk';

export type DataMovementDirection = 'MASUK' | 'KELUAR' | 'PERUBAHAN';

export type DataMovementSource =
  | 'impor-excel'
  | 'input-manual'
  | 'perubahan-status'
  | 'edit-data'
  | 'hapus-data'
  | 'hapus-duplikat'
  | 'restore-backup';

export interface DataMovementLogEntry {
  id: string;
  timestamp: string;
  domain: DataMovementDomain;
  direction: DataMovementDirection;
  source: DataMovementSource;
  tahunPelajaran: string;
  recordId: string;
  nama: string;
  identityNumber: string;
  unitOrRole: string;
  statusLabel: string;
  note: string;
  actor: string;
}

export type GtkAttendanceStatus = 'Hadir' | 'Sakit' | 'Izin' | 'Cuti' | 'Dinas Luar' | 'Alpa';

export interface GtkAttendanceRecord {
  id: string;
  date: string;
  gtkId: string;
  nama: string;
  nip: string;
  kategori: 'Guru' | 'Tendik';
  jabatan: string;
  status: GtkAttendanceStatus;
  jamDatang: string;
  jamPulang: string;
  keterangan: string;
  updatedAt: string;
  updatedBy: string;
}

export type AttendanceReportCategory =
  | 'Rekap Bulanan'
  | 'Berita Acara'
  | 'Surat Keterangan'
  | 'Lainnya';

export interface GtkAttendanceReportFile {
  id: string;
  title: string;
  periodMonth: string;
  category: AttendanceReportCategory;
  notes: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileDataBase64?: string;
  uploadedAt: string;
  uploadedBy: string;
}

export type BackupRepositoryKey =
  | 'requests'
  | 'agenda'
  | 'settings'
  | 'students'
  | 'gtk'
  | 'rombels'
  | 'movementLogs'
  | 'attendanceRecords'
  | 'attendanceReports';

export type BackupScopeKey = 'all' | BackupRepositoryKey;

export interface BackupSettingsConfig {
  targetEmail: string;
  ccEmail: string;
  subjectPrefix: string;
  defaultScope: BackupScopeKey;
  includeAttachmentFormat: 'json' | 'both';
  lastBackupAt: string;
  lastBackupBy: string;
  lastEmailSentAt: string;
  lastEmailRecipient: string;
  updatedAt: string;
  updatedBy: string;
}

export interface BackupSettingsBundleData {
  kopSurat?: KopSuratConfig;
  reportingPortal?: ReportingPortalConfig;
  tuStaff?: TuStaffConfig;
  backup?: BackupSettingsConfig;
  academicYearLock?: AcademicYearLockConfig;
  studentDatabaseSlots?: StudentDatabaseSlot[];
}

export interface BackupBundlePayload {
  app: 'SIP-TU-SMAN9-SBY';
  schemaVersion: number;
  exportedAt: string;
  exportedBy: string;
  scope: BackupScopeKey;
  counts: {
    requests: number;
    agenda: number;
    students: number;
    gtk: number;
    rombels: number;
    movementLogs: number;
    attendanceRecords: number;
    attendanceReports: number;
    settings: number;
  };
  repositories: {
    requests?: ServiceRequest[];
    agenda?: AgendaEntry[];
    settings?: BackupSettingsBundleData;
    students?: DapodikStudent[];
    gtk?: DapodikGtk[];
    rombels?: DapodikRombel[];
    movementLogs?: DataMovementLogEntry[];
    attendanceRecords?: GtkAttendanceRecord[];
    attendanceReports?: GtkAttendanceReportFile[];
  };
}

export interface RepositoryStatusItem {
  key: BackupRepositoryKey;
  label: string;
  fileName: string;
  totalRecords: number;
  updatedAt: string;
}



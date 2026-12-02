import * as XLSX from 'xlsx';
import {
  AgendaEntry,
  BackupBundlePayload,
  DapodikGtk,
  DapodikRombel,
  DapodikStudent,
  DataMovementLogEntry,
  GtkAttendanceRecord,
  GtkAttendanceReportFile,
  ServiceRequest,
} from '../types/tu';
import { formatPtkDisplayName, gtkToRowArray, GTK_DAPODIK_HEADERS } from './gtkDapodikValidation';
import { DAPODIK_EXCEL_HEADERS, studentToDapodikRowArray } from './dapodikValidation';

export function downloadBlobFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJsonFile(payload: unknown, filename: string): void {
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  downloadBlobFile(blob, filename);
}

export function exportPersuratanRequestsWorkbook(requests: ServiceRequest[]): void {
  const headers = [
    'No',
    'Kode Tiket',
    'Jenis Layanan',
    'Status',
    'Nomor Surat',
    'Nama Pemohon',
    'Peran',
    'NISN / NIP',
    'Kelas / Unit',
    'No. HP',
    'Keperluan',
    'Jumlah Peserta',
    'Petugas TU',
    'Tanggal Pengajuan',
    'Pembaruan Terakhir',
  ];
  const rows = requests.map((r, idx) => [
    idx + 1,
    r.id,
    r.serviceTitle,
    r.status,
    r.letterNumber || '-',
    r.applicantName,
    r.applicantRole,
    r.identityNumber,
    r.classOrCohort,
    r.phone,
    r.purpose,
    r.participants?.length ?? 1,
    r.assignedStaff,
    r.createdAt,
    r.updatedAt,
  ]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 16) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Permohonan Surat');
  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `rekap-permohonan-surat-sman9sby-${dateStr}.xlsx`);
}

export function exportAgendaWorkbook(entries: AgendaEntry[]): void {
  const headers = [
    'No',
    'Jenis',
    'Nomor Agenda',
    'Nomor Surat',
    'Tanggal Surat',
    'Tanggal Dicatat',
    'Asal / Tujuan',
    'Perihal',
    'Sifat',
    'Disposisi',
    'Tiket Terkait',
  ];
  const rows = entries.map((e, idx) => [
    idx + 1,
    e.type,
    e.agendaNumber,
    e.letterNumber,
    e.letterDate,
    e.recordedDate,
    e.counterparty,
    e.subject,
    e.classification,
    e.disposition,
    e.relatedTicketId || '-',
  ]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 16) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Buku Agenda');
  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `buku-agenda-surat-sman9sby-${dateStr}.xlsx`);
}

export function exportAttendanceWorkbook(
  records: GtkAttendanceRecord[],
  gtkList: DapodikGtk[],
  periodMonth: string
): void {
  const wb = XLSX.utils.book_new();
  const monthRecords = periodMonth
    ? records.filter((r) => r.date.startsWith(periodMonth))
    : records;

  const isTendik = (g: DapodikGtk) =>
    g.jenisPtk === 'Tenaga Kependidikan' ||
    g.jenisPtk === 'Tenaga Administrasi Sekolah' ||
    g.jenisPtk === 'Pustakawan' ||
    g.jenisPtk === 'Laboran' ||
    g.jenisPtk === 'Penjaga Sekolah';

  const summaryMap = new Map<
    string,
    {
      nama: string;
      nip: string;
      kategori: 'Guru' | 'Tendik';
      jabatan: string;
      Hadir: number;
      Sakit: number;
      Izin: number;
      Cuti: number;
      'Dinas Luar': number;
      Alpa: number;
    }
  >();

  for (const g of gtkList) {
    summaryMap.set(g.id, {
      nama: formatPtkDisplayName(g),
      nip: g.nip || g.nuptk || '-',
      kategori: isTendik(g) ? 'Tendik' : 'Guru',
      jabatan: g.jabatanPtk || g.jenisPtk || '-',
      Hadir: 0,
      Sakit: 0,
      Izin: 0,
      Cuti: 0,
      'Dinas Luar': 0,
      Alpa: 0,
    });
  }

  for (const rec of monthRecords) {
    const entry = summaryMap.get(rec.gtkId) ?? {
      nama: rec.nama,
      nip: rec.nip || '-',
      kategori: rec.kategori,
      jabatan: rec.jabatan || '-',
      Hadir: 0,
      Sakit: 0,
      Izin: 0,
      Cuti: 0,
      'Dinas Luar': 0,
      Alpa: 0,
    };
    entry[rec.status] = (entry[rec.status] || 0) + 1;
    summaryMap.set(rec.gtkId, entry);
  }

  const rekapHeaders = [
    'No',
    'Nama Lengkap',
    'NIP / NUPTK',
    'Kategori',
    'Jabatan',
    'Hadir',
    'Sakit',
    'Izin',
    'Cuti',
    'Dinas Luar',
    'Alpa',
    'Total Catatan',
    'Persentase Hadir (%)',
  ];
  const rekapRows = Array.from(summaryMap.values())
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
    .map((item, idx) => {
      const total =
        item.Hadir + item.Sakit + item.Izin + item.Cuti + item['Dinas Luar'] + item.Alpa;
      const pct = total > 0 ? Math.round(((item.Hadir + item['Dinas Luar']) / total) * 100) : 0;
      return [
        idx + 1,
        item.nama,
        item.nip,
        item.kategori,
        item.jabatan,
        item.Hadir,
        item.Sakit,
        item.Izin,
        item.Cuti,
        item['Dinas Luar'],
        item.Alpa,
        total,
        `${pct}%`,
      ];
    });
  const wsRekap = XLSX.utils.aoa_to_sheet([rekapHeaders, ...rekapRows]);
  wsRekap['!cols'] = rekapHeaders.map((h) => ({ wch: Math.max(h.length + 4, 14) }));
  XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekap Bulanan');

  const logHeaders = [
    'No',
    'Tanggal',
    'Nama Lengkap',
    'NIP / NUPTK',
    'Kategori',
    'Jabatan',
    'Status Kehadiran',
    'Jam Datang',
    'Jam Pulang',
    'Keterangan',
    'Dicatat Oleh',
  ];
  const logRows = monthRecords.map((rec, idx) => [
    idx + 1,
    rec.date,
    rec.nama,
    rec.nip || '-',
    rec.kategori,
    rec.jabatan,
    rec.status,
    rec.jamDatang || '-',
    rec.jamPulang || '-',
    rec.keterangan || '-',
    rec.updatedBy || '-',
  ]);
  const wsLog = XLSX.utils.aoa_to_sheet([logHeaders, ...logRows]);
  wsLog['!cols'] = logHeaders.map((h) => ({ wch: Math.max(h.length + 4, 15) }));
  XLSX.utils.book_append_sheet(wb, wsLog, 'Log Presensi Harian');

  const suffix = periodMonth || new Date().toISOString().slice(0, 7);
  XLSX.writeFile(wb, `presensi-guru-tendik-sman9sby-${suffix}.xlsx`);
}

export function exportCombinedExcelBackup(data: {
  requests: ServiceRequest[];
  agenda: AgendaEntry[];
  students: DapodikStudent[];
  gtkList: DapodikGtk[];
  rombels: DapodikRombel[];
  movementLogs?: DataMovementLogEntry[];
  attendanceRecords?: GtkAttendanceRecord[];
  attendanceReports?: GtkAttendanceReportFile[];
}): Uint8Array {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan
  const summaryRows = [
    ['BACKUP REPOSITORI TERPADU SIP TU SMAN 9 SURABAYA'],
    ['Diekspor pada', new Date().toLocaleString('id-ID')],
    [],
    ['Repositori', 'Jumlah Data'],
    ['Permohonan Surat', data.requests.length],
    ['Buku Agenda Surat', data.agenda.length],
    ['Peserta Didik Dapodik', data.students.length],
    ['GTK Dapodik', data.gtkList.length],
    ['Rombel & Wali Kelas', data.rombels.length],
    ['Log Pelacakan Keluar Masuk Data', data.movementLogs?.length ?? 0],
    ['Presensi Guru & Tendik', data.attendanceRecords?.length ?? 0],
    ['Arsip Pelaporan Presensi', data.attendanceReports?.length ?? 0],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Ringkasan');

  // Sheet 2: Permohonan Surat
  const reqHeaders = [
    'Kode Tiket',
    'Layanan',
    'Status',
    'Nomor Surat',
    'Pemohon',
    'NISN/NIP',
    'Kelas/Unit',
    'Keperluan',
    'Petugas TU',
    'Tanggal',
  ];
  const reqRows = data.requests.map((r) => [
    r.id,
    r.serviceTitle,
    r.status,
    r.letterNumber || '-',
    r.applicantName,
    r.identityNumber,
    r.classOrCohort,
    r.purpose,
    r.assignedStaff,
    r.createdAt,
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([reqHeaders, ...reqRows]), 'Permohonan');

  // Sheet 3: Buku Agenda
  const agHeaders = [
    'Jenis',
    'No Agenda',
    'No Surat',
    'Tgl Surat',
    'Asal/Tujuan',
    'Perihal',
    'Sifat',
    'Disposisi',
  ];
  const agRows = data.agenda.map((a) => [
    a.type,
    a.agendaNumber,
    a.letterNumber,
    a.letterDate,
    a.counterparty,
    a.subject,
    a.classification,
    a.disposition,
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([agHeaders, ...agRows]), 'Agenda Surat');

  // Sheet 4: Siswa Dapodik
  const stuRows = data.students.map((s, idx) => studentToDapodikRowArray(s, idx));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([[...DAPODIK_EXCEL_HEADERS], ...stuRows]),
    'Siswa Dapodik'
  );

  // Sheet 5: GTK Dapodik
  const gtkRows = data.gtkList.map((g, idx) => gtkToRowArray(g, idx));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([[...GTK_DAPODIK_HEADERS], ...gtkRows]),
    'GTK Dapodik'
  );

  // Sheet 6: Rombel
  const romHeaders = ['No', 'Nama Rombel', 'Tingkat', 'L', 'P', 'Total', 'Wali Kelas', 'Kurikulum', 'Ruangan'];
  const romRows = data.rombels.map((r, idx) => [
    idx + 1,
    r.namaRombel,
    r.tingkatKelas,
    r.jumlahL,
    r.jumlahP,
    r.jumlahTotal,
    r.waliKelasNama,
    r.kurikulum,
    r.ruangan,
  ]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([romHeaders, ...romRows]), 'Rombel');

  // Sheet 7: Pelacakan Keluar Masuk Data
  if (data.movementLogs && data.movementLogs.length > 0) {
    const movHeaders = [
      'No',
      'Waktu',
      'Database',
      'Arah',
      'Sumber',
      'Tahun Pelajaran',
      'Nama',
      'NISN/NIP/NIK',
      'Rombel/Jabatan',
      'Status',
      'Keterangan',
      'Petugas',
    ];
    const movRows = data.movementLogs.map((m, idx) => [
      idx + 1,
      m.timestamp,
      m.domain === 'siswa' ? 'Siswa' : 'GTK',
      m.direction,
      m.source,
      m.tahunPelajaran,
      m.nama,
      m.identityNumber,
      m.unitOrRole,
      m.statusLabel,
      m.note,
      m.actor,
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([movHeaders, ...movRows]), 'Pelacakan Data');
  }

  // Sheet 8: Presensi Guru & Tendik
  if (data.attendanceRecords && data.attendanceRecords.length > 0) {
    const attHeaders = [
      'No',
      'Tanggal',
      'Nama',
      'NIP/NUPTK',
      'Kategori',
      'Jabatan',
      'Status',
      'Jam Datang',
      'Jam Pulang',
      'Keterangan',
    ];
    const attRows = data.attendanceRecords.map((rec, idx) => [
      idx + 1,
      rec.date,
      rec.nama,
      rec.nip || '-',
      rec.kategori,
      rec.jabatan,
      rec.status,
      rec.jamDatang || '-',
      rec.jamPulang || '-',
      rec.keterangan || '-',
    ]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([attHeaders, ...attRows]), 'Presensi GTK');
  }

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array;
}

export function buildBackupFileName(scope: BackupBundlePayload['scope'], ext: 'json' | 'xlsx'): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `backup-siptu-sman9sby-${scope}-${stamp}.${ext}`;
}

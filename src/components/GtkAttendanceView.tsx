import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Printer,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { SCHOOL_INFO } from '../config/schoolConfig';
import {
  AttendanceReportCategory,
  DapodikGtk,
  GtkAttendanceRecord,
  GtkAttendanceReportFile,
  GtkAttendanceStatus,
  KopSuratConfig,
  PublicTuStaffInfo,
} from '../types/tu';
import { exportAttendanceWorkbook } from '../utils/backupExportUtils';
import { formatTanggalIndonesia, formatTanggalSuratResmi } from '../utils/formatters';
import { formatPtkDisplayName } from '../utils/gtkDapodikValidation';
import { downloadAttendanceReportPdf, GtkAttendanceSummaryRow } from '../utils/pdfExport';

type AttendanceSubTab = 'input-harian' | 'rekap-cetak' | 'upload-download';

interface GtkAttendanceViewProps {
  gtkList: DapodikGtk[];
  attendanceRecords: GtkAttendanceRecord[];
  attendanceReports: GtkAttendanceReportFile[];
  kopSurat: KopSuratConfig;
  tuStaff: PublicTuStaffInfo;
  onSaveAttendanceBatch: (
    date: string,
    rows: Array<{
      gtkId: string;
      nama: string;
      nip: string;
      kategori: 'Guru' | 'Tendik';
      jabatan: string;
      status: GtkAttendanceStatus;
      jamDatang: string;
      jamPulang: string;
      keterangan: string;
    }>
  ) => Promise<boolean>;
  onUploadReport: (payload: {
    title: string;
    periodMonth: string;
    category: AttendanceReportCategory;
    notes: string;
    fileName: string;
    mimeType: string;
    fileDataBase64: string;
  }) => Promise<boolean>;
  onDownloadReport: (report: GtkAttendanceReportFile) => Promise<void>;
  onDeleteReport: (id: string) => Promise<boolean>;
}

interface DraftAttendanceRow {
  gtkId: string;
  nama: string;
  nip: string;
  kategori: 'Guru' | 'Tendik';
  jabatan: string;
  status: GtkAttendanceStatus;
  jamDatang: string;
  jamPulang: string;
  keterangan: string;
}

const ATTENDANCE_STATUSES: GtkAttendanceStatus[] = [
  'Hadir',
  'Sakit',
  'Izin',
  'Cuti',
  'Dinas Luar',
  'Alpa',
];

const REPORT_CATEGORIES: AttendanceReportCategory[] = [
  'Rekap Bulanan',
  'Berita Acara',
  'Surat Keterangan',
  'Lainnya',
];

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  const idx = Number(month) - 1;
  if (!year || Number.isNaN(idx) || idx < 0 || idx > 11) return monthKey;
  return `${MONTH_NAMES_ID[idx]} ${year}`;
}

function classifyGtkCategory(gtk: DapodikGtk): 'Guru' | 'Tendik' {
  if (
    gtk.jenisPtk === 'Tenaga Kependidikan' ||
    gtk.jenisPtk === 'Tenaga Administrasi Sekolah' ||
    gtk.jenisPtk === 'Pustakawan' ||
    gtk.jenisPtk === 'Laboran' ||
    gtk.jenisPtk === 'Penjaga Sekolah'
  ) {
    return 'Tendik';
  }
  return 'Guru';
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function GtkAttendanceView({
  gtkList,
  attendanceRecords,
  attendanceReports,
  kopSurat,
  tuStaff,
  onSaveAttendanceBatch,
  onUploadReport,
  onDownloadReport,
  onDeleteReport,
}: GtkAttendanceViewProps) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const currentMonth = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const [subTab, setSubTab] = useState<AttendanceSubTab>('input-harian');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'Guru' | 'Tendik'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Daily editable drafts keyed by gtkId
  const [drafts, setDrafts] = useState<Record<string, DraftAttendanceRow>>({});
  const [savingBatch, setSavingBatch] = useState(false);
  const [batchSuccessMsg, setBatchSuccessMsg] = useState('');
  const [batchErrorMsg, setBatchErrorMsg] = useState('');

  // Print & PDF state
  const [exportingPdf, setExportingPdf] = useState(false);
  const [printNotice, setPrintNotice] = useState(false);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});

  // Upload pelaporan state
  const [reportTitle, setReportTitle] = useState('');
  const [reportMonth, setReportMonth] = useState(currentMonth);
  const [reportCategory, setReportCategory] = useState<AttendanceReportCategory>('Rekap Bulanan');
  const [reportNotes, setReportNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingReport, setUploadingReport] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmDeleteReport, setConfirmDeleteReport] = useState<GtkAttendanceReportFile | null>(
    null
  );
  const [deletingReport, setDeletingReport] = useState(false);
  const reportFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFailedLogos({});
  }, [kopSurat]);

  // Synchronize daily drafts whenever selectedDate, gtkList, or saved attendanceRecords change
  useEffect(() => {
    const existingForDate = new Map<string, GtkAttendanceRecord>();
    for (const rec of attendanceRecords) {
      if (rec.date === selectedDate) {
        existingForDate.set(rec.gtkId, rec);
      }
    }

    const nextDrafts: Record<string, DraftAttendanceRow> = {};
    for (const gtk of gtkList) {
      const saved = existingForDate.get(gtk.id);
      nextDrafts[gtk.id] = {
        gtkId: gtk.id,
        nama: formatPtkDisplayName(gtk),
        nip: (gtk.nip || gtk.nuptk || '').trim(),
        kategori: saved?.kategori ?? classifyGtkCategory(gtk),
        jabatan: (gtk.jabatanPtk || gtk.jenisPtk || '-').trim(),
        status: saved?.status ?? 'Hadir',
        jamDatang: saved?.jamDatang ?? '07:00',
        jamPulang: saved?.jamPulang ?? '15:30',
        keterangan: saved?.keterangan ?? '',
      };
    }
    setDrafts(nextDrafts);
  }, [selectedDate, gtkList, attendanceRecords]);

  const savedCountForDate = useMemo(
    () => attendanceRecords.filter((r) => r.date === selectedDate).length,
    [attendanceRecords, selectedDate]
  );

  const filteredDraftRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(drafts)
      .filter((row) => {
        if (categoryFilter !== 'ALL' && row.kategori !== categoryFilter) return false;
        if (!q) return true;
        return (
          row.nama.toLowerCase().includes(q) ||
          row.nip.toLowerCase().includes(q) ||
          row.jabatan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [drafts, categoryFilter, searchQuery]);

  const dailySummary = useMemo(() => {
    const all = Object.values(drafts);
    const hadir = all.filter((r) => r.status === 'Hadir').length;
    const sic = all.filter(
      (r) => r.status === 'Sakit' || r.status === 'Izin' || r.status === 'Cuti'
    ).length;
    const dlAlpa = all.filter((r) => r.status === 'Dinas Luar' || r.status === 'Alpa').length;
    return { total: all.length, hadir, sic, dlAlpa };
  }, [drafts]);

  const updateDraftField = <K extends keyof DraftAttendanceRow>(
    gtkId: string,
    field: K,
    value: DraftAttendanceRow[K]
  ) => {
    setDrafts((prev) => {
      const current = prev[gtkId];
      if (!current) return prev;
      return {
        ...prev,
        [gtkId]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  const handleMarkAllPresent = () => {
    setBatchSuccessMsg('');
    setBatchErrorMsg('');
    setDrafts((prev) => {
      const updated = { ...prev };
      for (const row of filteredDraftRows) {
        updated[row.gtkId] = {
          ...row,
          status: 'Hadir',
          jamDatang: row.jamDatang || '07:00',
          jamPulang: row.jamPulang || '15:30',
        };
      }
      return updated;
    });
  };

  const handleSaveBatch = async () => {
    const rows = Object.values(drafts);
    if (rows.length === 0) {
      setBatchErrorMsg('Belum ada data Guru atau Tendik di Database GTK Dapodik.');
      return;
    }
    setSavingBatch(true);
    setBatchErrorMsg('');
    setBatchSuccessMsg('');
    try {
      const ok = await onSaveAttendanceBatch(selectedDate, rows);
      if (ok) {
        setBatchSuccessMsg(
          `Presensi ${rows.length} Guru & Tendik untuk tanggal ${formatTanggalIndonesia(selectedDate)} berhasil disimpan.`
        );
      } else {
        setBatchErrorMsg('Gagal menyimpan presensi ke repositori server.');
      }
    } finally {
      setSavingBatch(false);
    }
  };

  // Monthly recap rows
  const monthlyRecapRows = useMemo<GtkAttendanceSummaryRow[]>(() => {
    const monthRecords = attendanceRecords.filter((r) => r.date.startsWith(selectedMonth));
    const map = new Map<string, GtkAttendanceSummaryRow>();

    for (const g of gtkList) {
      const kategori = classifyGtkCategory(g);
      if (categoryFilter !== 'ALL' && kategori !== categoryFilter) continue;
      map.set(g.id, {
        nama: formatPtkDisplayName(g),
        nip: (g.nip || g.nuptk || '').trim() || '-',
        kategori,
        jabatan: (g.jabatanPtk || g.jenisPtk || '-').trim(),
        hadir: 0,
        sakit: 0,
        izin: 0,
        cuti: 0,
        dinasLuar: 0,
        alpa: 0,
        totalHari: 0,
        persentaseHadir: 0,
      });
    }

    for (const rec of monthRecords) {
      if (categoryFilter !== 'ALL' && rec.kategori !== categoryFilter) continue;
      const existing = map.get(rec.gtkId) ?? {
        nama: rec.nama,
        nip: rec.nip || '-',
        kategori: rec.kategori,
        jabatan: rec.jabatan || '-',
        hadir: 0,
        sakit: 0,
        izin: 0,
        cuti: 0,
        dinasLuar: 0,
        alpa: 0,
        totalHari: 0,
        persentaseHadir: 0,
      };
      if (rec.status === 'Hadir') existing.hadir += 1;
      else if (rec.status === 'Sakit') existing.sakit += 1;
      else if (rec.status === 'Izin') existing.izin += 1;
      else if (rec.status === 'Cuti') existing.cuti += 1;
      else if (rec.status === 'Dinas Luar') existing.dinasLuar += 1;
      else if (rec.status === 'Alpa') existing.alpa += 1;
      map.set(rec.gtkId, existing);
    }

    return Array.from(map.values())
      .map((row) => {
        const totalHari =
          row.hadir + row.sakit + row.izin + row.cuti + row.dinasLuar + row.alpa;
        const persentaseHadir =
          totalHari > 0 ? Math.round(((row.hadir + row.dinasLuar) / totalHari) * 100) : 0;
        return { ...row, totalHari, persentaseHadir };
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [attendanceRecords, gtkList, selectedMonth, categoryFilter]);

  const recapTotals = useMemo(() => {
    const hadir = monthlyRecapRows.reduce((s, r) => s + r.hadir, 0);
    const sic = monthlyRecapRows.reduce((s, r) => s + r.sakit + r.izin + r.cuti, 0);
    const dl = monthlyRecapRows.reduce((s, r) => s + r.dinasLuar, 0);
    const alpa = monthlyRecapRows.reduce((s, r) => s + r.alpa, 0);
    const avg =
      monthlyRecapRows.length > 0
        ? Math.round(
            monthlyRecapRows.reduce((s, r) => s + r.persentaseHadir, 0) / monthlyRecapRows.length
          )
        : 0;
    return { gtkCount: monthlyRecapRows.length, hadir, sic, dl, alpa, avg };
  }, [monthlyRecapRows]);

  const handlePrintOfficial = () => {
    setPrintNotice(false);
    try {
      window.print();
      if (window.self !== window.top) {
        setPrintNotice(true);
      }
    } catch {
      setPrintNotice(true);
    }
  };

  const handleDownloadOfficialPdf = async () => {
    setExportingPdf(true);
    try {
      await downloadAttendanceReportPdf({
        rows: monthlyRecapRows,
        kopSurat,
        periodLabel: formatMonthLabel(selectedMonth),
        categoryLabel: categoryFilter === 'ALL' ? 'Guru & Tendik' : categoryFilter,
        principalName: kopSurat.principalName,
        principalNip: kopSurat.principalNip,
        staffName: tuStaff.isEnabled ? tuStaff.activeStaffName : SCHOOL_INFO.staffName,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    setUploadError('');
    setUploadSuccess('');
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Ukuran file melebihi batas maksimal 5 MB.');
      return;
    }
    setSelectedFile(file);
    if (!reportTitle.trim()) {
      const stripped = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setReportTitle(stripped);
    }
  };

  const handleUploadSubmit = async () => {
    setUploadError('');
    setUploadSuccess('');
    if (!reportTitle.trim()) {
      setUploadError('Judul laporan presensi wajib diisi.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Pilih file laporan presensi (.pdf, .xlsx, .xls, .csv, .jpg, atau .png).');
      return;
    }
    setUploadingReport(true);
    try {
      const buffer = await selectedFile.arrayBuffer();
      const base64 = arrayBufferToBase64(buffer);
      const ok = await onUploadReport({
        title: reportTitle.trim(),
        periodMonth: reportMonth,
        category: reportCategory,
        notes: reportNotes.trim(),
        fileName: selectedFile.name,
        mimeType: selectedFile.type || '',
        fileDataBase64: base64,
      });
      if (ok) {
        setUploadSuccess(`Berkas "${selectedFile.name}" berhasil diunggah ke arsip pelaporan.`);
        setReportTitle('');
        setReportNotes('');
        setSelectedFile(null);
      } else {
        setUploadError('Gagal mengunggah berkas pelaporan presensi.');
      }
    } catch {
      setUploadError('Gagal membaca berkas dari perangkat.');
    } finally {
      setUploadingReport(false);
    }
  };

  const dividerClass =
    kopSurat.dividerStyle === 'single'
      ? 'border-b border-slate-900'
      : kopSurat.dividerStyle === 'double'
        ? 'border-b-4 border-double border-slate-900'
        : 'border-b-[3px] border-slate-900';

  return (
    <div className="space-y-6">
      {/* Header & Sub-tabs (hidden during print) */}
      <section className="no-print rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">
              <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kehadiran Guru & Tenaga Kependidikan</span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Presensi Harian, Rekap & Pelaporan Resmi Guru dan Tendik
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600">
              Catat kehadiran harian Guru dan Tendik secara sederhana dari Database GTK Dapodik, cetak laporan resmi ber-kop sekolah, atau unggah & unduh arsip pelaporan presensi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('input-harian')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === 'input-harian'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              <span>Presensi Harian</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('rekap-cetak')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === 'rekap-cetak'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Rekap & Cetak Resmi</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('upload-download')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === 'upload-download'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>Upload & Download ({attendanceReports.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* SUB-TAB 1: INPUT PRESENSI HARIAN */}
      {subTab === 'input-harian' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          <section aria-label="Ringkasan presensi harian">
            <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="p-4 sm:p-5">
                <p className="text-xs font-medium text-slate-500">Total Guru & Tendik</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {dailySummary.total}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {savedCountForDate > 0
                    ? `${savedCountForDate} tercatat pada ${formatTanggalIndonesia(selectedDate)}`
                    : 'Belum disimpan hari ini'}
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <p className="text-xs font-medium text-slate-500">Status Hadir</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                  {dailySummary.hadir}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">Presensi hadir normal</p>
              </div>
              <div className="p-4 sm:p-5">
                <p className="text-xs font-medium text-slate-500">Sakit / Izin / Cuti</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-700">
                  {dailySummary.sic}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">Tidak masuk dengan keterangan</p>
              </div>
              <div className="p-4 sm:p-5">
                <p className="text-xs font-medium text-slate-500">Dinas Luar / Alpa</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-blue-700">
                  {dailySummary.dlAlpa}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">Tugas luar atau tanpa kabar</p>
              </div>
            </div>
          </section>

          {/* Controls */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-3">
                <div>
                  <label className="sr-only" htmlFor="attendance-date-input">
                    Tanggal Presensi
                  </label>
                  <input
                    id="attendance-date-input"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setBatchSuccessMsg('');
                      setBatchErrorMsg('');
                    }}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | 'Guru' | 'Tendik')}
                  aria-label="Filter kategori Guru atau Tendik"
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">Semua GTK (Guru & Tendik)</option>
                  <option value="Guru">Hanya Guru</option>
                  <option value="Tendik">Hanya Tendik / Tata Usaha</option>
                </select>

                <div className="relative min-w-[200px] flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama, NIP/NUPTK, atau jabatan..."
                    aria-label="Cari Guru atau Tendik"
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  disabled={filteredDraftRows.length === 0}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Tandai Semua Hadir</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveBatch()}
                  disabled={savingBatch || gtkList.length === 0}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{savingBatch ? 'Menyimpan...' : 'Simpan Presensi Harian'}</span>
                </button>
              </div>
            </div>

            {batchErrorMsg && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                {batchErrorMsg}
              </div>
            )}
            {batchSuccessMsg && (
              <div
                role="status"
                className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{batchSuccessMsg}</span>
              </div>
            )}
          </div>

          {/* Daily Attendance Table */}
          {gtkList.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <p className="text-base font-semibold text-slate-900">
                Database GTK Dapodik masih kosong
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Tambahkan atau impor data Guru dan Tenaga Kependidikan pada menu Database GTK Dapodik terlebih dahulu untuk mencatat presensi harian.
              </p>
            </div>
          ) : filteredDraftRows.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <p className="text-base font-semibold text-slate-900">
                Tidak ada GTK yang sesuai filter
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ubah filter kategori atau kata kunci pencarian nama/NIP.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-3 text-center w-12">No</th>
                    <th className="px-3 py-3">Nama GTK & NIP/NUPTK</th>
                    <th className="px-3 py-3">Kategori & Jabatan</th>
                    <th className="px-3 py-3 w-36">Status</th>
                    <th className="px-3 py-3 w-28">Jam Datang</th>
                    <th className="px-3 py-3 w-28">Jam Pulang</th>
                    <th className="px-3 py-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDraftRows.map((row, idx) => (
                    <tr key={row.gtkId} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center font-mono text-xs tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{row.nama}</div>
                        <div className="font-mono text-xs tabular-nums text-slate-500">
                          {row.nip || 'NIP/NUPTK belum diisi'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-xs font-semibold text-slate-800">{row.kategori}</div>
                        <div className="text-xs text-slate-500">{row.jabatan}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={row.status}
                          onChange={(e) =>
                            updateDraftField(row.gtkId, 'status', e.target.value as GtkAttendanceStatus)
                          }
                          aria-label={`Status kehadiran ${row.nama}`}
                          className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          {ATTENDANCE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="time"
                          value={row.jamDatang}
                          onChange={(e) => updateDraftField(row.gtkId, 'jamDatang', e.target.value)}
                          aria-label={`Jam datang ${row.nama}`}
                          className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs tabular-nums text-slate-800 focus:border-blue-600 focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="time"
                          value={row.jamPulang}
                          onChange={(e) => updateDraftField(row.gtkId, 'jamPulang', e.target.value)}
                          aria-label={`Jam pulang ${row.nama}`}
                          className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2 font-mono text-xs tabular-nums text-slate-800 focus:border-blue-600 focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={row.keterangan}
                          onChange={(e) => updateDraftField(row.gtkId, 'keterangan', e.target.value)}
                          placeholder="Catatan opsional..."
                          aria-label={`Keterangan ${row.nama}`}
                          className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: REKAP & PELAPORAN RESMI TERCETAK */}
      {subTab === 'rekap-cetak' && (
        <div className="space-y-6">
          {/* Control bar hidden during print */}
          <div className="no-print space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">
                    Periode Bulan
                  </label>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="mt-1 h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500">
                    Kategori GTK
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) =>
                      setCategoryFilter(e.target.value as 'ALL' | 'Guru' | 'Tendik')
                    }
                    className="mt-1 h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
                  >
                    <option value="ALL">Semua (Guru & Tendik)</option>
                    <option value="Guru">Hanya Guru</option>
                    <option value="Tendik">Hanya Tendik</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceWorkbook(attendanceRecords, gtkList, selectedMonth)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Download Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleDownloadOfficialPdf()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{exportingPdf ? 'Menyiapkan PDF...' : 'Download PDF Resmi'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintOfficial}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cetak Resmi (Print)</span>
                </button>
              </div>
            </div>

            {printNotice && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>
                    Jika dialog cetak browser diblokir oleh pratinjau tersemat, gunakan tombol Download PDF Resmi di samping.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleDownloadOfficialPdf()}
                  className="rounded-md bg-amber-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-950 whitespace-nowrap"
                >
                  Unduh PDF Sekarang
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/70 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              <div className="p-3">
                <p className="text-[11px] text-slate-500">GTK Terdaftar</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {recapTotals.gtkCount}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">Total Kehadiran (H)</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-700">
                  {recapTotals.hadir}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">Sakit / Izin / Cuti</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700">
                  {recapTotals.sic}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">Dinas Luar / Alpa</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-800">
                  {recapTotals.dl} / {recapTotals.alpa}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">Rata-rata Kehadiran</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-blue-700">
                  {recapTotals.avg}%
                </p>
              </div>
            </div>
          </div>

          {/* Official Printed Sheet (.print-only-sheet) */}
          <div className="print-only-sheet mx-auto max-w-[794px] rounded-xl border border-slate-200 bg-white p-8 text-slate-900 shadow-xs sm:p-10">
            {!kopSurat.showKopSurat ? (
              <div className="hidden print:block h-24" aria-hidden="true" />
            ) : kopSurat.mode === 'upload-banner' &&
              kopSurat.bannerImageDataUrl &&
              !failedLogos[kopSurat.bannerImageDataUrl] ? (
              <header className="pb-3 text-center">
                <img
                  src={kopSurat.bannerImageDataUrl}
                  alt={`Kop Surat ${kopSurat.schoolNameLine || SCHOOL_INFO.name}`}
                  onError={() =>
                    setFailedLogos((prev) => ({ ...prev, [kopSurat.bannerImageDataUrl]: true }))
                  }
                  className="mx-auto max-h-36 w-full object-contain"
                />
              </header>
            ) : (
              <header className={`${dividerClass} pb-4 text-center`}>
                <div className="flex items-center justify-center gap-4">
                  {kopSurat.leftLogoDataUrl && !failedLogos[kopSurat.leftLogoDataUrl] && (
                    <img
                      src={kopSurat.leftLogoDataUrl}
                      alt="Logo instansi kiri"
                      onError={() =>
                        setFailedLogos((prev) => ({ ...prev, [kopSurat.leftLogoDataUrl]: true }))
                      }
                      className="h-14 w-14 shrink-0 object-contain"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    {kopSurat.provinceLine && (
                      <p className="text-xs font-medium tracking-wide text-slate-900">
                        {kopSurat.provinceLine}
                      </p>
                    )}
                    {kopSurat.departmentLine && (
                      <p className="text-xs font-semibold tracking-wide text-slate-900">
                        {kopSurat.departmentLine}
                      </p>
                    )}
                    <h3 className="mt-0.5 text-lg font-bold tracking-wide text-slate-950">
                      {kopSurat.schoolNameLine || SCHOOL_INFO.name}
                    </h3>
                    {kopSurat.addressLine && (
                      <p className="mt-0.5 text-[11px] text-slate-800">{kopSurat.addressLine}</p>
                    )}
                    {kopSurat.contactLine && (
                      <p className="text-[11px] text-slate-800">{kopSurat.contactLine}</p>
                    )}
                    {kopSurat.websiteLine && (
                      <p className="text-[11px] text-slate-800">{kopSurat.websiteLine}</p>
                    )}
                  </div>
                  {kopSurat.rightLogoDataUrl && !failedLogos[kopSurat.rightLogoDataUrl] && (
                    <img
                      src={kopSurat.rightLogoDataUrl}
                      alt="Logo instansi kanan"
                      onError={() =>
                        setFailedLogos((prev) => ({ ...prev, [kopSurat.rightLogoDataUrl]: true }))
                      }
                      className="h-14 w-14 shrink-0 object-contain"
                    />
                  )}
                </div>
              </header>
            )}

            <div className="mt-6 space-y-5 text-xs text-slate-900">
              <div className="text-center">
                <h4 className="text-sm font-bold uppercase underline underline-offset-4">
                  LAPORAN REKAPITULASI PRESENSI GURU DAN TENAGA KEPENDIDIKAN
                </h4>
                <p className="mt-1 text-xs text-slate-700">
                  Periode: {formatMonthLabel(selectedMonth)} · Kategori:{' '}
                  {categoryFilter === 'ALL' ? 'Guru & Tendik' : categoryFilter} · Dicetak:{' '}
                  {formatTanggalSuratResmi(new Date().toISOString())}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="border border-slate-400 px-2 py-1.5 text-center">No</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">Nama Lengkap</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-left">NIP / NUPTK</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-center">Kat.</th>
                      <th className="border border-slate-400 px-1.5 py-1.5 text-center">H</th>
                      <th className="border border-slate-400 px-1.5 py-1.5 text-center">S</th>
                      <th className="border border-slate-400 px-1.5 py-1.5 text-center">I</th>
                      <th className="border border-slate-400 px-1.5 py-1.5 text-center">C</th>
                      <th className="border border-slate-400 px-1.5 py-1.5 text-center">DL</th>
                      <th className="border border-slate-400 px-1.5 py-1.5 text-center">A</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-center">Total</th>
                      <th className="border border-slate-400 px-2 py-1.5 text-center">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyRecapRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={12}
                          className="border border-slate-400 px-3 py-6 text-center text-slate-500"
                        >
                          Belum ada catatan presensi Guru atau Tendik pada periode {formatMonthLabel(selectedMonth)}.
                        </td>
                      </tr>
                    ) : (
                      monthlyRecapRows.map((row, idx) => (
                        <tr key={`${row.nama}-${row.nip}-${idx}`}>
                          <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5 font-medium">
                            {row.nama}
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5 font-mono tabular-nums">
                            {row.nip}
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5 text-center">
                            {row.kategori}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono tabular-nums">
                            {row.hadir}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono tabular-nums">
                            {row.sakit}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono tabular-nums">
                            {row.izin}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono tabular-nums">
                            {row.cuti}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono tabular-nums">
                            {row.dinasLuar}
                          </td>
                          <td className="border border-slate-400 px-1.5 py-1.5 text-center font-mono tabular-nums">
                            {row.alpa}
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5 text-center font-mono font-semibold tabular-nums">
                            {row.totalHari}
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5 text-center font-mono font-semibold tabular-nums">
                            {row.persentaseHadir}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-slate-600">
                Keterangan singkatan: H = Hadir, S = Sakit, I = Izin, C = Cuti, DL = Dinas Luar, A = Alpa.
              </p>

              {/* Official Dual Signature Block */}
              <div className="mt-10 grid grid-cols-2 gap-8 pt-4 text-xs">
                <div>
                  <p>Mengetahui,</p>
                  <p>Koordinator Tata Usaha,</p>
                  <div className="h-16" />
                  <p className="font-bold underline underline-offset-2">
                    {tuStaff.isEnabled ? tuStaff.activeStaffName : SCHOOL_INFO.staffName}
                  </p>
                </div>
                <div className="pl-8">
                  <p>
                    {kopSurat.cityName || 'Surabaya'},{' '}
                    {formatTanggalSuratResmi(new Date().toISOString())}
                  </p>
                  <p>{kopSurat.principalTitle || 'Kepala Sekolah,'}</p>
                  <div className="h-16" />
                  <p className="font-bold underline underline-offset-2">
                    {kopSurat.principalName}
                  </p>
                  <p>NIP. {kopSurat.principalNip}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: UPLOAD & DOWNLOAD PELAPORAN */}
      {subTab === 'upload-download' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Upload Pelaporan Form */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Upload Berkas Pelaporan</h3>
                <p className="text-xs text-slate-500">
                  Unggah scan laporan bertanda tangan, Excel rekap, atau Berita Acara (maks. 5 MB).
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Judul Laporan <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="Contoh: Rekap Presensi Guru & Tendik November 2026"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Periode Bulan <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="month"
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Kategori</label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as AttendanceReportCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {REPORT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Catatan / Keterangan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={reportNotes}
                  onChange={(e) => setReportNotes(e.target.value)}
                  placeholder="Misal: Sudah ditandatangani Kepala Sekolah tanggal 30..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <input
                  ref={reportFileRef}
                  type="file"
                  accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => reportFileRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-blue-500 hover:bg-blue-50/40"
                >
                  <FileUp className="h-6 w-6 text-slate-400" aria-hidden="true" />
                  <span className="mt-1.5 text-xs font-semibold text-slate-800">
                    {selectedFile ? selectedFile.name : 'Pilih File Pelaporan'}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500">
                    {selectedFile
                      ? `${formatBytes(selectedFile.size)} · Siap diunggah`
                      : 'Format: PDF, Excel (.xlsx/.xls), CSV, JPG, PNG (Maks. 5 MB)'}
                  </span>
                </button>
              </div>

              {uploadError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {uploadError}
                </div>
              )}
              {uploadSuccess && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{uploadSuccess}</span>
                </div>
              )}

              <button
                type="button"
                disabled={uploadingReport}
                onClick={() => void handleUploadSubmit()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{uploadingReport ? 'Mengunggah Berkas...' : 'Upload & Simpan Pelaporan'}</span>
              </button>
            </div>
          </section>

          {/* Archive Table */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Arsip & Download Pelaporan Presensi
                </h3>
                <p className="text-xs text-slate-500">
                  Unduh kembali berkas laporan resmi yang telah diarsipkan atau hasilkan PDF/Excel dari sub-menu Rekap.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDownloadOfficialPdf()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unduh PDF Bulan Ini</span>
              </button>
            </div>

            {attendanceReports.length === 0 ? (
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
                <FileText className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  Belum ada berkas pelaporan yang diunggah
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Gunakan formulir di sebelah kiri untuk mengunggah rekap presensi bulanan resmi sekolah.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <th className="px-3 py-2.5">Judul & Berkas</th>
                      <th className="px-3 py-2.5">Periode</th>
                      <th className="px-3 py-2.5">Kategori</th>
                      <th className="px-3 py-2.5 text-right">Ukuran</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendanceReports.map((rep) => (
                      <tr key={rep.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">{rep.title}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {rep.fileName}
                          </div>
                          {rep.notes && (
                            <div className="mt-0.5 text-[11px] text-slate-500">{rep.notes}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="font-medium text-slate-800">
                            {formatMonthLabel(rep.periodMonth)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatTanggalIndonesia(rep.uploadedAt)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                          {rep.category}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatBytes(rep.fileSize)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={downloadingId === rep.id}
                              onClick={async () => {
                                setDownloadingId(rep.id);
                                try {
                                  await onDownloadReport(rep);
                                } finally {
                                  setDownloadingId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{downloadingId === rep.id ? '...' : 'Unduh'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReport(rep)}
                              aria-label={`Hapus ${rep.title}`}
                              className="inline-flex items-center rounded-md border border-rose-200 bg-white p-1.5 text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Confirm Delete Report Modal */}
      {confirmDeleteReport && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Hapus Berkas Pelaporan?</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Berkas <strong>{confirmDeleteReport.title}</strong> ({confirmDeleteReport.fileName}) akan dihapus permanen dari repositori arsip pelaporan presensi.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingReport}
                onClick={() => setConfirmDeleteReport(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingReport}
                onClick={async () => {
                  setDeletingReport(true);
                  try {
                    const ok = await onDeleteReport(confirmDeleteReport.id);
                    if (ok) setConfirmDeleteReport(null);
                  } finally {
                    setDeletingReport(false);
                  }
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingReport ? 'Menghapus...' : 'Ya, Hapus Berkas'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

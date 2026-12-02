import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Unlock,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  DEFAULT_STUDENT_DATABASE_SLOT_ID,
  DEFAULT_STUDENT_DATABASE_SLOTS,
} from '../config/schoolConfig';
import {
  AcademicYearLockConfig,
  DapodikRombel,
  DapodikStudent,
  DapodikValidationLevel,
  DataMovementLogEntry,
  ServiceCategoryId,
  StudentDatabaseSlot,
  UserMode,
} from '../types/tu';
import { findDuplicateStudents } from '../utils/deduplicationUtils';
import { validateDapodikStudent } from '../utils/dapodikValidation';
import { formatTanggalIndonesia } from '../utils/formatters';
import { normalizeRombelKey, sortRombelsNaturally } from '../utils/rombelDapodikUtils';
import {
  DapodikImportExportModal,
  ImportMergeMode,
} from './DapodikImportExportModal';
import { DapodikStudentModal } from './DapodikStudentModal';
import { DataMovementTrackerPanel } from './DataMovementTrackerPanel';

interface DapodikDatabaseViewProps {
  students: DapodikStudent[];
  rombels: DapodikRombel[];
  userMode: UserMode;
  academicYearLock: AcademicYearLockConfig;
  studentDatabaseSlots?: StudentDatabaseSlot[];
  selectedSlotId?: string;
  onSelectSlot?: (slotId: string) => void;
  onRenameSlot?: (slotId: string, tahunPelajaran: string, databaseName: string) => Promise<boolean>;
  onToggleSlotLock?: (slotId: string, locked: boolean) => Promise<void>;
  movementLogs: DataMovementLogEntry[];
  onToggleDatabaseLock: (locked: boolean) => Promise<void>;
  onSaveStudent: (student: DapodikStudent, isNew: boolean) => void;
  onDeleteStudent: (id: string) => void;
  onImportStudents: (imported: DapodikStudent[], mode: ImportMergeMode) => Promise<boolean | void> | void;
  onCreateLetterFromStudent: (student: DapodikStudent, serviceId: ServiceCategoryId) => void;
  onOpenDeduplicate?: () => void;
}

export function DapodikDatabaseView({
  students,
  rombels,
  userMode,
  academicYearLock,
  studentDatabaseSlots = DEFAULT_STUDENT_DATABASE_SLOTS,
  selectedSlotId = DEFAULT_STUDENT_DATABASE_SLOT_ID,
  onSelectSlot,
  onRenameSlot,
  onToggleSlotLock,
  movementLogs,
  onToggleDatabaseLock,
  onSaveStudent,
  onDeleteStudent,
  onImportStudents,
  onCreateLetterFromStudent,
  onOpenDeduplicate,
}: DapodikDatabaseViewProps) {
  const [subView, setSubView] = useState<'database' | 'mutasi'>('database');
  const [internalSlotId, setInternalSlotId] = useState<string>(DEFAULT_STUDENT_DATABASE_SLOT_ID);
  const [showAllYears, setShowAllYears] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | 'X' | 'XI' | 'XII' | 'Alumni'>('ALL');
  const [rombelFilter, setRombelFilter] = useState<string>('ALL');
  const [validationFilter, setValidationFilter] = useState<'ALL' | DapodikValidationLevel>('ALL');
  const [inspectedStudent, setInspectedStudent] = useState<DapodikStudent | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [importExportTab, setImportExportTab] = useState<'import' | 'export'>('import');
  const [confirmLockModal, setConfirmLockModal] = useState<boolean | null>(null);
  const [updatingLock, setUpdatingLock] = useState(false);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [renameTpInput, setRenameTpInput] = useState('');
  const [renameDbNameInput, setRenameDbNameInput] = useState('');
  const [renameError, setRenameError] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  const effectiveSlotId = onSelectSlot ? selectedSlotId : internalSlotId;
  const setActiveSlotId = (slotId: string) => {
    setShowAllYears(false);
    if (onSelectSlot) {
      onSelectSlot(slotId);
    } else {
      setInternalSlotId(slotId);
    }
  };

  const activeSlot = useMemo(
    () =>
      studentDatabaseSlots.find((s) => s.id === effectiveSlotId) ??
      studentDatabaseSlots.find((s) => s.id === DEFAULT_STUDENT_DATABASE_SLOT_ID) ??
      studentDatabaseSlots[5] ?? {
        id: DEFAULT_STUDENT_DATABASE_SLOT_ID,
        tahunPelajaran: academicYearLock.tahunPelajaran,
        databaseName: `Database Peserta Didik TP ${academicYearLock.tahunPelajaran}`,
        offsetFromCurrent: 0,
        isLocked: academicYearLock.studentsLocked,
        lockedAt: academicYearLock.studentsLockedAt,
        lockedBy: academicYearLock.studentsLockedBy,
        updatedAt: academicYearLock.updatedAt,
        updatedBy: academicYearLock.updatedBy,
      },
    [studentDatabaseSlots, effectiveSlotId, academicYearLock]
  );

  const slotStudentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const sid = s.databaseSlotId?.trim() || DEFAULT_STUDENT_DATABASE_SLOT_ID;
      map.set(sid, (map.get(sid) ?? 0) + 1);
    }
    return map;
  }, [students]);

  const scopedStudents = useMemo(() => {
    if (showAllYears) return students;
    return students.filter(
      (s) => (s.databaseSlotId?.trim() || DEFAULT_STUDENT_DATABASE_SLOT_ID) === activeSlot.id
    );
  }, [students, showAllYears, activeSlot.id]);

  const pastSlots = useMemo(
    () => studentDatabaseSlots.filter((s) => s.offsetFromCurrent < 0),
    [studentDatabaseSlots]
  );
  const currentSlotItem = useMemo(
    () => studentDatabaseSlots.find((s) => s.offsetFromCurrent === 0) ?? activeSlot,
    [studentDatabaseSlots, activeSlot]
  );
  const futureSlots = useMemo(
    () => studentDatabaseSlots.filter((s) => s.offsetFromCurrent > 0),
    [studentDatabaseSlots]
  );

  const siswaMovementCount = useMemo(
    () => movementLogs.filter((item) => item.domain === 'siswa').length,
    [movementLogs]
  );

  const enrichedStudents = useMemo(
    () =>
      scopedStudents.map((s) => ({
        student: s,
        validation: validateDapodikStudent(s),
      })),
    [scopedStudents]
  );

  const duplicateGroupsCount = useMemo(
    () => findDuplicateStudents(scopedStudents, 'all').length,
    [scopedStudents]
  );

  const stats = useMemo(() => {
    const total = enrichedStudents.length;
    const valid = enrichedStudents.filter((e) => e.validation.level === 'Valid').length;
    const residu = enrichedStudents.filter((e) => e.validation.level === 'Residu').length;
    const invalid = enrichedStudents.filter((e) => e.validation.level === 'Invalid').length;
    return { total, valid, residu, invalid };
  }, [enrichedStudents]);

  const sortedRombels = useMemo(() => sortRombelsNaturally(rombels), [rombels]);

  const rombelOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of scopedStudents) {
      const k = normalizeRombelKey(s.rombelSaatIni);
      if (!k) continue;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return sortedRombels
      .filter((r) => {
        if (gradeFilter === 'X') return r.tingkatKelas === '10';
        if (gradeFilter === 'XI') return r.tingkatKelas === '11';
        if (gradeFilter === 'XII') return r.tingkatKelas === '12';
        return true;
      })
      .map((r) => ({
        namaRombel: r.namaRombel,
        key: normalizeRombelKey(r.namaRombel),
        count: counts.get(normalizeRombelKey(r.namaRombel)) ?? 0,
      }));
  }, [sortedRombels, scopedStudents, gradeFilter]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedStudents.filter(({ student, validation }) => {
      if (gradeFilter !== 'ALL' && student.tingkatKelas !== gradeFilter) return false;
      if (
        rombelFilter !== 'ALL' &&
        normalizeRombelKey(student.rombelSaatIni) !== rombelFilter
      ) {
        return false;
      }
      if (validationFilter !== 'ALL' && validation.level !== validationFilter) return false;
      if (!q) return true;
      return (
        student.nama.toLowerCase().includes(q) ||
        student.nisn.toLowerCase().includes(q) ||
        student.nik.toLowerCase().includes(q) ||
        student.nipd.toLowerCase().includes(q) ||
        student.rombelSaatIni.toLowerCase().includes(q) ||
        student.namaIbu.toLowerCase().includes(q)
      );
    });
  }, [enrichedStudents, searchQuery, gradeFilter, rombelFilter, validationFilter]);

  const openRenameDialog = () => {
    setRenameTpInput(activeSlot.tahunPelajaran);
    setRenameDbNameInput(activeSlot.databaseName);
    setRenameError('');
    setRenameModalOpen(true);
  };

  const handleConfirmRename = async () => {
    const cleanTp = renameTpInput.trim();
    if (!cleanTp) {
      setRenameError('Tahun Pelajaran tidak boleh kosong.');
      return;
    }
    if (!onRenameSlot) return;
    setSavingRename(true);
    setRenameError('');
    try {
      const nextName = renameDbNameInput.trim() || `Database Peserta Didik TP ${cleanTp}`;
      const ok = await onRenameSlot(activeSlot.id, cleanTp, nextName);
      if (ok) {
        setRenameModalOpen(false);
      } else {
        setRenameError('Gagal memperbarui nama database tahun pelajaran.');
      }
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Selector 11 Database Peserta Didik (5 Tahun Sebelumnya, Tahun Aktif, 5 Tahun Sesudahnya) */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <CalendarRange className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Arsip & Tahun Pelajaran Database Peserta Didik (11 Tahun)
              </h2>
              <p className="text-xs text-slate-600">
                Tersedia 5 tahun sebelumnya, tahun aktif ({currentSlotItem.tahunPelajaran}), dan 5 tahun sesudahnya. Setiap slot database dapat di-rename sesuai input Tahun Pelajaran.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAllYears((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap ${
                showAllYears
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>Semua Tahun ({students.length})</span>
            </button>
            {onRenameSlot && (
              <button
                type="button"
                onClick={openRenameDialog}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rename TP ({activeSlot.tahunPelajaran})</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          {/* 5 Tahun Sebelumnya */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              5 Tahun Sebelumnya
            </p>
            <div className="flex flex-wrap gap-1.5">
              {pastSlots.map((slot) => {
                const count = slotStudentCounts.get(slot.id) ?? 0;
                const isSelected = !showAllYears && activeSlot.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setActiveSlotId(slot.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {slot.isLocked && <Lock className="h-3 w-3 shrink-0 opacity-80" aria-hidden="true" />}
                    <span>{slot.tahunPelajaran}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isSelected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tahun Aktif */}
          <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-blue-800">
              Tahun Pelajaran Aktif
            </p>
            <button
              type="button"
              onClick={() => setActiveSlotId(currentSlotItem.id)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                !showAllYears && activeSlot.id === currentSlotItem.id
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-blue-200 bg-white text-slate-900 hover:bg-blue-50'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                {currentSlotItem.isLocked && (
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{currentSlotItem.databaseName}</span>
              </span>
              <span
                className={`ml-2 shrink-0 font-mono text-xs tabular-nums ${
                  !showAllYears && activeSlot.id === currentSlotItem.id
                    ? 'text-blue-100'
                    : 'text-blue-700'
                }`}
              >
                {slotStudentCounts.get(currentSlotItem.id) ?? 0} siswa
              </span>
            </button>
          </div>

          {/* 5 Tahun Sesudahnya */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              5 Tahun Sesudahnya
            </p>
            <div className="flex flex-wrap gap-1.5">
              {futureSlots.map((slot) => {
                const count = slotStudentCounts.get(slot.id) ?? 0;
                const isSelected = !showAllYears && activeSlot.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setActiveSlotId(slot.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {slot.isLocked && <Lock className="h-3 w-3 shrink-0 opacity-80" aria-hidden="true" />}
                    <span>{slot.tahunPelajaran}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isSelected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Banner Penguncian Database Peserta Didik Slot Terpilih & Tab Pelacakan */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                activeSlot.isLocked
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {activeSlot.isLocked ? (
                <Lock className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Unlock className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {showAllYears
                    ? `Gabungan Seluruh Tahun Pelajaran (Target Input: ${activeSlot.databaseName})`
                    : activeSlot.databaseName}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold ${
                    activeSlot.isLocked
                      ? 'border-blue-200 bg-blue-50 text-blue-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {activeSlot.isLocked
                    ? `Terkunci TP ${activeSlot.tahunPelajaran}`
                    : `Terbuka · TP ${activeSlot.tahunPelajaran}`}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Data hasil impor otomatis dikunci ke {activeSlot.databaseName} (TP {activeSlot.tahunPelajaran}). Jumlah siswa tetap dapat bertambah atau berkurang sesuai data masuk/mutasi dan terekam pada Pelacakan Keluar Masuk Data.
                {activeSlot.lockedAt && activeSlot.isLocked && (
                  <span className="ml-1 text-slate-500">
                    (Dikunci {formatTanggalIndonesia(activeSlot.lockedAt, true)} oleh{' '}
                    {activeSlot.lockedBy || 'Petugas TU'})
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSubView('database')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  subView === 'database'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {showAllYears ? `Semua Siswa (${scopedStudents.length})` : `Siswa TP Ini (${scopedStudents.length})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('mutasi')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  subView === 'mutasi'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pelacakan Keluar Masuk ({siswaMovementCount})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConfirmLockModal(!activeSlot.isLocked)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap ${
                activeSlot.isLocked
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  : 'border-blue-600 bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              {activeSlot.isLocked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Buka Kunci</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Kunci ke TP {activeSlot.tahunPelajaran}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {subView === 'mutasi' ? (
        <DataMovementTrackerPanel
          domain="siswa"
          tahunPelajaran={activeSlot.tahunPelajaran}
          logs={movementLogs}
        />
      ) : (
        <>
      {/* KPI Validasi Dapodik */}
      <section aria-label="Ringkasan Validasi Dapodik">
        <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Peserta Didik</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {stats.total}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tercatat di {sortedRombels.length} Rombel aktif
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Valid & Padan Dukcapil</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
              {stats.valid}
            </p>
            <p className="mt-1 text-xs text-slate-500">NIK, KK, NISN, Ibu lengkap</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Residu / Perlu VervalPD</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
              {stats.residu}
            </p>
            <p className="mt-1 text-xs text-slate-500">Data sekunder belum lengkap</p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Invalid Aturan Dapodik</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-red-700">
              {stats.invalid}
            </p>
            <p className="mt-1 text-xs text-slate-500">Wajib segera diperbaiki</p>
          </div>
        </div>
      </section>

      {/* Toolbar Pencarian, Filter & Form Upload/Ekspor/Impor */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari Nama, NISN (10 digit), NIK (16 digit), NIPD, atau Nama Ibu..."
                aria-label="Cari peserta didik Dapodik"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <select
              value={gradeFilter}
              onChange={(e) => {
                setGradeFilter(e.target.value as 'ALL' | 'X' | 'XI' | 'XII' | 'Alumni');
                setRombelFilter('ALL');
              }}
              aria-label="Filter tingkat kelas"
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
            >
              <option value="ALL">Semua Tingkat</option>
              <option value="X">Kelas X</option>
              <option value="XI">Kelas XI</option>
              <option value="XII">Kelas XII</option>
              <option value="Alumni">Alumni / Lulus</option>
            </select>

            <select
              value={rombelFilter}
              onChange={(e) => setRombelFilter(e.target.value)}
              aria-label="Filter rombongan belajar"
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
            >
              <option value="ALL">Semua Rombel ({sortedRombels.length})</option>
              {rombelOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.namaRombel} ({opt.count} siswa)
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setImportExportTab('import');
                setImportExportOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload / Impor Excel & CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportExportTab('export');
                setImportExportOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ekspor & Template</span>
            </button>
            {onOpenDeduplicate && (
              <button
                type="button"
                onClick={onOpenDeduplicate}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap ${
                  duplicateGroupsCount > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                <span>
                  Hapus Duplikat{duplicateGroupsCount > 0 ? ` (${duplicateGroupsCount})` : ''}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCreatingNew(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Siswa</span>
            </button>
          </div>
        </div>

        {/* Segmented Validation Filter + Info Skema 66 Kolom */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {(
              [
                { value: 'ALL', label: `Semua (${stats.total})` },
                { value: 'Valid', label: `Valid Padan (${stats.valid})` },
                { value: 'Residu', label: `Residu VervalPD (${stats.residu})` },
                { value: 'Invalid', label: `Invalid (${stats.invalid})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setValidationFilter(tab.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  validationFilter === tab.value
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setImportExportTab('export');
              setImportExportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-blue-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Standar Unduhan 66 Kolom Dapodik</span>
          </button>
        </div>
      </div>

      {/* Tabel Data Pokok Siswa */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-base font-semibold text-slate-900">
            Data peserta didik tidak ditemukan
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Ubah kata kunci pencarian, unggah file Excel/CSV Dapodik, atau tambahkan peserta didik baru.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[920px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">NIPD</th>
                <th className="px-4 py-3">Nama Peserta Didik & Ibu Kandung</th>
                <th className="px-4 py-3">NISN / NIK</th>
                <th className="px-4 py-3">Rombel</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Validasi Dapodik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(({ student, validation }) => (
                <tr
                  key={student.id}
                  onClick={() => setInspectedStudent(student)}
                  className="cursor-pointer transition-colors hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-mono text-xs font-medium tabular-nums text-slate-700 whitespace-nowrap">
                    {student.nipd || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">
                      {student.nama}{' '}
                      <span className="text-xs font-normal text-slate-500">({student.jk})</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      Ibu Kandung: {student.namaIbu || 'Belum diisi'} · {student.asalSmp || 'Asal SMP kosong'}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">
                    <div className="text-slate-900">NISN: {student.nisn || '—'}</div>
                    <div className="mt-0.5 text-slate-500">NIK: {student.nik || '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                    {student.rombelSaatIni}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                    <div>{student.statusSiswa}</div>
                    {student.tahunPelajaran && (
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          student.lockedToAcademicYear
                            ? 'border-blue-200 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {student.lockedToAcademicYear && (
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        )}
                        <span>TP {student.tahunPelajaran}</span>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {validation.level === 'Valid' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Valid Padan</span>
                      </span>
                    ) : validation.level === 'Residu' ? (
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Residu ({validation.warningFields.length})</span>
                        </span>
                        <div className="mt-0.5 max-w-[210px] truncate text-[11px] text-slate-500">
                          {validation.warningFields[0]}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Invalid ({validation.invalidFields.length})</span>
                        </span>
                        <div className="mt-0.5 max-w-[210px] truncate text-[11px] text-red-600">
                          {validation.invalidFields[0]}
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      </>
      )}

      <DapodikStudentModal
        student={inspectedStudent}
        isCreating={creatingNew}
        userMode={userMode}
        rombels={sortedRombels}
        onClose={() => {
          setInspectedStudent(null);
          setCreatingNew(false);
        }}
        onSave={(saved, isNew) => {
          onSaveStudent(
            {
              ...saved,
              databaseSlotId: saved.databaseSlotId || activeSlot.id,
              tahunPelajaran: saved.tahunPelajaran || activeSlot.tahunPelajaran,
            },
            isNew
          );
          setInspectedStudent(null);
          setCreatingNew(false);
        }}
        onDelete={(id) => {
          onDeleteStudent(id);
          setInspectedStudent(null);
        }}
        onCreateLetterFromStudent={(student, serviceId) => {
          setInspectedStudent(null);
          onCreateLetterFromStudent(student, serviceId);
        }}
      />

      <DapodikImportExportModal
        open={importExportOpen}
        initialTab={importExportTab}
        students={scopedStudents}
        isDatabaseLocked={activeSlot.isLocked}
        tahunPelajaran={activeSlot.tahunPelajaran}
        databaseName={activeSlot.databaseName}
        onClose={() => setImportExportOpen(false)}
        onConfirmImport={onImportStudents}
      />

      {confirmLockModal !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              {confirmLockModal
                ? `Kunci ${activeSlot.databaseName}`
                : `Buka Kunci Sementara TP ${activeSlot.tahunPelajaran}`}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {confirmLockModal
                ? `Seluruh data siswa pada slot ini akan dikunci ke ${activeSlot.databaseName} (TP ${activeSlot.tahunPelajaran}). Penggantian massal (Replace) dicegah, sementara penambahan, pengurangan, mutasi, dan pembaruan tetap dapat dilakukan serta terekam pada Pelacakan Keluar Masuk Data.`
                : `Membuka kunci mengizinkan impor mode Ganti Seluruh Database (Replace) pada slot TP ${activeSlot.tahunPelajaran}. Setiap perubahan keluar-masuk data tetap akan terekam.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={updatingLock}
                onClick={() => setConfirmLockModal(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={updatingLock}
                onClick={async () => {
                  setUpdatingLock(true);
                  try {
                    if (onToggleSlotLock) {
                      await onToggleSlotLock(activeSlot.id, confirmLockModal);
                    } else {
                      await onToggleDatabaseLock(confirmLockModal);
                    }
                    setConfirmLockModal(null);
                  } finally {
                    setUpdatingLock(false);
                  }
                }}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {updatingLock ? 'Memproses...' : 'Konfirmasi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {renameModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              Rename Tahun Pelajaran Database Peserta Didik
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Ubah label Tahun Pelajaran dan nama database untuk slot ini. Seluruh data peserta didik di dalamnya otomatis mengikuti label Tahun Pelajaran baru.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Input Tahun Pelajaran <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  value={renameTpInput}
                  onChange={(e) => {
                    const nextTp = e.target.value;
                    setRenameTpInput(nextTp);
                    if (
                      renameDbNameInput.startsWith('Database Peserta Didik TP ') ||
                      !renameDbNameInput.trim()
                    ) {
                      setRenameDbNameInput(`Database Peserta Didik TP ${nextTp}`);
                    }
                  }}
                  placeholder="Contoh: 2025/2026 atau 2027/2028"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nama Database (Opsional)
                </label>
                <input
                  type="text"
                  value={renameDbNameInput}
                  onChange={(e) => setRenameDbNameInput(e.target.value)}
                  placeholder="Contoh: Database Peserta Didik TP 2027/2028"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {renameError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {renameError}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingRename}
                onClick={() => setRenameModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingRename}
                onClick={() => void handleConfirmRename()}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {savingRename ? 'Menyimpan...' : 'Simpan Nama Tahun Pelajaran'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

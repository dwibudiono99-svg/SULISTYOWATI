import { CheckCircle2, Lock, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AgendaSuratView } from './components/AgendaSuratView';
import { BackupRestoreView } from './components/BackupRestoreView';
import { DapodikDatabaseView } from './components/DapodikDatabaseView';
import { ImportMergeMode } from './components/DapodikImportExportModal';
import { DeduplicateModal } from './components/DeduplicateModal';
import { DocumentPrintView, PrintDocumentMode } from './components/DocumentPrintView';
import { GtkAttendanceView } from './components/GtkAttendanceView';
import { GtkDatabaseView } from './components/GtkDatabaseView';
import { HeaderBar } from './components/HeaderBar';
import { OverviewView } from './components/OverviewView';
import { PetugasTokenGateModal, TuAuthStatus } from './components/PetugasTokenGateModal';
import { QueueTrackingView } from './components/QueueTrackingView';
import { ReportingControlModal } from './components/ReportingControlModal';
import { EditRequestPayload, RequestDetailDrawer } from './components/RequestDetailDrawer';
import { RombelWaliKelasView } from './components/RombelWaliKelasView';
import { Sidebar } from './components/Sidebar';
import { SubmitRequestView } from './components/SubmitRequestView';
import { TuStaffSettingsModal } from './components/TuStaffSettingsModal';
import {
  DEFAULT_ACADEMIC_YEAR_LOCK_CONFIG,
  DEFAULT_BACKUP_SETTINGS_CONFIG,
  DEFAULT_KOP_SURAT_CONFIG,
  DEFAULT_REPORTING_PORTAL_CONFIG,
  DEFAULT_STUDENT_DATABASE_SLOT_ID,
  DEFAULT_STUDENT_DATABASE_SLOTS,
  DEFAULT_TU_STAFF_CONFIG,
  SCHOOL_INFO,
} from './config/schoolConfig';
import {
  AcademicYearLockConfig,
  AgendaEntry,
  AttendanceReportCategory,
  BackupBundlePayload,
  BackupRepositoryKey,
  BackupScopeKey,
  BackupSettingsConfig,
  DapodikGtk,
  DapodikRombel,
  DapodikStudent,
  DataMovementLogEntry,
  GtkAttendanceRecord,
  GtkAttendanceReportFile,
  GtkAttendanceStatus,
  KopSuratConfig,
  PublicTuStaffInfo,
  ReportingPortalConfig,
  RepositoryStatusItem,
  RequestStatus,
  ServiceCategoryId,
  ServiceRequest,
  StudentDatabaseSlot,
  TuStaffConfig,
  UserMode,
  WorkspaceTab,
} from './types/tu';
import { DeduplicateTarget } from './utils/deduplicationUtils';

const PROTECTED_TABS = new Set<WorkspaceTab>([
  'dapodik',
  'gtk',
  'presensi',
  'rombel',
  'agenda',
  'backup',
]);

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('beranda');
  const [userMode, setUserMode] = useState<UserMode>('pemohon');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<TuAuthStatus>({
    isConfigured: true,
    hasEnvToken: false,
    hasClaimedToken: false,
    authenticated: false,
    staffName: null,
  });

  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenModalMode, setTokenModalMode] = useState<'login' | 'claim' | 'change'>('login');
  const [pendingTargetTab, setPendingTargetTab] = useState<WorkspaceTab | null>(null);
  const [reportingModalOpen, setReportingModalOpen] = useState(false);
  const [tuStaffModalOpen, setTuStaffModalOpen] = useState(false);
  const [dedupModalTarget, setDedupModalTarget] = useState<DeduplicateTarget | null>(null);
  const [dedupAllowSwitch, setDedupAllowSwitch] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [agendaEntries, setAgendaEntries] = useState<AgendaEntry[]>([]);
  const [students, setStudents] = useState<DapodikStudent[]>([]);
  const [gtkList, setGtkList] = useState<DapodikGtk[]>([]);
  const [rombels, setRombels] = useState<DapodikRombel[]>([]);
  const [kopSuratConfig, setKopSuratConfig] = useState<KopSuratConfig>(DEFAULT_KOP_SURAT_CONFIG);
  const [reportingPortal, setReportingPortal] = useState<ReportingPortalConfig>(
    DEFAULT_REPORTING_PORTAL_CONFIG
  );
  const [tuStaffConfig, setTuStaffConfig] = useState<TuStaffConfig>(DEFAULT_TU_STAFF_CONFIG);
  const [backupSettings, setBackupSettings] = useState<BackupSettingsConfig>(
    DEFAULT_BACKUP_SETTINGS_CONFIG
  );
  const [academicYearLock, setAcademicYearLock] = useState<AcademicYearLockConfig>(
    DEFAULT_ACADEMIC_YEAR_LOCK_CONFIG
  );
  const [studentDatabaseSlots, setStudentDatabaseSlots] = useState<StudentDatabaseSlot[]>(
    DEFAULT_STUDENT_DATABASE_SLOTS
  );
  const [selectedStudentSlotId, setSelectedStudentSlotId] = useState<string>(
    DEFAULT_STUDENT_DATABASE_SLOT_ID
  );
  const [attendanceRecords, setAttendanceRecords] = useState<GtkAttendanceRecord[]>([]);
  const [attendanceReports, setAttendanceReports] = useState<GtkAttendanceReportFile[]>([]);
  const [movementLogs, setMovementLogs] = useState<DataMovementLogEntry[]>([]);
  const [repositoryStatuses, setRepositoryStatuses] = useState<RepositoryStatusItem[]>([]);

  const [selectedServiceId, setSelectedServiceId] = useState<ServiceCategoryId>('surat-aktif');
  const [prefillStudent, setPrefillStudent] = useState<DapodikStudent | null>(null);
  const [prefillGtk, setPrefillGtk] = useState<DapodikGtk | null>(null);
  const [queueSearchInitial, setQueueSearchInitial] = useState('');
  const [inspectedRequestId, setInspectedRequestId] = useState<string | null>(null);
  const [drawerInitialEdit, setDrawerInitialEdit] = useState(false);
  const [printTargetId, setPrintTargetId] = useState<string | undefined>(undefined);
  const [printDocMode, setPrintDocMode] = useState<PrintDocumentMode>('tanda-terima');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const refreshAuthStatus = useCallback(async (token: string | null) => {
    try {
      const res = await fetch('/api/tu-auth/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.ok) {
        const data = (await res.json()) as TuAuthStatus;
        setAuthStatus(data);
        return data;
      }
    } catch {
      // Network error fallback
    }
    return null;
  }, []);

  const loadPublicRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/requests/public');
      if (res.ok) {
        const data = (await res.json()) as ServiceRequest[];
        setRequests(data);
      }
    } catch {
      // Ignore transient network failure
    }
  }, []);

  const loadKopSurat = useCallback(async () => {
    try {
      const res = await fetch('/api/kop-surat');
      if (res.ok) {
        const data = (await res.json()) as KopSuratConfig;
        setKopSuratConfig(data);
      }
    } catch {
      // Fallback to default config
    }
  }, []);

  const loadReportingStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/reporting-status');
      if (res.ok) {
        const data = (await res.json()) as ReportingPortalConfig;
        setReportingPortal(data);
      }
    } catch {
      // Fallback to default config
    }
  }, []);

  const loadPublicTuStaff = useCallback(async () => {
    try {
      const res = await fetch('/api/tu-staff');
      if (res.ok) {
        const data = (await res.json()) as PublicTuStaffInfo;
        setTuStaffConfig((prev) => ({
          ...prev,
          isEnabled: data.isEnabled,
          activeStaffName: data.activeStaffName,
          activeStaffRole: data.activeStaffRole,
          activeStaffPhoto: data.activeStaffPhoto,
          deactivatedReason: data.deactivatedReason,
          updatedAt: data.updatedAt,
        }));
      }
    } catch {
      // Fallback to default config
    }
  }, []);

  const handleLockToPemohon = useCallback(
    (message?: string) => {
      setSessionToken(null);
      setUserMode('pemohon');
      setStudents([]);
      setGtkList([]);
      setRombels([]);
      setAgendaEntries([]);
      setMovementLogs([]);
      setAttendanceRecords([]);
      setAttendanceReports([]);
      setRepositoryStatuses([]);
      setAcademicYearLock(DEFAULT_ACADEMIC_YEAR_LOCK_CONFIG);
      setStudentDatabaseSlots(DEFAULT_STUDENT_DATABASE_SLOTS);
      setSelectedStudentSlotId(DEFAULT_STUDENT_DATABASE_SLOT_ID);
      setBackupSettings(DEFAULT_BACKUP_SETTINGS_CONFIG);
      setPrefillStudent(null);
      setPrefillGtk(null);
      setActiveTab((curr) => (PROTECTED_TABS.has(curr) ? 'beranda' : curr));
      setPrintDocMode('tanda-terima');
      void refreshAuthStatus(null);
      void loadPublicRequests();
      void loadPublicTuStaff();
      if (message) setToastMessage(message);
    },
    [loadPublicRequests, loadPublicTuStaff, refreshAuthStatus]
  );

  const loadProtectedData = useCallback(
    async (token: string) => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [
          reqRes,
          stuRes,
          gtkRes,
          rombelRes,
          agRes,
          tuStaffRes,
          backupSetRes,
          repoStatRes,
          lockRes,
          logsRes,
          studentDbRes,
          attRes,
          attRepRes,
        ] = await Promise.all([
          fetch('/api/requests', { headers }),
          fetch('/api/students', { headers }),
          fetch('/api/gtk', { headers }),
          fetch('/api/rombel', { headers }),
          fetch('/api/agenda', { headers }),
          fetch('/api/tu-staff/settings', { headers }),
          fetch('/api/backup/settings', { headers }),
          fetch('/api/repositories/status', { headers }),
          fetch('/api/academic-year-lock', { headers }),
          fetch('/api/movement-logs', { headers }),
          fetch('/api/student-databases', { headers }),
          fetch('/api/attendance', { headers }),
          fetch('/api/attendance-reports', { headers }),
        ]);

        if (
          reqRes.status === 401 ||
          stuRes.status === 401 ||
          gtkRes.status === 401 ||
          rombelRes.status === 401 ||
          agRes.status === 401 ||
          tuStaffRes.status === 401 ||
          backupSetRes.status === 401 ||
          repoStatRes.status === 401 ||
          lockRes.status === 401 ||
          logsRes.status === 401 ||
          studentDbRes.status === 401 ||
          attRes.status === 401 ||
          attRepRes.status === 401
        ) {
          handleLockToPemohon('Sesi Petugas TU berakhir. Silakan verifikasi token kembali.');
          return;
        }

        if (reqRes.ok) setRequests((await reqRes.json()) as ServiceRequest[]);
        if (stuRes.ok) setStudents((await stuRes.json()) as DapodikStudent[]);
        if (gtkRes.ok) setGtkList((await gtkRes.json()) as DapodikGtk[]);
        if (rombelRes.ok) setRombels((await rombelRes.json()) as DapodikRombel[]);
        if (agRes.ok) setAgendaEntries((await agRes.json()) as AgendaEntry[]);
        if (tuStaffRes.ok) setTuStaffConfig((await tuStaffRes.json()) as TuStaffConfig);
        if (backupSetRes.ok) setBackupSettings((await backupSetRes.json()) as BackupSettingsConfig);
        if (lockRes.ok) setAcademicYearLock((await lockRes.json()) as AcademicYearLockConfig);
        if (logsRes.ok) setMovementLogs((await logsRes.json()) as DataMovementLogEntry[]);
        if (studentDbRes.ok) {
          const slotPayload = (await studentDbRes.json()) as {
            slots?: StudentDatabaseSlot[];
          };
          if (Array.isArray(slotPayload.slots) && slotPayload.slots.length > 0) {
            setStudentDatabaseSlots(slotPayload.slots);
          }
        }
        if (attRes.ok) setAttendanceRecords((await attRes.json()) as GtkAttendanceRecord[]);
        if (attRepRes.ok) {
          setAttendanceReports((await attRepRes.json()) as GtkAttendanceReportFile[]);
        }
        if (repoStatRes.ok) {
          const statPayload = (await repoStatRes.json()) as {
            repositories?: RepositoryStatusItem[];
          };
          if (Array.isArray(statPayload.repositories)) {
            setRepositoryStatuses(statPayload.repositories);
          }
        }
      } catch {
        setToastMessage('Gagal memuat data Petugas TU dari server.');
      }
    },
    [handleLockToPemohon]
  );

  const refreshMovementLogs = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/movement-logs', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setMovementLogs((await res.json()) as DataMovementLogEntry[]);
      }
    } catch {
      // Non-fatal refresh error
    }
  }, []);

  const refreshCurrentRequests = useCallback(async () => {
    if (userMode === 'petugas' && sessionToken) {
      await loadProtectedData(sessionToken);
    } else {
      await loadPublicRequests();
    }
  }, [userMode, sessionToken, loadProtectedData, loadPublicRequests]);

  useEffect(() => {
    void refreshAuthStatus(null);
    void loadPublicRequests();
    void loadKopSurat();
    void loadReportingStatus();
    void loadPublicTuStaff();
  }, [loadKopSurat, loadPublicRequests, loadPublicTuStaff, loadReportingStatus, refreshAuthStatus]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshCurrentRequests();
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [refreshCurrentRequests]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const requestPetugasAccess = async (targetTab?: WorkspaceTab) => {
    if (userMode === 'petugas' && sessionToken) {
      if (targetTab) setActiveTab(targetTab);
      return;
    }
    const status = await refreshAuthStatus(sessionToken);
    setPendingTargetTab(targetTab ?? null);
    setTokenModalMode(status && !status.isConfigured ? 'claim' : 'login');
    setTokenModalOpen(true);
  };

  const handleSelectTab = (tab: WorkspaceTab) => {
    if (PROTECTED_TABS.has(tab) && (userMode !== 'petugas' || !sessionToken)) {
      void requestPetugasAccess(tab);
      return;
    }
    setActiveTab(tab);
    if (
      tab === 'beranda' ||
      tab === 'antrean' ||
      tab === 'agenda' ||
      tab === 'cetak' ||
      tab === 'backup'
    ) {
      void refreshCurrentRequests();
    }
  };

  const handleAuthenticated = async (token: string, staffName: string) => {
    setSessionToken(token);
    setUserMode('petugas');
    setTokenModalOpen(false);
    await refreshAuthStatus(token);
    await loadProtectedData(token);
    if (pendingTargetTab) {
      setActiveTab(pendingTargetTab);
      setPendingTargetTab(null);
    }
    setToastMessage(`Berhasil masuk Portal Petugas TU (${staffName}).`);
  };

  const handleLogoutPetugas = async () => {
    if (sessionToken) {
      try {
        await fetch('/api/tu-auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    handleLockToPemohon('Portal Petugas TU telah dikunci. Anda kembali ke Mode Pemohon.');
  };

  const inspectedRequest = requests.find((r) => r.id === inspectedRequestId) ?? null;
  const pendingCount = requests.filter((r) => r.status !== 'Selesai').length;

  const handleStartRequest = (serviceId: ServiceCategoryId) => {
    setPrefillStudent(null);
    setPrefillGtk(null);
    setSelectedServiceId(serviceId);
    setActiveTab('ajukan');
  };

  const handleCreateLetterFromStudent = (
    student: DapodikStudent,
    serviceId: ServiceCategoryId
  ) => {
    setPrefillGtk(null);
    setPrefillStudent(student);
    setSelectedServiceId(serviceId);
    setActiveTab('ajukan');
  };

  const handleCreateLetterFromGtk = (gtk: DapodikGtk) => {
    setPrefillStudent(null);
    setPrefillGtk(gtk);
    setSelectedServiceId('surat-tugas');
    setActiveTab('ajukan');
  };

  const handleSubmitNewRequest = async (newReq: ServiceRequest): Promise<boolean> => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers,
        body: JSON.stringify(newReq),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        if (res.status === 403) {
          void loadReportingStatus();
        }
        setToastMessage(errBody?.error || 'Gagal mengirim permohonan layanan.');
        return false;
      }
      const created = (await res.json()) as ServiceRequest;
      setRequests((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      if (userMode === 'petugas' && sessionToken) {
        await loadProtectedData(sessionToken);
      } else {
        await loadPublicRequests();
      }
      setPrefillStudent(null);
      setPrefillGtk(null);
      setInspectedRequestId(created.id);
      setActiveTab('antrean');
      setToastMessage(`Permohonan ${created.id} berhasil direkam & masuk ke antrean Tata Usaha.`);
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat mengirim permohonan.');
      return false;
    }
  };

  const handleTrackExact = async (query: string): Promise<ServiceRequest | null> => {
    try {
      const res = await fetch(`/api/requests/track?q=${encodeURIComponent(query)}`);
      if (!res.ok) return null;
      const list = (await res.json()) as ServiceRequest[];
      if (list.length > 0) {
        setRequests((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          for (const matched of list) {
            const existing = map.get(matched.id);
            map.set(matched.id, existing ? { ...existing, ...matched } : matched);
          }
          return Array.from(map.values());
        });
        return list[0];
      }
    } catch {
      // Ignore
    }
    return null;
  };

  const handleUpdateStatus = async (
    requestId: string,
    newStatus: RequestStatus,
    letterNumber: string,
    staffNote: string,
    addToAgenda: boolean,
    assignedStaff?: string
  ) => {
    if (!sessionToken) {
      void requestPetugasAccess('antrean');
      return;
    }

    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ newStatus, letterNumber, staffNote, addToAgenda, assignedStaff }),
      });

      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir. Silakan masuk dengan token kembali.');
        return;
      }

      if (!res.ok) {
        setToastMessage('Gagal memperbarui status permohonan.');
        return;
      }

      const data = (await res.json()) as {
        request: ServiceRequest;
        createdAgenda: AgendaEntry | null;
      };
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? data.request : r))
      );
      if (data.createdAgenda) {
        setAgendaEntries((prev) => [data.createdAgenda!, ...prev]);
      }
      setToastMessage(`Status tiket ${requestId} diperbarui menjadi ${newStatus}.`);
    } catch {
      setToastMessage('Terjadi kesalahan saat menyimpan status tiket.');
    }
  };

  const handleEditRequest = async (
    requestId: string,
    payload: EditRequestPayload
  ): Promise<boolean> => {
    if (!sessionToken) {
      void requestPetugasAccess('antrean');
      return false;
    }
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir. Silakan verifikasi token kembali.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal memperbarui ajuan surat.');
        return false;
      }
      const updated = (await res.json()) as ServiceRequest;
      setRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));
      setToastMessage(`Ajuan surat ${requestId} berhasil diperbarui.`);
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat memperbarui ajuan surat.');
      return false;
    }
  };

  const handleDeleteRequest = async (requestId: string): Promise<boolean> => {
    if (!sessionToken) {
      void requestPetugasAccess('antrean');
      return false;
    }
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir. Silakan verifikasi token kembali.');
        return false;
      }
      if (!res.ok) {
        setToastMessage('Gagal menghapus ajuan surat.');
        return false;
      }
      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      setInspectedRequestId((curr) => (curr === requestId ? null : curr));
      setDrawerInitialEdit(false);
      setToastMessage(`Ajuan surat ${requestId} berhasil dihapus dari sistem.`);
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat menghapus ajuan surat.');
      return false;
    }
  };

  const handleOpenPrintForRequest = (
    request: ServiceRequest,
    docType: 'surat' | 'tanda-terima'
  ) => {
    setPrintTargetId(request.id);
    setPrintDocMode(userMode === 'petugas' ? docType : 'tanda-terima');
    setInspectedRequestId(null);
    setActiveTab('cetak');
  };

  const handleSaveStudent = async (saved: DapodikStudent, isNew: boolean) => {
    if (!sessionToken) return;
    try {
      const payloadStudent: DapodikStudent = {
        ...saved,
        databaseSlotId: saved.databaseSlotId || selectedStudentSlotId,
      };
      const url = isNew ? '/api/students' : `/api/students/${encodeURIComponent(saved.id)}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(payloadStudent),
      });

      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir. Silakan verifikasi token kembali.');
        return;
      }

      if (!res.ok) {
        setToastMessage('Gagal menyimpan data peserta didik Dapodik.');
        return;
      }

      const record = (await res.json()) as DapodikStudent;
      setStudents((prev) =>
        isNew ? [record, ...prev] : prev.map((item) => (item.id === record.id ? record : item))
      );
      void refreshMovementLogs(sessionToken);
      setToastMessage(
        isNew
          ? `Peserta didik ${record.nama} ditambahkan ke Database TP ${record.tahunPelajaran || academicYearLock.tahunPelajaran}.`
          : `Data Dapodik ${record.nama} berhasil diperbarui & terekam di pelacakan.`
      );
    } catch {
      setToastMessage('Gagal terhubung ke server Database Dapodik.');
    }
  };

  const handleDeleteStudent = async (id: string) => {
    if (!sessionToken) return;
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (res.ok) {
        setStudents((prev) => prev.filter((item) => item.id !== id));
        void refreshMovementLogs(sessionToken);
        setToastMessage('Data peserta didik dihapus & tercatat keluar di pelacakan data.');
      }
    } catch {
      setToastMessage('Gagal menghapus data peserta didik.');
    }
  };

  const handleImportStudents = async (
    imported: DapodikStudent[],
    mode: ImportMergeMode
  ): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch('/api/students/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          students: imported,
          mode,
          databaseSlotId: selectedStudentSlotId,
        }),
      });

      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }

      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menyimpan impor data siswa ke database repositori.');
        return false;
      }

      const result = (await res.json()) as {
        students: DapodikStudent[];
        addedCount: number;
        updatedCount: number;
        academicYearLock?: AcademicYearLockConfig;
        studentDatabaseSlots?: StudentDatabaseSlot[];
        targetSlot?: StudentDatabaseSlot;
        movementLogs?: DataMovementLogEntry[];
      };
      setStudents(result.students);
      if (result.academicYearLock) setAcademicYearLock(result.academicYearLock);
      if (Array.isArray(result.studentDatabaseSlots)) {
        setStudentDatabaseSlots(result.studentDatabaseSlots);
      }
      if (Array.isArray(result.movementLogs)) setMovementLogs(result.movementLogs);
      const targetTpLabel =
        result.targetSlot?.tahunPelajaran ||
        result.academicYearLock?.tahunPelajaran ||
        academicYearLock.tahunPelajaran;
      setToastMessage(
        `Impor selesai & dikunci ke Database Peserta Didik TP ${targetTpLabel}: ${result.addedCount} masuk, ${result.updatedCount} diperbarui (total ${result.students.length} siswa).`
      );
      return true;
    } catch {
      setToastMessage('Gagal mengimpor data siswa ke server repositori.');
      return false;
    }
  };

  const handleAddAgenda = async (entry: AgendaEntry) => {
    if (!sessionToken) return;
    try {
      const res = await fetch('/api/agenda', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(entry),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (res.ok) {
        const created = (await res.json()) as AgendaEntry;
        setAgendaEntries((prev) => [created, ...prev]);
        setToastMessage(`Agenda ${created.agendaNumber} berhasil dicatat.`);
      }
    } catch {
      setToastMessage('Gagal mencatat agenda surat.');
    }
  };

  const handleDeleteAgenda = async (id: string) => {
    if (!sessionToken) return;
    try {
      const res = await fetch(`/api/agenda/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (res.ok) {
        setAgendaEntries((prev) => prev.filter((item) => item.id !== id));
        setToastMessage('Entri agenda surat dihapus.');
      }
    } catch {
      setToastMessage('Gagal menghapus entri agenda.');
    }
  };

  const handleSaveKopSurat = async (nextConfig: KopSuratConfig): Promise<boolean> => {
    if (!sessionToken) {
      void requestPetugasAccess('cetak');
      return false;
    }
    try {
      const res = await fetch('/api/kop-surat', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(nextConfig),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir. Silakan verifikasi token kembali.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menyimpan konfigurasi Kop Surat.');
        return false;
      }
      const saved = (await res.json()) as KopSuratConfig;
      setKopSuratConfig(saved);
      setToastMessage('Konfigurasi Kop Surat sekolah berhasil disimpan.');
      return true;
    } catch {
      setToastMessage('Terjadi kesalahan koneksi saat menyimpan Kop Surat.');
      return false;
    }
  };

  const handleSaveReportingStatus = async (
    isOpen: boolean,
    closedMessage: string
  ): Promise<boolean> => {
    if (!sessionToken) {
      void requestPetugasAccess('beranda');
      return false;
    }
    try {
      const res = await fetch('/api/reporting-status', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ isOpen, closedMessage }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        setToastMessage('Gagal mengubah status buka/tutup pelaporan.');
        return false;
      }
      const updated = (await res.json()) as ReportingPortalConfig;
      setReportingPortal(updated);
      setToastMessage(
        updated.isOpen
          ? 'Sistem pelaporan & permohonan publik dibuka kembali.'
          : 'Sistem pelaporan & permohonan publik ditutup sementara.'
      );
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat memperbarui status pelaporan.');
      return false;
    }
  };

  const handleSaveTuStaff = async (nextConfig: Partial<TuStaffConfig>): Promise<boolean> => {
    if (!sessionToken) {
      void requestPetugasAccess('gtk');
      return false;
    }
    try {
      const res = await fetch('/api/tu-staff', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(nextConfig),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menyimpan pengaturan Petugas TU.');
        return false;
      }
      const updated = (await res.json()) as TuStaffConfig;
      setTuStaffConfig(updated);
      setToastMessage(
        updated.isEnabled
          ? `Petugas TU aktif ditetapkan ke ${updated.activeStaffName}.`
          : 'Penugasan Petugas TU dinonaktifkan.'
      );
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat menyimpan pengaturan Petugas TU.');
      return false;
    }
  };

  const handleSaveGtk = async (saved: DapodikGtk, isNew: boolean) => {
    if (!sessionToken) return;
    try {
      const url = isNew ? '/api/gtk' : `/api/gtk/${encodeURIComponent(saved.id)}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(saved),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (!res.ok) {
        setToastMessage('Gagal menyimpan data GTK Dapodik.');
        return;
      }
      const record = (await res.json()) as DapodikGtk;
      setGtkList((prev) =>
        isNew ? [record, ...prev] : prev.map((item) => (item.id === record.id ? record : item))
      );
      void refreshMovementLogs(sessionToken);
      if (!isNew && tuStaffConfig.activeGtkId === record.id) {
        const staffRes = await fetch('/api/tu-staff/settings', {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (staffRes.ok) {
          setTuStaffConfig((await staffRes.json()) as TuStaffConfig);
        }
      }
      setToastMessage(
        `Data GTK ${record.nama} disimpan & tercatat di pelacakan (${record.dukcapilStatus}).`
      );
    } catch {
      setToastMessage('Gagal terhubung ke server Database GTK.');
    }
  };

  const handleDeleteGtk = async (id: string) => {
    if (!sessionToken) return;
    try {
      const res = await fetch(`/api/gtk/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (res.ok) {
        setGtkList((prev) => prev.filter((item) => item.id !== id));
        void refreshMovementLogs(sessionToken);
        const staffRes = await fetch('/api/tu-staff/settings', {
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
        if (staffRes.ok) {
          setTuStaffConfig((await staffRes.json()) as TuStaffConfig);
        }
        setToastMessage('Data GTK dihapus & tercatat keluar di pelacakan data.');
      }
    } catch {
      setToastMessage('Gagal menghapus data GTK.');
    }
  };

  const handleImportGtk = async (
    imported: DapodikGtk[],
    mode: ImportMergeMode
  ): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch('/api/gtk/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ gtkList: imported, mode }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menyimpan impor data GTK ke database repositori.');
        return false;
      }
      const result = (await res.json()) as {
        gtkList: DapodikGtk[];
        addedCount: number;
        updatedCount: number;
        academicYearLock?: AcademicYearLockConfig;
        movementLogs?: DataMovementLogEntry[];
      };
      setGtkList(result.gtkList);
      if (result.academicYearLock) setAcademicYearLock(result.academicYearLock);
      if (Array.isArray(result.movementLogs)) setMovementLogs(result.movementLogs);
      setToastMessage(
        `Impor GTK selesai & dikunci ke Database GTK TP ${result.academicYearLock?.tahunPelajaran || academicYearLock.tahunPelajaran}: ${result.addedCount} masuk, ${result.updatedCount} diperbarui (total ${result.gtkList.length} GTK).`
      );
      return true;
    } catch {
      setToastMessage('Gagal mengimpor data GTK ke server repositori.');
      return false;
    }
  };

  const handleToggleDatabaseLock = async (
    domain: 'students' | 'gtk',
    locked: boolean
  ): Promise<void> => {
    if (!sessionToken) return;
    try {
      const payload = domain === 'students' ? { studentsLocked: locked } : { gtkLocked: locked };
      const res = await fetch('/api/academic-year-lock', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (!res.ok) {
        setToastMessage('Gagal memperbarui status penguncian database.');
        return;
      }
      const result = (await res.json()) as {
        academicYearLock: AcademicYearLockConfig;
        studentDatabaseSlots?: StudentDatabaseSlot[];
        students?: DapodikStudent[];
        gtkList?: DapodikGtk[];
      };
      setAcademicYearLock(result.academicYearLock);
      if (Array.isArray(result.studentDatabaseSlots)) {
        setStudentDatabaseSlots(result.studentDatabaseSlots);
      }
      if (Array.isArray(result.students)) setStudents(result.students);
      if (Array.isArray(result.gtkList)) setGtkList(result.gtkList);
      const label = domain === 'students' ? 'Database Peserta Didik' : 'Database GTK';
      setToastMessage(
        locked
          ? `${label} dikunci ke Tahun Pelajaran ${result.academicYearLock.tahunPelajaran}.`
          : `Kunci ${label} TP ${result.academicYearLock.tahunPelajaran} dibuka sementara.`
      );
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat mengubah status penguncian database.');
    }
  };

  const handleRenameStudentSlot = async (
    slotId: string,
    tahunPelajaran: string,
    databaseName: string
  ): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch(`/api/student-databases/${encodeURIComponent(slotId)}/rename`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ tahunPelajaran, databaseName }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal mengubah nama database tahun pelajaran.');
        return false;
      }
      const result = (await res.json()) as {
        slot: StudentDatabaseSlot;
        slots: StudentDatabaseSlot[];
        students: DapodikStudent[];
        academicYearLock: AcademicYearLockConfig;
      };
      setStudentDatabaseSlots(result.slots);
      setStudents(result.students);
      setAcademicYearLock(result.academicYearLock);
      setToastMessage(
        `Database siswa berhasil di-rename menjadi "${result.slot.databaseName}" (TP ${result.slot.tahunPelajaran}).`
      );
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat me-rename database tahun pelajaran.');
      return false;
    }
  };

  const handleToggleStudentSlotLock = async (slotId: string, locked: boolean): Promise<void> => {
    if (!sessionToken) return;
    try {
      const res = await fetch(`/api/student-databases/${encodeURIComponent(slotId)}/lock`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ locked }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal memperbarui penguncian database tahun pelajaran.');
        return;
      }
      const result = (await res.json()) as {
        slot: StudentDatabaseSlot;
        slots: StudentDatabaseSlot[];
        students: DapodikStudent[];
        academicYearLock: AcademicYearLockConfig;
      };
      setStudentDatabaseSlots(result.slots);
      setStudents(result.students);
      setAcademicYearLock(result.academicYearLock);
      setToastMessage(
        locked
          ? `Database "${result.slot.databaseName}" (TP ${result.slot.tahunPelajaran}) dikunci.`
          : `Kunci database "${result.slot.databaseName}" (TP ${result.slot.tahunPelajaran}) dibuka.`
      );
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat memperbarui penguncian tahun pelajaran.');
    }
  };

  const handleSaveAttendanceBatch = async (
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
  ): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch('/api/attendance/batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ date, rows }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menyimpan presensi Guru & Tendik.');
        return false;
      }
      const result = (await res.json()) as {
        savedCount: number;
        records: GtkAttendanceRecord[];
      };
      setAttendanceRecords(result.records);
      setToastMessage(
        `Presensi tanggal ${date} untuk ${result.savedCount} Guru & Tendik berhasil disimpan.`
      );
      return true;
    } catch {
      setToastMessage('Gagal terhubung ke server Presensi Guru & Tendik.');
      return false;
    }
  };

  const handleUploadAttendanceReport = async (payload: {
    title: string;
    periodMonth: string;
    category: AttendanceReportCategory;
    notes: string;
    fileName: string;
    mimeType: string;
    fileDataBase64: string;
  }): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch('/api/attendance-reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal mengunggah berkas pelaporan presensi.');
        return false;
      }
      const created = (await res.json()) as GtkAttendanceReportFile;
      setAttendanceReports((prev) => [created, ...prev]);
      setToastMessage(`Berkas pelaporan "${created.title}" berhasil diunggah.`);
      return true;
    } catch {
      setToastMessage('Gagal terhubung ke server arsip pelaporan presensi.');
      return false;
    }
  };

  const handleDownloadAttendanceReport = async (report: GtkAttendanceReportFile): Promise<void> => {
    if (!sessionToken) return;
    try {
      const res = await fetch(`/api/attendance-reports/${encodeURIComponent(report.id)}/download`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (!res.ok) {
        setToastMessage('Gagal mengunduh berkas pelaporan presensi.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = report.fileName || 'pelaporan-presensi.pdf';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setToastMessage('Terjadi gangguan saat mengunduh berkas pelaporan presensi.');
    }
  };

  const handleDeleteAttendanceReport = async (id: string): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch(`/api/attendance-reports/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        setToastMessage('Gagal menghapus berkas pelaporan presensi.');
        return false;
      }
      setAttendanceReports((prev) => prev.filter((item) => item.id !== id));
      setToastMessage('Berkas pelaporan presensi dihapus dari arsip.');
      return true;
    } catch {
      setToastMessage('Terjadi gangguan saat menghapus berkas pelaporan presensi.');
      return false;
    }
  };

  const handleBatchPadanDispendukcapil = async () => {
    if (!sessionToken) return;
    try {
      const res = await fetch('/api/gtk/padan-dispendukcapil', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (res.ok) {
        const result = (await res.json()) as {
          gtkList: DapodikGtk[];
          padanCount: number;
          residuCount: number;
          invalidCount: number;
        };
        setGtkList(result.gtkList);
        setToastMessage(
          `Padan NIK Dispendukcapil selesai: ${result.padanCount} Padan, ${result.residuCount} Residu, ${result.invalidCount} Tidak Padan NIK.`
        );
      }
    } catch {
      setToastMessage('Gagal menjalankan verifikasi padan Dispendukcapil.');
    }
  };

  const handleSaveRombel = async (saved: DapodikRombel, isNew: boolean) => {
    if (!sessionToken) return;
    try {
      const url = isNew ? '/api/rombel' : `/api/rombel/${encodeURIComponent(saved.id)}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(saved),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (!res.ok) {
        setToastMessage('Gagal menyimpan pengaturan rombel.');
        return;
      }
      const record = (await res.json()) as DapodikRombel;
      setRombels((prev) =>
        isNew ? [...prev, record] : prev.map((item) => (item.id === record.id ? record : item))
      );
      setToastMessage(
        `Setting rombel ${record.namaRombel} (Wali: ${record.waliKelasNama}) disimpan.`
      );
    } catch {
      setToastMessage('Gagal terhubung ke server Rombel.');
    }
  };

  const handleDeleteRombel = async (id: string) => {
    if (!sessionToken) return;
    try {
      const res = await fetch(`/api/rombel/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return;
      }
      if (res.ok) {
        setRombels((prev) => prev.filter((item) => item.id !== id));
        setToastMessage('Data rombel dihapus.');
      }
    } catch {
      setToastMessage('Gagal menghapus data rombel.');
    }
  };

  const handleImportRombels = async (
    imported: DapodikRombel[],
    mode: ImportMergeMode
  ): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch('/api/rombel/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ rombels: imported, mode }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menyimpan impor rombel ke database repositori.');
        return false;
      }
      const result = (await res.json()) as {
        rombels: DapodikRombel[];
        addedCount: number;
        updatedCount: number;
      };
      setRombels(result.rombels);
      setToastMessage(
        `Impor rombel selesai & tersimpan di repositori Rombel: ${result.addedCount} baru, ${result.updatedCount} diperbarui.`
      );
      return true;
    } catch {
      setToastMessage('Gagal mengimpor data rombel ke server repositori.');
      return false;
    }
  };

  const handleRefreshRepositoryStatuses = async () => {
    if (!sessionToken) return;
    await loadProtectedData(sessionToken);
    setToastMessage('Status 9 repositori database berhasil disegarkan.');
  };

  const handleExportBackupBundle = async (
    scope: BackupScopeKey,
    recordTimestamp = true
  ): Promise<BackupBundlePayload | null> => {
    if (!sessionToken) {
      void requestPetugasAccess('backup');
      return null;
    }
    try {
      const qs = new URLSearchParams({
        scope,
        ...(recordTimestamp ? { recordTimestamp: '1' } : {}),
      });
      const res = await fetch(`/api/backup/export?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return null;
      }
      if (!res.ok) {
        setToastMessage('Gagal mengekspor bundel backup dari server.');
        return null;
      }
      const bundle = (await res.json()) as BackupBundlePayload;
      if (recordTimestamp) {
        setBackupSettings((prev) => ({
          ...prev,
          lastBackupAt: bundle.exportedAt,
          lastBackupBy: bundle.exportedBy,
        }));
      }
      return bundle;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat mengambil data backup.');
      return null;
    }
  };

  const handleRestoreBackupBundle = async (
    bundle: unknown,
    selectedRepos: BackupRepositoryKey[],
    mode: 'replace' | 'merge'
  ): Promise<{ ok: boolean; message?: string }> => {
    if (!sessionToken) {
      void requestPetugasAccess('backup');
      return { ok: false, message: 'Sesi Petugas TU belum aktif.' };
    }
    try {
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ bundle, selectedRepos, mode }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return { ok: false, message: 'Sesi Petugas TU berakhir.' };
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        return {
          ok: false,
          message: errBody?.error || 'Gagal memulihkan database dari file backup.',
        };
      }
      const result = (await res.json()) as {
        summary: { restoredKeys: BackupRepositoryKey[] };
        repositories: RepositoryStatusItem[];
        data: {
          requests: ServiceRequest[];
          agenda: AgendaEntry[];
          students: DapodikStudent[];
          gtkList: DapodikGtk[];
          rombels: DapodikRombel[];
          movementLogs?: DataMovementLogEntry[];
          attendanceRecords?: GtkAttendanceRecord[];
          attendanceReports?: GtkAttendanceReportFile[];
          kopSurat: KopSuratConfig;
          reportingPortal: ReportingPortalConfig;
          tuStaff: TuStaffConfig;
          backupSettings: BackupSettingsConfig;
          academicYearLock?: AcademicYearLockConfig;
          studentDatabaseSlots?: StudentDatabaseSlot[];
        };
      };
      setRequests(result.data.requests);
      setAgendaEntries(result.data.agenda);
      setStudents(result.data.students);
      setGtkList(result.data.gtkList);
      setRombels(result.data.rombels);
      if (Array.isArray(result.data.movementLogs)) setMovementLogs(result.data.movementLogs);
      if (Array.isArray(result.data.attendanceRecords)) {
        setAttendanceRecords(result.data.attendanceRecords);
      }
      if (Array.isArray(result.data.attendanceReports)) {
        setAttendanceReports(result.data.attendanceReports);
      }
      setKopSuratConfig(result.data.kopSurat);
      setReportingPortal(result.data.reportingPortal);
      setTuStaffConfig(result.data.tuStaff);
      setBackupSettings(result.data.backupSettings);
      if (result.data.academicYearLock) setAcademicYearLock(result.data.academicYearLock);
      if (Array.isArray(result.data.studentDatabaseSlots) && result.data.studentDatabaseSlots.length > 0) {
        setStudentDatabaseSlots(result.data.studentDatabaseSlots);
      }
      setRepositoryStatuses(result.repositories);
      const msg = `Restore selesai (${result.summary.restoredKeys.length} repositori berhasil dipulihkan).`;
      setToastMessage(msg);
      return { ok: true, message: msg };
    } catch {
      return {
        ok: false,
        message: 'Terjadi gangguan koneksi saat mengirim data restore ke server.',
      };
    }
  };

  const handleSaveBackupSettings = async (
    next: Partial<BackupSettingsConfig>
  ): Promise<boolean> => {
    if (!sessionToken) {
      void requestPetugasAccess('backup');
      return false;
    }
    try {
      const res = await fetch('/api/backup/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(next),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menyimpan pengaturan email backup.');
        return false;
      }
      const saved = (await res.json()) as BackupSettingsConfig;
      setBackupSettings(saved);
      setToastMessage(`Email tujuan backup (${saved.targetEmail}) berhasil disimpan.`);
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat menyimpan pengaturan email backup.');
      return false;
    }
  };

  const handleMarkBackupEmailed = async (recipient: string): Promise<void> => {
    if (!sessionToken) return;
    try {
      const res = await fetch('/api/backup/mark-emailed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ recipient }),
      });
      if (res.ok) {
        const saved = (await res.json()) as BackupSettingsConfig;
        setBackupSettings(saved);
        setToastMessage(`Backup berhasil dikirim & disimpan ke email ${recipient}.`);
      }
    } catch {
      // Non-fatal metadata update
    }
  };

  const openDeduplicateModal = (target: DeduplicateTarget, allowSwitch = false) => {
    if (!sessionToken) {
      void requestPetugasAccess(activeTab);
      return;
    }
    setDedupAllowSwitch(allowSwitch);
    setDedupModalTarget(target);
  };

  const handleDeduplicateRecords = async (
    target: DeduplicateTarget,
    deleteIds: string[]
  ): Promise<boolean> => {
    if (!sessionToken) return false;
    try {
      const res = await fetch('/api/deduplicate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ target, deleteIds }),
      });
      if (res.status === 401) {
        handleLockToPemohon('Sesi Petugas TU berakhir.');
        return false;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        setToastMessage(errBody?.error || 'Gagal menghapus data duplikat.');
        return false;
      }
      const result = (await res.json()) as {
        target: DeduplicateTarget;
        deletedCount: number;
        remainingCount: number;
        items: unknown[];
        tuStaff?: TuStaffConfig;
        movementLogs?: DataMovementLogEntry[];
      };

      if (result.target === 'students') {
        setStudents(result.items as DapodikStudent[]);
      } else if (result.target === 'gtk') {
        setGtkList(result.items as DapodikGtk[]);
        if (result.tuStaff) setTuStaffConfig(result.tuStaff);
      } else if (result.target === 'rombels') {
        setRombels(result.items as DapodikRombel[]);
      } else if (result.target === 'requests') {
        setRequests(result.items as ServiceRequest[]);
      } else if (result.target === 'agenda') {
        setAgendaEntries(result.items as AgendaEntry[]);
      }
      if (Array.isArray(result.movementLogs)) {
        setMovementLogs(result.movementLogs);
      }

      setToastMessage(
        `${result.deletedCount} data duplikat berhasil dihapus dari repositori (tersisa ${result.remainingCount} data).`
      );
      return true;
    } catch {
      setToastMessage('Terjadi gangguan koneksi saat menghapus data duplikat.');
      return false;
    }
  };

  const targetLabelMap: Record<WorkspaceTab, string> = {
    beranda: 'Beranda Loket',
    ajukan: 'Ajukan Permohonan',
    antrean: 'Kelola Antrean',
    dapodik: 'Database Siswa Dapodik',
    gtk: 'Database GTK Dapodik',
    presensi: 'Presensi Guru & Tendik',
    rombel: 'Setting Rombel & Wali Kelas',
    agenda: 'Buku Agenda Surat TU',
    cetak: 'Cetak Dokumen Resmi',
    backup: 'Backup, Restore, Import/Export & Email',
  };

  return (
    <div className="print-shell flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        userMode={userMode}
        onRequestPetugasAccess={(tab) => void requestPetugasAccess(tab)}
        onLogoutPetugas={() => void handleLogoutPetugas()}
        onOpenChangeToken={() => {
          setTokenModalMode('change');
          setPendingTargetTab(null);
          setTokenModalOpen(true);
        }}
        onOpenReportingControl={() => setReportingModalOpen(true)}
        onOpenTuStaffSettings={() => setTuStaffModalOpen(true)}
        tuStaff={tuStaffConfig}
        reportingPortal={reportingPortal}
        canChangeToken={!authStatus.hasEnvToken}
        pendingCount={pendingCount}
        studentCount={students.length}
        gtkCount={gtkList.length}
        rombelCount={rombels.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <HeaderBar
          activeTab={activeTab}
          userMode={userMode}
          reportingOpen={reportingPortal.isOpen}
          tuStaff={tuStaffConfig}
          gtkList={gtkList}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickCreate={() => {
            setPrefillStudent(null);
            setPrefillGtk(null);
            setActiveTab('ajukan');
          }}
          onRequestPetugasAccess={() => void requestPetugasAccess()}
          onOpenReportingControl={() => setReportingModalOpen(true)}
          onQuickSwitchTuStaff={handleSaveTuStaff}
          onOpenTuStaffSettings={() => setTuStaffModalOpen(true)}
        />

        {toastMessage && (
          <div className="no-print mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{toastMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                aria-label="Tutup notifikasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main className="print-main mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeTab === 'beranda' && (
            <OverviewView
              requests={requests}
              userMode={userMode}
              reportingPortal={reportingPortal}
              onStartRequest={handleStartRequest}
              onSelectRequest={(req) => setInspectedRequestId(req.id)}
              onNavigateQueue={(initialQuery) => {
                setQueueSearchInitial(initialQuery ?? '');
                setActiveTab('antrean');
              }}
              onTrackExact={handleTrackExact}
              onOpenReportingControl={() => setReportingModalOpen(true)}
            />
          )}

          {activeTab === 'ajukan' && (
            <SubmitRequestView
              initialServiceId={selectedServiceId}
              existingCount={requests.length}
              userMode={userMode}
              reportingPortal={reportingPortal}
              students={students}
              gtkList={gtkList}
              prefillStudent={prefillStudent}
              prefillGtk={prefillGtk}
              onSubmitNewRequest={handleSubmitNewRequest}
              onNavigateQueue={() => setActiveTab('antrean')}
            />
          )}

          {activeTab === 'antrean' && (
            <QueueTrackingView
              requests={requests}
              userMode={userMode}
              initialSearch={queueSearchInitial}
              onSelectRequest={(req) => {
                setDrawerInitialEdit(false);
                setInspectedRequestId(req.id);
              }}
              onEditRequestOpen={(req) => {
                setDrawerInitialEdit(true);
                setInspectedRequestId(req.id);
              }}
              onDeleteRequest={handleDeleteRequest}
              onNavigateCreate={() => setActiveTab('ajukan')}
              onTrackExact={handleTrackExact}
              onRefresh={refreshCurrentRequests}
              onOpenDeduplicate={
                userMode === 'petugas' ? () => openDeduplicateModal('requests', false) : undefined
              }
            />
          )}

          {activeTab === 'dapodik' &&
            (userMode === 'petugas' && sessionToken ? (
              <DapodikDatabaseView
                students={students}
                rombels={rombels}
                userMode={userMode}
                academicYearLock={academicYearLock}
                studentDatabaseSlots={studentDatabaseSlots}
                selectedSlotId={selectedStudentSlotId}
                onSelectSlot={setSelectedStudentSlotId}
                onRenameSlot={handleRenameStudentSlot}
                onToggleSlotLock={handleToggleStudentSlotLock}
                movementLogs={movementLogs}
                onToggleDatabaseLock={(locked) => handleToggleDatabaseLock('students', locked)}
                onSaveStudent={handleSaveStudent}
                onDeleteStudent={handleDeleteStudent}
                onImportStudents={handleImportStudents}
                onCreateLetterFromStudent={handleCreateLetterFromStudent}
                onOpenDeduplicate={() => openDeduplicateModal('students', false)}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  Database Siswa Dapodik Terproteksi Token
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  Data NIK, No. KK, dan riwayat peserta didik hanya dapat diakses oleh Petugas Tata Usaha yang terverifikasi token.
                </p>
                <button
                  type="button"
                  onClick={() => void requestPetugasAccess('dapodik')}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masukkan Token Petugas TU</span>
                </button>
              </div>
            ))}

          {activeTab === 'gtk' &&
            (userMode === 'petugas' && sessionToken ? (
              <GtkDatabaseView
                gtkList={gtkList}
                academicYearLock={academicYearLock}
                movementLogs={movementLogs}
                onToggleDatabaseLock={(locked) => handleToggleDatabaseLock('gtk', locked)}
                onSaveGtk={handleSaveGtk}
                onDeleteGtk={handleDeleteGtk}
                onImportGtk={handleImportGtk}
                onBatchPadanDispendukcapil={handleBatchPadanDispendukcapil}
                onCreateLetterFromGtk={handleCreateLetterFromGtk}
                onOpenTuStaffSettings={() => setTuStaffModalOpen(true)}
                onOpenDeduplicate={() => openDeduplicateModal('gtk', false)}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  Database GTK Dapodik Terproteksi Token
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  Data kepegawaian, NIK, No. KK, dan padan Dispendukcapil GTK hanya dapat diakses oleh Petugas Tata Usaha.
                </p>
                <button
                  type="button"
                  onClick={() => void requestPetugasAccess('gtk')}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masukkan Token Petugas TU</span>
                </button>
              </div>
            ))}

          {activeTab === 'presensi' &&
            (userMode === 'petugas' && sessionToken ? (
              <GtkAttendanceView
                gtkList={gtkList}
                attendanceRecords={attendanceRecords}
                attendanceReports={attendanceReports}
                kopSurat={kopSuratConfig}
                tuStaff={tuStaffConfig}
                onSaveAttendanceBatch={handleSaveAttendanceBatch}
                onUploadReport={handleUploadAttendanceReport}
                onDownloadReport={handleDownloadAttendanceReport}
                onDeleteReport={handleDeleteAttendanceReport}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  Presensi Guru &amp; Tendik Terproteksi Token
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  Pencatatan kehadiran harian, cetak laporan resmi presensi, serta unggah/unduh berkas pelaporan hanya dapat diakses oleh Petugas Tata Usaha.
                </p>
                <button
                  type="button"
                  onClick={() => void requestPetugasAccess('presensi')}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masukkan Token Petugas TU</span>
                </button>
              </div>
            ))}

          {activeTab === 'rombel' &&
            (userMode === 'petugas' && sessionToken ? (
              <RombelWaliKelasView
                rombels={rombels}
                gtkList={gtkList}
                students={students}
                userMode={userMode}
                onSaveRombel={handleSaveRombel}
                onDeleteRombel={handleDeleteRombel}
                onImportRombels={handleImportRombels}
                onSaveStudent={handleSaveStudent}
                onDeleteStudent={handleDeleteStudent}
                onCreateLetterFromStudent={handleCreateLetterFromStudent}
                onOpenDeduplicate={() => openDeduplicateModal('rombels', false)}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  Setting Rombel & Wali Kelas Terproteksi Token
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  Pengaturan rombongan belajar, ruang kelas, dan penugasan Wali Kelas hanya dapat diakses oleh Petugas Tata Usaha.
                </p>
                <button
                  type="button"
                  onClick={() => void requestPetugasAccess('rombel')}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masukkan Token Petugas TU</span>
                </button>
              </div>
            ))}

          {activeTab === 'agenda' &&
            (userMode === 'petugas' && sessionToken ? (
              <AgendaSuratView
                entries={agendaEntries}
                userMode={userMode}
                onAddEntry={handleAddAgenda}
                onDeleteEntry={handleDeleteAgenda}
                onOpenReportPrint={() => {
                  setPrintDocMode('laporan');
                  setActiveTab('cetak');
                }}
                onOpenDeduplicate={() => openDeduplicateModal('agenda', false)}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  Buku Agenda Surat TU Terproteksi Token
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  Arsip surat masuk dan surat keluar resmi hanya dapat dibuka oleh Petugas Tata Usaha.
                </p>
                <button
                  type="button"
                  onClick={() => void requestPetugasAccess('agenda')}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masukkan Token Petugas TU</span>
                </button>
              </div>
            ))}

          {activeTab === 'cetak' && (
            <DocumentPrintView
              requests={requests}
              agendaEntries={agendaEntries}
              userMode={userMode}
              kopSurat={kopSuratConfig}
              tuStaff={tuStaffConfig}
              onSaveKopSurat={handleSaveKopSurat}
              selectedRequestId={printTargetId}
              initialDocMode={printDocMode}
            />
          )}

          {activeTab === 'backup' &&
            (userMode === 'petugas' && sessionToken ? (
              <BackupRestoreView
                sessionToken={sessionToken}
                requests={requests}
                agendaEntries={agendaEntries}
                students={students}
                gtkList={gtkList}
                rombels={rombels}
                movementLogs={movementLogs}
                attendanceRecords={attendanceRecords}
                attendanceReports={attendanceReports}
                academicYearLock={academicYearLock}
                backupSettings={backupSettings}
                repositoryStatuses={repositoryStatuses}
                onRefreshStatuses={handleRefreshRepositoryStatuses}
                onExportBundle={handleExportBackupBundle}
                onRestoreBundle={handleRestoreBackupBundle}
                onSaveBackupSettings={handleSaveBackupSettings}
                onMarkBackupEmailed={handleMarkBackupEmailed}
                onImportStudents={handleImportStudents}
                onImportGtk={handleImportGtk}
                onImportRombels={handleImportRombels}
                onOpenDeduplicate={() => openDeduplicateModal('students', true)}
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  Backup, Restore & Email Terproteksi Token
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                  Menu pencadangan, pemulihan database, impor/ekspor terpadu, dan pengiriman backup email hanya dapat dibuka oleh Petugas Tata Usaha.
                </p>
                <button
                  type="button"
                  onClick={() => void requestPetugasAccess('backup')}
                  className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masukkan Token Petugas TU</span>
                </button>
              </div>
            ))}
        </main>

        <footer className="no-print border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <span>
              SIP TU {SCHOOL_INFO.shortName} · {SCHOOL_INFO.address}
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <a
                href={SCHOOL_INFO.publicPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-blue-700 hover:underline"
              >
                {SCHOOL_INFO.publicPortalUrl}
              </a>
              <span aria-hidden="true">·</span>
              <span>
                Telp. {SCHOOL_INFO.phone} · {SCHOOL_INFO.email}
              </span>
            </div>
          </div>
        </footer>
      </div>

      <RequestDetailDrawer
        request={inspectedRequest}
        userMode={userMode}
        activeStaffName={
          tuStaffConfig.isEnabled ? tuStaffConfig.activeStaffName : 'Petugas TU (Nonaktif)'
        }
        gtkList={gtkList}
        totalLettersCount={agendaEntries.filter((e) => e.type === 'Surat Keluar').length}
        initialEditMode={drawerInitialEdit}
        onClose={() => {
          setInspectedRequestId(null);
          setDrawerInitialEdit(false);
        }}
        onUpdateStatus={handleUpdateStatus}
        onEditRequest={handleEditRequest}
        onDeleteRequest={handleDeleteRequest}
        onOpenPrintForRequest={handleOpenPrintForRequest}
      />

      <PetugasTokenGateModal
        open={tokenModalOpen}
        mode={tokenModalMode}
        targetLabel={pendingTargetTab ? targetLabelMap[pendingTargetTab] : undefined}
        sessionToken={sessionToken}
        onClose={() => {
          setTokenModalOpen(false);
          setPendingTargetTab(null);
        }}
        onAuthenticated={(token, staffName) => void handleAuthenticated(token, staffName)}
        onTokenChanged={() => {
          setTokenModalOpen(false);
          setToastMessage('Token masuk Petugas TU berhasil diperbarui.');
        }}
      />

      <ReportingControlModal
        open={reportingModalOpen}
        config={reportingPortal}
        onClose={() => setReportingModalOpen(false)}
        onSave={handleSaveReportingStatus}
      />

      <TuStaffSettingsModal
        open={tuStaffModalOpen}
        config={tuStaffConfig}
        gtkList={gtkList}
        onClose={() => setTuStaffModalOpen(false)}
        onSave={handleSaveTuStaff}
        onOpenGtkDatabase={() => setActiveTab('gtk')}
      />

      <DeduplicateModal
        open={dedupModalTarget !== null}
        initialTarget={dedupModalTarget ?? 'students'}
        allowSwitchTarget={dedupAllowSwitch}
        students={students}
        gtkList={gtkList}
        rombels={rombels}
        requests={requests}
        agendaEntries={agendaEntries}
        onClose={() => setDedupModalTarget(null)}
        onConfirmDelete={handleDeduplicateRecords}
      />
    </div>
  );
}

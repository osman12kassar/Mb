import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Users,
  Wallet,
  Settings,
  Lock,
  Undo2,
  X,
  BellRing,
  MessageCircle,
  ExternalLink,
  LogOut,
} from 'lucide-react';
import type {
  AppLockConfig,
  Appointment,
  Currency,
  SalonAccountUser,
  SalonSettings,
  SalonStoreState,
  SalonTab,
  ServiceType,
  ToastNotice,
} from './types';
import { DEFAULT_APP_PIN, SERVICE_LABELS } from './defaults';
import {
  addMinutesToTime,
  formatTime12h,
  generateId,
  getOutsideWhatsAppUrl,
  getReminderWhatsAppUrl,
  getTodayDateStr,
  normalizePhoneKey,
  timeToMinutes,
} from './utils/format';
import {
  copyTextToClipboard,
  playReminderChime,
  sendSystemNotification,
  triggerDeviceVibration,
} from './utils/alerts';
import { generateSaltHex, hashLockSecret } from './utils/security';
import { loadSalonState, saveSalonState } from './utils/storage';
import {
  loadStateFromIDB,
  requestPersistentStorage,
  saveStateToIDB,
} from './utils/idb';
import {
  buildSlotDocId,
  createBookingAtomic,
  deleteAppointmentInFirestore,
  subscribeSalonAppointments,
  updateAppointmentInFirestore,
  updateAppointmentStatusPaymentInFirestore,
} from './utils/firestoreBookings';
import { logoutSalonAccount, syncSalonData } from './utils/api';
import {
  consumeActivationLinkFromUrl,
  isAdminRoutePath,
  isDeviceActivated,
} from './utils/activation';
import { MBLogo } from './components/MBLogo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AppLockScreen } from './components/AppLockScreen';
import { AuthSheet } from './components/AuthSheet';
import { WhatsAppCallButton } from './components/WhatsAppCallButton';
import { ActivationLockScreen } from './components/ActivationLockScreen';
import { AdminPanelView } from './views/AdminPanelView';
import { AppointmentsView } from './views/AppointmentsView';
import { CustomersView } from './views/CustomersView';
import { AccountsView } from './views/AccountsView';
import { SettingsView } from './views/SettingsView';
import { CustomerBookingView } from './views/CustomerBookingView';

function isBookingRouteQuery(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('book') === 'true';
}

const NAV_ITEMS: { id: SalonTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'appointments', label: 'المواعيد', Icon: CalendarDays },
  { id: 'customers', label: 'الزبائن', Icon: Users },
  { id: 'accounts', label: 'الحسابات', Icon: Wallet },
  { id: 'settings', label: 'الإعدادات', Icon: Settings },
];

export default function App() {
  const [state, setState] = useState<SalonStoreState>(() => loadSalonState());
  const [ready, setReady] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [activeTab, setActiveTab] = useState<SalonTab>('appointments');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateStr());
  const [prefillCustomer, setPrefillCustomer] = useState<{ name: string; phone: string } | null>(
    null
  );

  // Auth session strictly in memory (never stored in localStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<SalonAccountUser | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Toast with optional Undo
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Presence WhatsApp status helper banner ('inside' | 'outside' | null)
  const [statusBanner, setStatusBanner] = useState<'inside' | 'outside' | null>(null);

  // Active appointment audio/visual alert banner
  const [activeAlert, setActiveAlert] = useState<Appointment | null>(null);
  const [activeAlertMinutesBefore, setActiveAlertMinutesBefore] = useState<number>(0);
  const alertedKeysRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((notice: ToastNotice) => {
    setToast(notice);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, notice.onUndo ? 5500 : 3200);
  }, []);

  // Commercial activation, secret /admin route, and public ?book=true customer booking route
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminRoutePath());
  const [isBookingRoute, setIsBookingRoute] = useState<boolean>(() => isBookingRouteQuery());
  const [isActivated, setIsActivated] = useState<boolean>(() => isDeviceActivated());
  const [activationError, setActivationError] = useState<{
    message: string;
    type: 'burned' | 'invalid';
  } | null>(null);

  const openAdminPanel = useCallback(() => {
    setIsAdminRoute(true);
    try {
      if (!isAdminRoutePath()) {
        window.history.pushState({}, '', '/admin');
      }
    } catch {
      // ignore
    }
  }, []);

  const exitAdminPanel = useCallback(() => {
    setIsAdminRoute(false);
    setIsActivated(isDeviceActivated());
    try {
      if (isAdminRoutePath()) {
        window.history.pushState({}, '', '/');
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(isAdminRoutePath());
      setIsBookingRoute(isBookingRouteQuery());
      setIsActivated(isDeviceActivated());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate from IndexedDB, check single-use ?activate= link & ensure default PIN (1234) is hashed
  useEffect(() => {
    let cancelled = false;
    (async () => {
      requestPersistentStorage();

      // Consume ?activate=CODE&user=NAME immediately if present
      const linkResult = await consumeActivationLinkFromUrl();
      if (!cancelled) {
        if (linkResult.status === 'activated') {
          setIsActivated(true);
          setActivationError(null);
        } else if (linkResult.status === 'burned' || linkResult.status === 'invalid') {
          setActivationError({
            message: linkResult.message || 'عذراً، رابط التفعيل غير صالح أو مُستخدم مسبقاً.',
            type: linkResult.status,
          });
          setIsActivated(isDeviceActivated());
        } else {
          setIsActivated(isDeviceActivated());
        }
      }

      let current = loadSalonState();
      const idbState = await loadStateFromIDB();
      if (idbState && idbState.updatedAt > current.updatedAt) {
        current = idbState;
      }

      if (linkResult.status === 'activated' && linkResult.record?.userName) {
        current = {
          ...current,
          settings: {
            ...current.settings,
            ownerName: linkResult.record.userName,
          },
          updatedAt: new Date().toISOString(),
        };
      }

      if (!current.settings.appLock.pinHash || !current.settings.appLock.pinSalt) {
        const salt = generateSaltHex();
        const hash = await hashLockSecret(DEFAULT_APP_PIN, salt);
        current = {
          ...current,
          settings: {
            ...current.settings,
            appLock: {
              enabled: current.settings.appLock.enabled ?? true,
              pinSalt: salt,
              pinHash: hash,
            },
          },
          updatedAt: new Date().toISOString(),
        };
      }

      if (cancelled) return;
      saveSalonState(current);
      saveStateToIDB(current);
      setState(current);
      setIsUnlocked(!current.settings.appLock.enabled);
      setReady(true);

      if (linkResult.status === 'activated' && linkResult.record?.userName) {
        showToast({
          message: `تم تفعيل التطبيق بنجاح باسم: ${linkResult.record.userName}`,
          tone: 'green',
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // Persist every change to localStorage & IndexedDB
  useEffect(() => {
    if (!ready) return;
    saveSalonState(state);
    saveStateToIDB(state);
  }, [state, ready]);

  // Live Firestore sync for appointments (owner dashboard receives ?book=true bookings instantly)
  useEffect(() => {
    if (!ready || isBookingRoute || isAdminRoute || !isActivated) return;
    const unsubscribe = subscribeSalonAppointments((remoteAppointments) => {
      if (remoteAppointments.length === 0) return;
      setState((prev) => {
        const mergedById = new Map<string, Appointment>();
        for (const localAppt of prev.appointments) {
          mergedById.set(localAppt.id, localAppt);
        }
        let changed = false;
        const nextCustomers = [...prev.customers];

        for (const remote of remoteAppointments) {
          const existing = mergedById.get(remote.id);
          if (
            !existing ||
            existing.status !== remote.status ||
            existing.date !== remote.date ||
            existing.time !== remote.time ||
            existing.customerName !== remote.customerName ||
            existing.phone !== remote.phone ||
            existing.service !== remote.service ||
            existing.paidAmount !== remote.paidAmount ||
            existing.paidCurrency !== remote.paidCurrency ||
            (existing.notes || '') !== (remote.notes || '')
          ) {
            mergedById.set(remote.id, {
              ...existing,
              ...remote,
              paidAmount: remote.paidAmount ?? existing?.paidAmount,
              paidCurrency: remote.paidCurrency ?? existing?.paidCurrency,
              completedAt: existing?.completedAt,
            });
            changed = true;
          }

          if (!existing) {
            const phoneKey = normalizePhoneKey(remote.phone);
            const nameKey = remote.customerName.trim().toLowerCase();
            const foundCustIdx = nextCustomers.findIndex(
              (c) =>
                (phoneKey && normalizePhoneKey(c.phone) === phoneKey) ||
                c.name.trim().toLowerCase() === nameKey
            );
            if (foundCustIdx < 0) {
              nextCustomers.unshift({
                id: generateId(),
                name: remote.customerName,
                phone: remote.phone,
                lastVisit: remote.date,
                createdAt: remote.createdAt,
              });
            }
          }
        }

        if (!changed) return prev;
        return {
          ...prev,
          appointments: Array.from(mergedById.values()),
          customers: nextCustomers,
          updatedAt: new Date().toISOString(),
        };
      });
    });
    return () => unsubscribe();
  }, [ready, isBookingRoute, isAdminRoute, isActivated]);

  // 30-second appointment reminder watcher (Audio + Vibration + Web Notification + Gold Top Banner)
  useEffect(() => {
    if (!ready || isBookingRoute || !isActivated || isAdminRoute || !isUnlocked || !state.settings.hasEnteredBefore) return;

    const checkReminders = () => {
      const todayStr = getTodayDateStr();
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const offset = state.settings.reminderOffsetMinutes ?? 10;

      const due = state.appointments
        .filter((a) => a.status === 'pending' && a.date === todayStr)
        .sort((a, b) => a.time.localeCompare(b.time))
        .find((a) => {
          const apptMin = timeToMinutes(a.time);
          if (apptMin < 0) return false;
          const triggerMin = apptMin - offset;
          if (nowMinutes < triggerMin || nowMinutes > apptMin + 15) return false;
          const key = `${a.id}_${a.date}_${a.time}_${offset}`;
          return !alertedKeysRef.current.has(key);
        });

      if (!due) return;
      const apptMin = timeToMinutes(due.time);
      const minutesBefore = Math.max(0, apptMin - nowMinutes);
      const key = `${due.id}_${due.date}_${due.time}_${offset}`;
      alertedKeysRef.current.add(key);

      setActiveAlert(due);
      setActiveAlertMinutesBefore(minutesBefore);
      if (state.settings.soundAlertEnabled) {
        playReminderChime(state.settings.selectedTone);
      }
      triggerDeviceVibration();
      const notifTitle =
        minutesBefore > 0
          ? `تذكير: موعد قادم بعد ${minutesBefore} دقيقة — MB Barber`
          : 'حان وقت الموعد الآن! — MB Barber';
      sendSystemNotification(
        notifTitle,
        `${due.customerName} • ${SERVICE_LABELS[due.service]} • ${formatTime12h(due.time)}`
      );
    };

    checkReminders();
    const intervalId = window.setInterval(checkReminders, 30_000);
    return () => window.clearInterval(intervalId);
  }, [
    ready,
    isBookingRoute,
    isActivated,
    isAdminRoute,
    isUnlocked,
    state.settings.hasEnteredBefore,
    state.settings.soundAlertEnabled,
    state.settings.reminderOffsetMinutes,
    state.settings.selectedTone,
    state.appointments,
  ]);

  const updateState = useCallback(
    (updater: (prev: SalonStoreState) => SalonStoreState) => {
      setState((prev) => {
        const next = updater(prev);
        return { ...next, updatedAt: new Date().toISOString() };
      });
    },
    []
  );

  // Presence toggle handler + WhatsApp status helper & auto-copy
  const handleTogglePresence = async () => {
    const nextPresence = state.settings.presence === 'inside' ? 'outside' : 'inside';
    updateState((prev) => ({
      ...prev,
      settings: { ...prev.settings, presence: nextPresence },
    }));
    setStatusBanner(nextPresence);

    if (nextPresence === 'outside') {
      const copied = await copyTextToClipboard(state.settings.outsideStatusText);
      showToast({
        message: copied
          ? 'تم التبديل إلى خارج المحل ونسخ نص الحالة للحافظة تلقائياً'
          : 'تم التبديل إلى خارج المحل وتحديث رسالة الواتساب',
        tone: 'amber',
      });
    } else {
      showToast({
        message: 'تم التبديل إلى: داخل المحل',
        tone: 'green',
      });
    }
  };

  // Add appointment + smart save/update customer DB
  const handleAddAppointment = useCallback(
    (data: {
      customerName: string;
      phone: string;
      date: string;
      time: string;
      service: ServiceType;
      notes?: string;
    }) => {
      const nowIso = new Date().toISOString();
      const apptId = buildSlotDocId(data.date, data.time);
      const appt: Appointment = {
        id: apptId,
        customerName: data.customerName.trim(),
        phone: data.phone.trim(),
        date: data.date,
        time: data.time,
        service: data.service,
        status: 'pending',
        notes: data.notes?.trim() || '',
        createdAt: nowIso,
      };

      updateState((prev) => {
        const phoneKey = normalizePhoneKey(appt.phone);
        const nameKey = appt.customerName.toLowerCase();
        const existingIdx = prev.customers.findIndex(
          (c) =>
            (phoneKey && normalizePhoneKey(c.phone) === phoneKey) ||
            c.name.trim().toLowerCase() === nameKey
        );
        const nextCustomers = [...prev.customers];
        if (existingIdx >= 0) {
          nextCustomers[existingIdx] = {
            ...nextCustomers[existingIdx],
            name: appt.customerName,
            phone: appt.phone || nextCustomers[existingIdx].phone,
            lastVisit: appt.date,
          };
        } else {
          nextCustomers.unshift({
            id: generateId(),
            name: appt.customerName,
            phone: appt.phone,
            lastVisit: appt.date,
            createdAt: nowIso,
          });
        }
        return {
          ...prev,
          appointments: [...prev.appointments, appt],
          customers: nextCustomers,
        };
      });

      // Sync owner booking to Firestore so ?book=true blocks this slot immediately
      createBookingAtomic({
        id: appt.id,
        customerName: appt.customerName,
        phone: appt.phone,
        date: appt.date,
        time: appt.time,
        service: appt.service,
        notes: appt.notes,
        source: 'owner',
      }).catch(() => {
        // Offline fallback: already persisted locally
      });

      showToast({ message: `تم حجز موعد "${appt.customerName}" بنجاح`, tone: 'gold' });
    },
    [updateState, showToast]
  );

  const handleUpdateAppointment = useCallback(
    (id: string, patch: Partial<Appointment>) => {
      const existingAppt = state.appointments.find((a) => a.id === id);
      updateState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }));
      if (existingAppt) {
        updateAppointmentInFirestore(id, existingAppt, patch).catch(() => {
          // Offline fallback
        });
      }
      showToast({ message: 'تم تحديث الموعد', tone: 'gold' });
    },
    [state.appointments, updateState, showToast]
  );

  const handleCompleteAppointment = useCallback(
    (id: string, amount: number, currency: Currency) => {
      let targetName = '';
      updateState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) => {
          if (a.id !== id) return a;
          targetName = a.customerName;
          return {
            ...a,
            status: 'completed',
            paidAmount: amount,
            paidCurrency: currency,
            completedAt: new Date().toISOString(),
          };
        }),
      }));
      if (activeAlert?.id === id) setActiveAlert(null);
      updateAppointmentStatusPaymentInFirestore(id, {
        status: 'completed',
        paidAmount: amount,
        paidCurrency: currency,
      }).catch(() => {});
      showToast({
        message: `تم إنجاز موعد "${targetName}"`,
        tone: 'green',
        undoLabel: 'تراجع',
        onUndo: () => {
          updateState((prev) => ({
            ...prev,
            appointments: prev.appointments.map((a) =>
              a.id === id ? { ...a, status: 'pending', completedAt: undefined } : a
            ),
          }));
          updateAppointmentStatusPaymentInFirestore(id, { status: 'pending' }).catch(() => {});
        },
      });
    },
    [updateState, showToast, activeAlert]
  );

  const handleRestoreAppointment = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) =>
          a.id === id ? { ...a, status: 'pending', completedAt: undefined } : a
        ),
      }));
      updateAppointmentStatusPaymentInFirestore(id, { status: 'pending' }).catch(() => {});
      showToast({ message: 'تم إرجاع الموعد إلى قائمة الانتظار', tone: 'gold' });
    },
    [updateState, showToast]
  );

  const handleDeleteAppointment = useCallback(
    (id: string) => {
      const backup = state.appointments.find((a) => a.id === id);
      updateState((prev) => ({
        ...prev,
        appointments: prev.appointments.filter((a) => a.id !== id),
      }));
      if (backup) {
        deleteAppointmentInFirestore(backup.id, backup.date, backup.time).catch(() => {});
      }
      if (activeAlert?.id === id) setActiveAlert(null);
      if (backup) {
        showToast({
          message: `تم حذف موعد "${backup.customerName}"`,
          tone: 'amber',
          undoLabel: 'تراجع',
          onUndo: () => {
            updateState((prev) => ({
              ...prev,
              appointments: [...prev.appointments, backup],
            }));
            createBookingAtomic({
              id: backup.id,
              customerName: backup.customerName,
              phone: backup.phone,
              date: backup.date,
              time: backup.time,
              service: backup.service,
              notes: backup.notes,
              source: 'owner',
            }).catch(() => {});
          },
        });
      }
    },
    [state.appointments, updateState, showToast, activeAlert]
  );

  // Delay all remaining pending appointments for selected day by +15 minutes (with Undo)
  const handleDelayPending15Min = useCallback(
    (dateStr: string) => {
      const snapshot = state.appointments
        .filter((a) => a.date === dateStr && a.status === 'pending')
        .map((a) => ({ id: a.id, time: a.time }));

      if (snapshot.length === 0) return;

      updateState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) =>
          a.date === dateStr && a.status === 'pending'
            ? { ...a, time: addMinutesToTime(a.time, 15) }
            : a
        ),
      }));

      showToast({
        message: `تم تأخير ${snapshot.length} موعد لمدة 15 دقيقة`,
        tone: 'amber',
        undoLabel: 'تراجع',
        onUndo: () => {
          const oldMap = new Map(snapshot.map((s) => [s.id, s.time]));
          updateState((prev) => ({
            ...prev,
            appointments: prev.appointments.map((a) =>
              oldMap.has(a.id) ? { ...a, time: oldMap.get(a.id)! } : a
            ),
          }));
        },
      });
    },
    [state.appointments, updateState, showToast]
  );

  const handleUpdatePayment = useCallback(
    (id: string, amount: number, currency: Currency) => {
      updateState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) =>
          a.id === id ? { ...a, paidAmount: amount, paidCurrency: currency } : a
        ),
      }));
      showToast({ message: 'تم تعديل المبلغ المقبوض', tone: 'green' });
    },
    [updateState, showToast]
  );

  const handleResetAccounts = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      appointments: prev.appointments.filter((a) => a.status === 'pending'),
    }));
    showToast({ message: 'تم تصفير الحسابات والمواعيد المنجزة بنجاح', tone: 'gold' });
  }, [updateState, showToast]);

  const handleDeleteCustomer = useCallback(
    (id: string) => {
      updateState((prev) => ({
        ...prev,
        customers: prev.customers.filter((c) => c.id !== id),
      }));
      showToast({ message: 'تم حذف الزبون من القائمة', tone: 'amber' });
    },
    [updateState, showToast]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<SalonSettings>) => {
      updateState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [updateState]
  );

  const handleUpdateAppLock = useCallback(
    (nextLock: AppLockConfig) => {
      updateState((prev) => ({
        ...prev,
        settings: { ...prev.settings, appLock: nextLock },
      }));
    },
    [updateState]
  );

  const handleAuthenticated = useCallback(
    (
      token: string,
      user: SalonAccountUser,
      remoteData: Partial<SalonStoreState> | null
    ) => {
      setSessionToken(token);
      setSessionUser(user);
      setState((prev) => {
        const useRemote =
          remoteData &&
          typeof remoteData.updatedAt === 'string' &&
          remoteData.updatedAt > prev.updatedAt &&
          (Array.isArray(remoteData.appointments) || Array.isArray(remoteData.customers));

        const next: SalonStoreState = {
          version: 1,
          appointments: useRemote && Array.isArray(remoteData.appointments)
            ? remoteData.appointments
            : prev.appointments,
          customers: useRemote && Array.isArray(remoteData.customers)
            ? remoteData.customers
            : prev.customers,
          settings: {
            ...(useRemote && remoteData.settings ? { ...prev.settings, ...remoteData.settings } : prev.settings),
            linkedEmail: user.email,
            hasEnteredBefore: true,
            lastSyncedAt: new Date().toISOString(),
            appLock: prev.settings.appLock,
          },
          updatedAt: new Date().toISOString(),
        };
        return next;
      });
      setIsUnlocked(true);
      showToast({ message: 'تم تسجيل الدخول وربط الحساب بنجاح', tone: 'green' });
    },
    [showToast]
  );

  const handleManualSync = useCallback(async () => {
    if (!sessionToken) return;
    setIsSyncing(true);
    try {
      const res = await syncSalonData(sessionToken, state);
      updateState((prev) => ({
        ...prev,
        settings: { ...prev.settings, lastSyncedAt: res.syncedAt },
      }));
      showToast({ message: 'تمت مزامنة البيانات بنجاح', tone: 'green' });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'تعذرت المزامنة حالياً',
        tone: 'red',
      });
    } finally {
      setIsSyncing(false);
    }
  }, [sessionToken, state, updateState, showToast]);

  const handleLogout = useCallback(async () => {
    if (sessionToken) {
      try {
        await logoutSalonAccount(sessionToken);
      } catch {
        // Ignore network errors on logout
      }
    }
    setSessionToken(null);
    setSessionUser(null);
    showToast({ message: 'تم تسجيل الخروج مع بقاء بياناتك محفوظة محلياً', tone: 'gold' });
  }, [sessionToken, showToast]);

  if (!ready) {
    return (
      <div className="min-h-dvh bg-obsidian flex items-center justify-center">
        <MBLogo size="lg" />
      </div>
    );
  }

  // Public Customer Booking Page (?book=true) — accessible without activation or PIN
  if (isBookingRoute) {
    return (
      <CustomerBookingView
        settings={state.settings}
        onBookedLocal={(appt) => {
          setState((prev) => {
            const exists = prev.appointments.some((a) => a.id === appt.id);
            return {
              ...prev,
              appointments: exists
                ? prev.appointments.map((a) => (a.id === appt.id ? appt : a))
                : [...prev.appointments, appt],
              updatedAt: new Date().toISOString(),
            };
          });
        }}
      />
    );
  }

  // Secret Developer Panel (/admin)
  if (isAdminRoute) {
    return (
      <AdminPanelView
        countryCode={state.settings.countryCode}
        onExitToApp={exitAdminPanel}
        onActivationChanged={() => setIsActivated(isDeviceActivated())}
      />
    );
  }

  // Commercial Activation Lock Screen (unactivated device OR burned/invalid link)
  if (!isActivated || activationError) {
    return (
      <ActivationLockScreen
        errorMessage={activationError?.message}
        errorType={activationError?.type}
        countryCode={state.settings.countryCode}
        onOpenAdmin={openAdminPanel}
      />
    );
  }

  // First-time entry screen: Email/Password Login OR Quick Enter
  if (!state.settings.hasEnteredBefore) {
    return (
      <AuthSheet
        fullScreen
        currentState={state}
        onAuthenticated={handleAuthenticated}
        onQuickEnter={() => {
          updateState((prev) => ({
            ...prev,
            settings: { ...prev.settings, hasEnteredBefore: true },
          }));
          setIsUnlocked(!state.settings.appLock.enabled);
        }}
      />
    );
  }

  // 4-Digit App Lock Gate (default PIN: 1234)
  if (state.settings.appLock.enabled && !isUnlocked) {
    return (
      <AppLockScreen
        appLock={state.settings.appLock}
        linkedEmail={state.settings.linkedEmail}
        onUnlock={() => setIsUnlocked(true)}
        onResetPin={(nextLock) => {
          handleUpdateAppLock(nextLock);
          showToast({ message: 'تم إعادة تعيين رمز الحماية بنجاح', tone: 'green' });
        }}
        onOpenAdmin={openAdminPanel}
      />
    );
  }

  const isOutside = state.settings.presence === 'outside';
  const outsideShareUrl = `https://wa.me/?text=${encodeURIComponent(
    state.settings.outsideStatusText
  )}`;

  return (
    <div className="min-h-dvh bg-obsidian text-ivory flex flex-col">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 bg-obsidian/92 backdrop-blur-md border-b border-line pt-safe">
        <div className="max-w-lg mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <MBLogo size="sm" />

          <div className="flex items-center gap-2 shrink-0">
            {/* Presence Toggle */}
            <button
              type="button"
              onClick={handleTogglePresence}
              className={`h-10 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isOutside
                  ? 'bg-orange-500/15 border-orange-500/50 text-orange-300'
                  : 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
              }`}
              aria-label="تبديل حالة التواجد"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isOutside ? 'bg-orange-400' : 'bg-emerald-400'
                }`}
              />
              <span>{isOutside ? 'خارج المحل' : 'داخل المحل'}</span>
            </button>

            {state.settings.appLock.enabled && (
              <button
                type="button"
                onClick={() => setIsUnlocked(false)}
                className="w-10 h-10 rounded-xl border border-line bg-surface flex items-center justify-center text-ivory/65 hover:text-gold hover:border-gold/40 transition-colors cursor-pointer"
                aria-label="قفل التطبيق"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
        <OfflineIndicator />
      </header>

      {/* Top Gold Appointment Alert Banner */}
      {activeAlert && (
        <div className="sticky top-16 z-30 bg-gold text-obsidian border-b border-amber-300/60 shadow-xl animate-sheet-up">
          <div className="max-w-lg mx-auto px-4 py-3 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <BellRing className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-display font-black text-sm leading-tight">
                    {activeAlertMinutesBefore > 0
                      ? `تذكير: موعد قادم بعد ${activeAlertMinutesBefore} دقيقة!`
                      : 'حان وقت الموعد الآن!'}
                  </p>
                  <p className="text-xs font-bold mt-0.5 truncate">
                    {activeAlert.customerName} • {SERVICE_LABELS[activeAlert.service]} •{' '}
                    <span className="tabular-nums">{formatTime12h(activeAlert.time)}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveAlert(null)}
                aria-label="إغلاق التنبيه"
                className="w-8 h-8 rounded-lg bg-obsidian/12 flex items-center justify-center hover:bg-obsidian/20 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <WhatsAppCallButton
                phone={activeAlert.phone}
                countryCode={state.settings.countryCode}
                label="اتصال واتساب"
                iconClassName="w-3.5 h-3.5"
                className={`h-10 rounded-xl bg-obsidian text-[#25D366] text-xs font-bold flex items-center justify-center gap-1.5 select-none ${
                  activeAlert.phone ? '' : 'opacity-40 pointer-events-none'
                }`}
              />
              <a
                href={getReminderWhatsAppUrl(activeAlert, state.settings)}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 rounded-xl bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-600 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>واتساب</span>
              </a>
            </div>
            <a
              href={getOutsideWhatsAppUrl(activeAlert, state.settings)}
              target="_blank"
              rel="noopener noreferrer"
              className={`w-full h-9 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-orange-500 transition-colors ${
                activeAlert.phone ? '' : 'opacity-40 pointer-events-none'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>إرسال رسالة «خارج الصالون» للزبون</span>
            </a>
          </div>
        </div>
      )}

      {/* WhatsApp Status Helper Banner */}
      {statusBanner && (
        <div
          className={`border-b animate-fade-in ${
            statusBanner === 'outside'
              ? 'bg-orange-500/14 border-orange-500/35'
              : 'bg-emerald-500/14 border-emerald-500/35'
          }`}
        >
          <div className="max-w-lg mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
            <p
              className={`text-xs font-semibold leading-snug min-w-0 flex-1 ${
                statusBanner === 'outside' ? 'text-orange-200' : 'text-emerald-200'
              }`}
            >
              {statusBanner === 'outside'
                ? 'تم نسخ نص حالة (خارج المحل) — يمكنك نشره على واتساب الآن.'
                : 'تذكير: احذف حالة (خارج المحل) من واتساب'}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={statusBanner === 'outside' ? outsideShareUrl : 'https://wa.me/'}
                target="_blank"
                rel="noopener noreferrer"
                className={`h-9 px-3 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors ${
                  statusBanner === 'outside'
                    ? 'bg-orange-500 text-white hover:bg-orange-400'
                    : 'bg-emerald-600 text-white hover:bg-emerald-500'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{statusBanner === 'outside' ? 'نشر على واتساب' : 'فتح واتساب'}</span>
              </a>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                aria-label="إغلاق الشريط"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-ivory/65 hover:text-ivory hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-lg mx-auto px-4 pt-4 pb-24">
        {activeTab === 'appointments' && (
          <AppointmentsView
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            appointments={state.appointments}
            customers={state.customers}
            settings={state.settings}
            onAddAppointment={handleAddAppointment}
            onUpdateAppointment={handleUpdateAppointment}
            onCompleteAppointment={handleCompleteAppointment}
            onRestoreAppointment={handleRestoreAppointment}
            onDeleteAppointment={handleDeleteAppointment}
            onDelayPending15Min={handleDelayPending15Min}
            prefillCustomer={prefillCustomer}
            onClearPrefillCustomer={() => setPrefillCustomer(null)}
            onNotify={(message, tone) => showToast({ message, tone })}
          />
        )}

        {activeTab === 'customers' && (
          <CustomersView
            customers={state.customers}
            appointments={state.appointments}
            settings={state.settings}
            onQuickBook={(cust) => {
              setPrefillCustomer(cust);
              setActiveTab('appointments');
            }}
            onDeleteCustomer={handleDeleteCustomer}
          />
        )}

        {activeTab === 'accounts' && (
          <AccountsView
            appointments={state.appointments}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            settings={state.settings}
            onUpdatePayment={handleUpdatePayment}
            onResetAccounts={handleResetAccounts}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            sessionUser={sessionUser}
            isSyncing={isSyncing}
            onUpdateSettings={handleUpdateSettings}
            onUpdateAppLock={handleUpdateAppLock}
            onAuthenticated={handleAuthenticated}
            onManualSync={handleManualSync}
            onLogout={handleLogout}
            onImportState={(imported) => {
              setState({
                ...imported,
                settings: {
                  ...imported.settings,
                  hasEnteredBefore: true,
                },
                updatedAt: new Date().toISOString(),
              });
            }}
            onResetAccounts={handleResetAccounts}
            onNotify={(message, tone) => showToast({ message, tone })}
          />
        )}

        {/* Footer branding signature */}
        <footer className="pt-4 pb-2 text-center">
          <p className="text-[11px] font-medium text-ivory/35">
            نظام إدارة صالون مصطفى بولاد - MB
          </p>
        </footer>
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 inset-x-4 z-40 max-w-lg mx-auto animate-sheet-up">
          <div
            className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xl backdrop-blur-md ${
              toast.tone === 'green'
                ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
                : toast.tone === 'amber'
                ? 'bg-orange-950/95 border-orange-500/40 text-orange-100'
                : toast.tone === 'red'
                ? 'bg-red-950/95 border-red-500/40 text-red-100'
                : 'bg-surface-elevated/95 border-gold/45 text-ivory'
            }`}
          >
            <span className="text-xs font-semibold leading-snug">{toast.message}</span>
            <div className="flex items-center gap-1 shrink-0">
              {toast.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onUndo?.();
                    setToast(null);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-gold text-obsidian text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{toast.undoLabel || 'تراجع'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="إغلاق الإشعار"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Tab Navigation */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 bg-obsidian/95 backdrop-blur-md border-t border-line pb-safe"
        aria-label="التنقل الرئيسي"
      >
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-gold' : 'text-ivory/50 hover:text-ivory/80'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-bold leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

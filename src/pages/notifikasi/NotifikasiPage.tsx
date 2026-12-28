import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type TouchEvent
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  CloudOff,
  CloudUpload,
  FileBarChart2,
  Laptop,
  ShieldAlert,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  Wallet,
  X
} from 'lucide-react';
import { useBackAction, useScreenBack } from '../../lib/back';
import {
  MYKAS_NOTIFICATION_ASSETS,
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { useAppLanguage } from '../../lib/language';
import { triggerHaptic } from '../../lib/context';
import { formatNotificationDateHeading } from '../../lib/notifications';
import { MyKasNotification, MyKasNotificationKind } from '../../types/finance';

export interface NotifikasiPageProps {
  notifications: MyKasNotification[];
  isDesktop?: boolean;
  onBack: () => void;
  onMarkAsRead: (notificationId: string) => void;
  onMarkAllAsRead: () => void;
  onMarkAsUnread?: (notificationIds: string[]) => void;
  onDeleteNotifications?: (notificationIds: string[]) => MyKasNotification[];
  onRestoreNotifications?: (restored: MyKasNotification[]) => void;
}

type IconCompType = React.ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

const SWIPE_DELETE_THRESHOLD = -68;
const FLOATING_BAR_EXIT_MS = 280;
const SNACKBAR_DURATION_MS = 4500;
const SNACKBAR_ENTER_MS = 320;
const SNACKBAR_EXIT_MS = 300;
const NOTIF_IMG_DIR = '/images/mykas/notifikasi/';
const EMPTY_NOTIF_ILLUSTRATION_URL = `${NOTIF_IMG_DIR}empty-state-notifikasi.png`;

// [filename | null, badgeBg, badgeText, FallbackIcon]
const NOTIFICATION_VISUAL_MAP: Record<
  MyKasNotificationKind,
  [string | null, string, string, IconCompType]
> = {
  recurring_reminder: [
    'pengingat-transaksi-berulang.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    CalendarClock
  ],
  bill_due_soon: [
    'tagihan-segera-jatuh-tempo.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    CalendarClock
  ],
  recurring_failed: [
    'transaksi-berulang-gagal.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    CalendarClock
  ],
  routine_warning: [
    'pengingat-transaksi-berulang.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    CalendarClock
  ],
  routine_exceeded: [
    'anggaran-terlampaui.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    AlertTriangle
  ],
  routine_unrecorded: [
    'pengingat-transaksi-berulang.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    CalendarClock
  ],
  budget_warning: [
    'anggaran-hampir-habis.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    AlertTriangle
  ],
  budget_critical: [
    'anggaran-kritis.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    AlertTriangle
  ],
  budget_depleted: [
    'anggaran-telah-habis.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    Wallet
  ],
  budget_exceeded: [
    'anggaran-terlampaui.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    Wallet
  ],
  budget_burn_rate: [
    'pengeluaran-bulan-ini-meningkat.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    TrendingUp
  ],
  budget_evaluation_reminder: [
    'pengingat-evaluasi-anggaran-bulanan.png',
    'bg-[#730217]/[0.08] dark:bg-[#3B1720]',
    'text-[#730217] dark:text-[#E06A7D]',
    CalendarClock
  ],
  monthly_spending_increase: [
    'pengeluaran-bulan-ini-meningkat.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    TrendingUp
  ],
  weekly_spending_spike: [
    'pengeluaran-bulan-ini-meningkat.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    TrendingUp
  ],
  wallet_low: [
    null,
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    Wallet
  ],
  wallet_empty: [
    null,
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    Wallet
  ],
  financial_surplus: [
    null,
    'bg-[#059669]/[0.12] dark:bg-[#4CCB82]/15',
    'text-[#059669] dark:text-[#4CCB82]',
    Sparkles
  ],
  daily_expense_reminder: [
    'belum-mencatat-pengeluaran.png',
    'bg-[#730217]/[0.08] dark:bg-[#3B1720]',
    'text-[#730217] dark:text-[#E06A7D]',
    Bell
  ],
  goal_achieved: [
    'target-keuangan-tercapai.png',
    'bg-[#F28C0F]/[0.14] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    Trophy
  ],
  goal_approaching: [
    'target-keuangan-mendekati.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    Target
  ],
  goal_near_complete: [
    'target-hampir-tercapai.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    Target
  ],
  goal_schedule_reminder: [
    'jangan-lupa-sisihkan-dana.png',
    'bg-[#F28C0F]/[0.12] dark:bg-[#F2B84B]/15',
    'text-[#D97706] dark:text-[#F2B84B]',
    Target
  ],
  goal_at_risk: [
    'target-berpotensi-terlambat.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    Target
  ],
  monthly_report_available: [
    'laporan-bulanan-tersedia.png',
    'bg-[#730217]/[0.08] dark:bg-[#3B1720]',
    'text-[#730217] dark:text-[#E06A7D]',
    FileBarChart2
  ],
  new_device_login: [
    'login-dari-perangkat-baru.png',
    'bg-[#730217]/[0.08] dark:bg-[#3B1720]',
    'text-[#730217] dark:text-[#E06A7D]',
    Laptop
  ],
  security_alert: [
    'peringatan-keamanan-akun.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    ShieldAlert
  ],
  sync_success: [
    'sinkronisasi-berhasil.png',
    'bg-[#059669]/[0.10] dark:bg-[#4CCB82]/15',
    'text-[#059669] dark:text-[#4CCB82]',
    CloudUpload
  ],
  sync_failed: [
    'sinkronisasi-gagal.png',
    'bg-[#BF0B2C]/[0.10] dark:bg-[#3B1720]',
    'text-[#BF0B2C] dark:text-[#F07178]',
    CloudOff
  ]
};

function getNotificationVisual(kind: MyKasNotificationKind) {
  const entry = NOTIFICATION_VISUAL_MAP[kind];
  if (!entry) {
    return {
      imageSrc: `${NOTIF_IMG_DIR}pengingat-pencatatan-pengeluaran.png`,
      badgeBg: 'bg-[#730217]/[0.08] dark:bg-[#3B1720]',
      badgeText: 'text-[#730217] dark:text-[#E06A7D]',
      Icon: Bell
    };
  }
  const [file, badgeBg, badgeText, Icon] = entry;
  return {
    imageSrc: file ? `${NOTIF_IMG_DIR}${file}` : null,
    badgeBg,
    badgeText,
    Icon
  };
}

function AnimatedTrashHinged({
  active,
  progress = 0,
  className = ''
}: {
  active: boolean;
  progress?: number;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const lidRotate = active ? 42 : clamped * 24;
  const bodyLean = active ? -7 : -clamped * 4;
  const bodyShiftX = active ? -1.4 : -clamped * 0.7;
  const iconScale = active ? 1.08 : 0.86 + clamped * 0.2;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{
        transform: `scale(${iconScale})`,
        transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)'
      }}
      className={`${className} overflow-visible will-change-transform`}
    >
      {/* Tutup Tong Berputar pada Engsel Pojok Kanan (19.5px 6.5px) */}
      <g
        style={{
          transformOrigin: '19.5px 6.5px',
          transform: `rotate(${lidRotate}deg)`,
          transition: 'transform 340ms cubic-bezier(0.22, 1.25, 0.36, 1)'
        }}
      >
        <path
          d="M4.5 6.5H19.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M9.5 6.5V4.8C9.5 4.08 10.08 3.5 10.8 3.5H13.2C13.92 3.5 14.5 4.08 14.5 4.8V6.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Badan Tong Sedikit Condong Mengikuti Arah Tarikan Jari ke Kiri */}
      <g
        style={{
          transformOrigin: '12px 20px',
          transform: `translate3d(${bodyShiftX}px, 0, 0) rotate(${bodyLean}deg)`,
          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      >
        <path
          d="M6.5 6.5L7.3 18.6C7.37 19.67 8.26 20.5 9.33 20.5H14.67C15.74 20.5 16.63 19.67 16.7 18.6L17.5 6.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10.2 10.8V16.2M13.8 10.8V16.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export const NotifikasiPage: React.FC<NotifikasiPageProps> = ({
  notifications,
  isDesktop = false,
  onBack,
  onMarkAsRead,
  onMarkAllAsRead,
  onMarkAsUnread,
  onDeleteNotifications,
  onRestoreNotifications
}) => {
  const { language } = useAppLanguage();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [lastSelectedCount, setLastSelectedCount] = useState(1);
  const [shouldRenderBar, setShouldRenderBar] = useState(false);
  const [isBarClosing, setIsBarClosing] = useState(false);

  const [markingReadIds, setMarkingReadIds] = useState<string[]>([]);
  const [restoringIds, setRestoringIds] = useState<string[]>([]);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [emptyIllustrationError, setEmptyIllustrationError] = useState(false);
  const [, setAssetDecodeTick] = useState(0);
  const [swipeOffsets, setSwipeOffsets] = useState<Record<string, number>>({});
  const [activeSwipeId, setActiveSwipeId] = useState<string | null>(null);
  const [swipeDeletingIds, setSwipeDeletingIds] = useState<string[]>([]);
  const [slidingOutIds, setSlidingOutIds] = useState<string[]>([]);
  const [collapsingIds, setCollapsingIds] = useState<string[]>([]);

  const [snackbar, setSnackbar] = useState<{
    id: number;
    message: string;
    deleted: MyKasNotification[];
    markedReadIds: string[];
  } | null>(null);
  const [isSnackbarEntered, setIsSnackbarEntered] = useState(false);
  const [isSnackbarClosing, setIsSnackbarClosing] = useState(false);
  const [countdownActive, setCountdownActive] = useState(false);

  const isLeavingRef = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const touchStartRef = useRef<{
    id: string;
    x: number;
    y: number;
    horizontal: boolean;
    vibrated: boolean;
  } | null>(null);
  const swipeOffsetRef = useRef<Record<string, number>>({});
  const activeTimersRef = useRef<number[]>([]);
  const barExitTimerRef = useRef<number | null>(null);
  const snackbarAutoTimerRef = useRef<number | null>(null);
  const snackbarExitTimerRef = useRef<number | null>(null);
  const snackbarRafRef = useRef<number | null>(null);
  const restoreRafRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    isLeavingRef.current = false;
    return () => {
      isLeavingRef.current = false;
    };
  }, []);

  const safeBack = useCallback(() => {
    if (isLeavingRef.current) return;
    isLeavingRef.current = true;
    onBackRef.current();
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setIsSelectionMode(false);
  }, []);

  // Global Back Handler 2 Lapis (LIFO):
  // 1. Batalkan mode pilih dulu saat aktif
  // 2. Mundur tepat 1 layar ke halaman sebelumnya saat mode pilih tidak aktif
  useBackAction(isSelectionMode, clearSelection);
  useScreenBack(true, safeBack);

  // Pre-decode aset ilustrasi notifikasi via cache sesi agar tampil instan
  useEffect(() => {
    let active = true;
    MYKAS_NOTIFICATION_ASSETS.forEach((src) => {
      if (!isImagePredecoded(src)) {
        void preloadAndDecodeImage(src).then(() => {
          if (active) setAssetDecodeTick((n) => n + 1);
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      activeTimersRef.current = activeTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    activeTimersRef.current.push(id);
    return id;
  }, []);

  const clearSnackbarTimers = useCallback(() => {
    if (snackbarAutoTimerRef.current !== null) {
      window.clearTimeout(snackbarAutoTimerRef.current);
      snackbarAutoTimerRef.current = null;
    }
    if (snackbarExitTimerRef.current !== null) {
      window.clearTimeout(snackbarExitTimerRef.current);
      snackbarExitTimerRef.current = null;
    }
    if (snackbarRafRef.current !== null) {
      window.cancelAnimationFrame(snackbarRafRef.current);
      snackbarRafRef.current = null;
    }
  }, []);

  const dismissSnackbar = useCallback(() => {
    if (snackbarAutoTimerRef.current !== null) {
      window.clearTimeout(snackbarAutoTimerRef.current);
      snackbarAutoTimerRef.current = null;
    }
    if (snackbarRafRef.current !== null) {
      window.cancelAnimationFrame(snackbarRafRef.current);
      snackbarRafRef.current = null;
    }
    setCountdownActive(false);
    setIsSnackbarEntered(false);
    setIsSnackbarClosing(true);
    if (snackbarExitTimerRef.current !== null) {
      window.clearTimeout(snackbarExitTimerRef.current);
    }
    snackbarExitTimerRef.current = window.setTimeout(() => {
      setSnackbar(null);
      setIsSnackbarClosing(false);
      snackbarExitTimerRef.current = null;
    }, SNACKBAR_EXIT_MS);
  }, []);

  const showSnackbar = useCallback(
    (
      message: string,
      deleted: MyKasNotification[] = [],
      markedReadIds: string[] = []
    ) => {
      clearSnackbarTimers();
      setIsSnackbarClosing(false);
      setIsSnackbarEntered(false);
      setCountdownActive(false);
      setSnackbar({ id: Date.now(), message, deleted, markedReadIds });

      snackbarRafRef.current = window.requestAnimationFrame(() => {
        snackbarRafRef.current = window.requestAnimationFrame(() => {
          setIsSnackbarEntered(true);
          setCountdownActive(true);
        });
      });

      snackbarAutoTimerRef.current = window.setTimeout(() => {
        dismissSnackbar();
      }, SNACKBAR_DURATION_MS);
    },
    [clearSnackbarTimers, dismissSnackbar]
  );

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );
  const [lastUnreadCount, setLastUnreadCount] = useState(unreadCount);

  useEffect(() => {
    if (unreadCount > 0) {
      setLastUnreadCount(unreadCount);
    }
  }, [unreadCount]);

  const groupedSections = useMemo(() => {
    const sorted = [...notifications].sort((a, b) => {
      const dateDiff = (b.dateISO || '').localeCompare(a.dateISO || '');
      if (dateDiff !== 0) return dateDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });

    const groups: Array<{
      dateKey: string;
      dateLabel: string;
      items: MyKasNotification[];
    }> = [];

    sorted.forEach((item) => {
      const existing = groups.find((g) => g.dateKey === item.dateISO);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({
          dateKey: item.dateISO,
          dateLabel: formatNotificationDateHeading(item.dateISO, language),
          items: [item]
        });
      }
    });

    return groups;
  }, [notifications, language]);

  const selectedCount = selectedIds.length;
  const isFloatingBarVisible = isSelectionMode && selectedCount > 0;
  const allSelected =
    notifications.length > 0 &&
    notifications.every((item) => selectedIds.includes(item.id));

  useEffect(() => {
    if (selectedCount > 0) {
      setLastSelectedCount(selectedCount);
    }
  }, [selectedCount]);

  useEffect(() => {
    if (barExitTimerRef.current !== null) {
      window.clearTimeout(barExitTimerRef.current);
      barExitTimerRef.current = null;
    }

    if (isFloatingBarVisible) {
      setShouldRenderBar(true);
      setIsBarClosing(false);
    } else if (shouldRenderBar) {
      setIsBarClosing(true);
      barExitTimerRef.current = window.setTimeout(() => {
        setShouldRenderBar(false);
        setIsBarClosing(false);
        barExitTimerRef.current = null;
      }, FLOATING_BAR_EXIT_MS);
    }
  }, [isFloatingBarVisible, shouldRenderBar]);

  const toggleSelection = useCallback((id: string) => {
    triggerHaptic(8);
    setSelectedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((itemId) => itemId !== id)
        : [...prev, id];
      setIsSelectionMode(next.length > 0);
      return next;
    });
  }, []);

  const toggleSelectAll = () => {
    triggerHaptic(10);
    if (allSelected) {
      clearSelection();
      return;
    }

    setIsSelectionMode(true);
    setSelectedIds(notifications.map((item) => item.id));
  };

  const handleSingleMarkRead = (id: string) => {
    const target = notifications.find((item) => item.id === id);
    if (!target || target.isRead) {
      triggerHaptic(5);
      return;
    }

    triggerHaptic(8);
    showSnackbar(
      language === 'id'
        ? '1 notifikasi ditandai sudah dibaca'
        : '1 notification marked as read',
      [],
      [id]
    );

    setMarkingReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    onMarkAsRead(id);

    scheduleTimer(() => {
      setMarkingReadIds((prev) => prev.filter((itemId) => itemId !== id));
    }, 640);
  };

  const handleMarkAll = () => {
    if (unreadCount === 0) return;
    const unreadTargets = notifications.filter((item) => !item.isRead);
    if (unreadTargets.length === 0) return;

    const targetIds = unreadTargets.map((item) => item.id);
    triggerHaptic(12);
    showSnackbar(
      language === 'id'
        ? `${unreadTargets.length} notifikasi ditandai sudah dibaca`
        : `${unreadTargets.length} notifications marked as read`,
      [],
      targetIds
    );

    setMarkingReadIds(targetIds);
    onMarkAllAsRead();

    scheduleTimer(() => {
      setMarkingReadIds([]);
    }, 640);
  };

  const handleMarkSelectedAsRead = () => {
    const targets = notifications.filter(
      (item) => selectedIds.includes(item.id) && !item.isRead
    );

    if (targets.length === 0) {
      clearSelection();
      return;
    }

    const targetIds = targets.map((item) => item.id);
    triggerHaptic(10);
    showSnackbar(
      language === 'id'
        ? `${targets.length} notifikasi ditandai sudah dibaca`
        : `${targets.length} notifications marked as read`,
      [],
      targetIds
    );

    setMarkingReadIds(targetIds);
    clearSelection();

    targets.forEach((item) => {
      onMarkAsRead(item.id);
    });

    scheduleTimer(() => {
      setMarkingReadIds([]);
    }, 640);
  };

  const finishDeletion = useCallback(
    (ids: string[]) => {
      onDeleteNotifications?.(ids);
      setSwipeOffsets((current) => {
        const next = { ...current };
        ids.forEach((id) => {
          delete next[id];
        });
        swipeOffsetRef.current = next;
        return next;
      });
      setActiveSwipeId(null);
      setSwipeDeletingIds((current) =>
        current.filter((id) => !ids.includes(id))
      );
      setSlidingOutIds((current) => current.filter((id) => !ids.includes(id)));
      setCollapsingIds((current) => current.filter((id) => !ids.includes(id)));
    },
    [onDeleteNotifications]
  );

  const animateAndDelete = useCallback(
    (ids: string[], isSwipe = false) => {
      if (ids.length === 0 || !onDeleteNotifications) return;

      if (isSwipe) {
        setSwipeDeletingIds((current) => [...new Set([...current, ...ids])]);
      }

      setSlidingOutIds((current) => [...new Set([...current, ...ids])]);

      scheduleTimer(
        () => {
          setCollapsingIds((current) => [...new Set([...current, ...ids])]);
        },
        isSwipe ? 280 : 240
      );

      scheduleTimer(
        () => {
          finishDeletion(ids);
          suppressClickRef.current = false;
        },
        isSwipe ? 740 : 700
      );
    },
    [finishDeletion, onDeleteNotifications, scheduleTimer]
  );

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const idsToDelete = [...selectedIds];
    const snapshot = notifications.filter((item) =>
      idsToDelete.includes(item.id)
    );

    triggerHaptic([10, 20]);
    clearSelection();
    setShouldRenderBar(false);
    setIsBarClosing(false);

    showSnackbar(
      language === 'id'
        ? `${idsToDelete.length} notifikasi dihapus`
        : `${idsToDelete.length} notifications deleted`,
      snapshot
    );

    animateAndDelete(idsToDelete, false);
  };

  const updateSwipeOffset = (id: string, rawDeltaX: number) => {
    let nextOffset = Math.min(0, rawDeltaX);
    if (nextOffset < -120) {
      nextOffset = -120 + (nextOffset + 120) * 0.45;
    }
    nextOffset = Math.max(-280, nextOffset);

    swipeOffsetRef.current = {
      ...swipeOffsetRef.current,
      [id]: nextOffset
    };

    setSwipeOffsets((current) => ({
      ...current,
      [id]: nextOffset
    }));

    return nextOffset;
  };

  const closeOtherSwipes = (activeId: string) => {
    const nextOffsets = { ...swipeOffsetRef.current };
    Object.keys(nextOffsets).forEach((id) => {
      if (id !== activeId) {
        nextOffsets[id] = 0;
      }
    });
    swipeOffsetRef.current = nextOffsets;
    setSwipeOffsets(nextOffsets);
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>, id: string) => {
    if (
      isSelectionMode ||
      slidingOutIds.includes(id) ||
      event.touches.length !== 1
    ) {
      return;
    }

    const touch = event.touches[0];
    closeOtherSwipes(id);
    setActiveSwipeId(id);

    touchStartRef.current = {
      id,
      x: touch.clientX,
      y: touch.clientY,
      horizontal: false,
      vibrated: false
    };

    suppressClickRef.current = false;
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>, id: string) => {
    const start = touchStartRef.current;
    if (isSelectionMode || !start || start.id !== id) return;

    const touch = event.touches[0];
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;

    if (
      !isDesktop &&
      (start.horizontal ||
        (deltaX < -6 && Math.abs(deltaX) > Math.abs(deltaY) * 1.1))
    ) {
      start.horizontal = true;
      const offset = updateSwipeOffset(id, deltaX);

      if (offset <= SWIPE_DELETE_THRESHOLD && !start.vibrated) {
        start.vibrated = true;
        triggerHaptic(12);
      } else if (offset > SWIPE_DELETE_THRESHOLD + 8 && start.vibrated) {
        start.vibrated = false;
      }
    }
  };

  const handleTouchEnd = (id: string) => {
    const start = touchStartRef.current;
    if (!start || start.id !== id) {
      touchStartRef.current = null;
      setActiveSwipeId(null);
      return;
    }

    const offset = swipeOffsetRef.current[id] ?? 0;
    touchStartRef.current = null;
    setActiveSwipeId(null);

    if (start.horizontal && offset <= SWIPE_DELETE_THRESHOLD) {
      const target = notifications.find((item) => item.id === id);
      suppressClickRef.current = true;
      triggerHaptic(12);
      if (target) {
        showSnackbar(
          language === 'id'
            ? '1 notifikasi dihapus'
            : '1 notification deleted',
          [target]
        );
      }
      animateAndDelete([id], true);
      return;
    }

    updateSwipeOffset(id, 0);
  };

  const handleTouchCancel = (id: string) => {
    touchStartRef.current = null;
    setActiveSwipeId(null);
    updateSwipeOffset(id, 0);
  };

  const handleItemClick = (event: MouseEvent<HTMLDivElement>, id: string) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      suppressClickRef.current = false;
      return;
    }

    if (isSelectionMode) {
      event.preventDefault();
      toggleSelection(id);
      return;
    }

    handleSingleMarkRead(id);
  };

  const handleUndo = () => {
    if (!snackbar) {
      dismissSnackbar();
      return;
    }

    if (snackbar.deleted.length > 0 && onRestoreNotifications) {
      const restoredItems = snackbar.deleted;
      const idsToRestore = restoredItems.map((item) => item.id);

      triggerHaptic(10);
      setRestoringIds((prev) => [...new Set([...prev, ...idsToRestore])]);
      onRestoreNotifications(restoredItems);

      if (restoreRafRef.current !== null) {
        window.cancelAnimationFrame(restoreRafRef.current);
      }
      restoreRafRef.current = window.requestAnimationFrame(() => {
        restoreRafRef.current = window.requestAnimationFrame(() => {
          setRestoringIds((prev) =>
            prev.filter((itemId) => !idsToRestore.includes(itemId))
          );
        });
      });

      dismissSnackbar();
      return;
    }

    if (!isDesktop && snackbar.markedReadIds.length > 0 && onMarkAsUnread) {
      const idsToUnread = snackbar.markedReadIds;
      triggerHaptic(10);
      onMarkAsUnread(idsToUnread);
      dismissSnackbar();
      return;
    }

    dismissSnackbar();
  };

  useEffect(() => {
    return () => {
      clearSnackbarTimers();
      if (restoreRafRef.current !== null) {
        window.cancelAnimationFrame(restoreRafRef.current);
      }
      activeTimersRef.current.forEach((timerId) =>
        window.clearTimeout(timerId)
      );
      activeTimersRef.current = [];
      if (barExitTimerRef.current !== null) {
        window.clearTimeout(barExitTimerRef.current);
      }
    };
  }, [clearSnackbarTimers]);

  const displaySelectedCount =
    selectedCount > 0 ? selectedCount : lastSelectedCount;
  const showReadAllButton = !isSelectionMode && unreadCount > 0;
  const showEmptyIllustration = !emptyIllustrationError;

  const canUndoSnackbar = Boolean(
    snackbar &&
      ((onRestoreNotifications && snackbar.deleted.length > 0) ||
        (!isDesktop && onMarkAsUnread && snackbar.markedReadIds.length > 0))
  );

  const undoLabel = isDesktop
    ? language === 'id'
      ? 'URUNGKAN'
      : 'UNDO'
    : language === 'id'
      ? 'Urungkan'
      : 'Undo';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh bg-[#FAFAFA] dark:bg-[#111216] text-[#0F172A] dark:text-[#E7E8EC] select-none flex flex-col overscroll-y-none"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar (Mobile + PWA) */}
      {!isDesktop && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none"
        />
      )}

      {/* Header Maroon Solid — Tombol Back Tanpa Container */}
      <header
        style={
          isDesktop
            ? undefined
            : { paddingTop: 'calc(11 * var(--u) + var(--sat) + 2px)' }
        }
        className={
          isDesktop
            ? 'sticky top-0 z-30 bg-[#730217] text-white'
            : 'sticky top-0 z-30 bg-[#730217] text-white -mt-[2px]'
        }
      >
        <div
          className={
            isDesktop
              ? 'max-w-4xl mx-auto px-6 h-15 flex items-center justify-between gap-4'
              : 'max-w-[680px] mx-auto px-[calc(16*var(--u))] pb-[calc(11*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]'
          }
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                if (isSelectionMode) {
                  clearSelection();
                } else {
                  safeBack();
                }
              }}
              aria-label={
                isSelectionMode
                  ? language === 'id'
                    ? 'Batalkan pilihan'
                    : 'Clear selection'
                  : language === 'id'
                    ? 'Kembali'
                    : 'Back'
              }
              className={
                isDesktop
                  ? 'p-1.5 text-white hover:opacity-80 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 cursor-pointer shrink-0'
                  : 'p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0'
              }
            >
              {isSelectionMode ? (
                <X
                  className={
                    isDesktop
                      ? 'w-5 h-5'
                      : 'w-[calc(19*var(--u))] h-[calc(19*var(--u))]'
                  }
                  strokeWidth={2.2}
                />
              ) : (
                <ArrowLeft
                  className={
                    isDesktop
                      ? 'w-5 h-5'
                      : 'w-[calc(19*var(--u))] h-[calc(19*var(--u))]'
                  }
                  strokeWidth={2.2}
                />
              )}
            </button>

            <h1
              className={
                isDesktop
                  ? 'text-base font-semibold tracking-tight text-white truncate'
                  : 'text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate'
              }
            >
              {language === 'id' ? 'Notifikasi' : 'Notifications'}
            </h1>
          </div>

          {/* Tombol Baca Semua — Transisi Muncul & Menghilang Halus Saat Semua Sudah Dibaca */}
          <button
            type="button"
            onClick={handleMarkAll}
            disabled={!showReadAllButton}
            aria-hidden={!showReadAllButton}
            tabIndex={showReadAllButton ? 0 : -1}
            style={{
              opacity: showReadAllButton ? 1 : 0,
              transform: showReadAllButton
                ? 'translate3d(0, 0, 0) scale(1)'
                : 'translate3d(8px, 0, 0) scale(0.92)',
              pointerEvents: showReadAllButton ? 'auto' : 'none',
              transition:
                'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className={
              isDesktop
                ? 'text-xs font-medium text-white hover:opacity-85 active:scale-95 cursor-pointer shrink-0 will-change-[transform,opacity]'
                : 'text-[calc(12*var(--u))] font-medium text-white active:opacity-70 active:scale-95 shrink-0 will-change-[transform,opacity]'
            }
          >
            {language === 'id'
              ? `Baca Semua (${unreadCount > 0 ? unreadCount : lastUnreadCount})`
              : `Read All (${unreadCount > 0 ? unreadCount : lastUnreadCount})`}
          </button>
        </div>
      </header>

      {/* Daftar Notifikasi Edge-to-Edge dengan Ruang Bernafas */}
      <main
        style={
          isDesktop
            ? undefined
            : {
                paddingBottom:
                  groupedSections.length === 0
                    ? 'calc(72 * var(--u) + var(--sab))'
                    : 'calc(108 * var(--u) + var(--sab))'
              }
        }
        className={
          isDesktop
            ? 'w-full max-w-4xl mx-auto py-5 space-y-5 animate-mk-enter'
            : groupedSections.length === 0
              ? 'w-full max-w-[680px] mx-auto flex-1 flex flex-col items-center justify-center px-[calc(24*var(--u))]'
              : 'w-full max-w-[680px] mx-auto pt-[calc(12*var(--u))] space-y-[calc(14*var(--u))]'
        }
      >
        {groupedSections.length === 0 ? (
          isDesktop ? (
            <div className="py-16 px-6 text-center space-y-2 opacity-80">
              <div className="w-12 h-12 rounded-full bg-white dark:bg-[#191A20] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#94A3B8] dark:text-[#656B78] flex items-center justify-center mx-auto">
                <CheckCheck className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#64748B] dark:text-[#B8BDC8]">
                {language === 'id' ? 'Belum Ada Notifikasi' : 'No Notifications'}
              </p>
              <p className="text-xs text-[#94A3B8] dark:text-[#8D94A3]">
                {language === 'id'
                  ? 'Notifikasi penting terkait anggaran, target, dan akun akan muncul di sini.'
                  : 'Important notifications for budgets, goals, and account will appear here.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center select-none opacity-75">
              {showEmptyIllustration ? (
                <img
                  src={EMPTY_NOTIF_ILLUSTRATION_URL}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  decoding="sync"
                  onError={() => setEmptyIllustrationError(true)}
                  className="w-[calc(178*var(--u))] h-auto p-0 object-contain pointer-events-none select-none"
                />
              ) : (
                <div className="w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-full bg-white dark:bg-[#191A20] shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#94A3B8] dark:text-[#656B78] flex items-center justify-center">
                  <Bell className="w-[calc(19*var(--u))] h-[calc(19*var(--u))]" />
                </div>
              )}
              <p className="mt-[calc(8*var(--u))] text-[calc(14*var(--u))] font-semibold tracking-[-0.015em] text-[#64748B] dark:text-[#B8BDC8] leading-snug">
                {language === 'id' ? 'Belum Ada Notifikasi' : 'No Notifications'}
              </p>
              <p className="mt-[calc(6*var(--u))] text-[calc(11.5*var(--u))] font-normal text-[#94A3B8] dark:text-[#8D94A3] max-w-[calc(250*var(--u))] leading-relaxed">
                {language === 'id'
                  ? 'Kami akan memberi tahu jika ada informasi penting.'
                  : 'We will notify you when there is important information.'}
              </p>
            </div>
          )
        ) : (
          <div className={isDesktop ? 'space-y-5' : 'space-y-[calc(14*var(--u))]'}>
            {groupedSections.map((group) => (
              <section
                key={group.dateKey}
                className={
                  isDesktop ? 'space-y-2' : 'space-y-[calc(6*var(--u))]'
                }
              >
                <h2
                  className={
                    isDesktop
                      ? 'text-xs font-semibold text-[#64748B] dark:text-[#8D94A3] px-6'
                      : 'text-[calc(12*var(--u))] font-semibold text-[#64748B] dark:text-[#8D94A3] px-[calc(16*var(--u))]'
                  }
                >
                  {group.dateLabel}
                </h2>

                <div className="w-full">
                  {group.items.map((item, idx) => {
                    const { imageSrc, badgeBg, badgeText, Icon: IconComp } =
                      getNotificationVisual(item.kind);
                    const isUnread = !item.isRead;
                    const isChecked = selectedIds.includes(item.id);
                    const isMarkingRead = markingReadIds.includes(item.id);
                    const isRestoring = restoringIds.includes(item.id);
                    const showNotifImage = Boolean(
                      imageSrc && !brokenImages[item.kind]
                    );
                    const isSlidingOut = slidingOutIds.includes(item.id);
                    const isSwipeDeleting = swipeDeletingIds.includes(item.id);
                    const isCollapsing = collapsingIds.includes(item.id);
                    const isSwipingThis = activeSwipeId === item.id;
                    const rawOffset = swipeOffsets[item.id] ?? 0;
                    const offset = isSlidingOut ? -420 : rawOffset;
                    const swipeProgress = Math.min(
                      1,
                      Math.abs(rawOffset) / Math.abs(SWIPE_DELETE_THRESHOLD)
                    );
                    const isDeleteArmed = swipeProgress >= 1 || isSwipeDeleting;
                    const shouldShowDeleteTrack =
                      !isDesktop && (rawOffset <= -4 || isSwipeDeleting);
                    const revealedTrackWidth = Math.max(
                      0,
                      Math.ceil(Math.abs(rawOffset)) + 2
                    );
                    const showDivider = idx < group.items.length - 1;

                    const cardTransform = isSlidingOut
                      ? 'translate3d(-100%, 0, 0)'
                      : isRestoring
                        ? 'translate3d(-24px, 0, 0)'
                        : `translate3d(${offset}px, 0, 0)`;

                    const cardOpacity = isSlidingOut ? 0 : isRestoring ? 0.25 : 1;

                    return (
                      <div
                        key={item.id}
                        style={{
                          gridTemplateRows: isCollapsing ? '0fr' : '1fr',
                          opacity: isCollapsing ? 0 : 1,
                          transition:
                            'grid-template-rows 440ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms cubic-bezier(0.22, 1, 0.36, 1)'
                        }}
                        className="grid overflow-hidden bg-white dark:bg-[#191A20]"
                      >
                        <div className="min-h-0">
                          <div className="relative overflow-hidden bg-white dark:bg-[#191A20]">
                            {/* Latar Merah Dibatasi Hanya pada Area Terbuka di Kanan (Anti Bocor Garis Bawah) */}
                            {shouldShowDeleteTrack && (
                              <div
                                aria-hidden="true"
                                style={{
                                  width: isSlidingOut
                                    ? '100%'
                                    : `${revealedTrackWidth}px`
                                }}
                                className="absolute top-0 right-0 bottom-0 bg-[#BF0B2C] text-white overflow-hidden pointer-events-none"
                              >
                                <div className="absolute inset-y-0 right-0 w-[calc(92*var(--u))] flex items-center justify-end pr-[calc(20*var(--u))]">
                                  <AnimatedTrashHinged
                                    active={isDeleteArmed}
                                    progress={swipeProgress}
                                    className="w-[calc(23*var(--u))] h-[calc(23*var(--u))]"
                                  />
                                </div>
                              </div>
                            )}

                            <div
                              role="button"
                              tabIndex={0}
                              onTouchStart={(e) => handleTouchStart(e, item.id)}
                              onTouchMove={(e) => handleTouchMove(e, item.id)}
                              onTouchEnd={() => handleTouchEnd(item.id)}
                              onTouchCancel={() => handleTouchCancel(item.id)}
                              onClick={(e) => handleItemClick(e, item.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleItemClick(
                                    e as unknown as MouseEvent<HTMLDivElement>,
                                    item.id
                                  );
                                }
                              }}
                              style={{
                                transform: cardTransform,
                                opacity: cardOpacity,
                                transition: isSwipingThis
                                  ? 'none'
                                  : isSlidingOut
                                    ? 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms cubic-bezier(0.22, 1, 0.36, 1), background-color 280ms cubic-bezier(0.22, 1, 0.36, 1)'
                                    : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 360ms cubic-bezier(0.22, 1, 0.36, 1), background-color 280ms cubic-bezier(0.22, 1, 0.36, 1)'
                              }}
                              className={
                                isDesktop
                                  ? `relative z-10 w-full px-6 py-3 flex items-start justify-between gap-4 text-left cursor-pointer will-change-transform ${
                                      isChecked
                                        ? 'bg-[#730217]/[0.06] dark:bg-[#3B1720]'
                                        : isMarkingRead
                                          ? 'bg-[#730217]/[0.05] dark:bg-[#3B1720]/70'
                                          : isUnread
                                            ? 'bg-[#730217]/[0.03] dark:bg-[#202229]'
                                            : 'bg-white dark:bg-[#191A20] hover:bg-[#FAFAFA] dark:hover:bg-[#202229]'
                                    }`
                                  : `relative z-10 w-full px-[calc(16*var(--u))] py-[calc(10.5*var(--u))] flex items-start justify-between gap-[calc(10*var(--u))] text-left will-change-transform ${
                                      isChecked
                                        ? 'bg-[#F7EFF1] dark:bg-[#3B1720]'
                                        : isMarkingRead
                                          ? 'bg-[#F8F2F3] dark:bg-[#3B1720]/70'
                                          : isUnread
                                            ? 'bg-[#FBF7F8] dark:bg-[#202229]'
                                            : 'bg-white dark:bg-[#191A20] active:bg-[#FAFAFA] dark:active:bg-[#202229]'
                                    }`
                              }
                            >
                              <div
                                className={
                                  isDesktop
                                    ? 'flex items-start gap-3.5 min-w-0 flex-1'
                                    : 'flex items-start gap-[calc(11*var(--u))] min-w-0 flex-1'
                                }
                              >
                                {/* Tap Ikon Kiri — 3D Flip Halus (480ms) ke Centang Maroon */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleSelection(item.id);
                                  }}
                                  aria-label={
                                    isChecked
                                      ? language === 'id'
                                        ? 'Batalkan pilihan notifikasi'
                                        : 'Deselect notification'
                                      : language === 'id'
                                        ? 'Pilih notifikasi'
                                        : 'Select notification'
                                  }
                                  style={{ perspective: '400px' }}
                                  className={
                                    isDesktop
                                      ? 'relative w-10 h-10 shrink-0 mt-0.5 cursor-pointer'
                                      : 'relative w-[calc(38*var(--u))] h-[calc(38*var(--u))] shrink-0 mt-[calc(1*var(--u))]'
                                  }
                                >
                                  <span
                                    style={{
                                      transformStyle: 'preserve-3d',
                                      transform: isChecked
                                        ? 'rotateY(180deg)'
                                        : 'rotateY(0deg)',
                                      transition:
                                        'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)'
                                    }}
                                    className="relative block w-full h-full will-change-transform"
                                  >
                                    <span
                                      style={{ backfaceVisibility: 'hidden' }}
                                      className={`absolute inset-0 rounded-full overflow-hidden ${badgeBg} ${badgeText} flex items-center justify-center`}
                                    >
                                      {showNotifImage && imageSrc ? (
                                        <img
                                          src={imageSrc}
                                          alt={item.title[language]}
                                          draggable={false}
                                          decoding="sync"
                                          onError={() =>
                                            setBrokenImages((prev) => ({
                                              ...prev,
                                              [item.kind]: true
                                            }))
                                          }
                                          className="w-full h-full object-contain pointer-events-none select-none"
                                        />
                                      ) : (
                                        <IconComp
                                          className={
                                            isDesktop
                                              ? 'w-4 h-4'
                                              : 'w-[calc(18*var(--u))] h-[calc(18*var(--u))]'
                                          }
                                          strokeWidth={2.1}
                                        />
                                      )}
                                    </span>

                                    <span
                                      style={{
                                        backfaceVisibility: 'hidden',
                                        transform: 'rotateY(180deg)'
                                      }}
                                      className="absolute inset-0 rounded-full bg-[#730217] dark:bg-[#BF0B2C] text-white flex items-center justify-center"
                                    >
                                      <Check
                                        className={
                                          isDesktop
                                            ? 'w-4 h-4'
                                            : 'w-[calc(17*var(--u))] h-[calc(17*var(--u))]'
                                        }
                                        strokeWidth={2.6}
                                      />
                                    </span>
                                  </span>
                                </button>

                                <div className="min-w-0 flex-1">
                                  <p
                                    className={
                                      isDesktop
                                        ? 'text-[13.5px] font-semibold text-[#0F172A] dark:text-[#E7E8EC] leading-snug'
                                        : 'text-[calc(13.5*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] dark:text-[#E7E8EC] leading-snug'
                                    }
                                  >
                                    {item.title[language]}
                                  </p>
                                  <p
                                    className={
                                      isDesktop
                                        ? 'text-xs text-[#64748B] dark:text-[#8D94A3] mt-1 leading-relaxed'
                                        : 'text-[calc(11.5*var(--u))] text-[#64748B] dark:text-[#8D94A3] mt-[calc(2*var(--u))] leading-[1.35]'
                                    }
                                  >
                                    {item.body[language]}
                                  </p>
                                </div>
                              </div>

                              <div
                                className={
                                  isDesktop
                                    ? 'flex items-center gap-2 shrink-0 pt-0.5 tabular-nums'
                                    : 'flex items-center gap-[calc(6*var(--u))] shrink-0 pt-[calc(1*var(--u))] tabular-nums'
                                }
                              >
                                <span
                                  className={
                                    isDesktop
                                      ? 'text-xs text-[#64748B] dark:text-[#8D94A3]'
                                      : 'text-[calc(11*var(--u))] text-[#64748B] dark:text-[#8D94A3]'
                                  }
                                >
                                  {item.timeLabel}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className={
                                    isDesktop
                                      ? `w-2 h-2 rounded-full bg-[#BF0B2C] dark:bg-[#F07178] shrink-0 transition-[transform,opacity] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                          isUnread
                                            ? 'opacity-100 scale-100'
                                            : 'opacity-0 scale-50'
                                        }`
                                      : `w-[calc(7.5*var(--u))] h-[calc(7.5*var(--u))] rounded-full bg-[#BF0B2C] dark:bg-[#F07178] shrink-0 transition-[transform,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                          isUnread
                                            ? 'opacity-100 scale-100'
                                            : 'opacity-0 scale-50'
                                        }`
                                  }
                                />
                              </div>
                            </div>
                          </div>

                          {showDivider && (
                            <div
                              aria-hidden="true"
                              className="h-px w-full bg-[#F1F5F9] dark:bg-[#292B33]"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Floating Bar Gabungan: Jumlah Dipilih + Pilih/Batal Semua + Aksi */}
      {shouldRenderBar && (
        <div
          style={
            isDesktop
              ? undefined
              : {
                  bottom: 'calc(16 * var(--u) + var(--sab))'
                }
          }
          className={
            isDesktop
              ? `fixed bottom-6 left-1/2 -translate-x-1/2 z-40 rounded-full bg-white dark:bg-[#191A20] shadow-[0_8px_24px_rgba(15,23,42,0.12)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)] px-4 py-2 flex items-center gap-4 transition-[transform,opacity] duration-280 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isBarClosing
                    ? 'opacity-0 translate-y-4'
                    : 'opacity-100 translate-y-0 animate-mk-enter'
                }`
              : `fixed inset-x-[calc(16*var(--u))] z-40 max-w-[648px] mx-auto rounded-full bg-white dark:bg-[#191A20] shadow-[0_8px_24px_rgba(15,23,42,0.12)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)] px-[calc(14*var(--u))] py-[calc(8*var(--u))] flex items-center justify-between gap-[calc(8*var(--u))] transition-[transform,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isBarClosing
                    ? 'opacity-0 translate-y-[calc(16*var(--u))]'
                    : 'opacity-100 translate-y-0 animate-mk-enter'
                }`
          }
        >
          <div className="flex items-center gap-[calc(8*var(--u))] min-w-0">
            <span
              className={
                isDesktop
                  ? 'text-xs font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums shrink-0'
                  : 'text-[calc(12*var(--u))] font-bold text-[#0F172A] dark:text-[#E7E8EC] tabular-nums shrink-0'
              }
            >
              {language === 'id'
                ? `${displaySelectedCount} Dipilih`
                : `${displaySelectedCount} Selected`}
            </span>

            <button
              type="button"
              onClick={toggleSelectAll}
              className={
                isDesktop
                  ? 'text-xs font-semibold text-[#730217] dark:text-[#E06A7D] px-2.5 py-1 rounded-full hover:bg-[#730217]/[0.06] dark:hover:bg-[#3B1720] transition-[transform,background-color] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer shrink-0'
                  : 'text-[calc(11*var(--u))] font-semibold text-[#730217] dark:text-[#E06A7D] px-[calc(8*var(--u))] py-[calc(4*var(--u))] rounded-full active:bg-[#730217]/[0.06] dark:active:bg-[#3B1720] transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 shrink-0'
              }
            >
              {allSelected
                ? language === 'id'
                  ? 'Batal Semua'
                  : 'Deselect All'
                : language === 'id'
                  ? 'Pilih Semua'
                  : 'Select All'}
            </button>
          </div>

          <div className="flex items-center gap-[calc(6*var(--u))] shrink-0">
            <button
              type="button"
              onClick={handleMarkSelectedAsRead}
              aria-label={
                language === 'id' ? 'Tandai sudah dibaca' : 'Mark as read'
              }
              className={
                isDesktop
                  ? 'w-9 h-9 rounded-full bg-[#FAFAFA] dark:bg-[#202229] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center hover:bg-[#730217]/[0.08] dark:hover:bg-[#3B1720] transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 cursor-pointer'
                  : 'w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#FAFAFA] dark:bg-[#202229] text-[#730217] dark:text-[#E06A7D] flex items-center justify-center transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90'
              }
            >
              <CheckCheck
                className={
                  isDesktop
                    ? 'w-4 h-4'
                    : 'w-[calc(16*var(--u))] h-[calc(16*var(--u))]'
                }
              />
            </button>

            {onDeleteNotifications && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                aria-label={
                  language === 'id'
                    ? `Hapus ${displaySelectedCount} notifikasi`
                    : `Delete ${displaySelectedCount} notifications`
                }
                className={
                  isDesktop
                    ? 'w-9 h-9 rounded-full bg-[#730217] dark:bg-[#BF0B2C] text-white flex items-center justify-center hover:bg-[#BF0B2C] transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 cursor-pointer'
                    : 'w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#730217] dark:bg-[#BF0B2C] text-white flex items-center justify-center active:bg-[#BF0B2C] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90'
                }
              >
                <Trash2
                  className={
                    isDesktop
                      ? 'w-[19px] h-[19px]'
                      : 'w-[calc(19*var(--u))] h-[calc(19*var(--u))]'
                  }
                  strokeWidth={2.1}
                />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toast / Snackbar Smooth + Bar Hitung Mundur (Posisi Proporsional di Atas Gesture Bar) */}
      {snackbar && (
        <div
          key={snackbar.id}
          style={
            isDesktop
              ? {
                  transform:
                    isSnackbarEntered && !isSnackbarClosing
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, 16px, 0)',
                  opacity: isSnackbarEntered && !isSnackbarClosing ? 1 : 0,
                  transition: `transform ${
                    isSnackbarClosing ? SNACKBAR_EXIT_MS : SNACKBAR_ENTER_MS
                  }ms ${
                    isSnackbarClosing
                      ? 'cubic-bezier(0.32, 0.72, 0, 1)'
                      : 'cubic-bezier(0.22, 1, 0.36, 1)'
                  }, opacity ${
                    isSnackbarClosing ? SNACKBAR_EXIT_MS : SNACKBAR_ENTER_MS
                  }ms ${
                    isSnackbarClosing
                      ? 'cubic-bezier(0.32, 0.72, 0, 1)'
                      : 'cubic-bezier(0.22, 1, 0.36, 1)'
                  }`
                }
              : {
                  bottom: 'calc(34 * var(--u) + var(--sab))',
                  transform:
                    isSnackbarEntered && !isSnackbarClosing
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(0, calc(16 * var(--u)), 0)',
                  opacity: isSnackbarEntered && !isSnackbarClosing ? 1 : 0,
                  transition: `transform ${
                    isSnackbarClosing ? SNACKBAR_EXIT_MS : SNACKBAR_ENTER_MS
                  }ms ${
                    isSnackbarClosing
                      ? 'cubic-bezier(0.32, 0.72, 0, 1)'
                      : 'cubic-bezier(0.22, 1, 0.36, 1)'
                  }, opacity ${
                    isSnackbarClosing ? SNACKBAR_EXIT_MS : SNACKBAR_ENTER_MS
                  }ms ${
                    isSnackbarClosing
                      ? 'cubic-bezier(0.32, 0.72, 0, 1)'
                      : 'cubic-bezier(0.22, 1, 0.36, 1)'
                  }`
                }
          }
          className={
            isDesktop
              ? 'fixed bottom-6 right-6 z-50 max-w-sm w-[calc(100%-3rem)] rounded-[10px] bg-[#0F172A] dark:bg-[#202229] text-white overflow-hidden shadow-[0_6px_20px_rgba(15,23,42,0.16)] will-change-[transform,opacity]'
              : 'fixed inset-x-[calc(16*var(--u))] z-50 max-w-[648px] mx-auto rounded-[calc(8*var(--u))] bg-[#0F172A] dark:bg-[#202229] text-white overflow-hidden shadow-[0_6px_20px_rgba(15,23,42,0.16)] will-change-[transform,opacity]'
          }
        >
          <div
            className={
              isDesktop
                ? 'px-4 py-3 flex items-center justify-between gap-3'
                : 'px-[calc(14*var(--u))] py-[calc(10*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]'
            }
          >
            <span
              className={
                isDesktop
                  ? 'text-xs font-medium text-white truncate'
                  : 'text-[calc(12*var(--u))] font-medium text-white truncate'
              }
            >
              {snackbar.message}
            </span>
            {canUndoSnackbar && (
              <button
                type="button"
                onClick={handleUndo}
                className={
                  isDesktop
                    ? 'text-xs font-semibold text-[#F28C0F] hover:opacity-85 transition-opacity shrink-0 cursor-pointer'
                    : 'text-[calc(12*var(--u))] font-semibold text-[#F28C0F] px-[calc(6*var(--u))] py-[calc(4*var(--u))] -mr-[calc(6*var(--u))] active:opacity-70 transition-opacity shrink-0'
                }
              >
                {undoLabel}
              </button>
            )}
          </div>

          <div className="w-full h-[2.5px] bg-white/10">
            <div
              style={{
                transform: countdownActive ? 'scaleX(0)' : 'scaleX(1)',
                transformOrigin: 'left center',
                transition: countdownActive
                  ? `transform ${SNACKBAR_DURATION_MS}ms linear`
                  : 'none'
              }}
              className="h-full w-full bg-[#F28C0F] will-change-transform"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default NotifikasiPage;

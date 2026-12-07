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
  ListChecks,
  ShieldAlert,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  Wallet,
  X
} from 'lucide-react';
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
  onDeleteNotifications?: (notificationIds: string[]) => MyKasNotification[];
  onRestoreNotifications?: (restored: MyKasNotification[]) => void;
}

const SWIPE_DELETE_THRESHOLD = -64;
const FLOATING_BAR_EXIT_MS = 420;
const SNACKBAR_DURATION_MS = 4500;
const SNACKBAR_EXIT_MS = 320;

function getNotificationVisual(kind: MyKasNotificationKind) {
  switch (kind) {
    case 'recurring_reminder':
    case 'bill_due_soon':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.12]',
        badgeText: 'text-[#D97706]',
        Icon: CalendarClock
      };
    case 'recurring_failed':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.10]',
        badgeText: 'text-[#BF0B2C]',
        Icon: CalendarClock
      };
    case 'budget_warning':
    case 'budget_critical':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.12]',
        badgeText: 'text-[#D97706]',
        Icon: AlertTriangle
      };
    case 'budget_depleted':
    case 'budget_exceeded':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.10]',
        badgeText: 'text-[#BF0B2C]',
        Icon: Wallet
      };
    case 'budget_evaluation_reminder':
      return {
        badgeBg: 'bg-[#730217]/[0.08]',
        badgeText: 'text-[#730217]',
        Icon: CalendarClock
      };
    case 'monthly_spending_increase':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.12]',
        badgeText: 'text-[#D97706]',
        Icon: TrendingUp
      };
    case 'goal_achieved':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.14]',
        badgeText: 'text-[#D97706]',
        Icon: Trophy
      };
    case 'goal_approaching':
    case 'goal_near_complete':
    case 'goal_schedule_reminder':
    case 'goal_at_risk':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.10]',
        badgeText: 'text-[#BF0B2C]',
        Icon: Target
      };
    case 'monthly_report_available':
      return {
        badgeBg: 'bg-[#730217]/[0.08]',
        badgeText: 'text-[#730217]',
        Icon: FileBarChart2
      };
    case 'new_device_login':
      return {
        badgeBg: 'bg-[#730217]/[0.08]',
        badgeText: 'text-[#730217]',
        Icon: Laptop
      };
    case 'security_alert':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.10]',
        badgeText: 'text-[#BF0B2C]',
        Icon: ShieldAlert
      };
    case 'sync_success':
      return {
        badgeBg: 'bg-[#059669]/[0.10]',
        badgeText: 'text-[#059669]',
        Icon: CloudUpload
      };
    case 'sync_failed':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.10]',
        badgeText: 'text-[#BF0B2C]',
        Icon: CloudOff
      };
    default:
      return {
        badgeBg: 'bg-[#730217]/[0.08]',
        badgeText: 'text-[#730217]',
        Icon: Bell
      };
  }
}

export const NotifikasiPage: React.FC<NotifikasiPageProps> = ({
  notifications,
  isDesktop = false,
  onBack,
  onMarkAsRead,
  onMarkAllAsRead,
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
  const [swipeOffsets, setSwipeOffsets] = useState<Record<string, number>>({});
  const [activeSwipeId, setActiveSwipeId] = useState<string | null>(null);
  const [slidingOutIds, setSlidingOutIds] = useState<string[]>([]);
  const [collapsingIds, setCollapsingIds] = useState<string[]>([]);

  const [snackbar, setSnackbar] = useState<{
    id: number;
    message: string;
    deleted: MyKasNotification[];
  } | null>(null);
  const [isSnackbarClosing, setIsSnackbarClosing] = useState(false);
  const [countdownActive, setCountdownActive] = useState(false);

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
  const snackbarCountdownRafRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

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
    if (snackbarCountdownRafRef.current !== null) {
      window.cancelAnimationFrame(snackbarCountdownRafRef.current);
      snackbarCountdownRafRef.current = null;
    }
  }, []);

  const dismissSnackbar = useCallback(() => {
    if (snackbarAutoTimerRef.current !== null) {
      window.clearTimeout(snackbarAutoTimerRef.current);
      snackbarAutoTimerRef.current = null;
    }
    if (snackbarCountdownRafRef.current !== null) {
      window.cancelAnimationFrame(snackbarCountdownRafRef.current);
      snackbarCountdownRafRef.current = null;
    }
    setCountdownActive(false);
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
    (message: string, deleted: MyKasNotification[]) => {
      clearSnackbarTimers();
      setIsSnackbarClosing(false);
      setCountdownActive(false);
      setSnackbar({ id: Date.now(), message, deleted });

      snackbarCountdownRafRef.current = window.requestAnimationFrame(() => {
        snackbarCountdownRafRef.current = window.requestAnimationFrame(() => {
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

  const groupedSections = useMemo(() => {
    const sorted = [...notifications].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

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
  const isFloatingBarVisible = isSelectionMode;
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

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setIsSelectionMode(false);
  }, []);

  const enterSelectionModeByIcon = () => {
    triggerHaptic(8);
    setIsSelectionMode(true);
  };

  const toggleSelection = useCallback((id: string) => {
    triggerHaptic(8);
    setIsSelectionMode(true);
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((itemId) => itemId !== id)
        : [...prev, id]
    );
  }, []);

  const toggleSelectAll = () => {
    triggerHaptic(10);
    if (allSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(notifications.map((item) => item.id));
    setIsSelectionMode(true);
  };

  const handleSingleMarkRead = (id: string) => {
    const target = notifications.find((item) => item.id === id);
    if (!target || target.isRead) {
      triggerHaptic(5);
      return;
    }

    triggerHaptic(8);
    setMarkingReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    onMarkAsRead(id);

    scheduleTimer(() => {
      setMarkingReadIds((prev) => prev.filter((itemId) => itemId !== id));
    }, 680);
  };

  const handleMarkAll = () => {
    if (unreadCount === 0) return;
    const unreadTargets = notifications.filter((item) => !item.isRead);
    if (unreadTargets.length === 0) return;

    triggerHaptic(12);
    setMarkingReadIds(unreadTargets.map((item) => item.id));

    unreadTargets.forEach((item, index) => {
      const delay = Math.min(index * 75, 420);
      scheduleTimer(() => {
        onMarkAsRead(item.id);
      }, delay);
    });

    scheduleTimer(() => {
      setMarkingReadIds([]);
    }, 820);

    showSnackbar(
      language === 'id'
        ? `${unreadTargets.length} notifikasi ditandai sudah dibaca`
        : `${unreadTargets.length} notifications marked as read`,
      []
    );
  };

  const handleMarkSelectedAsRead = () => {
    const targets = notifications.filter(
      (item) => selectedIds.includes(item.id) && !item.isRead
    );

    if (targets.length === 0) {
      clearSelection();
      return;
    }

    triggerHaptic(10);
    setMarkingReadIds(targets.map((item) => item.id));

    targets.forEach((item, index) => {
      const delay = Math.min(index * 75, 380);
      scheduleTimer(() => {
        onMarkAsRead(item.id);
      }, delay);
    });

    scheduleTimer(() => {
      setMarkingReadIds([]);
    }, 860);

    showSnackbar(
      language === 'id'
        ? `${targets.length} notifikasi ditandai sudah dibaca`
        : `${targets.length} notifications marked as read`,
      []
    );

    clearSelection();
  };

  const finishDeletion = useCallback(
    (ids: string[], message: string) => {
      const removed = onDeleteNotifications?.(ids) ?? [];
      setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
      setIsSelectionMode(false);
      setSwipeOffsets((current) => {
        const next = { ...current };
        ids.forEach((id) => {
          delete next[id];
        });
        swipeOffsetRef.current = next;
        return next;
      });
      setActiveSwipeId(null);
      setSlidingOutIds((current) => current.filter((id) => !ids.includes(id)));
      setCollapsingIds((current) => current.filter((id) => !ids.includes(id)));

      if (removed.length > 0) {
        showSnackbar(message, removed);
      }
    },
    [onDeleteNotifications, showSnackbar]
  );

  const animateAndDelete = useCallback(
    (ids: string[], message: string, isSwipe = false) => {
      if (ids.length === 0 || !onDeleteNotifications) return;

      setSlidingOutIds((current) => [...new Set([...current, ...ids])]);

      scheduleTimer(
        () => {
          setCollapsingIds((current) => [...new Set([...current, ...ids])]);
        },
        isSwipe ? 180 : 120
      );

      scheduleTimer(
        () => {
          finishDeletion(ids, message);
          suppressClickRef.current = false;
        },
        isSwipe ? 540 : 480
      );
    },
    [finishDeletion, onDeleteNotifications, scheduleTimer]
  );

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const idsToDelete = [...selectedIds];
    triggerHaptic([10, 20]);
    setIsSelectionMode(false);
    animateAndDelete(
      idsToDelete,
      language === 'id'
        ? `${idsToDelete.length} notifikasi dihapus`
        : `${idsToDelete.length} notifications deleted`,
      false
    );
  };

  const updateSwipeOffset = (id: string, rawDeltaX: number) => {
    let nextOffset = Math.min(0, rawDeltaX);
    if (nextOffset < -88) {
      nextOffset = -88 + (nextOffset + 88) * 0.35;
    }
    nextOffset = Math.max(-150, nextOffset);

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
      suppressClickRef.current = true;
      animateAndDelete(
        [id],
        language === 'id'
          ? '1 notifikasi dihapus'
          : '1 notification deleted',
        true
      );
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
    if (!snackbar || snackbar.deleted.length === 0 || !onRestoreNotifications) {
      dismissSnackbar();
      return;
    }
    triggerHaptic(10);
    onRestoreNotifications(snackbar.deleted);
    dismissSnackbar();
  };

  useEffect(() => {
    return () => {
      clearSnackbarTimers();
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

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="min-h-dvh bg-[#FAFAFA] text-[#0F172A] select-none"
    >
      {/* Header Maroon Solid — Tombol Back Tanpa Container */}
      <header
        style={
          isDesktop
            ? undefined
            : { paddingTop: 'calc(10 * var(--u) + var(--sat))' }
        }
        className="sticky top-0 z-30 bg-[#730217] text-white"
      >
        <div
          className={
            isDesktop
              ? 'max-w-4xl mx-auto px-6 h-14 flex items-center justify-between gap-4'
              : 'max-w-[680px] mx-auto px-[calc(16*var(--u))] pb-[calc(10*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]'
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
                  onBack();
                }
              }}
              aria-label={
                isSelectionMode
                  ? language === 'id'
                    ? 'Keluar dari mode pilih'
                    : 'Exit selection mode'
                  : language === 'id'
                    ? 'Kembali'
                    : 'Back'
              }
              className={
                isDesktop
                  ? 'p-1 text-white hover:opacity-80 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 cursor-pointer shrink-0'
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
                  : 'text-[calc(16.5*var(--u))] font-semibold tracking-[-0.015em] text-white truncate'
              }
            >
              {language === 'id' ? 'Notifikasi' : 'Notifications'}
            </h1>
          </div>

          <div className="flex items-center gap-[calc(10*var(--u))] shrink-0">
            {!isSelectionMode && (
              <>
                <button
                  type="button"
                  onClick={handleMarkAll}
                  disabled={unreadCount === 0}
                  className={
                    isDesktop
                      ? `text-xs font-medium transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                          unreadCount > 0
                            ? 'text-white hover:opacity-85 cursor-pointer'
                            : 'text-white/50 cursor-default'
                        }`
                      : `text-[calc(12*var(--u))] font-medium transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                          unreadCount > 0
                            ? 'text-white active:opacity-70'
                            : 'text-white/50'
                        }`
                  }
                >
                  {language === 'id'
                    ? `Baca Semua (${unreadCount})`
                    : `Read All (${unreadCount})`}
                </button>

                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={enterSelectionModeByIcon}
                    aria-label={
                      language === 'id' ? 'Mode pilih' : 'Selection mode'
                    }
                    className={
                      isDesktop
                        ? 'p-1 text-white/90 hover:text-white transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 cursor-pointer'
                        : 'p-[calc(3*var(--u))] -mr-[calc(3*var(--u))] text-white/90 active:text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90'
                    }
                  >
                    <ListChecks
                      className={
                        isDesktop
                          ? 'w-4 h-4'
                          : 'w-[calc(18*var(--u))] h-[calc(18*var(--u))]'
                      }
                      strokeWidth={2.1}
                    />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Daftar Notifikasi Compact Edge-to-Edge Terkelompok per Tanggal */}
      <main
        style={
          isDesktop
            ? undefined
            : {
                paddingBottom: 'calc(92 * var(--u) + var(--sab))'
              }
        }
        className={
          isDesktop
            ? 'max-w-4xl mx-auto py-3 space-y-3 animate-mk-enter'
            : 'max-w-[680px] mx-auto pt-[calc(6*var(--u))] space-y-[calc(8*var(--u))] animate-mk-enter'
        }
      >
        {groupedSections.length === 0 ? (
          <div
            className={
              isDesktop
                ? 'py-16 px-6 text-center space-y-2 opacity-80'
                : 'py-[calc(44*var(--u))] px-[calc(16*var(--u))] text-center space-y-[calc(6*var(--u))] opacity-80'
            }
          >
            <div
              className={
                isDesktop
                  ? 'w-12 h-12 rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#94A3B8] flex items-center justify-center mx-auto'
                  : 'w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#94A3B8] flex items-center justify-center mx-auto'
              }
            >
              <CheckCheck
                className={
                  isDesktop
                    ? 'w-5 h-5'
                    : 'w-[calc(19*var(--u))] h-[calc(19*var(--u))]'
                }
              />
            </div>
            <p
              className={
                isDesktop
                  ? 'text-sm font-semibold text-[#64748B]'
                  : 'text-[calc(13*var(--u))] font-semibold text-[#64748B]'
              }
            >
              {language === 'id' ? 'Belum Ada Notifikasi' : 'No Notifications'}
            </p>
            <p
              className={
                isDesktop
                  ? 'text-xs text-[#94A3B8]'
                  : 'text-[calc(11*var(--u))] text-[#94A3B8]'
              }
            >
              {language === 'id'
                ? 'Notifikasi penting terkait anggaran, target, dan akun akan muncul di sini.'
                : 'Important notifications for budgets, goals, and account will appear here.'}
            </p>
          </div>
        ) : (
          groupedSections.map((group) => (
            <section
              key={group.dateKey}
              className={
                isDesktop ? 'space-y-1' : 'space-y-[calc(2*var(--u))]'
              }
            >
              <h2
                className={
                  isDesktop
                    ? 'text-xs font-semibold text-[#64748B] px-6'
                    : 'text-[calc(11.5*var(--u))] font-semibold text-[#64748B] px-[calc(16*var(--u))]'
                }
              >
                {group.dateLabel}
              </h2>

              <div className="w-full bg-white">
                {group.items.map((item, idx) => {
                  const { badgeBg, badgeText, Icon: IconComp } =
                    getNotificationVisual(item.kind);
                  const isUnread = !item.isRead;
                  const isChecked = selectedIds.includes(item.id);
                  const isMarkingRead = markingReadIds.includes(item.id);
                  const isSlidingOut = slidingOutIds.includes(item.id);
                  const isCollapsing = collapsingIds.includes(item.id);
                  const isSwipingThis = activeSwipeId === item.id;
                  const rawOffset = swipeOffsets[item.id] ?? 0;
                  const offset = isSlidingOut ? -240 : rawOffset;
                  const swipeProgress = Math.min(
                    1,
                    Math.abs(rawOffset) / Math.abs(SWIPE_DELETE_THRESHOLD)
                  );
                  const shouldShowDeleteTrack =
                    !isDesktop &&
                    (isSwipingThis || isSlidingOut) &&
                    rawOffset < -1;
                  const showDivider = idx < group.items.length - 1;

                  return (
                    <div
                      key={item.id}
                      style={{
                        gridTemplateRows: isCollapsing ? '0fr' : '1fr',
                        opacity: isCollapsing ? 0 : 1,
                        transition:
                          'grid-template-rows 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)'
                      }}
                      className="grid overflow-hidden"
                    >
                      <div className="relative min-h-0 overflow-hidden bg-white">
                        {shouldShowDeleteTrack && (
                          <div
                            aria-hidden="true"
                            className="absolute inset-y-0 right-0 w-24 bg-[#BF0B2C] text-white flex items-center justify-end pr-[calc(18*var(--u))] pointer-events-none"
                          >
                            <Trash2
                              style={{
                                transform: `scale(${
                                  0.78 + swipeProgress * 0.28
                                })`
                              }}
                              className="w-[calc(17*var(--u))] h-[calc(17*var(--u))] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                            />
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
                            transform: isSlidingOut
                              ? 'translate3d(-100%, 0, 0)'
                              : isMarkingRead
                                ? `translate3d(${offset}px, 0, 0) scale(0.992)`
                                : `translate3d(${offset}px, 0, 0) scale(1)`,
                            opacity: isSlidingOut ? 0 : 1,
                            transition: isSwipingThis
                              ? 'none'
                              : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms cubic-bezier(0.22, 1, 0.36, 1), background-color 520ms cubic-bezier(0.22, 1, 0.36, 1)'
                          }}
                          className={
                            isDesktop
                              ? `relative z-10 w-full px-6 py-2.5 flex items-start justify-between gap-4 text-left cursor-pointer will-change-transform active:scale-[0.994] ${
                                  isChecked
                                    ? 'bg-[#730217]/[0.06]'
                                    : isMarkingRead
                                      ? 'bg-[#730217]/[0.05]'
                                      : isUnread
                                        ? 'bg-[#730217]/[0.03]'
                                        : 'bg-white hover:bg-[#FAFAFA]'
                                } ${showDivider ? 'border-b border-[#F1F5F9]' : ''}`
                              : `relative z-10 w-full px-[calc(16*var(--u))] py-[calc(8*var(--u))] flex items-start justify-between gap-[calc(10*var(--u))] text-left will-change-transform active:scale-[0.99] ${
                                  isChecked
                                    ? 'bg-[#730217]/[0.06]'
                                    : isMarkingRead
                                      ? 'bg-[#730217]/[0.05]'
                                      : isUnread
                                        ? 'bg-[#730217]/[0.03]'
                                        : 'bg-white active:bg-[#FAFAFA]'
                                } ${showDivider ? 'border-b border-[#F1F5F9]' : ''}`
                          }
                        >
                          <div
                            className={
                              isDesktop
                                ? 'flex items-start gap-3 min-w-0 flex-1'
                                : 'flex items-start gap-[calc(10*var(--u))] min-w-0 flex-1'
                            }
                          >
                            {isSelectionMode && (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isChecked}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSelection(item.id);
                                }}
                                className={
                                  isDesktop
                                    ? `mt-2 w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-[transform,background-color,border-color] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 ${
                                        isChecked
                                          ? 'bg-[#730217] border-[#730217] text-white scale-100'
                                          : 'bg-white border-[#CBD5E1] text-transparent'
                                      }`
                                    : `mt-[calc(8*var(--u))] w-[calc(18*var(--u))] h-[calc(18*var(--u))] rounded-[calc(5*var(--u))] border flex items-center justify-center shrink-0 transition-[transform,background-color,border-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 ${
                                        isChecked
                                          ? 'bg-[#730217] border-[#730217] text-white scale-100'
                                          : 'bg-white border-[#CBD5E1] text-transparent'
                                      }`
                                }
                              >
                                <Check
                                  className={
                                    isDesktop
                                      ? 'w-3 h-3'
                                      : 'w-[calc(11*var(--u))] h-[calc(11*var(--u))]'
                                  }
                                  strokeWidth={2.6}
                                />
                              </button>
                            )}

                            <span
                              style={{
                                transform: isMarkingRead
                                  ? 'scale(1.08)'
                                  : 'scale(1)',
                                transition:
                                  'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)'
                              }}
                              className={
                                isDesktop
                                  ? `w-9 h-9 rounded-full ${badgeBg} ${badgeText} flex items-center justify-center shrink-0 mt-0.5`
                                  : `w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full ${badgeBg} ${badgeText} flex items-center justify-center shrink-0 mt-[calc(1*var(--u))]`
                              }
                            >
                              <IconComp
                                className={
                                  isDesktop
                                    ? 'w-4 h-4'
                                    : 'w-[calc(16.5*var(--u))] h-[calc(16.5*var(--u))]'
                                }
                                strokeWidth={2.1}
                              />
                            </span>

                            <div className="min-w-0 flex-1">
                              <p
                                className={
                                  isDesktop
                                    ? 'text-[13px] font-semibold text-[#0F172A] leading-snug'
                                    : 'text-[calc(13*var(--u))] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug'
                                }
                              >
                                {item.title[language]}
                              </p>
                              <p
                                className={
                                  isDesktop
                                    ? 'text-xs text-[#64748B] mt-0.5 leading-snug'
                                    : 'text-[calc(11*var(--u))] text-[#64748B] mt-[calc(1*var(--u))] leading-[1.28]'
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
                                  ? 'text-[11px] text-[#64748B]'
                                  : 'text-[calc(10.5*var(--u))] text-[#64748B]'
                              }
                            >
                              {item.timeLabel}
                            </span>
                            <span
                              aria-hidden="true"
                              className={
                                isDesktop
                                  ? `w-2 h-2 rounded-full bg-[#BF0B2C] shrink-0 transition-[transform,opacity] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                      isUnread
                                        ? 'opacity-100 scale-100'
                                        : 'opacity-0 scale-50'
                                    }`
                                  : `w-[calc(7*var(--u))] h-[calc(7*var(--u))] rounded-full bg-[#BF0B2C] shrink-0 transition-[transform,opacity] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                      isUnread
                                        ? 'opacity-100 scale-100'
                                        : 'opacity-0 scale-50'
                                    }`
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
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
              ? `fixed bottom-6 left-1/2 -translate-x-1/2 z-40 rounded-full bg-white shadow-[0_8px_24px_rgba(15,23,42,0.12)] px-4 py-2 flex items-center gap-4 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isBarClosing
                    ? 'opacity-0 translate-y-4'
                    : 'opacity-100 translate-y-0 animate-mk-enter'
                }`
              : `fixed inset-x-[calc(16*var(--u))] z-40 max-w-[648px] mx-auto rounded-full bg-white shadow-[0_8px_24px_rgba(15,23,42,0.12)] px-[calc(14*var(--u))] py-[calc(8*var(--u))] flex items-center justify-between gap-[calc(8*var(--u))] transition-[transform,opacity] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
                  ? 'text-xs font-bold text-[#0F172A] tabular-nums shrink-0'
                  : 'text-[calc(12*var(--u))] font-bold text-[#0F172A] tabular-nums shrink-0'
              }
            >
              {language === 'id'
                ? `${selectedCount} Dipilih`
                : `${selectedCount} Selected`}
            </span>

            <button
              type="button"
              onClick={toggleSelectAll}
              className={
                isDesktop
                  ? 'text-xs font-semibold text-[#730217] px-2.5 py-1 rounded-full hover:bg-[#730217]/[0.06] transition-colors cursor-pointer shrink-0'
                  : 'text-[calc(11*var(--u))] font-semibold text-[#730217] px-[calc(8*var(--u))] py-[calc(4*var(--u))] rounded-full active:bg-[#730217]/[0.06] transition-colors shrink-0'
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
              disabled={selectedCount === 0}
              onClick={handleMarkSelectedAsRead}
              aria-label={
                language === 'id' ? 'Tandai sudah dibaca' : 'Mark as read'
              }
              className={
                isDesktop
                  ? `w-9 h-9 rounded-full bg-[#FAFAFA] text-[#730217] flex items-center justify-center transition-transform duration-200 active:scale-90 ${
                      selectedCount > 0
                        ? 'hover:bg-[#730217]/[0.08] cursor-pointer'
                        : 'opacity-40 cursor-default'
                    }`
                  : `w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#FAFAFA] text-[#730217] flex items-center justify-center transition-transform duration-[240ms] active:scale-90 ${
                      selectedCount > 0 ? '' : 'opacity-40'
                    }`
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
                disabled={selectedCount === 0}
                onClick={handleDeleteSelected}
                aria-label={
                  language === 'id'
                    ? `Hapus ${displaySelectedCount} notifikasi`
                    : `Delete ${displaySelectedCount} notifications`
                }
                className={
                  isDesktop
                    ? `w-9 h-9 rounded-full bg-[#730217] text-white flex items-center justify-center transition-transform duration-200 active:scale-90 ${
                        selectedCount > 0
                          ? 'hover:bg-[#BF0B2C] cursor-pointer'
                          : 'opacity-40 cursor-default'
                      }`
                    : `w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center active:bg-[#BF0B2C] transition-transform duration-[240ms] active:scale-90 ${
                        selectedCount > 0 ? '' : 'opacity-40'
                      }`
                }
              >
                <Trash2
                  className={
                    isDesktop
                      ? 'w-4 h-4'
                      : 'w-[calc(16*var(--u))] h-[calc(16*var(--u))]'
                  }
                />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Toast / Snackbar dengan Animasi Bar Hitung Mundur */}
      {snackbar && !shouldRenderBar && (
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
              ? `fixed bottom-6 right-6 z-40 max-w-sm w-[calc(100%-3rem)] rounded-[10px] bg-[#0F172A] text-white overflow-hidden shadow-[0_6px_20px_rgba(15,23,42,0.16)] transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isSnackbarClosing
                    ? 'opacity-0 translate-y-3'
                    : 'opacity-100 translate-y-0 animate-mk-enter'
                }`
              : `fixed inset-x-[calc(16*var(--u))] z-40 max-w-[648px] mx-auto rounded-[calc(8*var(--u))] bg-[#0F172A] text-white overflow-hidden shadow-[0_6px_20px_rgba(15,23,42,0.16)] transition-[transform,opacity] duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isSnackbarClosing
                    ? 'opacity-0 translate-y-[calc(12*var(--u))]'
                    : 'opacity-100 translate-y-0 animate-mk-enter'
                }`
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
            {onRestoreNotifications && snackbar.deleted.length > 0 && (
              <button
                type="button"
                onClick={handleUndo}
                className={
                  isDesktop
                    ? 'text-xs font-semibold text-[#F28C0F] hover:opacity-85 transition-opacity shrink-0 cursor-pointer'
                    : 'text-[calc(12*var(--u))] font-semibold text-[#F28C0F] active:opacity-70 transition-opacity shrink-0'
                }
              >
                {language === 'id' ? 'URUNGKAN' : 'UNDO'}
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

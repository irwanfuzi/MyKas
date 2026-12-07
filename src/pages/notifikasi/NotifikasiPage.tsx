import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CalendarClock,
  CheckCheck,
  CloudOff,
  CloudUpload,
  FileBarChart2,
  Laptop,
  ShieldAlert,
  Target,
  TrendingUp,
  Trophy,
  Wallet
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
}

function getNotificationVisual(kind: MyKasNotificationKind) {
  switch (kind) {
    case 'recurring_reminder':
    case 'bill_due_soon':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.14]',
        badgeText: 'text-[#D97706]',
        Icon: CalendarClock
      };
    case 'recurring_failed':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.12]',
        badgeText: 'text-[#BF0B2C]',
        Icon: CalendarClock
      };
    case 'budget_warning':
    case 'budget_critical':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.14]',
        badgeText: 'text-[#D97706]',
        Icon: AlertTriangle
      };
    case 'budget_depleted':
    case 'budget_exceeded':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.12]',
        badgeText: 'text-[#BF0B2C]',
        Icon: Wallet
      };
    case 'budget_evaluation_reminder':
      return {
        badgeBg: 'bg-[#730217]/[0.10]',
        badgeText: 'text-[#730217]',
        Icon: CalendarClock
      };
    case 'monthly_spending_increase':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.14]',
        badgeText: 'text-[#D97706]',
        Icon: TrendingUp
      };
    case 'goal_achieved':
      return {
        badgeBg: 'bg-[#F28C0F]/[0.16]',
        badgeText: 'text-[#D97706]',
        Icon: Trophy
      };
    case 'goal_approaching':
    case 'goal_near_complete':
    case 'goal_schedule_reminder':
    case 'goal_at_risk':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.11]',
        badgeText: 'text-[#BF0B2C]',
        Icon: Target
      };
    case 'monthly_report_available':
      return {
        badgeBg: 'bg-[#730217]/[0.10]',
        badgeText: 'text-[#730217]',
        Icon: FileBarChart2
      };
    case 'new_device_login':
      return {
        badgeBg: 'bg-[#730217]/[0.10]',
        badgeText: 'text-[#730217]',
        Icon: Laptop
      };
    case 'security_alert':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.12]',
        badgeText: 'text-[#BF0B2C]',
        Icon: ShieldAlert
      };
    case 'sync_success':
      return {
        badgeBg: 'bg-[#059669]/[0.12]',
        badgeText: 'text-[#059669]',
        Icon: CloudUpload
      };
    case 'sync_failed':
      return {
        badgeBg: 'bg-[#BF0B2C]/[0.12]',
        badgeText: 'text-[#BF0B2C]',
        Icon: CloudOff
      };
    default:
      return {
        badgeBg: 'bg-[#730217]/[0.10]',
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
  onMarkAllAsRead
}) => {
  const { language } = useAppLanguage();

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

  const handleItemPress = (item: MyKasNotification) => {
    if (!item.isRead) {
      triggerHaptic(8);
      onMarkAsRead(item.id);
    }
  };

  const handleMarkAll = () => {
    if (unreadCount <= 0) return;
    triggerHaptic(12);
    onMarkAllAsRead();
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={
        isDesktop
          ? 'min-h-dvh bg-[#FAFAFA] text-[#0F172A] select-none'
          : 'min-h-dvh bg-[#FAFAFA] text-[#0F172A] select-none'
      }
    >
      {/* Header Maroon Solid (Sesuai Referensi) */}
      <header
        style={
          isDesktop
            ? undefined
            : { paddingTop: 'calc(12 * var(--u) + var(--sat))' }
        }
        className="sticky top-0 z-30 bg-[#730217] text-white"
      >
        <div
          className={
            isDesktop
              ? 'max-w-4xl mx-auto px-6 h-16 flex items-center justify-between gap-4'
              : 'max-w-[680px] mx-auto px-[calc(16*var(--u))] pb-[calc(12*var(--u))] flex items-center justify-between gap-[calc(10*var(--u))]'
          }
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onBack();
              }}
              aria-label={language === 'id' ? 'Kembali' : 'Back'}
              className={
                isDesktop
                  ? 'w-9 h-9 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center text-white transition-transform duration-200 active:scale-95 shrink-0'
                  : 'w-[calc(34*var(--u))] h-[calc(34*var(--u))] rounded-[calc(8*var(--u))] bg-white/10 active:bg-white/15 flex items-center justify-center text-white transition-transform duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 shrink-0'
              }
            >
              <ArrowLeft
                className={
                  isDesktop
                    ? 'w-4 h-4'
                    : 'w-[calc(18*var(--u))] h-[calc(18*var(--u))]'
                }
                strokeWidth={2.2}
              />
            </button>

            <h1
              className={
                isDesktop
                  ? 'text-lg font-semibold tracking-tight text-white truncate'
                  : 'text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate'
              }
            >
              {language === 'id' ? 'Notifikasi' : 'Notifications'}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleMarkAll}
            disabled={unreadCount === 0}
            className={
              isDesktop
                ? `text-sm font-medium transition-opacity duration-200 shrink-0 ${
                    unreadCount > 0
                      ? 'text-white hover:opacity-85 cursor-pointer'
                      : 'text-white/50 cursor-default'
                  }`
                : `text-[calc(12.5*var(--u))] font-medium transition-opacity duration-[240ms] shrink-0 ${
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
        </div>
      </header>

      {/* Daftar Notifikasi Terkelompok per Tanggal */}
      <main
        style={
          isDesktop
            ? undefined
            : {
                paddingBottom: 'calc(28 * var(--u) + var(--sab))'
              }
        }
        className={
          isDesktop
            ? 'max-w-4xl mx-auto px-6 py-6 space-y-6'
            : 'max-w-[680px] mx-auto px-[calc(16*var(--u))] pt-[calc(14*var(--u))] space-y-[calc(18*var(--u))]'
        }
      >
        {groupedSections.length === 0 ? (
          <div
            className={
              isDesktop
                ? 'py-16 text-center space-y-2 opacity-80'
                : 'py-[calc(44*var(--u))] text-center space-y-[calc(6*var(--u))] opacity-80'
            }
          >
            <div
              className={
                isDesktop
                  ? 'w-12 h-12 rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#94A3B8] flex items-center justify-center mx-auto'
                  : 'w-[calc(44*var(--u))] h-[calc(44*var(--u))] rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.03)] text-[#94A3B8] flex items-center justify-center mx-auto'
              }
            >
              <CheckCheck
                className={
                  isDesktop
                    ? 'w-5 h-5'
                    : 'w-[calc(20*var(--u))] h-[calc(20*var(--u))]'
                }
              />
            </div>
            <p
              className={
                isDesktop
                  ? 'text-sm font-semibold text-[#64748B]'
                  : 'text-[calc(13.5*var(--u))] font-semibold text-[#64748B]'
              }
            >
              {language === 'id' ? 'Belum Ada Notifikasi' : 'No Notifications'}
            </p>
            <p
              className={
                isDesktop
                  ? 'text-xs text-[#94A3B8]'
                  : 'text-[calc(11.5*var(--u))] text-[#94A3B8]'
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
                isDesktop ? 'space-y-2.5' : 'space-y-[calc(8*var(--u))]'
              }
            >
              <h2
                className={
                  isDesktop
                    ? 'text-xs font-semibold text-[#475569] px-1'
                    : 'text-[calc(12.5*var(--u))] font-semibold text-[#1E293B] px-[calc(2*var(--u))]'
                }
              >
                {group.dateLabel}
              </h2>

              <div
                className={
                  isDesktop
                    ? 'bg-white rounded-[10px] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden'
                    : 'bg-white rounded-[calc(10*var(--u))] shadow-[0_1px_4px_rgba(15,23,42,0.03)] overflow-hidden'
                }
              >
                {group.items.map((item, idx) => {
                  const { badgeBg, badgeText, Icon: IconComp } =
                    getNotificationVisual(item.kind);
                  const isUnread = !item.isRead;
                  const showDivider = idx < group.items.length - 1;

                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleItemPress(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleItemPress(item);
                        }
                      }}
                      className={
                        isDesktop
                          ? `w-full px-5 py-3.5 flex items-start justify-between gap-4 text-left cursor-pointer transition-colors duration-200 ${
                              isUnread
                                ? 'bg-[#730217]/[0.04]'
                                : 'bg-white hover:bg-[#FAFAFA]'
                            } ${showDivider ? 'border-b border-[#F1F5F9]' : ''}`
                          : `w-full px-[calc(13*var(--u))] py-[calc(11*var(--u))] flex items-start justify-between gap-[calc(10*var(--u))] text-left transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] ${
                              isUnread
                                ? 'bg-[#730217]/[0.04]'
                                : 'bg-white'
                            } ${showDivider ? 'border-b border-[#F1F5F9]' : ''}`
                      }
                    >
                      <div
                        className={
                          isDesktop
                            ? 'flex items-start gap-3.5 min-w-0 flex-1'
                            : 'flex items-start gap-[calc(11*var(--u))] min-w-0 flex-1'
                        }
                      >
                        <span
                          className={
                            isDesktop
                              ? `w-11 h-11 rounded-full ${badgeBg} ${badgeText} flex items-center justify-center shrink-0 mt-0.5`
                              : `w-[calc(42*var(--u))] h-[calc(42*var(--u))] rounded-full ${badgeBg} ${badgeText} flex items-center justify-center shrink-0 mt-[calc(1*var(--u))]`
                          }
                        >
                          <IconComp
                            className={
                              isDesktop
                                ? 'w-5 h-5'
                                : 'w-[calc(20*var(--u))] h-[calc(20*var(--u))]'
                            }
                            strokeWidth={2.1}
                          />
                        </span>

                        <div className="min-w-0 flex-1">
                          <p
                            className={
                              isDesktop
                                ? 'text-sm font-semibold text-[#0F172A] leading-snug'
                                : 'text-[calc(13.5*var(--u))] font-semibold tracking-[-0.01em] text-[#0F172A] leading-snug'
                            }
                          >
                            {item.title[language]}
                          </p>
                          <p
                            className={
                              isDesktop
                                ? 'text-xs text-[#475569] mt-0.5 leading-relaxed'
                                : 'text-[calc(11.5*var(--u))] text-[#475569] mt-[calc(2*var(--u))] leading-[1.35]'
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
                              ? 'text-xs text-[#64748B]'
                              : 'text-[calc(11*var(--u))] text-[#64748B]'
                          }
                        >
                          {item.timeLabel}
                        </span>
                        {isUnread && (
                          <span
                            aria-hidden="true"
                            className={
                              isDesktop
                                ? 'w-2 h-2 rounded-full bg-[#BF0B2C] shrink-0'
                                : 'w-[calc(7.5*var(--u))] h-[calc(7.5*var(--u))] rounded-full bg-[#BF0B2C] shrink-0'
                            }
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>
    </div>
  );
};

export default NotifikasiPage;

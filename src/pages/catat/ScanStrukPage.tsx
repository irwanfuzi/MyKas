import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  HelpCircle, 
  Image as ImageIcon,
  ReceiptText,
  RefreshCw,
  Sparkles,
  WifiOff
} from 'lucide-react';
import BottomSheet from '../../components/BottomSheet';
import { useBackAction } from '../../lib/back';
import { triggerHaptic } from '../../lib/context';
import {
  isImagePredecoded,
  preloadAndDecodeImage
} from '../../lib/imagePreload';
import { useAppLanguage } from '../../lib/language';
import {
  ReceiptCategoryKey,
  ScannedReceiptResult,
  scanReceiptHybrid
} from '../../lib/receiptScanner';

export interface PendingReceiptCapture {
  id: number;
  file: File;
}

export interface ScanStrukPageProps {
  initialCapture?: PendingReceiptCapture | null;
  onConsumeInitialCapture?: () => void;
  onBack: () => void;
  onApplyReceipt: (result: ScannedReceiptResult) => void;
}

const TIPS_SCAN_MASCOT_URL = '/images/mykas/Scan/tips-scan.png';

const CATEGORY_LABELS: Record<
  ReceiptCategoryKey,
  { id: string; en: string }
> = {
  food_drink: { id: 'Makanan & Minuman', en: 'Food & Beverages' },
  transport: { id: 'Transportasi & BBM', en: 'Transport & Fuel' },
  shopping: { id: 'Belanja Harian', en: 'Daily Shopping' },
  bills: { id: 'Tagihan & Listrik', en: 'Bills & Utilities' },
  health: { id: 'Kesehatan', en: 'Healthcare' }
};

function formatIDR(amount: number): string {
  return (
    'Rp ' +
    new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)
  );
}

function readBlobPreviewDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export const ScanStrukPage: React.FC<ScanStrukPageProps> = ({
  initialCapture = null,
  onConsumeInitialCapture,
  onBack,
  onApplyReceipt
}) => {
  const { language } = useAppLanguage();

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const consumedCaptureIdRef = useRef<number | null>(null);

  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(
    null
  );
  const [isScanning, setIsScanning] = useState(false);
  const [scanStage, setScanStage] = useState<
    'preparing' | 'ai' | 'offline_ocr'
  >('preparing');
  const [scanError, setScanError] = useState<string>('');

  // BottomSheet bantuan & hasil scan (ditangani otomatis oleh Global Back Handler)
  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [tipsMascotReady, setTipsMascotReady] = useState<boolean>(() =>
    isImagePredecoded(TIPS_SCAN_MASCOT_URL)
  );
  const [tipsMascotError, setTipsMascotError] = useState(false);
  const [scanResult, setScanResult] = useState<ScannedReceiptResult | null>(
    null
  );

  // Pre-decode ilustrasi maskot Tips Scan Struk agar tampil instan tanpa garis tepi <img>
  useEffect(() => {
    if (tipsMascotReady) return;
    let active = true;
    void preloadAndDecodeImage(TIPS_SCAN_MASCOT_URL).then(() => {
      if (active) setTipsMascotReady(true);
    });
    return () => {
      active = false;
    };
  }, [tipsMascotReady]);

  // Sinkronkan status bar & warna dasar ke #730217 saat layar Scan Struk aktif
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#730217');
    }
    document.documentElement.style.backgroundColor = '#730217';
    document.body.style.backgroundColor = '#161210';

    return () => {
      if (metaTheme) {
        metaTheme.setAttribute('content', '#FAFAFA');
      }
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
    };
  }, []);

  const resetPreviewState = useCallback(() => {
    triggerHaptic(8);
    setScanResult(null);
    setCapturedPreviewUrl(null);
    setScanError('');
    setIsScanning(false);
  }, []);

  // Prioritas 1 Back Handler: hapus pratinjau foto dulu jika tidak ada sheet yang terbuka
  useBackAction(
    capturedPreviewUrl !== null && !isScanning && !scanResult && !helpSheetOpen,
    resetPreviewState
  );

  const openNativePhoneCamera = useCallback(() => {
    if (isScanning) return;
    triggerHaptic(12);
    if (nativeCameraInputRef.current) {
      nativeCameraInputRef.current.value = '';
      nativeCameraInputRef.current.click();
    }
  }, [isScanning]);

  const openGalleryPicker = useCallback(() => {
    if (isScanning) return;
    triggerHaptic(10);
    if (galleryInputRef.current) {
      galleryInputRef.current.value = '';
      galleryInputRef.current.click();
    }
  }, [isScanning]);

  const processReceiptSource = useCallback(
    async (source: File | Blob, immediatePreviewUrl?: string) => {
      setScanError('');
      setScanResult(null);
      setIsScanning(true);
      setScanStage('preparing');

      if (immediatePreviewUrl) {
        setCapturedPreviewUrl(immediatePreviewUrl);
      }

      try {
        const result = await scanReceiptHybrid(source, {
          onProgress: (stage) => {
            setScanStage(stage);
          }
        });

        setCapturedPreviewUrl(result.previewDataUrl);
        setIsScanning(false);
        setScanResult(result);
        triggerHaptic([12, 28, 14]);
      } catch {
        setIsScanning(false);
        triggerHaptic([28, 40, 28]);
        setScanError(
          language === 'id'
            ? 'Foto struk gagal diproses. Coba potret ulang atau pilih foto lain.'
            : 'Failed to process receipt photo. Try capturing again or pick another photo.'
        );
      }
    },
    [language]
  );

  // Otomatis proses foto yang ditangkap langsung saat tombol Scan Struk diketuk
  useEffect(() => {
    if (!initialCapture) return;
    if (consumedCaptureIdRef.current === initialCapture.id) return;

    consumedCaptureIdRef.current = initialCapture.id;
    const captureFile = initialCapture.file;
    onConsumeInitialCapture?.();

    let cancelled = false;
    void (async () => {
      const previewDataUrl = await readBlobPreviewDataUrl(captureFile);
      if (cancelled) return;
      await processReceiptSource(captureFile, previewDataUrl || undefined);
    })();

    return () => {
      cancelled = true;
    };
  }, [initialCapture, onConsumeInitialCapture, processReceiptSource]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isScanning) return;

    triggerHaptic(12);
    const previewDataUrl = await readBlobPreviewDataUrl(file);
    await processReceiptSource(file, previewDataUrl || undefined);
  };

  const handleApplyAndContinue = () => {
    if (!scanResult) return;
    triggerHaptic([12, 26, 14]);
    const applied = scanResult;
    setScanResult(null);
    onApplyReceipt(applied);
  };

  const scanningStatusText = (() => {
    if (scanStage === 'ai') {
      return language === 'id'
        ? 'Membaca detail struk dengan AI...'
        : 'Reading receipt details with AI...';
    }
    if (scanStage === 'offline_ocr') {
      return language === 'id'
        ? 'Membaca total struk (Mode Offline)...'
        : 'Reading receipt total (Offline Mode)...';
    }
    return language === 'id'
      ? 'Menyiapkan gambar struk...'
      : 'Preparing receipt image...';
  })();

  const scanTipsList =
    language === 'id'
      ? [
          'Pastikan seluruh bagian struk masuk ke dalam foto tanpa terpotong',
          'Pastikan bagian Total & Tanggal terlihat tajam dan tidak buram',
          'Nyalakan flash di kamera HP saat cahaya redup atau pilih dari Galeri'
        ]
      : [
          'Make sure the entire receipt fits in the photo without being cut off',
          'Ensure the Total & Date sections look sharp and clear',
          'Turn on flash in your phone camera in dim light or pick from Gallery'
        ];

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#161210] text-white flex justify-center select-none overscroll-y-none overflow-hidden"
    >
      {/* Top Bleed Maroon Solid Anti Garis Putih Status Bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 -top-[120px] h-[122px] bg-[#730217] pointer-events-none z-30"
      />

      <div className="relative w-full max-w-[680px] min-h-dvh flex flex-col bg-[#161210]">
        {/* 1. Header Maroon Solid (#730217) — Tombol Back & Bantuan (?) Tanpa Kotak */}
        <header
          style={{ paddingTop: 'calc(11 * var(--u) + var(--sat) + 2px)' }}
          className="relative z-30 bg-[#730217] text-white -mt-[2px] px-[calc(16*var(--u))] pb-[calc(11*var(--u))] flex items-center justify-between gap-[calc(12*var(--u))]"
        >
          <div className="flex items-center gap-[calc(10*var(--u))] min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onBack();
              }}
              aria-label={language === 'id' ? 'Kembali' : 'Back'}
              className="p-[calc(3*var(--u))] -ml-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
            >
              <ArrowLeft
                className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                strokeWidth={2.2}
              />
            </button>

            <h1 className="text-[calc(17*var(--u))] font-semibold tracking-[-0.015em] text-white truncate">
              {language === 'id' ? 'Scan Struk' : 'Scan Receipt'}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setHelpSheetOpen(true);
            }}
            aria-label={language === 'id' ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
            className="p-[calc(3*var(--u))] -mr-[calc(3*var(--u))] text-white transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 active:opacity-75 shrink-0"
          >
            <HelpCircle
              className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
              strokeWidth={2}
            />
          </button>
        </header>

        {/* 2. Area Utama Pemindai — Bersih Tanpa Bingkai & Tanpa Laser */}
        <div className="relative flex-1 w-full overflow-hidden flex flex-col justify-between">
          {/* Layer Pratinjau Foto Struk setelah Diambil dari Kamera HP / Galeri */}
          {capturedPreviewUrl && (
            <img
              src={capturedPreviewUrl}
              alt="Preview Struk"
              draggable={false}
              className="absolute inset-0 z-[1] w-full h-full object-contain bg-[#161210] pointer-events-none"
            />
          )}

          {/* Vignet Halus Atas & Bawah agar Elemen Kontrol Terbaca Jelas */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[2] bg-gradient-to-b from-black/25 via-transparent to-black/50 pointer-events-none"
          />

          {/* Konten Tengah */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-[calc(24*var(--u))] py-[calc(16*var(--u))]">
            {!capturedPreviewUrl ? (
              <button
                type="button"
                disabled={isScanning}
                onClick={openNativePhoneCamera}
                className="w-full max-w-[calc(310*var(--u))] rounded-[calc(16*var(--u))] bg-white/[0.06] active:bg-white/[0.11] px-[calc(22*var(--u))] py-[calc(28*var(--u))] flex flex-col items-center text-center transition-[transform,background-color] duration-[260ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
              >
                <div className="w-[calc(64*var(--u))] h-[calc(64*var(--u))] rounded-full bg-[#730217] text-white flex items-center justify-center mb-[calc(14*var(--u))] shadow-[0_8px_24px_rgba(115,2,23,0.45)]">
                  <Camera
                    className="w-[calc(28*var(--u))] h-[calc(28*var(--u))]"
                    strokeWidth={2.1}
                  />
                </div>

                <p className="text-[calc(15*var(--u))] font-semibold text-white tracking-[-0.01em]">
                  {language === 'id'
                    ? 'Foto Struk dengan Kamera HP'
                    : 'Capture with Phone Camera'}
                </p>

                <p className="text-[calc(12*var(--u))] text-white/75 leading-relaxed mt-[calc(5*var(--u))]">
                  {language === 'id'
                    ? 'Ketuk di sini atau tombol kamera di bawah untuk memotret struk dengan fokus tajam.'
                    : 'Tap here or the camera button below to capture a sharp receipt photo.'}
                </p>
              </button>
            ) : null}

            {/* Pill Status Pemrosesan / Panduan */}
            <div
              className={`${
                capturedPreviewUrl ? 'mt-auto mb-[calc(8*var(--u))]' : 'mt-[calc(18*var(--u))]'
              } px-[calc(16*var(--u))] py-[calc(9*var(--u))] rounded-[calc(16*var(--u))] bg-black/55 backdrop-blur-md flex items-center gap-[calc(11*var(--u))] max-w-[calc(324*var(--u))]`}
            >
              {isScanning ? (
                <RefreshCw
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))] text-[#F28C0F] animate-spin shrink-0"
                  strokeWidth={2.1}
                />
              ) : (
                <ReceiptText
                  className="w-[calc(21*var(--u))] h-[calc(21*var(--u))] text-white shrink-0"
                  strokeWidth={1.9}
                />
              )}
              <div className="text-left min-w-0">
                <p className="text-[calc(12.5*var(--u))] font-semibold text-white leading-tight">
                  {isScanning
                    ? scanningStatusText
                    : language === 'id'
                      ? 'Pastikan tulisan struk terlihat jelas'
                      : 'Ensure receipt text is clearly visible'}
                </p>
                <p className="text-[calc(11*var(--u))] font-normal text-white/80 leading-snug mt-[calc(2*var(--u))]">
                  {isScanning
                    ? language === 'id'
                      ? 'Mohon tunggu sebentar...'
                      : 'Please wait a moment...'
                    : language === 'id'
                      ? 'Bagian nama toko, tanggal, dan total tidak terpotong.'
                      : 'Merchant name, date, and total are not cut off.'}
                </p>
              </div>
            </div>
          </div>

          {/* Notifikasi Error Scan di Atas Dock */}
          {scanError && (
            <div className="relative z-20 px-[calc(20*var(--u))] mb-[calc(8*var(--u))] flex justify-center">
              <div className="px-[calc(14*var(--u))] py-[calc(8*var(--u))] rounded-[calc(10*var(--u))] backdrop-blur-md bg-[#BF0B2C]/90 text-white text-[calc(11.5*var(--u))] font-medium flex items-center gap-[calc(7*var(--u))]">
                <AlertCircle className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0" />
                <span>{scanError}</span>
                <button
                  type="button"
                  onClick={openNativePhoneCamera}
                  className="ml-[calc(4*var(--u))] underline font-semibold shrink-0"
                >
                  {language === 'id' ? 'Ulangi' : 'Retry'}
                </button>
              </div>
            </div>
          )}

          {/* 3. Dock Kontrol Bawah: Galeri | Tombol Kamera HP Maroon | Tips */}
          <div
            style={{ paddingBottom: 'calc(18 * var(--u) + var(--sab))' }}
            className="relative z-20 px-[calc(20*var(--u))] pt-[calc(8*var(--u))]"
          >
            <div className="relative mx-auto max-w-[calc(356*var(--u))] h-[calc(58*var(--u))] rounded-[calc(20*var(--u))] bg-black/55 backdrop-blur-md px-[calc(20*var(--u))] flex items-center justify-between">
              {/* Kiri: Galeri */}
              <button
                type="button"
                disabled={isScanning}
                onClick={openGalleryPicker}
                className="flex items-center gap-[calc(8*var(--u))] text-white disabled:opacity-45 transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
              >
                <ImageIcon
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                  strokeWidth={2}
                />
                <span className="text-[calc(13*var(--u))] font-semibold">
                  {language === 'id' ? 'Galeri' : 'Gallery'}
                </span>
              </button>

              {/* Tengah: Tombol Shutter Kamera HP Maroon (#730217) dengan Ring Putih */}
              <button
                type="button"
                disabled={isScanning}
                onClick={openNativePhoneCamera}
                aria-label={
                  language === 'id'
                    ? 'Buka Kamera HP'
                    : 'Open Phone Camera'
                }
                className="w-[calc(68*var(--u))] h-[calc(68*var(--u))] rounded-full bg-[#730217] active:bg-[#BF0B2C] border-[calc(3*var(--u))] border-white text-white flex items-center justify-center shadow-[0_6px_20px_rgba(0,0,0,0.35)] disabled:opacity-60 transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90"
              >
                {isScanning ? (
                  <RefreshCw
                    className="w-[calc(26*var(--u))] h-[calc(26*var(--u))] animate-spin"
                    strokeWidth={2.2}
                  />
                ) : (
                  <Camera
                    className="w-[calc(28*var(--u))] h-[calc(28*var(--u))]"
                    strokeWidth={2.1}
                  />
                )}
              </button>

              {/* Kanan: Tips */}
              <button
                type="button"
                disabled={isScanning}
                onClick={() => {
                  triggerHaptic(8);
                  setHelpSheetOpen(true);
                }}
                className="flex items-center gap-[calc(7*var(--u))] text-white disabled:opacity-45 transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95"
              >
                <HelpCircle
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                  strokeWidth={2}
                />
                <span className="text-[calc(13*var(--u))] font-semibold">
                  Tips
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Input File Tersembunyi untuk Galeri & Kamera Bawaan HP */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
        onChange={(e) => void handleFileSelected(e)}
        className="hidden"
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void handleFileSelected(e)}
        className="hidden"
      />

      {/* BottomSheet Hasil Pembacaan Struk */}
      <BottomSheet
        open={scanResult !== null}
        onClose={resetPreviewState}
        title={
          language === 'id' ? 'Hasil Scan Struk' : 'Receipt Scan Result'
        }
        subtitle={
          scanResult?.engine === 'gemini'
            ? language === 'id'
              ? 'Dibaca otomatis dengan Gemini Vision AI'
              : 'Extracted automatically with Gemini Vision AI'
            : language === 'id'
              ? 'Dibaca dengan OCR Offline di perangkat'
              : 'Extracted with on-device Offline OCR'
        }
      >
        {scanResult && (
          <div className="space-y-[calc(14*var(--u))]">
            {/* Kartu Ringkasan Hasil */}
            <div className="p-[calc(13*var(--u))] rounded-[calc(10*var(--u))] bg-[#F1F5F9] flex items-center gap-[calc(12*var(--u))]">
              <img
                src={scanResult.previewDataUrl}
                alt={scanResult.merchantName}
                draggable={false}
                className="w-[calc(54*var(--u))] h-[calc(68*var(--u))] rounded-[calc(8*var(--u))] object-cover bg-white shrink-0 pointer-events-none"
              />

              <div className="min-w-0 flex-1 space-y-[calc(4*var(--u))]">
                <div className="flex items-center gap-[calc(6*var(--u))]">
                  <span
                    className={`inline-flex items-center gap-[calc(4*var(--u))] px-[calc(7*var(--u))] py-[calc(2*var(--u))] rounded-full text-[calc(10*var(--u))] font-semibold ${
                      scanResult.engine === 'gemini'
                        ? 'bg-white text-[#730217]'
                        : 'bg-white text-[#475569]'
                    }`}
                  >
                    {scanResult.engine === 'gemini' ? (
                      <Sparkles className="w-[calc(11*var(--u))] h-[calc(11*var(--u))]" />
                    ) : (
                      <WifiOff className="w-[calc(11*var(--u))] h-[calc(11*var(--u))]" />
                    )}
                    <span>
                      {scanResult.engine === 'gemini'
                        ? 'AI Vision'
                        : 'Offline OCR'}
                    </span>
                  </span>
                </div>

                <p className="text-[calc(18*var(--u))] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums truncate">
                  {scanResult.amount > 0
                    ? formatIDR(scanResult.amount)
                    : language === 'id'
                      ? 'Nominal belum terbaca'
                      : 'Amount not detected'}
                </p>

                <p className="text-[calc(11.5*var(--u))] font-medium text-[#64748B] truncate">
                  {scanResult.merchantName}
                </p>
              </div>
            </div>

            {/* Rincian Otomatis */}
            <div className="p-[calc(13*var(--u))] rounded-[calc(8*var(--u))] bg-[#FAFAFA] space-y-[calc(8*var(--u))] text-[calc(12.5*var(--u))]">
              <div className="flex justify-between gap-[calc(10*var(--u))]">
                <span className="text-[#64748B]">
                  {language === 'id' ? 'Kategori Otomatis' : 'Auto Category'}
                </span>
                <span className="font-semibold text-[#0F172A]">
                  {CATEGORY_LABELS[scanResult.categoryKey][language]}
                </span>
              </div>
              <div className="flex justify-between gap-[calc(10*var(--u))]">
                <span className="text-[#64748B]">
                  {language === 'id' ? 'Tanggal Struk' : 'Receipt Date'}
                </span>
                <span className="font-semibold text-[#0F172A] tabular-nums">
                  {scanResult.dateISO}
                </span>
              </div>
              <div className="flex justify-between gap-[calc(10*var(--u))]">
                <span className="text-[#64748B]">
                  {language === 'id' ? 'Catatan' : 'Note'}
                </span>
                <span className="font-semibold text-[#0F172A] truncate max-w-[62%] text-right">
                  {scanResult.note}
                </span>
              </div>
            </div>

            {scanResult.amount <= 0 && (
              <p className="text-[calc(11.5*var(--u))] text-[#B45309] bg-[#F28C0F]/15 px-[calc(12*var(--u))] py-[calc(9*var(--u))] rounded-[calc(8*var(--u))]">
                {language === 'id'
                  ? 'Total nominal belum terbaca jelas. Coba potret ulang dengan fokus lebih jelas atau isi nominal secara manual.'
                  : 'Total amount was not detected clearly. Try capturing again with clearer focus or enter it manually.'}
              </p>
            )}

            {/* Tombol Sekunder Outline Maroon & Utama Solid Maroon */}
            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={openNativePhoneCamera}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] border border-[#730217] bg-white text-[#730217] active:bg-[#730217]/[0.05] text-[calc(13*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                {language === 'id' ? 'Scan Ulang' : 'Scan Again'}
              </button>

              <button
                type="button"
                onClick={handleApplyAndContinue}
                className="h-[calc(44*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(13*var(--u))] font-semibold flex items-center justify-center gap-[calc(6*var(--u))] transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]"
              >
                <CheckCircle2 className="w-[calc(15.5*var(--u))] h-[calc(15.5*var(--u))]" />
                <span>
                  {language === 'id' ? 'Gunakan Hasil' : 'Use Result'}
                </span>
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* BottomSheet Panduan Scan Struk (?) — Header Maskot + Pemisah + Judul Sesuai Referensi */}
      <BottomSheet
        open={helpSheetOpen}
        onClose={() => setHelpSheetOpen(false)}
        ariaLabel={language === 'id' ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
        title={
          <div className="flex items-center gap-[calc(12*var(--u))] min-w-0">
            {tipsMascotReady && !tipsMascotError ? (
              <img
                src={TIPS_SCAN_MASCOT_URL}
                alt=""
                aria-hidden="true"
                draggable={false}
                decoding="async"
                onError={() => setTipsMascotError(true)}
                className="w-[calc(74*var(--u))] h-[calc(74*var(--u))] object-contain shrink-0 pointer-events-none select-none"
              />
            ) : (
              <div className="w-[calc(46*var(--u))] h-[calc(46*var(--u))] rounded-[calc(10*var(--u))] bg-[#730217]/[0.08] text-[#730217] flex items-center justify-center shrink-0">
                <ReceiptText
                  className="w-[calc(22*var(--u))] h-[calc(22*var(--u))]"
                  strokeWidth={2}
                />
              </div>
            )}

            <span
              aria-hidden="true"
              className="w-[1.5px] h-[calc(30*var(--u))] bg-[#E2E8F0] shrink-0"
            />

            <h2 className="text-[calc(17*var(--u))] font-bold tracking-[-0.015em] text-[#0F172A] leading-tight truncate">
              {language === 'id' ? 'Tips Scan Struk' : 'Receipt Scan Tips'}
            </h2>
          </div>
        }
      >
        <div className="space-y-[calc(14*var(--u))] text-[#0F172A]">
          {/* Kartu 3 Tips Bernomor 1–3 */}
          <div className="rounded-[calc(10*var(--u))] bg-[#FAFAFA] p-[calc(14*var(--u))] space-y-[calc(12*var(--u))]">
            {scanTipsList.map((tipText, idx) => (
              <div
                key={idx}
                className="flex items-start gap-[calc(12*var(--u))]"
              >
                <span className="w-[calc(24*var(--u))] h-[calc(24*var(--u))] rounded-full bg-[#730217]/[0.10] text-[#730217] text-[calc(12*var(--u))] font-bold tabular-nums flex items-center justify-center shrink-0 mt-[calc(1*var(--u))]">
                  {idx + 1}
                </span>
                <p className="text-[calc(13*var(--u))] font-semibold text-[#0F172A] leading-[1.4]">
                  {tipText}
                </p>
              </div>
            ))}
          </div>

          {/* Tombol Utama Mengerti */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setHelpSheetOpen(false);
            }}
            className="w-full h-[calc(46*var(--u))] rounded-[calc(8*var(--u))] bg-[#730217] active:bg-[#BF0B2C] text-white text-[calc(14*var(--u))] font-semibold transition-[transform,background-color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
          >
            {language === 'id' ? 'Mengerti' : 'Got It'}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};

export default ScanStrukPage;

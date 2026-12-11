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
  Smartphone,
  Sparkles,
  WifiOff,
  Zap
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
  analyzeReceiptFraming,
  ReceiptCategoryKey,
  ReceiptFramingStatus,
  ScannedReceiptResult,
  scanReceiptHybrid
} from '../../lib/receiptScanner';

export interface ScanStrukPageProps {
  onBack: () => void;
  onApplyReceipt: (result: ScannedReceiptResult) => void;
}

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
  zoom?: { min: number; max: number; step?: number };
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
  zoom?: number;
  pointsOfInterest?: Array<{ x: number; y: number }>;
}

interface ImageCaptureLike {
  takePhoto: () => Promise<Blob>;
}

interface WindowWithImageCapture extends Window {
  ImageCapture?: new (track: MediaStreamTrack) => ImageCaptureLike;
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

function isStreamLive(stream: MediaStream | null): boolean {
  if (!stream || !stream.active) return false;
  const tracks = stream.getVideoTracks();
  return tracks.length > 0 && tracks.some((track) => track.readyState === 'live');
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

function cropCanvasCenter(
  sourceCanvas: HTMLCanvasElement,
  zoomFactor: number
): HTMLCanvasElement {
  if (zoomFactor <= 1.05) return sourceCanvas;
  const sw = Math.round(sourceCanvas.width / zoomFactor);
  const sh = Math.round(sourceCanvas.height / zoomFactor);
  const sx = Math.max(0, Math.round((sourceCanvas.width - sw) / 2));
  const sy = Math.max(0, Math.round((sourceCanvas.height - sh) / 2));

  const cropped = document.createElement('canvas');
  cropped.width = sw;
  cropped.height = sh;
  const ctx = cropped.getContext('2d');
  if (!ctx) return sourceCanvas;
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return cropped;
}

export const ScanStrukPage: React.FC<ScanStrukPageProps> = ({
  onBack,
  onApplyReceipt
}) => {
  const { language } = useAppLanguage();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const streamRequestIdRef = useRef(0);
  const focusTimerRef = useRef<number | null>(null);
  const continuousRestoreTimerRef = useRef<number | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [flashOn, setFlashOn] = useState(false);

  const [zoomLevel, setZoomLevel] = useState<1 | 2>(1);
  const [hardwareZoomMax, setHardwareZoomMax] = useState<number>(1);

  const [framingStatus, setFramingStatus] =
    useState<ReceiptFramingStatus>('not_detected');
  const [focusReticle, setFocusReticle] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);

  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(
    null
  );
  const [isScanning, setIsScanning] = useState(false);
  const [scanStage, setScanStage] = useState<
    'preparing' | 'ai' | 'offline_ocr'
  >('preparing');
  const [scanError, setScanError] = useState<string>('');
  const [toastHint, setToastHint] = useState<string>('');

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
    document.body.style.backgroundColor = '#0F172A';

    return () => {
      if (metaTheme) {
        metaTheme.setAttribute('content', '#FAFAFA');
      }
      document.documentElement.style.backgroundColor = '#FAFAFA';
      document.body.style.backgroundColor = '#FAFAFA';
    };
  }, []);

  const stopCameraStream = useCallback(() => {
    streamRequestIdRef.current += 1;
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    if (continuousRestoreTimerRef.current !== null) {
      window.clearTimeout(continuousRestoreTimerRef.current);
      continuousRestoreTimerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Abaikan error saat menghentikan track
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setFlashOn(false);
    setTorchSupported(false);
    setHardwareZoomMax(1);
  }, []);

  const attachStreamAndPlay = useCallback(
    async (stream: MediaStream): Promise<boolean> => {
      const videoEl = videoRef.current;
      if (!videoEl || !isStreamLive(stream)) {
        return false;
      }

      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }

      try {
        await videoEl.play();
      } catch {
        // Tetap lanjutkan pengecekan kesiapan video
      }

      if (!mountedRef.current) return false;
      setCameraUnavailable(false);
      setCameraReady(true);
      return true;
    },
    []
  );

  const startCameraStream = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      if (mountedRef.current) {
        setCameraUnavailable(true);
        setCameraReady(false);
      }
      return;
    }

    stopCameraStream();
    const currentReqId = streamRequestIdRef.current;
    if (mountedRef.current) {
      setCameraUnavailable(false);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560, min: 1280 },
          height: { ideal: 1440, min: 720 }
        },
        audio: false
      });

      if (!mountedRef.current || currentReqId !== streamRequestIdRef.current) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Abaikan
          }
        });
        return;
      }

      streamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        try {
          const caps =
            videoTrack.getCapabilities() as ExtendedMediaTrackCapabilities;
          setTorchSupported(Boolean(caps.torch));

          if (caps.zoom && typeof caps.zoom.max === 'number') {
            setHardwareZoomMax(caps.zoom.max);
          }

          if (
            Array.isArray(caps.focusMode) &&
            caps.focusMode.includes('continuous')
          ) {
            const continuousConstraint: ExtendedMediaTrackConstraintSet = {
              focusMode: 'continuous'
            };
            await videoTrack
              .applyConstraints({ advanced: [continuousConstraint] })
              .catch(() => {});
          }
        } catch {
          setTorchSupported(false);
        }
      }

      await attachStreamAndPlay(stream);
    } catch {
      if (!mountedRef.current || currentReqId !== streamRequestIdRef.current) {
        return;
      }
      setCameraUnavailable(true);
      setCameraReady(false);
    }
  }, [attachStreamAndPlay, stopCameraStream]);

  useEffect(() => {
    mountedRef.current = true;
    void startCameraStream();
    return () => {
      mountedRef.current = false;
      stopCameraStream();
    };
  }, [startCameraStream, stopCameraStream]);

  const ensureLiveCameraActive = useCallback(async () => {
    const existingStream = streamRef.current;
    if (isStreamLive(existingStream) && existingStream) {
      const ok = await attachStreamAndPlay(existingStream);
      if (ok) return;
    }
    await startCameraStream();
  }, [attachStreamAndPlay, startCameraStream]);

  // Pulihkan kamera otomatis jika PWA kembali aktif setelah membuka galeri/kamera HP
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        !capturedPreviewUrl &&
        !scanResult &&
        !isScanning
      ) {
        void ensureLiveCameraActive();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [capturedPreviewUrl, ensureLiveCameraActive, isScanning, scanResult]);

  // Deteksi posisi struk secara real-time saat kamera aktif
  useEffect(() => {
    if (
      !cameraReady ||
      capturedPreviewUrl ||
      isScanning ||
      scanResult ||
      helpSheetOpen
    ) {
      return;
    }

    const evaluateFraming = () => {
      const nextStatus = analyzeReceiptFraming(videoRef.current);
      setFramingStatus(nextStatus);
    };

    evaluateFraming();
    const timer = window.setInterval(evaluateFraming, 480);
    return () => window.clearInterval(timer);
  }, [
    cameraReady,
    capturedPreviewUrl,
    helpSheetOpen,
    isScanning,
    scanResult
  ]);

  const showTemporaryHint = useCallback((msg: string) => {
    setToastHint(msg);
    window.setTimeout(() => {
      setToastHint((prev) => (prev === msg ? '' : prev));
    }, 2400);
  }, []);

  const handleToggleZoom = async () => {
    triggerHaptic(10);
    const nextZoom: 1 | 2 = zoomLevel === 1 ? 2 : 1;
    setZoomLevel(nextZoom);

    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (
      videoTrack &&
      hardwareZoomMax >= 1.5 &&
      typeof videoTrack.applyConstraints === 'function'
    ) {
      const targetHardwareZoom =
        nextZoom === 2 ? Math.min(2, hardwareZoomMax) : 1;
      const zoomConstraint: ExtendedMediaTrackConstraintSet = {
        zoom: targetHardwareZoom
      };
      await videoTrack
        .applyConstraints({ advanced: [zoomConstraint] })
        .catch(() => {});
    }
  };

  // Tap-to-Focus pada area kamera
  const handleViewfinderTap = useCallback(
    async (e: React.MouseEvent<HTMLDivElement>) => {
      if (
        !cameraReady ||
        capturedPreviewUrl ||
        isScanning ||
        scanResult ||
        helpSheetOpen
      ) {
        return;
      }

      const container = viewfinderRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const localX = Math.max(
        24,
        Math.min(rect.width - 24, e.clientX - rect.left)
      );
      const localY = Math.max(
        24,
        Math.min(rect.height - 24, e.clientY - rect.top)
      );

      const normX = Math.max(0.05, Math.min(0.95, localX / rect.width));
      const normY = Math.max(0.05, Math.min(0.95, localY / rect.height));

      triggerHaptic(8);
      setFocusReticle({ id: Date.now(), x: localX, y: localY });

      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        setFocusReticle(null);
        focusTimerRef.current = null;
      }, 1150);

      const videoTrack = streamRef.current?.getVideoTracks()[0];
      if (!videoTrack || typeof videoTrack.applyConstraints !== 'function') {
        return;
      }

      try {
        const caps = (
          typeof videoTrack.getCapabilities === 'function'
            ? videoTrack.getCapabilities()
            : {}
        ) as ExtendedMediaTrackCapabilities;
        const supportedModes = Array.isArray(caps.focusMode)
          ? caps.focusMode
          : [];

        const constraint: ExtendedMediaTrackConstraintSet = {
          pointsOfInterest: [{ x: normX, y: normY }]
        };

        if (supportedModes.includes('single-shot')) {
          constraint.focusMode = 'single-shot';
        } else if (supportedModes.includes('continuous')) {
          constraint.focusMode = 'continuous';
        }

        await videoTrack.applyConstraints({ advanced: [constraint] });

        if (
          constraint.focusMode === 'single-shot' &&
          supportedModes.includes('continuous')
        ) {
          if (continuousRestoreTimerRef.current !== null) {
            window.clearTimeout(continuousRestoreTimerRef.current);
          }
          continuousRestoreTimerRef.current = window.setTimeout(() => {
            const restoreConstraint: ExtendedMediaTrackConstraintSet = {
              focusMode: 'continuous'
            };
            void videoTrack
              .applyConstraints({ advanced: [restoreConstraint] })
              .catch(() => {});
            continuousRestoreTimerRef.current = null;
          }, 1200);
        }
      } catch {
        // Tetap tampilkan umpan balik visual cincin fokus
      }
    },
    [cameraReady, capturedPreviewUrl, helpSheetOpen, isScanning, scanResult]
  );

  const handleToggleFlash = async () => {
    triggerHaptic(10);
    const stream = streamRef.current;
    const videoTrack = stream?.getVideoTracks()[0];

    if (!videoTrack || !torchSupported) {
      showTemporaryHint(
        language === 'id'
          ? 'Flash tidak didukung pada kamera web ini, coba tombol Kamera HP'
          : 'Flash is not supported in this web camera, try Phone Cam'
      );
      return;
    }

    const nextFlash = !flashOn;
    try {
      const torchConstraint: ExtendedMediaTrackConstraintSet = {
        torch: nextFlash
      };
      await videoTrack.applyConstraints({
        advanced: [torchConstraint]
      });
      setFlashOn(nextFlash);
    } catch {
      showTemporaryHint(
        language === 'id'
          ? 'Gagal mengaktifkan lampu flash'
          : 'Failed to toggle camera flash'
      );
    }
  };

  const resetToLiveCamera = useCallback(() => {
    triggerHaptic(8);
    setScanResult(null);
    setCapturedPreviewUrl(null);
    setScanError('');
    setIsScanning(false);
    void ensureLiveCameraActive();
  }, [ensureLiveCameraActive]);

  // Prioritas 1 Back Handler: reset ke kamera live dulu jika sedang pratinjau error tanpa sheet terbuka
  useBackAction(
    capturedPreviewUrl !== null && !isScanning && !scanResult && !helpSheetOpen,
    resetToLiveCamera
  );

  const processReceiptSource = useCallback(
    async (
      source: File | Blob | HTMLCanvasElement,
      immediatePreviewUrl?: string
    ) => {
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
            ? 'Foto struk gagal diproses. Coba pilih foto lain atau potret ulang.'
            : 'Failed to process receipt photo. Try another photo or capture again.'
        );
      }
    },
    [language]
  );

  const handleCaptureShutter = async () => {
    if (isScanning) return;
    triggerHaptic(14);

    const videoTrack = streamRef.current?.getVideoTracks()[0];
    const ImageCaptureCtor = (window as WindowWithImageCapture).ImageCapture;

    // Prioritas 1: Ambil still photo resolusi penuh sensor lewat ImageCapture API (jauh lebih tajam)
    if (
      cameraReady &&
      videoTrack &&
      videoTrack.readyState === 'live' &&
      typeof ImageCaptureCtor === 'function'
    ) {
      try {
        const imageCapture = new ImageCaptureCtor(videoTrack);
        const photoBlob = await imageCapture.takePhoto();
        if (photoBlob && photoBlob.size > 0) {
          const previewDataUrl = await readBlobPreviewDataUrl(photoBlob);
          await processReceiptSource(photoBlob, previewDataUrl || undefined);
          return;
        }
      } catch {
        // Lanjut ke tangkapan frame video resolusi tinggi
      }
    }

    // Prioritas 2: Tangkap frame video dengan penyesuaian crop zoom digital bila hardware zoom tidak aktif
    const videoEl = videoRef.current;
    if (
      cameraReady &&
      videoEl &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = videoEl.videoWidth;
      rawCanvas.height = videoEl.videoHeight;
      const ctx = rawCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, rawCanvas.width, rawCanvas.height);
        const needsDigitalCrop = zoomLevel === 2 && hardwareZoomMax < 1.5;
        const finalCanvas = needsDigitalCrop
          ? cropCanvasCenter(rawCanvas, 1.85)
          : rawCanvas;
        const snapUrl = finalCanvas.toDataURL('image/jpeg', 0.9);
        await processReceiptSource(finalCanvas, snapUrl);
        return;
      }
    }

    // Fallback: buka kamera bawaan HP
    if (nativeCameraInputRef.current) {
      nativeCameraInputRef.current.value = '';
      nativeCameraInputRef.current.click();
    }
  };

  const handleOpenNativePhoneCamera = () => {
    if (isScanning) return;
    triggerHaptic(10);
    if (nativeCameraInputRef.current) {
      nativeCameraInputRef.current.value = '';
      nativeCameraInputRef.current.click();
    }
  };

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
    stopCameraStream();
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

  const framingGuidance = (() => {
    if (isScanning) {
      return {
        title: scanningStatusText,
        subtitle:
          language === 'id'
            ? 'Mohon tunggu sebentar...'
            : 'Please wait a moment...',
        isReady: false
      };
    }

    if (!cameraReady || capturedPreviewUrl) {
      return {
        title:
          language === 'id'
            ? 'Arahkan kamera ke struk'
            : 'Point camera at receipt',
        subtitle:
          language === 'id'
            ? 'Agar seluruh struk terlihat jelas.'
            : 'So the entire receipt is clearly visible.',
        isReady: false
      };
    }

    if (framingStatus === 'ready') {
      return {
        title:
          language === 'id'
            ? 'Posisi struk sudah pas'
            : 'Receipt aligned & ready',
        subtitle:
          language === 'id'
            ? 'Tekan tombol kamera untuk memindai.'
            : 'Tap the shutter button to scan.',
        isReady: true
      };
    }

    if (framingStatus === 'too_dark') {
      return {
        title:
          language === 'id'
            ? 'Pencahayaan terlalu redup'
            : 'Lighting is too dim',
        subtitle:
          language === 'id'
            ? 'Nyalakan Flash atau pindah ke tempat terang.'
            : 'Turn on Flash or move to a brighter area.',
        isReady: false
      };
    }

    if (framingStatus === 'not_aligned') {
      return {
        title:
          language === 'id'
            ? 'Struk belum sejajar di tengah'
            : 'Receipt is off-center',
        subtitle:
          language === 'id'
            ? 'Geser struk ke tengah 4 garis siku putih.'
            : 'Center the receipt inside the 4 white brackets.',
        isReady: false
      };
    }

    if (framingStatus === 'too_far') {
      return {
        title:
          language === 'id'
            ? 'Struk terlalu jauh atau kecil'
            : 'Receipt is too far or small',
        subtitle:
          language === 'id'
            ? 'Gunakan Zoom 2x atau Kamera HP agar tulisan tajam.'
            : 'Use 2x Zoom or Phone Cam for sharper text.',
        isReady: false
      };
    }

    return {
      title:
        language === 'id'
          ? 'Arahkan kamera ke struk'
          : 'Point camera at receipt',
      subtitle:
        language === 'id'
          ? 'Posisikan struk di dalam 4 garis siku.'
          : 'Place the receipt inside the 4 corner brackets.',
      isReady: false
    };
  })();

  const scanTipsList =
    language === 'id'
      ? [
          'Posisikan struk di tengah 4 garis siku dari atas hingga bagian Total',
          'Gunakan Zoom 2x atau tombol Kamera HP jika kamera buram pada tulisan kecil',
          'Nyalakan Flash saat cahaya redup atau unggah foto dari Galeri'
        ]
      : [
          'Center the receipt inside the 4 brackets from top through the Total line',
          'Use 2x Zoom or the Phone Cam button if close-up text looks blurry',
          'Turn on Flash in dim light or upload a receipt photo from Gallery'
        ];

  const cornerBorderColorClass =
    cameraReady && !capturedPreviewUrl && framingStatus === 'ready'
      ? 'border-[#34D399]'
      : 'border-white';

  const useCssDigitalZoom = zoomLevel === 2 && hardwareZoomMax < 1.5;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative min-h-dvh w-full bg-[#0F172A] text-white flex justify-center select-none overscroll-y-none overflow-hidden"
    >
      {/* Animasi Laser Pemindai & Tap-to-Focus 60fps GPU-Only */}
      <style>{`
        @keyframes mykasLaserSweep {
          0% {
            transform: translate3d(0, 10%, 0);
            opacity: 0.72;
          }
          50% {
            transform: translate3d(0, 88%, 0);
            opacity: 1;
          }
          100% {
            transform: translate3d(0, 10%, 0);
            opacity: 0.72;
          }
        }
        @keyframes mykasFocusPulse {
          0% {
            transform: translate3d(-50%, -50%, 0) scale(1.32);
            opacity: 0.2;
          }
          35% {
            transform: translate3d(-50%, -50%, 0) scale(0.95);
            opacity: 1;
          }
          65% {
            transform: translate3d(-50%, -50%, 0) scale(1);
            opacity: 0.95;
          }
          100% {
            transform: translate3d(-50%, -50%, 0) scale(1);
            opacity: 0;
          }
        }
        .mykas-laser-beam {
          animation: mykasLaserSweep 2.6s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
        }
        .mykas-laser-beam-fast {
          animation: mykasLaserSweep 1.15s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
        }
        .mykas-focus-ring {
          animation: mykasFocusPulse 1.15s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .mykas-laser-beam,
          .mykas-laser-beam-fast {
            animation: none;
            transform: translate3d(0, 48%, 0);
          }
          .mykas-focus-ring {
            animation: none;
            transform: translate3d(-50%, -50%, 0) scale(1);
            opacity: 0.9;
          }
        }
      `}</style>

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
                stopCameraStream();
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

        {/* 2. Area Viewfinder Kamera Penuh (Tap di Layar untuk Fokus) */}
        <div
          ref={viewfinderRef}
          onClick={(e) => void handleViewfinderTap(e)}
          className="relative flex-1 w-full overflow-hidden flex flex-col justify-between"
        >
          {/* Elemen Video Selalu Terpasang di DOM agar Tidak Pernah Gelap saat Foto Ulang */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            style={{
              transform: useCssDigitalZoom
                ? 'scale3d(1.85, 1.85, 1)'
                : 'scale3d(1, 1, 1)'
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-[opacity,transform] duration-200 will-change-transform ${
              cameraReady ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Layer Pratinjau Foto Terambil di Atas Live Video */}
          {capturedPreviewUrl && (
            <img
              src={capturedPreviewUrl}
              alt="Preview Struk"
              draggable={false}
              className="absolute inset-0 z-[1] w-full h-full object-cover pointer-events-none"
            />
          )}

          {/* Vignet Halus Atas & Bawah agar Elemen Putih Terbaca Jelas */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[2] bg-gradient-to-b from-black/25 via-transparent to-black/45 pointer-events-none"
          />

          {/* Bar Alat Cepat Atas: Zoom 1x/2x & Kamera Bawaan HP */}
          {!capturedPreviewUrl && !isScanning && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-20 pt-[calc(10*var(--u))] px-[calc(16*var(--u))] flex items-center justify-between gap-[calc(8*var(--u))]"
            >
              {cameraReady ? (
                <button
                  type="button"
                  onClick={() => void handleToggleZoom()}
                  className="h-[calc(32*var(--u))] px-[calc(11*var(--u))] rounded-full bg-black/50 backdrop-blur-md text-white text-[calc(11.5*var(--u))] font-semibold tabular-nums flex items-center gap-[calc(4*var(--u))] transition-transform duration-[240ms] active:scale-95"
                >
                  <span>Zoom {zoomLevel}x</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={handleOpenNativePhoneCamera}
                className="h-[calc(32*var(--u))] px-[calc(12*var(--u))] rounded-full bg-black/50 backdrop-blur-md text-white text-[calc(11.5*var(--u))] font-semibold flex items-center gap-[calc(5.5*var(--u))] transition-transform duration-[240ms] active:scale-95"
              >
                <Smartphone
                  className="w-[calc(13.5*var(--u))] h-[calc(13.5*var(--u))] text-[#F28C0F]"
                  strokeWidth={2.1}
                />
                <span>
                  {language === 'id' ? 'Kamera HP' : 'Phone Cam'}
                </span>
              </button>
            </div>
          )}

          {/* Cincin Indikator Tap-to-Focus */}
          {focusReticle && (
            <div
              key={focusReticle.id}
              aria-hidden="true"
              style={{
                left: `${focusReticle.x}px`,
                top: `${focusReticle.y}px`
              }}
              className="mykas-focus-ring pointer-events-none absolute z-[15] w-[calc(62*var(--u))] h-[calc(62*var(--u))] rounded-full border-[calc(2*var(--u))] border-[#F28C0F] shadow-[0_0_14px_rgba(242,140,15,0.55)] will-change-[transform,opacity]"
            >
              <span className="absolute inset-0 m-auto w-[calc(6*var(--u))] h-[calc(6*var(--u))] rounded-full bg-[#F28C0F]" />
            </div>
          )}

          {/* Fallback jika Kamera Live Diblokir / Perangkat Tanpa Kamera */}
          {cameraUnavailable && !capturedPreviewUrl && (
            <div className="relative z-10 my-auto mx-auto px-[calc(24*var(--u))] text-center max-w-[calc(310*var(--u))]">
              <div className="w-[calc(52*var(--u))] h-[calc(52*var(--u))] rounded-full bg-white/12 text-white flex items-center justify-center mx-auto mb-[calc(10*var(--u))]">
                <Camera
                  className="w-[calc(24*var(--u))] h-[calc(24*var(--u))]"
                  strokeWidth={2}
                />
              </div>
              <p className="text-[calc(14*var(--u))] font-semibold text-white">
                {language === 'id'
                  ? 'Kamera Langsung Belum Aktif'
                  : 'Live Camera Unavailable'}
              </p>
              <p className="text-[calc(11.5*var(--u))] text-white/75 mt-[calc(4*var(--u))] leading-relaxed">
                {language === 'id'
                  ? 'Tekan tombol Kamera HP di atas atau tombol kamera di bawah untuk memotret struk.'
                  : 'Tap Phone Cam above or the shutter button below to capture a receipt.'}
              </p>
            </div>
          )}

          {/* Bingkai 4 Siku Putih + Sinar Laser Pemindai (Sesuai Referensi Gambar) */}
          {(!cameraUnavailable || capturedPreviewUrl) && (
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-[calc(26*var(--u))] pt-[calc(8*var(--u))] pb-[calc(6*var(--u))]">
              <div className="relative w-full max-w-[calc(332*var(--u))] aspect-[3/4.15] max-h-[54dvh]">
                {/* Siku Kiri Atas */}
                <span
                  aria-hidden="true"
                  className={`absolute top-0 left-0 w-[calc(34*var(--u))] h-[calc(34*var(--u))] border-t-[calc(3.5*var(--u))] border-l-[calc(3.5*var(--u))] ${cornerBorderColorClass} rounded-tl-[calc(18*var(--u))] transition-colors duration-200 pointer-events-none`}
                />
                {/* Siku Kanan Atas */}
                <span
                  aria-hidden="true"
                  className={`absolute top-0 right-0 w-[calc(34*var(--u))] h-[calc(34*var(--u))] border-t-[calc(3.5*var(--u))] border-r-[calc(3.5*var(--u))] ${cornerBorderColorClass} rounded-tr-[calc(18*var(--u))] transition-colors duration-200 pointer-events-none`}
                />
                {/* Siku Kiri Bawah */}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-0 w-[calc(34*var(--u))] h-[calc(34*var(--u))] border-b-[calc(3.5*var(--u))] border-l-[calc(3.5*var(--u))] ${cornerBorderColorClass} rounded-bl-[calc(18*var(--u))] transition-colors duration-200 pointer-events-none`}
                />
                {/* Siku Kanan Bawah */}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 right-0 w-[calc(34*var(--u))] h-[calc(34*var(--u))] border-b-[calc(3.5*var(--u))] border-r-[calc(3.5*var(--u))] ${cornerBorderColorClass} rounded-br-[calc(18*var(--u))] transition-colors duration-200 pointer-events-none`}
                />

                {/* Sinar Laser Pemindai 60fps */}
                {!scanResult && (
                  <div
                    aria-hidden="true"
                    className={`absolute inset-x-[calc(6*var(--u))] inset-y-0 pointer-events-none will-change-transform ${
                      isScanning ? 'mykas-laser-beam-fast' : 'mykas-laser-beam'
                    }`}
                  >
                    <div className="w-full h-[calc(3.5*var(--u))] rounded-full bg-white shadow-[0_0_16px_3px_rgba(255,65,95,0.95),0_0_32px_8px_rgba(191,11,44,0.65)]" />
                    <div className="w-full h-[calc(44*var(--u))] bg-gradient-to-b from-[#BF0B2C]/35 via-[#BF0B2C]/12 to-transparent" />
                  </div>
                )}
              </div>

              {/* Pill Instruksi & Status Posisi Struk */}
              <div className="mt-[calc(14*var(--u))] px-[calc(16*var(--u))] py-[calc(9*var(--u))] rounded-[calc(16*var(--u))] bg-black/50 backdrop-blur-md flex items-center gap-[calc(11*var(--u))] max-w-[calc(328*var(--u))]">
                {framingGuidance.isReady ? (
                  <CheckCircle2
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] text-[#34D399] shrink-0"
                    strokeWidth={2}
                  />
                ) : (
                  <ReceiptText
                    className="w-[calc(22*var(--u))] h-[calc(22*var(--u))] text-white shrink-0"
                    strokeWidth={1.9}
                  />
                )}
                <div className="text-left min-w-0">
                  <p
                    className={`text-[calc(12.5*var(--u))] font-semibold leading-tight ${
                      framingGuidance.isReady
                        ? 'text-[#6EE7B7]'
                        : 'text-white'
                    }`}
                  >
                    {framingGuidance.title}
                  </p>
                  <p className="text-[calc(11*var(--u))] font-normal text-white/80 leading-snug mt-[calc(2*var(--u))]">
                    {framingGuidance.subtitle}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Notifikasi Singkat di Atas Dock (misal Info Flash atau Error Scan) */}
          {(toastHint || scanError) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-20 px-[calc(20*var(--u))] mb-[calc(8*var(--u))] flex justify-center"
            >
              <div
                className={`px-[calc(14*var(--u))] py-[calc(8*var(--u))] rounded-[calc(10*var(--u))] backdrop-blur-md text-[calc(11.5*var(--u))] font-medium flex items-center gap-[calc(7*var(--u))] ${
                  scanError
                    ? 'bg-[#BF0B2C]/90 text-white'
                    : 'bg-black/65 text-white'
                }`}
              >
                <AlertCircle className="w-[calc(14.5*var(--u))] h-[calc(14.5*var(--u))] shrink-0" />
                <span>{scanError || toastHint}</span>
                {scanError && (
                  <button
                    type="button"
                    onClick={resetToLiveCamera}
                    className="ml-[calc(4*var(--u))] underline font-semibold shrink-0"
                  >
                    {language === 'id' ? 'Ulangi' : 'Retry'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 3. Dock Kontrol Bawah: Galeri | Tombol Shutter Maroon | Flash */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ paddingBottom: 'calc(18 * var(--u) + var(--sab))' }}
            className="relative z-20 px-[calc(20*var(--u))] pt-[calc(8*var(--u))]"
          >
            <div className="relative mx-auto max-w-[calc(356*var(--u))] h-[calc(58*var(--u))] rounded-[calc(20*var(--u))] bg-black/50 backdrop-blur-md px-[calc(20*var(--u))] flex items-center justify-between">
              {/* Kiri: Galeri */}
              <button
                type="button"
                disabled={isScanning}
                onClick={() => {
                  triggerHaptic(10);
                  if (galleryInputRef.current) {
                    galleryInputRef.current.value = '';
                    galleryInputRef.current.click();
                  }
                }}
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

              {/* Tengah: Tombol Shutter Maroon (#730217) dengan Ring Putih */}
              <button
                type="button"
                disabled={isScanning}
                onClick={() => void handleCaptureShutter()}
                aria-label={language === 'id' ? 'Ambil Foto Struk' : 'Capture Receipt'}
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

              {/* Kanan: Flash */}
              <button
                type="button"
                disabled={isScanning}
                onClick={() => void handleToggleFlash()}
                aria-pressed={flashOn}
                className={`flex items-center gap-[calc(7*var(--u))] disabled:opacity-45 transition-[transform,color] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 ${
                  flashOn ? 'text-[#F28C0F]' : 'text-white'
                }`}
              >
                <Zap
                  className="w-[calc(20*var(--u))] h-[calc(20*var(--u))]"
                  strokeWidth={2}
                  fill={flashOn ? 'currentColor' : 'none'}
                />
                <span className="text-[calc(13*var(--u))] font-semibold">
                  Flash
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
        onClose={resetToLiveCamera}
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
                  ? 'Total nominal belum terbaca jelas. Coba potret ulang dengan Kamera HP atau Zoom 2x, atau isi nominal secara manual.'
                  : 'Total amount was not detected clearly. Try Phone Cam or 2x Zoom, or enter it manually.'}
              </p>
            )}

            {/* Tombol Sekunder Outline Maroon & Utama Solid Maroon */}
            <div className="grid grid-cols-2 gap-[calc(10*var(--u))]">
              <button
                type="button"
                onClick={resetToLiveCamera}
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

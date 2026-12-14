import { Capacitor, registerPlugin } from '@capacitor/core';

export type ReceiptCategoryKey =
  | 'food_drink'
  | 'household'
  | 'shopping'
  | 'transport'
  | 'bills'
  | 'housing'
  | 'health'
  | 'entertainment'
  | 'travel'
  | 'education'
  | 'social'
  | 'other_expense';

export type ReceiptScanEngine = 'mlkit' | 'tesseract' | 'gemini';

export type ReceiptFramingStatus =
  | 'ready'
  | 'too_dark'
  | 'not_detected'
  | 'not_aligned'
  | 'too_far';

export interface ReceiptFieldConfidence {
  merchant: number;
  date: number;
  amount: number;
}

export interface ReceiptAmountEvidence {
  amountLabel: string;
  amountText: string;
  arithmeticMatched?: boolean;
}

export interface ScannedReceiptResult {
  amount: number;
  dateISO: string;
  merchantName: string;
  categoryKey: ReceiptCategoryKey;
  note: string;
  confidence: number;
  fieldConfidence?: ReceiptFieldConfidence;
  evidence?: ReceiptAmountEvidence;
  needsReview?: boolean;
  validationWarnings?: string[];
  engine: ReceiptScanEngine;
  previewDataUrl: string;
  merchantKeys?: string[];
}

export interface ScanReceiptOptions {
  onProgress?: (
    stage: 'preparing' | 'mlkit' | 'offline_ocr' | 'ai',
    progress: number
  ) => void;
}

interface MyKasOcrPlugin {
  recognizeText: (options: {
    imageBase64: string;
  }) => Promise<{ text: string; confidence?: number; lines?: OcrLine[] }>;
}

// Satu baris OCR beserta posisinya (piksel). angle dalam derajat.
export interface OcrLine {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
  angle?: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

// ML Kit mengelompokkan teks per blok (sering per kolom). Susun ulang menjadi
// baris struk berdasarkan posisi, sambil mengoreksi kemiringan foto.
function rebuildRows(lines: OcrLine[]): string {
  const slope = Math.tan((median(lines.map((l) => l.angle ?? 0)) * Math.PI) / 180);
  const tolerance = median(lines.map((l) => l.height)) * 0.6;
  const items = lines
    .map((l) => ({
      text: l.text,
      x: l.left,
      y: l.top + l.height / 2 - (l.left + l.width / 2) * slope
    }))
    .sort((a, b) => a.y - b.y);

  const rows: Array<typeof items> = [];
  for (const item of items) {
    const row = rows[rows.length - 1];
    if (row && item.y - row[row.length - 1].y <= tolerance) row.push(item);
    else rows.push([item]);
  }

  return rows
    .map((row) => row.sort((a, b) => a.x - b.x).map((i) => i.text).join('  '))
    .join('\n');
}

const MyKasOcr = registerPlugin<MyKasOcrPlugin>('MyKasOcr');

interface TesseractWorkerLike {
  setParameters?: (params: Record<string, string>) => Promise<void>;
  recognize: (
    image: HTMLCanvasElement | string
  ) => Promise<{ data?: { text?: string; confidence?: number } }>;
  terminate: () => Promise<void>;
}

interface TesseractGlobalLike {
  createWorker: (langs?: string) => Promise<TesseractWorkerLike>;
}

declare global {
  interface Window {
    Tesseract?: TesseractGlobalLike;
  }
}

interface ParsedReceiptDraft {
  amount: number;
  dateISO: string;
  merchantName: string;
  categoryKey: ReceiptCategoryKey;
  note: string;
  confidence: number;
  fieldConfidence: ReceiptFieldConfidence;
  evidence?: ReceiptAmountEvidence;
  hasStrongTotalLabel: boolean;
  arithmeticMatched: boolean;
  arithmeticConflict?: boolean;
  alphanumericCharCount: number;
  merchantKeys?: string[];
}

interface ValidationSummary {
  isConfidentValid: boolean;
  needsReview: boolean;
  warnings: string[];
}

const VALID_CATEGORIES = new Set<ReceiptCategoryKey>([
  'food_drink',
  'household',
  'shopping',
  'transport',
  'bills',
  'housing',
  'health',
  'entertainment',
  'travel',
  'education',
  'social',
  'other_expense'
]);

const TESSERACT_CDN_URL =
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

const GLOBAL_SCAN_TIMEOUT_MS = 18_000;
const MLKIT_TIMEOUT_MS = 1_800;
const GEMINI_TIMEOUT_MS = 7_500;
const TESSERACT_STAGE_TIMEOUT_MS = 6_500;

let tesseractLoaderPromise: Promise<TesseractGlobalLike> | null = null;
let framingSampleCanvas: HTMLCanvasElement | null = null;

function getTodayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallbackValue: T
): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = window.setTimeout(() => {
      resolve(fallbackValue);
    }, timeoutMs);

    promise
      .then((res) => {
        window.clearTimeout(timer);
        resolve(res);
      })
      .catch(() => {
        window.clearTimeout(timer);
        resolve(fallbackValue);
      });
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file dari galeri.'));
    reader.readAsDataURL(blob);
  });
}

function decodeImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar struk.'));
    img.src = url;
  });
}

async function loadImageElement(
  source: File | Blob | string
): Promise<HTMLImageElement> {
  if (typeof source === 'string') {
    return decodeImageFromUrl(source);
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(source);
    const img = await decodeImageFromUrl(objectUrl);
    URL.revokeObjectURL(objectUrl);
    return img;
  } catch {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
    const dataUrl = await readBlobAsDataUrl(source);
    return decodeImageFromUrl(dataUrl);
  }
}

async function prepareReceiptCanvases(
  source: File | Blob | HTMLCanvasElement | string
): Promise<{
  previewDataUrl: string;
  base64Payload: string;
  ocrCanvas: HTMLCanvasElement;
  isUnreadableBlank: boolean;
}> {
  let sourceWidth = 0;
  let sourceHeight = 0;
  let drawable: CanvasImageSource;

  if (source instanceof HTMLCanvasElement) {
    sourceWidth = source.width;
    sourceHeight = source.height;
    drawable = source;
  } else {
    const img = await loadImageElement(source);
    sourceWidth = img.naturalWidth || img.width;
    sourceHeight = img.naturalHeight || img.height;
    drawable = img;
  }

  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Dimensi gambar tidak valid.');
  }

  // 1. Canvas utama berwarna (maks 1440px, tanpa upscale gambar kecil)
  const aiMaxSide = 1440;
  const aiScale = Math.min(1, aiMaxSide / Math.max(sourceWidth, sourceHeight));
  const aiW = Math.max(1, Math.round(sourceWidth * aiScale));
  const aiH = Math.max(1, Math.round(sourceHeight * aiScale));

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = aiW;
  colorCanvas.height = aiH;
  const colorCtx = colorCanvas.getContext('2d');
  if (!colorCtx) {
    throw new Error('Canvas tidak tersedia di browser ini.');
  }
  colorCtx.fillStyle = '#FFFFFF';
  colorCtx.fillRect(0, 0, aiW, aiH);
  colorCtx.drawImage(drawable, 0, 0, aiW, aiH);

  // Angkat bayangan otomatis jika foto diambil pada pencahayaan agak redup
  let isUnreadableBlank = false;
  try {
    const sampleData = colorCtx.getImageData(0, 0, aiW, aiH);
    const sPixels = sampleData.data;
    const totalPx = aiW * aiH;
    let lumSum = 0;
    for (let p = 0, i = 0; p < totalPx; p++, i += 4) {
      lumSum +=
        sPixels[i] * 0.299 + sPixels[i + 1] * 0.587 + sPixels[i + 2] * 0.114;
    }
    const avgLum = lumSum / Math.max(1, totalPx);

    if (avgLum < 10) {
      isUnreadableBlank = true;
    } else if (avgLum < 120) {
      const liftRatio = Math.min(1.65, 132 / Math.max(24, avgLum));
      for (let i = 0; i < sPixels.length; i += 4) {
        sPixels[i] = Math.min(255, Math.round(sPixels[i] * liftRatio));
        sPixels[i + 1] = Math.min(255, Math.round(sPixels[i + 1] * liftRatio));
        sPixels[i + 2] = Math.min(255, Math.round(sPixels[i + 2] * liftRatio));
      }
      colorCtx.putImageData(sampleData, 0, 0);
    }
  } catch {
    // Abaikan jika manipulasi piksel dibatasi browser
  }

  const previewDataUrl = colorCanvas.toDataURL('image/jpeg', 0.88);
  const base64Payload = previewDataUrl.replace(
    /^data:image\/jpeg;base64,/,
    ''
  );

  // 2. Canvas khusus OCR Offline (maks 1600px, grayscale + peningkatan kontras + dilasi dot-matrix)
  const ocrMaxSide = 1600;
  const ocrScale = Math.min(
    1,
    ocrMaxSide / Math.max(sourceWidth, sourceHeight)
  );
  const ocrW = Math.max(1, Math.round(sourceWidth * ocrScale));
  const ocrH = Math.max(1, Math.round(sourceHeight * ocrScale));

  const ocrCanvas = document.createElement('canvas');
  ocrCanvas.width = ocrW;
  ocrCanvas.height = ocrH;
  const ocrCtx = ocrCanvas.getContext('2d');

  if (ocrCtx) {
    ocrCtx.fillStyle = '#FFFFFF';
    ocrCtx.fillRect(0, 0, ocrW, ocrH);
    ocrCtx.drawImage(colorCanvas, 0, 0, ocrW, ocrH);

    try {
      const imgData = ocrCtx.getImageData(0, 0, ocrW, ocrH);
      const data = imgData.data;
      const pixelCount = ocrW * ocrH;
      const grayBuf = new Uint8ClampedArray(pixelCount);

      let lumSum = 0;
      for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
        const g = Math.round(
          data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
        );
        grayBuf[p] = g;
        lumSum += g;
      }

      const avgLum = lumSum / Math.max(1, pixelCount);
      const midpoint = Math.max(92, Math.min(176, avgLum * 0.96));

      let edgeCount = 0;
      let sampledEdges = 0;
      const step = Math.max(2, Math.floor(Math.min(ocrW, ocrH) / 140));
      for (let y = step; y < ocrH - step; y += step) {
        for (let x = step; x < ocrW - step; x += step) {
          const idx = y * ocrW + x;
          const diffH = Math.abs(grayBuf[idx] - grayBuf[idx + step]);
          const diffV = Math.abs(grayBuf[idx] - grayBuf[idx + step * ocrW]);
          if (diffH >= 18 || diffV >= 18) {
            edgeCount++;
          }
          sampledEdges++;
        }
      }

      const edgeRatio = edgeCount / Math.max(1, sampledEdges);
      if (avgLum < 10 || avgLum > 252 || edgeRatio < 0.005) {
        isUnreadableBlank = true;
      }

      const contrastedBuf = new Uint8ClampedArray(pixelCount);
      for (let y = 0; y < ocrH; y++) {
        for (let x = 0; x < ocrW; x++) {
          const idx = y * ocrW + x;
          const center = grayBuf[idx];
          let smoothed = center;

          if (x > 0 && x < ocrW - 1 && y > 0 && y < ocrH - 1) {
            const neighbors =
              (grayBuf[idx - 1] +
                grayBuf[idx + 1] +
                grayBuf[idx - ocrW] +
                grayBuf[idx + ocrW]) *
              0.25;
            smoothed = center * 0.68 + neighbors * 0.32;
          }

          contrastedBuf[idx] = Math.max(
            0,
            Math.min(255, (smoothed - midpoint) * 1.45 + 136)
          );
        }
      }

      // Dilasi ringan (minimum luminance di tetangga horizontal) agar titik dot-matrix menyatu
      for (let y = 0; y < ocrH; y++) {
        for (let x = 0; x < ocrW; x++) {
          const idx = y * ocrW + x;
          let minVal = contrastedBuf[idx];
          if (x > 0 && contrastedBuf[idx - 1] < minVal) {
            minVal = contrastedBuf[idx - 1];
          }
          if (x < ocrW - 1 && contrastedBuf[idx + 1] < minVal) {
            minVal = contrastedBuf[idx + 1];
          }
          const outVal = Math.round(contrastedBuf[idx] * 0.45 + minVal * 0.55);
          const outIdx = idx * 4;
          data[outIdx] = outVal;
          data[outIdx + 1] = outVal;
          data[outIdx + 2] = outVal;
        }
      }

      ocrCtx.putImageData(imgData, 0, 0);
    } catch {
      // Abaikan jika manipulasi piksel dibatasi browser
    }
  }

  return {
    previewDataUrl,
    base64Payload,
    ocrCanvas,
    isUnreadableBlank
  };
}

export function analyzeReceiptFraming(
  videoEl: HTMLVideoElement | null
): ReceiptFramingStatus {
  if (
    !videoEl ||
    videoEl.readyState < 2 ||
    videoEl.videoWidth <= 0 ||
    videoEl.videoHeight <= 0
  ) {
    return 'not_detected';
  }

  const sampleW = 96;
  const sampleH = 128;

  if (!framingSampleCanvas) {
    framingSampleCanvas = document.createElement('canvas');
    framingSampleCanvas.width = sampleW;
    framingSampleCanvas.height = sampleH;
  }

  const ctx = framingSampleCanvas.getContext('2d', {
    willReadFrequently: true
  });
  if (!ctx) return 'not_detected';

  ctx.drawImage(videoEl, 0, 0, sampleW, sampleH);

  let pixels: Uint8ClampedArray;
  try {
    pixels = ctx.getImageData(0, 0, sampleW, sampleH).data;
  } catch {
    return 'not_detected';
  }

  let lumSum = 0;
  let totalSamples = 0;
  for (let y = 14; y <= 112; y += 2) {
    for (let x = 18; x <= 78; x += 2) {
      const i = (y * sampleW + x) * 4;
      lumSum +=
        pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
      totalSamples++;
    }
  }

  const avgLum = lumSum / Math.max(1, totalSamples);
  if (avgLum < 22) {
    return 'too_dark';
  }

  const paperLumThreshold = Math.max(96, avgLum * 1.02);

  let leftBandTotal = 0;
  let leftBandPaper = 0;
  let centerBandTotal = 0;
  let centerBandPaper = 0;
  let rightBandTotal = 0;
  let rightBandPaper = 0;

  let topBandTotal = 0;
  let topBandPaper = 0;
  let midBandTotal = 0;
  let midBandPaper = 0;
  let bottomBandTotal = 0;
  let bottomBandPaper = 0;

  let outerEdgePaper = 0;
  let outerEdgeTotal = 0;
  let centerInkTransitions = 0;

  for (let y = 14; y <= 112; y += 2) {
    for (let x = 8; x < sampleW - 8; x += 2) {
      const i = (y * sampleW + x) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];

      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const isPaperLike = lum >= paperLumThreshold && chroma <= 34;

      if (x < 18 || x > 78) {
        outerEdgeTotal++;
        if (isPaperLike) outerEdgePaper++;
        continue;
      }

      if (x < 36) {
        leftBandTotal++;
        if (isPaperLike) leftBandPaper++;
      } else if (x <= 60) {
        centerBandTotal++;
        if (isPaperLike) centerBandPaper++;

        const rightIdx = i + 8;
        const rightLum =
          pixels[rightIdx] * 0.299 +
          pixels[rightIdx + 1] * 0.587 +
          pixels[rightIdx + 2] * 0.114;
        if (Math.abs(lum - rightLum) >= 14) {
          centerInkTransitions++;
        }
      } else {
        rightBandTotal++;
        if (isPaperLike) rightBandPaper++;
      }

      if (y <= 44) {
        topBandTotal++;
        if (isPaperLike) topBandPaper++;
      } else if (y <= 78) {
        midBandTotal++;
        if (isPaperLike) midBandPaper++;
      } else {
        bottomBandTotal++;
        if (isPaperLike) bottomBandPaper++;
      }
    }
  }

  const leftRatio = leftBandPaper / Math.max(1, leftBandTotal);
  const centerRatio = centerBandPaper / Math.max(1, centerBandTotal);
  const rightRatio = rightBandPaper / Math.max(1, rightBandTotal);

  const topRatio = topBandPaper / Math.max(1, topBandTotal);
  const midRatio = midBandPaper / Math.max(1, midBandTotal);
  const bottomRatio = bottomBandPaper / Math.max(1, bottomBandTotal);
  const outerRatio = outerEdgePaper / Math.max(1, outerEdgeTotal);

  const totalInsidePaper =
    (leftBandPaper + centerBandPaper + rightBandPaper) /
    Math.max(1, leftBandTotal + centerBandTotal + rightBandTotal);

  if (totalInsidePaper < 0.22 && outerRatio < 0.25) {
    return 'not_detected';
  }

  if (
    Math.abs(leftRatio - rightRatio) > 0.34 ||
    (outerRatio > 0.32 && centerRatio < 0.45) ||
    centerRatio < 0.42
  ) {
    return 'not_aligned';
  }

  if (
    topRatio < 0.26 ||
    midRatio < 0.42 ||
    bottomRatio < 0.26 ||
    totalInsidePaper < 0.38
  ) {
    return 'too_far';
  }

  const inkDensity = centerInkTransitions / Math.max(1, centerBandTotal);
  if (inkDensity < 0.04) {
    return 'too_far';
  }

  return 'ready';
}

function loadTesseractFromCdn(): Promise<TesseractGlobalLike> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window tidak tersedia.'));
  }

  if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
    return Promise.resolve(window.Tesseract);
  }

  if (tesseractLoaderPromise) {
    return tesseractLoaderPromise;
  }

  tesseractLoaderPromise = new Promise<TesseractGlobalLike>(
    (resolve, reject) => {
      const existingScript = document.querySelector<HTMLScriptElement>(
        `script[src="${TESSERACT_CDN_URL}"]`
      );
      if (existingScript) {
        existingScript.addEventListener('load', () => {
          if (window.Tesseract) resolve(window.Tesseract);
          else reject(new Error('Tesseract gagal dimuat.'));
        });
        existingScript.addEventListener('error', () => {
          tesseractLoaderPromise = null;
          reject(new Error('Gagal mengunduh mesin OCR offline.'));
        });
        return;
      }

      const script = document.createElement('script');
      script.src = TESSERACT_CDN_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.Tesseract) {
          resolve(window.Tesseract);
        } else {
          tesseractLoaderPromise = null;
          reject(new Error('Tesseract tidak terinisialisasi.'));
        }
      };
      script.onerror = () => {
        tesseractLoaderPromise = null;
        reject(new Error('Gagal mengunduh mesin OCR offline.'));
      };
      document.head.appendChild(script);
    }
  );

  return tesseractLoaderPromise;
}

function fixOcrDigitTypos(rawNumericToken: string): string {
  return rawNumericToken
    .replace(/[OoQDecu\])]/g, '0')
    .replace(/[Il|!\[]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/[Gb]/g, '6')
    .replace(/[B]/g, '8')
    .replace(/[gq]/g, '9');
}

const MONTH_MAP_ID_EN: Record<string, string> = {
  jan: '01',
  januari: '01',
  january: '01',
  feb: '02',
  februari: '02',
  february: '02',
  mar: '03',
  maret: '03',
  march: '03',
  apr: '04',
  april: '04',
  mei: '05',
  may: '05',
  jun: '06',
  juni: '06',
  june: '06',
  jul: '07',
  juli: '07',
  july: '07',
  agu: '08',
  agt: '08',
  agustus: '08',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  okt: '10',
  oktober: '10',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  des: '12',
  desember: '12',
  dec: '12',
  december: '12'
};

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 2020 || y > 2035) return false;
  if (m < 1 || m > 12) return false;
  if (d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function extractDateFromSingleLine(line: string): string | null {
  // Abaikan nomor versi perangkat lunak seperti V.2026.9.2 atau v2.1.0
  line = line.replace(/\b[vV]\s*\.\s*\d{2,4}(\s*\.\s*\d{1,2}){1,2}\b/g, ' ');

  const lower = line.toLowerCase();

  const namedMonthMatch = lower.match(
    /\b([0-9OoQD]{1,2})\s+(jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun(?:i|e)?|jul(?:i|y)?|agu(?:stus)?|agt|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?)\s+(20[0-9OoQD]{2}|[0-9OoQD]{2})\b/
  );
  if (namedMonthMatch) {
    const dayNum = Number(fixOcrDigitTypos(namedMonthMatch[1]));
    const monthStr = MONTH_MAP_ID_EN[namedMonthMatch[2]];
    const rawYear = fixOcrDigitTypos(namedMonthMatch[3]);
    const yearNum =
      rawYear.length === 2 ? Number(`20${rawYear}`) : Number(rawYear);
    if (monthStr && isValidCalendarDate(yearNum, Number(monthStr), dayNum)) {
      return `${yearNum}-${monthStr}-${String(dayNum).padStart(2, '0')}`;
    }
  }

  const isoMatch = line.match(
    /\b(2[0OoQD][0-9OoQD]{2})\s*[-/.]\s*([0-9OoQDIl|!]{1,2})\s*[-/.]\s*([0-9OoQDIl|!]{1,2})\b/
  );
  if (isoMatch) {
    const y = Number(fixOcrDigitTypos(isoMatch[1]));
    const m = Number(fixOcrDigitTypos(isoMatch[2]));
    const d = Number(fixOcrDigitTypos(isoMatch[3]));
    if (isValidCalendarDate(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const dmyMatch = line.match(
    /\b([0-9OoQDIl|!]{1,2})\s*[-/.]\s*([0-9OoQDIl|!]{1,2})\s*[-/.]\s*(2[0OoQD][0-9OoQDIl|!ZzSsGB]{2}|[0-9OoQDIl|!]{2})\b/
  );
  if (dmyMatch) {
    const d = Number(fixOcrDigitTypos(dmyMatch[1]));
    const m = Number(fixOcrDigitTypos(dmyMatch[2]));
    const rawYearDigits = fixOcrDigitTypos(dmyMatch[3]);
    const y =
      rawYearDigits.length === 2
        ? Number(`20${rawYearDigits}`)
        : Number(rawYearDigits);
    if (isValidCalendarDate(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

function parseReceiptDateISO(lines: string[]): {
  dateISO: string;
  detected: boolean;
} {
  for (const line of lines) {
    if (/(tg[l1]|tanggal|date|waktu|trx)/i.test(line)) {
      const found = extractDateFromSingleLine(line);
      if (found) return { dateISO: found, detected: true };
    }
  }

  for (const line of lines) {
    const found = extractDateFromSingleLine(line);
    if (found) return { dateISO: found, detected: true };
  }

  return { dateISO: getTodayLocalISO(), detected: false };
}

interface ParsedMoneyCandidate {
  value: number;
  rawText: string;
  hasThousandsSep: boolean;
  hasRpPrefix: boolean;
}

const DIGIT_TOKEN_CHARS = '0-9OoQDecuIl|!\\[\\])ZzSsGbBgq';

function extractMoneyCandidatesFromLine(
  line: string,
  allowPlainDigits = false
): ParsedMoneyCandidate[] {
  const sanitizedLine = line
    .replace(/,[0O]{2}\b/g, '')
    .replace(/\.[0O]{2}\b/g, '')
    .replace(/,-/g, '')
    .replace(/[*+~=#]+/g, ' ')
    .replace(/\b\d{1,2}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');

  const formattedRegex = new RegExp(
    `(?:rp\\.?\\s*)?([${DIGIT_TOKEN_CHARS}]{1,3}(?:[.,][${DIGIT_TOKEN_CHARS}]{3})+)\\b`,
    'gi'
  );
  const results: ParsedMoneyCandidate[] = [];
  const consumedSpans: Array<[number, number]> = [];

  let match: RegExpExecArray | null;
  while ((match = formattedRegex.exec(sanitizedLine)) !== null) {
    const fullStr = match[0];
    const numPart = fixOcrDigitTypos(match[1]);
    const digits = numPart.replace(/\D/g, '');
    const val = digits ? Number(digits) : 0;

    if (Number.isFinite(val) && val >= 500 && val <= 100_000_000) {
      results.push({
        value: val,
        rawText: fullStr.trim(),
        hasThousandsSep: true,
        hasRpPrefix: /rp/i.test(fullStr)
      });
      consumedSpans.push([match.index, match.index + fullStr.length]);
    }
  }

  const rpPlainRegex = new RegExp(
    `\\brp\\.?\\s*([${DIGIT_TOKEN_CHARS}]{3,8})\\b`,
    'gi'
  );
  while ((match = rpPlainRegex.exec(sanitizedLine)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const overlaps = consumedSpans.some(([s, e]) => start < e && end > s);
    if (overlaps) continue;

    const numPart = fixOcrDigitTypos(match[1]);
    const digits = numPart.replace(/\D/g, '');
    const val = digits ? Number(digits) : 0;

    if (Number.isFinite(val) && val >= 500 && val <= 100_000_000) {
      results.push({
        value: val,
        rawText: match[0].trim(),
        hasThousandsSep: false,
        hasRpPrefix: true
      });
      consumedSpans.push([start, end]);
    }
  }

  if (allowPlainDigits && results.length === 0) {
    const plainRegex = /\b([0-9OoQDIl|!ZzSsGB]{4,8})\b/g;
    while ((match = plainRegex.exec(sanitizedLine)) !== null) {
      const numPart = fixOcrDigitTypos(match[1]);
      const digits = numPart.replace(/\D/g, '');
      const val = digits ? Number(digits) : 0;
      if (Number.isFinite(val) && val >= 1000 && val <= 50_000_000) {
        results.push({
          value: val,
          rawText: match[0].trim(),
          hasThousandsSep: false,
          hasRpPrefix: false
        });
      }
    }
  }

  return results;
}

function pickBestCandidate(
  candidates: ParsedMoneyCandidate[]
): ParsedMoneyCandidate | null {
  if (candidates.length === 0) return null;

  const formatted = candidates.filter(
    (c) => c.hasThousandsSep || c.hasRpPrefix
  );
  if (formatted.length > 0) {
    return formatted[formatted.length - 1];
  }

  return candidates[candidates.length - 1];
}

interface ParsedAmountResult {
  amount: number;
  hasStrongTotalLabel: boolean;
  arithmeticMatched: boolean;
  arithmeticConflict?: boolean;
  evidence?: ReceiptAmountEvidence;
}

function isAmountOnlyLine(line: string): boolean {
  return /^\s*(rp\.?\s*)?[\d.,]+(,-)?\s*$/i.test(line);
}

function parseReceiptAmountWithEvidence(lines: string[]): ParsedAmountResult {
  const found = findLabeledAmount(lines);
  if (found.amount <= 0 || found.arithmeticMatched) return found;

  const read = (pattern: RegExp): number => {
    const line = lines.find((l) => pattern.test(l));
    if (!line) return 0;
    return pickBestCandidate(extractMoneyCandidatesFromLine(line))?.value ?? 0;
  };
  const cash = read(/\b(tun[a4][i1l]|cash)/i);
  const change = read(/(kemb[a4]l|change)/i);
  const paid = cash > change && change > 0 ? cash - change : 0;

  // Uang dibayar dikurangi kembalian tidak cocok dengan total: minta cek manual.
  return paid > 0 && paid !== found.amount
    ? { ...found, arithmeticConflict: true }
    : found;
}

function findLabeledAmount(lines: string[]): ParsedAmountResult {
  const nonTotalLinePattern =
    /(kemb[a4]l[i1l][a4]n|kemb[a4]l[i1l]|change|tun[a4][i1l]|cash|debit|kredit|credit|qris|ovo|gopay|dana|shopeepay|d[i1l]sk[o0]n|d[i1l]sc[o0]unt|d[i1l]sc\.?|hem[a4]t|p[o0]t[o0]ng[a4]n|t[o0]t[a4]l\s*[i1l]tem|t[o0]t[a4]l\s*qty|t[o0]t[a4]l\s*b[a4]r[a4]ng|t[o0]t[a4]l\s*pcs|t[o0]t[a4]l\s*sebelum|ppn|pajak|tax|pb1|pembulatan|rounding|dpp|voucher|poin|point|trx|receipt|no\.?\s*trans|kasir|cashier|table|meja|telp|phone|npwp|member)/i;

  const subtotalPattern =
    /(sub\s*t[o0]t[a4]l|subt[o0]t[a4]l|t[o0]t[a4]l\s*[i1l]tem|t[o0]t[a4]l\s*b[a4]r[a4]ng)/i;
  const standaloneTotalPattern = /\bt[o0]t[a4]l\b/i;
  const grandTotalPattern =
    /(grand\s*t[o0]t[a4]l|t[o0]t[a4]l\s*b[ae]l[a4]n[ji1l][a4]|t[o0]t[a4]l\s*b[a4]y[a4]r|t[o0]t[a4]l\s*h[a4]rg[a4]|t[o0]t[a4]l\s*tr[a4]ns[a4]ks[i1l]|t[o0]t[a4]l\s*t[a4]g[i1l]h[a4]n|t[o0]t[a4]l\s*[a4]kh[i1l]r|t[o0]t[a4]l\s*setelah\s*diskon|juml[a4]h\s*b[a4]y[a4]r|juml[a4]h\s*pemb[a4]y[a4]r[a4]n|t[o0]t[a4]l\s*due|amount\s*due|net\s*t[o0]t[a4]l|\bnetto\b)/i;

  let cashPaid = 0;
  let changeAmount = -1;
  let subtotalVal = 0;
  let taxVal = 0;
  let discountVal = 0;

  for (const line of lines) {
    if (
      /(tun[a4][i1l]|cash|bayar\b)/i.test(line) &&
      !grandTotalPattern.test(line) &&
      !standaloneTotalPattern.test(line)
    ) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c && c.value > 0) cashPaid = c.value;
    } else if (/(kemb[a4]l[i1l][a4]n|kemb[a4]l[i1l]|change)/i.test(line)) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c) changeAmount = c.value;
    } else if (subtotalPattern.test(line)) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c && c.value > 0) subtotalVal = c.value;
    } else if (/(pajak|ppn|pb1|tax)/i.test(line) && !/dpp/i.test(line)) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c && c.value > 0) taxVal = c.value;
    } else if (
      /(?:t[o0]t[a4]l\s*|o?tal\s*)?(d[i1l]sk[o0]n|d[i1l]sc[o0]unt|d[i1l]sc\.?|hem[a4]t|p[o0]t[o0]ng[a4]n)/i.test(
        line
      )
    ) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c && c.value > 0) discountVal = c.value;
    }
  }

  const cashComputed =
    cashPaid > 0 && changeAmount >= 0 && cashPaid > changeAmount
      ? cashPaid - changeAmount
      : 0;
  const subtotalComputed =
    subtotalVal > 0 ? Math.max(0, subtotalVal + taxVal - discountVal) : 0;

  const checkArithmeticMatch = (val: number): boolean => {
    if (val <= 0) return false;
    const matchCash = cashComputed >= 500 && cashComputed === val;
    const matchSub = subtotalComputed >= 500 && subtotalComputed === val;
    return matchCash || matchSub;
  };

  // Prioritas 1: Label Kuat
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    const labelMatch = line.match(grandTotalPattern);
    if (labelMatch) {
      const sameLine = pickBestCandidate(
        extractMoneyCandidatesFromLine(line, true)
      );
      if (sameLine && sameLine.value > 0) {
        const arith = checkArithmeticMatch(sameLine.value);
        return {
          amount: sameLine.value,
          hasStrongTotalLabel: true,
          arithmeticMatched: arith,
          evidence: {
            amountLabel: labelMatch[0].toUpperCase(),
            amountText: sameLine.rawText,
            arithmeticMatched: arith
          }
        };
      }

      if (i + 1 < lines.length && isAmountOnlyLine(lines[i + 1]) && !isAmountOnlyLine(lines[i + 2] ?? '')) {
        const nextLine = pickBestCandidate(
          extractMoneyCandidatesFromLine(lines[i + 1], true)
        );
        if (nextLine && nextLine.value > 0) {
          const arith = checkArithmeticMatch(nextLine.value);
          return {
            amount: nextLine.value,
            hasStrongTotalLabel: true,
            arithmeticMatched: arith,
            evidence: {
              amountLabel: labelMatch[0].toUpperCase(),
              amountText: nextLine.rawText,
              arithmeticMatched: arith
            }
          };
        }
      }
    }
  }

  // Prioritas 2: Baris "Total" berdiri sendiri
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (subtotalPattern.test(line)) continue;
    if (nonTotalLinePattern.test(line)) continue;

    if (standaloneTotalPattern.test(line)) {
      const sameLine = pickBestCandidate(
        extractMoneyCandidatesFromLine(line, true)
      );
      if (sameLine && sameLine.value > 0) {
        const arith = checkArithmeticMatch(sameLine.value);
        return {
          amount: sameLine.value,
          hasStrongTotalLabel: true,
          arithmeticMatched: arith,
          evidence: {
            amountLabel: 'TOTAL',
            amountText: sameLine.rawText,
            arithmeticMatched: arith
          }
        };
      }

      if (i + 1 < lines.length && isAmountOnlyLine(lines[i + 1]) && !isAmountOnlyLine(lines[i + 2] ?? '')) {
        const nextLine = pickBestCandidate(
          extractMoneyCandidatesFromLine(lines[i + 1], true)
        );
        if (nextLine && nextLine.value > 0) {
          const arith = checkArithmeticMatch(nextLine.value);
          return {
            amount: nextLine.value,
            hasStrongTotalLabel: true,
            arithmeticMatched: arith,
            evidence: {
              amountLabel: 'TOTAL',
              amountText: nextLine.rawText,
              arithmeticMatched: arith
            }
          };
        }
      }
    }
  }

  // Perhitungan dari tunai/kembalian atau subtotal/pajak tidak dijadikan
  // nominal transaksi otomatis. Keduanya hanya boleh menjadi sinyal pendukung.

  return {
    amount: 0,
    hasStrongTotalLabel: false,
    arithmeticMatched: false
  };
}

function isCleanMerchantHeaderLine(rawLine: string): string | null {
  const cleaned = rawLine
    .replace(/[^a-zA-Z0-9\s.&'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 3 || cleaned.length > 36) return null;

  if (
    /(jl\.|jalan|raya|rt\.?|rw\.?|kec\.?|kel\.?|kota|kab\.?|tanggal|tgl|date|kasir|cashier|bon\b|transaksi|receipt|struk\s*pembelian|nota|npwp|telp|wa\/sms|kritik|saran|table|meja|pelanggan|karyawan|terima\s*kasih|reguler|dpp|ppn|inv-|re-?print|cetak\s*ulang)/i.test(
      cleaned
    )
  ) {
    return null;
  }

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.length > 5) return null;

  const hasRealWord = tokens.some((tok) => /^[a-zA-Z]{3,}$/.test(tok));
  if (!hasRealWord) return null;

  const lettersOnly = cleaned.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length < 3) return null;

  const upperCount = (lettersOnly.match(/[A-Z]/g) || []).length;
  const upperRatio = upperCount / lettersOnly.length;

  const isTitleCase = tokens.every(
    (tok) => /^[A-Z][a-z]{1,}$/.test(tok) || /^[A-Z0-9.&'-]+$/.test(tok)
  );
  if (upperRatio < 0.7 && !isTitleCase) {
    return null;
  }

  const noisyShortTokens = tokens.filter(
    (tok) => tok.length <= 2 && !/^(PT|CV|UD|TB|RM|KM|ID|K24)$/i.test(tok)
  );
  if (noisyShortTokens.length >= 2) {
    return null;
  }

  return cleaned;
}

function detectMerchantAndCategory(lines: string[]): {
  merchantName: string;
  merchantDetected: boolean;
  categoryKey: ReceiptCategoryKey;
} {
  const joined = lines.join(' ').toLowerCase();

  let categoryKey: ReceiptCategoryKey = 'shopping';
  const isMinimarket = /alfa\s*(mart|midi)|indomaret|indomarco|lawson|family\s*mart|circle\s*k/i.test(
    lines.slice(0, 6).join(' ')
  );
  if (isMinimarket) {
    categoryKey = 'shopping';
  } else if (
    /\b(pertamina|spbu|shell|pertalite|pertamax|dexlite|solar|parkir|parking|gojek|grab|bluebird|kai|whoosh|tol)\b/i.test(
      joined
    )
  ) {
    categoryKey = 'transport';
  } else if (
    /\b(apotek|kimia\s*farma|k-?24|guardian|watsons|century|klinik|rumah\s*sakit|obat|vitamin)\b/i.test(
      joined
    )
  ) {
    categoryKey = 'health';
  } else if (
    /\b(pln|listrik|token|pdam|telkom|indihome|bpjs|pulsa|paket\s*data)\b/i.test(
      joined
    )
  ) {
    categoryKey = 'bills';
  } else if (
    /\b(tar[oa][bt]un|s[o0]laria|bakmi\s*gm|mie\s*gacoan|gacoan|richeese|es\s*teler|kopi|coffee|cafe|kafe|resto|restaurant|restoran|warung|warteg|mie|bakso|ayam|bebek|padang|soto|sate|mcd|kfc|hokben|mixue|starbucks|chatime|fore|kenangan|janji\s*jiwa|tomoro|j\.?co|breadtalk|bakery|roti|nasi|es\s*teh|matcha|raspberry|latte|boba)\b/i.test(
      joined
    )
  ) {
    categoryKey = 'food_drink';
  }

  const knownMerchants: Array<{ pattern: RegExp; name: string }> = [
    {
      pattern:
        /alf[a-z0-9]{1,3}mid[il1]|alfamidi|alfmhid|midi\s*utama|alfacare/i,
      name: 'Alfamidi'
    },
    {
      pattern:
        /alf[a-z0-9]{1,3}mart|alfamart|alfagift|sumber\s*alfaria/i,
      name: 'Alfamart'
    },
    {
      pattern: /ind[o0]m[a-z0-9]{1,3}ret|indomaret|indomarco/i,
      name: 'Indomaret'
    },
    { pattern: /tar[oa][bt]un/i, name: 'Tarobun' },
    { pattern: /s[o0]laria/i, name: 'Solaria' },
    { pattern: /super\s*ind[o0]|superindo/i, name: 'Super Indo' },
    { pattern: /l[o0]zy\s*warehouse/i, name: 'Lozy Warehouse Sale' },
    { pattern: /h[o0]l\s*l\s*and\s*bakery/i, name: 'Holland Bakery' },
    { pattern: /hypermart/i, name: 'Hypermart' },
    { pattern: /transmart/i, name: 'Transmart' },
    { pattern: /family\s*mart|familymart/i, name: 'FamilyMart' },
    { pattern: /lawson/i, name: 'Lawson' },
    { pattern: /circle\s*k/i, name: 'Circle K' },
    { pattern: /pertamina|spbu/i, name: 'SPBU Pertamina' },
    { pattern: /shell/i, name: 'SPBU Shell' },
    { pattern: /kimia\s*farma/i, name: 'Apotek Kimia Farma' },
    { pattern: /k-?24/i, name: 'Apotek K-24' },
    { pattern: /guardian/i, name: 'Guardian' },
    { pattern: /watsons/i, name: 'Watsons' },
    { pattern: /starbucks/i, name: 'Starbucks' },
    { pattern: /kopi\s*kenangan/i, name: 'Kopi Kenangan' },
    { pattern: /fore\s*coffee/i, name: 'Fore Coffee' },
    { pattern: /janji\s*jiwa/i, name: 'Janji Jiwa' },
    { pattern: /tomoro/i, name: 'Tomoro Coffee' },
    { pattern: /chatime/i, name: 'Chatime' },
    { pattern: /mixue/i, name: 'Mixue' },
    { pattern: /j\.?co/i, name: 'J.CO' },
    { pattern: /bakmi\s*gm/i, name: 'Bakmi GM' },
    { pattern: /gacoan/i, name: 'Mie Gacoan' },
    { pattern: /richeese/i, name: 'Richeese Factory' },
    { pattern: /hokben/i, name: 'HokBen' },
    { pattern: /kfc/i, name: 'KFC' },
    { pattern: /mcdonald/i, name: "McDonald's" }
  ];

  for (const item of knownMerchants) {
    if (item.pattern.test(joined)) {
      return { merchantName: item.name, merchantDetected: true, categoryKey };
    }
  }

  for (const line of lines.slice(0, 6)) {
    const cleanHeader = isCleanMerchantHeaderLine(line);
    if (cleanHeader) {
      return {
        merchantName: cleanHeader,
        merchantDetected: true,
        categoryKey
      };
    }
  }

  return {
    merchantName: 'Struk Belanja',
    merchantDetected: false,
    categoryKey
  };
}

// ---- Ingatan nama toko dari koreksi pengguna (tersimpan di perangkat) ----
const MERCHANT_MEMORY_KEY = 'mykas_merchant_memory_v1';
const MERCHANT_MEMORY_LIMIT = 200;

// Ciri toko dari kepala struk: telepon dan NPWP, lalu alamat, lalu nama terbaca.
function extractMerchantKeys(lines: string[], detectedName: string): string[] {
  const contacts: string[] = [];
  let address = '';

  for (const line of lines.slice(0, 10)) {
    if (/member|pelanggan|customer/i.test(line)) continue;

    const npwp = line.match(/npwp\D*([\d.\-\s]{15,})/i)?.[1].replace(/\D/g, '');
    if (npwp && npwp.length >= 15) contacts.push(`npwp:${npwp}`);

    const phone = line.match(/(?:\+?62|\b0)[\d\s-]{7,14}\d/)?.[0];
    const isContactLine =
      /(telp|tlp|phone|whats\s*app|\bwa\b|\bhp\b|sms|call)/i.test(line) ||
      (phone !== undefined && line.trim() === phone.trim());
    if (phone && isContactLine && !/npwp/i.test(line)) {
      contacts.push(`tel:${phone.replace(/\D/g, '').replace(/^62/, '0')}`);
    }

    if (!address && /^(jl\b|jln\b|jalan\b)/i.test(line)) {
      const normalized = line.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalized.length >= 10) address = `addr:${normalized}`;
    }
  }

  if (contacts.length > 0) return contacts;
  if (address) return [address];
  const name = detectedName.toLowerCase().replace(/[^a-z0-9]/g, '');
  return detectedName !== 'Struk Belanja' && name ? [`name:${name}`] : [];
}

function readMerchantMemory(): Array<[string, string]> {
  try {
    const parsed = JSON.parse(localStorage.getItem(MERCHANT_MEMORY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recallMerchant(keys: string[]): string | null {
  const memory = new Map(readMerchantMemory());
  for (const key of keys) {
    const name = memory.get(key);
    if (name) return name;
  }
  return null;
}

export function rememberMerchant(keys: string[] | undefined, name: string): void {
  const clean = name.trim();
  if (!keys?.length || !clean || clean === 'Struk Belanja') return;
  const memory = new Map(readMerchantMemory());
  for (const key of keys) {
    memory.delete(key);
    memory.set(key, clean);
  }
  try {
    localStorage.setItem(
      MERCHANT_MEMORY_KEY,
      JSON.stringify([...memory].slice(-MERCHANT_MEMORY_LIMIT))
    );
  } catch {
    // Penyimpanan penuh atau diblokir: scan tetap berjalan tanpa ingatan
  }
}

function parseIndonesianReceiptText(
  rawText: string,
  rawConfidence = 70
): ParsedReceiptDraft {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const alphanumericCharCount = rawText.replace(/[^a-zA-Z0-9]/g, '').length;
  const amountParsed = parseReceiptAmountWithEvidence(lines);
  const dateParsed = parseReceiptDateISO(lines);
  const merchantParsed = detectMerchantAndCategory(lines);
  const normalizedRawConfidence =
    rawConfidence > 1 ? rawConfidence / 100 : rawConfidence;
  const baseConf = Math.max(0, Math.min(0.95, normalizedRawConfidence || 0.65));

  // Skor OCR hanya mencerminkan kualitas pembacaan karakter, bukan kepastian
  // bahwa angka tersebut benar-benar merupakan total transaksi.
  const amountConf =
    amountParsed.amount <= 0
      ? 0
      : amountParsed.hasStrongTotalLabel
        ? baseConf
        : Math.min(0.7, baseConf);

  const fieldConfidence: ReceiptFieldConfidence = {
    merchant: merchantParsed.merchantDetected ? baseConf : 0.45,
    date: dateParsed.detected ? baseConf : 0.5,
    amount: amountConf
  };

  return {
    amount: amountParsed.amount,
    dateISO: dateParsed.dateISO,
    merchantName: merchantParsed.merchantName,
    categoryKey: merchantParsed.categoryKey,
    note: merchantParsed.merchantName,
    confidence:
      Math.round(((amountConf + fieldConfidence.merchant) / 2) * 100) / 100,
    fieldConfidence,
    evidence: amountParsed.evidence,
    hasStrongTotalLabel: amountParsed.hasStrongTotalLabel,
    arithmeticMatched: amountParsed.arithmeticMatched,
    arithmeticConflict: amountParsed.arithmeticConflict,
    alphanumericCharCount,
    merchantKeys: extractMerchantKeys(lines, merchantParsed.merchantName)
  };
}

function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  return isValidCalendarDate(year, month, day);
}

function evidenceMatchesAmount(
  amount: number,
  evidence?: ReceiptAmountEvidence
): boolean {
  if (!evidence?.amountText?.trim() || amount <= 0) return false;
  const candidates = extractMoneyCandidatesFromLine(evidence.amountText, true);
  return candidates.some((candidate) => candidate.value === amount);
}

function validateParsedReceipt(draft: ParsedReceiptDraft): ValidationSummary {
  const warnings: string[] = [];
  const amountInRange =
    Number.isSafeInteger(draft.amount) &&
    draft.amount >= 500 &&
    draft.amount <= 100_000_000;
  const evidenceValid = evidenceMatchesAmount(draft.amount, draft.evidence);
  const labelValid = Boolean(
    draft.evidence?.amountLabel &&
      /(grand\s*total|total|jumlah\s*bayar|amount\s*due|netto)/i.test(
        // OCR struk sering membaca O sebagai 0 dan A sebagai 4.
        draft.evidence.amountLabel.replace(/0/g, 'O').replace(/4/g, 'A')
      )
  );

  if (!amountInRange) warnings.push('amount_missing_or_out_of_range');
  if (!evidenceValid || !labelValid || !draft.hasStrongTotalLabel) {
    warnings.push('amount_weak_or_unverified_evidence');
  }
  if (draft.merchantName === 'Struk Belanja') {
    warnings.push('merchant_not_detected');
  }
  if (!isValidIsoCalendarDate(draft.dateISO) || draft.fieldConfidence.date < 0.7) {
    warnings.push('date_missing_or_invalid');
  }

  if (draft.arithmeticConflict) warnings.push('amount_arithmetic_conflict');

  const isConfidentValid =
    !draft.arithmeticConflict &&
    amountInRange &&
    evidenceValid &&
    labelValid &&
    draft.hasStrongTotalLabel &&
    draft.fieldConfidence.amount >= 0.8;

  return {
    isConfidentValid,
    needsReview: !isConfidentValid || warnings.length > 0,
    warnings: [...new Set(warnings)]
  };
}

async function tryNativeMlKitOcr(
  base64Payload: string
): Promise<ParsedReceiptDraft | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }

  try {
    const res = await withTimeout(
      MyKasOcr.recognizeText({ imageBase64: base64Payload }),
      MLKIT_TIMEOUT_MS,
      null
    );
    if (!res) return null;
    const text = (res.lines?.length ? rebuildRows(res.lines) : res.text || '').trim();
    if (!text) return null;
    return parseIndonesianReceiptText(text, res.confidence ?? 86);
  } catch {
    return null;
  }
}

async function runOfflineTesseractOcr(
  ocrCanvas: HTMLCanvasElement
): Promise<ParsedReceiptDraft | null> {
  return withTimeout<ParsedReceiptDraft | null>(
    (async () => {
      const tesseract = await loadTesseractFromCdn();
      const worker = await tesseract.createWorker('ind+eng');

      try {
        if (typeof worker.setParameters === 'function') {
          await worker
            .setParameters({
              tessedit_pageseg_mode: '6',
              preserve_interword_spaces: '1'
            })
            .catch(() => {});
        }

        const firstOutput = await worker.recognize(ocrCanvas);
        const firstResult = parseIndonesianReceiptText(
          firstOutput?.data?.text || '',
          firstOutput?.data?.confidence ?? 68
        );

        if (firstResult.alphanumericCharCount < 8) {
          return firstResult;
        }

        if (firstResult.amount > 0 && firstResult.hasStrongTotalLabel) {
          return firstResult;
        }

        if (typeof worker.setParameters === 'function') {
          await worker
            .setParameters({
              tessedit_pageseg_mode: '4',
              preserve_interword_spaces: '1'
            })
            .catch(() => {});
          const secondOutput = await worker.recognize(ocrCanvas);
          const secondResult = parseIndonesianReceiptText(
            secondOutput?.data?.text || '',
            secondOutput?.data?.confidence ?? 68
          );
          if (
            secondResult.amount > 0 &&
            (secondResult.hasStrongTotalLabel || firstResult.amount <= 0)
          ) {
            const bestMerchant =
              secondResult.merchantName !== 'Struk Belanja'
                ? secondResult.merchantName
                : firstResult.merchantName;
            return {
              ...secondResult,
              merchantName: bestMerchant,
              note: bestMerchant
            };
          }
        }

        return firstResult;
      } finally {
        await worker.terminate().catch(() => {});
      }
    })(),
    TESSERACT_STAGE_TIMEOUT_MS,
    null
  );
}

async function tryGeminiReceiptApi(
  base64Payload: string
): Promise<ParsedReceiptDraft | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    GEMINI_TIMEOUT_MS
  );

  try {
    const response = await fetch('/api/scan-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        imageBase64: base64Payload,
        mimeType: 'image/jpeg'
      })
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      ok?: boolean;
      result?: {
        amount?: number;
        dateISO?: string;
        merchantName?: string;
        categoryKey?: ReceiptCategoryKey;
        confidence?:
          | number
          | { merchant?: number; date?: number; amount?: number };
        evidence?: { amountLabel?: string; amountText?: string };
      };
    };

    if (!payload.ok || !payload.result) {
      return null;
    }

    const amount = Math.max(
      0,
      Math.round(Number(payload.result.amount || 0))
    );
    const categoryKey =
      payload.result.categoryKey &&
      VALID_CATEGORIES.has(payload.result.categoryKey)
        ? payload.result.categoryKey
        : 'shopping';

    const dateISO =
      typeof payload.result.dateISO === 'string' &&
      isValidIsoCalendarDate(payload.result.dateISO)
        ? payload.result.dateISO
        : '';

    const merchantName =
      typeof payload.result.merchantName === 'string' &&
      payload.result.merchantName.trim()
        ? payload.result.merchantName.trim()
        : 'Struk Belanja';

    if (amount <= 0 && merchantName === 'Struk Belanja') {
      return null;
    }

    const rawConf = payload.result.confidence;
    const normalizeConfidence = (value: unknown, fallback: number): number => {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return fallback;
      const normalized = numeric > 1 ? numeric / 100 : numeric;
      return Math.max(0, Math.min(0.79, normalized));
    };
    const fieldConfidence: ReceiptFieldConfidence =
      typeof rawConf === 'object' && rawConf !== null
        ? {
            merchant: normalizeConfidence(rawConf.merchant, merchantName !== 'Struk Belanja' ? 0.75 : 0),
            date: normalizeConfidence(rawConf.date, dateISO ? 0.75 : 0),
            amount: normalizeConfidence(rawConf.amount, amount > 0 ? 0.75 : 0)
          }
        : {
            merchant: merchantName !== 'Struk Belanja' ? 0.75 : 0,
            date: dateISO ? 0.75 : 0,
            amount:
              typeof rawConf === 'number'
                ? normalizeConfidence(rawConf, 0.75)
                : amount > 0
                  ? 0.75
                  : 0
          };

    const evidence: ReceiptAmountEvidence | undefined =
      payload.result.evidence?.amountLabel &&
      payload.result.evidence?.amountText
        ? {
            amountLabel: payload.result.evidence.amountLabel,
            amountText: payload.result.evidence.amountText
          }
        : undefined;

    return {
      amount,
      dateISO,
      merchantName,
      categoryKey,
      note: merchantName,
      confidence: fieldConfidence.amount,
      fieldConfidence,
      evidence,
      hasStrongTotalLabel: Boolean(evidence?.amountLabel && evidence?.amountText),
      arithmeticMatched: false,
      alphanumericCharCount: merchantName.length + String(amount).length
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function createEmptyDraft(): ParsedReceiptDraft {
  return {
    amount: 0,
    dateISO: getTodayLocalISO(),
    merchantName: 'Struk Belanja',
    categoryKey: 'shopping',
    note: 'Struk Belanja',
    confidence: 0,
    fieldConfidence: { merchant: 0, date: 0, amount: 0 },
    hasStrongTotalLabel: false,
    arithmeticMatched: false,
    alphanumericCharCount: 0
  };
}

function finalizeResult(
  draft: ParsedReceiptDraft,
  engine: ReceiptScanEngine,
  previewDataUrl: string
): ScannedReceiptResult {
  const validation = validateParsedReceipt(draft);
  const learned = recallMerchant(draft.merchantKeys ?? []);
  return {
    amount: draft.amount,
    dateISO: draft.dateISO,
    merchantName: learned ?? draft.merchantName,
    categoryKey: draft.categoryKey,
    note: learned ?? draft.merchantName,
    confidence: draft.confidence,
    fieldConfidence: draft.fieldConfidence,
    evidence: draft.evidence,
    needsReview: validation.needsReview,
    validationWarnings: validation.warnings,
    engine,
    previewDataUrl,
    merchantKeys: draft.merchantKeys
  };
}

export async function scanReceiptHybrid(
  source: File | Blob | HTMLCanvasElement | string,
  options: ScanReceiptOptions = {}
): Promise<ScannedReceiptResult> {
  const { onProgress } = options;
  onProgress?.('preparing', 0.15);
  const { previewDataUrl, base64Payload, ocrCanvas, isUnreadableBlank } =
    await prepareReceiptCanvases(source);

  if (isUnreadableBlank) {
    onProgress?.('offline_ocr', 1);
    return finalizeResult(createEmptyDraft(), 'tesseract', previewDataUrl);
  }

  const pipelinePromise = (async (): Promise<ScannedReceiptResult> => {
    onProgress?.('mlkit', 0.3);
    const mlKitDraft = await tryNativeMlKitOcr(base64Payload);
    const mlValidation = mlKitDraft
      ? validateParsedReceipt(mlKitDraft)
      : null;

    // Hasil lokal yang kuat dengan bukti nominal valid tidak perlu memanggil AI.
    if (mlKitDraft && mlValidation?.isConfidentValid) {
      onProgress?.('mlkit', 1);
      return finalizeResult(mlKitDraft, 'mlkit', previewDataUrl);
    }

    onProgress?.('offline_ocr', 0.55);
    const tesseractDraft = await runOfflineTesseractOcr(ocrCanvas);

    const localDrafts = [mlKitDraft, tesseractDraft].filter(
      (item): item is ParsedReceiptDraft => Boolean(item)
    );
    const localConfident = localDrafts.filter((item) =>
      validateParsedReceipt(item).isConfidentValid
    );

    if (localConfident.length === 1) {
      const chosen = localConfident[0];
      const otherLocal = chosen === mlKitDraft ? tesseractDraft : mlKitDraft;
      const otherDisagrees = Boolean(
        otherLocal && otherLocal.amount > 0 && otherLocal.amount !== chosen.amount
      );
      if (!otherDisagrees) {
        onProgress?.('offline_ocr', 1);
        return finalizeResult(
          chosen,
          chosen === mlKitDraft ? 'mlkit' : 'tesseract',
          previewDataUrl
        );
      }
    }

    if (
      localConfident.length === 2 &&
      mlKitDraft?.amount === tesseractDraft?.amount
    ) {
      onProgress?.('offline_ocr', 1);
      return finalizeResult(
        mlKitDraft!,
        'mlkit',
        previewDataUrl
      );
    }

    const isOnline =
      typeof navigator === 'undefined' || navigator.onLine !== false;
    let geminiDraft: ParsedReceiptDraft | null = null;
    if (isOnline) {
      onProgress?.('ai', 0.78);
      geminiDraft = await tryGeminiReceiptApi(base64Payload);
    }
    if (geminiDraft) {
      // Ciri toko hanya tersedia dari teks OCR lokal
      geminiDraft.merchantKeys = localDrafts.find(
        (item) => item.merchantKeys?.length
      )?.merchantKeys;
    }

    const geminiValid = geminiDraft
      ? validateParsedReceipt(geminiDraft).isConfidentValid
      : false;
    const localAmounts = new Set(
      localDrafts.map((item) => item.amount).filter((amount) => amount > 0)
    );

    // AI hanya menguatkan hasil bila bukti total valid dan nominalnya sejalan
    // dengan OCR lokal. Jika berbeda, jangan memilih salah satu secara diam-diam.
    if (geminiDraft && geminiValid && localAmounts.has(geminiDraft.amount)) {
      onProgress?.('ai', 1);
      return finalizeResult(geminiDraft, 'gemini', previewDataUrl);
    }

    if (geminiDraft && geminiValid && localAmounts.size === 0) {
      onProgress?.('ai', 1);
      return finalizeResult(
        { ...geminiDraft, fieldConfidence: { ...geminiDraft.fieldConfidence, amount: Math.min(geminiDraft.fieldConfidence.amount, 0.79) } },
        'gemini',
        previewDataUrl
      );
    }

    const candidates = [mlKitDraft, tesseractDraft, geminiDraft].filter(
      (item): item is ParsedReceiptDraft => Boolean(item && item.amount > 0)
    );
    const amountValues = new Set(candidates.map((item) => item.amount));
    let bestDraft = candidates[0] || createEmptyDraft();

    if (amountValues.size > 1) {
      // Konflik nominal: kosongkan nominal agar pengguna mengisi/memeriksa manual.
      bestDraft = {
        ...bestDraft,
        amount: 0,
        evidence: undefined,
        hasStrongTotalLabel: false,
        arithmeticMatched: false,
        fieldConfidence: { ...bestDraft.fieldConfidence, amount: 0 },
        confidence: Math.min(bestDraft.confidence, 0.4)
      };
    } else if (candidates.length > 1) {
      bestDraft = candidates.find((item) => item.evidence) || bestDraft;
    }

    onProgress?.('offline_ocr', 1);
    const engine: ReceiptScanEngine =
      bestDraft === geminiDraft
        ? 'gemini'
        : bestDraft === mlKitDraft
          ? 'mlkit'
          : 'tesseract';
    return finalizeResult(bestDraft, engine, previewDataUrl);
  })();

  return withTimeout(
    pipelinePromise,
    GLOBAL_SCAN_TIMEOUT_MS,
    finalizeResult(createEmptyDraft(), 'tesseract', previewDataUrl)
  );
}

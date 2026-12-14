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
  }) => Promise<{ text: string; confidence?: number }>;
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
  alphanumericCharCount: number;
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

const GLOBAL_SCAN_TIMEOUT_MS = 12_000;
const TESSERACT_STAGE_TIMEOUT_MS = 7_500;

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

  const previewDataUrl = colorCanvas.toDataURL('image/jpeg', 0.86);
  const base64Payload = previewDataUrl.replace(
    /^data:image\/jpeg;base64,/,
    ''
  );

  // 2. Canvas khusus OCR Offline (maks 1800px, tanpa upscale gambar kecil, grayscale + kontras)
  const ocrMaxSide = 1800;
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

  let isUnreadableBlank = false;

  if (ocrCtx) {
    ocrCtx.fillStyle = '#FFFFFF';
    ocrCtx.fillRect(0, 0, ocrW, ocrH);
    ocrCtx.drawImage(drawable, 0, 0, ocrW, ocrH);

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
      const midpoint = Math.max(96, Math.min(172, avgLum * 0.96));

      // Hitung variasi ketajaman/tepi cepat untuk mendeteksi foto gelap total atau polos kosong
      let edgeCount = 0;
      let sampledEdges = 0;
      const step = Math.max(2, Math.floor(Math.min(ocrW, ocrH) / 140));
      for (let y = step; y < ocrH - step; y += step) {
        for (let x = step; x < ocrW - step; x += step) {
          const idx = y * ocrW + x;
          const diffH = Math.abs(grayBuf[idx] - grayBuf[idx + step]);
          const diffV = Math.abs(grayBuf[idx] - grayBuf[idx + step * ocrW]);
          if (diffH >= 22 || diffV >= 22) {
            edgeCount++;
          }
          sampledEdges++;
        }
      }

      const edgeRatio = edgeCount / Math.max(1, sampledEdges);
      if (avgLum < 22 || avgLum > 250 || edgeRatio < 0.008) {
        isUnreadableBlank = true;
      }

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
            smoothed = center * 0.74 + neighbors * 0.26;
          }

          const contrasted = Math.max(
            0,
            Math.min(255, (smoothed - midpoint) * 1.45 + 136)
          );

          const outIdx = idx * 4;
          data[outIdx] = contrasted;
          data[outIdx + 1] = contrasted;
          data[outIdx + 2] = contrasted;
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
  if (avgLum < 52) {
    return 'too_dark';
  }

  const paperLumThreshold = Math.max(108, avgLum * 1.03);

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

// Koreksi karakter OCR dibatasi khusus pada kandidat token angka (termasuk kurung tutup ')' yang sering terbaca dari '0')
function fixOcrDigitTypos(rawNumericToken: string): string {
  return rawNumericToken
    .replace(/[OoQD\])]/g, '0')
    .replace(/[Il|!\[]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/[G]/g, '6')
    .replace(/[B]/g, '8');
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
    if (/(tgl|tanggal|date|waktu|trx)/i.test(line)) {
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

  const formattedRegex =
    /(?:rp\.?\s*)?([0-9OoQDIl|!\[\])ZzSsGB]{1,3}(?:[.,][0-9OoQDIl|!\[\])ZzSsGB]{3})+)/gi;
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

  const rpPlainRegex = /\brp\.?\s*([0-9OoQDIl|!\[\])ZzSsGB]{3,8})\b/gi;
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
  evidence?: ReceiptAmountEvidence;
}

/**
 * Parser 4 Lapisan + Validasi Aritmetika:
 * 1. Label kuat (Grand Total / Total Bayar / Total Belanja / Jumlah Pembayaran / Net Total)
 * 2. Baris "Total" berdiri sendiri (bukan Subtotal / Total Item / Total Disc)
 * 3. Validasi silang Tunai - Kembalian
 * 4. Validasi silang Subtotal / Total Item + Pajak - Diskon
 */
function parseReceiptAmountWithEvidence(lines: string[]): ParsedAmountResult {
  const nonTotalLinePattern =
    /(kembalian|kembali|change|tunai|cash|debit|kredit|credit|qris|ovo|gopay|dana|shopeepay|diskon|discount|disc\.?|hemat|potongan|total\s*item|total\s*qty|total\s*barang|total\s*pcs|total\s*sebelum|ppn|pajak|tax|pb1|pembulatan|rounding|dpp|voucher|poin|point|trx|receipt|no\.?\s*trans|kasir|cashier|table|meja|telp|phone|npwp|member)/i;

  const subtotalPattern =
    /(sub\s*t[o0]tal|subt[o0]tal|total\s*item|total\s*barang)/i;
  const standaloneTotalPattern = /\bt[o0]tal\b/i;
  const grandTotalPattern =
    /(grand\s*t[o0]tal|t[o0]tal\s*b[ae]lan[ji1l]a|t[o0]tal\s*bayar|t[o0]tal\s*harga|t[o0]tal\s*transaksi|t[o0]tal\s*tagihan|t[o0]tal\s*akhir|t[o0]tal\s*setelah\s*diskon|jumlah\s*bayar|jumlah\s*pembayaran|t[o0]tal\s*due|amount\s*due|net\s*t[o0]tal|\bnetto\b)/i;

  let cashPaid = 0;
  let changeAmount = -1;
  let subtotalVal = 0;
  let taxVal = 0;
  let discountVal = 0;

  for (const line of lines) {
    if (
      /(tunai|cash|bayar\b)/i.test(line) &&
      !grandTotalPattern.test(line) &&
      !standaloneTotalPattern.test(line)
    ) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c && c.value > 0) cashPaid = c.value;
    } else if (/(kembalian|kembali|change)/i.test(line)) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c) changeAmount = c.value;
    } else if (subtotalPattern.test(line)) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c && c.value > 0) subtotalVal = c.value;
    } else if (/(pajak|ppn|pb1|tax)/i.test(line)) {
      const c = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (c && c.value > 0) taxVal = c.value;
    } else if (/(diskon|discount|disc\.?|hemat|potongan)/i.test(line)) {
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
    const matchCash = cashComputed >= 500 && Math.abs(cashComputed - val) <= 100;
    const matchSub =
      subtotalComputed >= 500 && Math.abs(subtotalComputed - val) <= 100;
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

      if (i + 1 < lines.length && !nonTotalLinePattern.test(lines[i + 1])) {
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

      if (i + 1 < lines.length && !nonTotalLinePattern.test(lines[i + 1])) {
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

  // Prioritas 3: Hitung silang Tunai - Kembalian
  if (cashComputed >= 500) {
    return {
      amount: cashComputed,
      hasStrongTotalLabel: false,
      arithmeticMatched: true,
      evidence: {
        amountLabel: 'TUNAI - KEMBALIAN',
        amountText: String(cashComputed),
        arithmeticMatched: true
      }
    };
  }

  // Prioritas 4: Hitung silang Subtotal / Total Item + Pajak - Diskon
  if (subtotalComputed >= 500) {
    return {
      amount: subtotalComputed,
      hasStrongTotalLabel: false,
      arithmeticMatched: true,
      evidence: {
        amountLabel: 'SUBTOTAL',
        amountText: String(subtotalComputed),
        arithmeticMatched: true
      }
    };
  }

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
    /(jl\.|jalan|raya|rt\.?|rw\.?|kec\.?|kel\.?|kota|kab\.?|tanggal|tgl|date|kasir|cashier|bon\b|transaksi|receipt|struk\s*pembelian|nota|npwp|telp|wa\/sms|kritik|saran|table|meja|pelanggan|karyawan|terima\s*kasih|reguler|dpp|ppn|inv-)/i.test(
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
  if (
    /(pertamina|spbu|shell|pertalite|pertamax|dexlite|solar|parkir|parking|gojek|grab|bluebird|kai|whoosh|tol\b)/i.test(
      joined
    )
  ) {
    categoryKey = 'transport';
  } else if (
    /(apotek|kimia\s*farma|k-?24|guardian|watsons|century|klinik|rumah\s*sakit|obat|vitamin)/i.test(
      joined
    )
  ) {
    categoryKey = 'health';
  } else if (
    /(pln|listrik|token|pdam|telkom|indihome|bpjs|pulsa|paket\s*data)/i.test(
      joined
    )
  ) {
    categoryKey = 'bills';
  } else if (
    /(tar[oa][bt]un|s[o0]laria|bakmi\s*gm|mie\s*gacoan|gacoan|richeese|es\s*teler|kopi|coffee|cafe|kafe|resto|restaurant|restoran|warung|warteg|mie|bakso|ayam|bebek|padang|soto|sate|mcd|kfc|hokben|mixue|starbucks|chatime|fore|kenangan|janji\s*jiwa|tomoro|j\.?co|breadtalk|bakery|roti|nasi|es\s*teh|matcha|raspberry|latte|boba)/i.test(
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
      pattern: /alf[a-z0-9]{1,3}mart|alfamart|sumber\s*alfaria/i,
      name: 'Alfamart'
    },
    {
      pattern: /ind[o0]m[a-z0-9]{1,3}ret|indomaret|indomarco/i,
      name: 'Indomaret'
    },
    { pattern: /tar[oa][bt]un/i, name: 'Tarobun' },
    { pattern: /s[o0]laria/i, name: 'Solaria' },
    { pattern: /super\s*ind[o0]|superindo/i, name: 'Super Indo' },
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
  const baseConf = Math.max(0.25, Math.min(0.95, (rawConfidence || 65) / 100));

  const amountConf =
    amountParsed.amount <= 0
      ? 0
      : amountParsed.hasStrongTotalLabel && amountParsed.arithmeticMatched
        ? 0.96
        : amountParsed.hasStrongTotalLabel
          ? Math.max(0.84, baseConf)
          : amountParsed.arithmeticMatched
            ? 0.86
            : Math.min(0.7, baseConf);

  const fieldConfidence: ReceiptFieldConfidence = {
    merchant: merchantParsed.merchantDetected ? Math.max(0.8, baseConf) : 0.45,
    date: dateParsed.detected ? Math.max(0.85, baseConf) : 0.5,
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
    alphanumericCharCount
  };
}

// Unified Validation Engine
function validateParsedReceipt(draft: ParsedReceiptDraft): ValidationSummary {
  const warnings: string[] = [];

  if (draft.amount < 500 || draft.amount > 100_000_000) {
    warnings.push('amount_missing_or_out_of_range');
  }
  if (!draft.hasStrongTotalLabel && !draft.arithmeticMatched) {
    warnings.push('amount_weak_evidence');
  }
  if (draft.merchantName === 'Struk Belanja') {
    warnings.push('merchant_not_detected');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dateISO)) {
    warnings.push('date_invalid');
  }

  const isConfidentValid =
    draft.amount >= 500 &&
    (draft.hasStrongTotalLabel || draft.arithmeticMatched) &&
    draft.fieldConfidence.amount >= 0.8;

  return {
    isConfidentValid,
    needsReview: !isConfidentValid || warnings.length > 0,
    warnings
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
      4000,
      null
    );
    if (!res) return null;
    const text = (res.text || '').trim();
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
      let worker: TesseractWorkerLike;

      try {
        worker = await tesseract.createWorker('ind+eng');
      } catch {
        worker = await tesseract.createWorker('eng');
      }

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

        // Jika gambar hampir tidak mengandung huruf/angka (foto ngasal/kosong), hentikan segera tanpa Pass 2
        if (firstResult.alphanumericCharCount < 8) {
          return firstResult;
        }

        if (firstResult.amount > 0 && firstResult.hasStrongTotalLabel) {
          return firstResult;
        }

        // Pass 2 (PSM 4: kolom teks struk) bila pass 1 belum kuat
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
  const timeoutId = window.setTimeout(() => controller.abort(), 6500);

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
      /^\d{4}-\d{2}-\d{2}$/.test(payload.result.dateISO)
        ? payload.result.dateISO
        : getTodayLocalISO();

    const merchantName =
      typeof payload.result.merchantName === 'string' &&
      payload.result.merchantName.trim()
        ? payload.result.merchantName.trim()
        : 'Struk Belanja';

    if (amount <= 0 && merchantName === 'Struk Belanja') {
      return null;
    }

    const rawConf = payload.result.confidence;
    const fieldConfidence: ReceiptFieldConfidence =
      typeof rawConf === 'object' && rawConf !== null
        ? {
            merchant: Number(rawConf.merchant ?? 0.88),
            date: Number(rawConf.date ?? 0.88),
            amount: Number(rawConf.amount ?? (amount > 0 ? 0.9 : 0))
          }
        : {
            merchant: 0.88,
            date: 0.88,
            amount:
              typeof rawConf === 'number'
                ? rawConf
                : amount > 0
                  ? 0.9
                  : 0
          };

    const evidence: ReceiptAmountEvidence | undefined =
      payload.result.evidence?.amountLabel ||
      payload.result.evidence?.amountText
        ? {
            amountLabel: payload.result.evidence.amountLabel || 'TOTAL',
            amountText: payload.result.evidence.amountText || String(amount)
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
      hasStrongTotalLabel: Boolean(evidence?.amountLabel || amount > 0),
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
  return {
    amount: draft.amount,
    dateISO: draft.dateISO,
    merchantName: draft.merchantName,
    categoryKey: draft.categoryKey,
    note: draft.merchantName,
    confidence: draft.confidence,
    fieldConfidence: draft.fieldConfidence,
    evidence: draft.evidence,
    needsReview: validation.needsReview,
    validationWarnings: validation.warnings,
    engine,
    previewDataUrl
  };
}

/**
 * Local-First Receipt Scanner dengan Deteksi Foto Kosong & Hard Timeout 12 Detik:
 * 1. Fast Blank/Dark Check -> jika foto gelap/polos/ngasal tanpa teks, langsung kembali ke input manual (< 50ms).
 * 2. Google ML Kit (Native) -> jika valid & jelas, langsung selesai tanpa panggil Gemini.
 * 3. Tesseract.js (ind+eng, PSM 6 -> 4) dengan batas waktu ketat.
 * 4. Cross Validation & Gemini Flash Fallback -> hanya dipanggil jika gambar memang berisi teks struk namun ambigu.
 */
export async function scanReceiptHybrid(
  source: File | Blob | HTMLCanvasElement | string,
  options: ScanReceiptOptions = {}
): Promise<ScannedReceiptResult> {
  const { onProgress } = options;

  onProgress?.('preparing', 0.15);
  const { previewDataUrl, base64Payload, ocrCanvas, isUnreadableBlank } =
    await prepareReceiptCanvases(source);

  // Guard cepat untuk foto gelap total / polos kosong tanpa teks
  if (isUnreadableBlank) {
    onProgress?.('offline_ocr', 1);
    return finalizeResult(createEmptyDraft(), 'tesseract', previewDataUrl);
  }

  const pipelinePromise = (async (): Promise<ScannedReceiptResult> => {
    // 1. Coba OCR Native (Google ML Kit) terlebih dahulu
    onProgress?.('mlkit', 0.35);
    const mlKitDraft = await tryNativeMlKitOcr(base64Payload);
    if (mlKitDraft) {
      const mlValidation = validateParsedReceipt(mlKitDraft);
      if (mlValidation.isConfidentValid) {
        onProgress?.('mlkit', 1);
        return finalizeResult(mlKitDraft, 'mlkit', previewDataUrl);
      }
      if (mlKitDraft.alphanumericCharCount < 8) {
        onProgress?.('mlkit', 1);
        return finalizeResult(createEmptyDraft(), 'mlkit', previewDataUrl);
      }
    }

    // 2. Jalankan Tesseract.js (ind+eng) sebagai OCR lokal / pembanding
    onProgress?.('offline_ocr', 0.62);
    const tesseractDraft = await runOfflineTesseractOcr(ocrCanvas);

    // Jika foto ngasal hampir tidak mengandung karakter terbaca, jangan buang waktu ke Gemini
    const maxChars = Math.max(
      mlKitDraft?.alphanumericCharCount ?? 0,
      tesseractDraft?.alphanumericCharCount ?? 0
    );
    if (maxChars < 8) {
      onProgress?.('offline_ocr', 1);
      return finalizeResult(
        createEmptyDraft(),
        mlKitDraft ? 'mlkit' : 'tesseract',
        previewDataUrl
      );
    }

    // 3. Cross Validation jika keduanya tersedia
    if (mlKitDraft && tesseractDraft) {
      if (
        mlKitDraft.amount >= 500 &&
        mlKitDraft.amount === tesseractDraft.amount &&
        (mlKitDraft.hasStrongTotalLabel ||
          tesseractDraft.hasStrongTotalLabel ||
          mlKitDraft.arithmeticMatched ||
          tesseractDraft.arithmeticMatched)
      ) {
        onProgress?.('offline_ocr', 1);
        return finalizeResult(
          {
            ...mlKitDraft,
            merchantName:
              mlKitDraft.merchantName !== 'Struk Belanja'
                ? mlKitDraft.merchantName
                : tesseractDraft.merchantName,
            hasStrongTotalLabel: true
          },
          'mlkit',
          previewDataUrl
        );
      }
    }

    // Jika Tesseract tunggal sudah sangat jelas & valid
    const localBest =
      tesseractDraft &&
      (!mlKitDraft || mlKitDraft.amount <= 0) &&
      validateParsedReceipt(tesseractDraft).isConfidentValid
        ? tesseractDraft
        : null;

    if (localBest) {
      onProgress?.('offline_ocr', 1);
      return finalizeResult(localBest, 'tesseract', previewDataUrl);
    }

    // 4. Gemini Flash Fallback — hanya untuk kasus struk berisi teks namun nominal/format ambigu
    onProgress?.('ai', 0.85);
    const geminiDraft = await tryGeminiReceiptApi(base64Payload);
    if (geminiDraft) {
      onProgress?.('ai', 1);
      return finalizeResult(geminiDraft, 'gemini', previewDataUrl);
    }

    const fallbackDraft = mlKitDraft || tesseractDraft || createEmptyDraft();
    onProgress?.('offline_ocr', 1);
    return finalizeResult(
      fallbackDraft,
      mlKitDraft ? 'mlkit' : 'tesseract',
      previewDataUrl
    );
  })();

  return withTimeout(
    pipelinePromise,
    GLOBAL_SCAN_TIMEOUT_MS,
    finalizeResult(createEmptyDraft(), 'tesseract', previewDataUrl)
  );
}

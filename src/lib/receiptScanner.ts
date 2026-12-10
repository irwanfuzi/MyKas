export type ReceiptCategoryKey =
  | 'food_drink'
  | 'transport'
  | 'shopping'
  | 'bills'
  | 'health';

export type ReceiptScanEngine = 'gemini' | 'tesseract';

export type ReceiptFramingStatus =
  | 'ready'
  | 'too_dark'
  | 'not_aligned'
  | 'too_far';

export interface ScannedReceiptResult {
  amount: number;
  dateISO: string;
  merchantName: string;
  categoryKey: ReceiptCategoryKey;
  note: string;
  confidence: number;
  engine: ReceiptScanEngine;
  previewDataUrl: string;
}

export interface ScanReceiptOptions {
  onProgress?: (
    stage: 'preparing' | 'ai' | 'offline_ocr',
    progress: number
  ) => void;
}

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

const VALID_CATEGORIES = new Set<ReceiptCategoryKey>([
  'food_drink',
  'transport',
  'shopping',
  'bills',
  'health'
]);

const TESSERACT_CDN_URL =
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

let tesseractLoaderPromise: Promise<TesseractGlobalLike> | null = null;
let framingSampleCanvas: HTMLCanvasElement | null = null;

function getTodayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

  // Jalur 1: Object URL (cepat untuk kamera/file standar)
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
    // Jalur 2: Fallback FileReader DataURL (kompatibel penuh dengan Android Photo Picker content://)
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

  // 1. Canvas utama berwarna untuk Gemini Vision & Pratinjau UI (maks 1280px)
  const aiMaxSide = 1280;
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

  const previewDataUrl = colorCanvas.toDataURL('image/jpeg', 0.84);
  const base64Payload = previewDataUrl.replace(
    /^data:image\/jpeg;base64,/,
    ''
  );

  // 2. Canvas khusus OCR Offline beresolusi tinggi (maks 1560px) dengan kontras adaptif & penajaman teks
  const ocrMaxSide = 1560;
  const ocrScale = Math.min(1, ocrMaxSide / Math.max(sourceWidth, sourceHeight));
  const ocrW = Math.max(1, Math.round(sourceWidth * ocrScale));
  const ocrH = Math.max(1, Math.round(sourceHeight * ocrScale));

  const ocrCanvas = document.createElement('canvas');
  ocrCanvas.width = ocrW;
  ocrCanvas.height = ocrH;
  const ocrCtx = ocrCanvas.getContext('2d');

  if (ocrCtx) {
    ocrCtx.fillStyle = '#FFFFFF';
    ocrCtx.fillRect(0, 0, ocrW, ocrH);
    ocrCtx.drawImage(drawable, 0, 0, ocrW, ocrH);

    try {
      const imgData = ocrCtx.getImageData(0, 0, ocrW, ocrH);
      const data = imgData.data;
      const pixelCount = ocrW * ocrH;
      const grayBuf = new Uint8ClampedArray(pixelCount);

      // Hitung rata-rata pencahayaan untuk menyesuaikan ambang kontras struk thermal
      let lumSum = 0;
      for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
        const g = Math.round(
          data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114
        );
        grayBuf[p] = g;
        lumSum += g;
      }

      const avgLum = lumSum / Math.max(1, pixelCount);
      const midpoint = Math.max(95, Math.min(165, avgLum * 0.92));

      // Penajaman tepi vertikal/horizontal ringan + peregangan kontras
      for (let y = 0; y < ocrH; y++) {
        for (let x = 0; x < ocrW; x++) {
          const idx = y * ocrW + x;
          const center = grayBuf[idx];
          let sharpened = center;

          if (x > 0 && x < ocrW - 1 && y > 0 && y < ocrH - 1) {
            const neighbors =
              (grayBuf[idx - 1] +
                grayBuf[idx + 1] +
                grayBuf[idx - ocrW] +
                grayBuf[idx + ocrW]) *
              0.25;
            sharpened = center + (center - neighbors) * 0.45;
          }

          const contrasted = Math.max(
            0,
            Math.min(255, (sharpened - midpoint) * 1.55 + 138)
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
    ocrCanvas
  };
}

/**
 * Menganalisis frame kamera secara ringan untuk memberi tahu pengguna
 * apakah posisi struk sudah pas di dalam 4 garis siku putih.
 */
export function analyzeReceiptFraming(
  videoEl: HTMLVideoElement | null
): ReceiptFramingStatus {
  if (
    !videoEl ||
    videoEl.readyState < 2 ||
    videoEl.videoWidth <= 0 ||
    videoEl.videoHeight <= 0
  ) {
    return 'ready';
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
  if (!ctx) return 'ready';

  ctx.drawImage(videoEl, 0, 0, sampleW, sampleH);

  let pixels: Uint8ClampedArray;
  try {
    pixels = ctx.getImageData(0, 0, sampleW, sampleH).data;
  } catch {
    return 'ready';
  }

  let centerLumSum = 0;
  let centerCount = 0;
  let centerEdgeSum = 0;
  let outerLumSum = 0;
  let outerCount = 0;

  // Zona dalam bingkai 4 siku (x: 16..80, y: 14..112)
  for (let y = 6; y < sampleH - 6; y += 2) {
    for (let x = 6; x < sampleW - 6; x += 2) {
      const i = (y * sampleW + x) * 4;
      const lum =
        pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;

      const inFrame = x >= 18 && x <= 78 && y >= 14 && y <= 112;
      if (inFrame) {
        centerLumSum += lum;
        centerCount++;

        const rightIdx = i + 8;
        const rightLum =
          pixels[rightIdx] * 0.299 +
          pixels[rightIdx + 1] * 0.587 +
          pixels[rightIdx + 2] * 0.114;
        centerEdgeSum += Math.abs(lum - rightLum);
      } else {
        outerLumSum += lum;
        outerCount++;
      }
    }
  }

  const centerAvgLum = centerLumSum / Math.max(1, centerCount);
  const outerAvgLum = outerLumSum / Math.max(1, outerCount);
  const avgTextContrast = centerEdgeSum / Math.max(1, centerCount);

  if (centerAvgLum < 52) {
    return 'too_dark';
  }

  // Kertas struk seharusnya tampak terang dan memiliki kontras teks cetak di tengah bingkai
  if (centerAvgLum < 102 && avgTextContrast < 7.5) {
    return 'not_aligned';
  }

  if (avgTextContrast < 4.8 && Math.abs(centerAvgLum - outerAvgLum) < 12) {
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

function parseReceiptDateISO(rawText: string): string {
  const lower = rawText.toLowerCase();

  // Format 1: 08 Des 2026 / 31 Oktober 2026
  const namedMonthMatch = lower.match(
    /\b(\d{1,2})\s+(jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun(?:i|e)?|jul(?:i|y)?|agu(?:stus)?|agt|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?)\s+(20\d{2})\b/
  );
  if (namedMonthMatch) {
    const day = namedMonthMatch[1].padStart(2, '0');
    const month = MONTH_MAP_ID_EN[namedMonthMatch[2]];
    const year = namedMonthMatch[3];
    if (month) return `${year}-${month}-${day}`;
  }

  // Format 2: YYYY-MM-DD atau YYYY/MM/DD
  const isoMatch = rawText.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    if (
      Number(m) >= 1 &&
      Number(m) <= 12 &&
      Number(d) >= 1 &&
      Number(d) <= 31
    ) {
      return `${y}-${m}-${d}`;
    }
  }

  // Format 3: DD/MM/YYYY atau DD-MM-YYYY atau DD/MM/YY
  const dmyMatch = rawText.match(
    /\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/
  );
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const rawYear = dmyMatch[3];
    const y = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    if (
      Number(m) >= 1 &&
      Number(m) <= 12 &&
      Number(d) >= 1 &&
      Number(d) <= 31
    ) {
      return `${y}-${m}-${d}`;
    }
  }

  return getTodayLocalISO();
}

interface ParsedMoneyCandidate {
  value: number;
  hasThousandsSep: boolean;
  hasRpPrefix: boolean;
}

function fixOcrDigitTypos(rawNumericToken: string): string {
  // Perbaiki huruf yang sering tertukar dengan angka di bagian nominal harga
  return rawNumericToken
    .replace(/[OoQD]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[Ss]/g, '5')
    .replace(/[B]/g, '8');
}

function extractMoneyCandidatesFromLine(line: string): ParsedMoneyCandidate[] {
  // Bersihkan desimal nol di akhir seperti ,00 atau .00 serta tanda ,-
  const sanitizedLine = line
    .replace(/,[0O]{2}\b/g, '')
    .replace(/\.[0O]{2}\b/g, '')
    .replace(/,-/g, '')
    // Hilangkan tanggal & jam agar tidak ikut terbaca sebagai nominal
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');

  // Pola 1: Nominal dengan pemisah ribuan (contoh: Rp 64.000, 18,500, 1.250.000)
  const formattedRegex =
    /(?:rp\.?\s*)?([0-9OoQD]{1,3}(?:[.,][0-9OoQDIl|!SsB]{3})+)\b/gi;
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
        hasThousandsSep: true,
        hasRpPrefix: /rp/i.test(fullStr)
      });
      consumedSpans.push([match.index, match.index + fullStr.length]);
    }
  }

  // Pola 2: Nominal tanpa pemisah ribuan (hanya jika diawali Rp atau kelipatan 100 yang wajar)
  const plainRegex = /(?:rp\.?\s*)?\b([1-9][0-9]{2,6})\b/gi;
  while ((match = plainRegex.exec(sanitizedLine)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const overlaps = consumedSpans.some(
      ([s, e]) => start < e && end > s
    );
    if (overlaps) continue;

    const fullStr = match[0];
    const hasRp = /rp/i.test(fullStr);
    const val = Number(match[1]);

    // Tolak angka tahun (2020-2035) atau nomor resi yang tidak berkelipatan 100 tanpa prefix Rp
    if (!hasRp && val >= 2020 && val <= 2035) continue;
    if (!hasRp && val % 100 !== 0) continue;

    if (Number.isFinite(val) && val >= 500 && val <= 5_000_000) {
      results.push({
        value: val,
        hasThousandsSep: false,
        hasRpPrefix: hasRp
      });
    }
  }

  return results;
}

function pickBestCandidate(
  candidates: ParsedMoneyCandidate[]
): number {
  if (candidates.length === 0) return 0;

  // Prioritaskan angka yang memiliki pemisah ribuan (misal 64.000) atau prefix Rp
  const formatted = candidates.filter(
    (c) => c.hasThousandsSep || c.hasRpPrefix
  );
  if (formatted.length > 0) {
    return formatted[formatted.length - 1].value;
  }

  return candidates[candidates.length - 1].value;
}

function parseReceiptAmount(lines: string[]): number {
  const nonTotalLinePattern =
    /(kembalian|kembali|change|tunai|cash|debit|kredit|credit|qris|ovo|gopay|dana|shopeepay|diskon|discount|hemat|potongan|ppn|pajak|tax|dpp|voucher|poin|point|trx|receipt|no\.?\s*trans|kasir|cashier|table|meja|telp|phone|npwp|member)/i;
  const totalKeywordPattern =
    /(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|total\s*akhir|jumlah\s*bayar|total\s*due|amount\s*due|\btotal\b)/i;
  const subtotalKeywordPattern = /(sub\s*total|subtotal)/i;
  const discountKeywordPattern = /(diskon|discount|hemat|potongan)/i;
  const cashPaidPattern = /(tunai|cash|bayar\b)/i;
  const changePattern = /(kembalian|kembali|change)/i;

  // Prioritas 1: Cari baris berlabel TOTAL dari bawah ke atas (bukan SUBTOTAL/KEMBALI/TUNAI)
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (subtotalKeywordPattern.test(line)) continue;
    if (nonTotalLinePattern.test(line) && !totalKeywordPattern.test(line)) {
      continue;
    }

    if (totalKeywordPattern.test(line)) {
      const sameLineCandidates = extractMoneyCandidatesFromLine(line);
      const pickedSameLine = pickBestCandidate(sameLineCandidates);
      if (pickedSameLine > 0) {
        return pickedSameLine;
      }

      // Cek 1 baris tepat di bawah label TOTAL jika nominal turun baris
      if (i + 1 < lines.length && !nonTotalLinePattern.test(lines[i + 1])) {
        const nextLineCandidates = extractMoneyCandidatesFromLine(lines[i + 1]);
        const pickedNextLine = pickBestCandidate(nextLineCandidates);
        if (pickedNextLine > 0) {
          return pickedNextLine;
        }
      }
    }
  }

  // Prioritas 2: Hitung silang dari TUNAI/CASH dikurangi KEMBALIAN/KEMBALI
  let cashPaid = 0;
  let changeAmount = -1;
  for (const line of lines) {
    if (cashPaidPattern.test(line) && !totalKeywordPattern.test(line)) {
      const val = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (val > 0) cashPaid = val;
    } else if (changePattern.test(line)) {
      const val = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (val >= 0 && extractMoneyCandidatesFromLine(line).length > 0) {
        changeAmount = val;
      }
    }
  }
  if (cashPaid > 0 && changeAmount >= 0 && cashPaid > changeAmount) {
    const diff = cashPaid - changeAmount;
    if (diff >= 500) {
      return diff;
    }
  }

  // Prioritas 3: Gunakan SUBTOTAL (dikurangi DISKON jika terbaca)
  let subtotalVal = 0;
  let discountVal = 0;
  for (const line of lines) {
    if (subtotalKeywordPattern.test(line)) {
      const val = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (val > 0) subtotalVal = val;
    } else if (discountKeywordPattern.test(line)) {
      const val = pickBestCandidate(extractMoneyCandidatesFromLine(line));
      if (val > 0) discountVal = val;
    }
  }
  if (subtotalVal > 0) {
    const net = subtotalVal - discountVal;
    return net >= 500 ? net : subtotalVal;
  }

  // Prioritas 4: Ambil nominal berformat ribuan (contoh 64.000) terbesar di luar baris non-total
  let maxFormattedAmount = 0;
  for (const line of lines) {
    if (nonTotalLinePattern.test(line)) continue;
    const candidates = extractMoneyCandidatesFromLine(line).filter(
      (c) => c.hasThousandsSep
    );
    for (const c of candidates) {
      if (c.value > maxFormattedAmount) {
        maxFormattedAmount = c.value;
      }
    }
  }

  return maxFormattedAmount;
}

function detectMerchantAndCategory(lines: string[]): {
  merchantName: string;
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
    /(solaria|bakmi\s*gm|mie\s*gacoan|gacoan|richeese|es\s*teler|kopi|coffee|cafe|kafe|resto|restaurant|restoran|warung|warteg|mie|bakso|ayam|bebek|padang|soto|sate|mcd|kfc|hokben|mixue|starbucks|chatime|fore|kenangan|janji\s*jiwa|tomoro|j\.?co|breadtalk|bakery|roti|nasi|es\s*teh)/i.test(
      joined
    )
  ) {
    categoryKey = 'food_drink';
  }

  const knownMerchants: Array<{ pattern: RegExp; name: string }> = [
    { pattern: /solaria/i, name: 'Solaria' },
    { pattern: /alfamart/i, name: 'Alfamart' },
    { pattern: /alfamidi/i, name: 'Alfamidi' },
    { pattern: /indomaret/i, name: 'Indomaret' },
    { pattern: /super\s*indo|superindo/i, name: 'Super Indo' },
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
      return { merchantName: item.name, categoryKey };
    }
  }

  for (const line of lines.slice(0, 5)) {
    const clean = line.replace(/[^a-zA-Z0-9\s.&'-]/g, '').trim();
    if (
      clean.length >= 3 &&
      clean.length <= 32 &&
      /[a-zA-Z]{3,}/.test(clean) &&
      !/(jl\.|jalan|tanggal|date|kasir|cashier|transaksi|receipt|struk|nota|npwp|telp|table|meja)/i.test(
        clean
      )
    ) {
      return { merchantName: clean, categoryKey };
    }
  }

  return { merchantName: 'Struk Belanja', categoryKey };
}

function parseIndonesianReceiptText(
  rawText: string,
  rawConfidence = 70
): Omit<ScannedReceiptResult, 'engine' | 'previewDataUrl'> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const amount = parseReceiptAmount(lines);
  const dateISO = parseReceiptDateISO(rawText);
  const { merchantName, categoryKey } = detectMerchantAndCategory(lines);
  const normalizedConf = Math.max(
    0.25,
    Math.min(0.95, (rawConfidence || 65) / 100)
  );

  return {
    amount,
    dateISO,
    merchantName,
    categoryKey,
    note: merchantName,
    confidence: normalizedConf
  };
}

async function tryGeminiReceiptApi(
  base64Payload: string
): Promise<Omit<ScannedReceiptResult, 'engine' | 'previewDataUrl'> | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 14000);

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
        note?: string;
        confidence?: number;
      };
    };

    if (!payload.ok || !payload.result) {
      return null;
    }

    const amount = Math.max(0, Math.round(Number(payload.result.amount || 0)));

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

    // Tetap terima hasil Gemini jika nominal terbaca atau nama toko/kategori berhasil dikenali
    if (amount <= 0 && merchantName === 'Struk Belanja') {
      return null;
    }

    const note =
      typeof payload.result.note === 'string' && payload.result.note.trim()
        ? payload.result.note.trim()
        : merchantName;

    return {
      amount,
      dateISO,
      merchantName,
      categoryKey,
      note,
      confidence:
        typeof payload.result.confidence === 'number'
          ? payload.result.confidence
          : 0.9
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function runOfflineTesseractOcr(
  ocrCanvas: HTMLCanvasElement
): Promise<Omit<ScannedReceiptResult, 'engine' | 'previewDataUrl'>> {
  const tesseract = await loadTesseractFromCdn();
  const worker = await tesseract.createWorker('eng');
  try {
    if (typeof worker.setParameters === 'function') {
      await worker
        .setParameters({
          tessedit_pageseg_mode: '6',
          preserve_interword_spaces: '1'
        })
        .catch(() => {});
    }
    const output = await worker.recognize(ocrCanvas);
    const text = output?.data?.text || '';
    const confidence = output?.data?.confidence ?? 65;
    return parseIndonesianReceiptText(text, confidence);
  } finally {
    await worker.terminate().catch(() => {});
  }
}

export async function scanReceiptHybrid(
  source: File | Blob | HTMLCanvasElement | string,
  options: ScanReceiptOptions = {}
): Promise<ScannedReceiptResult> {
  const { onProgress } = options;

  onProgress?.('preparing', 0.2);
  const { previewDataUrl, base64Payload, ocrCanvas } =
    await prepareReceiptCanvases(source);

  onProgress?.('ai', 0.55);
  const geminiResult = await tryGeminiReceiptApi(base64Payload);
  if (geminiResult) {
    onProgress?.('ai', 1);
    return {
      ...geminiResult,
      engine: 'gemini',
      previewDataUrl
    };
  }

  onProgress?.('offline_ocr', 0.78);
  const offlineResult = await runOfflineTesseractOcr(ocrCanvas);
  onProgress?.('offline_ocr', 1);

  return {
    ...offlineResult,
    engine: 'tesseract',
    previewDataUrl
  };
}

export type ReceiptCategoryKey =
  | 'food_drink'
  | 'transport'
  | 'shopping'
  | 'bills'
  | 'health';

export type ReceiptScanEngine = 'gemini' | 'tesseract';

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
  onProgress?: (stage: 'preparing' | 'ai' | 'offline_ocr', progress: number) => void;
}

interface TesseractWorkerLike {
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

function getTodayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadImageElement(source: File | Blob | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';

    let objectUrl: string | null = null;
    const cleanup = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    };

    img.onload = () => {
      cleanup();
      resolve(img);
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('Gagal memuat gambar struk.'));
    };

    if (typeof source === 'string') {
      img.src = source;
    } else {
      objectUrl = URL.createObjectURL(source);
      img.src = objectUrl;
    }
  });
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

  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
  const targetW = Math.max(1, Math.round(sourceWidth * scale));
  const targetH = Math.max(1, Math.round(sourceHeight * scale));

  // 1. Canvas utama berwarna untuk Gemini Vision & Pratinjau UI
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = targetW;
  colorCanvas.height = targetH;
  const colorCtx = colorCanvas.getContext('2d');
  if (!colorCtx) {
    throw new Error('Canvas tidak tersedia di browser ini.');
  }
  colorCtx.fillStyle = '#FFFFFF';
  colorCtx.fillRect(0, 0, targetW, targetH);
  colorCtx.drawImage(drawable, 0, 0, targetW, targetH);

  const previewDataUrl = colorCanvas.toDataURL('image/jpeg', 0.82);
  const base64Payload = previewDataUrl.replace(
    /^data:image\/jpeg;base64,/,
    ''
  );

  // 2. Canvas grayscale kontras tinggi untuk Tesseract.js Offline OCR
  const ocrCanvas = document.createElement('canvas');
  ocrCanvas.width = targetW;
  ocrCanvas.height = targetH;
  const ocrCtx = ocrCanvas.getContext('2d');
  if (ocrCtx) {
    ocrCtx.drawImage(colorCanvas, 0, 0);
    try {
      const imgData = ocrCtx.getImageData(0, 0, targetW, targetH);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const gray =
          data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        // Tingkatkan kontras teks struk thermal agar lebih tajam dibaca OCR
        const contrasted = Math.max(
          0,
          Math.min(255, (gray - 128) * 1.38 + 132)
        );
        data[i] = contrasted;
        data[i + 1] = contrasted;
        data[i + 2] = contrasted;
      }
      ocrCtx.putImageData(imgData, 0, 0);
    } catch {
      // Abaikan jika pixel manipulation dibatasi browser
    }
  }

  return {
    previewDataUrl,
    base64Payload,
    ocrCanvas
  };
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

  // Format 1: 08 Des 2026 / 8 Desember 2026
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
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // Format 3: DD/MM/YYYY atau DD-MM-YYYY atau DD/MM/YY
  const dmyMatch = rawText.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const rawYear = dmyMatch[3];
    const y = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  return getTodayLocalISO();
}

function extractMoneyNumbersFromLine(line: string): number[] {
  const cleaned = line
    .replace(/,[0]{2}\b/g, '')
    .replace(/\.[0]{2}\b/g, '');
  const matches = cleaned.match(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+|\b\d{4,9}\b/gi);
  if (!matches) return [];

  const values: number[] = [];
  for (const token of matches) {
    const digits = token.replace(/\D/g, '');
    if (!digits || digits.length > 10) continue;
    const val = Number(digits);
    if (Number.isFinite(val) && val >= 500 && val <= 999_999_999) {
      values.push(val);
    }
  }
  return values;
}

function parseReceiptAmount(lines: string[]): number {
  const ignoreLinePattern =
    /(sub\s*total|kembalian|kembali|tunai|cash|diskon|discount|hemat|ppn|pajak|tax|dpp|change|voucher|poin|point|trx|no\.?\s*trans|telp|npwp)/i;
  const totalKeywordPattern =
    /(grand\s*total|total\s*bayar|total\s*belanja|total\s*tagihan|total\s*akhir|jumlah\s*bayar|total\b)/i;

  // Prioritas 1: Cari dari bawah ke atas baris berlabel TOTAL (bukan SUBTOTAL/KEMBALI)
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (ignoreLinePattern.test(line)) continue;
    if (totalKeywordPattern.test(line)) {
      const nums = extractMoneyNumbersFromLine(line);
      if (nums.length > 0) {
        return Math.max(...nums);
      }
      // Kadang nominal total berada tepat 1 baris di bawah tulisan "TOTAL"
      if (i + 1 < lines.length && !ignoreLinePattern.test(lines[i + 1])) {
        const nextNums = extractMoneyNumbersFromLine(lines[i + 1]);
        if (nextNums.length > 0) {
          return Math.max(...nextNums);
        }
      }
    }
  }

  // Prioritas 2: Ambil nominal rupiah terbesar di luar baris kembalian/tunai/kode transaksi
  let fallbackMax = 0;
  for (const line of lines) {
    if (ignoreLinePattern.test(line)) continue;
    const nums = extractMoneyNumbersFromLine(line);
    for (const n of nums) {
      if (n > fallbackMax && n <= 100_000_000) {
        fallbackMax = n;
      }
    }
  }

  return fallbackMax;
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
    /(kopi|coffee|cafe|kafe|resto|restoran|warung|warteg|mie|bakso|ayam|bebek|padang|soto|sate|mcd|kfc|hokben|mixue|starbucks|chatime|fore|kenangan|bakery|roti|nasi|es\s*teh)/i.test(
      joined
    )
  ) {
    categoryKey = 'food_drink';
  }

  // Deteksi nama merchant populer Indonesia
  const knownMerchants: Array<{ pattern: RegExp; name: string }> = [
    { pattern: /alfamart/i, name: 'Alfamart' },
    { pattern: /alfamidi/i, name: 'Alfamidi' },
    { pattern: /indomaret/i, name: 'Indomaret' },
    { pattern: /super\s*indo|superindo/i, name: 'Super Indo' },
    { pattern: /hypermart/i, name: 'Hypermart' },
    { pattern: /transmart/i, name: 'Transmart' },
    { pattern: /family\s*mart|familymart/i, name: 'FamilyMart' },
    { pattern: /lawson/i, name: 'Lawson' },
    { pattern: /pertamina|spbu/i, name: 'SPBU Pertamina' },
    { pattern: /shell/i, name: 'SPBU Shell' },
    { pattern: /kimia\s*farma/i, name: 'Apotek Kimia Farma' },
    { pattern: /k-?24/i, name: 'Apotek K-24' },
    { pattern: /guardian/i, name: 'Guardian' },
    { pattern: /watsons/i, name: 'Watsons' },
    { pattern: /starbucks/i, name: 'Starbucks' },
    { pattern: /kopi\s*kenangan/i, name: 'Kopi Kenangan' },
    { pattern: /fore\s*coffee/i, name: 'Fore Coffee' },
    { pattern: /mixue/i, name: 'Mixue' },
    { pattern: /hokben/i, name: 'HokBen' },
    { pattern: /kfc/i, name: 'KFC' },
    { pattern: /mcdonald/i, name: "McDonald's" }
  ];

  for (const item of knownMerchants) {
    if (item.pattern.test(joined)) {
      return { merchantName: item.name, categoryKey };
    }
  }

  // Ambil baris header huruf pertama dari 4 baris teratas sebagai nama merchant
  for (const line of lines.slice(0, 4)) {
    const clean = line.replace(/[^a-zA-Z0-9\s.&'-]/g, '').trim();
    if (
      clean.length >= 3 &&
      clean.length <= 32 &&
      /[a-zA-Z]{3,}/.test(clean) &&
      !/(jl\.|jalan|tanggal|kasir|transaksi|struk|nota|npwp|telp)/i.test(clean)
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
  const timeoutId = window.setTimeout(() => controller.abort(), 12000);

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
    if (amount <= 0) {
      return null;
    }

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

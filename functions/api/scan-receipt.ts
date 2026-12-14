interface Env {
  GEMINI_API_KEY?: string;
}

interface ScanReceiptRequestBody {
  imageBase64?: string;
  mimeType?: string;
}

type ReceiptCategoryKey =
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

interface GeminiStructuredReceipt {
  merchantName?: string;
  dateISO?: string;
  amount?: number;
  currency?: string;
  categoryKey?: ReceiptCategoryKey;
  confidence?: {
    merchant?: number;
    date?: number;
    amount?: number;
  };
  evidence?: {
    amountLabel?: string;
    amountText?: string;
  };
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

const GEMINI_VISION_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite'
] as const;

const MAX_BASE64_LENGTH = 4_500_000;
const REQUEST_TIMEOUT_MS = 10_000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 12;

const ipRequestLog = new Map<string, number[]>();

function getTodayWIB(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeDateISO(raw: unknown): string {
  if (typeof raw !== 'string') return getTodayWIB();
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    if (y >= 2020 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return trimmed;
    }
  }
  return getTodayWIB();
}

function sanitizeAmount(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const rounded = Math.max(0, Math.round(raw));
    return rounded <= 100_000_000 ? rounded : 0;
  }
  if (typeof raw === 'string') {
    const cleaned = raw
      .replace(/,[0]{2}\b/g, '')
      .replace(/\.[0]{2}\b/g, '')
      .replace(/,-/g, '');
    const digits = cleaned.replace(/\D/g, '');
    const val = digits ? Math.max(0, Number(digits)) : 0;
    return val <= 100_000_000 ? val : 0;
  }
  return 0;
}

function clampConfidence(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.round(Math.max(0, Math.min(1, raw)) * 100) / 100;
  }
  return fallback;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function isRateLimited(request: Request): boolean {
  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';

  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  if (ipRequestLog.size > 500) {
    for (const [key, timestamps] of ipRequestLog.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        ipRequestLog.delete(key);
      } else {
        ipRequestLog.set(key, fresh);
      }
    }
  }

  const recent = (ipRequestLog.get(clientIp) || []).filter((ts) => ts > cutoff);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipRequestLog.set(clientIp, recent);
    return true;
  }

  recent.push(now);
  ipRequestLog.set(clientIp, recent);
  return false;
}

const RECEIPT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    merchantName: {
      type: 'STRING',
      description:
        'Nama singkat toko, restoran, atau tempat transaksi pada struk (contoh: "Solaria", "Alfamidi", "Toko Serba Ada").'
    },
    dateISO: {
      type: 'STRING',
      description: 'Tanggal transaksi pada struk dalam format YYYY-MM-DD.'
    },
    amount: {
      type: 'INTEGER',
      description:
        'Total akhir pembayaran dalam angka bulat Rupiah tanpa titik/koma. Abaikan subtotal/diskon/tunai/kembalian jika terdapat total akhir. Isi 0 jika tidak terlihat atau tidak terbaca.'
    },
    currency: {
      type: 'STRING',
      description: 'Kode mata uang, gunakan "IDR".'
    },
    categoryKey: {
      type: 'STRING',
      enum: [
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
      ],
      description: 'Rekomendasi kategori pengeluaran resmi MyKas.'
    },
    confidence: {
      type: 'OBJECT',
      properties: {
        merchant: { type: 'NUMBER' },
        date: { type: 'NUMBER' },
        amount: { type: 'NUMBER' }
      },
      required: ['merchant', 'date', 'amount']
    },
    evidence: {
      type: 'OBJECT',
      properties: {
        amountLabel: {
          type: 'STRING',
          description:
            'Label teks di samping nominal total pada struk (misal: "GRAND TOTAL", "TOTAL BAYAR", "TOTAL BELANJA", "TOTAL").'
        },
        amountText: {
          type: 'STRING',
          description:
            'Teks nominal persis seperti tercetak di struk (misal: "128.000" atau "19,500").'
        }
      },
      required: ['amountLabel', 'amountText']
    }
  },
  required: [
    'merchantName',
    'dateISO',
    'amount',
    'currency',
    'categoryKey',
    'confidence',
    'evidence'
  ]
};

interface GeminiCallOutcome {
  parsed: GeminiStructuredReceipt | null;
  status: number;
  retryable: boolean;
}

async function callGeminiModel(params: {
  model: string;
  apiKey: string;
  prompt: string;
  mimeType: string;
  base64Data: string;
}): Promise<GeminiCallOutcome> {
  const { model, apiKey, prompt, mimeType, base64Data } = params;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1024,
          responseMimeType: 'application/json',
          responseSchema: RECEIPT_RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingBudget: 0
          }
        }
      })
    });

    if (!res.ok) {
      return {
        parsed: null,
        status: res.status,
        retryable: res.status >= 500
      };
    }

    const payload = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const parts = payload.candidates?.[0]?.content?.parts || [];
    const rawText = parts
      .map((p) => p.text || '')
      .join('')
      .trim();

    if (!rawText) {
      return { parsed: null, status: 502, retryable: true };
    }

    const cleanedJsonText = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const jsonStart = cleanedJsonText.indexOf('{');
    const jsonEnd = cleanedJsonText.lastIndexOf('}');
    const slice =
      jsonStart !== -1 && jsonEnd > jsonStart
        ? cleanedJsonText.slice(jsonStart, jsonEnd + 1)
        : cleanedJsonText;

    const parsed = JSON.parse(slice) as GeminiStructuredReceipt;
    return { parsed, status: 200, retryable: false };
  } catch {
    return { parsed: null, status: 504, retryable: true };
  } finally {
    clearTimeout(timeoutId);
  }
}

export const onRequestPost = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  const apiKey = context.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      { ok: false, fallbackRequired: true, reason: 'missing_api_key' },
      503
    );
  }

  if (isRateLimited(context.request)) {
    return jsonResponse(
      { ok: false, fallbackRequired: true, reason: 'rate_limited' },
      429
    );
  }

  let body: ScanReceiptRequestBody;
  try {
    body = (await context.request.json()) as ScanReceiptRequestBody;
  } catch {
    return jsonResponse({ ok: false, reason: 'invalid_json' }, 400);
  }

  const base64Data = (body.imageBase64 || '')
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
    .trim();
  const mimeType =
    body.mimeType && body.mimeType.startsWith('image/')
      ? body.mimeType
      : 'image/jpeg';

  if (!base64Data || base64Data.length < 100) {
    return jsonResponse({ ok: false, reason: 'empty_image' }, 400);
  }

  if (base64Data.length > MAX_BASE64_LENGTH) {
    return jsonResponse({ ok: false, reason: 'payload_too_large' }, 413);
  }

  const todayISO = getTodayWIB();
  const prompt = [
    'Kamu adalah asisten ekstraksi struk transaksi Indonesia untuk aplikasi MyKas.',
    'Tugasmu mengekstrak data dari foto struk yang ambigu atau sulit dibaca oleh OCR lokal.',
    'Aturan ketat:',
    '1. Jangan menebak nominal. Jika bagian total terpotong, blur parah, atau tidak terbaca jelas, wajib isi amount = 0 dan confidence.amount = 0.',
    '2. Bedakan GRAND TOTAL / TOTAL BAYAR / TOTAL BELANJA dari SUBTOTAL, DISKON, PAJAK, TUNAI, KEMBALIAN, dan TOTAL ITEM.',
    '3. Isi evidence.amountLabel dan evidence.amountText persis seperti yang tertulis pada baris total akhir di struk.',
    `4. Untuk dateISO gunakan format YYYY-MM-DD; jika tanggal tidak terbaca gunakan "${todayISO}".`,
    '5. Untuk merchantName tulis nama toko/tempat transaksi saja secara singkat (tanpa alamat, nomor telepon, atau daftar item).',
    '6. Pilih categoryKey yang paling sesuai dari 12 kategori pengeluaran resmi MyKas:',
    '   - "food_drink": makanan, minuman, restoran, warung, kafe, kopi, bakery.',
    '   - "household": kebutuhan rumah tangga, deterjen, sabun, peralatan dapur/kebersihan.',
    '   - "shopping": minimarket (Alfamart/Alfamidi/Indomaret), supermarket, pakaian, kosmetik, belanja umum.',
    '   - "transport": SPBU/BBM, parkir, tol, ojek/taksi online, tiket transportasi.',
    '   - "bills": listrik PLN, air PDAM, internet/WiFi, pulsa/paket data, BPJS, tagihan.',
    '   - "housing": sewa rumah/kos, perbaikan hunian, perabot.',
    '   - "health": apotek, klinik, rumah sakit, obat-obatan, vitamin.',
    '   - "entertainment": bioskop, gim, streaming, rekreasi, hobi.',
    '   - "travel": hotel, penginapan, tiket pesawat/kereta wisata, liburan.',
    '   - "education": buku, alat tulis, kursus, biaya sekolah/kuliah.',
    '   - "social": donasi, sedekah, zakat, kado/hadiah, sumbangan acara.',
    '   - "other_expense": pengeluaran lain di luar kategori di atas.'
  ].join('\n');

  let parsed: GeminiStructuredReceipt | null = null;
  let lastStatus = 502;

  for (const model of GEMINI_VISION_MODELS) {
    const firstTry = await callGeminiModel({
      model,
      apiKey,
      prompt,
      mimeType,
      base64Data
    });

    lastStatus = firstTry.status;
    if (firstTry.parsed) {
      parsed = firstTry.parsed;
      break;
    }

    if (firstTry.status === 429) {
      return jsonResponse(
        { ok: false, fallbackRequired: true, reason: 'gemini_quota_exceeded' },
        429
      );
    }

    if (firstTry.retryable) {
      const retryTry = await callGeminiModel({
        model,
        apiKey,
        prompt,
        mimeType,
        base64Data
      });
      lastStatus = retryTry.status;
      if (retryTry.parsed) {
        parsed = retryTry.parsed;
        break;
      }
      if (retryTry.status === 429) {
        return jsonResponse(
          {
            ok: false,
            fallbackRequired: true,
            reason: 'gemini_quota_exceeded'
          },
          429
        );
      }
    }
  }

  if (!parsed) {
    return jsonResponse(
      { ok: false, fallbackRequired: true, reason: 'gemini_unavailable' },
      lastStatus === 429 ? 429 : 502
    );
  }

  const amount = sanitizeAmount(parsed.amount);
  const dateISO = sanitizeDateISO(parsed.dateISO);
  const merchantName =
    typeof parsed.merchantName === 'string' && parsed.merchantName.trim()
      ? parsed.merchantName.trim().slice(0, 40)
      : 'Struk Belanja';

  const categoryKey =
    typeof parsed.categoryKey === 'string' &&
    VALID_CATEGORIES.has(parsed.categoryKey as ReceiptCategoryKey)
      ? (parsed.categoryKey as ReceiptCategoryKey)
      : 'shopping';

  const evidenceLabel =
    typeof parsed.evidence?.amountLabel === 'string'
      ? parsed.evidence.amountLabel.trim().slice(0, 32)
      : '';
  const evidenceText =
    typeof parsed.evidence?.amountText === 'string'
      ? parsed.evidence.amountText.trim().slice(0, 32)
      : '';

  const evidenceDigitsAmount = sanitizeAmount(evidenceText);
  const evidenceMatchesAmount =
    amount > 0 &&
    evidenceDigitsAmount > 0 &&
    evidenceDigitsAmount === amount;

  let amountConf = clampConfidence(
    parsed.confidence?.amount,
    amount > 0 ? 0.9 : 0
  );
  if (amount <= 0) {
    amountConf = 0;
  } else if (!evidenceText || (!evidenceMatchesAmount && evidenceDigitsAmount > 0)) {
    amountConf = Math.min(amountConf, 0.72);
  }

  const confidence = {
    merchant: clampConfidence(
      parsed.confidence?.merchant,
      merchantName !== 'Struk Belanja' ? 0.88 : 0.45
    ),
    date: clampConfidence(parsed.confidence?.date, 0.88),
    amount: amountConf
  };

  return jsonResponse({
    ok: true,
    engine: 'gemini',
    result: {
      amount,
      dateISO,
      merchantName,
      categoryKey,
      note: merchantName,
      confidence,
      evidence:
        evidenceLabel || evidenceText
          ? {
              amountLabel: evidenceLabel || 'TOTAL',
              amountText: evidenceText || String(amount)
            }
          : undefined
    }
  });
};

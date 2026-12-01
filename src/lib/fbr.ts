import { roundMoney } from './format.ts';
import type { FbrMode, InvoiceItemRecord, InvoiceRecord, PaymentMode } from './types.ts';

export const FBR_ENDPOINTS: Record<Exclude<FbrMode, 'MOCK'>, string> = {
  SANDBOX: 'https://esp.fbr.gov.pk:8244/FBR/v1/api/Live/PostData',
  PRODUCTION: 'https://gw.fbr.gov.pk/imsp/v1/api/Live/PostData',
};

export interface FbrItemPayload {
  ItemCode: string;
  ItemName: string;
  Quantity: number;
  PCTCode: string;
  TaxRate: number;
  SaleValue: number;
  TotalAmount: number;
  TaxCharged: number;
  Discount: number;
  FurtherTax: number;
  InvoiceType: number;
  RefUSIN: string | null;
}

export interface FbrInvoicePayload {
  InvoiceNumber: string;
  POSID: number | string;
  USIN: string;
  DateTime: string;
  BuyerNTN: string;
  BuyerCNIC: string;
  BuyerName: string;
  BuyerPhoneNumber: string;
  TotalBillAmount: number;
  TotalQuantity: number;
  TotalSaleValue: number;
  TotalTaxCharged: number;
  Discount: number;
  FurtherTax: number;
  PaymentMode: number;
  InvoiceType: number;
  RefUSIN: string | null;
  Items: FbrItemPayload[];
}

export interface FbrSubmitResult {
  success: boolean;
  httpStatus: number | null;
  fbrInvoiceNo: string | null;
  errorMessage: string | null;
  requestPayload: FbrInvoicePayload;
  responsePayload: string;
}

function mapPaymentModeToFbr(mode: PaymentMode): number {
  switch (mode) {
    case 'CASH':
      return 1;
    case 'CARD':
      return 2;
    case 'BANK':
      return 6;
    case 'SPLIT':
      return 5;
    default:
      return 1;
  }
}

export function normalizePctCode(hsCode?: string | null): string {
  const digits = String(hsCode ?? '').replace(/\D/g, '');
  if (!digits) return '39172390';
  if (digits.length >= 8) return digits.slice(0, 8);
  return digits.padEnd(8, '0');
}

export function buildFbrInvoicePayload(params: {
  invoice: InvoiceRecord;
  items: InvoiceItemRecord[];
  posId: string;
  buyerPhone?: string;
  buyerCnic?: string;
  buyerNtn?: string;
  refUsin?: string | null;
  pctCodesByProductId?: Record<number, string>;
}): FbrInvoicePayload {
  const {
    invoice,
    items,
    posId,
    buyerPhone = '',
    buyerCnic = '',
    buyerNtn = '',
    refUsin = null,
    pctCodesByProductId = {},
  } = params;
  const isReturn = invoice.invoice_type === 'RETURN';
  const fbrInvoiceType = isReturn ? 3 : 1;

  const totalQty = roundMoney(items.reduce((sum, item) => sum + Math.abs(item.quantity), 0));
  const totalSaleValue = roundMoney(
    items.reduce((sum, item) => sum + Math.abs(item.quantity * item.unit_price - item.discount_amount), 0)
  );
  const totalTax = roundMoney(items.reduce((sum, item) => sum + Math.abs(item.tax_charged), 0));
  const totalBill = roundMoney(Math.abs(invoice.total_amount));

  const mappedItems: FbrItemPayload[] = items.map((item) => {
    const netSale = roundMoney(Math.abs(item.quantity * item.unit_price - item.discount_amount));
    const tax = roundMoney(Math.abs(item.tax_charged));
    const pct = normalizePctCode(pctCodesByProductId[item.product_id]);
    return {
      ItemCode: item.sku,
      ItemName: item.item_name,
      Quantity: Math.abs(item.quantity),
      PCTCode: pct,
      TaxRate: item.tax_rate,
      SaleValue: netSale,
      TotalAmount: roundMoney(netSale + tax),
      TaxCharged: tax,
      Discount: roundMoney(Math.abs(item.discount_amount)),
      FurtherTax: 0,
      InvoiceType: fbrInvoiceType,
      RefUSIN: refUsin,
    };
  });

  const numericPosId = /^\d+$/.test(posId.trim()) ? Number(posId.trim()) : posId.trim();

  return {
    InvoiceNumber: '',
    POSID: numericPosId,
    USIN: invoice.usin,
    DateTime: invoice.created_at.slice(0, 19).replace('T', ' '),
    BuyerNTN: buyerNtn,
    BuyerCNIC: buyerCnic,
    BuyerName: invoice.customer_name,
    BuyerPhoneNumber: buyerPhone,
    TotalBillAmount: totalBill,
    TotalQuantity: totalQty,
    TotalSaleValue: totalSaleValue,
    TotalTaxCharged: totalTax,
    Discount: roundMoney(Math.abs(invoice.discount_total)),
    FurtherTax: 0,
    PaymentMode: mapPaymentModeToFbr(invoice.payment_mode),
    InvoiceType: fbrInvoiceType,
    RefUSIN: refUsin,
    Items: mappedItems,
  };
}

export function buildFbrQrPayload(params: {
  fbrInvoiceNo: string | null;
  posId: string | null;
  usin: string;
  invoiceNo: string;
  totalAmount: number;
  dateTime: string;
}): string {
  const { fbrInvoiceNo, posId, usin, invoiceNo, totalAmount } = params;
  if (fbrInvoiceNo && fbrInvoiceNo.trim()) {
    return fbrInvoiceNo.trim();
  }
  return `PENDING_FBR|POSID=${posId ?? ''}|USIN=${usin}|INV=${invoiceNo}|TOTAL=${roundMoney(totalAmount)}`;
}

function extractFbrErrorMessage(parsed: Record<string, unknown>, status: number): string {
  if (typeof parsed.Errors === 'string' && parsed.Errors.trim()) {
    return parsed.Errors.trim();
  }
  if (Array.isArray(parsed.Errors) && parsed.Errors.length > 0) {
    return parsed.Errors.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('; ');
  }
  if (typeof parsed.Response === 'string' && parsed.Response.trim()) {
    return parsed.Response.trim();
  }
  if (typeof parsed.Message === 'string' && parsed.Message.trim()) {
    return parsed.Message.trim();
  }
  if (typeof parsed.message === 'string' && parsed.message.trim()) {
    return parsed.message.trim();
  }
  return `FBR returned HTTP ${status}`;
}

export async function dispatchToFbr(params: {
  mode: FbrMode;
  token: string;
  payload: FbrInvoicePayload;
  simulateOffline?: boolean;
}): Promise<FbrSubmitResult> {
  const { mode, token, payload, simulateOffline = false } = params;

  if (simulateOffline) {
    return {
      success: false,
      httpStatus: 503,
      fbrInvoiceNo: null,
      errorMessage: 'Simulated offline / FBR gateway timeout. Queued for retry.',
      requestPayload: payload,
      responsePayload: JSON.stringify({ Code: '503', Response: 'Offline simulation active' }),
    };
  }

  if (mode === 'MOCK') {
    const suffix = String(Date.now()).slice(-8);
    const posStr = String(payload.POSID || '100001').replace(/\D/g, '').slice(0, 6) || '100001';
    const generatedNo = `${posStr}${payload.DateTime.slice(2, 10).replace(/-/g, '')}${suffix}`;
    const mockBody = {
      InvoiceNumber: generatedNo,
      Code: '100',
      Response: 'Invoice received successfully (Mock FBR Mode)',
      Errors: '',
    };
    return {
      success: true,
      httpStatus: 200,
      fbrInvoiceNo: generatedNo,
      errorMessage: null,
      requestPayload: payload,
      responsePayload: JSON.stringify(mockBody),
    };
  }

  const endpoint = FBR_ENDPOINTS[mode];
  if (!token.trim()) {
    return {
      success: false,
      httpStatus: 401,
      fbrInvoiceNo: null,
      errorMessage: `FBR ${mode} Bearer Token is not configured for this terminal.`,
      requestPayload: payload,
      responsePayload: JSON.stringify({ error: 'Missing FBR Bearer Token' }),
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = { raw: rawText };
    }

    const invoiceNo =
      typeof parsed.InvoiceNumber === 'string' && parsed.InvoiceNumber.trim()
        ? parsed.InvoiceNumber.trim()
        : null;
    const code = parsed.Code != null ? String(parsed.Code).trim() : '';

    if (res.ok && invoiceNo && (!code || code === '100')) {
      return {
        success: true,
        httpStatus: res.status,
        fbrInvoiceNo: invoiceNo,
        errorMessage: null,
        requestPayload: payload,
        responsePayload: rawText,
      };
    }

    const msg = extractFbrErrorMessage(parsed, res.status);

    return {
      success: false,
      httpStatus: res.status,
      fbrInvoiceNo: null,
      errorMessage: msg,
      requestPayload: payload,
      responsePayload: rawText,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error contacting FBR';
    return {
      success: false,
      httpStatus: null,
      fbrInvoiceNo: null,
      errorMessage: message,
      requestPayload: payload,
      responsePayload: JSON.stringify({ error: message }),
    };
  }
}

export interface FbrConnectionTestResult {
  ok: boolean;
  mode: FbrMode;
  endpoint: string;
  httpStatus: number | null;
  fbrInvoiceNo: string | null;
  message: string;
  rawResponse?: string;
}

export async function testFbrConnection(params: {
  mode: FbrMode;
  posId: string;
  token: string;
  sendSampleSandboxInvoice?: boolean;
}): Promise<FbrConnectionTestResult> {
  const { mode, posId, token, sendSampleSandboxInvoice = false } = params;
  const cleanPosId = posId.trim();
  const cleanToken = token.trim();

  if (!cleanPosId) {
    return {
      ok: false,
      mode,
      endpoint: mode === 'MOCK' ? 'LOCAL_MOCK' : FBR_ENDPOINTS[mode],
      httpStatus: null,
      fbrInvoiceNo: null,
      message: 'FBR POS ID is required before testing.',
    };
  }

  if (mode === 'MOCK') {
    return {
      ok: true,
      mode,
      endpoint: 'LOCAL_MOCK',
      httpStatus: 200,
      fbrInvoiceNo: `${cleanPosId.replace(/\D/g, '').slice(0, 6) || '104521'}TEST001`,
      message: 'Local MOCK mode is active. Invoices will receive simulated FBR numbers.',
    };
  }

  const endpoint = FBR_ENDPOINTS[mode];
  if (!cleanToken) {
    return {
      ok: false,
      mode,
      endpoint,
      httpStatus: 401,
      fbrInvoiceNo: null,
      message: `FBR ${mode} Bearer Token is required.`,
    };
  }

  if (mode === 'SANDBOX' && sendSampleSandboxInvoice) {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const numericPosId = /^\d+$/.test(cleanPosId) ? Number(cleanPosId) : cleanPosId;
    const samplePayload: FbrInvoicePayload = {
      InvoiceNumber: '',
      POSID: numericPosId,
      USIN: `TEST-${cleanPosId}-${Date.now()}`,
      DateTime: dateTime,
      BuyerNTN: '',
      BuyerCNIC: '',
      BuyerName: 'Walk-In Sandbox Test',
      BuyerPhoneNumber: '',
      TotalBillAmount: 118,
      TotalQuantity: 1,
      TotalSaleValue: 100,
      TotalTaxCharged: 18,
      Discount: 0,
      FurtherTax: 0,
      PaymentMode: 1,
      InvoiceType: 1,
      RefUSIN: null,
      Items: [
        {
          ItemCode: 'TEST-001',
          ItemName: 'Sandbox Connectivity Test Item',
          Quantity: 1,
          PCTCode: '39172390',
          TaxRate: 18,
          SaleValue: 100,
          TotalAmount: 118,
          TaxCharged: 18,
          Discount: 0,
          FurtherTax: 0,
          InvoiceType: 1,
          RefUSIN: null,
        },
      ],
    };

    const res = await dispatchToFbr({ mode, token: cleanToken, payload: samplePayload });
    return {
      ok: res.success,
      mode,
      endpoint,
      httpStatus: res.httpStatus,
      fbrInvoiceNo: res.fbrInvoiceNo,
      message: res.success
        ? `Sandbox Connected! FBR issued test Invoice # ${res.fbrInvoiceNo}`
        : `Sandbox responded (HTTP ${res.httpStatus ?? 'ERR'}): ${res.errorMessage ?? 'Connection failed'}`,
      rawResponse: res.responsePayload,
    };
  }

  // Safe Auth & Gateway Reachability check (never posts a real bill in Production)
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    const rawText = await res.text();

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        mode,
        endpoint,
        httpStatus: res.status,
        fbrInvoiceNo: null,
        message: `FBR Gateway reached, but Bearer Token was rejected (HTTP ${res.status}). Check your token.`,
        rawResponse: rawText,
      };
    }

    return {
      ok: res.status >= 200 && res.status < 500,
      mode,
      endpoint,
      httpStatus: res.status,
      fbrInvoiceNo: null,
      message:
        res.status >= 200 && res.status < 500
          ? `FBR ${mode} Gateway reachable & token accepted (HTTP ${res.status}).`
          : `FBR ${mode} Gateway returned server error (HTTP ${res.status}).`,
      rawResponse: rawText,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error reaching FBR gateway';
    return {
      ok: false,
      mode,
      endpoint,
      httpStatus: null,
      fbrInvoiceNo: null,
      message: `Cannot reach FBR ${mode} Gateway: ${msg}`,
    };
  }
}


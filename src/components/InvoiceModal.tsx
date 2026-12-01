'use client';

import { useEffect, useState } from 'react';
import { Printer, RefreshCw, Undo2, X } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import type { InvoiceDetail } from '@/lib/types';
import { FbrReceiptStamp } from './FbrReceiptStamp';
import { usePosContext } from './PosContext';

interface InvoiceModalProps {
  invoiceId: number | string | null;
  onClose: () => void;
  onSynced?: () => void;
}

export function InvoiceModal({ invoiceId, onClose, onSynced }: InvoiceModalProps) {
  const { settings, openSalesReturnModal } = usePosContext();
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState('');

  const handleRetryFbr = async () => {
    if (!invoice) return;
    setRetrying(true);
    setError('');
    try {
      const res = await fetch(`/api/invoices/${encodeURIComponent(String(invoice.id))}`, {
        method: 'POST',
      });
      const data = (await res.json()) as { invoice?: InvoiceDetail; error?: string };
      if (!res.ok || !data.invoice) {
        throw new Error(data.error || 'Failed to submit invoice to FBR');
      }
      setInvoice(data.invoice);
      onSynced?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error retrying FBR submission');
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    if (!invoiceId) {
      setInvoice(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    fetch(`/api/invoices/${encodeURIComponent(String(invoiceId))}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          invoice?: InvoiceDetail;
          error?: string;
        };
        if (!res.ok || !data.invoice) {
          throw new Error(data.error || 'Failed to load invoice');
        }
        if (!cancelled) {
          setInvoice(data.invoice);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load invoice');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [invoiceId]);

  if (!invoiceId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {invoice ? `Receipt ${invoice.invoice_no}` : 'Loading Receipt...'}
            </h3>
            {invoice && (
              <p className="text-xs text-slate-500">
                {invoice.branch_display_name} • {invoice.created_at}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          {loading && <p className="py-10 text-center text-sm text-slate-500">Loading receipt...</p>}
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {invoice && (
            <div className="printable-receipt mx-auto rounded-xl border border-slate-200 bg-white p-5 text-sm">
              <div className="border-b border-dashed border-slate-300 pb-3 text-center">
                {settings.logo_data_url && (
                  <img
                    src={settings.logo_data_url}
                    alt={settings.business_name}
                    className="mx-auto mb-1.5 h-12 w-auto object-contain"
                  />
                )}
                <h4 className="text-base font-bold tracking-wide text-slate-900">
                  {settings.business_name}
                </h4>
                <p className="text-xs font-semibold text-slate-700">
                  {invoice.branch_display_name}
                </p>
                {(settings.ntn || settings.strn) && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {settings.ntn ? `NTN: ${settings.ntn}` : ''}{' '}
                    {settings.strn ? `| STRN: ${settings.strn}` : ''}
                  </p>
                )}
                <div className="mt-2 inline-block rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-bold tracking-wide text-slate-800 uppercase">
                  {invoice.invoice_type === 'RETURN'
                    ? `Sales Return / Credit Note (Ref: ${invoice.original_invoice_no ?? ''})`
                    : 'POS Sales Receipt'}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-700">
                <div>
                  <span className="text-slate-500">Receipt No:</span>{' '}
                  <strong className="font-mono">{invoice.invoice_no}</strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Date:</span>{' '}
                  <strong>{invoice.created_at}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Customer:</span>{' '}
                  <strong>{invoice.customer_name}</strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Cashier:</span>{' '}
                  <strong>{invoice.cashier_name}</strong>
                </div>
              </div>

              <table className="mt-4 w-full border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-left text-slate-600">
                    <th className="py-2 pr-2">Item</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-right">Rate</th>
                    <th className="px-2 py-2 text-right">Tax</th>
                    <th className="py-2 pl-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="py-2 pr-2">
                        <div className="font-medium text-slate-900">{item.item_name}</div>
                        <div className="text-[11px] text-slate-400">{item.sku}</div>
                      </td>
                      <td className="px-2 py-2 text-right">{item.quantity}</td>
                      <td className="px-2 py-2 text-right">
                        {formatCurrency(item.unit_price, '')}
                      </td>
                      <td className="px-2 py-2 text-right">
                        {formatCurrency(item.tax_charged, '')}
                        <span className="block text-[10px] text-slate-400">
                          ({item.tax_rate}%)
                        </span>
                      </td>
                      <td className="py-2 pl-2 text-right font-semibold">
                        {formatCurrency(item.line_total, '')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-3 flex flex-col items-end space-y-1 border-t border-dashed border-slate-300 pt-3 text-xs">
                <div className="flex w-56 justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span>{formatCurrency(invoice.subtotal, settings.currency_symbol)}</span>
                </div>
                {invoice.discount_total > 0 && (
                  <div className="flex w-56 justify-between text-slate-600">
                    <span>Discount:</span>
                    <span>
                      -{formatCurrency(invoice.discount_total, settings.currency_symbol)}
                    </span>
                  </div>
                )}
                {invoice.tax_total > 0 && (
                  <div className="flex w-56 justify-between text-slate-600">
                    <span>Sales Tax:</span>
                    <span>{formatCurrency(invoice.tax_total, settings.currency_symbol)}</span>
                  </div>
                )}
                <div className="flex w-56 justify-between border-t border-slate-200 pt-1 text-sm font-bold text-slate-900">
                  <span>Grand Total:</span>
                  <span>{formatCurrency(invoice.total_amount, settings.currency_symbol)}</span>
                </div>
                <div className="flex w-56 justify-between text-slate-500">
                  <span>Paid ({invoice.payment_mode}):</span>
                  <span>{formatCurrency(invoice.tendered_amount, settings.currency_symbol)}</span>
                </div>
                {invoice.change_amount > 0 && (
                  <div className="flex w-56 justify-between text-slate-500">
                    <span>Change Due:</span>
                    <span>{formatCurrency(invoice.change_amount, settings.currency_symbol)}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-600">
                  Payment Mode:{' '}
                  <strong className="text-slate-900">{invoice.payment_mode}</strong>
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    invoice.invoice_type === 'RETURN'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {invoice.invoice_type === 'RETURN' ? 'Refunded' : 'Paid & Completed'}
                </span>
              </div>

              <FbrReceiptStamp invoice={invoice} />

              {settings.receipt_footer && (
                <p className="mt-3 text-center text-[11px] text-slate-500">
                  {settings.receipt_footer}
                </p>
              )}
            </div>
          )}

          {invoice && (
            <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {invoice.invoice_type === 'SALE' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openSalesReturnModal(invoice.invoice_no);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Process Return
                  </button>
                )}
                {invoice.fbr_status !== 'SUBMITTED' && (
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={() => void handleRetryFbr()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
                    <span>{retrying ? 'Posting to FBR...' : 'Post / Retry FBR'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Receipt (80mm)
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

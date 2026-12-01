'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import type { InvoiceDetail } from '@/lib/types';

interface FbrReceiptStampProps {
  invoice: Pick<
    InvoiceDetail,
    'fbr_status' | 'fbr_invoice_no' | 'fbr_pos_id' | 'usin' | 'fbr_error' | 'fbr_qr_payload'
  >;
  compact?: boolean;
}

export function FbrReceiptStamp({ invoice, compact = false }: FbrReceiptStampProps) {
  const [qrUrl, setQrUrl] = useState<string>('');

  const qrContent =
    invoice.fbr_invoice_no?.trim() || invoice.fbr_qr_payload?.trim() || invoice.usin || '';

  useEffect(() => {
    let active = true;
    if (!qrContent) {
      setQrUrl('');
      return;
    }
    QRCode.toDataURL(qrContent, {
      width: compact ? 110 : 132,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrContent, compact]);

  const isSubmitted = invoice.fbr_status === 'SUBMITTED' && Boolean(invoice.fbr_invoice_no);

  return (
    <div className="mt-3 rounded-xl border border-slate-300 bg-slate-50/80 p-3 text-center">
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
        {isSubmitted ? (
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
        ) : (
          <AlertCircle className="h-4 w-4 text-amber-600" />
        )}
        <span>
          {isSubmitted ? 'FBR POS Fiscal Verified' : `FBR Status: ${invoice.fbr_status}`}
        </span>
      </div>

      {isSubmitted ? (
        <div className="mt-2 flex flex-col items-center gap-1.5">
          {qrUrl && (
            <div className="rounded-lg border border-slate-200 bg-white p-1.5">
              <img
                src={qrUrl}
                alt={`FBR QR ${invoice.fbr_invoice_no}`}
                className={compact ? 'h-20 w-20' : 'h-24 w-24'}
              />
            </div>
          )}
          <div className="space-y-0.5 text-[11px] text-slate-800">
            <div className="font-mono font-black tracking-wide text-slate-900 select-all">
              FBR Inv #: {invoice.fbr_invoice_no}
            </div>
            <div className="text-[10px] font-semibold text-slate-600">
              POSID: {invoice.fbr_pos_id || '-'} • USIN: {invoice.usin}
            </div>
            <p className="pt-0.5 text-[10px] font-medium text-slate-500">
              Verify via FBR Tax Asaan App or SMS invoice # to 9966
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-1.5 space-y-1 text-[10.5px] text-slate-600">
          <div className="font-mono text-[10px] text-slate-600 break-all select-all">
            USIN: {invoice.usin} • POSID: {invoice.fbr_pos_id || '-'}
          </div>
          {invoice.fbr_error && (
            <p className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 border border-rose-200">
              {invoice.fbr_error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

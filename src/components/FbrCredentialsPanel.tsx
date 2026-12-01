'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Radio,
  Save,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { FbrMode } from '@/lib/types';
import { usePosContext } from './PosContext';

interface FbrTestResult {
  ok: boolean;
  mode: FbrMode;
  endpoint: string;
  httpStatus: number | null;
  fbrInvoiceNo: string | null;
  message: string;
}

interface FbrCredentialsPanelProps {
  initialTerminalId?: number;
  onSaved?: () => void;
  compact?: boolean;
}

const ENDPOINT_DISPLAY: Record<FbrMode, string> = {
  MOCK: 'Local Offline FBR Simulator (No external request)',
  SANDBOX: 'https://esp.fbr.gov.pk:8244/FBR/v1/api/Live/PostData',
  PRODUCTION: 'https://gw.fbr.gov.pk/imsp/v1/api/Live/PostData',
};

export function FbrCredentialsPanel({
  initialTerminalId,
  onSaved,
  compact = false,
}: FbrCredentialsPanelProps) {
  const { branches, terminals, activeBranchId, activeUser, reloadContext } = usePosContext();

  const availableTerminals = useMemo(() => terminals || [], [terminals]);

  const defaultTerminalId = useMemo(() => {
    if (initialTerminalId && availableTerminals.some((t) => t.id === initialTerminalId)) {
      return initialTerminalId;
    }
    if (activeBranchId) {
      const byBranch = availableTerminals.find((t) => t.branch_id === activeBranchId);
      if (byBranch) return byBranch.id;
    }
    return availableTerminals[0]?.id ?? 0;
  }, [initialTerminalId, availableTerminals, activeBranchId]);

  const [selectedTerminalId, setSelectedTerminalId] = useState<number>(defaultTerminalId);
  const selectedTerminal = useMemo(
    () => availableTerminals.find((t) => t.id === selectedTerminalId) || availableTerminals[0],
    [availableTerminals, selectedTerminalId]
  );

  const [fbrMode, setFbrMode] = useState<FbrMode>(selectedTerminal?.fbr_mode || 'MOCK');
  const [fbrPosId, setFbrPosId] = useState<string>(selectedTerminal?.fbr_pos_id || '');
  const [fbrToken, setFbrToken] = useState<string>(selectedTerminal?.fbr_token || '');
  const [showToken, setShowToken] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [testResult, setTestResult] = useState<FbrTestResult | null>(null);

  useEffect(() => {
    if (defaultTerminalId && (!selectedTerminalId || !availableTerminals.some((t) => t.id === selectedTerminalId))) {
      setSelectedTerminalId(defaultTerminalId);
    }
  }, [defaultTerminalId, selectedTerminalId, availableTerminals]);

  useEffect(() => {
    if (selectedTerminal) {
      setFbrMode(selectedTerminal.fbr_mode || 'MOCK');
      setFbrPosId(selectedTerminal.fbr_pos_id || '');
      setFbrToken(selectedTerminal.fbr_token || '');
      setTestResult(null);
      setStatusMsg(null);
    }
  }, [selectedTerminal]);

  const handleSaveCredentials = async () => {
    if (!selectedTerminal) return;
    if (!fbrPosId.trim()) {
      setStatusMsg({ type: 'error', text: 'FBR POS ID cannot be empty.' });
      return;
    }
    if (fbrMode !== 'MOCK' && !fbrToken.trim()) {
      setStatusMsg({
        type: 'error',
        text: `Please paste your FBR ${fbrMode} Bearer Token before saving.`,
      });
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'terminal_fbr',
          data: {
            terminalId: selectedTerminal.id,
            fbrPosId: fbrPosId.trim(),
            fbrToken: fbrToken.trim(),
            fbrMode,
            requestingRole: activeUser?.role,
            requestingUser: activeUser?.username,
            requestingCompany: activeUser?.company_code,
          },
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save FBR credentials');
      }
      await reloadContext();
      setStatusMsg({
        type: 'success',
        text: `Saved! Counter ${selectedTerminal.terminal_code} is now configured for ${fbrMode} (POSID: ${fbrPosId.trim()}).`,
      });
      onSaved?.();
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error saving FBR credentials',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (sendSampleSandboxInvoice = false) => {
    setTesting(true);
    setTestResult(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/fbr/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: fbrMode,
          posId: fbrPosId.trim(),
          token: fbrToken.trim(),
          sendSampleSandboxInvoice,
        }),
      });
      const data = (await res.json()) as FbrTestResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'FBR connection check failed');
      }
      setTestResult(data);
    } catch (err) {
      setTestResult({
        ok: false,
        mode: fbrMode,
        endpoint: ENDPOINT_DISPLAY[fbrMode],
        httpStatus: null,
        fbrInvoiceNo: null,
        message: err instanceof Error ? err.message : 'Network error testing FBR connection',
      });
    } finally {
      setTesting(false);
    }
  };

  if (availableTerminals.length === 0) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
        No active POS terminals found for your company. Please ask your Super Admin to assign a branch counter first.
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white ${
        compact ? 'p-4' : 'p-5 shadow-xs'
      } space-y-4`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
              FBR POS Integration (IMS - Retail Counters)
            </h4>
            <p className="text-[11px] text-slate-500">
              Enter your FBR assigned POSID and Sandbox or Production Bearer Token manually
            </p>
          </div>
        </div>

        <span
          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider border ${
            fbrMode === 'PRODUCTION'
              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
              : fbrMode === 'SANDBOX'
              ? 'bg-sky-100 text-sky-800 border-sky-200'
              : 'bg-amber-100 text-amber-800 border-amber-200'
          }`}
        >
          {fbrMode} MODE
        </span>
      </div>

      {/* Terminal Selector + Mode Selector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Terminal className="h-3.5 w-3.5 text-slate-500" />
            <span>Select POS Counter / Branch</span>
          </label>
          <select
            value={selectedTerminal?.id ?? ''}
            onChange={(e) => setSelectedTerminalId(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-hidden"
          >
            {availableTerminals.map((t) => {
              const br = branches.find((b) => b.id === t.branch_id);
              return (
                <option key={t.id} value={t.id}>
                  {t.terminal_code} — {br?.name || `Branch #${t.branch_id}`} (POSID: {t.fbr_pos_id || 'Unset'})
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Radio className="h-3.5 w-3.5 text-slate-500" />
            <span>FBR Environment Mode</span>
          </label>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200">
            {(['MOCK', 'SANDBOX', 'PRODUCTION'] as FbrMode[]).map((modeOption) => (
              <button
                key={modeOption}
                type="button"
                onClick={() => setFbrMode(modeOption)}
                className={`cursor-pointer rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                  fbrMode === modeOption
                    ? modeOption === 'PRODUCTION'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : modeOption === 'SANDBOX'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                }`}
              >
                {modeOption}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* POSID & Bearer Token Manual Entry */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
        <div className="md:col-span-4">
          <label className="mb-1 block text-xs font-bold text-slate-700">
            FBR POS ID (POSID)
          </label>
          <input
            type="text"
            value={fbrPosId}
            onChange={(e) => setFbrPosId(e.target.value)}
            placeholder="e.g. 104521"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-black tracking-wide text-slate-900 tabular-nums focus:border-teal-600 focus:outline-hidden"
          />
          <span className="mt-1 block text-[10.5px] text-slate-400">
            Numeric POS registration ID issued by FBR/PRAL
          </span>
        </div>

        <div className="md:col-span-8">
          <label className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-slate-500" />
              <span>
                {fbrMode === 'PRODUCTION'
                  ? 'FBR Live Production Bearer Token'
                  : fbrMode === 'SANDBOX'
                  ? 'FBR Sandbox Bearer Token'
                  : 'FBR Bearer Token (Optional in Mock Mode)'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowToken((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-semibold text-teal-700 hover:text-teal-900"
            >
              {showToken ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              <span>{showToken ? 'Hide Token' : 'Show Token'}</span>
            </button>
          </label>
          <input
            type={showToken ? 'text' : 'password'}
            value={fbrToken}
            onChange={(e) => setFbrToken(e.target.value)}
            placeholder={
              fbrMode === 'SANDBOX'
                ? 'Paste your FBR Sandbox Bearer Token here...'
                : fbrMode === 'PRODUCTION'
                ? 'Paste your Live Production Bearer Token here...'
                : 'MOCK-TOKEN-XXXXXX'
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-hidden"
          />
          <span className="mt-1 block text-[10.5px] text-slate-400">
            Active Endpoint:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700">
              {ENDPOINT_DISPLAY[fbrMode]}
            </code>
          </span>
        </div>
      </div>

      {/* Inline Feedback & Connection Test Output */}
      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
            statusMsg.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : statusMsg.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-sky-200 bg-sky-50 text-sky-800'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {testResult && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
            testResult.ok
              ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900'
              : 'border-amber-200 bg-amber-50/90 text-amber-900'
          }`}
        >
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1.5">
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-amber-600" />
              )}
              <span>{testResult.message}</span>
            </span>
            {testResult.httpStatus !== null && (
              <span className="rounded bg-white/80 px-2 py-0.5 font-mono text-[10px] border border-slate-200">
                HTTP {testResult.httpStatus}
              </span>
            )}
          </div>
          {testResult.fbrInvoiceNo && (
            <div className="font-mono text-[11px] font-bold text-emerald-800">
              Returned FBR Invoice #: {testResult.fbrInvoiceNo}
            </div>
          )}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={testing || saving}
            onClick={() => void handleTestConnection(false)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
          >
            <Radio className="h-3.5 w-3.5 text-sky-600" />
            <span>{testing ? 'Testing...' : 'Test Gateway & Token'}</span>
          </button>

          {fbrMode === 'SANDBOX' && (
            <button
              type="button"
              disabled={testing || saving}
              onClick={() => void handleTestConnection(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-50 transition"
            >
              <Send className="h-3.5 w-3.5 text-sky-600" />
              <span>{testing ? 'Sending...' : 'Send 1 Sample Sandbox Bill'}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={saving || testing}
          onClick={() => void handleSaveCredentials()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50 transition"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? 'Saving...' : 'Save FBR Credentials'}</span>
        </button>
      </div>
    </div>
  );
}

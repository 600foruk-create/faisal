'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ImagePlus,
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { usePosContext } from './PosContext';
import { FloatingToast } from './FloatingToast';

// Official Seastone Pipe Industry Logo (Crisp Vector SVG Data URL)
const DEFAULT_SEASTONE_LOGO_DATA_URL = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110" width="160" height="110">
  <rect width="160" height="110" fill="white" rx="10"/>
  <path d="M68 20H42C33 20 28 25.6 28 33C28 40.4 33 45 42 47L58 50.6C67 52.6 72 57.6 72 65C72 73 65.6 78 56 78H30" fill="none" stroke="%23ea580c" stroke-width="10.4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M84 78V26H107C118 26 125 32.6 125 42.4C125 52.2 118 58.8 107 58.8H84" fill="none" stroke="%23475569" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="80" y="94" text-anchor="middle" font-size="14" font-weight="900" fill="%23334155" font-family="Arial, sans-serif">SEASTONE</text>
  <text x="80" y="105" text-anchor="middle" font-size="8.5" font-weight="800" fill="%2364748b" font-family="Arial, sans-serif" letter-spacing="1.2">PIPE INDUSTRY</text>
</svg>`;

// Helper: Resize uploaded image to high-performance base64 data URL
function resizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file format'));
      img.onload = () => {
        const maxSize = 280;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function CompanyLogoModal() {
  const {
    settings,
    companies,
    branches,
    closeLogoModal,
    reloadContext,
    activeUser,
  } = usePosContext();

  // Platform Super Admin Check
  const isSuperAdmin = useMemo(() => {
    if (!activeUser) return false;
    if (activeUser.company_code && activeUser.company_code !== 'SEASTONE') {
      return false;
    }
    return (
      activeUser.role === 'SUPER_ADMIN' ||
      activeUser.username.toLowerCase() === 'faisal'
    );
  }, [activeUser]);

  // Multi-Tenant Companies List (Filtered for Company Isolation)
  const tenantCompanies = useMemo(() => {
    let list = companies && companies.length > 0 ? companies : [
      {
        id: 1,
        company_code: 'SEASTONE',
        business_name: settings.business_name || 'M/S SEASTONE PVC PIPE INDUSTRY',
        owner_name: settings.owner_name || 'Faisal (Owner)',
        currency_symbol: settings.currency_symbol || 'Rs.',
        default_tax_rate: settings.default_tax_rate || 18,
        branch_count: branches.length,
        is_active: 1,
      },
    ];

    if (!isSuperAdmin && activeUser?.company_code) {
      const userCode = activeUser.company_code.toUpperCase();
      const filtered = list.filter((c) => c.company_code.toUpperCase() === userCode);
      if (filtered.length > 0) list = filtered;
    }

    return list;
  }, [companies, settings, branches.length, isSuperAdmin, activeUser]);

  // Window Controls
  const [isMaximized, setIsMaximized] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);

  // Selected Company
  const [selectedCompanyId, setSelectedCompanyId] = useState<number>(tenantCompanies[0]?.id ?? 1);

  // Auto-align selected company if list updates or user role restricts
  useEffect(() => {
    if (tenantCompanies.length > 0 && !tenantCompanies.some((c) => c.id === selectedCompanyId)) {
      setSelectedCompanyId(tenantCompanies[0].id);
    }
  }, [tenantCompanies, selectedCompanyId]);

  // Logo Settings Form State
  const initialLogo = settings.logo_data_url || DEFAULT_SEASTONE_LOGO_DATA_URL;
  const [logoMode, setLogoMode] = useState<'SET_NEW' | 'DO_NOT_SHOW'>(
    settings.logo_data_url ? 'SET_NEW' : 'SET_NEW'
  );
  const [currentLogoUrl, setCurrentLogoUrl] = useState<string>(initialLogo);
  const [selectedFileName, setSelectedFileName] = useState<string>('seastone-logo-official.png');
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: 'success' | 'error';
  } | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  }, []);

  // Sync settings when context loads
  useEffect(() => {
    if (settings.logo_data_url) {
      setCurrentLogoUrl(settings.logo_data_url);
      setLogoMode('SET_NEW');
    }
  }, [settings.logo_data_url]);

  // ESC to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLogoModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [closeLogoModal]);

  // Active Company Record
  const activeCompanyRecord = useMemo(() => {
    return tenantCompanies.find((c) => c.id === selectedCompanyId) || tenantCompanies[0];
  }, [tenantCompanies, selectedCompanyId]);

  // Process File Handler
  const processFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (.png, .jpg, .webp, or .svg)', 'error');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      showToast('Image file size exceeds 3MB limit. Please choose a smaller image.', 'error');
      return;
    }
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      setCurrentLogoUrl(dataUrl);
      setSelectedFileName(file.name);
      setLogoMode('SET_NEW');
      showToast(`Selected logo: ${file.name} (Optimized for POS printing)`, 'success');
    } catch {
      showToast('Failed to process image file. Ensure valid PNG, JPG, or SVG.', 'error');
    }
  };

  // Handle File Input Change
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  };

  // Drag and Drop Handlers
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  // Reset to Default Official Seastone Logo
  const handleApplyDefaultLogo = () => {
    setCurrentLogoUrl(DEFAULT_SEASTONE_LOGO_DATA_URL);
    setSelectedFileName('seastone-logo-official.svg');
    setLogoMode('SET_NEW');
    showToast('Applied official Seastone Pipe Industry logo preset', 'success');
  };

  // Handle Save
  const handleSaveLogo = async () => {
    setSaving(true);
    try {
      const finalLogoPayload = logoMode === 'DO_NOT_SHOW' ? '' : currentLogoUrl;

      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'business',
          data: {
            logo_data_url: finalLogoPayload,
          },
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to save logo settings');
      }

      await reloadContext();
      showToast(
        logoMode === 'DO_NOT_SHOW'
          ? 'Logo disabled. System will print clean typography headers.'
          : 'Company logo saved and applied across all receipts and bills!',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error updating logo', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 transition-all duration-200 ${
        isMinimized ? 'pointer-events-none opacity-0' : 'bg-slate-950/65 backdrop-blur-xs'
      }`}
    >
      <div
        className={`flex flex-col rounded-2xl bg-white shadow-2xl transition-all duration-200 border border-slate-300 overflow-hidden ${
          isMaximized
            ? 'fixed inset-1.5 w-[calc(100%-12px)] h-[calc(100%-12px)] max-w-none'
            : 'w-full max-w-xl max-h-[90vh]'
        }`}
      >
        {/* Hidden File Input */}
        <input
          type="file"
          ref={fileInputRef}
          accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* =========================================================================
            1. Window Header (Midnight Navy Executive Bar)
        ========================================================================== */}
        <div className="flex select-none items-center justify-between border-b border-slate-800 bg-gradient-to-r from-[#0a1829] via-[#0f243e] to-[#0a1829] px-4 py-2.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 ring-1 ring-emerald-400/30">
              <ImageIcon className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-bold tracking-wide text-white">
                  Company Logo &amp; Receipt Branding
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-400/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Active
                </span>
              </div>
              <span className="text-[10.5px] text-slate-300">
                Configure brand graphics for 80mm cash bills, delivery challans, and invoices
              </span>
            </div>
          </div>

          {/* Window Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMinimized(!isMinimized)}
              title="Minimize"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsMaximized(!isMaximized)}
              title={isMaximized ? 'Restore Window' : 'Maximize Window'}
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              {isMaximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={closeLogoModal}
              title="Close (Esc)"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-rose-600 hover:text-white transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* =========================================================================
            2. Compact Scope & Mode Switcher Bar
        ========================================================================== */}
        <div className="shrink-0 border-b border-slate-200 bg-slate-50/90 px-4 py-2 flex flex-wrap items-center justify-between gap-2.5">
          {/* Target Business Entity */}
          <div className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 text-sky-600" />
            <span className="text-xs font-bold text-slate-700">Business Entity:</span>
            {isSuperAdmin && tenantCompanies.length > 1 ? (
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 shadow-2xs transition focus:border-emerald-600 focus:outline-hidden"
              >
                {tenantCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.business_name} ({c.company_code})
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 shadow-2xs">
                {activeCompanyRecord?.business_name || 'My Company'} ({activeCompanyRecord?.company_code || ''})
              </span>
            )}
          </div>

          {/* Segmented Logo Mode Tabs (Print With Logo vs Text-Only) */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs text-xs">
            <button
              type="button"
              onClick={() => setLogoMode('SET_NEW')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-bold transition cursor-pointer ${
                logoMode === 'SET_NEW'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Check className={`h-3 w-3 ${logoMode === 'SET_NEW' ? 'opacity-100' : 'opacity-0'}`} />
              <span>Use Brand Logo</span>
            </button>

            <button
              type="button"
              onClick={() => setLogoMode('DO_NOT_SHOW')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-bold transition cursor-pointer ${
                logoMode === 'DO_NOT_SHOW'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <EyeOff className="h-3 w-3" />
              <span>Text-Only Mode</span>
            </button>
          </div>
        </div>

        {/* =========================================================================
            3. Clean Single-Card Logo Uploader (Option A)
        ========================================================================== */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50/60">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Company Logo
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                    {logoMode === 'DO_NOT_SHOW' ? 'Text-Only Mode' : selectedFileName}
                  </span>
                </div>

                {logoMode === 'SET_NEW' && (
                  <button
                    type="button"
                    onClick={handleApplyDefaultLogo}
                    title="Reset to official Seastone preset"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3 text-emerald-600" />
                    <span>Reset Official Preset</span>
                  </button>
                )}
              </div>

              {/* Interactive Click-to-Upload & Drag-and-Drop Box */}
              {logoMode === 'DO_NOT_SHOW' ? (
                <div
                  onClick={() => setLogoMode('SET_NEW')}
                  className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 p-6 text-center cursor-pointer hover:bg-amber-50 transition min-h-[210px]"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700 mb-2">
                    <EyeOff className="h-5 w-5" />
                  </div>
                  <div className="text-xs font-bold text-amber-950">Text-Only Mode Active</div>
                  <p className="text-[11px] text-amber-800/90 max-w-sm mt-1">
                    Receipts and invoice headers will print clean company text without a graphic logo.
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLogoMode('SET_NEW');
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-amber-700 transition cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Switch to Brand Logo</span>
                  </button>
                </div>
              ) : (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`group relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed transition p-5 cursor-pointer min-h-[210px] ${
                    isDragging
                      ? 'border-emerald-600 bg-emerald-50 scale-[0.99]'
                      : 'border-slate-300 hover:border-emerald-500 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px]'
                  }`}
                >
                  {currentLogoUrl ? (
                    <div className="flex flex-col items-center justify-center">
                      <img
                        src={currentLogoUrl}
                        alt={activeCompanyRecord.business_name}
                        className="max-h-32 max-w-full object-contain filter drop-shadow-sm transition group-hover:scale-105"
                      />
                      <span className="mt-3 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-slate-700 shadow-2xs border border-slate-200 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 transition">
                        Click or drop image to replace logo
                      </span>
                    </div>
                  ) : (
                    <div className="text-center space-y-1.5">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <Upload className="h-5 w-5" />
                      </div>
                      <div className="text-xs font-bold text-slate-800">
                        Click to browse, or drag &amp; drop logo here
                      </div>
                      <p className="text-[11px] text-slate-500">
                        PNG, JPG, WebP, or SVG file (Max 3MB)
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Upload Controls & Specifications */}
            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 transition"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload New Logo</span>
              </button>

              <span className="text-[11px] text-slate-500 font-medium">
                Transparent PNG recommended (Max 3MB)
              </span>
            </div>
          </div>
        </div>

        {/* =========================================================================
            4. Bottom Action Bar (Clean White Footer)
        ========================================================================== */}
        <div className="shrink-0 flex items-center justify-between border-t border-slate-200 bg-white px-5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-600 truncate">
            <ImagePlus className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span className="truncate">
              Target: <strong className="text-slate-900 font-bold">{activeCompanyRecord.business_name}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={closeLogoModal}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>

            <button
              type="button"
              onClick={handleSaveLogo}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 px-5 py-2 text-xs font-bold text-white shadow-2xs hover:from-emerald-700 hover:to-teal-800 transition disabled:opacity-50"
            >
              {saving ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>Save Logo</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      <FloatingToast toast={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}

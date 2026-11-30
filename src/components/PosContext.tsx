'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Branch, BusinessSettings, CompanyTenant, HeldCartRecord, PosTerminal, UserSummary } from '@/lib/types';

interface PosContextValue {
  branches: Branch[];
  allBranches: Branch[];
  terminals: PosTerminal[];
  allTerminals: PosTerminal[];
  users: UserSummary[];
  allUsers: UserSummary[];
  companies: CompanyTenant[];
  allCompanies: CompanyTenant[];
  isSuperAdmin: boolean;
  settings: BusinessSettings;
  activeBranchId: number | null;
  activeUser: UserSummary | null;
  heldCount: number;
  loading: boolean;
  refreshNonce: number;
  isCompanyModalOpen: boolean;
  setIsCompanyModalOpen: (open: boolean) => void;
  openCompanyModal: () => void;
  closeCompanyModal: () => void;
  isBranchesCountersModalOpen: boolean;
  setIsBranchesCountersModalOpen: (open: boolean) => void;
  openBranchesCountersModal: () => void;
  closeBranchesCountersModal: () => void;
  isUserLoginsModalOpen: boolean;
  setIsUserLoginsModalOpen: (open: boolean) => void;
  openUserLoginsModal: () => void;
  closeUserLoginsModal: () => void;
  isUserRightsModalOpen: boolean;
  setIsUserRightsModalOpen: (open: boolean) => void;
  openUserRightsModal: () => void;
  closeUserRightsModal: () => void;
  isPasswordsModalOpen: boolean;
  setIsPasswordsModalOpen: (open: boolean) => void;
  openPasswordsModal: () => void;
  closePasswordsModal: () => void;
  isSystemSettingsModalOpen: boolean;
  setIsSystemSettingsModalOpen: (open: boolean) => void;
  openSystemSettingsModal: () => void;
  closeSystemSettingsModal: () => void;
  isClearTransactionsModalOpen: boolean;
  setIsClearTransactionsModalOpen: (open: boolean) => void;
  openClearTransactionsModal: () => void;
  closeClearTransactionsModal: () => void;
  isBackupUtilityModalOpen: boolean;
  setIsBackupUtilityModalOpen: (open: boolean) => void;
  openBackupUtilityModal: () => void;
  closeBackupUtilityModal: () => void;
  isLogoModalOpen: boolean;
  setIsLogoModalOpen: (open: boolean) => void;
  openLogoModal: () => void;
  closeLogoModal: () => void;
  isPosModalOpen: boolean;
  setIsPosModalOpen: (open: boolean) => void;
  openPosSale: () => void;
  closePosSale: () => void;
  isCustomerModalOpen: boolean;
  setIsCustomerModalOpen: (open: boolean) => void;
  openCustomerModal: () => void;
  closeCustomerModal: () => void;
  selectedCustomerId: number | null;
  setSelectedCustomerId: (id: number | null) => void;
  customerRefreshNonce: number;
  triggerCustomerRefresh: () => void;
  isInventoryModalOpen: boolean;
  setIsInventoryModalOpen: (open: boolean) => void;
  openInventoryModal: () => void;
  closeInventoryModal: () => void;
  inventoryRefreshNonce: number;
  triggerInventoryRefresh: () => void;
  isStockOpeningModalOpen: boolean;
  setIsStockOpeningModalOpen: (open: boolean) => void;
  openStockOpeningModal: () => void;
  closeStockOpeningModal: () => void;
  stockOpeningRefreshNonce: number;
  triggerStockOpeningRefresh: () => void;
  isPriceSettingsModalOpen: boolean;
  setIsPriceSettingsModalOpen: (open: boolean) => void;
  openPriceSettingsModal: () => void;
  closePriceSettingsModal: () => void;
  priceSettingsRefreshNonce: number;
  triggerPriceSettingsRefresh: () => void;
  isSalesTaxRatesModalOpen: boolean;
  setIsSalesTaxRatesModalOpen: (open: boolean) => void;
  openSalesTaxRatesModal: () => void;
  closeSalesTaxRatesModal: () => void;
  salesTaxRatesRefreshNonce: number;
  triggerSalesTaxRatesRefresh: () => void;
  isSalesReturnModalOpen: boolean;
  setIsSalesReturnModalOpen: (open: boolean) => void;
  openSalesReturnModal: (invoiceNo?: string) => void;
  closeSalesReturnModal: () => void;
  selectedInvoiceNoForReturn: string | null;
  setSelectedInvoiceNoForReturn: (inv: string | null) => void;
  isHoldRecallModalOpen: boolean;
  setIsHoldRecallModalOpen: (open: boolean) => void;
  openHoldRecallModal: () => void;
  closeHoldRecallModal: () => void;
  recalledCartForPos: HeldCartRecord | null;
  setRecalledCartForPos: (cart: HeldCartRecord | null) => void;
  isDayClosingModalOpen: boolean;
  setIsDayClosingModalOpen: (open: boolean) => void;
  openDayClosingModal: () => void;
  closeDayClosingModal: () => void;
  isSalesRegisterModalOpen: boolean;
  setIsSalesRegisterModalOpen: (open: boolean) => void;
  openSalesRegisterModal: () => void;
  closeSalesRegisterModal: () => void;
  isSaleSummaryModalOpen: boolean;
  setIsSaleSummaryModalOpen: (open: boolean) => void;
  openSaleSummaryModal: () => void;
  closeSaleSummaryModal: () => void;
  isTopProductsModalOpen: boolean;
  setIsTopProductsModalOpen: (open: boolean) => void;
  openTopProductsModal: () => void;
  closeTopProductsModal: () => void;
  isGstTaxSummaryModalOpen: boolean;
  setIsGstTaxSummaryModalOpen: (open: boolean) => void;
  openGstTaxSummaryModal: () => void;
  closeGstTaxSummaryModal: () => void;
  isInventoryBalanceModalOpen: boolean;
  setIsInventoryBalanceModalOpen: (open: boolean) => void;
  openInventoryBalanceModal: () => void;
  closeInventoryBalanceModal: () => void;
  selectedProductIdForPos: number | null;
  setSelectedProductIdForPos: (id: number | null) => void;
  activeTerminalId: number | null;
  setActiveTerminalId: (id: number | null) => void;
  activeShift: 'MORNING' | 'EVENING';
  setActiveShift: (shift: 'MORNING' | 'EVENING') => void;
  setActiveBranchId: (branchId: number | null) => void;
  setActiveUser: (user: UserSummary | null) => void;
  loginUser: (
    user: UserSummary,
    branchId?: number | null,
    terminalId?: number | null,
    shift?: 'MORNING' | 'EVENING'
  ) => void;
  logoutUser: () => void;
  triggerRefresh: () => void;
  reloadContext: () => Promise<void>;
  refreshHeldCount: () => Promise<void>;
}

const DEFAULT_SETTINGS: BusinessSettings = {
  software_brand: 'Softifyx',
  business_name: 'M/S SEASTONE PVC PIPE INDUSTRY',
  logo_data_url: '',
  footer_text: 'Designed & Developed by Softifyx Technologies',
  ntn: '',
  strn: '',
  default_tax_rate: 18,
  default_opening_cash: 5000,
  receipt_footer: '',
  currency_symbol: 'Rs.',
};

const PosContext = createContext<PosContextValue | null>(null);

export function PosProvider({ children }: { children: React.ReactNode }) {
  const [rawBranches, setBranches] = useState<Branch[]>([]);
  const [rawTerminals, setTerminals] = useState<PosTerminal[]>([]);
  const [rawUsers, setUsers] = useState<UserSummary[]>([]);
  const [rawCompanies, setCompanies] = useState<CompanyTenant[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);
  const [activeBranchId, setActiveBranchIdState] = useState<number | null>(null);
  const [activeUser, setActiveUserState] = useState<UserSummary | null>(null);

  // Platform Super Admin Check
  const isSuperAdmin = React.useMemo(() => {
    if (!activeUser) return false;
    if (activeUser.company_code && activeUser.company_code !== 'SEASTONE') return false;
    return activeUser.role === 'SUPER_ADMIN' || activeUser.username.toLowerCase() === 'faisal';
  }, [activeUser]);

  // Active Company Code
  const userCompanyCode = React.useMemo(() => {
    return (activeUser?.company_code || 'SEASTONE').toUpperCase();
  }, [activeUser]);

  // Scoped Branches: Super Admin sees all, Company Admin sees only their own company branches
  const branches = React.useMemo(() => {
    if (isSuperAdmin) return rawBranches;
    return rawBranches.filter((b) => (b.company_code || 'SEASTONE').toUpperCase() === userCompanyCode);
  }, [isSuperAdmin, rawBranches, userCompanyCode]);

  // Scoped Terminals: Only terminals belonging to scoped branches
  const terminals = React.useMemo(() => {
    if (isSuperAdmin) return rawTerminals;
    const branchIds = new Set(branches.map((b) => b.id));
    return rawTerminals.filter((t) => branchIds.has(t.branch_id));
  }, [isSuperAdmin, rawTerminals, branches]);

  // Scoped Users: Only users belonging to the same company
  const users = React.useMemo(() => {
    if (isSuperAdmin) return rawUsers;
    return rawUsers.filter((u) => (u.company_code || 'SEASTONE').toUpperCase() === userCompanyCode);
  }, [isSuperAdmin, rawUsers, userCompanyCode]);

  // Scoped Companies: Only current company for non-super-admins
  const companies = React.useMemo(() => {
    if (isSuperAdmin) return rawCompanies;
    return rawCompanies.filter((c) => c.company_code.toUpperCase() === userCompanyCode);
  }, [isSuperAdmin, rawCompanies, userCompanyCode]);
  const [activeTerminalId, setActiveTerminalIdState] = useState<number | null>(1);
  const [activeShift, setActiveShiftState] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [heldCount, setHeldCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isBranchesCountersModalOpen, setIsBranchesCountersModalOpen] = useState(false);
  const [isUserLoginsModalOpen, setIsUserLoginsModalOpen] = useState(false);
  const [isUserRightsModalOpen, setIsUserRightsModalOpen] = useState(false);
  const [isPasswordsModalOpen, setIsPasswordsModalOpen] = useState(false);
  const [isSystemSettingsModalOpen, setIsSystemSettingsModalOpen] = useState(false);
  const [isClearTransactionsModalOpen, setIsClearTransactionsModalOpen] = useState(false);
  const [isBackupUtilityModalOpen, setIsBackupUtilityModalOpen] = useState(false);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [isPosModalOpen, setIsPosModalOpen] = useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [customerRefreshNonce, setCustomerRefreshNonce] = useState(0);
  const [isInventoryModalOpen, setIsInventoryModalOpen] = useState(false);
  const [selectedProductIdForPos, setSelectedProductIdForPos] = useState<number | null>(null);
  const [inventoryRefreshNonce, setInventoryRefreshNonce] = useState(0);
  const [isStockOpeningModalOpen, setIsStockOpeningModalOpen] = useState(false);
  const [stockOpeningRefreshNonce, setStockOpeningRefreshNonce] = useState(0);
  const [isPriceSettingsModalOpen, setIsPriceSettingsModalOpen] = useState(false);
  const [priceSettingsRefreshNonce, setPriceSettingsRefreshNonce] = useState(0);
  const [isSalesTaxRatesModalOpen, setIsSalesTaxRatesModalOpen] = useState(false);
  const [salesTaxRatesRefreshNonce, setSalesTaxRatesRefreshNonce] = useState(0);
  const [isSalesReturnModalOpen, setIsSalesReturnModalOpen] = useState(false);
  const [selectedInvoiceNoForReturn, setSelectedInvoiceNoForReturn] = useState<string | null>(null);
  const [isHoldRecallModalOpen, setIsHoldRecallModalOpen] = useState(false);
  const [recalledCartForPos, setRecalledCartForPos] = useState<HeldCartRecord | null>(null);
  const [isDayClosingModalOpen, setIsDayClosingModalOpen] = useState(false);
  const [isSalesRegisterModalOpen, setIsSalesRegisterModalOpen] = useState(false);
  const [isSaleSummaryModalOpen, setIsSaleSummaryModalOpen] = useState(false);
  const [isTopProductsModalOpen, setIsTopProductsModalOpen] = useState(false);
  const [isGstTaxSummaryModalOpen, setIsGstTaxSummaryModalOpen] = useState(false);
  const [isInventoryBalanceModalOpen, setIsInventoryBalanceModalOpen] = useState(false);

  const openPosSale = useCallback(() => setIsPosModalOpen(true), []);
  const closePosSale = useCallback(() => setIsPosModalOpen(false), []);
  const openCustomerModal = useCallback(() => setIsCustomerModalOpen(true), []);
  const closeCustomerModal = useCallback(() => setIsCustomerModalOpen(false), []);
  const triggerCustomerRefresh = useCallback(() => setCustomerRefreshNonce((n) => n + 1), []);
  const openInventoryModal = useCallback(() => setIsInventoryModalOpen(true), []);
  const closeInventoryModal = useCallback(() => setIsInventoryModalOpen(false), []);
  const triggerInventoryRefresh = useCallback(() => setInventoryRefreshNonce((n) => n + 1), []);
  const openStockOpeningModal = useCallback(() => setIsStockOpeningModalOpen(true), []);
  const closeStockOpeningModal = useCallback(() => setIsStockOpeningModalOpen(false), []);
  const triggerStockOpeningRefresh = useCallback(() => setStockOpeningRefreshNonce((n) => n + 1), []);
  const openPriceSettingsModal = useCallback(() => setIsPriceSettingsModalOpen(true), []);
  const closePriceSettingsModal = useCallback(() => setIsPriceSettingsModalOpen(false), []);
  const triggerPriceSettingsRefresh = useCallback(() => setPriceSettingsRefreshNonce((n) => n + 1), []);
  const openSalesTaxRatesModal = useCallback(() => setIsSalesTaxRatesModalOpen(true), []);
  const closeSalesTaxRatesModal = useCallback(() => setIsSalesTaxRatesModalOpen(false), []);
  const triggerSalesTaxRatesRefresh = useCallback(() => setSalesTaxRatesRefreshNonce((n) => n + 1), []);
  const openSalesReturnModal = useCallback((invoiceNo?: string) => {
    if (invoiceNo) {
      setSelectedInvoiceNoForReturn(invoiceNo);
    }
    setIsSalesReturnModalOpen(true);
  }, []);
  const closeSalesReturnModal = useCallback(() => {
    setIsSalesReturnModalOpen(false);
    setSelectedInvoiceNoForReturn(null);
  }, []);
  const openHoldRecallModal = useCallback(() => setIsHoldRecallModalOpen(true), []);
  const closeHoldRecallModal = useCallback(() => setIsHoldRecallModalOpen(false), []);
  const openDayClosingModal = useCallback(() => setIsDayClosingModalOpen(true), []);
  const closeDayClosingModal = useCallback(() => setIsDayClosingModalOpen(false), []);
  const openSalesRegisterModal = useCallback(() => setIsSalesRegisterModalOpen(true), []);
  const closeSalesRegisterModal = useCallback(() => setIsSalesRegisterModalOpen(false), []);
  const openSaleSummaryModal = useCallback(() => setIsSaleSummaryModalOpen(true), []);
  const closeSaleSummaryModal = useCallback(() => setIsSaleSummaryModalOpen(false), []);
  const openTopProductsModal = useCallback(() => setIsTopProductsModalOpen(true), []);
  const closeTopProductsModal = useCallback(() => setIsTopProductsModalOpen(false), []);
  const openGstTaxSummaryModal = useCallback(() => setIsGstTaxSummaryModalOpen(true), []);
  const closeGstTaxSummaryModal = useCallback(() => setIsGstTaxSummaryModalOpen(false), []);
  const openInventoryBalanceModal = useCallback(() => setIsInventoryBalanceModalOpen(true), []);
  const closeInventoryBalanceModal = useCallback(() => setIsInventoryBalanceModalOpen(false), []);
  const openCompanyModal = useCallback(() => setIsCompanyModalOpen(true), []);
  const closeCompanyModal = useCallback(() => setIsCompanyModalOpen(false), []);
  const openBranchesCountersModal = useCallback(() => setIsBranchesCountersModalOpen(true), []);
  const closeBranchesCountersModal = useCallback(() => setIsBranchesCountersModalOpen(false), []);
  const openUserLoginsModal = useCallback(() => setIsUserLoginsModalOpen(true), []);
  const closeUserLoginsModal = useCallback(() => setIsUserLoginsModalOpen(false), []);
  const openUserRightsModal = useCallback(() => setIsUserRightsModalOpen(true), []);
  const closeUserRightsModal = useCallback(() => setIsUserRightsModalOpen(false), []);
  const openPasswordsModal = useCallback(() => setIsPasswordsModalOpen(true), []);
  const closePasswordsModal = useCallback(() => setIsPasswordsModalOpen(false), []);
  const openSystemSettingsModal = useCallback(() => setIsSystemSettingsModalOpen(true), []);
  const closeSystemSettingsModal = useCallback(() => setIsSystemSettingsModalOpen(false), []);
  const openClearTransactionsModal = useCallback(() => setIsClearTransactionsModalOpen(true), []);
  const closeClearTransactionsModal = useCallback(() => setIsClearTransactionsModalOpen(false), []);
  const openBackupUtilityModal = useCallback(() => setIsBackupUtilityModalOpen(true), []);
  const closeBackupUtilityModal = useCallback(() => setIsBackupUtilityModalOpen(false), []);
  const openLogoModal = useCallback(() => setIsLogoModalOpen(true), []);
  const closeLogoModal = useCallback(() => setIsLogoModalOpen(false), []);

  const refreshHeldCount = useCallback(async () => {
    try {
      const res = await fetch('/api/hold');
      if (res.ok) {
        const data = (await res.json()) as { carts?: unknown[] };
        setHeldCount(data.carts?.length ?? 0);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  const reloadContext = useCallback(async () => {
    try {
      const [res, settRes] = await Promise.all([
        fetch('/api/context'),
        fetch('/api/settings'),
      ]);
      if (settRes.ok) {
        const sData = (await settRes.json()) as { companies?: CompanyTenant[] };
        if (sData.companies) setCompanies(sData.companies);
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        branches?: Branch[];
        terminals?: PosTerminal[];
        users?: UserSummary[];
        settings?: BusinessSettings;
      };
      if (!data.branches) return;

      setBranches(data.branches);
      setTerminals(data.terminals ?? []);
      setUsers(data.users ?? []);
      if (data.settings) setSettings(data.settings);

      setActiveUserState((prev) => {
        if (prev) {
          const refreshed = data.users?.find((u) => u.id === prev.id);
          if (refreshed) return refreshed;
          return prev;
        }
        const isLoggedOut =
          typeof window !== 'undefined'
            ? window.localStorage.getItem('pos_logged_out') === '1'
            : false;
        if (isLoggedOut) {
          return null;
        }
        const savedUserId =
          typeof window !== 'undefined' ? window.localStorage.getItem('pos_user_id') : null;
        if (savedUserId && data.users) {
          const found = data.users.find((u) => u.id === Number(savedUserId));
          if (found) return found;
        }
        return null;
      });

      setActiveBranchIdState((prev) => {
        if (prev !== null) return prev;
        const savedBranch =
          typeof window !== 'undefined' ? window.localStorage.getItem('pos_branch_id') : null;
        if (savedBranch && savedBranch !== 'ALL' && data.branches) {
          const id = Number(savedBranch);
          if (data.branches.some((b) => b.id === id)) return id;
        }
        return data.branches?.[0]?.id ?? null;
      });

      if (typeof window !== 'undefined') {
        const savedTerm = window.localStorage.getItem('pos_terminal_id');
        if (savedTerm) {
          setActiveTerminalIdState(Number(savedTerm));
        } else if (data.terminals && data.terminals.length > 0) {
          setActiveTerminalIdState(data.terminals[0].id);
        }
        const savedShift = window.localStorage.getItem('pos_shift');
        if (savedShift === 'MORNING' || savedShift === 'EVENING') {
          setActiveShiftState(savedShift);
        } else {
          setActiveShiftState(new Date().getHours() < 14 ? 'MORNING' : 'EVENING');
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadContext();
    void refreshHeldCount();
  }, [reloadContext, refreshHeldCount]);

  // Enforce company branch isolation on session active branch
  useEffect(() => {
    if (!isSuperAdmin && branches.length > 0) {
      if (activeBranchId === null || !branches.some((b) => b.id === activeBranchId)) {
        setActiveBranchIdState(branches[0].id);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('pos_branch_id', String(branches[0].id));
        }
      }
    }
  }, [isSuperAdmin, branches, activeBranchId]);

  const setActiveBranchId = useCallback((branchId: number | null) => {
    if (!isSuperAdmin) {
      if (branchId === null || !branches.some((b) => b.id === branchId)) {
        const fallback = branches[0]?.id ?? null;
        setActiveBranchIdState(fallback);
        if (typeof window !== 'undefined') {
          if (fallback !== null) window.localStorage.setItem('pos_branch_id', String(fallback));
          else window.localStorage.removeItem('pos_branch_id');
        }
        return;
      }
    }
    setActiveBranchIdState(branchId);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('pos_branch_id', branchId ? String(branchId) : 'ALL');
    }
  }, [isSuperAdmin, branches]);

  const setActiveTerminalId = useCallback((terminalId: number | null) => {
    setActiveTerminalIdState(terminalId);
    if (typeof window !== 'undefined') {
      if (terminalId !== null) {
        window.localStorage.setItem('pos_terminal_id', String(terminalId));
      } else {
        window.localStorage.removeItem('pos_terminal_id');
      }
    }
  }, []);

  const setActiveShift = useCallback((shift: 'MORNING' | 'EVENING') => {
    setActiveShiftState(shift);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('pos_shift', shift);
    }
  }, []);

  const setActiveUser = useCallback((user: UserSummary | null) => {
    setActiveUserState(user);
    if (typeof window !== 'undefined') {
      if (user) {
        window.localStorage.setItem('pos_user_id', String(user.id));
        window.localStorage.removeItem('pos_logged_out');
      } else {
        window.localStorage.removeItem('pos_user_id');
        window.localStorage.setItem('pos_logged_out', '1');
      }
    }
  }, []);

  const loginUser = useCallback(
    (
      user: UserSummary,
      branchId?: number | null,
      terminalId?: number | null,
      shift?: 'MORNING' | 'EVENING'
    ) => {
      setActiveUserState(user);
      if (branchId !== undefined && branchId !== null) {
        setActiveBranchIdState(branchId);
      }
      if (terminalId !== undefined && terminalId !== null) {
        setActiveTerminalIdState(terminalId);
      }
      if (shift !== undefined) {
        setActiveShiftState(shift);
      }
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('pos_user_id', String(user.id));
        window.localStorage.removeItem('pos_logged_out');
        if (branchId) window.localStorage.setItem('pos_branch_id', String(branchId));
        if (terminalId) window.localStorage.setItem('pos_terminal_id', String(terminalId));
        if (shift) window.localStorage.setItem('pos_shift', shift);
      }
    },
    []
  );

  const logoutUser = useCallback(() => {
    setActiveUserState(null);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('pos_user_id');
      window.localStorage.setItem('pos_logged_out', '1');
    }
    // Close all open modals so next session starts clean
    setIsPosModalOpen(false);
    setIsCustomerModalOpen(false);
    setIsInventoryModalOpen(false);
    setIsStockOpeningModalOpen(false);
    setIsPriceSettingsModalOpen(false);
    setIsSalesTaxRatesModalOpen(false);
    setIsSalesReturnModalOpen(false);
    setIsHoldRecallModalOpen(false);
    setIsDayClosingModalOpen(false);
    setIsSalesRegisterModalOpen(false);
    setIsSaleSummaryModalOpen(false);
    setIsTopProductsModalOpen(false);
    setIsGstTaxSummaryModalOpen(false);
    setIsInventoryBalanceModalOpen(false);
    setIsCompanyModalOpen(false);
    setIsBranchesCountersModalOpen(false);
    setIsUserLoginsModalOpen(false);
    setIsUserRightsModalOpen(false);
    setIsPasswordsModalOpen(false);
    setIsSystemSettingsModalOpen(false);
    setIsClearTransactionsModalOpen(false);
    setIsBackupUtilityModalOpen(false);
    setIsLogoModalOpen(false);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshNonce((n) => n + 1);
    void reloadContext();
    void refreshHeldCount();
  }, [reloadContext, refreshHeldCount]);

  return (
    <PosContext.Provider
      value={{
        branches,
        allBranches: rawBranches,
        terminals,
        allTerminals: rawTerminals,
        users,
        allUsers: rawUsers,
        companies,
        allCompanies: rawCompanies,
        isSuperAdmin,
        settings,
        activeBranchId,
        activeUser,
        heldCount,
        loading,
        refreshNonce,
        isPosModalOpen,
        setIsPosModalOpen,
        openPosSale,
        closePosSale,
        isCustomerModalOpen,
        setIsCustomerModalOpen,
        openCustomerModal,
        closeCustomerModal,
        selectedCustomerId,
        setSelectedCustomerId,
        customerRefreshNonce,
        triggerCustomerRefresh,
        isInventoryModalOpen,
        setIsInventoryModalOpen,
        openInventoryModal,
        closeInventoryModal,
        inventoryRefreshNonce,
        triggerInventoryRefresh,
        isStockOpeningModalOpen,
        setIsStockOpeningModalOpen,
        openStockOpeningModal,
        closeStockOpeningModal,
        stockOpeningRefreshNonce,
        triggerStockOpeningRefresh,
        isPriceSettingsModalOpen,
        setIsPriceSettingsModalOpen,
        openPriceSettingsModal,
        closePriceSettingsModal,
        priceSettingsRefreshNonce,
        triggerPriceSettingsRefresh,
        isSalesTaxRatesModalOpen,
        setIsSalesTaxRatesModalOpen,
        openSalesTaxRatesModal,
        closeSalesTaxRatesModal,
        salesTaxRatesRefreshNonce,
        triggerSalesTaxRatesRefresh,
        isSalesReturnModalOpen,
        setIsSalesReturnModalOpen,
        openSalesReturnModal,
        closeSalesReturnModal,
        selectedInvoiceNoForReturn,
        setSelectedInvoiceNoForReturn,
        isHoldRecallModalOpen,
        setIsHoldRecallModalOpen,
        openHoldRecallModal,
        closeHoldRecallModal,
        recalledCartForPos,
        setRecalledCartForPos,
        isDayClosingModalOpen,
        setIsDayClosingModalOpen,
        openDayClosingModal,
        closeDayClosingModal,
        isSalesRegisterModalOpen,
        setIsSalesRegisterModalOpen,
        openSalesRegisterModal,
        closeSalesRegisterModal,
        isSaleSummaryModalOpen,
        setIsSaleSummaryModalOpen,
        openSaleSummaryModal,
        closeSaleSummaryModal,
        isTopProductsModalOpen,
        setIsTopProductsModalOpen,
        openTopProductsModal,
        closeTopProductsModal,
        isGstTaxSummaryModalOpen,
        setIsGstTaxSummaryModalOpen,
        openGstTaxSummaryModal,
        closeGstTaxSummaryModal,
        isInventoryBalanceModalOpen,
        setIsInventoryBalanceModalOpen,
        openInventoryBalanceModal,
        closeInventoryBalanceModal,
        isCompanyModalOpen,
        setIsCompanyModalOpen,
        openCompanyModal,
        closeCompanyModal,
        isBranchesCountersModalOpen,
        setIsBranchesCountersModalOpen,
        openBranchesCountersModal,
        closeBranchesCountersModal,
        isUserLoginsModalOpen,
        setIsUserLoginsModalOpen,
        openUserLoginsModal,
        closeUserLoginsModal,
        isUserRightsModalOpen,
        setIsUserRightsModalOpen,
        openUserRightsModal,
        closeUserRightsModal,
        isPasswordsModalOpen,
        setIsPasswordsModalOpen,
        openPasswordsModal,
        closePasswordsModal,
        isSystemSettingsModalOpen,
        setIsSystemSettingsModalOpen,
        openSystemSettingsModal,
        closeSystemSettingsModal,
        isClearTransactionsModalOpen,
        setIsClearTransactionsModalOpen,
        openClearTransactionsModal,
        closeClearTransactionsModal,
        isBackupUtilityModalOpen,
        setIsBackupUtilityModalOpen,
        openBackupUtilityModal,
        closeBackupUtilityModal,
        isLogoModalOpen,
        setIsLogoModalOpen,
        openLogoModal,
        closeLogoModal,
        selectedProductIdForPos,
        setSelectedProductIdForPos,
        activeTerminalId,
        setActiveTerminalId,
        activeShift,
        setActiveShift,
        setActiveBranchId,
        setActiveUser,
        loginUser,
        logoutUser,
        triggerRefresh,
        reloadContext,
        refreshHeldCount,
      }}
    >
      {children}
    </PosContext.Provider>
  );
}

export function usePosContext() {
  const ctx = useContext(PosContext);
  if (!ctx) {
    throw new Error('usePosContext must be used inside PosProvider');
  }
  return ctx;
}

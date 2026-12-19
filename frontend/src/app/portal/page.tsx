'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  FileSpreadsheet,
  CalendarRange,
  Receipt,
  Megaphone,
  Settings,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  Plus,
  Trash2,
  Download,
  Printer,
  Upload,
  ShieldAlert,
  Building2,
  UserCheck,
  UserPlus,
  Globe,
  RefreshCw,
  Package,
  Users,
  Landmark,
  Award,
  ClipboardCheck,
  FileText,
  BarChart3,
  CalendarDays,
  Paperclip,
  Ban,
  ShieldCheck,
  Database,
  Store as StoreIcon,

  Calculator,
} from 'lucide-react';
import { apiFetch, apiUpload, can, clearToken, getToken, setToken } from '@/lib/api';
import { dennysYearOf } from '@/lib/dennysYear';
import NotificationBell from '@/components/NotificationBell';
import ApprovalsView from '@/components/ApprovalsView';
import PayablesView from '@/components/PayablesView';
import RecapInvoicesCard from '@/components/RecapInvoicesCard';
import RecapBudgetCard from '@/components/RecapBudgetCard';
import BudgetSettingsView from '@/components/BudgetSettingsView';
import ReportsView from '@/components/ReportsView';
import WorkforceView from '@/components/WorkforceView';
import AdminConsoleView from '@/components/AdminConsoleView';
import AttachmentsModal from '@/components/AttachmentsModal';
import { fmtDate, useReasonPrompt } from '@/components/ui';
import InventoryModuleView from '@/components/InventoryModuleView';
import PayrollModuleView from '@/components/PayrollModuleView';
import FinancialsModuleView from '@/components/FinancialsModuleView';
import PerformanceModuleView from '@/components/PerformanceModuleView';

type TabKey =
  | 'DASHBOARD'
  | 'APPROVALS'
  | 'PAYABLES'
  | 'WORKFORCE'
  | 'BUDGETS'
  | 'REPORTS'
  | 'RECAP'
  | 'INVENTORY'
  | 'PAYROLL'
  | 'FINANCIALS'
  | 'PERFORMANCE'
  | 'SUMMARY'
  | 'EXPENSES'
  | 'MEMOS'
  | 'ADMIN';

const ALL_TABS: TabKey[] = [
  'DASHBOARD',
  'APPROVALS',
  'RECAP',
  'INVENTORY',
  'PAYABLES',
  'PAYROLL',
  'WORKFORCE',
  'BUDGETS',
  'FINANCIALS',
  'PERFORMANCE',
  'SUMMARY',
  'REPORTS',
  'EXPENSES',
  'MEMOS',
  'ADMIN',
];

/**
 * Every module a Dashboard card can link to (DASHBOARD itself excluded — it's
 * the launcher, not a card on it). `show` is the security check and stays
 * hardcoded here, never admin-editable; the dashboard-cards admin screen can
 * only override `active` (hide/show) and `label` (display text) per key via
 * /master-data/dashboard-cards, merged in at render time.
 */
const MODULE_CATALOG: { key: TabKey; en: string; es: string; badge: string; icon: any; show: (user: any) => boolean }[] = [
  { key: 'APPROVALS', en: 'Approvals', es: 'Aprobaciones', badge: 'Queue', icon: ClipboardCheck, show: (u) => can(u, 'paidout.approve', 'expense.approve', 'invoice.review', 'invoice.post') },
  { key: 'RECAP', en: 'Weekly Recap Workbook', es: 'Reporte Semanal', badge: 'Phase 1', icon: FileSpreadsheet, show: () => true },
  { key: 'INVENTORY', en: 'Inventory & Food Cost', es: 'Inventario y Costo de Alimentos', badge: 'Phase 2', icon: Package, show: () => true },
  { key: 'PAYABLES', en: 'Accounts Payable', es: 'Cuentas por Pagar', badge: 'AP', icon: FileText, show: (u) => can(u, 'invoice.view') },
  { key: 'PAYROLL', en: 'Payroll, Tip Audit & HR', es: 'Nómina, Propinas y RRHH', badge: 'Phase 3', icon: Users, show: () => true },
  { key: 'BUDGETS', en: 'Labor & Food Cost Setting', es: 'Presupuesto de Mano de Obra y Alimentos', badge: 'Budget', icon: Calculator, show: (u) => can(u, 'budget.manage') },
  { key: 'WORKFORCE', en: 'Employees & Scheduling', es: 'Empleados y Horarios', badge: 'HR', icon: CalendarDays, show: (u) => can(u, 'employee.view', 'schedule.edit') },
  { key: 'FINANCIALS', en: 'DSR, 3PD, DFO & Entity P&L', es: 'Ventas DSR, 3PD, DFO y P&L', badge: 'Phase 4', icon: Landmark, show: () => true },
  { key: 'PERFORMANCE', en: 'Brand KPIs, Facilities & Growth', es: 'KPIs, Auditorías, Equipos y M&A', badge: 'Phase 5', icon: Award, show: () => true },
  { key: 'SUMMARY', en: '52-Week & Monthly View', es: 'Resumen 52 Semanas / Mes', badge: 'Phase 1', icon: CalendarRange, show: () => true },
  { key: 'REPORTS', en: 'Reports & Exports', es: 'Reportes y Exportación', badge: 'Reports', icon: BarChart3, show: (u) => can(u, 'report.view') },
  { key: 'EXPENSES', en: 'Expense Approvals', es: 'Solicitudes de Gastos', badge: 'Phase 1', icon: Receipt, show: () => true },
  { key: 'MEMOS', en: 'Staff Memos', es: 'Memorandos de Personal', badge: 'Phase 1', icon: Megaphone, show: () => true },
  { key: 'ADMIN', en: 'Stores, Users & Audit', es: 'Tiendas, Usuarios y Auditoría', badge: 'Admin', icon: Settings, show: () => true },
];

const PORTAL_YEAR = dennysYearOf();
// Header year choices: last year (history) through three years ahead (planning).
const YEAR_OPTIONS = [PORTAL_YEAR - 1, PORTAL_YEAR, PORTAL_YEAR + 1, PORTAL_YEAR + 2, PORTAL_YEAR + 3];

const QUICK_SWITCH_USERS = [
  { label: 'Owner (Shahzad)', email: 'owner@lonestarhospitality.com' },
  { label: 'Dir of Ops (Tariq)', email: 'dirops@lonestarhospitality.com' },
  { label: 'Accountant (Elena)', email: 'accountant@lonestarhospitality.com' },
  { label: 'Dual-Store GM (Carlos #7916/#8615)', email: 'gm.brenham@lonestarhospitality.com' },
  { label: 'GM+MUM (Angela #7631/#8594)', email: 'gm.collegestation@lonestarhospitality.com' },
  { label: 'GM Lake Charles (Renee #9318)', email: 'gm.lakecharles@lonestarhospitality.com' },
  { label: 'Shift Mgr (David #7916)', email: 'shift.brenham@lonestarhospitality.com' },
];

function fmtCurrency(val: number | undefined | null): string {
  const n = Number(val || 0);
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

function fmtPct(val: number | undefined | null): string {
  const n = Number(val || 0);
  return `${n.toFixed(2)}%`;
}

export default function PortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('DASHBOARD');
  const [lang, setLang] = useState<'EN' | 'ES'>('EN'); // NFR-U2: Spanish option for store screens
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [adminSection, setAdminSection] = useState<'USERS' | 'ROLES' | 'MASTER' | 'STORES' | 'CARDS'>('USERS');
  const [cardConfig, setCardConfig] = useState<any[]>([]);
  const [attachTarget, setAttachTarget] = useState<{ type: string; id: string; title: string; readOnly?: boolean } | null>(null);
  const [expenseCategories, setExpenseCategories] = useState<string[]>([
    'Supplies and Maintenance',
    'Equipment & Facilities',
    'Technology and POS',
    'Utilities & Occupancy',
    'Local Store Marketing',
  ]);
  const reasonPrompt = useReasonPrompt();

  // Master data
  const [stores, setStores] = useState<any[]>([]);
  const [entities, setEntities] = useState<any[]>([]);
  const [weeks, setWeeks] = useState<any[]>([]);
  const [paidOutNatures, setPaidOutNatures] = useState<any[]>([]);
  const [paidInNatures, setPaidInNatures] = useState<any[]>([]);

  // Selection state
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [selectedWeekId, setSelectedWeekId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(PORTAL_YEAR);

  // Tab 1: Portfolio Dashboard state
  const [dashboardData, setDashboardData] = useState<any>(null);

  // Tab 2: Weekly Recap state
  const [recap, setRecap] = useState<any>(null);
  const [recapInputs, setRecapInputs] = useState({
    netSale: '',
    laborSystem: '',
    mclaneTotal: '',
    mclaneFood: '',
    produce: '',
    notes: '',
  });
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenModal, setShowReopenModal] = useState(false);

  // Paid-Out Form
  const [poDate, setPoDate] = useState('');
  // Only entered/required when poDate falls on the week's closing day (see weekEndDayStr).
  const [poTimeOfDay, setPoTimeOfDay] = useState('');
  const [poAmount, setPoAmount] = useState('');
  const [poNatureId, setPoNatureId] = useState('');
  const [poDesc, setPoDesc] = useState('');
  const [poEmployee, setPoEmployee] = useState('');
  const [poReceipt, setPoReceipt] = useState('');
  // Receipt / small bill scanned for the paid out (attached to it after saving).
  const [poReceiptFile, setPoReceiptFile] = useState<File | null>(null);
  const [poScan, setPoScan] = useState<any>(null);
  const [poScanning, setPoScanning] = useState(false);
  const [poFilterType, setPoFilterType] = useState('ALL');

  // Legacy Paid-Out Import Modal 
  const [showLegacyModal, setShowLegacyModal] = useState(false);
  const [legacyText, setLegacyText] = useState(
    '2026-10-30 | 75.00 | Lawn care mowing | Frontage grass trim\n2026-10-31 | 120.00 | Advance pay | Advance for Maria G.\n2026-11-01 | 48.25 | HEB Food grocery | Lemons and sour cream',
  );

  // Paid-In Form
  const [piDate, setPiDate] = useState('');
  // Only entered/required when piDate falls on the week's closing day (see weekEndDayStr).
  const [piTimeOfDay, setPiTimeOfDay] = useState('');
  const [piAmount, setPiAmount] = useState('');
  const [piNatureId, setPiNatureId] = useState('');
  const [piDesc, setPiDesc] = useState('');
  const [piNotes, setPiNotes] = useState('');

  // Cash Deposit Form
  const [cdDate, setCdDate] = useState('');
  const [cdDue, setCdDue] = useState('');
  const [cdMade, setCdMade] = useState('');
  const [cdComment, setCdComment] = useState('');

  // Tab 3: 52-Week Summary & Monthly View
  const [summarySubView, setSummarySubView] = useState<'WEEKLY_52' | 'MONTHLY'>('WEEKLY_52');
  const [yearlySummary, setYearlySummary] = useState<any[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [monthlyData, setMonthlyData] = useState<any>(null);

  // Tab 4: Expenses 
  const [expenses, setExpenses] = useState<any[]>([]);
  const [expVendor, setExpVendor] = useState('');
  const [expCategory, setExpCategory] = useState('Supplies and Maintenance');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expInvoice, setExpInvoice] = useState('');
  const [expReceipt, setExpReceipt] = useState('');
  const [payModalExpId, setPayModalExpId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState('ACH Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [bookModalExpId, setBookModalExpId] = useState<string | null>(null);
  const [bookGlCode, setBookGlCode] = useState('6120 - Repairs & Maintenance');

  // Tab 5: Memos 
  const [memos, setMemos] = useState<any[]>([]);
  const [memoTitle, setMemoTitle] = useState('');
  const [memoBody, setMemoBody] = useState('');
  const [memoPriority, setMemoPriority] = useState('IMPORTANT');
  const [memoAllStores, setMemoAllStores] = useState(true);
  const [memoStoreIds, setMemoStoreIds] = useState<string[]>([]);
  const [ackNotes, setAckNotes] = useState<Record<string, string>>({});

  // Tab 6: Admin, Master Data, Signups, Audit Logs
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [signupRequests, setSignupRequests] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [assignUserId, setAssignUserId] = useState('');
  const [assignStoreId, setAssignStoreId] = useState('');
  const [assignRole, setAssignRole] = useState('GM');
  const [assignStartOn, setAssignStartOn] = useState('');
  const [assignEndOn, setAssignEndOn] = useState('');
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'GM', storeIds: [] as string[] });

  function showMessage(type: 'ok' | 'err', text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  }

  useEffect(() => {
    if (!getToken()) {
      router.push('/');
      return;
    }
    const fromUrl = new URLSearchParams(window.location.search).get('tab')?.toUpperCase() as TabKey | undefined;
    if (fromUrl && ALL_TABS.includes(fromUrl)) setActiveTab(fromUrl);
    const onPop = () => {
      const t = new URLSearchParams(window.location.search).get('tab')?.toUpperCase() as TabKey | undefined;
      setActiveTab(t && ALL_TABS.includes(t) ? t : 'DASHBOARD');
    };
    window.addEventListener('popstate', onPop);
    loadInitialBootstrap();
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function goToTab(tab: TabKey) {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') !== tab) {
      url.searchParams.set('tab', tab);
      window.history.pushState({}, '', url.toString());
    }
  }

  /** Follow a notification/deep link such as "/portal?tab=APPROVALS". */
  function navigateTo(link: string) {
    const url = new URL(link, window.location.origin);
    const t = url.searchParams.get('tab')?.toUpperCase() as TabKey | undefined;
    if (url.pathname.startsWith('/portal') && t && ALL_TABS.includes(t)) goToTab(t);
    else router.push(link);
  }

  /** Admin overrides (visible/hidden, relabeled) for the Dashboard's module cards — re-fetched after an admin saves a change so it takes effect without a reload. */
  function loadDashboardCards() {
    apiFetch('/master-data/dashboard-cards')
      .then((rows: any[]) => setCardConfig(rows || []))
      .catch(() => undefined);
  }

  async function loadInitialBootstrap() {
    try {
      const [me, storesList, entitiesList, weeksList, natures] = await Promise.all([
        apiFetch('/auth/me'),
        apiFetch('/master/stores'),
        apiFetch('/master/entities'),
        apiFetch(`/master/weeks?year=${PORTAL_YEAR}`),
        apiFetch('/master/natures'),
      ]);
      setUser(me);
      setStores(storesList);
      setEntities(entitiesList);
      setWeeks(weeksList);
      setPaidOutNatures(natures.paidOutNatures || []);
      setPaidInNatures(natures.paidInNatures || []);
      apiFetch('/master-data/expense-categories')
        .then((cats: any[]) => {
          if (cats.length) {
            setExpenseCategories(cats.map((c) => c.name));
            setExpCategory(cats[0].name);
          }
        })
        .catch(() => undefined);
      loadDashboardCards();

      if (natures.paidOutNatures?.length > 0) {
        setPoNatureId(natures.paidOutNatures[0].id);
      }
      if (natures.paidInNatures?.length > 0) {
        setPiNatureId(natures.paidInNatures[0].id);
      }

      const defaultStore = storesList[0]?.id || '';
      setSelectedStoreId(defaultStore);

      const nowMs = Date.now();
      const week45 =
        weeksList.find((w: any) => new Date(w.startsAt).getTime() <= nowMs && nowMs < new Date(w.endsAt).getTime()) ||
        weeksList.find((w: any) => w.weekNo === 45) ||
        weeksList[0];
      if (week45) {
        setSelectedWeekId(week45.id);
        const defaultDate = new Date(new Date(week45.startsAt).getTime() + 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        setPoDate(defaultDate);
        setPiDate(defaultDate);
        setCdDate(defaultDate);
      }
    } catch (err: any) {
      showMessage('err', err.message || 'Failed to load portal data');
    }
  }

  /** Header Year dropdown: load that year's Denny's weeks and pick the current week
   * (this year) or the same week number as the one selected now (other years). */
  async function changeYear(year: number) {
    const refWeekNo = weeks.find((w) => w.id === selectedWeekId)?.weekNo;
    try {
      const list = await apiFetch(`/master/weeks?year=${year}`);
      const nowMs = Date.now();
      const pick =
        (year === PORTAL_YEAR &&
          list.find((w: any) => new Date(w.startsAt).getTime() <= nowMs && nowMs < new Date(w.endsAt).getTime())) ||
        list.find((w: any) => w.weekNo === refWeekNo) ||
        list[0];
      setSelectedYear(year);
      setWeeks(list);
      if (pick) setSelectedWeekId(pick.id);
    } catch (err: any) {
      showMessage('err', err.message || 'Failed to load the weeks for that year');
    }
  }

  // Reload active tab data when store/week/tab changes
  useEffect(() => {
    if (!selectedWeekId || !user) return;
    if (activeTab === 'DASHBOARD') {
      loadDashboard(selectedWeekId);
    }
  }, [activeTab, selectedWeekId, user]);

  useEffect(() => {
    if (!selectedStoreId || !selectedWeekId || !user) return;
    if (activeTab === 'RECAP') {
      loadRecap(selectedStoreId, selectedWeekId);
    }
  }, [activeTab, selectedStoreId, selectedWeekId, user]);

  useEffect(() => {
    if (!selectedStoreId || !user) return;
    if (activeTab === 'SUMMARY') {
      if (summarySubView === 'WEEKLY_52') {
        loadYearlySummary(selectedStoreId);
      } else {
        loadMonthlyView(selectedStoreId, selectedMonth);
      }
    }
  }, [activeTab, selectedStoreId, summarySubView, selectedMonth, selectedYear, user]);

  useEffect(() => {
    if (!user) return;
    if (activeTab === 'EXPENSES') {
      loadExpenses();
    } else if (activeTab === 'MEMOS') {
      loadMemos();
    } else if (activeTab === 'ADMIN') {
      loadAdminData();
    }
  }, [activeTab, selectedStoreId, user]);

  async function quickSwitchUser(email: string) {
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password: 'Dennys2026!', mfaCode: '123456' }),
      });
      setToken(res.accessToken);
      localStorage.setItem('dennys_ops_user', JSON.stringify(res.user));
      await loadInitialBootstrap();
      showMessage('ok', `Switched active session to ${res.user.name} (${res.user.primaryRole})`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function loadDashboard(weekId: string) {
    try {
      const data = await apiFetch(`/recaps/dashboard?weekId=${weekId}`);
      setDashboardData(data);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function loadRecap(storeId: string, weekId: string) {
    try {
      const data = await apiFetch(`/recaps/store/${storeId}/week/${weekId}`);
      setRecap(data);
      setRecapInputs({
        netSale: data.netSale ? String(data.netSale) : '',
        laborSystem: data.laborSystem ? String(data.laborSystem) : '',
        mclaneTotal: data.mclaneTotal ? String(data.mclaneTotal) : '',
        mclaneFood: data.mclaneFood ? String(data.mclaneFood) : '',
        produce: data.produce ? String(data.produce) : '',
        notes: data.notes || '',
      });
      if (data.week?.startsAt) {
        const d = new Date(new Date(data.week.startsAt).getTime() + 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10);
        setPoDate(d);
        setPiDate(d);
        setCdDate(d);
      }
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleSaveRecapInputs(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await apiFetch(
        `/recaps/store/${selectedStoreId}/week/${selectedWeekId}/inputs`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            netSale: Number(recapInputs.netSale),
            laborSystem: Number(recapInputs.laborSystem),
            mclaneTotal: Number(recapInputs.mclaneTotal),
            mclaneFood: Number(recapInputs.mclaneFood),
            produce: Number(recapInputs.produce),
            notes: recapInputs.notes,
          }),
        },
      );
      setRecap(updated);
      showMessage('ok', 'Weekly Recap inputs saved and totals recalculated to the cent.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  /** Read a receipt photo / PDF and pre-fill the paid-out form. */
  async function handleScanReceipt(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showMessage('err', 'Receipts must be 10 MB or smaller.');
      return;
    }
    setPoReceiptFile(file);
    setPoReceipt(file.name);
    setPoScan(null);
    setPoScanning(true);
    try {
      const r = await apiUpload('/receipts/scan', file);
      setPoScan(r);
      if (r.total) setPoAmount(String(r.total));
      const week = weeks.find((w: any) => w.id === selectedWeekId);
      if (r.date && week) {
        const start = String(week.startsAt).slice(0, 10);
        const end = String(week.endsAt).slice(0, 10);
        if (r.date >= start && r.date <= end) setPoDate(r.date);
      }
      const parts = [r.merchant, r.items?.length ? r.items.slice(0, 3).map((i: any) => i.description).join(', ') : null]
        .filter(Boolean)
        .join(' - ');
      if (parts) setPoDesc(`${parts}${r.receiptNo ? ` (#${r.receiptNo})` : ''}`.slice(0, 180));
      if (r.suggestedNatureId) setPoNatureId(r.suggestedNatureId);
      showMessage(
        'ok',
        `Receipt read${r.source === 'OCR' ? ` (photo, ${r.ocrConfidence ?? '?'}% confidence)` : ''}. Check the details, then click Add.`,
      );
    } catch (err: any) {
      showMessage('err', `${err.message} The file will still be attached when you add the paid out.`);
    } finally {
      setPoScanning(false);
    }
  }

  async function handleAddPaidOut(e: React.FormEvent) {
    e.preventDefault();
    if (poDate === weekEndDayStr) {
      if (!poTimeOfDay) {
        showMessage('err', 'Enter the time of the paid out — the week closes at 7:00 AM that day.');
        return;
      }
      if (poTimeOfDay > WEEK_CLOSE_TIME) {
        showMessage('err', 'Paid out was done after 7:am so this paidout belongs to next week');
        return;
      }
    }
    const beforeIds = new Set((recap?.paidOuts || []).map((p: any) => p.id));
    try {
      const updated = await apiFetch(
        `/recaps/store/${selectedStoreId}/week/${selectedWeekId}/paid-outs`,
        {
          method: 'POST',
          body: JSON.stringify({
            date: poDate,
            timeOfDay: poDate === weekEndDayStr ? poTimeOfDay : undefined,
            amount: Number(poAmount),
            natureId: poNatureId,
            description: poDesc,
            employeeName: poEmployee || undefined,
            receiptFileName: poReceipt || undefined,
          }),
        },
      );
      setRecap(updated);
      const created = (updated.paidOuts || []).find((p: any) => !beforeIds.has(p.id));
      if (created && poReceiptFile) {
        try {
          await apiUpload(`/attachments/PAID_OUT/${created.id}`, poReceiptFile);
          await loadRecap(selectedStoreId, selectedWeekId);
        } catch (upErr: any) {
          showMessage('err', `Paid out saved, but the receipt could not be attached: ${upErr.message}`);
        }
      }
      setPoAmount('');
      setPoDesc('');
      setPoEmployee('');
      setPoReceipt('');
      setPoReceiptFile(null);
      setPoScan(null);
      setPoTimeOfDay('');
      showMessage(
        'ok',
        `Paid Out logged and routed through approval rules${created && poReceiptFile ? ' (receipt attached)' : ''}.`,
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleDecidePaidOut(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      const updated = await apiFetch(`/recaps/paid-outs/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setRecap(updated);
      showMessage('ok', `Paid-out marked as ${decision}.`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleDeletePaidOut(id: string) {
    try {
      const updated = await apiFetch(`/recaps/paid-outs/${id}`, { method: 'DELETE' });
      setRecap(updated);
      showMessage('ok', 'Paid-out entry removed.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleImportLegacyPaidOuts() {
    try {
      const lines = legacyText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const rows = lines.map((line) => {
        const [date, amount, rawReason, description] = line.split('|').map((s) => s?.trim() || '');
        return {
          date: date || poDate,
          amount: Number(amount || 0),
          rawReason: rawReason || 'Other',
          description: description || rawReason || 'Imported Legacy Entry',
          entryType: 'LEGACY_IMPORT',
        };
      });
      const res = await apiFetch(
        `/recaps/store/${selectedStoreId}/week/${selectedWeekId}/import-legacy-paid-outs`,
        {
          method: 'POST',
          body: JSON.stringify({ rows }),
        },
      );
      setRecap(res.recap);
      setShowLegacyModal(false);
      showMessage('ok', `Imported and mapped ${res.importedCount} legacy paid-out records.`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleAddPaidIn(e: React.FormEvent) {
    e.preventDefault();
    if (piDate === weekEndDayStr) {
      if (!piTimeOfDay) {
        showMessage('err', 'Enter the time of the paid in — the week closes at 7:00 AM that day.');
        return;
      }
      if (piTimeOfDay > WEEK_CLOSE_TIME) {
        showMessage('err', 'Paid in was done after 7:am so this paid in belongs to next week');
        return;
      }
    }
    try {
      const updated = await apiFetch(
        `/recaps/store/${selectedStoreId}/week/${selectedWeekId}/paid-ins`,
        {
          method: 'POST',
          body: JSON.stringify({
            date: piDate,
            timeOfDay: piDate === weekEndDayStr ? piTimeOfDay : undefined,
            amount: Number(piAmount),
            natureId: piNatureId,
            description: piDesc,
            notes: piNotes || undefined,
          }),
        },
      );
      setRecap(updated);
      setPiAmount('');
      setPiDesc('');
      setPiNotes('');
      setPiTimeOfDay('');
      showMessage('ok', 'Paid In logged and food cost credits updated.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleVoidPaidOut(id: string) {
    const reason = await reasonPrompt.ask('Void paid out');
    if (!reason) return;
    try {
      const updated = await apiFetch(`/recaps/paid-outs/${id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setRecap(updated);
      showMessage('ok', 'Paid out voided. It stays on record but no longer counts.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleVoidPaidIn(id: string) {
    const reason = await reasonPrompt.ask('Void paid in');
    if (!reason) return;
    try {
      const updated = await apiFetch(`/recaps/paid-ins/${id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setRecap(updated);
      showMessage('ok', 'Paid in voided.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleDeletePaidIn(id: string) {
    try {
      const updated = await apiFetch(`/recaps/paid-ins/${id}`, { method: 'DELETE' });
      setRecap(updated);
      showMessage('ok', 'Paid-in removed.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleAddCashDeposit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const updated = await apiFetch(
        `/recaps/store/${selectedStoreId}/week/${selectedWeekId}/deposits`,
        {
          method: 'POST',
          body: JSON.stringify({
            date: cdDate,
            depositDue: Number(cdDue),
            depositMade: Number(cdMade),
            comment: cdComment || undefined,
          }),
        },
      );
      setRecap(updated);
      setCdDue('');
      setCdMade('');
      setCdComment('');
      showMessage('ok', 'Daily cash deposit logged.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleDeleteDeposit(id: string) {
    try {
      const updated = await apiFetch(`/recaps/deposits/${id}`, { method: 'DELETE' });
      setRecap(updated);
      showMessage('ok', 'Deposit entry removed.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleStatusTransition(
    action: 'SUBMIT' | 'REVIEW' | 'LOCK' | 'REOPEN',
    reason?: string,
  ) {
    try {
      const updated = await apiFetch(
        `/recaps/store/${selectedStoreId}/week/${selectedWeekId}/status`,
        {
          method: 'POST',
          body: JSON.stringify({ action, reason }),
        },
      );
      setRecap(updated);
      setShowReopenModal(false);
      setReopenReason('');
      showMessage('ok', `Week status updated via ${action}.`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  // FR-1.17: Export current Weekly Recap to CSV/Excel layout
  function handleExportCsv() {
    if (!recap) return;
    const c = recap.computed;
    const lines = [
      ['Denny\'s Weekly Restaurant Report', recap.store?.name, recap.week?.label],
      ['Status', recap.status],
      [],
      ['Metric', 'Amount / %'],
      ['Net Sale', c.netSale],
      ['Weekly Labor $ (System)', c.laborSystem],
      ['Cash Paid Labor', c.cashPaidLabor],
      ['Total Labor $', c.totalLabor],
      ['Labor %', `${c.laborPct}%`],
      ['McLane Total Order', c.mclaneTotal],
      ['McLane Food', c.mclaneFood],
      ['McLane Non-Food', c.mclaneNonFood],
      ['Produce Order', c.produce],
      ['Cash Paid Out (Food)', c.cashPaidOutFood],
      ['Less McLane Paid In', c.lessMclanePaidIn],
      ['Total Weekly Food Cost', c.totalFoodCost],
      ['Food Cost %', `${c.foodPct}%`],
      ['Non-Food %', `${c.nonFoodPct}%`],
      ['Total Food + Non-Food %', `${c.totalFoodAndNonFoodPct}%`],
      ['Total Operating Cost', c.totalOperatingCost],
      ['Operating Cost % of Net Sale', `${c.operatingCostPct}%`],
      [],
      ['PAID OUTS LOG'],
      ['Date', 'Nature', 'Description', 'Employee', 'Amount', 'Approval Status'],
      ...(recap.paidOuts || []).map((p: any) => [
        p.date?.slice(0, 10),
        p.nature?.name,
        `"${(p.description || '').replace(/"/g, '""')}"`,
        p.employeeName || '',
        p.amount,
        p.approvalStatus,
      ]),
    ];
    const csv = lines.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Weekly_Restaurant_Report_${recap.store?.storeNo}_W${recap.week?.weekNo}.csv`;
    a.click();
  }

  async function loadYearlySummary(storeId: string) {
    try {
      const data = await apiFetch(`/recaps/store/${storeId}/summary?year=${selectedYear}`);
      setYearlySummary(data);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function loadMonthlyView(storeId: string, month: number) {
    try {
      const data = await apiFetch(`/recaps/store/${storeId}/monthly?year=${selectedYear}&month=${month}`);
      setMonthlyData(data);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function loadExpenses() {
    try {
      const data = await apiFetch('/expenses');
      setExpenses(data);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/expenses', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          vendor: expVendor,
          category: expCategory,
          description: expDesc,
          amount: Number(expAmount),
          invoiceNumber: expInvoice || undefined,
          receiptFileName: expReceipt || undefined,
        }),
      });
      setExpVendor('');
      setExpDesc('');
      setExpAmount('');
      setExpInvoice('');
      setExpReceipt('');
      await loadExpenses();
      showMessage('ok', 'Expense request submitted and routed for approval.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleDecideExpense(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      await apiFetch(`/expenses/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await loadExpenses();
      showMessage('ok', `Expense request ${decision}.`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handlePayExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!payModalExpId) return;
    try {
      await apiFetch(`/expenses/${payModalExpId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: payMethod, paymentRef: payRef }),
      });
      setPayModalExpId(null);
      setPayRef('');
      await loadExpenses();
      showMessage('ok', 'Payment recorded by Accountant (Status -> PAID).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleBookExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!bookModalExpId) return;
    try {
      await apiFetch(`/expenses/${bookModalExpId}/book`, {
        method: 'POST',
        body: JSON.stringify({ glCode: bookGlCode }),
      });
      setBookModalExpId(null);
      await loadExpenses();
      showMessage('ok', 'Expense booked to General Ledger (Status -> BOOKED).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function loadMemos() {
    try {
      const data = await apiFetch('/memos');
      setMemos(data);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateMemo(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/memos', {
        method: 'POST',
        body: JSON.stringify({
          title: memoTitle,
          body: memoBody,
          priority: memoPriority,
          targetAllStores: memoAllStores,
          storeIds: memoStoreIds,
        }),
      });
      setMemoTitle('');
      setMemoBody('');
      await loadMemos();
      showMessage('ok', 'Staff memo published to stores.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleAckMemo(memoId: string) {
    try {
      await apiFetch(`/memos/${memoId}/acknowledge`, {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId || undefined,
          ackNote: ackNotes[memoId] || 'Read, acknowledged, and posted for crew.',
        }),
      });
      await loadMemos();
      showMessage('ok', 'Memo acknowledgment recorded.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function loadAdminData() {
    try {
      const [usersList, signupsList, logsList] = await Promise.all([
        apiFetch('/auth/users'),
        apiFetch('/auth/signup-requests'),
        apiFetch('/master/audit-logs?limit=60'),
      ]);
      setAllUsers(usersList);
      setSignupRequests(signupsList);
      setAuditLogs(logsList);
      if (usersList.length > 0 && !assignUserId) setAssignUserId(usersList[0].id);
      if (stores.length > 0 && !assignStoreId) setAssignStoreId(stores[0].id);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleDecideSignup(reqItem: any, approve: boolean) {
    try {
      const targetStore = stores.find((s) => s.storeNo === reqItem.requestedStoreNo) || stores[0];
      await apiFetch(`/auth/signup-requests/${reqItem.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          approve,
          role: reqItem.requestedRole,
          storeIds: targetStore ? [targetStore.id] : [],
          homeStoreId: targetStore?.id,
        }),
      });
      await loadAdminData();
      showMessage('ok', approve ? 'Sign-up request approved and store assigned!' : 'Sign-up request rejected.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/auth/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newUser.name,
          email: newUser.email,
          password: newUser.password,
          role: newUser.role,
          storeIds: newUser.storeIds,
          homeStoreId: newUser.storeIds[0],
        }),
      });
      await loadAdminData();
      showMessage('ok', `User ${newUser.name} created.`);
      setNewUser({ name: '', email: '', password: '', role: 'GM', storeIds: [] });
      setShowCreateUser(false);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleAssignStoreRole(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/auth/store-assignments', {
        method: 'POST',
        body: JSON.stringify({
          userId: assignUserId,
          storeId: assignStoreId,
          role: assignRole,
          startOn: assignStartOn || undefined,
          endOn: assignEndOn || undefined,
        }),
      });
      await loadAdminData();
      showMessage('ok', 'Store role assignment saved (supports Dual-Store GM & MUM coverage).');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleSetDelegate(userId: string, delegateId: string) {
    try {
      await apiFetch(`/auth/users/${userId}/delegate`, {
        method: 'PATCH',
        body: JSON.stringify({ delegateId: delegateId || null }),
      });
      await loadAdminData();
      showMessage('ok', 'Out-of-office approval delegate updated.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  const selectedNatureObj = paidOutNatures.find((n) => n.id === poNatureId);
  const filteredPaidOuts = (recap?.paidOuts || []).filter((p: any) =>
    poFilterType === 'ALL' ? true : p.entryType === poFilterType,
  );

  // The Denny's week runs Thursday 7:00 AM to the next Thursday 7:00 AM, so the
  // closing calendar day (weekEndDay) is a "plus one" day shared with next week —
  // paid out/in entries dated that day need a time to tell which week they belong to.
  const selectedWeek = weeks.find((w: any) => w.id === selectedWeekId);
  const weekStartDayStr = selectedWeek ? String(selectedWeek.startsAt).slice(0, 10) : undefined;
  const weekEndDayStr = selectedWeek ? String(selectedWeek.endsAt).slice(0, 10) : undefined;
  const WEEK_CLOSE_TIME = '07:00';

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      {/* Top Portal Header */}
      <header className="no-print sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/')}
              className="w-9 h-9 rounded-lg bg-amber-400 text-red-700 font-black flex items-center justify-center text-base shadow"
              title="Back to LoneStarHospitality.com Public Site"
            >
              LH
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base">Denny&apos;s Operations Portal</span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 font-semibold">
                  Phases 1–5 Complete · SRS v1.1
                </span>
              </div>
              {user && (
                <div className="text-xs text-slate-400">
                  Signed in as <strong className="text-white">{user.name}</strong> ({user.email}) ·
                  Role: <strong className="text-amber-300">{user.primaryRole}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Store & Week Global Selectors + Role Switcher + EN/ES Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Role Switcher for Demo / Testing */}
            <select
              value={user?.email || ''}
              onChange={(e) => quickSwitchUser(e.target.value)}
              className="text-xs bg-slate-800 text-amber-300 border border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
              title="Switch Active Role to Test RBAC & Approval Limits"
            >
              {QUICK_SWITCH_USERS.map((u) => (
                <option key={u.email} value={u.email}>
                  Switch Role: {u.label}
                </option>
              ))}
            </select>

            {/* Store Selector */}
            <select
              value={selectedStoreId}
              onChange={(e) => setSelectedStoreId(e.target.value)}
              className="text-xs bg-slate-800 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.storeNo} - {s.city}, {s.state} ({s.entity?.adpCompanyCode})
                </option>
              ))}
            </select>

            {/* Year Selector — fills the week list with that year's Denny's weeks */}
            <select
              value={selectedYear}
              onChange={(e) => changeYear(Number(e.target.value))}
              className="text-xs bg-slate-800 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 font-semibold"
              title="Year"
              aria-label="Year"
            >
              {YEAR_OPTIONS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            {/* Denny's Week Selector */}
            <select
              value={selectedWeekId}
              onChange={(e) => setSelectedWeekId(e.target.value)}
              className="text-xs bg-slate-800 text-white border border-slate-700 rounded-lg px-2.5 py-1.5"
            >
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>

            {activeTab !== 'DASHBOARD' && (
              <button
                onClick={() => goToTab('DASHBOARD')}
                className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 flex items-center gap-1 font-semibold"
                title="Back to Dashboard"
              >
                <LayoutDashboard className="w-3.5 h-3.5" /> Dashboard
              </button>
            )}

            <NotificationBell onNavigate={navigateTo} />

            {/* NFR-U2: English / Spanish Toggle */}
            <button
              onClick={() => setLang(lang === 'EN' ? 'ES' : 'EN')}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1 font-semibold"
              title="Toggle English / Spanish (NFR-U2)"
            >
              <Globe className="w-3.5 h-3.5 text-amber-400" /> {lang}
            </button>

            <button
              onClick={() => {
                clearToken();
                router.push('/');
              }}
              className="text-xs px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 ${
              toast.type === 'ok'
                ? 'bg-emerald-900 text-white border-emerald-700'
                : 'bg-red-900 text-white border-red-700'
            }`}
          >
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main Content Container — the Dashboard tab's own card grid (below) is now the primary way to reach every other module; no more persistent sidebar. */}
      <main className="flex-1 min-w-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* ================================================================= */}
        {/* TAB 1: PORTFOLIO DASHBOARD                                        */}
        {/* ================================================================= */}
        {activeTab === 'DASHBOARD' && dashboardData && (
          <div className="space-y-6">
            {can(user, 'dashboardcards.manage') && (
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setAdminSection('CARDS');
                    goToTab('ADMIN');
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold flex items-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" /> Manage Cards
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {MODULE_CATALOG.filter((m) => m.show(user)).map((m) => {
                const cfg = cardConfig.find((c) => c.key === m.key);
                if (cfg?.active === false) return null;
                const Icon = m.icon;
                return (
                  <button
                    key={m.key}
                    onClick={() => goToTab(m.key)}
                    className="text-left bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-amber-300 transition flex items-start gap-3"
                  >
                    <Icon className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-sm text-slate-900">{cfg?.label || (lang === 'ES' ? m.es : m.en)}</div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-semibold">{m.badge}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Reminder Banner */}
            {dashboardData.portfolioTotals.openStoresCount > 0 && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <strong className="font-bold">
                      Weekly Submission Reminder:
                    </strong>{' '}
                    {dashboardData.portfolioTotals.openStoresCount} store(s) are still in{' '}
                    <span className="underline font-bold">DRAFT</span> status for{' '}
                    {dashboardData.week?.label}. Friday morning GM reminders and Monday Director of
                    Operations escalations are active.
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded bg-amber-200 text-amber-950 whitespace-nowrap">
                  {dashboardData.portfolioTotals.pendingApprovalsCount} Paid-Out Approval(s) Pending
                </span>
              </div>
            )}

            {/* Portfolio Rollup KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-semibold">Portfolio Net Sales</div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {fmtCurrency(dashboardData.portfolioTotals.netSale)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{dashboardData.week?.label}</div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-semibold">
                  Portfolio Total Labor (System + Cash)
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {fmtCurrency(dashboardData.portfolioTotals.totalLabor)}
                </div>
                <div className="text-xs font-bold text-slate-600 mt-1">
                  Labor %: {fmtPct(dashboardData.portfolioTotals.laborPct)}
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-semibold">
                  Portfolio Weekly Food Cost
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {fmtCurrency(dashboardData.portfolioTotals.totalFoodCost)}
                </div>
                <div className="text-xs font-bold text-slate-600 mt-1">
                  Food Cost %: {fmtPct(dashboardData.portfolioTotals.foodPct)}
                </div>
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="text-xs text-slate-500 font-semibold">
                  Total Operating Cost &amp; %
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {fmtCurrency(dashboardData.portfolioTotals.totalOperatingCost)}
                </div>
                <div className="text-xs font-bold text-slate-600 mt-1">
                  Op Cost %: {fmtPct(dashboardData.portfolioTotals.operatingCostPct)}
                </div>
              </div>
            </div>

            {/* Side-by-Side Store Comparison Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-base text-slate-900">
                    All Stores Side-by-Side Comparison 
                  </h2>
                  <p className="text-xs text-slate-500">
                    Flags automatically highlight stores exceeding Target Labor % or Target Food
                    Cost %
                  </p>
                </div>
                <button
                  onClick={() => loadDashboard(selectedWeekId)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Store / Entity</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Net Sale</th>
                      <th className="py-3 px-4 text-right">Total Labor $</th>
                      <th className="py-3 px-4 text-right">Labor % (Target)</th>
                      <th className="py-3 px-4 text-right">Food Cost $</th>
                      <th className="py-3 px-4 text-right">Food % (Target)</th>
                      <th className="py-3 px-4 text-right">Paid Outs</th>
                      <th className="py-3 px-4 text-right">Cash Over/(Short)</th>
                      <th className="py-3 px-4 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {dashboardData.stores.map((row: any) => {
                      const c = row.computed;
                      return (
                        <tr key={row.store.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900">
                              #{row.store.storeNo} - {row.store.city}, {row.store.state}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {row.store.entity?.legalName} (ADP: {row.store.entity?.adpCompanyCode})
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                row.status === 'LOCKED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : row.status === 'REVIEWED'
                                    ? 'bg-blue-100 text-blue-800'
                                    : row.status === 'SUBMITTED'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {row.status}
                            </span>
                            {row.pendingPaidOutApprovals > 0 && (
                              <div className="text-[10px] text-red-600 font-semibold mt-1">
                                {row.pendingPaidOutApprovals} pending approval
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold">
                            {fmtCurrency(c.netSale)}
                          </td>
                          <td className="py-3.5 px-4 text-right">{fmtCurrency(c.totalLabor)}</td>
                          <td className="py-3.5 px-4 text-right">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                row.flags.laborExceeded
                                  ? 'bg-red-100 text-red-700 border border-red-300'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {fmtPct(c.laborPct)}
                            </span>
                            <div className="text-[10px] text-slate-400">
                              Target: {row.store.targetLaborPct}%
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right">{fmtCurrency(c.totalFoodCost)}</td>
                          <td className="py-3.5 px-4 text-right">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                row.flags.foodExceeded
                                  ? 'bg-red-100 text-red-700 border border-red-300'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {fmtPct(c.foodPct)}
                            </span>
                            <div className="text-[10px] text-slate-400">
                              Target: {row.store.targetFoodPct}%
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right">{fmtCurrency(c.totalPaidOuts)}</td>
                          <td
                            className={`py-3.5 px-4 text-right font-bold ${
                              c.totalOverShort < 0 ? 'text-red-600' : 'text-slate-700'
                            }`}
                          >
                            {fmtCurrency(c.totalOverShort)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <button
                              onClick={() => {
                                setSelectedStoreId(row.store.id);
                                goToTab('RECAP');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs"
                            >
                              Open Recap
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: WEEKLY RECAP WORKBOOK (to, NFR-U1) */}
        {/* ================================================================= */}
        {activeTab === 'RECAP' && recap && (
          <div className="space-y-6">
            {/* Recap Header & Status Workflow Bar */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {recap.store?.name} ({recap.store?.entity?.legalName})
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      recap.status === 'LOCKED'
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : recap.status === 'REVIEWED'
                          ? 'bg-blue-100 text-blue-800 border border-blue-300'
                          : recap.status === 'SUBMITTED'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    Status: {recap.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Denny&apos;s Week: <strong>{recap.week?.label}</strong> · Period{' '}
                  {recap.week?.periodNo} · Month {recap.week?.month}
                  {recap.reopenReason && (
                    <span className="ml-2 text-amber-700 font-semibold">
                      (Reopened reason: {recap.reopenReason})
                    </span>
                  )}
                </p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                {recap.status !== 'LOCKED' && (
                  <button
                    onClick={() => handleStatusTransition('SUBMIT')}
                    className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-sm"
                  >
                    Submit Week (GM)
                  </button>
                )}
                {(user?.primaryRole === 'DIR_OPS' ||
                  user?.primaryRole === 'OWNER' ||
                  user?.primaryRole === 'MUM') &&
                  recap.status !== 'LOCKED' && (
                    <button
                      onClick={() => handleStatusTransition('REVIEW')}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-sm"
                    >
                      Mark Reviewed (DirOps)
                    </button>
                  )}
                {(user?.primaryRole === 'DIR_OPS' || user?.primaryRole === 'OWNER') &&
                  recap.status !== 'LOCKED' && (
                    <button
                      onClick={() => handleStatusTransition('LOCK')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-sm"
                    >
                      <Lock className="w-3.5 h-3.5" /> Lock Week
                    </button>
                  )}
                {(user?.primaryRole === 'DIR_OPS' || user?.primaryRole === 'OWNER') &&
                  recap.status === 'LOCKED' && (
                    <button
                      onClick={() => setShowReopenModal(true)}
                      className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1 shadow-sm"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Reopen Locked Week
                    </button>
                  )}

                <button
                  onClick={handleExportCsv}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1 border border-slate-300"
                >
                  <Download className="w-3.5 h-3.5" /> Excel / CSV
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1 border border-slate-300"
                >
                  <Printer className="w-3.5 h-3.5" /> Print / PDF
                </button>
              </div>
            </div>

            {/* Top Grid: Yellow-Cell Entry Inputs (NFR-U1) + Auto-Calculated Summary */}
            <div className="grid lg:grid-cols-12 gap-6">
              {/* Left: Editable Yellow-Cell Inputs (NFR-U1) */}
              <form
                onSubmit={handleSaveRecapInputs}
                className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
              >
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="font-bold text-sm text-slate-900">
                    {lang === 'ES'
                      ? 'Entradas Semanales (Celdas Amarillas)'
                      : 'Weekly Recap Inputs (Yellow Entry Cells)'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'ES'
                      ? 'Ingrese las ventas netas, mano de obra en sistema y facturas de McLane/Produce.'
                      : 'Enter weekly POS Net Sale, Xformity System Labor $, McLane Order, and Produce.'}
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ES' ? 'Venta Neta Semanal ($)' : 'Net Sale ($)'}
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-base text-slate-500">
                        $
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        disabled={recap.status === 'LOCKED'}
                        placeholder="0.00"
                        value={recapInputs.netSale}
                        onChange={(e) =>
                          setRecapInputs({ ...recapInputs, netSale: e.target.value })
                        }
                        className="w-full pl-7 pr-3.5 py-2.5 rounded-xl bg-amber-50 border-2 border-amber-300 focus:border-amber-500 font-bold text-base text-slate-900"
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">
                      Adjusted Net Sales from DSR for the Thursday 7am–Thursday 7am week.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ES'
                        ? 'Mano de Obra en Sistema ($)'
                        : 'Weekly Labor $ (In System)'}
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-base text-slate-500">
                        $
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        disabled={recap.status === 'LOCKED'}
                        placeholder="0.00"
                        value={recapInputs.laborSystem}
                        onChange={(e) =>
                          setRecapInputs({ ...recapInputs, laborSystem: e.target.value })
                        }
                        className="w-full pl-7 pr-3.5 py-2.5 rounded-xl bg-amber-50 border-2 border-amber-300 focus:border-amber-500 font-bold text-base text-slate-900"
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">
                      System payroll labor before adding Cash Paid Labor paid outs.
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        McLane Total Order ($)
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-bold text-sm text-slate-500">
                          $
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          disabled={recap.status === 'LOCKED'}
                          placeholder="0.00"
                          value={recapInputs.mclaneTotal}
                          onChange={(e) =>
                            setRecapInputs({ ...recapInputs, mclaneTotal: e.target.value })
                          }
                          className="w-full pl-6 pr-3 py-2.5 rounded-xl bg-amber-50 border-2 border-amber-300 focus:border-amber-500 font-bold text-sm text-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        McLane Food ($)
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-bold text-sm text-slate-500">
                          $
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          disabled={recap.status === 'LOCKED'}
                          placeholder="0.00"
                          value={recapInputs.mclaneFood}
                          onChange={(e) =>
                            setRecapInputs({ ...recapInputs, mclaneFood: e.target.value })
                          }
                          className="w-full pl-6 pr-3 py-2.5 rounded-xl bg-amber-50 border-2 border-amber-300 focus:border-amber-500 font-bold text-sm text-slate-900"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'ES' ? 'Orden de Produce ($)' : 'Produce Order ($)'}
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-base text-slate-500">
                        $
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        disabled={recap.status === 'LOCKED'}
                        placeholder="0.00"
                        value={recapInputs.produce}
                        onChange={(e) =>
                          setRecapInputs({ ...recapInputs, produce: e.target.value })
                        }
                        className="w-full pl-7 pr-3.5 py-2.5 rounded-xl bg-amber-50 border-2 border-amber-300 focus:border-amber-500 font-bold text-base text-slate-900"
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">
                      Brothers Produce &amp; local produce invoices for the week.
                    </span>
                  </div>
                </div>

                {recap.status !== 'LOCKED' && (
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow transition"
                  >
                    {lang === 'ES'
                      ? 'Guardar y Recalcular Semana'
                      : 'Save Inputs & Recalculate Recap'}
                  </button>
                )}
              </form>

              {/* Right: Automatic Calculation Sheet (Section 13.3) */}
              <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Automatic Weekly Recap Calculations 
                    </h3>
                    <p className="text-xs text-slate-500">
                      Weekly Food Cost = McLane Food + Produce + Cash Paid Out (Food) − McLane Paid
                      In
                    </p>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                    Exact to the Cent
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  {/* Labor Breakdown Box */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="font-bold text-slate-800 uppercase text-[11px] tracking-wider">
                      Labor Cost Breakdown
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">System Weekly Labor $:</span>
                      <span className="font-semibold">
                        {fmtCurrency(recap.computed.laborSystem)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">+ Cash Paid Labor (Paid Outs):</span>
                      <span className="font-semibold text-amber-700">
                        {fmtCurrency(recap.computed.cashPaidLabor)}
                      </span>
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-sm">
                      <span>Total Labor $:</span>
                      <span>{fmtCurrency(recap.computed.totalLabor)}</span>
                    </div>
                    <div className="flex justify-between font-bold">
                      <span>Labor % of Net Sale:</span>
                      <span
                        className={
                          recap.computed.laborPct > (recap.store?.targetLaborPct || 28)
                            ? 'text-red-600'
                            : 'text-emerald-700'
                        }
                      >
                        {fmtPct(recap.computed.laborPct)} (Target: {recap.store?.targetLaborPct}%)
                      </span>
                    </div>
                  </div>

                  {/* Food & Non-Food Breakdown Box */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="font-bold text-slate-800 uppercase text-[11px] tracking-wider">
                      Food &amp; Non-Food Cost Breakdown
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">McLane Food + Produce:</span>
                      <span className="font-semibold">
                        {fmtCurrency(recap.computed.mclaneFood + recap.computed.produce)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">+ Cash Paid Out (Food):</span>
                      <span className="font-semibold text-amber-700">
                        {fmtCurrency(recap.computed.cashPaidOutFood)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">− Less McLane Paid In:</span>
                      <span className="font-semibold text-emerald-700">
                        -{fmtCurrency(recap.computed.lessMclanePaidIn)}
                      </span>
                    </div>
                    <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-sm">
                      <span>Total Food Cost $:</span>
                      <span>{fmtCurrency(recap.computed.totalFoodCost)}</span>
                    </div>
                    <div className="flex justify-between font-bold">
                      <span>Food Cost %:</span>
                      <span
                        className={
                          recap.computed.foodPct > (recap.store?.targetFoodPct || 27)
                            ? 'text-red-600'
                            : 'text-emerald-700'
                        }
                      >
                        {fmtPct(recap.computed.foodPct)} (Target: {recap.store?.targetFoodPct}%)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Operating Summary Banner */}
                <div className="p-4 rounded-xl bg-slate-900 text-white grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <div className="text-slate-400">McLane Non-Food</div>
                    <div className="font-bold text-sm mt-0.5">
                      {fmtCurrency(recap.computed.mclaneNonFood)} (
                      {fmtPct(recap.computed.nonFoodPct)})
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Food + Non-Food %</div>
                    <div className="font-bold text-sm mt-0.5 text-amber-300">
                      {fmtPct(recap.computed.totalFoodAndNonFoodPct)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Total Operating Cost</div>
                    <div className="font-bold text-sm mt-0.5">
                      {fmtCurrency(recap.computed.totalOperatingCost)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Operating Cost %</div>
                    <div className="font-bold text-sm mt-0.5 text-emerald-400">
                      {fmtPct(recap.computed.operatingCostPct)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ============================================================= */}
            {/* PAID OUTS LOG & APPROVAL WORKFLOW */}
            {/* ============================================================= */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Paid Outs Log &amp; Approval Workflow 
                  </h3>
                  <p className="text-xs text-slate-500">
                    Limits: GM up to $100 · Director of Operations $100.01–$1,000 · Owner above
                    $1,000. Dates outside the selected week are rejected; the closing day needs a
                    time since the week ends at 7:00 AM.
                  </p>
                </div>
                <div className="no-print flex items-center gap-2">
                  <select
                    value={poFilterType}
                    onChange={(e) => setPoFilterType(e.target.value)}
                    className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    <option value="ALL">All Entry Types ({recap.paidOuts?.length || 0})</option>
                    <option value="MANUAL">Manual Portal Entries</option>
                    <option value="LEGACY_IMPORT">Legacy Imported </option>
                  </select>
                  {recap.status !== 'LOCKED' && (
                    <button
                      onClick={() => setShowLegacyModal(true)}
                      className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center gap-1"
                    >
                      <Upload className="w-3.5 h-3.5" /> Import Legacy Paid-Outs 
                    </button>
                  )}
                </div>
              </div>

              {/* Add Paid Out Form */}
              {recap.status !== 'LOCKED' && (
                <form
                  onSubmit={handleAddPaidOut}
                  className="no-print grid sm:grid-cols-6 gap-3 p-4 rounded-xl bg-amber-50/70 border border-amber-200"
                >
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Date (Inside Week)
                    </label>
                    <input
                      type="date"
                      required
                      min={weekStartDayStr}
                      max={weekEndDayStr}
                      value={poDate}
                      onChange={(e) => {
                        setPoDate(e.target.value);
                        if (e.target.value !== weekEndDayStr) setPoTimeOfDay('');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    />
                  </div>
                  {poDate === weekEndDayStr && (
                    <div>
                      <label className="block text-[11px] font-bold text-amber-700 mb-1">
                        Time of Paid Out (week closes 7:00 AM)
                      </label>
                      <input
                        type="time"
                        required
                        value={poTimeOfDay}
                        onChange={(e) => setPoTimeOfDay(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-400 bg-white text-xs"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Amount ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="e.g. 250.00"
                      value={poAmount}
                      onChange={(e) => setPoAmount(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Paid-Out Nature (12 Seeded)
                    </label>
                    <select
                      value={poNatureId}
                      onChange={(e) => setPoNatureId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    >
                      {paidOutNatures.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Description / Vendor
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Reason / item purchased"
                      value={poDesc}
                      onChange={(e) => setPoDesc(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Employee {selectedNatureObj?.requiresEmp ? '(Required *)' : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      required={!!selectedNatureObj?.requiresEmp}
                      placeholder="Employee name"
                      value={poEmployee}
                      onChange={(e) => setPoEmployee(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="flex-1 min-w-0">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Receipt / Bill (photo or PDF)
                      </label>
                      <label
                        className={`w-full px-2.5 py-1.5 rounded-lg border border-dashed border-amber-400 bg-white text-xs flex items-center gap-1.5 cursor-pointer hover:bg-amber-50 ${poScanning ? 'opacity-60' : ''}`}
                        title="Scan a receipt to fill in the amount, date and description"
                      >
                        <Upload className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">{poScanning ? 'Reading receipt...' : poReceipt || 'Scan receipt'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf,.pdf,.jpg,.jpeg,.png,.webp"
                          className="hidden"
                          disabled={poScanning}
                          onChange={(e) => {
                            handleScanReceipt(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1 shrink-0 h-[32px]"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  {poScan && (
                    <ScanSummary scan={poScan} week={weeks.find((w: any) => w.id === selectedWeekId)} fmt={fmtCurrency} />
                  )}
                </form>
              )}

              {/* Paid Outs Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Nature</th>
                      <th className="py-2.5 px-3">Description</th>
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3">Receipt</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3">Required Level</th>
                      <th className="py-2.5 px-3">Approval Status</th>
                      <th className="py-2.5 px-3 text-right no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredPaidOuts.map((po: any) => (
                      <tr key={po.id} className={`hover:bg-slate-50 ${po.voidedAt ? 'opacity-60' : ''}`}>
                        <td className="py-2.5 px-3 whitespace-nowrap">{fmtDate(po.date)}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {po.nature?.name}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={po.voidedAt ? 'line-through' : ''}>{po.description}</span>
                          {po.voidedAt && (
                            <div className="text-[10px] text-red-700 font-semibold">
                              VOID — {po.voidReason} ({po.voidedBy?.name})
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">{po.employeeName || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-500">
                          <button
                            onClick={() =>
                              setAttachTarget({
                                type: 'PAID_OUT',
                                id: po.id,
                                title: `Receipts — ${po.nature?.name} ${fmtCurrency(po.amount)}`,
                                readOnly: recap.status === 'LOCKED' || !!po.voidedAt,
                              })
                            }
                            className="no-print inline-flex items-center gap-1 hover:text-slate-900"
                            title="View or attach receipts"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                            {po.receiptFileName || 'Attach'}
                          </button>
                        </td>
                        <td className={`py-2.5 px-3 text-right font-bold ${po.voidedAt ? 'line-through' : ''}`}>
                          {fmtCurrency(po.amount)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {po.approvalRequiredLevel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                              po.approvalStatus === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : po.approvalStatus === 'REJECTED'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {po.approvalStatus}
                          </span>
                          {po.approvedBy && (
                            <div className="text-[10px] text-slate-400">
                              by {po.approvedBy.name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right no-print space-x-1 whitespace-nowrap">
                          {po.approvalStatus === 'PENDING' && !po.voidedAt && (
                            <>
                              <button
                                onClick={() => handleDecidePaidOut(po.id, 'APPROVED')}
                                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleDecidePaidOut(po.id, 'REJECTED')}
                                className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px]"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {recap.status !== 'LOCKED' && !po.voidedAt && (
                            <button
                              onClick={() => handleVoidPaidOut(po.id)}
                              className="p-1 text-slate-400 hover:text-red-600"
                              title="Void (keeps the record, removes it from totals)"
                            >
                              <Ban className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                          {recap.status !== 'LOCKED' && po.approvalStatus !== 'APPROVED' && !po.voidedAt && (
                            <button
                              onClick={() => handleDeletePaidOut(po.id)}
                              className="p-1 text-slate-400 hover:text-red-600"
                              title="Delete Paid Out"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Labor & food budget vs actual for this week */}
            <RecapBudgetCard storeId={selectedStoreId} weekId={selectedWeekId} refreshKey={recap?.updatedAt} />

            {/* Vendor invoices in this Denny's week (McLane / produce) */}
            <RecapInvoicesCard
              user={user}
              storeId={selectedStoreId}
              weekId={selectedWeekId}
              weeks={weeks}
              recapLocked={recap.status === 'LOCKED'}
              showMessage={showMessage}
              onChanged={() => loadRecap(selectedStoreId, selectedWeekId)}
              onOpenInvoice={(id) => {
                setOpenInvoiceId(id);
                goToTab('PAYABLES');
              }}
            />

            {/* ============================================================= */}
            {/* PAID INS LOG & DAILY CASH DEPOSITS LOG */}
            {/* ============================================================= */}
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Paid Ins Log */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Paid Ins Log (McLane Credits &amp; Other Paid Ins)
                  </h3>
                  <p className="text-xs text-slate-500">
                    McLane Paid In automatically reduces Weekly Food Cost.
                  </p>
                </div>

                {recap.status !== 'LOCKED' && (
                  <form
                    onSubmit={handleAddPaidIn}
                    className="no-print grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-amber-50/70 border border-amber-200"
                  >
                    <input
                      type="date"
                      required
                      min={weekStartDayStr}
                      max={weekEndDayStr}
                      value={piDate}
                      onChange={(e) => {
                        setPiDate(e.target.value);
                        if (e.target.value !== weekEndDayStr) setPiTimeOfDay('');
                      }}
                      className="px-2 py-1.5 rounded border border-amber-300 bg-white text-xs"
                    />
                    {piDate === weekEndDayStr && (
                      <input
                        type="time"
                        required
                        title="Time of paid in — the week closes 7:00 AM that day"
                        value={piTimeOfDay}
                        onChange={(e) => setPiTimeOfDay(e.target.value)}
                        className="px-2 py-1.5 rounded border border-amber-400 bg-white text-xs"
                      />
                    )}
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Amount ($)"
                      value={piAmount}
                      onChange={(e) => setPiAmount(e.target.value)}
                      className="px-2 py-1.5 rounded border border-amber-300 bg-white text-xs font-bold"
                    />
                    <select
                      value={piNatureId}
                      onChange={(e) => setPiNatureId(e.target.value)}
                      className="px-2 py-1.5 rounded border border-amber-300 bg-white text-xs"
                    >
                      {paidInNatures.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-1">
                      <input
                        type="text"
                        required
                        placeholder="Credit memo / note"
                        value={piDesc}
                        onChange={(e) => setPiDesc(e.target.value)}
                        className="w-full px-2 py-1.5 rounded border border-amber-300 bg-white text-xs"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 rounded bg-slate-900 text-white font-bold text-xs"
                      >
                        +
                      </button>
                    </div>
                  </form>
                )}

                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-2">Date</th>
                      <th className="py-2 px-2">Nature</th>
                      <th className="py-2 px-2">Description</th>
                      <th className="py-2 px-2 text-right">Amount</th>
                      <th className="py-2 px-2 no-print"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(recap.paidIns || []).map((pi: any) => (
                      <tr key={pi.id} className={pi.voidedAt ? 'opacity-60' : ''}>
                        <td className="py-2 px-2">{fmtDate(pi.date)}</td>
                        <td className="py-2 px-2 font-semibold">{pi.nature?.name}</td>
                        <td className="py-2 px-2">
                          <span className={pi.voidedAt ? 'line-through' : ''}>{pi.description}</span>
                          {pi.voidedAt && (
                            <div className="text-[10px] text-red-700 font-semibold">VOID — {pi.voidReason}</div>
                          )}
                        </td>
                        <td className={`py-2 px-2 text-right font-bold text-emerald-700 ${pi.voidedAt ? 'line-through' : ''}`}>
                          {fmtCurrency(pi.amount)}
                        </td>
                        <td className="py-2 px-2 text-right no-print whitespace-nowrap">
                          {recap.status !== 'LOCKED' && !pi.voidedAt && (
                            <button
                              onClick={() => handleVoidPaidIn(pi.id)}
                              className="text-slate-400 hover:text-red-600 mr-1"
                              title="Void"
                            >
                              <Ban className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                          {recap.status !== 'LOCKED' && !pi.voidedAt && (
                            <button
                              onClick={() => handleDeletePaidIn(pi.id)}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Daily Cash Deposits Log */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Daily Cash Deposit Log 
                  </h3>
                  <p className="text-xs text-slate-500">
                    Over/(Short) is auto-calculated. A comment is mandatory whenever short.
                  </p>
                </div>

                {recap.status !== 'LOCKED' && (
                  <form
                    onSubmit={handleAddCashDeposit}
                    className="no-print grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-amber-50/70 border border-amber-200"
                  >
                    <input
                      type="date"
                      required
                      value={cdDate}
                      onChange={(e) => setCdDate(e.target.value)}
                      className="px-2 py-1.5 rounded border border-amber-300 bg-white text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Deposit Due ($)"
                      value={cdDue}
                      onChange={(e) => setCdDue(e.target.value)}
                      className="px-2 py-1.5 rounded border border-amber-300 bg-white text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Deposit Made ($)"
                      value={cdMade}
                      onChange={(e) => setCdMade(e.target.value)}
                      className="px-2 py-1.5 rounded border border-amber-300 bg-white text-xs font-bold"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        placeholder="Comment (Req if short)"
                        value={cdComment}
                        onChange={(e) => setCdComment(e.target.value)}
                        className="w-full px-2 py-1.5 rounded border border-amber-300 bg-white text-xs"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 rounded bg-slate-900 text-white font-bold text-xs"
                      >
                        +
                      </button>
                    </div>
                  </form>
                )}

                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-2">Date</th>
                      <th className="py-2 px-2 text-right">Due</th>
                      <th className="py-2 px-2 text-right">Deposited</th>
                      <th className="py-2 px-2 text-right">Over/(Short)</th>
                      <th className="py-2 px-2">Comment</th>
                      <th className="py-2 px-2 no-print"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(recap.cashDeposits || []).map((cd: any) => (
                      <tr key={cd.id}>
                        <td className="py-2 px-2">{fmtDate(cd.date)}</td>
                        <td className="py-2 px-2 text-right">{fmtCurrency(cd.depositDue)}</td>
                        <td className="py-2 px-2 text-right">{fmtCurrency(cd.depositMade)}</td>
                        <td
                          className={`py-2 px-2 text-right font-bold ${
                            cd.overShort < 0 ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {fmtCurrency(cd.overShort)}
                        </td>
                        <td className="py-2 px-2 text-slate-600">{cd.comment || '—'}</td>
                        <td className="py-2 px-2 text-right no-print">
                          {recap.status !== 'LOCKED' && (
                            <button
                              onClick={() => handleDeleteDeposit(cd.id)}
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: 52-WEEK SUMMARY & MONTHLY VIEW */}
        {/* ================================================================= */}
        {activeTab === 'SUMMARY' && (
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Store Summary &amp; Monthly Ledger
                </h2>
                <p className="text-xs text-slate-500">
                  Switch between the 52-Week Store Summary and the Calendar Month Paid-Out / Paid-In
                  Ledger
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSummarySubView('WEEKLY_52')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold ${
                    summarySubView === 'WEEKLY_52'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  52-Week Summary 
                </button>
                <button
                  onClick={() => setSummarySubView('MONTHLY')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold ${
                    summarySubView === 'MONTHLY'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  Monthly View by Date 
                </button>
              </div>
            </div>

            {summarySubView === 'WEEKLY_52' ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto max-h-[600px]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="py-3 px-4">Denny&apos;s Week</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Net Sale</th>
                        <th className="py-3 px-4 text-right">Total Labor $</th>
                        <th className="py-3 px-4 text-right">Labor %</th>
                        <th className="py-3 px-4 text-right">Total Food Cost</th>
                        <th className="py-3 px-4 text-right">Food %</th>
                        <th className="py-3 px-4 text-right">Total Paid Outs</th>
                        <th className="py-3 px-4 text-right">Op Cost %</th>
                        <th className="py-3 px-4 text-center">Jump</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {yearlySummary.map((row: any) => (
                        <tr
                          key={row.week.id}
                          className={row.hasData ? 'bg-amber-50/30 hover:bg-amber-50' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-4 font-semibold">{row.week.label}</td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[11px]">
                              {row.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold">
                            {fmtCurrency(row.computed.netSale)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {fmtCurrency(row.computed.totalLabor)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {fmtPct(row.computed.laborPct)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {fmtCurrency(row.computed.totalFoodCost)}
                          </td>
                          <td className="py-2.5 px-4 text-right">{fmtPct(row.computed.foodPct)}</td>
                          <td className="py-2.5 px-4 text-right">
                            {fmtCurrency(row.computed.totalPaidOuts)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold">
                            {fmtPct(row.computed.operatingCostPct)}
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <button
                              onClick={() => {
                                setSelectedWeekId(row.week.id);
                                goToTab('RECAP');
                              }}
                              className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold text-[11px]"
                            >
                              Jump
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-bold text-slate-700">Calendar Month ({selectedYear}):</label>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(Number(e.target.value))}
                      className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white font-bold"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                        <option key={m} value={m}>
                          Month {m} / {selectedYear}
                        </option>
                      ))}
                    </select>
                  </div>
                  {monthlyData && (
                    <div className="flex gap-4 text-xs font-bold">
                      <span>
                        Monthly Paid Outs: {fmtCurrency(monthlyData.totals?.totalPaidOuts)}
                      </span>
                      <span className="text-emerald-700">
                        Monthly Paid Ins: {fmtCurrency(monthlyData.totals?.totalPaidIns)}
                      </span>
                    </div>
                  )}
                </div>

                {monthlyData && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(monthlyData.totals?.paidOutsByNature || {}).map(
                        ([natureName, total]: [string, any]) => (
                          <span
                            key={natureName}
                            className="text-xs px-3 py-1 rounded-full bg-slate-100 border border-slate-200 font-semibold"
                          >
                            {natureName}: <strong>{fmtCurrency(total)}</strong>
                          </span>
                        ),
                      )}
                    </div>

                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Denny&apos;s Week</th>
                          <th className="py-2.5 px-3">Nature</th>
                          <th className="py-2.5 px-3">Description</th>
                          <th className="py-2.5 px-3">Employee</th>
                          <th className="py-2.5 px-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {monthlyData.paidOuts.map((po: any) => (
                          <tr key={po.id}>
                            <td className="py-2 px-3">{fmtDate(po.date)}</td>
                            <td className="py-2 px-3">W{po.week?.weekNo}</td>
                            <td className="py-2 px-3 font-semibold">{po.nature?.name}</td>
                            <td className="py-2 px-3">{po.description}</td>
                            <td className="py-2 px-3">{po.employeeName || '—'}</td>
                            <td className="py-2 px-3 text-right font-bold">
                              {fmtCurrency(po.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: EXPENSE MANAGEMENT WORKFLOW */}
        {/* ================================================================= */}
        {activeTab === 'EXPENSES' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Expense &amp; Purchase Request Management
                </h2>
                <p className="text-xs text-slate-500">
                  Workflow: <strong>Submitted → Approved → Paid → Booked</strong>. Limits: GM up to
                  $100 · Dir of Ops up to $1,000 · Owner above $1,000. Self-approval is blocked and
                  routed to the next level up (Owner self-requests are logged as Owner-approved).
                </p>
              </div>

              <form
                onSubmit={handleCreateExpense}
                className="grid sm:grid-cols-6 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Vendor</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Hobart Service"
                    value={expVendor}
                    onChange={(e) => setExpVendor(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  >
                    {expenseCategories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Amount ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="e.g. 645.00"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs font-bold bg-amber-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Invoice #
                  </label>
                  <input
                    type="text"
                    placeholder="INV-10024"
                    value={expInvoice}
                    onChange={(e) => setExpInvoice(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Repair or item details"
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full py-1.5 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs h-[32px]"
                  >
                    Submit Expense
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">Store</th>
                      <th className="py-3 px-3">Vendor &amp; Category</th>
                      <th className="py-3 px-3">Description / Invoice</th>
                      <th className="py-3 px-3">Requester</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                      <th className="py-3 px-3">Required Level</th>
                      <th className="py-3 px-3">Status &amp; Payment</th>
                      <th className="py-3 px-3 text-right">Role Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {expenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-bold">#{exp.store?.storeNo}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{exp.vendor}</div>
                          <div className="text-[11px] text-slate-500">{exp.category}</div>
                          <button
                            onClick={() =>
                              setAttachTarget({
                                type: 'EXPENSE_REQUEST',
                                id: exp.id,
                                title: `Receipts — ${exp.vendor} ${fmtCurrency(exp.amount)}`,
                              })
                            }
                            className="no-print mt-1 text-[11px] text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                          >
                            <Paperclip className="w-3 h-3" /> {exp.receiptFileName || 'Attach receipt'}
                          </button>
                        </td>
                        <td className="py-3 px-3">
                          <div>{exp.description}</div>
                          {exp.invoiceNumber && (
                            <div className="text-[11px] text-slate-400">
                              Inv: {exp.invoiceNumber}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div>{exp.requester?.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {exp.requester?.primaryRole}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-sm">
                          {fmtCurrency(exp.amount)}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[11px]">
                            {exp.requiredLevel}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                              exp.status === 'BOOKED'
                                ? 'bg-purple-100 text-purple-800'
                                : exp.status === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : exp.status === 'APPROVED'
                                    ? 'bg-blue-100 text-blue-800'
                                    : exp.status === 'REJECTED'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {exp.status}
                          </span>
                          {exp.paymentRef && (
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              Paid: {exp.paymentMethod} ({exp.paymentRef})
                            </div>
                          )}
                          {exp.glCode && (
                            <div className="text-[10px] text-purple-700 font-semibold">
                              GL: {exp.glCode}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right space-x-1 whitespace-nowrap">
                          {exp.status === 'SUBMITTED' && (
                            <>
                              <button
                                onClick={() => handleDecideExpense(exp.id, 'APPROVED')}
                                className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px]"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleDecideExpense(exp.id, 'REJECTED')}
                                className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-bold text-[11px]"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {exp.status === 'APPROVED' &&
                            (user?.primaryRole === 'ACCOUNTANT' ||
                              user?.primaryRole === 'OWNER') && (
                              <button
                                onClick={() => setPayModalExpId(exp.id)}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]"
                              >
                                Record Payment (Accountant)
                              </button>
                            )}
                          {exp.status === 'PAID' &&
                            (user?.primaryRole === 'ACCOUNTANT' ||
                              user?.primaryRole === 'OWNER') && (
                              <button
                                onClick={() => setBookModalExpId(exp.id)}
                                className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px]"
                              >
                                Book to GL (Accountant)
                              </button>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: STAFF MEMOS & ACKNOWLEDGMENTS */}
        {/* ================================================================= */}
        {activeTab === 'MEMOS' && (
          <div className="space-y-6">
            {(user?.primaryRole === 'DIR_OPS' || user?.primaryRole === 'OWNER') && (
              <form
                onSubmit={handleCreateMemo}
                className="no-print bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
              >
                <h3 className="font-bold text-base text-slate-900">
                  Publish Official Staff Memo 
                </h3>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Memo Subject / Title
                    </label>
                    <input
                      type="text"
                      required
                      value={memoTitle}
                      onChange={(e) => setMemoTitle(e.target.value)}
                      placeholder="e.g. Updated Walk-In Cooler Temperature Log Policy"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
                    <select
                      value={memoPriority}
                      onChange={(e) => setMemoPriority(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="NORMAL">NORMAL</option>
                      <option value="IMPORTANT">IMPORTANT</option>
                      <option value="URGENT">URGENT</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Memo Body</label>
                  <textarea
                    rows={3}
                    required
                    value={memoBody}
                    onChange={(e) => setMemoBody(e.target.value)}
                    placeholder="Enter policy instructions for Store General Managers..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={memoAllStores}
                      onChange={(e) => setMemoAllStores(e.target.checked)}
                    />
                    Publish to All 5 Portfolio Stores
                  </label>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs"
                  >
                    Publish Signed Memo
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-4">
              {memos.map((m) => {
                const myAck = (m.acks || []).find((a: any) => a.userId === user?.id);
                return (
                  <div
                    key={m.id}
                    className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded mr-2 ${
                            m.priority === 'URGENT'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.priority}
                        </span>
                        <h3 className="inline font-bold text-base text-slate-900">{m.title}</h3>
                        <div className="text-xs text-slate-500 mt-1">
                          Signed by: <strong>{m.signedByName}</strong>, {m.signedByTitle} ·
                          Published {fmtDate(m.publishedAt)}
                        </div>
                      </div>
                      <button
                        onClick={() => window.print()}
                        className="no-print text-xs px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print PDF for BOH Posting
                      </button>
                    </div>

                    <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-100">
                      {m.body}
                    </pre>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                      <div className="text-xs text-slate-600">
                        <strong>Acknowledgments ({m.acks?.length || 0}):</strong>{' '}
                        {(m.acks || []).map((a: any) => (
                          <span
                            key={a.id}
                            className="inline-block ml-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px]"
                          >
                            ✓ {a.user?.name} ({fmtDate(a.readAt)})
                          </span>
                        ))}
                      </div>

                      {!myAck && (
                        <div className="no-print flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Optional note..."
                            value={ackNotes[m.id] || ''}
                            onChange={(e) =>
                              setAckNotes({ ...ackNotes, [m.id]: e.target.value })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                          />
                          <button
                            onClick={() => handleAckMemo(m.id)}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                          >
                            Acknowledge Reading
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 6: STORES MASTER, SIGN-UP APPROVALS, ROLES & AUDIT (+) */}
        {/* ================================================================= */}
        {activeTab === 'ADMIN' && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'USERS', label: 'Users, Sign-Ups & Audit Log', icon: UserCheck, show: true },
                { key: 'ROLES', label: 'Roles & Permissions', icon: ShieldCheck, show: can(user, 'role.manage', 'user.manage') },
                { key: 'MASTER', label: 'Master Data & Approval Limits', icon: Database, show: true },
                { key: 'STORES', label: 'Store Settings & Hours', icon: StoreIcon, show: true },
                { key: 'CARDS', label: 'Dashboard Cards', icon: LayoutDashboard, show: can(user, 'dashboardcards.manage') },
              ] as const
            )
              .filter((t) => t.show)
              .map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    onClick={() => setAdminSection(t.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                      adminSection === t.key
                        ? 'bg-slate-900 text-amber-400 border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
          </div>
        )}
        {activeTab === 'ADMIN' && adminSection !== 'USERS' && (
          <AdminConsoleView
            user={user}
            section={adminSection}
            stores={stores}
            entities={entities}
            showMessage={showMessage}
            onStoresChanged={async () => setStores(await apiFetch('/master/stores'))}
            moduleCatalog={MODULE_CATALOG}
            onCardsChanged={loadDashboardCards}
          />
        )}
        {activeTab === 'ADMIN' && adminSection === 'USERS' && (
          <div className="space-y-6">
            {/* Create User directly — no sign-up request needed */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-emerald-600" /> Create User
                </h3>
                <button
                  onClick={() => setShowCreateUser((v) => !v)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> {showCreateUser ? 'Cancel' : 'Create User'}
                </button>
              </div>
              {showCreateUser && (
                <form onSubmit={handleCreateUser} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Full Name</label>
                    <input
                      required
                      value={newUser.name}
                      onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Email</label>
                    <input
                      required
                      type="email"
                      value={newUser.email}
                      onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Initial Password</label>
                    <input
                      required
                      type="text"
                      minLength={8}
                      placeholder="At least 8 characters"
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Role</label>
                    <select
                      value={newUser.role}
                      onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                    >
                      <option value="OWNER">Owner</option>
                      <option value="DIR_OPS">Director of Operations</option>
                      <option value="ACCOUNTANT">Accountant</option>
                      <option value="GM">GM (General Manager)</option>
                      <option value="MUM">MUM (Multi-Unit Support)</option>
                      <option value="SHIFT_MGR">Shift Manager</option>
                      <option value="VIEWER">Viewer</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Store Access (first checked = home store)</label>
                    <div className="flex flex-wrap gap-2">
                      {stores.map((s) => {
                        const checked = newUser.storeIds.includes(s.id);
                        return (
                          <button
                            type="button"
                            key={s.id}
                            onClick={() =>
                              setNewUser({
                                ...newUser,
                                storeIds: checked ? newUser.storeIds.filter((id) => id !== s.id) : [...newUser.storeIds, s.id],
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${checked ? 'bg-slate-900 text-amber-400 border-slate-900' : 'bg-white text-slate-600 border-slate-300'}`}
                          >
                            #{s.storeNo} {s.city}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-end">
                    <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">
                      Create User
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Pending Sign-Up Requests */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-amber-500" /> Pending Account Sign-Up Requests

              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Email</th>
                      <th className="py-2.5 px-3">Requested Role</th>
                      <th className="py-2.5 px-3">Requested Store</th>
                      <th className="py-2.5 px-3">Notes</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Decision</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {signupRequests.map((sr) => (
                      <tr key={sr.id}>
                        <td className="py-2.5 px-3 font-bold">{sr.name}</td>
                        <td className="py-2.5 px-3">{sr.email}</td>
                        <td className="py-2.5 px-3">{sr.requestedRole}</td>
                        <td className="py-2.5 px-3">#{sr.requestedStoreNo || 'Any'}</td>
                        <td className="py-2.5 px-3 text-slate-500">{sr.notes || '—'}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[11px]">
                            {sr.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1">
                          {sr.status === 'PENDING' && (
                            <>
                              <button
                                onClick={() => handleDecideSignup(sr, true)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold text-[11px]"
                              >
                                Approve &amp; Assign Store
                              </button>
                              <button
                                onClick={() => handleDecideSignup(sr, false)}
                                className="px-2.5 py-1 rounded bg-red-600 text-white font-bold text-[11px]"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Store Master & Contact Single Source of Truth */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-red-600" /> Store &amp; Entity Master Directory
                (Single Source for Vendor Forms)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Store # / Denny&apos;s #</th>
                      <th className="py-2.5 px-3">Legal Entity &amp; ADP Code</th>
                      <th className="py-2.5 px-3">Store Phone &amp; Email</th>
                      <th className="py-2.5 px-3">Hiring Email </th>
                      <th className="py-2.5 px-3">GM &amp; Secondary Contact</th>
                      <th className="py-2.5 px-3">Targets (Labor / Food)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {stores.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-3 font-bold">
                          #{s.storeNo} (DFO #{s.dennysRestaurantNo})
                          <div className="text-[11px] text-slate-500 font-normal">
                            {s.city}, {s.state}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{s.entity?.legalName}</div>
                          <div className="text-[11px] text-slate-500">
                            ADP Co Code: <strong>{s.entity?.adpCompanyCode}</strong> · EIN ...
                            {s.entity?.einLast4}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div>{s.phone}</div>
                          <div className="text-[11px] text-slate-500">{s.email}</div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700">
                          {s.hiringEmail || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{s.gmName}</div>
                          <div className="text-[11px] text-slate-500">{s.secondaryContact}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          Labor: <strong>{s.targetLaborPct}%</strong> · Food:{' '}
                          <strong>{s.targetFoodPct}%</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dual-Store GM / MUM Assignment & Out-of-Office Delegation */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-base text-slate-900">
                Users, Multi-Store GM / MUM Coverage &amp; Out-of-Office Delegates
                
              </h3>

              <form
                onSubmit={handleAssignStoreRole}
                className="grid sm:grid-cols-6 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">User</label>
                  <select
                    value={assignUserId}
                    onChange={(e) => setAssignUserId(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  >
                    {allUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.primaryRole})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Store</label>
                  <select
                    value={assignStoreId}
                    onChange={(e) => setAssignStoreId(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        #{s.storeNo} - {s.city}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Store Role
                  </label>
                  <select
                    value={assignRole}
                    onChange={(e) => setAssignRole(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  >
                    <option value="GM">GM (General Manager)</option>
                    <option value="MUM">MUM (Multi-Unit Support)</option>
                    <option value="SHIFT_MGR">Shift Manager</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Start Date (MUM)
                  </label>
                  <input
                    type="date"
                    value={assignStartOn}
                    onChange={(e) => setAssignStartOn(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    End Date (MUM)
                  </label>
                  <input
                    type="date"
                    value={assignEndOn}
                    onChange={(e) => setAssignEndOn(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full py-1.5 px-3 rounded-lg bg-slate-900 text-white font-bold text-xs h-[32px]"
                  >
                    Assign Store
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">User</th>
                      <th className="py-2.5 px-3">Primary Role &amp; MFA</th>
                      <th className="py-2.5 px-3">Assigned Stores (GM / MUM)</th>
                      <th className="py-2.5 px-3">Out-of-Office Delegate </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {allUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 px-3">
                          <div className="font-bold">{u.name}</div>
                          <div className="text-[11px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[11px]">
                            {u.primaryRole}
                          </span>
                          {u.mfaEnabled && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              MFA Enforced
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {['OWNER', 'DIR_OPS', 'ACCOUNTANT'].includes(u.primaryRole) ? (
                            <span className="text-slate-500 font-semibold">
                              All 5 Portfolio Stores
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {(u.storeRoles || []).map((sr: any) => (
                                <span
                                  key={sr.id}
                                  className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]"
                                >
                                  #{sr.store?.storeNo} ({sr.role})
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={u.outOfOfficeDelegateId || ''}
                            onChange={(e) => handleSetDelegate(u.id, e.target.value)}
                            className="text-xs border border-slate-300 rounded px-2 py-1 bg-white"
                          >
                            <option value="">None (Active in Office)</option>
                            {allUsers
                              .filter((other) => other.id !== u.id)
                              .map((other) => (
                                <option key={other.id} value={other.id}>
                                  Delegate to: {other.name} ({other.primaryRole})
                                </option>
                              ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Immutable Audit Trail */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-slate-700" /> System Audit Trail
              </h3>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Timestamp</th>
                      <th className="py-2 px-3">Actor</th>
                      <th className="py-2 px-3">Role</th>
                      <th className="py-2 px-3">Object</th>
                      <th className="py-2 px-3">Action</th>
                      <th className="py-2 px-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-500">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 font-semibold">
                          {log.actor?.name || log.actorEmail || 'System'}
                        </td>
                        <td className="py-2 px-3">{log.actorRole || '—'}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{log.objectType}</td>
                        <td className="py-2 px-3 font-bold text-slate-800">{log.action}</td>
                        <td className="py-2 px-3 font-mono text-[10px] text-slate-500 max-w-md truncate">
                          {JSON.stringify(log.newValue || log.oldValue || {})}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
        {/* ================================================================= */}
        {/* PHASE 2: INVENTORY, MCLANE ORDER GUIDE & FOOD COST (2.18) */}
        {/* ================================================================= */}
        {activeTab === 'APPROVALS' && (
          <ApprovalsView
            user={user}
            stores={stores}
            showMessage={showMessage}
            onOpenInvoice={(id) => {
              setOpenInvoiceId(id);
              goToTab('PAYABLES');
            }}
            onOpenRecap={(storeId, weekId) => {
              setSelectedStoreId(storeId);
              setSelectedWeekId(weekId);
              goToTab('RECAP');
            }}
          />
        )}
        {activeTab === 'PAYABLES' && (
          <PayablesView
            user={user}
            stores={stores}
            selectedStoreId={selectedStoreId}
            showMessage={showMessage}
            openInvoiceId={openInvoiceId}
            onInvoiceOpened={() => setOpenInvoiceId(null)}
          />
        )}
        {activeTab === 'WORKFORCE' && (
          <WorkforceView
            user={user}
            stores={stores}
            selectedStoreId={selectedStoreId}
            selectedWeekId={selectedWeekId}
            showMessage={showMessage}
          />
        )}
        {activeTab === 'BUDGETS' && (
          <BudgetSettingsView stores={stores} weeks={weeks} selectedWeekId={selectedWeekId} showMessage={showMessage} />
        )}
        {activeTab === 'REPORTS' && (
          <ReportsView
            user={user}
            stores={stores}
            weeks={weeks}
            selectedStoreId={selectedStoreId}
            selectedWeekId={selectedWeekId}
            showMessage={showMessage}
          />
        )}
        {attachTarget && (
          <AttachmentsModal
            objectType={attachTarget.type}
            objectId={attachTarget.id}
            title={attachTarget.title}
            readOnly={attachTarget.readOnly}
            onClose={() => setAttachTarget(null)}
            onChanged={() => {
              if (attachTarget.type === 'PAID_OUT' && selectedStoreId && selectedWeekId) {
                loadRecap(selectedStoreId, selectedWeekId);
              } else if (attachTarget.type === 'EXPENSE_REQUEST') {
                loadExpenses();
              }
            }}
            showMessage={showMessage}
          />
        )}
        {reasonPrompt.node}
        {activeTab === 'INVENTORY' && (
          <InventoryModuleView
            user={user}
            stores={stores}
            selectedStoreId={selectedStoreId}
            selectedWeekId={selectedWeekId}
            showMessage={showMessage}
          />
        )}
        {/* ================================================================= */}
        {/* PHASE 3: PAYROLL, TIP CREDIT AUDIT & HR ONBOARDING (3.21) */}
        {/* ================================================================= */}
        {activeTab === 'PAYROLL' && (
          <PayrollModuleView
            user={user}
            stores={stores}
            selectedStoreId={selectedStoreId}
            selectedWeekId={selectedWeekId}
            showMessage={showMessage}
          />
        )}
        {/* ================================================================= */}
        {/* PHASE 4: DSR, 3PD PAYOUTS, DFO INVOICES & ENTITY P&L (4.20)*/}
        {/* ================================================================= */}
        {activeTab === 'FINANCIALS' && (
          <FinancialsModuleView
            user={user}
            stores={stores}
            entities={entities}
            selectedStoreId={selectedStoreId}
            selectedWeekId={selectedWeekId}
            showMessage={showMessage}
          />
        )}
        {/* ================================================================= */}
        {/* PHASE 5: BRAND KPIS, REVIEWS, AUDITS, FACILITIES & M&A (20)*/}
        {/* ================================================================= */}
        {activeTab === 'PERFORMANCE' && (
          <PerformanceModuleView
            user={user}
            stores={stores}
            selectedStoreId={selectedStoreId}
            selectedWeekId={selectedWeekId}
            showMessage={showMessage}
          />
        )}
      </main>

      {/* Reopen Locked Week Modal */}
      {showReopenModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              Reopen Locked Week (Audit Requirement)
            </h3>
            <p className="text-xs text-slate-600">
              Only the Director of Operations or Owner can reopen a locked week. Please enter the
              reason for the audit log:
            </p>
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Late produce credit memo received from Brothers Produce"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowReopenModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => handleStatusTransition('REOPEN', reopenReason)}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold"
              >
                Confirm Reopen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legacy Paid-Out Importer Modal */}
      {showLegacyModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              Import &amp; Map Legacy Paid-Out Workbook Rows 
            </h3>
            <p className="text-xs text-slate-600">
              Paste rows in format <code>YYYY-MM-DD | Amount | Free-Text Reason | Description</code>.
              The importer automatically maps free-text reasons (e.g. &ldquo;lawn care&rdquo;,
              &ldquo;advance&rdquo;, &ldquo;HEB food&rdquo;) to the 12 structured natures and sorts
              by date.
            </p>
            <textarea
              rows={5}
              value={legacyText}
              onChange={(e) => setLegacyText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowLegacyModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleImportLegacyPaidOuts}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold"
              >
                Map &amp; Import Rows
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Accountant Record Payment Modal */}
      {payModalExpId && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handlePayExpense}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-bold text-base text-slate-900">
              Record Expense Payment (Accountant)
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method</label>
              <input
                type="text"
                required
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Payment Reference / Check / ACH #
              </label>
              <input
                type="text"
                required
                placeholder="e.g. ACH-20261109-881"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayModalExpId(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
              >
                Mark as PAID
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Accountant Book Expense Modal */}
      {bookModalExpId && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleBookExpense}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-bold text-base text-slate-900">
              Book Expense to Entity General Ledger 
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Chart of Accounts GL Code
              </label>
              <input
                type="text"
                required
                value={bookGlCode}
                onChange={(e) => setBookGlCode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBookModalExpId(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-purple-600 text-white text-xs font-bold"
              >
                Mark as BOOKED
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/** What was read from a scanned receipt, shown under the paid-out form. */
function ScanSummary({ scan, week, fmt }: { scan: any; week: any; fmt: (n: number) => string }) {
  const start = week ? String(week.startsAt).slice(0, 10) : null;
  const end = week ? String(week.endsAt).slice(0, 10) : null;
  const outside = scan.date && start && end && (scan.date < start || scan.date > end);
  const warns: string[] = [
    ...(scan.warnings || []),
    ...(outside ? [`The receipt is dated ${fmtDate(scan.date)}, outside the selected week. Pick the right week or date.`] : []),
  ];
  return (
    <div className="sm:col-span-6 p-3 rounded-lg bg-white border border-amber-200 text-xs space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-slate-900">
          Read from {scan.source === 'OCR' ? 'photo' : 'PDF'}: {scan.merchant || 'unknown merchant'}
        </span>
        <span className="text-slate-500">
          {scan.date || 'no date'} · Total {scan.total !== null ? fmt(scan.total) : '-'}
          {scan.tax ? ` · Tax ${fmt(scan.tax)}` : ''}
          {scan.paymentMethod ? ` · ${scan.paymentMethod}` : ''}
          {scan.receiptNo ? ` · #${scan.receiptNo}` : ''}
        </span>
      </div>
      {scan.items?.length > 0 && (
        <div className="text-slate-600">
          {scan.items.map((i: any, idx: number) => (
            <span key={idx} className="inline-block mr-3">
              {i.description} <strong>{fmt(i.amount)}</strong>
            </span>
          ))}
        </div>
      )}
      {warns.length > 0 && (
        <ul className="list-disc pl-5 text-amber-800">
          {warns.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
      <div className="text-[11px] text-slate-400">The receipt file will be attached to the paid out when you click Add.</div>
    </div>
  );
}

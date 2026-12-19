'use client';

import React, { useEffect, useState } from 'react';
import {
  Package,
  ClipboardCheck,
  FileText,
  ShoppingCart,
  AlertTriangle,
  Plus,
  Printer,
  Download,
  Upload,
  ArrowLeftRight,
  Trash2,
  CheckCircle2,
  Lock,
  Unlock,
  SlidersHorizontal,
} from 'lucide-react';
import { apiFetch, can } from '@/lib/api';
import { Modal, Field, fmtDate, inputCls, btnGhost, btnPrimary, useReasonPrompt } from './ui';

function fmtCurrency(val: number | undefined | null): string {
  const n = Number(val || 0);
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

/** One count sheet per Excel workbook tab: which items appear on it (by homeArea)
 * and which other locations it offers a Box/Packet (or Case/Partial) column for. */
const SHEET_CONFIG: Record<string, { locations: string[]; boxLabel: string; packetLabel: string }> = {
  Freezer: { locations: ['Freezer', 'Cooler', 'Kitchen', 'Server Aisle'], boxLabel: 'Box', packetLabel: 'Packet' },
  Cooler: { locations: ['Cooler', 'Kitchen', 'Server Aisle'], boxLabel: 'Box', packetLabel: 'Packet' },
  'Dry Storage': { locations: ['Dry Storage', 'Cooler', 'Kitchen', 'Server Aisle'], boxLabel: 'Box', packetLabel: 'Packet' },
  Produce: { locations: ['Cooler', 'Kitchen', 'Server Aisle'], boxLabel: 'Case', packetLabel: 'Partial' },
};
const SHEET_NAMES = Object.keys(SHEET_CONFIG) as (keyof typeof SHEET_CONFIG)[];

/** What each sheet is labeled when shown to the user — same storage areas the data
 * model already uses, just matching the exact wording on the Excel workbook's tabs. */
const SHEET_DISPLAY_NAME: Record<string, string> = {
  Freezer: 'Freezer',
  Cooler: 'Walk-In Cooler',
  'Dry Storage': 'Dry Storage',
  Produce: 'Produce',
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface Props {
  user: any;
  stores: any[];
  selectedStoreId: string;
  selectedWeekId: string;
  showMessage: (type: 'ok' | 'err', text: string) => void;
}

export default function InventoryModuleView({
  user,
  stores,
  selectedStoreId,
  selectedWeekId,
  showMessage,
}: Props) {
  const [subTab, setSubTab] = useState<'COUNT' | 'GUIDE' | 'INVOICES' | 'ORDER' | 'WASTE'>('COUNT');
  const [month, setMonth] = useState<number>(new Date().getMonth() + 1);
  const [year] = useState<number>(new Date().getFullYear());
  const reasonPrompt = useReasonPrompt();
  const [showOverrides, setShowOverrides] = useState(false);
  const [ov, setOv] = useState({
    openingOverride: '',
    openingOverrideReason: '',
    netSalesOverride: '',
    netSalesOverrideReason: '',
    netFoodPurchasesOverride: '',
    netFoodPurchasesOverrideReason: '',
    netNonFoodPurchasesOverride: '',
    netNonFoodPurchasesOverrideReason: '',
  });
  // Data states
  const [items, setItems] = useState<any[]>([]);
  const [countData, setCountData] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [suggestedOrders, setSuggestedOrders] = useState<any[]>([]);
  const [confirmedOrders, setConfirmedOrders] = useState<Record<string, number>>({});
  const [wasteLogs, setWasteLogs] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);

  // Monthly Count entry state: which Excel-style sheet is open, and the pending
  // Box/Packet (or Case/Partial) edits for every item x location cell on that sheet.
  const [sheetView, setSheetView] = useState<'SUMMARY' | 'Freezer' | 'Cooler' | 'Dry Storage' | 'Produce'>('SUMMARY');
  const [sheetEdits, setSheetEdits] = useState<Record<string, { boxes: string; packets: string }>>({});

  // Count Header editable inputs
  const [monthlySalesInput, setMonthlySalesInput] = useState<string>('55000');
  const [preparedBy, setPreparedBy] = useState<string>('');
  const [cbFreezer, setCbFreezer] = useState<string>('');
  const [cbCooler, setCbCooler] = useState<string>('');
  const [cbDry, setCbDry] = useState<string>('');
  const [cbProduce, setCbProduce] = useState<string>('');

  // "Start Monthly Inventory" prompt — asks which month and who's taking inventory,
  // matching the Excel workbook's "fill in the store details" first step. Shown
  // automatically the first time a month's count has no Prepared By set yet.
  const [showStartPrompt, setShowStartPrompt] = useState(false);
  const [startMonth, setStartMonth] = useState<number>(new Date().getMonth() + 1);
  const [startPreparedBy, setStartPreparedBy] = useState<string>('');

  // Order Guide Import Modal
  const [showGuideImport, setShowGuideImport] = useState(false);
  const [guideText, setGuideText] = useState(
    '104821 | Buttermilk Biscuits Bake-in-Pan | CA-144EA | 55.25 | 8 | Freezer | FOOD | 5008 Bakery & Bread\n774120 | Hashbrown Shredded Potatoes | CA-6EA | 42.80 | 12 | Cooler | FOOD | 5015 Produce',
  );

  // Produce price edit state 
  const [editingProduceId, setEditingProduceId] = useState<string | null>(null);
  const [prodCasePrice, setProdCasePrice] = useState<string>('');
  const [prodPartialUnit, setProdPartialUnit] = useState<string>('');
  const [prodPartialPrice, setProdPartialPrice] = useState<string>('');

  // Invoice / Credit Memo Form 
  const [invVendor, setInvVendor] = useState('McLane Foodservice (DC 608 Lewisville)');
  const [invNo, setInvNo] = useState('');
  const [invPo, setInvPo] = useState('');
  const [invDate, setInvDate] = useState('2026-11-02');
  const [invType, setInvType] = useState<'INVOICE' | 'CREDIT'>('INVOICE');
  const [invReason, setInvReason] = useState('Damaged');
  const [invTotal, setInvTotal] = useState('');
  const [invFood, setInvFood] = useState('');
  const [invFile, setInvFile] = useState('');

  // Waste & Transfer Forms 
  const [wasteItemId, setWasteItemId] = useState('');
  const [wasteDate, setWasteDate] = useState('2026-11-03');
  const [wasteCases, setWasteCases] = useState('1');
  const [wasteReason, setWasteReason] = useState('Spoilage');
  const [wastePhoto, setWastePhoto] = useState('');
  const [wasteNotes, setWasteNotes] = useState('');

  const [tfToStoreId, setTfToStoreId] = useState('');
  const [tfItemId, setTfItemId] = useState('');
  const [tfDate, setTfDate] = useState('2026-11-03');
  const [tfCases, setTfCases] = useState('1');
  const [tfNotes, setTfNotes] = useState('');

  const isOfficeUser = ['OWNER', 'DIR_OPS', 'ACCOUNTANT'].includes(user?.primaryRole);

  useEffect(() => {
    if (!selectedStoreId) return;
    loadAllPhase2Data();
  }, [selectedStoreId, month]);

  // Opening a count sheet (or a fresh save) pre-fills every cell from what's already
  // saved, the same way reopening the Excel file shows your last counts.
  useEffect(() => {
    if (sheetView === 'SUMMARY' || !countData) return;
    const config = SHEET_CONFIG[sheetView];
    const sheetItems = items.filter((i) => i.active && i.homeArea === sheetView);
    const next: Record<string, { boxes: string; packets: string }> = {};
    for (const it of sheetItems) {
      for (const loc of config.locations) {
        const existing = (countData.lines || []).find(
          (l: any) => l.itemId === it.id && l.location === loc && !l.subLocation,
        );
        next[`${it.id}::${loc}`] = {
          boxes: existing ? String(existing.boxes) : '',
          packets: existing ? String(existing.packets) : '',
        };
      }
    }
    setSheetEdits(next);
  }, [sheetView, countData, items]);

  async function loadAllPhase2Data() {
    try {
      const [itemsList, countRes, invList, ordersList, wasteList, tfList] = await Promise.all([
        apiFetch('/inventory/items'),
        apiFetch(`/inventory/store/${selectedStoreId}/count?year=${year}&month=${month}`),
        apiFetch(`/inventory/store/${selectedStoreId}/invoices`),
        apiFetch(`/inventory/store/${selectedStoreId}/suggested-orders?year=${year}&month=${month}`),
        apiFetch(`/inventory/store/${selectedStoreId}/waste`),
        apiFetch(`/inventory/store/${selectedStoreId}/transfers`),
      ]);

      setItems(itemsList);
      setCountData(countRes);
      setInvoices(invList);
      setSuggestedOrders(ordersList);
      setWasteLogs(wasteList);
      setTransfers(tfList);

      if (itemsList.length > 0 && !wasteItemId) {
        setWasteItemId(itemsList[0].id);
        setTfItemId(itemsList[0].id);
      }

      const otherStore = stores.find((s) => s.id !== selectedStoreId);
      if (otherStore && !tfToStoreId) setTfToStoreId(otherStore.id);

      setMonthlySalesInput(String(countRes.monthlySales ?? 55000));
      setPreparedBy(countRes.preparedBy || '');
      setCbFreezer(countRes.countedByFreezer || '');
      setCbCooler(countRes.countedByCooler || '');
      setCbDry(countRes.countedByDry || '');
      setCbProduce(countRes.countedByProduce || '');
      if (!countRes.preparedBy) {
        setStartMonth(month);
        setStartPreparedBy('');
        setShowStartPrompt(true);
      }

      const confirmedMap: Record<string, number> = {};
      for (const o of ordersList) {
        confirmedMap[o.item.id] = o.confirmedOrderCases;
      }
      setConfirmedOrders(confirmedMap);
    } catch (err: any) {
      showMessage('err', err.message || 'Failed to load Phase 2 inventory data');
    }
  }

  /** Key sheetEdits by item + location, e.g. "itemId::Freezer". */
  function sheetKey(itemId: string, location: string) {
    return `${itemId}::${location}`;
  }

  /** Save every edited cell on the open count sheet in one request (whole sheet at once,
   * like filling in a physical Excel tab). Blank cells are left alone; 0/0 removes a line. */
  async function handleSaveSheet() {
    if (!countData || sheetView === 'SUMMARY') return;
    const config = SHEET_CONFIG[sheetView];
    const sheetItems = items.filter((i) => i.active && i.homeArea === sheetView);
    const lines: { itemId: string; location: string; subLocation: string; boxes: number; packets: number }[] = [];
    for (const it of sheetItems) {
      for (const loc of config.locations) {
        const q = sheetEdits[sheetKey(it.id, loc)];
        if (!q || (q.boxes === '' && q.packets === '')) continue;
        lines.push({
          itemId: it.id,
          location: loc,
          subLocation: '',
          boxes: Number(q.boxes || 0),
          packets: Number(q.packets || 0),
        });
      }
    }
    if (lines.length === 0) {
      showMessage('err', 'Enter at least one quantity before saving.');
      return;
    }
    try {
      const updated = await apiFetch(`/inventory/count/${countData.id}/lines/batch`, {
        method: 'PUT',
        body: JSON.stringify({ lines }),
      });
      setCountData(updated);
      showMessage('ok', `${SHEET_DISPLAY_NAME[sheetView]} sheet saved (${lines.length} line${lines.length === 1 ? '' : 's'}) and Food Cost % recalculated.`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleSaveCountHeader(status?: string) {
    if (!countData) return;
    try {
      const updated = await apiFetch(`/inventory/count/${countData.id}/header`, {
        method: 'PATCH',
        body: JSON.stringify({
          monthlySales: Number(monthlySalesInput),
          preparedBy,
          countedByFreezer: cbFreezer,
          countedByCooler: cbCooler,
          countedByDry: cbDry,
          countedByProduce: cbProduce,
          status,
        }),
      });
      setCountData(updated);
      showMessage(
        'ok',
        status === 'SUBMITTED'
          ? 'Monthly Inventory Count submitted and validated!'
          : 'Monthly Food Cost parameters updated.',
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  /** "Start Monthly Inventory" prompt: create/open the chosen month's count and
   * immediately record who's taking inventory, matching the Excel workbook's
   * "fill in the store details" first step before any counting begins. */
  async function handleStartCount() {
    const name = startPreparedBy.trim();
    if (!name) {
      showMessage('err', 'Enter who is taking inventory before starting.');
      return;
    }
    try {
      const created = await apiFetch(`/inventory/store/${selectedStoreId}/count?year=${year}&month=${startMonth}`);
      const updated = await apiFetch(`/inventory/count/${created.id}/header`, {
        method: 'PATCH',
        body: JSON.stringify({ preparedBy: name }),
      });
      setMonth(startMonth);
      setCountData(updated);
      setPreparedBy(name);
      setShowStartPrompt(false);
      showMessage('ok', `Started ${MONTH_NAMES[startMonth - 1]} ${year} inventory — prepared by ${name}.`);
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleSaveOverrides(clear = false) {
    if (!countData) return;
    try {
      const body = clear
        ? {
            openingOverride: null,
            netSalesOverride: null,
            netFoodPurchasesOverride: null,
            netNonFoodPurchasesOverride: null,
          }
        : {
            ...(ov.openingOverride !== ''
              ? { openingOverride: Number(ov.openingOverride), openingOverrideReason: ov.openingOverrideReason }
              : {}),
            ...(ov.netSalesOverride !== ''
              ? { netSalesOverride: Number(ov.netSalesOverride), netSalesOverrideReason: ov.netSalesOverrideReason }
              : {}),
            ...(ov.netFoodPurchasesOverride !== ''
              ? {
                  netFoodPurchasesOverride: Number(ov.netFoodPurchasesOverride),
                  netFoodPurchasesOverrideReason: ov.netFoodPurchasesOverrideReason,
                }
              : {}),
            ...(ov.netNonFoodPurchasesOverride !== ''
              ? {
                  netNonFoodPurchasesOverride: Number(ov.netNonFoodPurchasesOverride),
                  netNonFoodPurchasesOverrideReason: ov.netNonFoodPurchasesOverrideReason,
                }
              : {}),
          };
      const updated = await apiFetch(`/inventory/count/${countData.id}/overrides`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setCountData(updated);
      setShowOverrides(false);
      showMessage('ok', clear ? 'Overrides cleared.' : 'Override saved and food cost recalculated.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCloseMonth() {
    if (!countData) return;
    try {
      setCountData(await apiFetch(`/inventory/count/${countData.id}/close`, { method: 'POST' }));
      showMessage('ok', 'Month closed. Counts are now locked.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleReopenMonth() {
    if (!countData) return;
    const reason = await reasonPrompt.ask(`Reopen ${countData.month}/${countData.year} inventory`);
    if (!reason) return;
    try {
      setCountData(
        await apiFetch(`/inventory/count/${countData.id}/reopen`, { method: 'POST', body: JSON.stringify({ reason }) }),
      );
      showMessage('ok', 'Month reopened for corrections.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }


  async function handleImportGuide() {
    try {
      const rows = guideText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [
            vendorItemNo,
            description,
            uom,
            casePrice,
            buildToQty,
            homeArea,
            category,
            glCode,
          ] = line.split('|').map((s) => s?.trim() || '');
          return {
            vendorItemNo,
            description,
            uom: uom || 'CA-6EA',
            casePrice: Number(casePrice || 0),
            buildToQty: Number(buildToQty || 4),
            homeArea: homeArea || 'Freezer',
            category: category || 'FOOD',
            glCode: glCode || '5001 Food COGS',
          };
        });

      const res = await apiFetch('/inventory/items/import-guide', {
        method: 'POST',
        body: JSON.stringify({
          sourceGuideDate: new Date().toISOString().slice(0, 10),
          rows,
        }),
      });
      setItems(res.items);
      setShowGuideImport(false);
      showMessage(
        'ok',
        `McLane Order Guide imported: ${res.newCount} new, ${res.priceChangedCount} price change(s) flagged.`,
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleSaveProducePrice(itemId: string) {
    try {
      await apiFetch(`/inventory/items/${itemId}/produce-price`, {
        method: 'PATCH',
        body: JSON.stringify({
          casePrice: Number(prodCasePrice),
          partialUnit: prodPartialUnit,
          partialPrice: Number(prodPartialPrice),
        }),
      });
      setEditingProduceId(null);
      await loadAllPhase2Data();
      showMessage('ok', 'Produce case & partial prices updated by Office.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/inventory/invoices', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          weekId: selectedWeekId,
          vendorName: invVendor,
          invoiceNo: invNo,
          poNumber: invPo || undefined,
          date: invDate,
          type: invType,
          reasonCode: invType === 'CREDIT' ? invReason : undefined,
          total: Number(invTotal),
          foodAmount: Number(invFood),
          fileName: invFile || undefined,
        }),
      });
      setInvNo('');
      setInvPo('');
      setInvTotal('');
      setInvFood('');
      setInvFile('');
      await loadAllPhase2Data();
      showMessage(
        'ok',
        `${invType} recorded and synced into Weekly Recap automatically (to).`,
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  function handleExportOrderGuideCsv() {
    const lines = [
      [
        'McLane Item #',
        'Description',
        'UOM',
        'Pack Qty',
        'Case Price',
        'Build-To Cases',
        'On-Hand Cases',
        'Suggested Cases',
        'Confirmed Order Cases',
        'Est. Extended Cost',
      ],
      ...suggestedOrders.map((o) => {
        const conf = confirmedOrders[o.item.id] ?? o.suggestedOrderCases;
        return [
          o.item.vendorItemNo,
          `"${o.item.description}"`,
          o.item.uom,
          o.item.packQty,
          o.item.casePrice,
          o.buildToQty,
          o.onHandCases,
          o.suggestedOrderCases,
          conf,
          (conf * o.item.casePrice).toFixed(2),
        ];
      }),
    ];
    const csv = lines.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `McLane_Order_Confirmation_${selectedStoreId}.csv`;
    a.click();
  }

  async function handleAddWaste(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/inventory/waste', {
        method: 'POST',
        body: JSON.stringify({
          storeId: selectedStoreId,
          itemId: wasteItemId,
          date: wasteDate,
          qtyCases: Number(wasteCases),
          reason: wasteReason,
          photoFileName: wastePhoto || undefined,
          notes: wasteNotes || undefined,
        }),
      });
      setWasteNotes('');
      setWastePhoto('');
      await loadAllPhase2Data();
      showMessage('ok', 'Waste/Spoilage logged for insurance & food cost tracking.');
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  async function handleAddTransfer(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/inventory/transfers', {
        method: 'POST',
        body: JSON.stringify({
          fromStoreId: selectedStoreId,
          toStoreId: tfToStoreId,
          weekId: selectedWeekId,
          itemId: tfItemId,
          date: tfDate,
          qtyCases: Number(tfCases),
          notes: tfNotes || undefined,
        }),
      });
      setTfNotes('');
      await loadAllPhase2Data();
      showMessage(
        'ok',
        'Inter-store product transfer recorded as Paid In on sender & Paid Out on receiver.',
      );
    } catch (err: any) {
      showMessage('err', err.message);
    }
  }

  // Catalog size per segment, matching the Excel Summary's "Segment / # of Items" rows.
  const itemCountBySegment: Record<string, number> = {};
  for (const seg of SHEET_NAMES) {
    itemCountBySegment[seg] = items.filter((i) => i.active && i.homeArea === seg).length;
  }
  const totalItemCount = SHEET_NAMES.reduce((sum, seg) => sum + itemCountBySegment[seg], 0);

  function sumBy<T>(rows: T[], pick: (r: T) => number): number {
    return Math.round(rows.reduce((s, r) => s + pick(r), 0) * 100) / 100;
  }
  const mclaneInvoices = countData?.mclaneInvoices || [];
  const produceInvoices = countData?.produceInvoices || [];
  const foodPaidOutsDetail = countData?.foodPaidOutsDetail || [];
  const foodPaidInsDetail = countData?.foodPaidInsDetail || [];
  const mclaneFoodOrdered = sumBy(mclaneInvoices.filter((i: any) => i.type === 'INVOICE'), (i: any) => i.foodAmount);
  const mclaneFoodCredits = sumBy(mclaneInvoices.filter((i: any) => i.type === 'CREDIT'), (i: any) => i.foodAmount);
  const produceOrdered = sumBy(produceInvoices.filter((i: any) => i.type === 'INVOICE'), (i: any) => i.total);
  const produceCredits = sumBy(produceInvoices.filter((i: any) => i.type === 'CREDIT'), (i: any) => i.total);
  const foodPaidOutsTotal = sumBy(foodPaidOutsDetail, (p: any) => p.amount);
  const foodPaidInsTotal = sumBy(foodPaidInsDetail, (p: any) => p.amount);

  // Aggregate item totals across locations (e.g. Biscuits 2 boxes in Freezer + 36 packets in Kitchen = 2.25 cases)
  const itemRollup: Record<
    string,
    { description: string; uom: string; packQty: number; totalCases: number; totalValue: number; breakdown: string[] }
  > = {};
  for (const l of countData?.lines || []) {
    const key = l.itemId;
    if (!itemRollup[key]) {
      itemRollup[key] = {
        description: l.item.description,
        uom: l.item.uom,
        packQty: l.item.packQty,
        totalCases: 0,
        totalValue: 0,
        breakdown: [],
      };
    }
    itemRollup[key].totalCases =
      Math.round((itemRollup[key].totalCases + l.totalCases) * 10000) / 10000;
    itemRollup[key].totalValue =
      Math.round((itemRollup[key].totalValue + l.value) * 100) / 100;
    const isProd = l.item.homeArea === 'Produce' || l.item.vendorName === 'Brothers Produce';
    itemRollup[key].breakdown.push(
      isProd
        ? `${l.location}: ${l.boxes} cs + ${l.packets} ${l.item.partialUnit || 'partial'}`
        : `${l.location}: ${l.boxes} box + ${l.packets} pkt`,
    );
  }

  return (
    <div className="space-y-6">
      {/* Phase 2 Sub-Navigation Bar */}
      <div className="no-print bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'COUNT', label: 'Monthly Count & Food Cost % (2.15)', icon: ClipboardCheck },
            { key: 'GUIDE', label: 'McLane Order Guide & Produce Prices (2.04)', icon: Package },
            { key: 'INVOICES', label: 'Invoices & Credit Memos (2.08)', icon: FileText },
            { key: 'ORDER', label: 'Suggested Order Review ', icon: ShoppingCart },
            { key: 'WASTE', label: 'Waste Log & Store Transfers (2.18)', icon: ArrowLeftRight },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                onClick={() => setSubTab(t.key as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  subTab === t.key
                    ? 'bg-slate-900 text-amber-300 shadow'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-600">Inventory Month:</label>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={idx} value={idx + 1}>{name} {year}</option>
            ))}
          </select>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: MONTHLY INVENTORY COUNT & FOOD COST % (to 2.15) */}
      {/* =================================================================== */}
      {subTab === 'COUNT' && countData && (
        <div className="space-y-6">
          {/* Excel-workbook-style sheet tabs: Summary + one per storage area */}
          <div className="no-print flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-slate-800">
            {(['SUMMARY', ...SHEET_NAMES] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSheetView(s as typeof sheetView)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                  sheetView === s ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                {s === 'SUMMARY' ? 'Summary' : `${SHEET_DISPLAY_NAME[s]} (${itemCountBySegment[s]})`}
              </button>
            ))}
          </div>

          {sheetView === 'SUMMARY' && (
          <>
          {/* Monthly Food Cost Formula Card (Section 7.3) */}
          <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-amber-400">
                  Monthly Food Cost &amp; Inventory Valuation — {countData.store?.name} (
                  {MONTH_NAMES[countData.month - 1]} {countData.year})
                </h2>
                <p className="text-xs text-slate-400">
                  Formula: (Opening Inventory + Net Food Purchases − Closing Inventory) ÷
                  Monthly Sales
                </p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <label className="text-[11px] font-bold text-slate-400">Prepared By:</label>
                  <input
                    value={preparedBy}
                    onChange={(e) => setPreparedBy(e.target.value)}
                    onBlur={() => handleSaveCountHeader()}
                    disabled={countData.status === 'LOCKED'}
                    placeholder="Who is taking inventory"
                    className="px-2 py-1 rounded border border-slate-700 bg-slate-800 text-white text-xs w-48 disabled:opacity-50"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold text-amber-300">
                  Status: {countData.status === 'LOCKED' ? 'CLOSED' : countData.status}
                </span>
                <button
                  onClick={() => {
                    setStartMonth(month);
                    setStartPreparedBy(preparedBy);
                    setShowStartPrompt(true);
                  }}
                  className="no-print px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold border border-slate-700"
                >
                  Start New Count
                </button>
                {can(user, 'inventory.override') && countData.status !== 'LOCKED' && (
                  <button
                    onClick={() => {
                      setOv({
                        openingOverride: countData.openingOverride ?? '',
                        openingOverrideReason: countData.openingOverrideReason || '',
                        netSalesOverride: countData.netSalesOverride ?? '',
                        netSalesOverrideReason: countData.netSalesOverrideReason || '',
                        netFoodPurchasesOverride: countData.netFoodPurchasesOverride ?? '',
                        netFoodPurchasesOverrideReason: countData.netFoodPurchasesOverrideReason || '',
                        netNonFoodPurchasesOverride: countData.netNonFoodPurchasesOverride ?? '',
                        netNonFoodPurchasesOverrideReason: countData.netNonFoodPurchasesOverrideReason || '',
                      });
                      setShowOverrides(true);
                    }}
                    className="no-print px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 border border-slate-700"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" /> Overrides
                  </button>
                )}
                {can(user, 'inventory.close') && countData.status === 'SUBMITTED' && (
                  <button
                    onClick={handleCloseMonth}
                    className="no-print px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1"
                  >
                    <Lock className="w-3.5 h-3.5" /> Close month
                  </button>
                )}
                {can(user, 'inventory.close') && countData.status === 'LOCKED' && (
                  <button
                    onClick={handleReopenMonth}
                    className="no-print px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 border border-slate-700"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Reopen
                  </button>
                )}
                <button
                  onClick={() => window.print()}
                  className="no-print px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 border border-slate-700"
                >
                  <Printer className="w-3.5 h-3.5" /> Printable Count Sheet 
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700">
                <div className="text-slate-400 flex items-center justify-between">
                  <span>Opening Inv {countData.openingOverride != null ? '(Override)' : '(Locked)'}</span>
                </div>
                <div className="text-lg font-black mt-1">
                  {fmtCurrency(countData.effectiveOpening ?? countData.openingValue)}
                </div>
                <div className="text-[10px] text-slate-400">
                  {countData.openingOverride != null
                    ? `Override: ${countData.openingOverrideReason} (carry-over ${fmtCurrency(countData.openingValue)})`
                    : 'Carried from prior month closing'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700">
                <div className="text-slate-400 flex items-center justify-between">
                  <span>+ Net Food Purchases {countData.netFoodPurchasesOverride != null ? '(Override)' : '(Auto)'}</span>
                </div>
                <div className="text-lg font-black mt-1">
                  {fmtCurrency(countData.netFoodPurchases)}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {countData.netFoodPurchasesOverride != null
                    ? `Override: ${countData.netFoodPurchasesOverrideReason} (auto ${fmtCurrency(countData.invoiceDerivedNetFood ?? 0)})`
                    : 'Auto from McLane/Produce invoices + credits + food paid outs/ins'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700">
                <div className="text-slate-400">− Closing Food Inv</div>
                <div className="text-lg font-black text-emerald-400 mt-1">
                  {fmtCurrency(countData.closingValue)}
                </div>
                <div className="text-[10px] text-slate-400">
                  Sum of counted food lines
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700">
                <div className="text-slate-400">= Cost of Food Used</div>
                <div className="text-lg font-black text-white mt-1">
                  {fmtCurrency(countData.costOfFoodUsed)}
                </div>
                <div className="text-[10px] text-slate-400">Opening + Purchases − Closing</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-800/90 border border-slate-700">
                <div className="text-slate-400">÷ Monthly Net Sales</div>
                <input
                  type="number"
                  step="0.01"
                  value={monthlySalesInput}
                  onChange={(e) => setMonthlySalesInput(e.target.value)}
                  className="w-full mt-1 px-2 py-1 rounded bg-amber-400/20 border border-amber-400/50 text-white font-black text-sm"
                />
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {countData.netSalesOverride != null
                    ? `Override ${fmtCurrency(countData.netSalesOverride)}: ${countData.netSalesOverrideReason}`
                    : 'DSR / Manual Monthly Sales'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-400 text-slate-950 font-bold">
                <div className="text-xs uppercase tracking-wider font-extrabold">
                  Monthly Food Cost %
                </div>
                <div className="text-2xl font-black mt-1">
                  {Number(countData.foodCostPct || 0).toFixed(2)}%
                </div>
                <button
                  onClick={() => handleSaveCountHeader()}
                  className="mt-1 text-[11px] underline font-bold"
                >
                  Recalculate Now
                </button>
              </div>
            </div>
          </div>

          {/* Validation Warnings */}
          {Array.isArray(countData.warnings) && countData.warnings.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-1 text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" /> Pre-Submit Validation Checks
                :
              </div>
              <ul className="list-disc list-inside space-y-0.5">
                {countData.warnings.map((w: string, i: number) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Cross-Location Item Rollup (Demonstrates Biscuits 2 boxes Freezer + 36 packets Kitchen = 2.25 cases & Lemons = $58.21) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-sm text-slate-900">
              Item Rollup Across Storage Locations (Acceptance Verification)
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {Object.entries(itemRollup).map(([itemId, info]) => (
                <div
                  key={itemId}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-bold text-slate-900">{info.description}</div>
                    <div className="text-[11px] text-slate-500">
                      UOM: {info.uom} (Pack: {info.packQty})
                    </div>
                    <div className="mt-2 space-y-0.5 text-[11px] text-slate-600">
                      {info.breakdown.map((b, idx) => (
                        <div key={idx}>• {b}</div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between font-bold">
                    <span className="text-slate-700">{info.totalCases} Cases</span>
                    <span className="text-emerald-700 text-sm">{fmtCurrency(info.totalValue)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 1. CLOSING INVENTORY — Segment / # of Items / Total Value, matching the
              Excel Summary tab's own Closing Inventory table. */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-900 text-amber-400 font-extrabold text-xs uppercase tracking-wider px-5 py-2.5">
              1. Closing Inventory (this month&apos;s count)
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="py-2 px-5 text-left">Segment</th>
                  <th className="py-2 px-5 text-right"># of Items</th>
                  <th className="py-2 px-5 text-right">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SHEET_NAMES.map((seg) => (
                  <tr key={seg}>
                    <td className="py-2 px-5 font-semibold text-slate-900">{SHEET_DISPLAY_NAME[seg]}</td>
                    <td className="py-2 px-5 text-right">{itemCountBySegment[seg]}</td>
                    <td className="py-2 px-5 text-right font-semibold">{fmtCurrency(countData.byLocation?.[seg])}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-800 text-white font-extrabold">
                  <td className="py-2.5 px-5">GRAND TOTAL INVENTORY</td>
                  <td className="py-2.5 px-5 text-right">{totalItemCount}</td>
                  <td className="py-2.5 px-5 text-right">{fmtCurrency(countData.grandTotalClosing)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* 2 & 3. MCLANE / PRODUCE ORDERS & CREDITS — read-only, auto-pulled from the
              invoices already posted in Payables (not re-typed here); the Overrides
              button above lets Owner/DIR_OPS replace the resulting net figure by hand
              when it's known to be wrong. */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-slate-900 text-amber-400 font-extrabold text-xs uppercase tracking-wider px-5 py-2.5">
                2. McLane Food Orders &amp; Credits (auto from Payables)
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="py-2 px-5 text-left">Date</th>
                    <th className="py-2 px-5 text-left">Invoice #</th>
                    <th className="py-2 px-5 text-left">Type</th>
                    <th className="py-2 px-5 text-right">Food Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mclaneInvoices.length === 0 && (
                    <tr><td colSpan={4} className="py-3 px-5 text-slate-400 italic">No McLane invoices posted this month.</td></tr>
                  )}
                  {mclaneInvoices.map((inv: any) => (
                    <tr key={inv.id}>
                      <td className="py-1.5 px-5">{fmtDate(inv.date)}</td>
                      <td className="py-1.5 px-5 font-mono">{inv.invoiceNo}</td>
                      <td className="py-1.5 px-5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${inv.type === 'CREDIT' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
                          {inv.type}
                        </span>
                      </td>
                      <td className="py-1.5 px-5 text-right font-semibold">{fmtCurrency(inv.foodAmount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 font-bold">
                    <td colSpan={3} className="py-2 px-5">McLane Food Orders</td>
                    <td className="py-2 px-5 text-right">{fmtCurrency(mclaneFoodOrdered)}</td>
                  </tr>
                  <tr className="font-bold">
                    <td colSpan={3} className="py-2 px-5">− McLane Food Credits</td>
                    <td className="py-2 px-5 text-right">{fmtCurrency(mclaneFoodCredits)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-slate-900 text-amber-400 font-extrabold text-xs uppercase tracking-wider px-5 py-2.5">
                3. Produce Orders &amp; Credits (auto from Payables)
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="py-2 px-5 text-left">Date</th>
                    <th className="py-2 px-5 text-left">Invoice #</th>
                    <th className="py-2 px-5 text-left">Type</th>
                    <th className="py-2 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {produceInvoices.length === 0 && (
                    <tr><td colSpan={4} className="py-3 px-5 text-slate-400 italic">No produce invoices posted this month.</td></tr>
                  )}
                  {produceInvoices.map((inv: any) => (
                    <tr key={inv.id}>
                      <td className="py-1.5 px-5">{fmtDate(inv.date)}</td>
                      <td className="py-1.5 px-5 font-mono">{inv.invoiceNo}</td>
                      <td className="py-1.5 px-5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${inv.type === 'CREDIT' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
                          {inv.type}
                        </span>
                      </td>
                      <td className="py-1.5 px-5 text-right font-semibold">{fmtCurrency(inv.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 font-bold">
                    <td colSpan={3} className="py-2 px-5">Produce Orders</td>
                    <td className="py-2 px-5 text-right">{fmtCurrency(produceOrdered)}</td>
                  </tr>
                  <tr className="font-bold">
                    <td colSpan={3} className="py-2 px-5">− Produce Credits</td>
                    <td className="py-2 px-5 text-right">{fmtCurrency(produceCredits)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* 4. FOOD PAID OUTS / PAID INS — auto from the Weekly Recap paid-out log. */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-slate-900 text-amber-400 font-extrabold text-xs uppercase tracking-wider px-5 py-2.5">
                4. Food Paid Outs (auto from Weekly Recap)
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="py-2 px-5 text-left">Date</th>
                    <th className="py-2 px-5 text-left">Description</th>
                    <th className="py-2 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {foodPaidOutsDetail.length === 0 && (
                    <tr><td colSpan={3} className="py-3 px-5 text-slate-400 italic">None this month.</td></tr>
                  )}
                  {foodPaidOutsDetail.map((p: any) => (
                    <tr key={p.id}>
                      <td className="py-1.5 px-5">{fmtDate(p.date)}</td>
                      <td className="py-1.5 px-5">{p.description} <span className="text-slate-400">· {p.nature}</span></td>
                      <td className="py-1.5 px-5 text-right font-semibold">{fmtCurrency(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 font-bold">
                    <td colSpan={2} className="py-2 px-5">Total Food Paid Outs</td>
                    <td className="py-2 px-5 text-right">{fmtCurrency(foodPaidOutsTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-slate-900 text-amber-400 font-extrabold text-xs uppercase tracking-wider px-5 py-2.5">
                4. Food Paid Ins (auto from Weekly Recap)
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="py-2 px-5 text-left">Date</th>
                    <th className="py-2 px-5 text-left">Description</th>
                    <th className="py-2 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {foodPaidInsDetail.length === 0 && (
                    <tr><td colSpan={3} className="py-3 px-5 text-slate-400 italic">None this month.</td></tr>
                  )}
                  {foodPaidInsDetail.map((p: any) => (
                    <tr key={p.id}>
                      <td className="py-1.5 px-5">{fmtDate(p.date)}</td>
                      <td className="py-1.5 px-5">{p.description} <span className="text-slate-400">· {p.nature}</span></td>
                      <td className="py-1.5 px-5 text-right font-semibold">{fmtCurrency(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 font-bold">
                    <td colSpan={2} className="py-2 px-5">Total Food Paid Ins</td>
                    <td className="py-2 px-5 text-right">{fmtCurrency(foodPaidInsTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* 5 & 6. FOOD COST CALCULATION / NON-FOOD USAGE — the same numbered walkthrough
              as the Excel Summary's bottom sections. Opening Inventory, Net Food/Non-Food
              Purchases and Monthly Sales are each either Auto (from the data above) or an
              Override you set yourself — use the Overrides button above to switch. */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-slate-900 text-amber-400 font-extrabold text-xs uppercase tracking-wider px-5 py-2.5">
                5. Food Cost Calculation
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                <div className="flex justify-between px-5 py-2">
                  <span>Opening Inventory {countData.openingOverride != null ? '(Override)' : '(Auto)'}</span>
                  <span className="font-semibold">{fmtCurrency(countData.effectiveOpening ?? countData.openingValue)}</span>
                </div>
                <div className="flex justify-between px-5 py-2"><span>+ McLane Food</span><span>{fmtCurrency(mclaneFoodOrdered)}</span></div>
                <div className="flex justify-between px-5 py-2"><span>− McLane Food Credits</span><span>{fmtCurrency(mclaneFoodCredits)}</span></div>
                <div className="flex justify-between px-5 py-2"><span>+ Produce</span><span>{fmtCurrency(produceOrdered)}</span></div>
                <div className="flex justify-between px-5 py-2"><span>− Produce Credits</span><span>{fmtCurrency(produceCredits)}</span></div>
                <div className="flex justify-between px-5 py-2"><span>+ Food Paid Outs</span><span>{fmtCurrency(foodPaidOutsTotal)}</span></div>
                <div className="flex justify-between px-5 py-2"><span>− Food Paid Ins</span><span>{fmtCurrency(foodPaidInsTotal)}</span></div>
                <div className="flex justify-between px-5 py-2 font-bold bg-slate-50">
                  <span>= Net Food Purchases {countData.netFoodPurchasesOverride != null ? '(Override)' : '(Auto)'}</span>
                  <span>{fmtCurrency(countData.netFoodPurchases)}</span>
                </div>
                <div className="flex justify-between px-5 py-2"><span>− Closing Inventory</span><span>{fmtCurrency(countData.closingValue)}</span></div>
                <div className="flex justify-between px-5 py-2 font-bold"><span>= Cost of Food Used</span><span>{fmtCurrency(countData.costOfFoodUsed)}</span></div>
                <div className="flex justify-between px-5 py-2">
                  <span>÷ Monthly Sales {countData.netSalesOverride != null ? '(Override)' : '(Manual)'}</span>
                  <span>{fmtCurrency(countData.effectiveSales ?? countData.monthlySales)}</span>
                </div>
                <div className="flex justify-between px-5 py-3 font-extrabold bg-amber-400 text-slate-950">
                  <span>FOOD COST %</span>
                  <span>{Number(countData.foodCostPct || 0).toFixed(2)}%</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-slate-900 text-amber-400 font-extrabold text-xs uppercase tracking-wider px-5 py-2.5">
                6. Non-Food Usage
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                <div className="flex justify-between px-5 py-2">
                  <span>Net Non-Food Purchases {countData.netNonFoodPurchasesOverride != null ? '(Override)' : '(Auto from McLane non-food portion)'}</span>
                  <span className="font-semibold">{fmtCurrency(countData.netNonFoodPurchases)}</span>
                </div>
                <div className="flex justify-between px-5 py-2"><span>÷ Monthly Sales</span><span>{fmtCurrency(countData.effectiveSales ?? countData.monthlySales)}</span></div>
                <div className="flex justify-between px-5 py-3 font-extrabold bg-slate-800 text-white">
                  <span>NON-FOOD USAGE %</span>
                  <span>{Number(countData.nonFoodPct || 0).toFixed(2)}%</span>
                </div>
                <div className="px-5 py-3 text-[11px] text-slate-500">
                  Non-food paid outs (cleaning supplies, smallwares, paper goods bought with cash)
                  aren&apos;t tracked as their own category yet — this % currently reflects only the
                  non-food portion of posted vendor invoices.
                </div>
              </div>
            </div>
          </div>

          {/* Counted By Signatures + Submit (whole-month action, matching the Excel's
              per-sheet "Counted By" fields plus a single final submission). */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            {countData.status === 'LOCKED' && (
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                <Lock className="w-4 h-4" /> This month is closed{countData.closedAt ? ` (${fmtDate(countData.closedAt)})` : ''}. Reopen it to make corrections.
              </div>
            )}
            <div className="grid sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Counted By — Freezer *
                </label>
                <input
                  type="text"
                  value={cbFreezer}
                  onChange={(e) => setCbFreezer(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Counted By — Walk-In Cooler *
                </label>
                <input
                  type="text"
                  value={cbCooler}
                  onChange={(e) => setCbCooler(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Counted By — Dry Storage *
                </label>
                <input
                  type="text"
                  value={cbDry}
                  onChange={(e) => setCbDry(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Counted By — Produce *
                </label>
                <input
                  type="text"
                  value={cbProduce}
                  onChange={(e) => setCbProduce(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                />
              </div>
              <button
                onClick={() => handleSaveCountHeader('SUBMITTED')}
                disabled={countData.status === 'LOCKED'}
                className="no-print py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow disabled:opacity-40"
              >
                Submit Monthly Count
              </button>
            </div>
          </div>
          </>
          )}

          {/* =============================================================== */}
          {/* PER-AREA COUNT SHEETS — Freezer / Cooler / Dry Storage / Produce, */}
          {/* each item counted in Box+Packet (or Case+Partial) across every   */}
          {/* location it can be stored, matching the Excel workbook's tabs.  */}
          {/* =============================================================== */}
          {sheetView !== 'SUMMARY' && countData && (() => {
            const config = SHEET_CONFIG[sheetView];
            const isProduce = sheetView === 'Produce';
            const locked = countData.status === 'LOCKED';
            const cbValue =
              sheetView === 'Freezer' ? cbFreezer : sheetView === 'Cooler' ? cbCooler : sheetView === 'Dry Storage' ? cbDry : cbProduce;
            const setCb =
              sheetView === 'Freezer' ? setCbFreezer : sheetView === 'Cooler' ? setCbCooler : sheetView === 'Dry Storage' ? setCbDry : setCbProduce;
            const round4 = (n: number) => Math.round(n * 10000) / 10000;
            const sheetItems = items.filter((i) => i.active && i.homeArea === sheetView);
            const rows = sheetItems.map((it) => {
              let totalCases = 0;
              let totalValue = 0;
              for (const loc of config.locations) {
                const q = sheetEdits[`${it.id}::${loc}`] || { boxes: '', packets: '' };
                const b = Number(q.boxes || 0);
                const p = Number(q.packets || 0);
                if (isProduce) {
                  totalValue += b * Number(it.casePrice || 0) + p * Number(it.partialPrice || 0);
                  const packQty = Number(it.packQty || 1);
                  totalCases += b + (packQty > 1 ? p / packQty : p * 0.1);
                } else {
                  const packQty = Math.max(1, Number(it.packQty || 1));
                  const cases = b + p / packQty;
                  totalCases += cases;
                  totalValue += cases * Number(it.casePrice || 0);
                }
              }
              return { item: it, totalCases: round4(totalCases), totalValue: Math.round(totalValue * 100) / 100 };
            });
            const sheetTotalValue = Math.round(rows.reduce((s, r) => s + r.totalValue, 0) * 100) / 100;

            return (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="bg-slate-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold text-amber-400 text-sm uppercase tracking-wide">
                      {SHEET_DISPLAY_NAME[sheetView]} Inventory Count
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Enter full unopened {config.boxLabel === 'Case' ? 'cases' : 'boxes'} (whole, or .25/.50/.75) and
                      loose {config.packetLabel === 'Partial' ? 'partials' : 'packets'} from open ones in the yellow cells.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-bold text-slate-300">Counted By *</label>
                    <input
                      value={cbValue}
                      onChange={(e) => setCb(e.target.value)}
                      disabled={locked}
                      className="px-2.5 py-1.5 rounded border border-slate-600 bg-slate-800 text-white text-xs w-40 disabled:opacity-50"
                    />
                  </div>
                </div>

                {locked && (
                  <div className="p-3 bg-slate-100 border-b border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                    <Lock className="w-4 h-4" /> This month is closed. Reopen it on the Summary tab to make corrections.
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2">Item #</th>
                        <th className="py-2 px-2">Description</th>
                        <th className="py-2 px-2">UOM / Pack</th>
                        <th className="py-2 px-2 text-right">Case Price</th>
                        {isProduce && <th className="py-2 px-2">Partial Unit / Price</th>}
                        {config.locations.map((loc) => (
                          <React.Fragment key={loc}>
                            <th className="py-2 px-1.5 text-center border-l border-slate-200">{loc} {config.boxLabel}</th>
                            <th className="py-2 px-1.5 text-center">{loc} {config.packetLabel}</th>
                          </React.Fragment>
                        ))}
                        <th className="py-2 px-2 text-right border-l border-slate-200">Total {isProduce ? 'Cases' : '(Cases)'}</th>
                        <th className="py-2 px-2 text-right">Total Value ($)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.map(({ item: it, totalCases, totalValue }) => (
                        <tr
                          key={it.id}
                          className={
                            it.changeFlag === 'NEW_ITEM'
                              ? 'bg-emerald-50'
                              : it.changeFlag === 'PRICE_CHANGE'
                                ? 'bg-amber-50'
                                : it.changeFlag === 'DROPPED'
                                  ? 'bg-red-50'
                                  : ''
                          }
                        >
                          <td className="py-1.5 px-2 font-mono">{it.vendorItemNo}</td>
                          <td className="py-1.5 px-2 font-semibold text-slate-900">
                            {it.description}
                            {it.changeFlag !== 'UNCHANGED' && (
                              <span
                                className={`ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                  it.changeFlag === 'NEW_ITEM'
                                    ? 'bg-emerald-200 text-emerald-900'
                                    : it.changeFlag === 'PRICE_CHANGE'
                                      ? 'bg-amber-200 text-amber-900'
                                      : 'bg-red-200 text-red-900'
                                }`}
                              >
                                {it.changeFlag.replace('_', ' ')}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-slate-500">{it.uom} ({it.packQty})</td>
                          <td className="py-1.5 px-2 text-right">
                            {fmtCurrency(it.casePrice)}
                            {it.previousCasePrice && (
                              <div className="text-[9px] text-amber-700" title={`Previous Price: $${it.previousCasePrice}`}>
                                was {fmtCurrency(it.previousCasePrice)}
                              </div>
                            )}
                          </td>
                          {isProduce && (
                            <td className="py-1.5 px-2 text-slate-600">
                              {it.partialUnit ? `${it.partialUnit} @ ${fmtCurrency(it.partialPrice)}` : '—'}
                            </td>
                          )}
                          {config.locations.map((loc) => {
                            const key = `${it.id}::${loc}`;
                            const q = sheetEdits[key] || { boxes: '', packets: '' };
                            return (
                              <React.Fragment key={loc}>
                                <td className="py-1 px-1 border-l border-slate-100">
                                  <input
                                    type="number"
                                    step="0.25"
                                    min={0}
                                    disabled={locked}
                                    value={q.boxes}
                                    onChange={(e) => setSheetEdits({ ...sheetEdits, [key]: { ...q, boxes: e.target.value } })}
                                    className="w-16 px-1 py-1 rounded border border-amber-300 bg-amber-50 text-xs font-bold text-center disabled:bg-slate-100 disabled:border-slate-200"
                                  />
                                </td>
                                <td className="py-1 px-1">
                                  <input
                                    type="number"
                                    step="1"
                                    min={0}
                                    disabled={locked}
                                    value={q.packets}
                                    onChange={(e) => setSheetEdits({ ...sheetEdits, [key]: { ...q, packets: e.target.value } })}
                                    className="w-16 px-1 py-1 rounded border border-amber-300 bg-amber-50 text-xs font-bold text-center disabled:bg-slate-100 disabled:border-slate-200"
                                  />
                                </td>
                              </React.Fragment>
                            );
                          })}
                          <td className="py-1.5 px-2 text-right font-semibold text-blue-700 border-l border-slate-100">{totalCases}</td>
                          <td className="py-1.5 px-2 text-right font-bold text-slate-900">{fmtCurrency(totalValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-800 text-white font-extrabold">
                        <td className="py-2.5 px-2" colSpan={isProduce ? 5 : 4}>{SHEET_DISPLAY_NAME[sheetView].toUpperCase()} TOTAL</td>
                        <td className="border-l border-slate-700" colSpan={config.locations.length * 2}></td>
                        <td className="py-2.5 px-2 text-right border-l border-slate-700" colSpan={2}>{fmtCurrency(sheetTotalValue)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {!locked && (
                  <div className="p-4 border-t border-slate-200 flex justify-end">
                    <button onClick={handleSaveSheet} className={btnPrimary}>
                      Save {sheetView} Sheet
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {showStartPrompt && (
        <Modal title="Start Monthly Inventory Count" onClose={() => setShowStartPrompt(false)}>
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              Pick the month you&apos;re counting and enter your name — this is recorded as
              &quot;Prepared By&quot; on the Summary, the same first step as the Excel workbook.
            </p>
            <Field label="Which month's inventory?">
              <select
                value={startMonth}
                onChange={(e) => setStartMonth(Number(e.target.value))}
                className={inputCls}
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={idx} value={idx + 1}>{name} {year}</option>
                ))}
              </select>
            </Field>
            <Field label="Who is taking inventory? (Prepared By)">
              <input
                value={startPreparedBy}
                onChange={(e) => setStartPreparedBy(e.target.value)}
                placeholder="Your name"
                className={inputCls}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowStartPrompt(false)} className={btnGhost}>Cancel</button>
              <button onClick={handleStartCount} className={btnPrimary}>Start Counting</button>
            </div>
          </div>
        </Modal>
      )}

      {showOverrides && countData && (
        <Modal title={`Food cost overrides — ${countData.month}/${countData.year}`} onClose={() => setShowOverrides(false)}>
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Use an override only when the carried-over opening value or the month&apos;s sales are known to be wrong. Each override
              needs a reason and is recorded in the audit log.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Opening inventory override ($)" hint={`Carry-over is ${fmtCurrency(countData.openingValue)}`}>
                <input type="number" step="0.01" value={ov.openingOverride} onChange={(e) => setOv({ ...ov, openingOverride: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Reason">
                <input value={ov.openingOverrideReason} onChange={(e) => setOv({ ...ov, openingOverrideReason: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Net sales override ($)" hint={`Entered sales ${fmtCurrency(countData.monthlySales)}`}>
                <input type="number" step="0.01" value={ov.netSalesOverride} onChange={(e) => setOv({ ...ov, netSalesOverride: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Reason">
                <input value={ov.netSalesOverrideReason} onChange={(e) => setOv({ ...ov, netSalesOverrideReason: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Net food purchases override ($)" hint={`Auto from invoices is ${fmtCurrency(countData.invoiceDerivedNetFood ?? 0)}`}>
                <input type="number" step="0.01" value={ov.netFoodPurchasesOverride} onChange={(e) => setOv({ ...ov, netFoodPurchasesOverride: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Reason">
                <input value={ov.netFoodPurchasesOverrideReason} onChange={(e) => setOv({ ...ov, netFoodPurchasesOverrideReason: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Net non-food purchases override ($)" hint={`Auto from invoices is ${fmtCurrency(countData.invoiceDerivedNonFood ?? 0)}`}>
                <input type="number" step="0.01" value={ov.netNonFoodPurchasesOverride} onChange={(e) => setOv({ ...ov, netNonFoodPurchasesOverride: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Reason">
                <input value={ov.netNonFoodPurchasesOverrideReason} onChange={(e) => setOv({ ...ov, netNonFoodPurchasesOverrideReason: e.target.value })} className={inputCls} />
              </Field>
            </div>
            <div className="flex justify-between gap-2">
              <button onClick={() => handleSaveOverrides(true)} className={btnGhost}>Clear overrides</button>
              <div className="flex gap-2">
                <button onClick={() => setShowOverrides(false)} className={btnGhost}>Cancel</button>
                <button onClick={() => handleSaveOverrides(false)} className={btnPrimary}>Save override</button>
              </div>
            </div>
          </div>
        </Modal>
      )}
      {reasonPrompt.node}

      {/* =================================================================== */}
      {/* SUB-TAB 2: MCLANE ORDER GUIDE & PRODUCE PRICE SHEET (2.04) */}
      {/* =================================================================== */}
      {subTab === 'GUIDE' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                McLane Order Guide &amp; Produce Price Master (to)
              </h3>
              <p className="text-xs text-slate-500">
                Flags New Items, Price Changes (with previous price shown), and Dropped Items.
                Office users can update Produce prices; store users are blocked.
              </p>
            </div>
            <button
              onClick={() => setShowGuideImport(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" /> Import OrderGuideWorksheet 
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Item #</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3">Home Area &amp; GL</th>
                  <th className="py-2.5 px-3">UOM &amp; Pack Qty</th>
                  <th className="py-2.5 px-3 text-right">Case Price</th>
                  <th className="py-2.5 px-3">Produce Partial </th>
                  <th className="py-2.5 px-3">Change Flag </th>
                  <th className="py-2.5 px-3 text-right">Office Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((it) => (
                  <tr key={it.id} className={!it.active ? 'opacity-60 bg-slate-50' : ''}>
                    <td className="py-2.5 px-3 font-mono font-bold">{it.vendorItemNo}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{it.description}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold">{it.homeArea}</span>
                      <div className="text-[10px] text-slate-500">{it.glCode}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      {it.uom} (Pack: <strong>{it.packQty}</strong>)
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="font-bold text-slate-900">{fmtCurrency(it.casePrice)}</div>
                      {it.previousCasePrice && (
                        <div
                          className="text-[10px] text-amber-700 font-semibold"
                          title={`Previous Price: $${it.previousCasePrice}`}
                        >
                          Was: {fmtCurrency(it.previousCasePrice)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {it.partialUnit ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                          {it.partialUnit} @ {fmtCurrency(it.partialPrice)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          it.changeFlag === 'NEW_ITEM'
                            ? 'bg-emerald-100 text-emerald-800'
                            : it.changeFlag === 'PRICE_CHANGE'
                              ? 'bg-amber-100 text-amber-900'
                              : it.changeFlag === 'DROPPED'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {it.changeFlag}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {it.homeArea === 'Produce' &&
                        (isOfficeUser ? (
                          editingProduceId === it.id ? (
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                step="0.01"
                                value={prodCasePrice}
                                onChange={(e) => setProdCasePrice(e.target.value)}
                                className="w-16 px-1.5 py-1 border rounded text-xs"
                                placeholder="Case $"
                              />
                              <input
                                type="number"
                                step="0.01"
                                value={prodPartialPrice}
                                onChange={(e) => setProdPartialPrice(e.target.value)}
                                className="w-16 px-1.5 py-1 border rounded text-xs"
                                placeholder="Part $"
                              />
                              <button
                                onClick={() => handleSaveProducePrice(it.id)}
                                className="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setEditingProduceId(it.id);
                                setProdCasePrice(String(it.casePrice));
                                setProdPartialUnit(it.partialUnit || 'DZ');
                                setProdPartialPrice(String(it.partialPrice || 0));
                              }}
                              className="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold text-[11px]"
                            >
                              Edit Produce Price
                            </button>
                          )
                        ) : (
                          <span className="text-[10px] text-slate-400 font-semibold">
                            Office Only 
                          </span>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: INVOICES & CREDIT MEMOS (to) */}
      {/* =================================================================== */}
      {subTab === 'INVOICES' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
          <div>
            <h3 className="font-bold text-base text-slate-900">
              McLane &amp; Produce Invoices and Credit Memos (to)
            </h3>
            <p className="text-xs text-slate-500">
              Non-Food is calculated as Total − Food. Invoices automatically update the matching
              Denny&apos;s Week Recap.
            </p>
          </div>

          <form
            onSubmit={handleCreateInvoice}
            className="grid sm:grid-cols-4 gap-3 p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs"
          >
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Vendor</label>
              <select
                value={invVendor}
                onChange={(e) => setInvVendor(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              >
                <option value="McLane Foodservice (DC 608 Lewisville)">
                  McLane Foodservice (DC 608 Lewisville)
                </option>
                <option value="Brothers Produce">Brothers Produce</option>
                <option value="Local Produce Vendor">Local Produce Vendor</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Type (Invoice / Credit Memo)
              </label>
              <select
                value={invType}
                onChange={(e) => setInvType(e.target.value as any)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
              >
                <option value="INVOICE">INVOICE</option>
                <option value="CREDIT">CREDIT MEMO </option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Invoice / Credit #
              </label>
              <input
                type="text"
                required
                placeholder="MCL-608-95011"
                value={invNo}
                onChange={(e) => setInvNo(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={invDate}
                onChange={(e) => setInvDate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Total Invoice Amount ($)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={invTotal}
                onChange={(e) => setInvTotal(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Food Portion ($)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={invFood}
                onChange={(e) => setInvFood(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
              />
            </div>
            {invType === 'CREDIT' ? (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  McLane Exception Reason 
                </label>
                <select
                  value={invReason}
                  onChange={(e) => setInvReason(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
                >
                  <option value="Damaged">Damaged</option>
                  <option value="Shortage">Shortage</option>
                  <option value="Mispick">Mispick</option>
                  <option value="Spoilage">Spoilage</option>
                  <option value="Refusal">Refusal</option>
                  <option value="Route Return Shortage">Route Return Shortage</option>
                  <option value="Add On">Add On</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  PO # / PDF File
                </label>
                <input
                  type="text"
                  placeholder="PO-7916 / invoice.pdf"
                  value={invPo}
                  onChange={(e) => setInvPo(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-amber-300 bg-white"
                />
              </div>
            )}
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-1.5 px-3 rounded-lg bg-slate-900 text-white font-bold text-xs h-[32px]"
              >
                Record &amp; Sync to Recap
              </button>
            </div>
          </form>

          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Vendor</th>
                <th className="py-2.5 px-3">Invoice / Credit #</th>
                <th className="py-2.5 px-3">Type / Reason</th>
                <th className="py-2.5 px-3 text-right">Total ($)</th>
                <th className="py-2.5 px-3 text-right">Food ($)</th>
                <th className="py-2.5 px-3 text-right">Non-Food ($)</th>
                <th className="py-2.5 px-3">Recap Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="py-2.5 px-3">{fmtDate(inv.date)}</td>
                  <td className="py-2.5 px-3 font-semibold">{inv.vendorName}</td>
                  <td className="py-2.5 px-3 font-mono font-bold">{inv.invoiceNo}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        inv.type === 'CREDIT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {inv.type}
                    </span>
                    {inv.reasonCode && (
                      <span className="ml-1.5 text-[11px] text-slate-600">({inv.reasonCode})</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold">{fmtCurrency(inv.total)}</td>
                  <td className="py-2.5 px-3 text-right">{fmtCurrency(inv.foodAmount)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-500">
                    {fmtCurrency(inv.nonFoodAmount)}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Synced (W{inv.week?.weekNo || 45})
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 4: SUGGESTED ORDER REVIEW */}
      {/* =================================================================== */}
      {subTab === 'ORDER' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-base text-slate-900">
                Suggested Order Guide &amp; GM Confirmation 
              </h3>
              <p className="text-xs text-slate-500">
                Suggested Order = Build-To Level − On Hand, adjusted by 4-Week Average Usage.
              </p>
            </div>
            <button
              onClick={handleExportOrderGuideCsv}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export McLane Order CSV
            </button>
          </div>

          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Item #</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3">UOM</th>
                <th className="py-2.5 px-3 text-right">Case Price</th>
                <th className="py-2.5 px-3 text-right">Build-To</th>
                <th className="py-2.5 px-3 text-right">4-Wk Avg Usage</th>
                <th className="py-2.5 px-3 text-right">On-Hand Cases</th>
                <th className="py-2.5 px-3 text-right">Suggested Qty</th>
                <th className="py-2.5 px-3 text-right">GM Confirmed Qty</th>
                <th className="py-2.5 px-3 text-right">Est. Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {suggestedOrders.map((o) => {
                const confirmed = confirmedOrders[o.item.id] ?? o.suggestedOrderCases;
                return (
                  <tr key={o.item.id}>
                    <td className="py-2.5 px-3 font-mono font-bold">{o.item.vendorItemNo}</td>
                    <td className="py-2.5 px-3 font-semibold">{o.item.description}</td>
                    <td className="py-2.5 px-3">{o.item.uom}</td>
                    <td className="py-2.5 px-3 text-right">{fmtCurrency(o.item.casePrice)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold">{o.buildToQty}</td>
                    <td className="py-2.5 px-3 text-right text-slate-500">{o.avgWeeklyUsage}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-blue-700">
                      {o.onHandCases}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold">{o.suggestedOrderCases}</td>
                    <td className="py-2.5 px-3 text-right">
                      <input
                        type="number"
                        step="1"
                        value={confirmed}
                        onChange={(e) =>
                          setConfirmedOrders({
                            ...confirmedOrders,
                            [o.item.id]: Number(e.target.value),
                          })
                        }
                        className="w-16 px-2 py-1 rounded border-2 border-amber-400 bg-amber-50 font-bold text-right"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold">
                      {fmtCurrency(confirmed * o.item.casePrice)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 5: WASTE / SPOILAGE LOG & STORE TRANSFERS (2.18) */}
      {/* =================================================================== */}
      {subTab === 'WASTE' && (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Waste & Spoilage Log */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Waste &amp; Spoilage Log for Insurance Claims 
              </h3>
              <p className="text-xs text-slate-500">
                Tracks equipment-breakdown spoilage and kitchen waste with photo references.
              </p>
            </div>

            <form
              onSubmit={handleAddWaste}
              className="grid grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs"
            >
              <select
                value={wasteItemId}
                onChange={(e) => setWasteItemId(e.target.value)}
                className="col-span-2 px-2.5 py-1.5 rounded border border-amber-300 bg-white font-semibold"
              >
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.description} (${i.casePrice}/cs)
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={wasteDate}
                onChange={(e) => setWasteDate(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              />
              <input
                type="number"
                step="0.25"
                required
                placeholder="Cases Spoiled"
                value={wasteCases}
                onChange={(e) => setWasteCases(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-amber-300 bg-white font-bold"
              />
              <select
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              >
                <option value="Equipment Breakdown">Equipment Breakdown</option>
                <option value="Spoilage">Spoilage</option>
                <option value="Cook Error">Cook Error</option>
                <option value="Expired">Expired</option>
              </select>
              <input
                type="text"
                placeholder="Photo (cooler_claim.jpg)"
                value={wastePhoto}
                onChange={(e) => setWastePhoto(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              />
              <input
                type="text"
                placeholder="Notes for claim file"
                value={wasteNotes}
                onChange={(e) => setWasteNotes(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-amber-300 bg-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-red-600 text-white font-bold"
              >
                Log Spoilage
              </button>
            </form>

            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2">Date</th>
                  <th className="py-2 px-2">Item</th>
                  <th className="py-2 px-2">Reason / Photo</th>
                  <th className="py-2 px-2 text-right">Cases</th>
                  <th className="py-2 px-2 text-right">Loss Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {wasteLogs.map((w) => (
                  <tr key={w.id}>
                    <td className="py-2 px-2">{fmtDate(w.date)}</td>
                    <td className="py-2 px-2 font-semibold">{w.item?.description}</td>
                    <td className="py-2 px-2">
                      <div>{w.reason}</div>
                      {w.photoFileName && (
                        <div className="text-[10px] text-slate-400">{w.photoFileName}</div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right">{w.qtyCases}</td>
                    <td className="py-2 px-2 text-right font-bold text-red-600">
                      {fmtCurrency(w.estimatedValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Inter-Store Transfers */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Inter-Store Product Transfers 
              </h3>
              <p className="text-xs text-slate-500">
                Automatically records Paid In on sending store and Paid Out on receiving store.
              </p>
            </div>

            <form
              onSubmit={handleAddTransfer}
              className="grid grid-cols-2 gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            >
              <select
                value={tfToStoreId}
                onChange={(e) => setTfToStoreId(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-semibold"
              >
                {stores
                  .filter((s) => s.id !== selectedStoreId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      Transfer To: #{s.storeNo} - {s.city}
                    </option>
                  ))}
              </select>
              <select
                value={tfItemId}
                onChange={(e) => setTfItemId(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-semibold"
              >
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.description}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                value={tfDate}
                onChange={(e) => setTfDate(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
              <input
                type="number"
                step="0.5"
                required
                value={tfCases}
                onChange={(e) => setTfCases(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-bold"
              />
              <input
                type="text"
                placeholder="Notes"
                value={tfNotes}
                onChange={(e) => setTfNotes(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-slate-900 text-white font-bold"
              >
                Record Transfer
              </button>
            </form>

            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2 px-2">Date</th>
                  <th className="py-2 px-2">From → To</th>
                  <th className="py-2 px-2">Item</th>
                  <th className="py-2 px-2 text-right">Cases</th>
                  <th className="py-2 px-2 text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {transfers.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 px-2">{fmtDate(t.date)}</td>
                    <td className="py-2 px-2 font-bold">
                      #{t.fromStore?.storeNo} → #{t.toStore?.storeNo}
                    </td>
                    <td className="py-2 px-2">{t.item?.description}</td>
                    <td className="py-2 px-2 text-right">{t.qtyCases}</td>
                    <td className="py-2 px-2 text-right font-bold">{fmtCurrency(t.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Order Guide Import Modal */}
      {showGuideImport && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900">
              Import McLane OrderGuideWorksheet Rows
            </h3>
            <p className="text-xs text-slate-600">
              Format: <code>Item# | Description | UOM | CasePrice | BuildTo | Area | Category | GL</code>.
              Automatically parses Pack Qty from UOM (e.g. <code>CA-144EA → 144</code>) and flags
              New Items and Price Changes.
            </p>
            <textarea
              rows={5}
              value={guideText}
              onChange={(e) => setGuideText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowGuideImport(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleImportGuide}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold"
              >
                Import &amp; Flag Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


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
  Layers,
} from 'lucide-react';
import { apiFetch, can } from '@/lib/api';
import { Modal, Field, fmtDate, inputCls, btnGhost, btnPrimary, useReasonPrompt } from './ui';

function fmtCurrency(val: number | undefined | null): string {
  const n = Number(val || 0);
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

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
  const [lineSubLocation, setLineSubLocation] = useState<string>('');
  const [batchArea, setBatchArea] = useState<string>('');
  const [batchSub, setBatchSub] = useState<string>('');
  const [batchQty, setBatchQty] = useState<Record<string, { boxes: string; packets: string }>>({});

  // Data states
  const [items, setItems] = useState<any[]>([]);
  const [countData, setCountData] = useState<any>(null);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [suggestedOrders, setSuggestedOrders] = useState<any[]>([]);
  const [confirmedOrders, setConfirmedOrders] = useState<Record<string, number>>({});
  const [wasteLogs, setWasteLogs] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);

  // Monthly Count entry state
  const [areaFilter, setAreaFilter] = useState<string>('ALL');
  const [lineItemId, setLineItemId] = useState<string>('');
  const [lineLocation, setLineLocation] = useState<string>('Freezer');
  const [lineBoxes, setLineBoxes] = useState<string>('2');
  const [linePackets, setLinePackets] = useState<string>('0');

  // Count Header editable inputs
  const [monthlySalesInput, setMonthlySalesInput] = useState<string>('55000');
  const [cbFreezer, setCbFreezer] = useState<string>('');
  const [cbCooler, setCbCooler] = useState<string>('');
  const [cbDry, setCbDry] = useState<string>('');
  const [cbProduce, setCbProduce] = useState<string>('');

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

      if (itemsList.length > 0 && !lineItemId) {
        setLineItemId(itemsList[0].id);
        setWasteItemId(itemsList[0].id);
        setTfItemId(itemsList[0].id);
      }

      const otherStore = stores.find((s) => s.id !== selectedStoreId);
      if (otherStore && !tfToStoreId) setTfToStoreId(otherStore.id);

      setMonthlySalesInput(String(countRes.monthlySales ?? 55000));
      setCbFreezer(countRes.countedByFreezer || '');
      setCbCooler(countRes.countedByCooler || '');
      setCbDry(countRes.countedByDry || '');
      setCbProduce(countRes.countedByProduce || '');

      const confirmedMap: Record<string, number> = {};
      for (const o of ordersList) {
        confirmedMap[o.item.id] = o.confirmedOrderCases;
      }
      setConfirmedOrders(confirmedMap);
    } catch (err: any) {
      showMessage('err', err.message || 'Failed to load Phase 2 inventory data');
    }
  }

  async function handleSaveCountLine(e: React.FormEvent) {
    e.preventDefault();
    if (!countData) return;
    try {
      const updated = await apiFetch(`/inventory/count/${countData.id}/lines`, {
        method: 'POST',
        body: JSON.stringify({
          itemId: lineItemId,
          location: lineLocation,
          subLocation: lineSubLocation,
          boxes: Number(lineBoxes),
          packets: Number(linePackets),
        }),
      });
      setCountData(updated);
      showMessage('ok', 'Inventory count line saved and Food Cost % recalculated.');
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

  /** Save a whole storage area in one request. Blank rows are skipped; zero removes a line. */
  async function handleSaveBatch() {
    if (!countData || !batchArea) return;
    const lines = Object.entries(batchQty)
      .filter(([, q]) => q.boxes !== '' || q.packets !== '')
      .map(([itemId, q]) => ({
        itemId,
        location: batchArea,
        subLocation: batchSub,
        boxes: Number(q.boxes || 0),
        packets: Number(q.packets || 0),
      }));
    if (lines.length === 0) {
      showMessage('err', 'Enter at least one quantity.');
      return;
    }
    try {
      setCountData(
        await apiFetch(`/inventory/count/${countData.id}/lines/batch`, { method: 'PUT', body: JSON.stringify({ lines }) }),
      );
      setBatchQty({});
      showMessage('ok', `${lines.length} line(s) saved for ${batchArea}${batchSub ? ' › ' + batchSub : ''}.`);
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

  const selectedItemObj = items.find((i) => i.id === lineItemId);
  const filteredLines = (countData?.lines || []).filter((l: any) =>
    areaFilter === 'ALL' ? true : l.location === areaFilter,
  );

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
            <option value={10}>October 2026 (Locked Prior Month)</option>
            <option value={11}>November 2026 (Active Month)</option>
            <option value={12}>December 2026</option>
          </select>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: MONTHLY INVENTORY COUNT & FOOD COST % (to 2.15) */}
      {/* =================================================================== */}
      {subTab === 'COUNT' && countData && (
        <div className="space-y-6">
          {/* Monthly Food Cost Formula Card (Section 7.3) */}
          <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-amber-400">
                  Monthly Food Cost &amp; Inventory Valuation — {countData.store?.name} (Month{' '}
                  {countData.month}/{countData.year})
                </h2>
                <p className="text-xs text-slate-400">
                  Formula: (Opening Inventory + Net Food Purchases − Closing Inventory) ÷
                  Monthly Sales
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold text-amber-300">
                  Status: {countData.status === 'LOCKED' ? 'CLOSED' : countData.status}
                </span>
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

          {/* Count Entry Form & Counted By Signatures */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Storage Area Count Sheet (Box + Packet / Produce Case + Partial)
                </h3>
                <p className="text-xs text-slate-500">
                  Boxes accept whole or .25 / .50 / .75. Packets automatically divide by Pack Qty
                  (Total Cases = Boxes + Packets ÷ Pack Qty).
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['ALL', 'Freezer', 'Cooler', 'Dry Storage', 'Kitchen', 'Server Aisle', 'Produce'].map(
                  (loc) => (
                    <button
                      key={loc}
                      onClick={() => setAreaFilter(loc)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        areaFilter === loc
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {loc}
                    </button>
                  ),
                )}
              </div>
            </div>

            {countData.status === 'LOCKED' && (
              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                <Lock className="w-4 h-4" /> This month is closed{countData.closedAt ? ` (${fmtDate(countData.closedAt)})` : ''}. Reopen it to make corrections.
              </div>
            )}

            {/* Whole-area batch entry */}
            {countData.status !== 'LOCKED' && (
              <div className="no-print p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mr-auto">
                    <Layers className="w-4 h-4 text-amber-500" /> Count a whole area at once
                  </div>
                  <select
                    value={batchArea}
                    onChange={(e) => {
                      setBatchArea(e.target.value);
                      setBatchQty({});
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                  >
                    <option value="">Choose area…</option>
                    {['Freezer', 'Cooler', 'Dry Storage', 'Kitchen', 'Server Aisle', 'Produce'].map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  <input
                    value={batchSub}
                    onChange={(e) => setBatchSub(e.target.value)}
                    placeholder="Sub-location (e.g. Walk-in Shelf 2)"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs w-56"
                  />
                  <button type="button" onClick={handleSaveBatch} disabled={!batchArea} className={btnPrimary}>
                    Save area
                  </button>
                </div>
                {batchArea && (
                  <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg bg-white">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600 uppercase sticky top-0">
                        <tr>
                          <th className="py-1.5 px-2 text-left">Item</th>
                          <th className="py-1.5 px-2 text-right">On sheet</th>
                          <th className="py-1.5 px-2 w-24">Boxes</th>
                          <th className="py-1.5 px-2 w-24">Packets</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items
                          .filter((i) => i.active && (i.homeArea === batchArea || (batchArea === 'Kitchen' || batchArea === 'Server Aisle')))
                          .map((i) => {
                            const existing = (countData.lines || []).find(
                              (l: any) => l.itemId === i.id && l.location === batchArea && (l.subLocation || '') === batchSub.trim(),
                            );
                            const q = batchQty[i.id] || { boxes: '', packets: '' };
                            return (
                              <tr key={i.id}>
                                <td className="py-1 px-2">
                                  <span className="font-mono text-slate-400 mr-1">{i.vendorItemNo}</span>
                                  {i.description}
                                </td>
                                <td className="py-1 px-2 text-right text-slate-500">
                                  {existing ? `${existing.boxes} / ${existing.packets}` : '—'}
                                </td>
                                <td className="py-1 px-2">
                                  <input
                                    type="number"
                                    step="0.25"
                                    min={0}
                                    value={q.boxes}
                                    onChange={(e) => setBatchQty({ ...batchQty, [i.id]: { ...q, boxes: e.target.value } })}
                                    className="w-full px-1.5 py-1 rounded border border-amber-300 text-xs font-bold"
                                  />
                                </td>
                                <td className="py-1 px-2">
                                  <input
                                    type="number"
                                    step="1"
                                    min={0}
                                    value={q.packets}
                                    onChange={(e) => setBatchQty({ ...batchQty, [i.id]: { ...q, packets: e.target.value } })}
                                    className="w-full px-1.5 py-1 rounded border border-amber-300 text-xs font-bold"
                                  />
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Yellow-Cell Count Entry Form */}
            {countData.status !== 'LOCKED' && (
            <form
              onSubmit={handleSaveCountLine}
              className="no-print grid sm:grid-cols-6 gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200"
            >
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Select Item (McLane or Produce)
                </label>
                <select
                  value={lineItemId}
                  onChange={(e) => setLineItemId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                >
                  {items
                    .filter((i) => i.active)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        [{i.vendorItemNo}] {i.description} ({i.uom} @ ${i.casePrice})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Count Location
                </label>
                <select
                  value={lineLocation}
                  onChange={(e) => setLineLocation(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold"
                >
                  <option value="Freezer">Freezer</option>
                  <option value="Cooler">Cooler</option>
                  <option value="Dry Storage">Dry Storage</option>
                  <option value="Kitchen">Kitchen Line</option>
                  <option value="Server Aisle">Server Aisle</option>
                  <option value="Produce">Produce Walk-In</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Sub-location</label>
                <input
                  value={lineSubLocation}
                  onChange={(e) => setLineSubLocation(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {selectedItemObj?.homeArea === 'Produce'
                    ? 'Whole Cases'
                    : 'Boxes (Whole / .25 / .50 / .75)'}
                </label>
                <input
                  type="number"
                  step="0.25"
                  required
                  value={lineBoxes}
                  onChange={(e) => setLineBoxes(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border-2 border-amber-400 bg-white text-xs font-bold"
                />
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    {selectedItemObj?.homeArea === 'Produce'
                      ? `Partials (${selectedItemObj?.partialUnit || 'DZ'} @ $${selectedItemObj?.partialPrice || 0})`
                      : `Packets (÷ ${selectedItemObj?.packQty || 1})`}
                  </label>
                  <input
                    type="number"
                    step="1"
                    required
                    value={linePackets}
                    onChange={(e) => setLinePackets(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border-2 border-amber-400 bg-white text-xs font-bold"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs h-[36px]"
                >
                  Save Line
                </button>
              </div>
            </form>
            )}

            {/* Count Lines Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">Item #</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3">UOM / Pack</th>
                    <th className="py-2.5 px-3 text-right">Case Price</th>
                    <th className="py-2.5 px-3 text-right">Boxes / Cases</th>
                    <th className="py-2.5 px-3 text-right">Packets / Partials</th>
                    <th className="py-2.5 px-3 text-right">Total Cases</th>
                    <th className="py-2.5 px-3 text-right">Extended Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredLines.map((l: any) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold">
                        {l.location}
                        {l.subLocation && <div className="text-[10px] font-normal text-slate-500">{l.subLocation}</div>}
                      </td>
                      <td className="py-2.5 px-3 font-mono">{l.item?.vendorItemNo}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {l.item?.description}
                      </td>
                      <td className="py-2.5 px-3">
                        {l.item?.uom} (Pack {l.item?.packQty})
                        {l.item?.partialUnit && (
                          <span className="ml-1 text-[10px] text-emerald-700 font-semibold">
                            · Partial: {l.item.partialUnit} @ ${l.item.partialPrice}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">{fmtCurrency(l.item?.casePrice)}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{l.boxes}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{l.packets}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-blue-700">
                        {l.totalCases}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        {fmtCurrency(l.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Counted By Signatures per Storage Area */}
            <div className="pt-4 border-t border-slate-200 grid sm:grid-cols-5 gap-3 items-end">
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
                  Counted By — Cooler *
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
        </div>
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


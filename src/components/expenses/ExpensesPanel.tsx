import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  DollarSign,
  Loader2,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import { receiptScannerService } from '../../services/receiptScannerService';
import type { ReceiptItem, Trip } from '../../types/travel';
import { ModalDialog } from '../ui/ModalDialog';

interface ExpensesPanelProps {
  trip: Trip;
}

interface DraftItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export const ExpensesPanel: React.FC<ExpensesPanelProps> = ({ trip }) => {
  const { currentUser, addExpenseReceipt, deleteExpenseReceipt, toggleItemMemberShare } =
    useTrips();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  // Draft state for FR-039 & FR-040 (review, edit, add, remove before saving)
  const [draftTitle, setDraftTitle] = useState('');
  const [draftMerchant, setDraftMerchant] = useState('');
  const [draftDate, setDraftDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftPaidBy, setDraftPaidBy] = useState(currentUser.id);
  const [draftPreviewUrl, setDraftPreviewUrl] = useState<string | undefined>(undefined);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  const startScan = async (file: File | null, preset?: 'ramen' | 'izakaya' | 'cafe') => {
    setScanning(true);
    let previewUrl: string | undefined;
    if (file) {
      previewUrl = URL.createObjectURL(file);
    }
    try {
      const scanned = await receiptScannerService.scanReceiptImage(file, preset);
      setDraftTitle(scanned.merchant);
      setDraftMerchant(scanned.merchant);
      setDraftDate(scanned.date);
      setDraftPaidBy(currentUser.id);
      setDraftPreviewUrl(previewUrl);
      setDraftItems(
        scanned.items.map((it, idx) => ({
          id: `draft-${idx}-${Date.now()}`,
          name: it.name,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        }))
      );
      setReviewOpen(true);
    } finally {
      setScanning(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void startScan(file);
    }
    e.target.value = '';
  };

  const handleOpenManualExpense = () => {
    setDraftTitle('');
    setDraftMerchant('');
    setDraftDate(new Date().toISOString().slice(0, 10));
    setDraftPaidBy(currentUser.id);
    setDraftPreviewUrl(undefined);
    setDraftItems([{ id: `draft-0-${Date.now()}`, name: '', quantity: 1, unitPrice: 0 }]);
    setReviewOpen(true);
  };

  const handleSaveReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems: ReceiptItem[] = draftItems
      .filter((it) => it.name.trim().length > 0)
      .map((it, i) => ({
        id: `ri-${Date.now()}-${i}`,
        name: it.name.trim(),
        quantity: Math.max(1, it.quantity),
        unitPrice: Math.max(0, it.unitPrice),
        // Default: assign all current trip members so splitting works immediately; members can toggle freely
        assignedMemberIds: trip.members.map((m) => m.userId),
      }));

    if (validItems.length === 0) return;

    addExpenseReceipt(trip.id, {
      title: draftTitle.trim() || draftMerchant.trim() || 'Shared Receipt',
      merchant: draftMerchant.trim() || draftTitle.trim() || 'Receipt',
      date: draftDate,
      currency: 'USD',
      paidByUserId: draftPaidBy,
      imagePreviewUrl: draftPreviewUrl,
      items: validItems,
    });
    setReviewOpen(false);
  };

  // Calculate per-member totals owed & paid (FR-043, FR-044, FR-045)
  const summary = useMemo(() => {
    const owedByMember = new Map<string, number>();
    const paidByMember = new Map<string, number>();
    let grandTotal = 0;

    for (const m of trip.members) {
      owedByMember.set(m.userId, 0);
      paidByMember.set(m.userId, 0);
    }

    for (const exp of trip.expenses) {
      let receiptTotal = 0;
      for (const item of exp.items) {
        const lineTotal = item.quantity * item.unitPrice;
        receiptTotal += lineTotal;
        const count = item.assignedMemberIds.length;
        if (count > 0) {
          const share = lineTotal / count;
          for (const uid of item.assignedMemberIds) {
            owedByMember.set(uid, (owedByMember.get(uid) ?? 0) + share);
          }
        }
      }
      grandTotal += receiptTotal;
      paidByMember.set(exp.paidByUserId, (paidByMember.get(exp.paidByUserId) ?? 0) + receiptTotal);
    }

    return { owedByMember, paidByMember, grandTotal };
  }, [trip.expenses, trip.members]);

  return (
    <div className="space-y-6">
      {/* Top Action & Receipt Scanner Bar (FR-037, FR-038) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-sky-600" />
            Shared Expenses &amp; Receipt Scanner
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Snap or upload a receipt to extract items automatically, then tap members on each item to
            split equally.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 shadow-xs disabled:opacity-50"
          >
            {scanning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            {scanning ? 'Scanning Receipt...' : 'Scan / Upload Receipt'}
          </button>

          <button
            type="button"
            disabled={scanning}
            onClick={() => void startScan(null, 'izakaya')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            Try Sample Receipt
          </button>

          <button
            type="button"
            onClick={handleOpenManualExpense}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <Plus className="w-3.5 h-3.5" />
            Manual Entry
          </button>
        </div>
      </div>

      {/* Member Totals & Expense Breakdown Summary (FR-044, FR-045) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 text-white p-4 flex flex-col justify-between">
          <span className="text-xs text-slate-300 font-medium flex items-center gap-1.5">
            <DollarSign className="w-4 h-4 text-sky-400" /> Total Trip Expenses
          </span>
          <div className="mt-2">
            <p className="text-2xl font-bold">${summary.grandTotal.toFixed(2)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Across {trip.expenses.length} {trip.expenses.length === 1 ? 'receipt' : 'receipts'}
            </p>
          </div>
        </div>

        {trip.members.map((member) => {
          const owed = summary.owedByMember.get(member.userId) ?? 0;
          const paid = summary.paidByMember.get(member.userId) ?? 0;
          const net = paid - owed;
          return (
            <div
              key={member.userId}
              className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col justify-between"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-xl text-xs font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: member.avatarColor }}
                >
                  {member.initials}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {member.name}
                    {member.userId === currentUser.id && (
                      <span className="text-xs font-normal text-slate-400"> (You)</span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500">Paid: ${paid.toFixed(2)}</p>
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-baseline justify-between">
                <span className="text-xs text-slate-500">Share owed:</span>
                <span className="text-base font-bold text-slate-900">${owed.toFixed(2)}</span>
              </div>
              <p
                className={`text-[11px] font-semibold mt-1 ${
                  net > 0.01
                    ? 'text-emerald-600'
                    : net < -0.01
                    ? 'text-orange-600'
                    : 'text-slate-400'
                }`}
              >
                {net > 0.01
                  ? `Gets back $${net.toFixed(2)}`
                  : net < -0.01
                  ? `Owes group $${Math.abs(net).toFixed(2)}`
                  : 'Settled up'}
              </p>
            </div>
          );
        })}
      </div>

      {/* Receipts & Itemized Split List (FR-041, FR-042, FR-043, FR-045) */}
      {trip.expenses.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center">
          <Upload className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No receipts logged yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Upload a receipt photo or click <strong>Try Sample Receipt</strong> to test automatic
            extraction and itemized splitting.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {trip.expenses.map((exp) => {
            const payer = trip.members.find((m) => m.userId === exp.paidByUserId);
            const receiptTotal = exp.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);

            return (
              <div
                key={exp.id}
                className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs"
              >
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">{exp.title}</h3>
                    <p className="text-xs text-slate-500">
                      {exp.date} · Paid by <strong>{payer?.name ?? 'Member'}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold text-sky-700">
                      ${receiptTotal.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteExpenseReceipt(trip.id, exp.id)}
                      aria-label={`Delete ${exp.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {exp.items.map((item) => {
                    const lineTotal = item.quantity * item.unitPrice;
                    const splitCount = item.assignedMemberIds.length;
                    const perPerson = splitCount > 0 ? lineTotal / splitCount : 0;

                    return (
                      <div
                        key={item.id}
                        className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-400">
                              {item.quantity}×
                            </span>
                            <span className="text-sm font-medium text-slate-900">{item.name}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            ${item.unitPrice.toFixed(2)} each · Line total:{' '}
                            <strong className="text-slate-700">${lineTotal.toFixed(2)}</strong>
                            {splitCount > 0 ? (
                              <span className="text-sky-600 font-semibold">
                                {' '}
                                · ${perPerson.toFixed(2)} / person
                              </span>
                            ) : (
                              <span className="text-rose-600 font-semibold"> · Unassigned</span>
                            )}
                          </p>
                        </div>

                        {/* Member share toggles (FR-041 & FR-042) */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-slate-400 mr-1 hidden sm:block" />
                          {trip.members.map((m) => {
                            const selected = item.assignedMemberIds.includes(m.userId);
                            return (
                              <button
                                key={m.userId}
                                type="button"
                                onClick={() =>
                                  toggleItemMemberShare(trip.id, exp.id, item.id, m.userId)
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                                  selected
                                    ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                                    : 'bg-white text-slate-500 border-slate-200 hover:border-sky-300'
                                }`}
                              >
                                {selected && <Check className="w-3 h-3" />}
                                {m.name.split(' ')[0]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Review & Edit Scanned Receipt Modal (FR-039 & FR-040) */}
      <ModalDialog
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review & Edit Receipt Items"
        subtitle="Verify extracted items, adjust quantities or prices, or add/remove rows before saving."
        maxWidthClass="w-[min(94vw,42rem)]"
      >
        <form onSubmit={handleSaveReceipt} className="space-y-4">
          {draftPreviewUrl && (
            <div className="rounded-xl overflow-hidden border border-slate-200 max-h-40 bg-slate-100 flex justify-center">
              <img
                src={draftPreviewUrl}
                alt="Uploaded receipt preview"
                className="object-contain max-h-40"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Receipt Title / Merchant
              </label>
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  setDraftMerchant(e.target.value);
                }}
                placeholder="e.g., Ichiran Ramen Dinner"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Paid By</label>
            <select
              value={draftPaidBy}
              onChange={(e) => setDraftPaidBy(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {trip.members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                Extracted Items ({draftItems.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    { id: `draft-${Date.now()}`, name: '', quantity: 1, unitPrice: 0 },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {draftItems.map((it) => (
                <div
                  key={it.id}
                  className="grid grid-cols-12 gap-1.5 sm:gap-2 items-center"
                >
                  <input
                    type="text"
                    value={it.name}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row) =>
                          row.id === it.id ? { ...row, name: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Item name"
                    className="col-span-12 sm:col-span-6 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    required
                  />
                  <input
                    type="number"
                    min={1}
                    value={it.quantity}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row) =>
                          row.id === it.id
                            ? { ...row, quantity: Number(e.target.value) || 1 }
                            : row
                        )
                      )
                    }
                    aria-label="Quantity"
                    className="col-span-4 sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-center"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={it.unitPrice}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row) =>
                          row.id === it.id
                            ? { ...row, unitPrice: Number(e.target.value) || 0 }
                            : row
                        )
                      )
                    }
                    aria-label="Unit price"
                    className="col-span-6 sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) => prev.filter((row) => row.id !== it.id))
                    }
                    aria-label="Remove item"
                    className="col-span-2 sm:col-span-1 p-1 text-slate-400 hover:text-rose-600 flex justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm font-bold text-slate-900">
              <span>Estimated Total</span>
              <span>
                $
                {draftItems
                  .reduce((sum, it) => sum + it.quantity * it.unitPrice, 0)
                  .toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700"
            >
              Save to Shared Expenses
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

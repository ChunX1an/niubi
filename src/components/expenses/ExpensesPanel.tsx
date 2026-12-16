import React, { useMemo, useState } from 'react';
import {
  Check,
  DollarSign,
  Edit3,
  Plus,
  Receipt,
  Trash2,
  Users,
} from 'lucide-react';
import { useTrips } from '../../context/TripContext';
import type { ExpenseReceipt, ReceiptItem, Trip } from '../../types/travel';
import { ModalDialog } from '../ui/ModalDialog';

interface ExpensesPanelProps {
  trip: Trip;
}

interface DraftItem {
  id: string;
  name: string;
  quantity: string;
  unitPrice: string;
  assignedMemberIds?: string[];
}

function parseQty(val: string): number {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function parsePrice(val: string): number {
  const n = Number.parseFloat(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export const ExpensesPanel: React.FC<ExpensesPanelProps> = ({ trip }) => {
  const {
    currentUser,
    addExpenseReceipt,
    updateExpenseReceipt,
    deleteExpenseReceipt,
    toggleItemMemberShare,
  } = useTrips();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseReceipt | null>(null);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftDate, setDraftDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftPaidBy, setDraftPaidBy] = useState(currentUser.id);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  const handleOpenAddExpense = () => {
    setEditingExpense(null);
    setDraftTitle('');
    setDraftDate(new Date().toISOString().slice(0, 10));
    setDraftPaidBy(currentUser.id);
    setDraftItems([{ id: `draft-0-${Date.now()}`, name: '', quantity: '1', unitPrice: '' }]);
    setModalOpen(true);
  };

  const handleOpenEditExpense = (exp: ExpenseReceipt) => {
    setEditingExpense(exp);
    setDraftTitle(exp.title);
    setDraftDate(exp.date);
    setDraftPaidBy(exp.paidByUserId);
    setDraftItems(
      exp.items.map((it) => ({
        id: it.id,
        name: it.name,
        quantity: String(it.quantity),
        unitPrice: String(it.unitPrice),
        assignedMemberIds: it.assignedMemberIds,
      }))
    );
    setModalOpen(true);
  };

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems: ReceiptItem[] = draftItems
      .filter((it) => it.name.trim().length > 0)
      .map((it, i) => ({
        id: editingExpense && !it.id.startsWith('draft-') ? it.id : `ri-${Date.now()}-${i}`,
        name: it.name.trim(),
        quantity: parseQty(it.quantity),
        unitPrice: parsePrice(it.unitPrice),
        assignedMemberIds: it.assignedMemberIds ?? trip.members.map((m) => m.userId),
      }));

    if (validItems.length === 0) return;

    if (editingExpense) {
      updateExpenseReceipt(trip.id, {
        ...editingExpense,
        title: draftTitle.trim() || 'Shared Expense',
        merchant: draftTitle.trim() || 'Shared Expense',
        date: draftDate,
        paidByUserId: draftPaidBy,
        items: validItems,
      });
    } else {
      addExpenseReceipt(trip.id, {
        title: draftTitle.trim() || 'Shared Expense',
        merchant: draftTitle.trim() || 'Shared Expense',
        date: draftDate,
        currency: 'USD',
        paidByUserId: draftPaidBy,
        items: validItems,
      });
    }
    setEditingExpense(null);
    setModalOpen(false);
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
      {/* Top Action Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-sky-600 shrink-0" />
            Shared Expenses
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Add trip expenses and tap member names on each item to split costs equally.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddExpense}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700 shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Expense
        </button>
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
              Across {trip.expenses.length} {trip.expenses.length === 1 ? 'expense' : 'expenses'}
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

      {/* Expenses & Itemized Split List (FR-041, FR-042, FR-043, FR-045) */}
      {trip.expenses.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center">
          <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">No expenses logged yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Click <strong>Add Expense</strong> to enter items and split them among trip members.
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
                <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 text-sm break-words">{exp.title}</h3>
                    <p className="text-xs text-slate-500">
                      {exp.date} · Paid by <strong>{payer?.name ?? 'Member'}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-base font-bold text-sky-700 mr-1">
                      ${receiptTotal.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenEditExpense(exp)}
                      aria-label={`Edit ${exp.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-sky-700 hover:bg-sky-50"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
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
                        className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-400">
                              {item.quantity}×
                            </span>
                            <span className="text-sm font-medium text-slate-900 break-words">
                              {item.name}
                            </span>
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

      {/* Add / Edit Shared Expense Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        title={editingExpense ? 'Edit Shared Expense' : 'Add Shared Expense'}
        subtitle="Update the title, payer, or any item's quantity and price."
        maxWidthClass="w-[min(94vw,42rem)]"
      >
        <form onSubmit={handleSaveExpense} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expense Title / Place
              </label>
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="e.g., Dinner at Jonker Street"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Paid By</label>
            <select
              value={draftPaidBy}
              onChange={(e) => setDraftPaidBy(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                Items ({draftItems.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    { id: `draft-${Date.now()}`, name: '', quantity: '1', unitPrice: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>

            {/* Column Headers (desktop) */}
            <div className="hidden sm:grid grid-cols-12 gap-2 px-1 text-[11px] font-semibold text-slate-400">
              <span className="col-span-6">Item Name</span>
              <span className="col-span-2 text-center">Qty</span>
              <span className="col-span-3">Unit Price</span>
              <span className="col-span-1" />
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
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
                    className="col-span-12 sm:col-span-6 px-2.5 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={it.quantity}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (/^\d*$/.test(raw)) {
                        setDraftItems((prev) =>
                          prev.map((row) =>
                            row.id === it.id ? { ...row, quantity: raw } : row
                          )
                        );
                      }
                    }}
                    placeholder="Qty"
                    aria-label="Quantity"
                    className="col-span-4 sm:col-span-2 px-2 py-2 rounded-lg border border-slate-300 text-xs text-center focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={it.unitPrice}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (/^\d*\.?\d*$/.test(raw)) {
                        setDraftItems((prev) =>
                          prev.map((row) =>
                            row.id === it.id ? { ...row, unitPrice: raw } : row
                          )
                        );
                      }
                    }}
                    placeholder="0.00"
                    aria-label="Unit price"
                    className="col-span-6 sm:col-span-3 px-2.5 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                    required
                  />
                  <button
                    type="button"
                    disabled={draftItems.length <= 1}
                    onClick={() =>
                      setDraftItems((prev) => prev.filter((row) => row.id !== it.id))
                    }
                    aria-label="Remove item"
                    className="col-span-2 sm:col-span-1 p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 flex justify-center"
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
                  .reduce((sum, it) => sum + parseQty(it.quantity) * parsePrice(it.unitPrice), 0)
                  .toFixed(2)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-sky-600 text-white hover:bg-sky-700"
            >
              {editingExpense ? 'Save Changes' : 'Save Expense'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

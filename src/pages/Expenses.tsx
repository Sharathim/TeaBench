import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { addExpense, deleteExpense } from '../data/actions';
import { useExpenses } from '../data/queries';
import { useMoney, useShop } from '../data/shop';
import { showToast } from '../data/toasts';
import { addMonths, dayLabel, monthAndYear, monthOf } from '../lib/dates';
import { parseNumber, round2 } from '../lib/money';
import type { Expense } from '../lib/types';
import { NumberField, PeriodStepper, TextField } from '../ui/fields';
import { useToday } from '../ui/hooks';
import { Bones, EmptyState, PageHeader } from '../ui/layout';
import { Sheet } from '../ui/Sheet';
import './expenses.css';

const CATEGORIES = ['Rent', 'Salary', 'Electricity', 'Gas', 'Repairs', 'Transport', 'Other'];

export default function Expenses() {
  const today = useToday();
  const { uid } = useShop();
  const money = useMoney();
  const [month, setMonth] = useState(monthOf(today));
  const [adding, setAdding] = useState(false);
  const { data: expenses, loading } = useExpenses(month);
  const total = round2(expenses?.reduce((sum, expense) => sum + expense.amount, 0) ?? 0);

  const remove = (expense: Expense) => {
    deleteExpense(uid, expense);
    showToast(`${expense.category} of ${money(expense.amount)} deleted`, {
      action: { label: 'Undo', run: () => addExpense(uid, { amount: expense.amount, category: expense.category, note: expense.note, day: expense.day }) },
    });
  };

  return (
    <>
      <PageHeader title="Expenses">
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus size={20} /> Add expense
        </button>
      </PageHeader>
      <div className="toolbar">
        <PeriodStepper
          title={monthAndYear(month)}
          onPrevious={() => setMonth(addMonths(month, -1))}
          onNext={month < monthOf(today) ? () => setMonth(addMonths(month, 1)) : undefined}
        />
        <p className="expenses-total">
          <span className="muted">Total</span> <strong>{expenses ? money(total) : '\u00A0'}</strong>
        </p>
      </div>
      <section className="card">
        {!expenses ? (
          <Bones rows={4} height={44} />
        ) : expenses.length === 0 ? (
          <EmptyState title="No expenses this month">
            Add costs like rent, salary and electricity, so your reports can show what you really keep.
          </EmptyState>
        ) : (
          <ul className={loading ? 'expenses is-loading' : 'expenses'}>
            {expenses.map((expense) => (
              <li key={expense.id}>
                <span>
                  <strong>{expense.category}</strong>
                  {expense.note && <span className="muted">: {expense.note}</span>}
                  <span className="small muted">{dayLabel(expense.day, today)}</span>
                </span>
                <strong className="num">{money(expense.amount)}</strong>
                <button type="button" className="icon-btn" onClick={() => remove(expense)} aria-label={`Delete ${expense.category}`}>
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {adding && (
        <ExpenseForm
          today={today}
          onClose={() => setAdding(false)}
          onSaved={(day) => {
            setMonth(monthOf(day));
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function ExpenseForm({ today, onClose, onSaved }: { today: string; onClose: () => void; onSaved: (day: string) => void }) {
  const { uid } = useShop();
  const money = useMoney();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0] ?? 'Other');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(today);
  const [error, setError] = useState<string>();

  const save = () => {
    const value = parseNumber(amount);
    if (value === null || Number.isNaN(value) || value <= 0) {
      setError('Enter an amount above 0.');
      return;
    }
    addExpense(uid, { amount: round2(value), category, note: note.trim(), day });
    showToast(`${category} of ${money(value)} saved`);
    onSaved(day);
  };

  return (
    <Sheet
      title="Add expense"
      onClose={onClose}
      onSubmit={save}
      guarded={amount !== ''}
      footer={
        <button type="submit" className="btn btn-primary">
          Save expense
        </button>
      }
    >
      <div className="form-grid">
        <NumberField
          label="Amount"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            setError(undefined);
          }}
          error={error}
          prefix={money(0).replace(/[\d.,\s]/g, '')}
          data-autofocus
        />
        <div className="field">
          <span className="field-label" id="expense-for">
            What was it for?
          </span>
          <div className="chips expense-kinds" role="group" aria-labelledby="expense-for">
            {CATEGORIES.map((name) => (
              <button key={name} type="button" className="chip" aria-pressed={category === name} onClick={() => setCategory(name)}>
                {name}
              </button>
            ))}
          </div>
        </div>
        <TextField label="Note" optional value={note} onChange={setNote} />
        <TextField label="Date" type="date" value={day} max={today} onChange={(value) => value && setDay(value)} />
        <p className="field-hint">
          Do not add milk, tea or snacks here. They are already in the making amount of each item.
        </p>
      </div>
    </Sheet>
  );
}

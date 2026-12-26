import { documentId, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import type { Query, QueryDocumentSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { addDays, daysInMonth, toDate } from '../lib/dates';
import type { Summary } from '../lib/types';
import { explain, shopCollection, stockLog, toBill, toExpense, toStockChange, toSummary } from './refs';
import { useShop } from './shop';
import { showToast } from './toasts';

interface Live<T> {
  /** While a new selection loads, this still holds the last one so the screen does not flash empty. */
  data: T | undefined;
  /** When the data arrived. Reports use it to compare "so far today" with yesterday. */
  at: Date | undefined;
  loading: boolean;
}

function useLive<T>(source: Query, convert: (snapshot: QueryDocumentSnapshot) => T): Live<T[]> {
  const [result, setResult] = useState<{ source: Query; data: T[]; at: Date }>();
  useEffect(
    () =>
      onSnapshot(
        source,
        (snapshot) => setResult({ source, data: snapshot.docs.map(convert), at: new Date() }),
        (error) => {
          console.error(error);
          showToast(`This could not be loaded. ${explain(error)}`, { tone: 'error' });
          setResult({ source, data: [], at: new Date() });
        },
      ),
    [source, convert],
  );
  return { data: result?.data, at: result?.at, loading: result?.source !== source };
}

/** Running totals between two days, or two months, by id. */
export function useSummaries(kind: 'days' | 'months', from: string, to: string): Live<Map<string, Summary>> {
  const { uid } = useShop();
  const source = useMemo(
    () => query(shopCollection(uid, kind), where(documentId(), '>=', from), where(documentId(), '<=', to)),
    [uid, kind, from, to],
  );
  const { data, at, loading } = useLive(source, toSummary);
  const byId = useMemo(() => data && new Map(data.map((summary) => [summary.id, summary])), [data]);
  return { data: byId, at, loading };
}

export function useBills(day: string) {
  const { uid } = useShop();
  const source = useMemo(
    () =>
      query(
        shopCollection(uid, 'bills'),
        where('at', '>=', toDate(day)),
        where('at', '<', toDate(addDays(day, 1))),
        orderBy('at', 'desc'),
      ),
    [uid, day],
  );
  return useLive(source, toBill);
}

export function useRecentBills(count: number) {
  const { uid } = useShop();
  const source = useMemo(() => query(shopCollection(uid, 'bills'), orderBy('at', 'desc'), limit(count)), [uid, count]);
  return useLive(source, toBill);
}

export function useBillsByNumber(no: number) {
  const { uid } = useShop();
  const source = useMemo(() => query(shopCollection(uid, 'bills'), where('no', '==', no), limit(5)), [uid, no]);
  return useLive(source, toBill);
}

export function useExpenses(month: string) {
  const { uid } = useShop();
  const source = useMemo(
    () =>
      query(
        shopCollection(uid, 'expenses'),
        where('day', '>=', `${month}-01`),
        where('day', '<=', `${month}-${daysInMonth(month)}`),
        orderBy('day', 'desc'),
      ),
    [uid, month],
  );
  return useLive(source, toExpense);
}

export function useStockLog(itemId: string) {
  const { uid } = useShop();
  const source = useMemo(() => query(stockLog(uid, itemId), orderBy('at', 'desc'), limit(6)), [uid, itemId]);
  return useLive(source, toStockChange);
}

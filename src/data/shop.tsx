import { onSnapshot, query, where } from 'firebase/firestore';
import type { FirestoreError } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { formatMoney } from '../lib/money';
import { compareNames } from '../lib/stock';
import { DEFAULT_SHOP } from '../lib/types';
import type { Item, Shop } from '../lib/types';
import type { User } from './auth';
import { shopCollection, shopRef, toItem } from './refs';

interface ShopValue {
  uid: string;
  email: string;
  shop: Shop;
  /** False while the server cannot be reached. Changes are kept on this device and sent later. */
  online: boolean;
}

interface ItemsValue {
  items: Item[];
  byId: ReadonlyMap<string, Item>;
}

const ShopContext = createContext<ShopValue | null>(null);
const ItemsContext = createContext<ItemsValue | null>(null);

function useRequired<T>(value: T | null): T {
  if (value === null) throw new Error('This component must be inside ShopProvider');
  return value;
}

export const useShop = () => useRequired(useContext(ShopContext));
export const useItems = () => useRequired(useContext(ItemsContext));

/** Formats amounts in the shop's currency. */
export function useMoney() {
  const { currency } = useShop().shop;
  return useMemo(() => (amount: number) => formatMoney(amount, currency), [currency]);
}

const sameValues = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

interface Props {
  user: User;
  children: ReactNode;
  waiting: ReactNode;
  problem: (error: FirestoreError) => ReactNode;
}

export function ShopProvider({ user, children, waiting, problem }: Props) {
  const { uid, email } = user;
  const [shop, setShop] = useState<Shop | null>(null);
  const [online, setOnline] = useState(true);
  const [items, setItems] = useState<ItemsValue | null>(null);
  const [error, setError] = useState<FirestoreError | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onSnapshot(
      shopRef(uid),
      { includeMetadataChanges: true },
      (snapshot) => {
        const next: Shop = { ...DEFAULT_SHOP, ...snapshot.data() };
        // Keep the same object when nothing changed, so the screens that use it do not redraw.
        setShop((previous) => (previous && sameValues(previous, next) ? previous : next));

        // Every start shows this device's own copy first, so only a longer wait means there is no connection.
        if (snapshot.metadata.fromCache) {
          timer ??= setTimeout(() => setOnline(false), 4000);
        } else {
          clearTimeout(timer);
          timer = undefined;
          setOnline(true);
        }
      },
      setError,
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [uid]);

  useEffect(() => {
    const byId = new Map<string, Item>();
    return onSnapshot(
      query(shopCollection(uid, 'items'), where('archived', '==', false)),
      (snapshot) => {
        // Only changed items are rebuilt. The rest keep their identity, so their tiles skip redrawing.
        for (const change of snapshot.docChanges()) {
          if (change.type === 'removed') byId.delete(change.doc.id);
          else byId.set(change.doc.id, toItem(change.doc));
        }
        setItems({ byId: new Map(byId), items: [...byId.values()].sort((a, b) => compareNames(a.name, b.name)) });
      },
      setError,
    );
  }, [uid]);

  const value = useMemo(() => shop && { uid, email, shop, online }, [uid, email, shop, online]);

  if (error) return problem(error);
  if (!value || !items) return waiting;
  return (
    <ShopContext value={value}>
      <ItemsContext value={items}>{children}</ItemsContext>
    </ShopContext>
  );
}

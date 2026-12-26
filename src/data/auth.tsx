import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { auth } from '../lib/firebase';
import { DEFAULT_SHOP } from '../lib/types';
import { saveShop } from './actions';
import { openCart } from './cart';

export interface User {
  uid: string;
  email: string;
}

/** undefined while checking, null when signed out */
const UserContext = createContext<User | null | undefined>(undefined);
export const useUser = () => useContext(UserContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>();

  useEffect(() => {
    if (auth) {
      return onAuthStateChanged(auth, (next) => {
        if (next) openCart(next.uid);
        setUser(next ? { uid: next.uid, email: next.email ?? '' } : null);
      });
    }
    let active = true;
    void import('./demo').then(({ prepareDemo }) => {
      prepareDemo();
      openCart('demo');
      if (active) setUser({ uid: 'demo', email: 'Demo mode' });
    });
    return () => {
      active = false;
    };
  }, []);

  return <UserContext value={user}>{children}</UserContext>;
}

function requireAuth() {
  if (!auth) throw new Error('Accounts are not available in demo mode');
  return auth;
}

export async function signIn(email: string, password: string) {
  await signInWithEmailAndPassword(requireAuth(), email, password);
}

export async function signUp(shopName: string, email: string, password: string) {
  const { user } = await createUserWithEmailAndPassword(requireAuth(), email, password);
  saveShop(user.uid, { ...DEFAULT_SHOP, name: shopName });
}

export const sendReset = (email: string) => sendPasswordResetEmail(requireAuth(), email);
export const signOut = () => firebaseSignOut(requireAuth());

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'That email or password is not right. Check both and try again.',
  'auth/user-not-found': 'That email or password is not right. Check both and try again.',
  'auth/wrong-password': 'That email or password is not right. Check both and try again.',
  'auth/invalid-email': 'Enter a full email address, like name@example.com.',
  'auth/email-already-in-use': 'This email already has an account. Sign in instead.',
  'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/password-does-not-meet-requirements': 'This password is too simple. Use a longer one with numbers and symbols.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, or reset your password.',
  'auth/network-request-failed': 'There is no internet connection. Connect and try again.',
  'auth/user-disabled': 'This account has been turned off in Firebase.',
  'auth/admin-restricted-operation': 'New accounts are turned off. Ask the shop owner.',
  'auth/operation-not-allowed':
    'Email sign-in is off. In the Firebase console, open Authentication, then Sign-in method, and enable Email/Password.',
  'auth/configuration-not-found':
    'Sign-in is not set up yet. In the Firebase console, open Authentication and choose Get started.',
};

export function authMessage(error: unknown): string {
  const code = (error as { code?: string }).code ?? '';
  if (code.startsWith('auth/api-key-not-valid') || code === 'auth/invalid-api-key') {
    return 'The Firebase API key is wrong. Check VITE_FIREBASE_API_KEY.';
  }
  return MESSAGES[code] ?? 'Something went wrong. Please try again.';
}

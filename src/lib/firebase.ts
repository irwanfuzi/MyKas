import { Capacitor } from '@capacitor/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from 'firebase/auth';
import {
  DocumentData,
  Firestore,
  UpdateData,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { CustomCategoryItem } from '../pages/kategori/KelolaKategoriPage';
import {
  RoutineHistoryEntry,
  RoutineItem
} from '../pages/rutin/PosRutinPage';
import {
  CategoryBudgetItem,
  FinancialGoal,
  MonthlyBudgetPlan,
  MyKasTransaction,
  MyKasWallet,
  NewTransactionInput,
  WalletCategoryKey,
  WalletKind
} from '../types/finance';
import { MyKasUserProfile, UpdateUserProfileInput } from '../types/user';

export interface UpdateTransactionInput {
  amount: number;
  categoryKey: string;
  categoryLabel: { id: string; en: string };
  walletId: string;
  walletName: string;
  toWalletId?: string;
  toWalletName?: string;
  budgetItemId?: string | null;
  dateISO: string;
  note?: string;
  excludeFromBudget?: boolean;
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined
};

export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

function isSingleInstanceApp(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);

  try {
    dbInstance = initializeFirestore(appInstance, {
      experimentalAutoDetectLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: isSingleInstanceApp()
          ? persistentSingleTabManager({ forceOwnership: true })
          : persistentMultipleTabManager()
      })
    });
  } catch {
    dbInstance = getFirestore(appInstance);
  }
}

export const firebaseApp = appInstance;
export const auth = authInstance;
export const db = dbInstance;

function requireFirestore(): Firestore {
  if (!dbInstance) {
    throw new Error(
      'Firebase belum dikonfigurasi. Tambahkan environment variables VITE_FIREBASE_* di GitHub Secrets / hosting.'
    );
  }
  return dbInstance;
}

function requireAuth(): Auth {
  if (!authInstance) {
    throw new Error(
      'Firebase Auth belum dikonfigurasi. Tambahkan environment variables VITE_FIREBASE_* di GitHub Secrets / hosting.'
    );
  }
  return authInstance;
}

function sanitizeCategoryBudgetItem(
  item: CategoryBudgetItem
): CategoryBudgetItem {
  const clean: CategoryBudgetItem = {
    categoryKey: item.categoryKey,
    categoryLabel: item.categoryLabel,
    limit: Math.max(0, Math.round(item.limit || 0)),
    spent: Math.max(0, Math.round(item.spent || 0))
  };

  if (item.id && item.id.trim()) clean.id = item.id.trim();
  if (item.name && item.name.trim()) clean.name = item.name.trim();
  if (item.baseCategoryKey && item.baseCategoryKey.trim()) {
    clean.baseCategoryKey = item.baseCategoryKey.trim();
  }
  if (item.pattern) clean.pattern = item.pattern;
  if (item.pattern === 'recurring' && item.frequency) {
    clean.frequency = item.frequency;
  }
  if (item.pattern === 'recurring' && typeof item.amountPerCycle === 'number') {
    clean.amountPerCycle = Math.max(0, Math.round(item.amountPerCycle));
  }
  if (item.walletId && item.walletId.trim()) {
    clean.walletId = item.walletId.trim();
  }
  if (typeof item.syncedFromRoutine === 'boolean') {
    clean.syncedFromRoutine = item.syncedFromRoutine;
  }

  return clean;
}

/* ============================================================================
 * 1. AUTHENTICATION & INISIALISASI PROFIL PENGGUNA
 * ========================================================================== */

export function subscribeAuthUser(
  callback: (user: User | null) => void
): () => void {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(authInstance, callback);
}

export async function loginWithEmail(
  email: string,
  password: string
): Promise<User> {
  const firebaseAuth = requireAuth();
  const cred = await signInWithEmailAndPassword(
    firebaseAuth,
    email.trim(),
    password
  );
  return cred.user;
}

export async function registerWithEmail(params: {
  fullName: string;
  username: string;
  email: string;
  password: string;
}): Promise<User> {
  const firebaseAuth = requireAuth();
  const firestore = requireFirestore();

  const cred = await createUserWithEmailAndPassword(
    firebaseAuth,
    params.email.trim(),
    params.password
  );

  const cleanName = params.fullName.trim();
  const cleanUsername = params.username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');

  await updateProfile(cred.user, { displayName: cleanName });

  const nowIso = new Date().toISOString();
  const memberCode = `MK-${new Date().getFullYear()}-${String(
    Math.floor(1000 + Math.random() * 9000)
  )}`;

  const initialProfile: MyKasUserProfile = {
    uid: cred.user.uid,
    fullName: cleanName,
    username: cleanUsername || `user_${cred.user.uid.slice(0, 6)}`,
    email: params.email.trim().toLowerCase(),
    memberId: memberCode,
    avatarUrl: null,
    currency: 'IDR',
    pinEnabled: false,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  // Akun baru mulai bersih dengan 0 wallet (pengguna menambahkan wallet sendiri sesuai kebutuhan)
  await setDoc(doc(firestore, 'users', cred.user.uid), initialProfile);

  return cred.user;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const firebaseAuth = requireAuth();
  await sendPasswordResetEmail(firebaseAuth, email.trim());
}

export async function verifyCurrentAccountPassword(
  password: string
): Promise<void> {
  const firebaseAuth = requireAuth();
  const currentUser = firebaseAuth.currentUser;
  if (!currentUser || !currentUser.email) {
    const err = new Error('NO_CLOUD_ACCOUNT');
    err.name = 'NoCloudAccountError';
    throw err;
  }

  const credential = EmailAuthProvider.credential(currentUser.email, password);
  await reauthenticateWithCredential(currentUser, credential);
}

export async function logoutMyKas(): Promise<void> {
  if (!authInstance) return;
  await signOut(authInstance);
}

/* ============================================================================
 * 2. PROFIL PENGGUNA (SINKRON ANTAR-KONTEKS)
 * ========================================================================== */

export function subscribeUserProfile(
  uid: string,
  onData: (profile: MyKasUserProfile | null) => void
): () => void {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid);

  return onSnapshot(ref, (snap) => {
    if (!snap.exists()) {
      onData(null);
      return;
    }
    onData(snap.data() as MyKasUserProfile);
  });
}

export async function updateUserProfileData(
  uid: string,
  updates: UpdateUserProfileInput
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid);

  const cleanPayload: Record<string, unknown> = {
    updatedAt: new Date().toISOString()
  };

  (Object.keys(updates) as Array<keyof UpdateUserProfileInput>).forEach(
    (key) => {
      const val = updates[key];
      if (val !== undefined) {
        cleanPayload[key] = val;
      }
    }
  );

  await setDoc(ref, cleanPayload, { merge: true });

  if (updates.fullName && authInstance?.currentUser) {
    await updateProfile(authInstance.currentUser, {
      displayName: updates.fullName
    }).catch(() => {
      // Abaikan jika gagal update displayName Auth saat koneksi terbatas
    });
  }
}

/* ============================================================================
 * 3. WALLETS & TRANSAKSI REAL-TIME (ATOMIC BALANCE UPDATE)
 * ========================================================================== */

export function subscribeUserWallets(
  uid: string,
  onData: (wallets: MyKasWallet[]) => void
): () => void {
  const firestore = requireFirestore();
  const q = query(
    collection(firestore, 'users', uid, 'wallets'),
    orderBy('order', 'asc')
  );

  return onSnapshot(q, (snapshot) => {
    const list: MyKasWallet[] = snapshot.docs.map((d) => ({
      ...(d.data() as MyKasWallet),
      id: d.id
    }));
    onData(list);
  });
}

export async function upsertUserWallet(
  uid: string,
  params: {
    id?: string;
    name: string;
    kind: WalletKind;
    balance: number;
    order: number;
    category?: WalletCategoryKey | string | null;
    providerName?: string | null;
  }
): Promise<string> {
  const firestore = requireFirestore();
  const nowIso = new Date().toISOString();
  const walletId = params.id || `wallet-${Date.now()}`;
  const ref = doc(firestore, 'users', uid, 'wallets', walletId);

  const normalizedCategory = params.category || null;
  const normalizedProviderName =
    params.kind === 'cash' ? null : params.providerName?.trim() || null;

  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      name: params.name.trim(),
      kind: params.kind,
      iconKey: params.kind,
      balance: Math.max(0, Math.round(params.balance)),
      category: normalizedCategory,
      providerName: normalizedProviderName,
      order: params.order,
      updatedAt: nowIso
    });
  } else {
    const payload: MyKasWallet = {
      id: walletId,
      name: params.name.trim(),
      kind: params.kind,
      balance: Math.max(0, Math.round(params.balance)),
      category: normalizedCategory,
      providerName: normalizedProviderName,
      iconKey: params.kind,
      order: params.order,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await setDoc(ref, payload);
  }

  return walletId;
}

export function subscribeUserTransactions(
  uid: string,
  onData: (transactions: MyKasTransaction[]) => void,
  maxItems = 200
): () => void {
  const firestore = requireFirestore();
  const q = query(
    collection(firestore, 'users', uid, 'transactions'),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );

  return onSnapshot(q, (snapshot) => {
    const items: MyKasTransaction[] = snapshot.docs.map((d) => ({
      ...(d.data() as MyKasTransaction),
      id: d.id
    }));
    onData(items);
  });
}

export function subscribePeriodTransactions(
  uid: string,
  periodKey: string,
  onData: (transactions: MyKasTransaction[]) => void
): () => void {
  const firestore = requireFirestore();
  const q = query(
    collection(firestore, 'users', uid, 'transactions'),
    where('periodKey', '==', periodKey),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snapshot) => {
    const items: MyKasTransaction[] = snapshot.docs.map((d) => ({
      ...(d.data() as MyKasTransaction),
      id: d.id
    }));
    onData(items);
  });
}

export async function createAtomicTransaction(
  uid: string,
  input: NewTransactionInput
): Promise<string> {
  const firestore = requireFirestore();
  const txCollection = collection(firestore, 'users', uid, 'transactions');
  const newTxRef = doc(txCollection);
  const sourceWalletRef = doc(firestore, 'users', uid, 'wallets', input.walletId);
  const targetWalletRef =
    input.type === 'transfer' && input.toWalletId
      ? doc(firestore, 'users', uid, 'wallets', input.toWalletId)
      : null;

  const nowIso = new Date().toISOString();
  const periodKey = input.dateISO.slice(0, 7);

  await runTransaction(firestore, async (transaction) => {
    const sourceSnap = await transaction.get(sourceWalletRef);
    const currentSourceBalance = sourceSnap.exists()
      ? Number(sourceSnap.data().balance || 0)
      : 0;

    if (input.type === 'income') {
      transaction.update(sourceWalletRef, {
        balance: currentSourceBalance + input.amount,
        updatedAt: nowIso
      });
    } else if (input.type === 'expense') {
      transaction.update(sourceWalletRef, {
        balance: Math.max(0, currentSourceBalance - input.amount),
        updatedAt: nowIso
      });
    } else if (input.type === 'transfer' && targetWalletRef) {
      const targetSnap = await transaction.get(targetWalletRef);
      const currentTargetBalance = targetSnap.exists()
        ? Number(targetSnap.data().balance || 0)
        : 0;

      transaction.update(sourceWalletRef, {
        balance: Math.max(0, currentSourceBalance - input.amount),
        updatedAt: nowIso
      });
      transaction.update(targetWalletRef, {
        balance: currentTargetBalance + input.amount,
        updatedAt: nowIso
      });
    }

    const cleanBudgetItemId = input.budgetItemId?.trim() || undefined;
    const hasLinkedBudget = Boolean(cleanBudgetItemId || input.routineId);
    const shouldExcludeFromBudget =
      input.type === 'expense' &&
      Boolean(input.excludeFromBudget) &&
      !hasLinkedBudget;

    const record: MyKasTransaction = {
      id: newTxRef.id,
      type: input.type,
      amount: input.amount,
      categoryKey: input.categoryKey,
      categoryLabel: input.categoryLabel,
      walletId: input.walletId,
      walletName: input.walletName,
      ...(input.toWalletId ? { toWalletId: input.toWalletId } : {}),
      ...(input.toWalletName ? { toWalletName: input.toWalletName } : {}),
      ...(cleanBudgetItemId ? { budgetItemId: cleanBudgetItemId } : {}),
      ...(input.routineId ? { routineId: input.routineId } : {}),
      ...(shouldExcludeFromBudget ? { excludeFromBudget: true } : {}),
      dateISO: input.dateISO,
      periodKey,
      note: (input.note || '').trim(),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    transaction.set(newTxRef, {
      ...record,
      serverUpdatedAt: serverTimestamp()
    });
  });

  return newTxRef.id;
}

export async function updateAtomicTransaction(
  uid: string,
  txId: string,
  updates: UpdateTransactionInput
): Promise<void> {
  const firestore = requireFirestore();
  const txRef = doc(firestore, 'users', uid, 'transactions', txId);
  const cleanAmount = Math.max(0, Math.round(updates.amount));
  if (cleanAmount <= 0) return;

  await runTransaction(firestore, async (transaction) => {
    const txSnap = await transaction.get(txRef);
    if (!txSnap.exists()) return;

    const oldTx = txSnap.data() as MyKasTransaction;
    const txType = oldTx.type;
    const nowIso = new Date().toISOString();

    const walletIds = Array.from(
      new Set(
        [
          oldTx.walletId,
          oldTx.type === 'transfer' ? oldTx.toWalletId : undefined,
          updates.walletId,
          txType === 'transfer' ? updates.toWalletId : undefined
        ].filter((id): id is string => Boolean(id))
      )
    );

    const walletBalances = new Map<string, number>();
    const walletRefs = new Map<string, ReturnType<typeof doc>>();

    for (const wId of walletIds) {
      const ref = doc(firestore, 'users', uid, 'wallets', wId);
      const snap = await transaction.get(ref);
      if (snap.exists()) {
        walletRefs.set(wId, ref);
        walletBalances.set(wId, Number(snap.data().balance || 0));
      }
    }

    const adjustBalance = (wId: string | undefined, delta: number) => {
      if (!wId || !walletBalances.has(wId)) return;
      walletBalances.set(wId, (walletBalances.get(wId) || 0) + delta);
    };

    // 1. Batalkan efek saldo dari transaksi lama
    if (oldTx.type === 'income') {
      adjustBalance(oldTx.walletId, -oldTx.amount);
    } else if (oldTx.type === 'expense') {
      adjustBalance(oldTx.walletId, oldTx.amount);
    } else if (oldTx.type === 'transfer') {
      adjustBalance(oldTx.walletId, oldTx.amount);
      adjustBalance(oldTx.toWalletId, -oldTx.amount);
    }

    // 2. Terapkan efek saldo dari transaksi yang diperbarui
    if (txType === 'income') {
      adjustBalance(updates.walletId, cleanAmount);
    } else if (txType === 'expense') {
      adjustBalance(updates.walletId, -cleanAmount);
    } else if (txType === 'transfer') {
      adjustBalance(updates.walletId, -cleanAmount);
      adjustBalance(updates.toWalletId, cleanAmount);
    }

    // 3. Simpan perubahan saldo seluruh wallet terkait
    walletRefs.forEach((ref, wId) => {
      const nextBalance = Math.max(0, Math.round(walletBalances.get(wId) || 0));
      transaction.update(ref, {
        balance: nextBalance,
        updatedAt: nowIso
      });
    });

    const nextBudgetItemId =
      updates.budgetItemId !== undefined
        ? updates.budgetItemId?.trim() || undefined
        : oldTx.budgetItemId;
    const hasLinkedBudget = Boolean(nextBudgetItemId || oldTx.routineId);
    const shouldExcludeFromBudget =
      txType === 'expense' &&
      Boolean(updates.excludeFromBudget) &&
      !hasLinkedBudget;

    const txPatch: UpdateData<DocumentData> = {
      amount: cleanAmount,
      categoryKey: updates.categoryKey,
      categoryLabel: updates.categoryLabel,
      walletId: updates.walletId,
      walletName: updates.walletName,
      dateISO: updates.dateISO,
      periodKey: updates.dateISO.slice(0, 7),
      note: (updates.note || '').trim(),
      updatedAt: nowIso,
      serverUpdatedAt: serverTimestamp(),
      excludeFromBudget: shouldExcludeFromBudget ? true : deleteField()
    };

    if (updates.budgetItemId !== undefined) {
      txPatch.budgetItemId = nextBudgetItemId
        ? nextBudgetItemId
        : deleteField();
    }

    if (txType === 'transfer' && updates.toWalletId && updates.toWalletName) {
      txPatch.toWalletId = updates.toWalletId;
      txPatch.toWalletName = updates.toWalletName;
    }

    transaction.update(txRef, txPatch);
  });
}

export async function deleteAtomicTransaction(
  uid: string,
  txId: string
): Promise<void> {
  const firestore = requireFirestore();
  const txRef = doc(firestore, 'users', uid, 'transactions', txId);

  await runTransaction(firestore, async (transaction) => {
    const txSnap = await transaction.get(txRef);
    if (!txSnap.exists()) return;

    const tx = txSnap.data() as MyKasTransaction;
    const sourceWalletRef = doc(firestore, 'users', uid, 'wallets', tx.walletId);
    const sourceSnap = await transaction.get(sourceWalletRef);

    const nowIso = new Date().toISOString();

    if (sourceSnap.exists()) {
      const currentSourceBalance = Number(sourceSnap.data().balance || 0);
      if (tx.type === 'income') {
        transaction.update(sourceWalletRef, {
          balance: Math.max(0, currentSourceBalance - tx.amount),
          updatedAt: nowIso
        });
      } else if (tx.type === 'expense') {
        transaction.update(sourceWalletRef, {
          balance: currentSourceBalance + tx.amount,
          updatedAt: nowIso
        });
      } else if (tx.type === 'transfer' && tx.toWalletId) {
        const targetWalletRef = doc(
          firestore,
          'users',
          uid,
          'wallets',
          tx.toWalletId
        );
        const targetSnap = await transaction.get(targetWalletRef);
        transaction.update(sourceWalletRef, {
          balance: currentSourceBalance + tx.amount,
          updatedAt: nowIso
        });
        if (targetSnap.exists()) {
          const currentTargetBalance = Number(targetSnap.data().balance || 0);
          transaction.update(targetWalletRef, {
            balance: Math.max(0, currentTargetBalance - tx.amount),
            updatedAt: nowIso
          });
        }
      }
    }

    transaction.delete(txRef);
  });
}

/* ============================================================================
 * 4. ANGGARAN BULANAN & RIWAYAT BUDGET LINTAS BULAN (BUDGET PLAN)
 * ========================================================================== */

export function subscribeMonthlyBudget(
  uid: string,
  periodKey: string,
  onData: (plan: MonthlyBudgetPlan | null) => void
): () => void {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'budgets', periodKey);

  return onSnapshot(ref, (snap) => {
    if (!snap.exists()) {
      onData(null);
      return;
    }
    const raw = snap.data() as MonthlyBudgetPlan;
    onData({
      ...raw,
      periodKey: raw.periodKey || snap.id,
      categories: Array.isArray(raw.categories) ? raw.categories : []
    });
  });
}

export function subscribeAllMonthlyBudgets(
  uid: string,
  onData: (plans: MonthlyBudgetPlan[]) => void,
  maxMonths = 18
): () => void {
  const firestore = requireFirestore();
  const ref = collection(firestore, 'users', uid, 'budgets');

  return onSnapshot(ref, (snapshot) => {
    const plans: MonthlyBudgetPlan[] = snapshot.docs
      .map((d) => {
        const raw = d.data() as MonthlyBudgetPlan;
        return {
          ...raw,
          periodKey: raw.periodKey || d.id,
          categories: Array.isArray(raw.categories) ? raw.categories : []
        };
      })
      .sort((a, b) => b.periodKey.localeCompare(a.periodKey))
      .slice(0, maxMonths);
    onData(plans);
  });
}

export async function saveMonthlyBudget(
  uid: string,
  plan: MonthlyBudgetPlan
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'budgets', plan.periodKey);
  const payload: MonthlyBudgetPlan = {
    periodKey: plan.periodKey,
    totalLimit: Math.max(0, Math.round(plan.totalLimit || 0)),
    ...(typeof plan.isCustomTotal === 'boolean'
      ? { isCustomTotal: plan.isCustomTotal }
      : {}),
    categories: (plan.categories || []).map(sanitizeCategoryBudgetItem),
    updatedAt: new Date().toISOString()
  };

  await setDoc(ref, payload, { merge: true });
}

export async function getUserProfileOnce(
  uid: string
): Promise<MyKasUserProfile | null> {
  const firestore = requireFirestore();
  const snap = await getDoc(doc(firestore, 'users', uid));
  return snap.exists() ? (snap.data() as MyKasUserProfile) : null;
}

export async function removeCustomWallet(
  uid: string,
  walletId: string
): Promise<void> {
  const firestore = requireFirestore();
  await deleteDoc(doc(firestore, 'users', uid, 'wallets', walletId));
}

/* ============================================================================
 * 5. POS RUTIN & RIWAYAT PENCATATAN RUTIN (KOMPATIBILITAS DATA LAMA)
 * ========================================================================== */

export function subscribeUserRoutineItems(
  uid: string,
  onData: (items: RoutineItem[]) => void
): () => void {
  const firestore = requireFirestore();
  const q = query(
    collection(firestore, 'users', uid, 'routineItems'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snapshot) => {
    const items: RoutineItem[] = snapshot.docs.map((d) => ({
      ...(d.data() as RoutineItem),
      id: d.id
    }));
    onData(items);
  });
}

export async function upsertUserRoutineItem(
  uid: string,
  item: RoutineItem
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'routineItems', item.id);
  const payload: Record<string, unknown> = {
    id: item.id,
    name: item.name.trim(),
    categoryKey: item.categoryKey,
    frequency: item.frequency,
    amountPerCycle: Math.max(0, Math.round(item.amountPerCycle)),
    spentThisMonth: Math.max(0, Math.round(item.spentThisMonth)),
    recordedThisPeriod: Boolean(item.recordedThisPeriod),
    createdAt: item.createdAt,
    updatedAt: new Date().toISOString()
  };
  if (item.walletId) {
    payload.walletId = item.walletId;
  }
  await setDoc(ref, payload, { merge: true });
}

export async function deleteUserRoutineItem(
  uid: string,
  itemId: string
): Promise<void> {
  const firestore = requireFirestore();
  await deleteDoc(doc(firestore, 'users', uid, 'routineItems', itemId));
}

export function subscribeUserRoutineHistory(
  uid: string,
  onData: (entries: RoutineHistoryEntry[]) => void,
  maxItems = 60
): () => void {
  const firestore = requireFirestore();
  const q = query(
    collection(firestore, 'users', uid, 'routineHistory'),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );

  return onSnapshot(q, (snapshot) => {
    const entries: RoutineHistoryEntry[] = snapshot.docs.map((d) => ({
      ...(d.data() as RoutineHistoryEntry),
      id: d.id
    }));
    onData(entries);
  });
}

export async function addUserRoutineHistoryEntry(
  uid: string,
  entry: RoutineHistoryEntry
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'routineHistory', entry.id);
  await setDoc(ref, entry);
}

/* ============================================================================
 * 6. KATEGORI KUSTOM & VISIBILITAS KATEGORI (CLOUD FIRESTORE SYNC)
 * ========================================================================== */

export function subscribeUserCustomCategories(
  uid: string,
  onData: (items: CustomCategoryItem[]) => void
): () => void {
  const firestore = requireFirestore();
  const q = query(
    collection(firestore, 'users', uid, 'customCategories'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snapshot) => {
    const items: CustomCategoryItem[] = snapshot.docs.map((d) => ({
      ...(d.data() as CustomCategoryItem),
      id: d.id
    }));
    onData(items);
  });
}

export async function upsertUserCustomCategory(
  uid: string,
  category: CustomCategoryItem
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'customCategories', category.id);
  await setDoc(
    ref,
    {
      ...category,
      name: category.name.trim(),
      updatedAt: category.updatedAt || Date.now()
    },
    { merge: true }
  );
}

export async function deleteUserCustomCategory(
  uid: string,
  categoryId: string
): Promise<void> {
  const firestore = requireFirestore();
  await deleteDoc(doc(firestore, 'users', uid, 'customCategories', categoryId));
}

export function subscribeUserHiddenCategoryKeys(
  uid: string,
  onData: (keys: string[]) => void
): () => void {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'preferences', 'categories');

  return onSnapshot(ref, (snap) => {
    if (!snap.exists()) {
      onData([]);
      return;
    }
    const raw = snap.data()?.hiddenCategoryKeys;
    onData(
      Array.isArray(raw)
        ? raw.filter((k): k is string => typeof k === 'string')
        : []
    );
  });
}

export async function saveUserHiddenCategoryKeys(
  uid: string,
  keys: string[]
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'preferences', 'categories');
  await setDoc(
    ref,
    {
      hiddenCategoryKeys: Array.from(new Set(keys)),
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
}

/* ============================================================================
 * 7. TUJUAN FINANSIAL / GOALS (CLOUD FIRESTORE SYNC & ATOMIC DEPOSIT)
 * ========================================================================== */

export function subscribeUserGoals(
  uid: string,
  onData: (goals: FinancialGoal[]) => void
): () => void {
  const firestore = requireFirestore();
  const q = query(
    collection(firestore, 'users', uid, 'goals'),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(q, (snapshot) => {
    const items: FinancialGoal[] = snapshot.docs.map((d) => ({
      ...(d.data() as FinancialGoal),
      id: d.id
    }));
    onData(items);
  });
}

export async function upsertUserGoal(
  uid: string,
  goal: FinancialGoal
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'goals', goal.id);
  const payload: Record<string, unknown> = {
    id: goal.id,
    title: goal.title.trim(),
    targetAmount: Math.max(0, Math.round(goal.targetAmount)),
    savedAmount: Math.max(0, Math.round(goal.savedAmount)),
    createdAt: goal.createdAt,
    updatedAt: new Date().toISOString()
  };
  if (goal.deadlineISO) {
    payload.deadlineISO = goal.deadlineISO;
  }
  await setDoc(ref, payload, { merge: true });
}

export async function deleteUserGoal(
  uid: string,
  goalId: string
): Promise<void> {
  const firestore = requireFirestore();
  await deleteDoc(doc(firestore, 'users', uid, 'goals', goalId));
}

export async function depositToUserGoalAtomic(
  uid: string,
  params: {
    goalId: string;
    amount: number;
    walletId?: string;
  }
): Promise<void> {
  const firestore = requireFirestore();
  const goalRef = doc(firestore, 'users', uid, 'goals', params.goalId);
  const walletRef = params.walletId
    ? doc(firestore, 'users', uid, 'wallets', params.walletId)
    : null;
  const cleanAmount = Math.max(0, Math.round(params.amount));
  if (cleanAmount <= 0) return;

  const nowIso = new Date().toISOString();

  await runTransaction(firestore, async (transaction) => {
    const goalSnap = await transaction.get(goalRef);
    if (!goalSnap.exists()) return;

    const currentSaved = Number(goalSnap.data().savedAmount || 0);
    transaction.update(goalRef, {
      savedAmount: currentSaved + cleanAmount,
      updatedAt: nowIso
    });

    if (walletRef) {
      const walletSnap = await transaction.get(walletRef);
      if (walletSnap.exists()) {
        const currentBalance = Number(walletSnap.data().balance || 0);
        transaction.update(walletRef, {
          balance: Math.max(0, currentBalance - cleanAmount),
          updatedAt: nowIso
        });
      }
    }
  });
}

/* ============================================================================
 * 8. PUSH NOTIFICATIONS (FCM TOKEN, PREFERENSI & NOTIF TERHAPUS)
 * ========================================================================== */

export interface UserNotificationCloudPrefs {
  dailyReminderEnabled: boolean;
  budgetWalletEnabled: boolean;
  routineAlertEnabled: boolean;
  goalsReportEnabled: boolean;
  insightEnabled: boolean;
}

function hashFcmTokenToDocId(token: string): string {
  let h1 = 2166136261;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < token.length; i++) {
    const code = token.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 16777619);
    h2 ^= code + ((h2 << 6) + (h2 >> 2));
    h2 = Math.imul(h2, 2246822519);
  }
  return `fcm_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

export async function upsertUserFcmToken(
  uid: string,
  params: {
    token: string;
    platform: 'android' | 'ios' | 'web';
    language?: 'id' | 'en';
    notifPrefs?: UserNotificationCloudPrefs;
  }
): Promise<void> {
  const cleanToken = params.token.trim();
  if (!cleanToken) return;

  const firestore = requireFirestore();
  const tokenDocId = hashFcmTokenToDocId(cleanToken);
  const ref = doc(firestore, 'users', uid, 'fcmTokens', tokenDocId);
  const nowIso = new Date().toISOString();

  await setDoc(
    ref,
    {
      token: cleanToken,
      platform: params.platform,
      language: params.language ?? 'id',
      ...(params.notifPrefs ? { notifPrefs: params.notifPrefs } : {}),
      enabled: true,
      updatedAt: nowIso,
      serverUpdatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export async function removeUserFcmToken(
  uid: string,
  token: string
): Promise<void> {
  const cleanToken = token.trim();
  if (!cleanToken) return;

  const firestore = requireFirestore();
  const tokenDocId = hashFcmTokenToDocId(cleanToken);
  await deleteDoc(doc(firestore, 'users', uid, 'fcmTokens', tokenDocId));
}

export async function saveUserNotificationPreferences(
  uid: string,
  params: {
    language: 'id' | 'en';
    prefs: UserNotificationCloudPrefs;
  }
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'preferences', 'notifications');
  await setDoc(
    ref,
    {
      language: params.language,
      ...params.prefs,
      updatedAt: new Date().toISOString(),
      serverUpdatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export function subscribeUserDismissedNotificationKeys(
  uid: string,
  onData: (keys: string[]) => void
): () => void {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'preferences', 'notificationsDismissed');

  return onSnapshot(ref, (snap) => {
    if (!snap.exists()) {
      onData([]);
      return;
    }
    const raw = snap.data()?.dismissedKeys;
    onData(
      Array.isArray(raw)
        ? raw.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        : []
    );
  });
}

export async function saveUserDismissedNotificationKeys(
  uid: string,
  keys: string[]
): Promise<void> {
  const firestore = requireFirestore();
  const ref = doc(firestore, 'users', uid, 'preferences', 'notificationsDismissed');
  const cleanKeys = Array.from(
    new Set(keys.map((k) => k.trim()).filter(Boolean))
  ).slice(-600);

  await setDoc(
    ref,
    {
      dismissedKeys: cleanKeys,
      updatedAt: new Date().toISOString()
    },
    { merge: true }
  );
}

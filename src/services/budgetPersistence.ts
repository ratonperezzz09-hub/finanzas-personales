import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  ExpenseRecord,
  IncomeRecord,
  InvestmentRecord,
  InvestmentStatus,
  InvestmentType,
  MonthlyBudgetDataset,
  MovementRecord,
} from '../data/budgetData';
import { db, handleFirestoreError, OperationType } from '../firebase';

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  hasCompletedOnboarding: boolean;
  defaultMonthlyBudget: number;
}

export interface MonthlyBudgetDoc {
  uid: string;
  id: string;
  monthLabel: string;
  year: number;
  totalDays: number;
  currentDay: number;
  monthlyBudget: number;
  budgetConfirmed?: boolean;
}

export interface StoredMovementDoc {
  uid: string;
  id: string;
  monthId: string;
  kind: 'expense' | 'income';
  day: number;
  dateLabel: string;
  fullDateLabel: string;
  timeLabel: string;
  category: string;
  concept: string;
  amount: number;
  createdAtMs: number;
  notes?: string;
  isoDate?: string;
  paymentMethod?: string;
}

export interface StoredInvestmentDoc {
  uid: string;
  id: string;
  monthId: string;
  name: string;
  type: InvestmentType;
  investedAmount: number;
  expectedReturnAmount: number;
  annualRatePct?: number;
  startDate: string;
  returnDate: string;
  status: InvestmentStatus;
  institution?: string;
  notes?: string;
  createdAtMs: number;
}

export interface MonthTemplate {
  id: string;
  monthLabel: string;
  year: number;
  totalDays: number;
  currentDay: number;
}

export const EMPTY_MONTH_TEMPLATES: MonthTemplate[] = [
  { id: '2026-12', monthLabel: 'Diciembre', year: 2026, totalDays: 31, currentDay: 2 },
  { id: '2026-11', monthLabel: 'Noviembre', year: 2026, totalDays: 30, currentDay: 30 },
  { id: '2026-10', monthLabel: 'Octubre', year: 2026, totalDays: 31, currentDay: 31 },
  { id: '2026-09', monthLabel: 'Septiembre', year: 2026, totalDays: 30, currentDay: 30 },
  { id: '2026-08', monthLabel: 'Agosto', year: 2026, totalDays: 31, currentDay: 31 },
  { id: '2026-07', monthLabel: 'Julio', year: 2026, totalDays: 31, currentDay: 31 },
  { id: '2026-06', monthLabel: 'Junio', year: 2026, totalDays: 30, currentDay: 30 },
  { id: '2026-05', monthLabel: 'Mayo', year: 2026, totalDays: 31, currentDay: 31 },
  { id: '2026-04', monthLabel: 'Abril', year: 2026, totalDays: 30, currentDay: 30 },
  { id: '2026-03', monthLabel: 'Marzo', year: 2026, totalDays: 31, currentDay: 31 },
  { id: '2026-02', monthLabel: 'Febrero', year: 2026, totalDays: 28, currentDay: 28 },
  { id: '2026-01', monthLabel: 'Enero', year: 2026, totalDays: 31, currentDay: 31 },
];

function sanitizeStr(value: unknown, maxLen: number, fallback = ''): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const nonEmpty = raw.length > 0 ? raw : fallback;
  return nonEmpty.slice(0, maxLen);
}

function sanitizeId(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `id-${Date.now()}`;
}

export function deriveUserDisplayName(user: User): string {
  if (user.displayName && user.displayName.trim().length > 0) {
    return sanitizeStr(user.displayName, 80, 'Usuario');
  }
  if (user.email && user.email.includes('@')) {
    const prefix = user.email.split('@')[0] ?? 'Usuario';
    const capitalized = prefix.charAt(0).toUpperCase() + prefix.slice(1);
    return sanitizeStr(capitalized, 80, 'Usuario');
  }
  return 'Usuario';
}

export function isTransientFirestoreConnectionError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') {
    return /client is offline|unavailable/i.test(err);
  }
  if (typeof err === 'object') {
    const record = err as { code?: unknown; message?: unknown };
    const code = typeof record.code === 'string' ? record.code : '';
    const msg =
      err instanceof Error
        ? err.message
        : typeof record.message === 'string'
        ? record.message
        : '';
    return (
      code === 'unavailable' ||
      /client is offline|unavailable|network/i.test(msg)
    );
  }
  return false;
}

export async function ensureUserProfile(user: User): Promise<UserProfileDoc> {
  const uid = sanitizeId(user.uid);
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap = null;
  let lastGetError: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      snap = await getDoc(userRef);
      lastGetError = null;
      break;
    } catch (error) {
      lastGetError = error;
      if (!isTransientFirestoreConnectionError(error) || attempt === 2) {
        break;
      }
      try {
        await enableNetwork(db);
      } catch {
        // Ignore enableNetwork error and retry after backoff
      }
      await new Promise((resolve) =>
        setTimeout(resolve, attempt === 0 ? 700 : 1500)
      );
    }
  }

  if (lastGetError !== null || !snap) {
    handleFirestoreError(lastGetError, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const data = snap.data() as Partial<UserProfileDoc>;
    return {
      uid,
      displayName: sanitizeStr(
        data.displayName,
        80,
        deriveUserDisplayName(user)
      ),
      email: sanitizeStr(data.email, 160, user.email || 'usuario@correo.com'),
      hasCompletedOnboarding: Boolean(data.hasCompletedOnboarding),
      defaultMonthlyBudget: Number(data.defaultMonthlyBudget ?? 0),
    };
  }

  const initialProfile: UserProfileDoc = {
    uid,
    displayName: deriveUserDisplayName(user),
    email: sanitizeStr(user.email, 160, 'usuario@correo.com'),
    hasCompletedOnboarding: false,
    defaultMonthlyBudget: 0,
  };

  try {
    await setDoc(userRef, {
      ...initialProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initialProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function completeUserOnboarding(
  uid: string,
  displayName: string,
  email: string,
  initialBudget: number,
  initialMonthId = EMPTY_MONTH_TEMPLATES[0].id
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeBudget = Math.max(0, Math.min(1000000000, Math.round(initialBudget)));
  const userPath = `users/${safeUid}`;
  const userRef = doc(db, 'users', safeUid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      await updateDoc(userRef, {
        hasCompletedOnboarding: true,
        defaultMonthlyBudget: safeBudget,
        displayName: sanitizeStr(displayName, 80, 'Usuario'),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: safeUid,
        displayName: sanitizeStr(displayName, 80, 'Usuario'),
        email: sanitizeStr(email, 160, 'usuario@correo.com'),
        hasCompletedOnboarding: true,
        defaultMonthlyBudget: safeBudget,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const tpl =
    EMPTY_MONTH_TEMPLATES.find((m) => m.id === initialMonthId) ??
    EMPTY_MONTH_TEMPLATES[0];
  const monthPath = `users/${safeUid}/months/${tpl.id}`;
  const monthRef = doc(db, 'users', safeUid, 'months', tpl.id);
  try {
    const existingSnap = await getDoc(monthRef);
    if (existingSnap.exists()) {
      await updateDoc(monthRef, {
        monthlyBudget: safeBudget,
        budgetConfirmed: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(monthRef, {
        uid: safeUid,
        id: tpl.id,
        monthLabel: tpl.monthLabel,
        year: tpl.year,
        totalDays: tpl.totalDays,
        currentDay: tpl.currentDay,
        monthlyBudget: safeBudget,
        budgetConfirmed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, monthPath);
  }
}

export function subscribeToUserBudgetData(
  uid: string,
  onProfile: (profile: UserProfileDoc | null) => void,
  onMonths: (months: Record<string, MonthlyBudgetDoc>) => void,
  onMovements: (movements: StoredMovementDoc[]) => void,
  onInvestments: (investments: StoredInvestmentDoc[]) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid);

  const userPath = `users/${safeUid}`;
  const unsubProfile = onSnapshot(
    doc(db, 'users', safeUid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onProfile(null);
        return;
      }
      const data = snapshot.data() as Partial<UserProfileDoc>;
      onProfile({
        uid: safeUid,
        displayName: sanitizeStr(data.displayName, 80, 'Usuario'),
        email: sanitizeStr(data.email, 160, 'usuario@correo.com'),
        hasCompletedOnboarding: Boolean(data.hasCompletedOnboarding),
        defaultMonthlyBudget: Number(data.defaultMonthlyBudget ?? 0),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  );

  const monthsPath = `users/${safeUid}/months`;
  const monthsQuery = query(
    collection(db, 'users', safeUid, 'months'),
    where('uid', '==', safeUid)
  );
  const unsubMonths = onSnapshot(
    monthsQuery,
    (snapshot) => {
      const map: Record<string, MonthlyBudgetDoc> = {};
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as MonthlyBudgetDoc;
        map[d.id] = d;
      });
      onMonths(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, monthsPath);
    }
  );

  const movementsPath = `users/${safeUid}/movements`;
  const movementsQuery = query(
    collection(db, 'users', safeUid, 'movements'),
    where('uid', '==', safeUid)
  );
  const unsubMovements = onSnapshot(
    movementsQuery,
    (snapshot) => {
      const items: StoredMovementDoc[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as StoredMovementDoc);
      });
      onMovements(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, movementsPath);
    }
  );

  const investmentsPath = `users/${safeUid}/investments`;
  const investmentsQuery = query(
    collection(db, 'users', safeUid, 'investments'),
    where('uid', '==', safeUid)
  );
  const unsubInvestments = onSnapshot(
    investmentsQuery,
    (snapshot) => {
      const items: StoredInvestmentDoc[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as StoredInvestmentDoc);
      });
      onInvestments(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, investmentsPath);
    }
  );

  return () => {
    unsubProfile();
    unsubMonths();
    unsubMovements();
    unsubInvestments();
  };
}

export async function persistMonthlyBudget(
  uid: string,
  dataset: MonthlyBudgetDataset,
  newBaseBudget: number,
  nextCurrentDay?: number
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeMonthId = sanitizeId(dataset.id);
  const safeBudget = Math.max(0, Math.min(1000000000, Math.round(newBaseBudget)));
  const safeDay = Math.max(
    1,
    Math.min(dataset.totalDays, Math.round(nextCurrentDay ?? dataset.currentDay))
  );
  const monthPath = `users/${safeUid}/months/${safeMonthId}`;
  const monthRef = doc(db, 'users', safeUid, 'months', safeMonthId);

  try {
    const snap = await getDoc(monthRef);
    if (snap.exists()) {
      await updateDoc(monthRef, {
        monthlyBudget: safeBudget,
        currentDay: safeDay,
        budgetConfirmed: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(monthRef, {
        uid: safeUid,
        id: safeMonthId,
        monthLabel: sanitizeStr(dataset.monthLabel, 20, 'Mes'),
        year: dataset.year,
        totalDays: dataset.totalDays,
        currentDay: safeDay,
        monthlyBudget: safeBudget,
        budgetConfirmed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, monthPath);
  }
}

export async function persistMovement(
  uid: string,
  dataset: MonthlyBudgetDataset,
  movement: MovementRecord
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeMonthId = sanitizeId(dataset.id);
  const safeMovementId = sanitizeId(movement.id);
  const movementPath = `users/${safeUid}/movements/${safeMovementId}`;
  const movementRef = doc(db, 'users', safeUid, 'movements', safeMovementId);

  const safeAmount = Math.max(1, Math.min(1000000000, Math.round(movement.amount)));
  const safeDay = Math.max(1, Math.min(31, Math.round(movement.day)));

  const payload: Record<string, unknown> = {
    uid: safeUid,
    id: safeMovementId,
    monthId: safeMonthId,
    kind: movement.kind,
    day: safeDay,
    dateLabel: sanitizeStr(movement.dateLabel, 40, 'Hoy'),
    fullDateLabel: sanitizeStr(movement.fullDateLabel, 80, 'Hoy'),
    timeLabel: sanitizeStr(movement.timeLabel, 10, '12:00'),
    category: sanitizeStr(movement.category, 60, 'Alimentación'),
    concept: sanitizeStr(movement.concept, 140, 'Movimiento'),
    amount: safeAmount,
    createdAtMs: Number(movement.createdAt || Date.now()),
    createdAt: serverTimestamp(),
  };

  if (movement.notes && movement.notes.trim().length > 0) {
    payload.notes = sanitizeStr(movement.notes, 500);
  }
  if (movement.kind === 'income') {
    if (movement.isoDate) {
      payload.isoDate = sanitizeStr(movement.isoDate, 20);
    }
    if (movement.paymentMethod) {
      payload.paymentMethod = sanitizeStr(movement.paymentMethod, 40);
    }
  }

  try {
    await setDoc(movementRef, payload);

    if (movement.kind === 'expense' && safeDay > dataset.currentDay) {
      await persistMonthlyBudget(uid, dataset, dataset.monthlyBudget, safeDay);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, movementPath);
  }
}

export async function updateExpenseMovement(
  uid: string,
  dataset: MonthlyBudgetDataset,
  expense: ExpenseRecord
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeMovementId = sanitizeId(expense.id);
  const movementPath = `users/${safeUid}/movements/${safeMovementId}`;
  const movementRef = doc(db, 'users', safeUid, 'movements', safeMovementId);

  const safeAmount = Math.max(1, Math.min(1000000000, Math.round(expense.amount)));
  const safeDay = Math.max(1, Math.min(31, Math.round(expense.day)));

  const payload: Record<string, unknown> = {
    amount: safeAmount,
    category: sanitizeStr(expense.category, 60, 'Alimentación'),
    concept: sanitizeStr(expense.concept, 140, 'Gasto'),
    day: safeDay,
    dateLabel: sanitizeStr(expense.dateLabel, 40, 'Hoy'),
    fullDateLabel: sanitizeStr(expense.fullDateLabel, 80, 'Hoy'),
    notes: expense.notes ? sanitizeStr(expense.notes, 500) : '',
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(movementRef, payload);

    if (safeDay > dataset.currentDay) {
      await persistMonthlyBudget(uid, dataset, dataset.monthlyBudget, safeDay);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, movementPath);
  }
}

export async function deleteMovementDoc(
  uid: string,
  movementId: string
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeMovementId = sanitizeId(movementId);
  const movementPath = `users/${safeUid}/movements/${safeMovementId}`;
  const movementRef = doc(db, 'users', safeUid, 'movements', safeMovementId);

  try {
    await deleteDoc(movementRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, movementPath);
  }
}

export async function persistInvestment(
  uid: string,
  investment: InvestmentRecord
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeInvId = sanitizeId(investment.id);
  const safeMonthId = sanitizeId(investment.monthId);
  const invPath = `users/${safeUid}/investments/${safeInvId}`;
  const invRef = doc(db, 'users', safeUid, 'investments', safeInvId);

  const safeInvested = Math.max(
    1,
    Math.min(1000000000, Math.round(investment.investedAmount))
  );
  const safeExpectedReturn = Math.max(
    0,
    Math.min(1000000000, Math.round(investment.expectedReturnAmount))
  );
  const safeRate =
    typeof investment.annualRatePct === 'number' &&
    Number.isFinite(investment.annualRatePct)
      ? Math.max(0, Math.min(1000, Number(investment.annualRatePct.toFixed(2))))
      : 0;

  const payload: Record<string, unknown> = {
    uid: safeUid,
    id: safeInvId,
    monthId: safeMonthId,
    name: sanitizeStr(investment.name, 120, 'Inversión mensual'),
    type: investment.type,
    investedAmount: safeInvested,
    expectedReturnAmount: safeExpectedReturn,
    annualRatePct: safeRate,
    startDate: investment.startDate,
    returnDate: investment.returnDate,
    status: investment.status,
    institution: investment.institution
      ? sanitizeStr(investment.institution, 80)
      : '',
    notes: investment.notes ? sanitizeStr(investment.notes, 500) : '',
    createdAtMs: Number(investment.createdAtMs || Date.now()),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(invRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, invPath);
  }
}

export async function updateInvestmentDoc(
  uid: string,
  investment: InvestmentRecord
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeInvId = sanitizeId(investment.id);
  const safeMonthId = sanitizeId(investment.monthId);
  const invPath = `users/${safeUid}/investments/${safeInvId}`;
  const invRef = doc(db, 'users', safeUid, 'investments', safeInvId);

  const safeInvested = Math.max(
    1,
    Math.min(1000000000, Math.round(investment.investedAmount))
  );
  const safeExpectedReturn = Math.max(
    0,
    Math.min(1000000000, Math.round(investment.expectedReturnAmount))
  );
  const safeRate =
    typeof investment.annualRatePct === 'number' &&
    Number.isFinite(investment.annualRatePct)
      ? Math.max(0, Math.min(1000, Number(investment.annualRatePct.toFixed(2))))
      : 0;

  const payload: Record<string, unknown> = {
    monthId: safeMonthId,
    name: sanitizeStr(investment.name, 120, 'Inversión mensual'),
    type: investment.type,
    investedAmount: safeInvested,
    expectedReturnAmount: safeExpectedReturn,
    annualRatePct: safeRate,
    startDate: investment.startDate,
    returnDate: investment.returnDate,
    status: investment.status,
    institution: investment.institution
      ? sanitizeStr(investment.institution, 80)
      : '',
    notes: investment.notes ? sanitizeStr(investment.notes, 500) : '',
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(invRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, invPath);
  }
}

export async function deleteInvestmentDoc(
  uid: string,
  investmentId: string
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const safeInvId = sanitizeId(investmentId);
  const invPath = `users/${safeUid}/investments/${safeInvId}`;
  const invRef = doc(db, 'users', safeUid, 'investments', safeInvId);

  try {
    await deleteDoc(invRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, invPath);
  }
}

export function mapStoredInvestments(
  stored: StoredInvestmentDoc[]
): InvestmentRecord[] {
  return [...stored]
    .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0))
    .map((item) => ({
      id: item.id,
      monthId: item.monthId,
      name: item.name,
      type: item.type,
      investedAmount: Number(item.investedAmount ?? 0),
      expectedReturnAmount: Number(item.expectedReturnAmount ?? 0),
      annualRatePct:
        typeof item.annualRatePct === 'number' && item.annualRatePct > 0
          ? item.annualRatePct
          : undefined,
      startDate: item.startDate,
      returnDate: item.returnDate,
      status: item.status,
      institution:
        item.institution && item.institution.trim().length > 0
          ? item.institution
          : undefined,
      notes:
        item.notes && item.notes.trim().length > 0 ? item.notes : undefined,
      createdAtMs: item.createdAtMs,
    }));
}

export function buildUserDatasets(
  defaultBudget: number,
  monthsMap: Record<string, MonthlyBudgetDoc>,
  storedMovements: StoredMovementDoc[]
): MonthlyBudgetDataset[] {
  return EMPTY_MONTH_TEMPLATES.map((tpl, index) => {
    const savedMonth = monthsMap[tpl.id];
    const monthMovements = storedMovements.filter((m) => m.monthId === tpl.id);

    const expenses: ExpenseRecord[] = monthMovements
      .filter((m) => m.kind === 'expense')
      .map((m) => ({
        id: m.id,
        kind: 'expense',
        day: m.day,
        dateLabel: m.dateLabel,
        fullDateLabel: m.fullDateLabel,
        timeLabel: m.timeLabel,
        category: m.category as ExpenseRecord['category'],
        concept: m.concept,
        notes: m.notes && m.notes.trim().length > 0 ? m.notes : undefined,
        amount: m.amount,
        createdAt: m.createdAtMs,
      }));

    const incomes: IncomeRecord[] = monthMovements
      .filter((m) => m.kind === 'income')
      .map((m) => ({
        id: m.id,
        kind: 'income',
        day: m.day,
        isoDate:
          m.isoDate ||
          `${tpl.year}-${tpl.id.slice(5)}-${String(m.day).padStart(2, '0')}`,
        dateLabel: m.dateLabel,
        fullDateLabel: m.fullDateLabel,
        timeLabel: m.timeLabel,
        category: m.category as IncomeRecord['category'],
        concept: m.concept,
        paymentMethod: (m.paymentMethod ||
          'Otro') as IncomeRecord['paymentMethod'],
        notes: m.notes && m.notes.trim().length > 0 ? m.notes : undefined,
        amount: m.amount,
        createdAt: m.createdAtMs,
      }));

    const fallbackBudget = index === 0 ? defaultBudget : 0;

    return {
      id: tpl.id,
      monthLabel: tpl.monthLabel,
      year: tpl.year,
      totalDays: tpl.totalDays,
      currentDay: savedMonth?.currentDay ?? tpl.currentDay,
      monthlyBudget: savedMonth ? savedMonth.monthlyBudget : fallbackBudget,
      budgetConfirmed: Boolean(savedMonth?.budgetConfirmed),
      expenses,
      incomes,
    };
  });
}

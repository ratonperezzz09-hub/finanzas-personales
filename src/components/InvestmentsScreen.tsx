import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Coins,
  Pencil,
  PiggyBank,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  formatCOP,
  formatNumberDots,
  getTodayIsoDate,
  INVESTMENT_STATUSES,
  INVESTMENT_TYPES,
  type InvestmentRecord,
  type InvestmentStatus,
  type InvestmentType,
  type MonthlyBudgetDataset,
} from '../data/budgetData';

interface InvestmentsScreenProps {
  datasets: MonthlyBudgetDataset[];
  activeMonthId: string;
  investments: InvestmentRecord[];
  onSaveInvestment: (investment: InvestmentRecord) => Promise<void> | void;
  onUpdateInvestment: (investment: InvestmentRecord) => Promise<void> | void;
  onDeleteInvestment: (investment: InvestmentRecord) => Promise<void> | void;
  onBackToDashboard: () => void;
}

const STATUS_BADGE_CLASS: Record<InvestmentStatus, string> = {
  Activa: 'bg-emerald-100 text-emerald-800',
  Finalizada: 'bg-blue-100 text-blue-800',
  Retirada: 'bg-slate-200 text-slate-700',
};

function parseIsoToLocalDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const d = new Date(year, month, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

function getReturnCountdownLabel(
  returnDate: string,
  status: InvestmentStatus
): { label: string; toneClass: string } {
  if (status !== 'Activa') {
    return {
      label: status === 'Finalizada' ? 'Retorno completado' : 'Retirada',
      toneClass: 'text-slate-500',
    };
  }
  const target = parseIsoToLocalDate(returnDate);
  const today = parseIsoToLocalDate(getTodayIsoDate());
  if (!target || !today) {
    return { label: returnDate, toneClass: 'text-slate-500' };
  }
  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays === 0) {
    return { label: 'Retorna hoy', toneClass: 'text-emerald-700 font-semibold' };
  }
  if (diffDays > 0) {
    return {
      label: `Faltan ${diffDays} ${diffDays === 1 ? 'día' : 'días'}`,
      toneClass: 'text-[#5B3DF5] font-semibold',
    };
  }
  const overdue = Math.abs(diffDays);
  return {
    label: `Venció hace ${overdue} ${overdue === 1 ? 'día' : 'días'}`,
    toneClass: 'text-amber-700 font-semibold',
  };
}

function defaultDatesForMonth(monthId: string): {
  startDate: string;
  returnDate: string;
} {
  const [yStr, mStr] = monthId.split('-');
  const year = parseInt(yStr ?? '2026', 10);
  const month = parseInt(mStr ?? '12', 10);
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const returnDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  return { startDate, returnDate };
}

export function InvestmentsScreen({
  datasets,
  activeMonthId,
  investments,
  onSaveInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
  onBackToDashboard,
}: InvestmentsScreenProps) {
  const [periodFilter, setPeriodFilter] = useState<'all' | 'active-month'>('all');
  const [statusFilter, setStatusFilter] = useState<'Todas' | InvestmentStatus>(
    'Todas'
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<InvestmentRecord | null>(
    null
  );

  const initialDates = defaultDatesForMonth(activeMonthId);
  const [name, setName] = useState('');
  const [type, setType] = useState<InvestmentType>('Ahorro programado');
  const [institution, setInstitution] = useState('');
  const [monthId, setMonthId] = useState(activeMonthId);
  const [investedDigits, setInvestedDigits] = useState('');
  const [returnDigits, setReturnDigits] = useState('');
  const [annualRateText, setAnnualRateText] = useState('');
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [returnDate, setReturnDate] = useState(initialDates.returnDate);
  const [status, setStatus] = useState<InvestmentStatus>('Activa');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeMonthId) ?? datasets[0],
    [datasets, activeMonthId]
  );

  const monthLabelById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of datasets) {
      map[d.id] = `${d.monthLabel} ${d.year}`;
    }
    return map;
  }, [datasets]);

  const filteredInvestments = useMemo(() => {
    return investments.filter((inv) => {
      if (periodFilter === 'active-month' && inv.monthId !== activeMonthId) {
        return false;
      }
      if (statusFilter !== 'Todas' && inv.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [investments, periodFilter, activeMonthId, statusFilter]);

  const kpis = useMemo(() => {
    const scope =
      periodFilter === 'active-month'
        ? investments.filter((i) => i.monthId === activeMonthId)
        : investments;
    const activeItems = scope.filter((i) => i.status === 'Activa');
    const totalInvestedActive = activeItems.reduce(
      (sum, i) => sum + i.investedAmount,
      0
    );
    const totalExpectedGainActive = activeItems.reduce(
      (sum, i) => sum + i.expectedReturnAmount,
      0
    );
    const totalProjectedReturn = totalInvestedActive + totalExpectedGainActive;
    const nextReturnItem = [...activeItems].sort((a, b) =>
      a.returnDate.localeCompare(b.returnDate)
    )[0];
    return {
      activeCount: activeItems.length,
      totalInvestedActive,
      totalExpectedGainActive,
      totalProjectedReturn,
      nextReturnItem,
    };
  }, [investments, periodFilter, activeMonthId]);

  const resetForm = (targetMonthId = activeMonthId) => {
    const dates = defaultDatesForMonth(targetMonthId);
    setEditingId(null);
    setName('');
    setType('Ahorro programado');
    setInstitution('');
    setMonthId(targetMonthId);
    setInvestedDigits('');
    setReturnDigits('');
    setAnnualRateText('');
    setStartDate(dates.startDate);
    setReturnDate(dates.returnDate);
    setStatus('Activa');
    setNotes('');
    setFormError(null);
  };

  const openCreateForm = () => {
    resetForm(activeMonthId);
    setIsFormOpen(true);
  };

  const openEditForm = (inv: InvestmentRecord) => {
    setEditingId(inv.id);
    setName(inv.name);
    setType(inv.type);
    setInstitution(inv.institution ?? '');
    setMonthId(inv.monthId);
    setInvestedDigits(String(inv.investedAmount));
    setReturnDigits(String(inv.expectedReturnAmount));
    setAnnualRateText(
      typeof inv.annualRatePct === 'number' && inv.annualRatePct > 0
        ? String(inv.annualRatePct)
        : ''
    );
    setStartDate(inv.startDate);
    setReturnDate(inv.returnDate);
    setStatus(inv.status);
    setNotes(inv.notes ?? '');
    setFormError(null);
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEstimateGain = () => {
    const capital = parseInt(investedDigits || '0', 10) || 0;
    const rate = parseFloat(annualRateText.replace(',', '.'));
    const d1 = parseIsoToLocalDate(startDate);
    const d2 = parseIsoToLocalDate(returnDate);

    if (capital <= 0 || Number.isNaN(rate) || rate <= 0 || !d1 || !d2) {
      setFormError(
        'Para estimar automáticamente, ingresa capital, tasa anual (%) y fechas válidas.'
      );
      return;
    }

    const days = Math.max(
      1,
      Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24))
    );
    const estimated = Math.round(capital * (rate / 100) * (days / 365));
    setReturnDigits(String(estimated));
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    const capital = parseInt(investedDigits || '0', 10) || 0;
    const expectedGain = parseInt(returnDigits || '0', 10) || 0;
    const parsedRate = annualRateText.trim()
      ? parseFloat(annualRateText.replace(',', '.'))
      : undefined;

    if (!cleanedName) {
      setFormError('Escribe un nombre para identificar tu inversión o ahorro.');
      return;
    }
    if (capital <= 0) {
      setFormError('El monto invertido debe ser mayor a $0 COP.');
      return;
    }
    if (expectedGain < 0) {
      setFormError('El valor a ganar no puede ser negativo.');
      return;
    }
    if (!startDate || !returnDate) {
      setFormError('Selecciona fecha de inicio y fecha de retorno.');
      return;
    }
    if (returnDate < startDate) {
      setFormError(
        'La fecha de retorno debe ser igual o posterior a la fecha de inicio.'
      );
      return;
    }

    const existing = editingId
      ? investments.find((i) => i.id === editingId)
      : undefined;

    const record: InvestmentRecord = {
      id: editingId ?? `inv-${Date.now()}`,
      monthId,
      name: cleanedName,
      type,
      investedAmount: capital,
      expectedReturnAmount: expectedGain,
      annualRatePct:
        parsedRate !== undefined && Number.isFinite(parsedRate) && parsedRate > 0
          ? Number(parsedRate.toFixed(2))
          : undefined,
      startDate,
      returnDate,
      status,
      institution: institution.trim() || undefined,
      notes: notes.trim() || undefined,
      createdAtMs: existing?.createdAtMs ?? Date.now(),
    };

    if (editingId) {
      await onUpdateInvestment(record);
    } else {
      await onSaveInvestment(record);
    }

    setIsFormOpen(false);
    resetForm(activeMonthId);
  };

  const investedNum = parseInt(investedDigits || '0', 10) || 0;
  const returnNum = parseInt(returnDigits || '0', 10) || 0;

  return (
    <div className="space-y-6 pb-20">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            aria-label="Volver al Dashboard"
            className="w-10 h-10 rounded-full bg-white border border-slate-200/90 text-[#0B1739] hover:bg-slate-50 flex items-center justify-center shrink-0 shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-2xl sm:text-[28px] font-display font-bold text-[#0B1739] tracking-tight leading-tight">
              Inversiones y ahorros programados
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Controla tu capital reservado, fecha de retorno y valor a ganar sin
              perderlo de vista.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => (isFormOpen ? setIsFormOpen(false) : openCreateForm())}
          className="h-11 px-5 rounded-full bg-[#5B3DF5] hover:bg-[#492CE0] text-white text-sm font-semibold shadow-sm hover:shadow transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shrink-0"
        >
          {isFormOpen ? (
            <>
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Cerrar formulario</span>
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Nueva inversión / ahorro</span>
            </>
          )}
        </button>
      </div>

      {/* Create / Edit Form Card */}
      <AnimatePresence>
        {isFormOpen && (
          <motion.section
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            aria-labelledby="form-inversion-titulo"
            className="card-mockup p-6 sm:p-7"
          >
            <div className="flex items-center justify-between gap-3 mb-5">
              <div>
                <h2
                  id="form-inversion-titulo"
                  className="text-lg font-display font-bold text-[#0B1739]"
                >
                  {editingId
                    ? 'Editar inversión o ahorro programado'
                    : 'Registrar nueva inversión o ahorro programado'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Define el capital invertido, la fecha de retorno y cuánto esperas
                  ganar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  resetForm(activeMonthId);
                }}
                aria-label="Cancelar"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label
                    htmlFor="inv-name"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Nombre de la inversión o ahorro *
                  </label>
                  <input
                    id="inv-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Ahorro programado diciembre o CDT 90 días"
                    maxLength={120}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inv-type"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Tipo *
                  </label>
                  <select
                    id="inv-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as InvestmentType)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  >
                    {INVESTMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label
                    htmlFor="inv-amount"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Monto invertido (COP) *
                  </label>
                  <input
                    id="inv-amount"
                    type="text"
                    inputMode="numeric"
                    value={
                      investedDigits ? `$${formatNumberDots(investedNum)}` : ''
                    }
                    onChange={(e) =>
                      setInvestedDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="$500.000"
                    className="w-full px-3.5 py-2.5 text-sm font-semibold tabular-cop bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inv-return-amount"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Valor a ganar (COP) *
                  </label>
                  <input
                    id="inv-return-amount"
                    type="text"
                    inputMode="numeric"
                    value={returnDigits ? `$${formatNumberDots(returnNum)}` : ''}
                    onChange={(e) =>
                      setReturnDigits(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="$45.000"
                    className="w-full px-3.5 py-2.5 text-sm font-semibold tabular-cop bg-slate-50 border border-slate-200 rounded-xl text-emerald-700 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inv-rate"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Rentabilidad anual % (opcional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="inv-rate"
                      type="text"
                      inputMode="decimal"
                      value={annualRateText}
                      onChange={(e) =>
                        setAnnualRateText(e.target.value.replace(/[^0-9.,]/g, ''))
                      }
                      placeholder="11.5"
                      className="w-full px-3 py-2.5 text-sm tabular-cop bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                    />
                    <button
                      type="button"
                      onClick={handleEstimateGain}
                      title="Estimar valor a ganar según tasa y fechas"
                      className="px-2.5 py-2.5 rounded-xl bg-slate-100 hover:bg-[#5B3DF5]/10 text-xs font-semibold text-[#5B3DF5] whitespace-nowrap cursor-pointer shrink-0"
                    >
                      Estimar
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="inv-month"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Mes asociado *
                  </label>
                  <select
                    id="inv-month"
                    value={monthId}
                    onChange={(e) => setMonthId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  >
                    {datasets.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.monthLabel} {d.year}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label
                    htmlFor="inv-start"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Fecha de inicio *
                  </label>
                  <input
                    id="inv-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inv-return-date"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Fecha de retorno *
                  </label>
                  <input
                    id="inv-return-date"
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inv-institution"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Entidad o banco (opcional)
                  </label>
                  <input
                    id="inv-institution"
                    type="text"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    placeholder="Ej: Bancolombia, Nu, Nequi"
                    maxLength={80}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inv-status"
                    className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                  >
                    Estado
                  </label>
                  <select
                    id="inv-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as InvestmentStatus)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  >
                    {INVESTMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="inv-notes"
                  className="block text-xs font-semibold text-[#0B1739] mb-1.5"
                >
                  Notas adicionales (opcional)
                </label>
                <input
                  id="inv-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Renovación automática o meta de ahorro familiar"
                  maxLength={500}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                />
              </div>

              {investedNum > 0 && (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-slate-600">
                    Total proyectado al retorno ({returnDate}):
                  </span>
                  <span className="text-sm font-display font-bold text-[#0B1739] tabular-cop">
                    {formatCOP(investedNum + returnNum)}{' '}
                    <span className="text-emerald-700 font-semibold">
                      (+{formatCOP(returnNum)} ganancia)
                    </span>
                  </span>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    resetForm(activeMonthId);
                  }}
                  className="h-10 px-5 rounded-full bg-white border border-slate-200 text-slate-700 hover:text-[#0B1739] text-sm font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-10 px-6 rounded-full bg-[#5B3DF5] hover:bg-[#492CE0] text-white text-sm font-semibold shadow-sm cursor-pointer"
                >
                  {editingId ? 'Guardar cambios' : 'Guardar inversión'}
                </button>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-mockup p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-500">
              Capital invertido activo
            </span>
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-[#5B3DF5] flex items-center justify-center">
              <PiggyBank className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-xl font-display font-bold text-[#0B1739] tabular-cop">
            {formatCOP(kpis.totalInvestedActive)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {kpis.activeCount}{' '}
            {kpis.activeCount === 1 ? 'inversión activa' : 'inversiones activas'}
          </p>
        </div>

        <div className="card-mockup p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-500">
              Valor total a ganar
            </span>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-xl font-display font-bold text-emerald-700 tabular-cop">
            +{formatCOP(kpis.totalExpectedGainActive)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Rendimiento esperado en activas
          </p>
        </div>

        <div className="card-mockup p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-500">
              Total proyectado al retorno
            </span>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
              <Coins className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-xl font-display font-bold text-[#0B1739] tabular-cop">
            {formatCOP(kpis.totalProjectedReturn)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Capital + ganancia esperada
          </p>
        </div>

        <div className="card-mockup p-5 bg-[#0B1739] text-white border-[#0B1739]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-300">
              Próximo retorno
            </span>
            <div className="w-9 h-9 rounded-full bg-white/10 text-amber-300 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          {kpis.nextReturnItem ? (
            <>
              <p className="text-lg font-display font-bold text-white truncate">
                {kpis.nextReturnItem.returnDate}
              </p>
              <p className="text-xs text-slate-300 mt-1 truncate">
                {kpis.nextReturnItem.name} ·{' '}
                {formatCOP(
                  kpis.nextReturnItem.investedAmount +
                    kpis.nextReturnItem.expectedReturnAmount
                )}
              </p>
            </>
          ) : (
            <>
              <p className="text-lg font-display font-bold text-slate-200">
                Sin retornos activos
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Registra un ahorro programado o CDT
              </p>
            </>
          )}
        </div>
      </div>

      {/* Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-white border border-slate-200/90 rounded-full">
          <button
            type="button"
            onClick={() => setPeriodFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              periodFilter === 'all'
                ? 'bg-[#0B1739] text-white'
                : 'text-slate-600 hover:text-[#0B1739]'
            }`}
          >
            Todo el año 2026
          </button>
          <button
            type="button"
            onClick={() => setPeriodFilter('active-month')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              periodFilter === 'active-month'
                ? 'bg-[#0B1739] text-white'
                : 'text-slate-600 hover:text-[#0B1739]'
            }`}
          >
            Solo {activeDataset.monthLabel}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['Todas', ...INVESTMENT_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#5B3DF5] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-[#0B1739]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State or List */}
      {filteredInvestments.length === 0 ? (
        <section className="card-mockup px-6 py-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#5B3DF5]/10 text-[#5B3DF5] flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-display font-bold text-[#0B1739]">
            Aún no tienes inversiones registradas aquí
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5">
            Crea un ahorro programado, CDT o bolsillo indicando tu capital, la
            fecha de retorno y el valor que esperas ganar.
          </p>
          <button
            type="button"
            onClick={openCreateForm}
            className="mt-5 h-11 px-6 rounded-full bg-[#5B3DF5] hover:bg-[#492CE0] text-white text-sm font-semibold shadow-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Registrar primera inversión</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredInvestments.map((inv) => {
            const totalReturn = inv.investedAmount + inv.expectedReturnAmount;
            const countdown = getReturnCountdownLabel(inv.returnDate, inv.status);
            return (
              <article
                key={inv.id}
                className="card-mockup p-5 sm:p-6 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          STATUS_BADGE_CLASS[inv.status]
                        }`}
                      >
                        {inv.status}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                        {inv.type}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">
                        {monthLabelById[inv.monthId] ?? inv.monthId}
                      </span>
                    </div>
                    <h3 className="text-base font-display font-bold text-[#0B1739] truncate">
                      {inv.name}
                    </h3>
                    {inv.institution && (
                      <p className="text-xs text-slate-500 inline-flex items-center gap-1 mt-0.5">
                        <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{inv.institution}</span>
                      </p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-500">Al retorno</p>
                    <p className="text-lg font-display font-bold text-[#0B1739] tabular-cop">
                      {formatCOP(totalReturn)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 border border-slate-200/70 p-3 text-xs">
                  <div>
                    <p className="text-slate-500">Invertido</p>
                    <p className="font-bold text-[#0B1739] tabular-cop mt-0.5">
                      {formatCOP(inv.investedAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Valor a ganar</p>
                    <p className="font-bold text-emerald-700 tabular-cop mt-0.5">
                      +{formatCOP(inv.expectedReturnAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Retorno</p>
                    <p className="font-bold text-[#0B1739] tabular-cop mt-0.5">
                      {inv.returnDate}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <p className={countdown.toneClass}>{countdown.label}</p>
                    <p className="text-slate-400">
                      Inicio: {inv.startDate}
                      {inv.annualRatePct ? ` · ${inv.annualRatePct}% E.A.` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {inv.status === 'Activa' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateInvestment({ ...inv, status: 'Finalizada' })
                        }
                        title="Marcar inversión como finalizada"
                        className="h-8 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Finalizar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditForm(inv)}
                      aria-label={`Editar ${inv.name}`}
                      className="h-8 px-3 rounded-full bg-slate-100 hover:bg-slate-200 text-[#0B1739] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(inv)}
                      aria-label={`Eliminar ${inv.name}`}
                      className="h-8 w-8 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {inv.notes && (
                  <p className="text-xs text-slate-500 border-t border-slate-100 pt-2.5">
                    {inv.notes}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {pendingDelete && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-inv-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingDelete(null)}
              className="fixed inset-0 bg-[#0B1739]/40 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative z-10 w-full max-w-sm bg-white rounded-[24px] border border-slate-200 p-6 shadow-2xl space-y-4"
            >
              <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="delete-inv-title"
                  className="text-lg font-display font-bold text-[#0B1739]"
                >
                  ¿Eliminar esta inversión?
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Se eliminará <strong>{pendingDelete.name}</strong> (
                  {formatCOP(pendingDelete.investedAmount)}). Esta acción no se
                  puede deshacer.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingDelete(null)}
                  className="h-10 px-4 rounded-full bg-white border border-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = pendingDelete;
                    setPendingDelete(null);
                    void onDeleteInvestment(target);
                  }}
                  className="h-10 px-5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Eliminar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

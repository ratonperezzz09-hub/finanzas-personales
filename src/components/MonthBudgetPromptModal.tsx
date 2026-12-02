import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowRight, Calendar, Wallet, X } from 'lucide-react';
import {
  formatCOP,
  formatNumberDots,
  type MonthlyBudgetDataset,
} from '../data/budgetData';

interface MonthBudgetPromptModalProps {
  dataset: MonthlyBudgetDataset | null;
  suggestedDefaultBudget: number;
  onCancel: () => void;
  onConfirm: (dataset: MonthlyBudgetDataset, monthlyIncome: number) => Promise<void>;
}

const PRESET_AMOUNTS = [0, 1500000, 2500000, 3500000, 5000000];

export function MonthBudgetPromptModal({
  dataset,
  suggestedDefaultBudget,
  onCancel,
  onConfirm,
}: MonthBudgetPromptModalProps) {
  const [rawDigits, setRawDigits] = useState('0');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (dataset) {
      const initial =
        dataset.monthlyBudget > 0
          ? dataset.monthlyBudget
          : suggestedDefaultBudget > 0
          ? suggestedDefaultBudget
          : 0;
      setRawDigits(String(initial));
      setErrorMsg(null);
      setIsSaving(false);
    }
  }, [dataset, suggestedDefaultBudget]);

  const hasDigits = rawDigits.trim().length > 0;
  const numericAmount = hasDigits ? parseInt(rawDigits, 10) || 0 : 0;

  const handleAmountChange = (value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 10);
    setRawDigits(digitsOnly);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!dataset || isSaving) return;

    if (!hasDigits || numericAmount < 0) {
      setErrorMsg('Ingresa un monto válido (puedes ingresar $0 COP).');
      return;
    }

    setErrorMsg(null);
    setIsSaving(true);
    try {
      await onConfirm(dataset, numericAmount);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar el ingreso de este mes. Intenta nuevamente.'
      );
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {dataset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="month-prompt-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={isSaving ? undefined : onCancel}
            className="fixed inset-0 bg-[#0B1739]/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[460px] bg-white rounded-[26px] border border-slate-200/80 shadow-2xl overflow-hidden"
          >
            <div className="bg-[#0B1739] text-white px-6 py-5 flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-medium text-slate-200 mb-2.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Nuevo mes seleccionado</span>
                </div>
                <h2
                  id="month-prompt-title"
                  className="text-lg sm:text-xl font-display font-bold tracking-tight"
                >
                  Ingreso de {dataset.monthLabel} {dataset.year}
                </h2>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  ¿Cuánto es tu ingreso o presupuesto mensual para este nuevo mes?
                  Puedes dejarlo en $0 COP si no recibes ingreso este mes.
                </p>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={onCancel}
                aria-label="Cancelar cambio de mes"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div>
                <label
                  htmlFor="month-income-input"
                  className="block text-sm font-semibold text-[#0B1739] mb-2"
                >
                  Ingreso mensual de {dataset.monthLabel} (COP)
                </label>

                <div className="relative">
                  <Wallet
                    className="w-5 h-5 text-[#5B3DF5] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="month-income-input"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={hasDigits ? `$${formatNumberDots(numericAmount)}` : ''}
                    onChange={(e) => handleAmountChange(e.target.value)}
                    disabled={isSaving}
                    placeholder="$0"
                    className="w-full pl-12 pr-16 py-3 text-xl font-display font-bold tabular-cop bg-slate-50 border border-slate-200 rounded-2xl text-[#0B1739] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    COP
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {PRESET_AMOUNTS.map((preset) => {
                    const isSelected = hasDigits && numericAmount === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          setRawDigits(String(preset));
                          setErrorMsg(null);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold tabular-cop transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#5B3DF5] text-white'
                            : 'bg-slate-100 hover:bg-[#5B3DF5]/10 text-slate-700 hover:text-[#5B3DF5]'
                        }`}
                      >
                        {preset === 0 ? '$0 (Sin ingreso)' : formatCOP(preset)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-start gap-2"
                >
                  <AlertCircle
                    className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={onCancel}
                  className="w-full sm:w-auto h-11 px-5 rounded-full bg-white border border-slate-200 text-slate-700 hover:text-[#0B1739] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !hasDigits || numericAmount < 0}
                  className="w-full sm:w-auto h-11 px-6 rounded-full bg-[#5B3DF5] hover:bg-[#492CE0] text-white text-sm font-semibold shadow-sm transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <span>
                    {isSaving
                      ? 'Guardando...'
                      : `Confirmar ingreso de ${dataset.monthLabel}`}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

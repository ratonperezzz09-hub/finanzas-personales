import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  PiggyBank,
} from 'lucide-react';
import {
  formatCOP,
  type InvestmentRecord,
  type MonthlyBudgetDataset,
} from '../data/budgetData';
import {
  exportAnnualPdfReport,
  exportMonthlyPdfReport,
} from '../services/pdfReportExporter';

interface ReportsScreenProps {
  userName: string;
  datasets: MonthlyBudgetDataset[];
  activeMonthId: string;
  investments: InvestmentRecord[];
  onBackToDashboard: () => void;
}

export function ReportsScreen({
  userName,
  datasets,
  activeMonthId,
  investments,
  onBackToDashboard,
}: ReportsScreenProps) {
  const [selectedReportMonthId, setSelectedReportMonthId] =
    useState(activeMonthId);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const selectedDataset = useMemo(
    () => datasets.find((d) => d.id === selectedReportMonthId) ?? datasets[0],
    [datasets, selectedReportMonthId]
  );

  const monthlyPreview = useMemo(() => {
    const incomes = selectedDataset.incomes.reduce((s, i) => s + i.amount, 0);
    const available = selectedDataset.monthlyBudget + incomes;
    const spent = selectedDataset.expenses.reduce((s, e) => s + e.amount, 0);
    const monthInvs = investments.filter(
      (i) => i.monthId === selectedDataset.id
    );
    return {
      available,
      spent,
      balance: available - spent,
      movementsCount:
        selectedDataset.expenses.length + selectedDataset.incomes.length,
      investmentsCount: monthInvs.length,
    };
  }, [selectedDataset, investments]);

  const annualPreview = useMemo(() => {
    const year = selectedDataset.year;
    const yearMonths = datasets.filter((d) => d.year === year);
    const available = yearMonths.reduce(
      (s, m) =>
        s +
        m.monthlyBudget +
        m.incomes.reduce((acc, i) => acc + i.amount, 0),
      0
    );
    const spent = yearMonths.reduce(
      (s, m) => s + m.expenses.reduce((acc, e) => acc + e.amount, 0),
      0
    );
    const yearInvs = investments.filter((i) =>
      i.monthId.startsWith(`${year}-`)
    );
    const invested = yearInvs.reduce((s, i) => s + i.investedAmount, 0);
    const expectedGain = yearInvs.reduce(
      (s, i) => s + i.expectedReturnAmount,
      0
    );

    return {
      year,
      available,
      spent,
      balance: available - spent,
      invested,
      expectedGain,
    };
  }, [datasets, investments, selectedDataset.year]);

  const handleDownloadMonthly = () => {
    exportMonthlyPdfReport({
      userName,
      dataset: selectedDataset,
      investments,
    });
    setExportNotice(
      `PDF mensual generado: reporte-mensual-${selectedDataset.id}.pdf`
    );
  };

  const handleDownloadAnnual = () => {
    exportAnnualPdfReport({
      userName,
      year: annualPreview.year,
      datasets,
      investments,
    });
    setExportNotice(
      `PDF anual generado: reporte-anual-${annualPreview.year}.pdf`
    );
  };

  return (
    <div className="space-y-6 pb-20">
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
            Exportar reportes en PDF
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Descarga el resumen de tus ingresos, gastos por categoría,
            movimientos e inversiones mensuales o anuales.
          </p>
        </div>
      </div>

      {exportNotice && (
        <div
          role="status"
          className="flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-900 text-sm"
        >
          <CheckCircle2
            className="w-5 h-5 text-emerald-600 shrink-0"
            aria-hidden="true"
          />
          <span className="font-medium">{exportNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly PDF Card */}
        <section className="card-mockup p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#5B3DF5]/10 text-[#5B3DF5] text-xs font-semibold mb-2">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reporte por mes</span>
                </div>
                <h2 className="text-xl font-display font-bold text-[#0B1739]">
                  Reporte Mensual (PDF)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Incluye resumen financiero, desglose por categoría del hogar,
                  movimientos e inversiones del mes elegido.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="pdf-month-select"
                className="block text-xs font-semibold text-[#0B1739] mb-1.5"
              >
                Selecciona el mes a exportar
              </label>
              <select
                id="pdf-month-select"
                value={selectedReportMonthId}
                onChange={(e) => setSelectedReportMonthId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl text-[#0B1739] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/20 focus:border-[#5B3DF5]"
              >
                {datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.monthLabel} {d.year}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-xs">
              <div>
                <p className="text-slate-500">Presupuesto + Ingresos</p>
                <p className="text-sm font-bold text-[#0B1739] tabular-cop mt-0.5">
                  {formatCOP(monthlyPreview.available)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Total gastado</p>
                <p className="text-sm font-bold text-[#0B1739] tabular-cop mt-0.5">
                  {formatCOP(monthlyPreview.spent)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Saldo del mes</p>
                <p
                  className={`text-sm font-bold tabular-cop mt-0.5 ${
                    monthlyPreview.balance < 0
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {formatCOP(monthlyPreview.balance)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Registros incluidos</p>
                <p className="text-sm font-bold text-[#0B1739] tabular-cop mt-0.5">
                  {monthlyPreview.movementsCount} mov. ·{' '}
                  {monthlyPreview.investmentsCount} inv.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadMonthly}
            className="w-full h-12 rounded-full bg-[#5B3DF5] hover:bg-[#492CE0] text-white text-sm font-semibold shadow-sm hover:shadow transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileDown className="w-4 h-4" aria-hidden="true" />
            <span>
              Descargar PDF de {selectedDataset.monthLabel} {selectedDataset.year}
            </span>
          </button>
        </section>

        {/* Annual PDF Card */}
        <section className="bg-[#0B1739] text-white rounded-[24px] p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-[0_14px_34px_-12px_rgba(11,23,57,0.35)]">
          <div className="space-y-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-amber-300 text-xs font-semibold mb-2">
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Consolidado anual</span>
              </div>
              <h2 className="text-xl font-display font-bold text-white">
                Reporte Anual {annualPreview.year} (PDF)
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Comparativo de los 12 meses, consolidado por categoría de gastos
                y portafolio completo de inversiones.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white/10 border border-white/10 p-4 text-xs">
              <div>
                <p className="text-slate-300">Disponible acumulado</p>
                <p className="text-sm font-bold text-white tabular-cop mt-0.5">
                  {formatCOP(annualPreview.available)}
                </p>
              </div>
              <div>
                <p className="text-slate-300">Gastado en {annualPreview.year}</p>
                <p className="text-sm font-bold text-white tabular-cop mt-0.5">
                  {formatCOP(annualPreview.spent)}
                </p>
              </div>
              <div>
                <p className="text-slate-300">Balance neto anual</p>
                <p
                  className={`text-sm font-bold tabular-cop mt-0.5 ${
                    annualPreview.balance < 0
                      ? 'text-rose-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {formatCOP(annualPreview.balance)}
                </p>
              </div>
              <div>
                <p className="text-slate-300 inline-flex items-center gap-1">
                  <PiggyBank className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Invertido / Ganancia</span>
                </p>
                <p className="text-sm font-bold text-amber-300 tabular-cop mt-0.5">
                  {formatCOP(annualPreview.invested)} (+
                  {formatCOP(annualPreview.expectedGain)})
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadAnnual}
            className="w-full h-12 rounded-full bg-white hover:bg-slate-100 text-[#0B1739] text-sm font-semibold shadow-sm transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileDown className="w-4 h-4" aria-hidden="true" />
            <span>Descargar PDF Anual {annualPreview.year}</span>
          </button>
        </section>
      </div>
    </div>
  );
}

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CATEGORY_LIST,
  formatCOP,
  formatPercent,
  getTodayIsoDate,
  type InvestmentRecord,
  type MonthlyBudgetDataset,
} from '../data/budgetData';

interface AutoTableDoc extends jsPDF {
  lastAutoTable?: { finalY: number };
}

function getNextY(doc: AutoTableDoc, fallback = 48): number {
  return (doc.lastAutoTable?.finalY ?? fallback) + 8;
}

function addBrandHeader(
  doc: jsPDF,
  title: string,
  subtitle: string
): number {
  doc.setFillColor(11, 23, 57); // #0B1739
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(subtitle, 14, 22);

  doc.setTextColor(11, 23, 57);
  return 40;
}

export function exportMonthlyPdfReport(params: {
  userName: string;
  dataset: MonthlyBudgetDataset;
  investments: InvestmentRecord[];
}): void {
  const { userName, dataset, investments } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as AutoTableDoc;
  const today = getTodayIsoDate();

  const totalIncomes = dataset.incomes.reduce((s, i) => s + i.amount, 0);
  const totalAvailable = dataset.monthlyBudget + totalIncomes;
  const totalSpent = dataset.expenses.reduce((s, e) => s + e.amount, 0);
  const remainingBalance = totalAvailable - totalSpent;

  const monthInvestments = investments.filter((inv) => inv.monthId === dataset.id);
  const totalInvested = monthInvestments.reduce(
    (s, i) => s + i.investedAmount,
    0
  );
  const totalExpectedGain = monthInvestments.reduce(
    (s, i) => s + i.expectedReturnAmount,
    0
  );

  let y = addBrandHeader(
    doc,
    `Reporte Mensual - ${dataset.monthLabel} ${dataset.year}`,
    `Mi Presupuesto Mensual · Cuenta: ${userName} · Generado: ${today}`
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Resumen ejecutivo del mes', 14, y);

  autoTable(doc, {
    startY: y + 3,
    head: [['Indicador', 'Valor']],
    body: [
      ['Ingreso / Presupuesto base del mes', formatCOP(dataset.monthlyBudget)],
      ['Ingresos adicionales registrados', formatCOP(totalIncomes)],
      ['Total disponible del mes', formatCOP(totalAvailable)],
      ['Total gastado', formatCOP(totalSpent)],
      [
        'Saldo disponible',
        `${formatCOP(remainingBalance)} (${
          remainingBalance < 0 ? 'Balance negativo' : 'Balance positivo'
        })`,
      ],
      ['Capital en inversiones del mes', formatCOP(totalInvested)],
      ['Valor a ganar proyectado', formatCOP(totalExpectedGain)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [11, 23, 57], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  y = getNextY(doc, y + 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Gastos por categoría', 14, y);

  const categoryRows = CATEGORY_LIST.map((cat) => {
    const items = dataset.expenses.filter((e) => e.category === cat);
    const sum = items.reduce((s, e) => s + e.amount, 0);
    const pct = totalSpent > 0 ? (sum / totalSpent) * 100 : 0;
    return { cat, count: items.length, sum, pct };
  })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.sum - a.sum)
    .map((r) => [
      r.cat,
      String(r.count),
      formatCOP(r.sum),
      formatPercent(r.pct),
    ]);

  autoTable(doc, {
    startY: y + 3,
    head: [['Categoría', 'Gastos', 'Total', '% del gasto']],
    body:
      categoryRows.length > 0
        ? categoryRows
        : [['Sin gastos registrados este mes', '0', '$0 COP', '0,0%']],
    theme: 'striped',
    headStyles: { fillColor: [91, 61, 245], textColor: 255, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 2.3 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
  });

  y = getNextY(doc, y + 30);
  if (y > 240) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Detalle de movimientos (gastos e ingresos)', 14, y);

  const combinedMovements = [
    ...dataset.expenses.map((e) => ({
      day: e.day,
      date: e.dateLabel,
      kind: 'Gasto',
      concept: e.concept,
      category: e.category,
      amount: `-${formatCOP(e.amount)}`,
    })),
    ...dataset.incomes.map((i) => ({
      day: i.day,
      date: i.dateLabel,
      kind: 'Ingreso',
      concept: i.concept,
      category: i.category,
      amount: `+${formatCOP(i.amount)}`,
    })),
  ].sort((a, b) => a.day - b.day);

  autoTable(doc, {
    startY: y + 3,
    head: [['Fecha', 'Tipo', 'Concepto', 'Categoría', 'Monto']],
    body:
      combinedMovements.length > 0
        ? combinedMovements.map((m) => [
            m.date,
            m.kind,
            m.concept,
            m.category,
            m.amount,
          ])
        : [['—', '—', 'No hay movimientos registrados en este mes', '—', '$0 COP']],
    theme: 'striped',
    headStyles: { fillColor: [11, 23, 57], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.2 },
    columnStyles: { 4: { halign: 'right', fontStyle: 'bold' } },
  });

  if (monthInvestments.length > 0) {
    y = getNextY(doc, y + 30);
    if (y > 240) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('4. Inversiones y ahorros programados del mes', 14, y);

    autoTable(doc, {
      startY: y + 3,
      head: [
        [
          'Nombre',
          'Tipo',
          'Capital',
          'Valor a ganar',
          'Total retorno',
          'Fecha retorno',
          'Estado',
        ],
      ],
      body: monthInvestments.map((inv) => [
        inv.name,
        inv.type,
        formatCOP(inv.investedAmount),
        formatCOP(inv.expectedReturnAmount),
        formatCOP(inv.investedAmount + inv.expectedReturnAmount),
        inv.returnDate,
        inv.status,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105], textColor: 255, fontSize: 8 },
      styles: { fontSize: 7.8, cellPadding: 2 },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
    });
  }

  doc.save(`reporte-mensual-${dataset.id}.pdf`);
}

export function exportAnnualPdfReport(params: {
  userName: string;
  year: number;
  datasets: MonthlyBudgetDataset[];
  investments: InvestmentRecord[];
}): void {
  const { userName, year, datasets, investments } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as AutoTableDoc;
  const today = getTodayIsoDate();

  const chronologicalMonths = [...datasets]
    .filter((d) => d.year === year)
    .sort((a, b) => a.id.localeCompare(b.id));

  const annualBaseBudget = chronologicalMonths.reduce(
    (s, m) => s + m.monthlyBudget,
    0
  );
  const annualIncomes = chronologicalMonths.reduce(
    (s, m) => s + m.incomes.reduce((acc, i) => acc + i.amount, 0),
    0
  );
  const annualAvailable = annualBaseBudget + annualIncomes;
  const annualSpent = chronologicalMonths.reduce(
    (s, m) => s + m.expenses.reduce((acc, e) => acc + e.amount, 0),
    0
  );
  const annualBalance = annualAvailable - annualSpent;

  const yearInvestments = investments.filter((inv) =>
    inv.monthId.startsWith(`${year}-`)
  );
  const annualInvested = yearInvestments.reduce(
    (s, i) => s + i.investedAmount,
    0
  );
  const annualExpectedGain = yearInvestments.reduce(
    (s, i) => s + i.expectedReturnAmount,
    0
  );

  let y = addBrandHeader(
    doc,
    `Reporte Anual ${year}`,
    `Mi Presupuesto Mensual · Cuenta: ${userName} · Generado: ${today}`
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`1. Consolidado financiero ${year}`, 14, y);

  autoTable(doc, {
    startY: y + 3,
    head: [['Indicador anual', 'Valor']],
    body: [
      ['Presupuestos base acumulados', formatCOP(annualBaseBudget)],
      ['Ingresos adicionales del año', formatCOP(annualIncomes)],
      ['Total disponible en el año', formatCOP(annualAvailable)],
      ['Total gastado en el año', formatCOP(annualSpent)],
      ['Balance neto anual', formatCOP(annualBalance)],
      ['Total invertido / ahorrado en el año', formatCOP(annualInvested)],
      ['Ganancia esperada en inversiones', formatCOP(annualExpectedGain)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [11, 23, 57], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 2.5 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  y = getNextY(doc, y + 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Comparativo mes a mes', 14, y);

  autoTable(doc, {
    startY: y + 3,
    head: [
      ['Mes', 'Configurado', 'Presupuesto', 'Ingresos', 'Gastado', 'Saldo', '# Gastos'],
    ],
    body: chronologicalMonths.map((m) => {
      const mInc = m.incomes.reduce((s, i) => s + i.amount, 0);
      const mSpent = m.expenses.reduce((s, e) => s + e.amount, 0);
      const mBal = m.monthlyBudget + mInc - mSpent;
      return [
        m.monthLabel,
        m.budgetConfirmed ? 'Sí' : 'Pend.',
        formatCOP(m.monthlyBudget),
        formatCOP(mInc),
        formatCOP(mSpent),
        formatCOP(mBal),
        String(m.expenses.length),
      ];
    }),
    theme: 'striped',
    headStyles: { fillColor: [91, 61, 245], textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.8, cellPadding: 2 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
      6: { halign: 'center' },
    },
  });

  y = getNextY(doc, y + 35);
  if (y > 230) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Distribución anual por categoría', 14, y);

  const allExpenses = chronologicalMonths.flatMap((m) => m.expenses);
  const annualCatRows = CATEGORY_LIST.map((cat) => {
    const items = allExpenses.filter((e) => e.category === cat);
    const sum = items.reduce((s, e) => s + e.amount, 0);
    const pct = annualSpent > 0 ? (sum / annualSpent) * 100 : 0;
    return { cat, count: items.length, sum, pct };
  })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.sum - a.sum)
    .map((r) => [
      r.cat,
      String(r.count),
      formatCOP(r.sum),
      formatPercent(r.pct),
    ]);

  autoTable(doc, {
    startY: y + 3,
    head: [['Categoría', 'Movimientos', 'Total gastado', '% anual']],
    body:
      annualCatRows.length > 0
        ? annualCatRows
        : [['Sin gastos registrados en el año', '0', '$0 COP', '0,0%']],
    theme: 'striped',
    headStyles: { fillColor: [11, 23, 57], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'right' },
      3: { halign: 'right' },
    },
  });

  if (yearInvestments.length > 0) {
    y = getNextY(doc, y + 30);
    if (y > 235) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`4. Inversiones y ahorros programados ${year}`, 14, y);

    autoTable(doc, {
      startY: y + 3,
      head: [
        [
          'Nombre',
          'Mes',
          'Tipo',
          'Capital',
          'Valor a ganar',
          'Fecha retorno',
          'Estado',
        ],
      ],
      body: yearInvestments.map((inv) => [
        inv.name,
        inv.monthId,
        inv.type,
        formatCOP(inv.investedAmount),
        formatCOP(inv.expectedReturnAmount),
        inv.returnDate,
        inv.status,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105], textColor: 255, fontSize: 8 },
      styles: { fontSize: 7.8, cellPadding: 2 },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
    });
  }

  doc.save(`reporte-anual-${year}.pdf`);
}

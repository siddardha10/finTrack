import { jsPDF } from "jspdf";
import { getLoanTypeLabel, getPaymentSplit } from "./loanCalculations";

// ─── Currency formatter ───────────────────────────────────────────────────────
// jsPDF's built-in Helvetica does NOT include the ₹ glyph — it renders as "¹".
// We use "Rs." which is safe with every built-in font and unambiguous in Indian context.
const fmt = (n) => "Rs. " + (Number(n) || 0).toLocaleString("en-IN");

// ─────────────────────────────────────────────────────────────────────────────
//  generateBorrowerReport(borrower)
//
//  Generates one clean, standalone PDF for a single borrower.
//  Call this in a loop over your borrowers array to get one file per borrower.
//
//  Layout (matches the uploaded PDF structure exactly):
//    HEADER
//    BORROWER INFORMATION
//    LOAN SUMMARY
//    INTEREST & PAYMENTS
//    COMPLETE PAYMENT HISTORY   ← column headers repeat after page breaks (fix #4)
//    PENALTIES (if any)
//    FOOTER
// ─────────────────────────────────────────────────────────────────────────────
export function generateBorrowerReport(borrower) {
  const doc   = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 50;
  let y        = margin;
  const pageW  = doc.internal.pageSize.getWidth();
  const pageH  = doc.internal.pageSize.getHeight();
  const lineH  = 16;

  // ── page-break guard ──────────────────────────────────────────────────────
  const checkPage = (needed = 80) => {
    if (y > pageH - needed) {
      doc.addPage();
      y = margin;
    }
  };

  // ── horizontal rule ───────────────────────────────────────────────────────
  const addSeparator = (color = [180, 180, 180], thickness = 0.5) => {
    checkPage(30);
    doc.setDrawColor(...color);
    doc.setLineWidth(thickness);
    doc.line(margin, y, pageW - margin, y);
    y += 10;
  };

  // ── section heading ───────────────────────────────────────────────────────
  const addSection = (text) => {
    checkPage(50);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(50, 50, 50);
    doc.text(text, margin, y);
    y += lineH - 2;
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.5);
    doc.line(margin, y - 4, pageW - margin, y - 4);
    y += 4;
  };

  // ── key / value row ───────────────────────────────────────────────────────
  // Label left-aligned, value right-aligned — proportional-font safe (fix #3)
  const addKV = (label, value, valueColor = [22, 27, 39]) => {
    checkPage(25);
    doc.setFontSize(9.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text(String(label), margin + 8, y);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(...valueColor);
    doc.text(String(value), pageW - margin - 8, y, { align: "right" });
    y += lineH;
  };

  const dateStr = new Date().toLocaleDateString("en-IN", {
    year: "numeric", month: "long", day: "numeric",
  });

  // ══ HEADER ════════════════════════════════════════════════════════════════
  doc.setFontSize(26);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(22, 27, 39);
  doc.text("FINTRACK", margin, y);
  y += 22;

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 100, 100);
  doc.text("Borrower Report", margin, y);
  y += 14;

  doc.setFontSize(9);
  doc.text(`Date: ${dateStr}`, margin, y);
  y += 10;

  addSeparator([50, 50, 50], 1);

  // ══ BORROWER INFORMATION ══════════════════════════════════════════════════
  addSection("BORROWER INFORMATION");

  addKV("Name",       borrower.name);
  addKV("Phone",      borrower.phone      || "—");
  addKV("Address",    borrower.address    || "—");
  addKV("Occupation", borrower.occupation || "—");
  addKV("Loan Type",  getLoanTypeLabel(borrower.loanType));
  addKV("Status",
    borrower.status.charAt(0).toUpperCase() + borrower.status.slice(1)
  );

  y += 4;
  addSeparator();

  // ══ LOAN SUMMARY ══════════════════════════════════════════════════════════
  addSection("LOAN SUMMARY");

  const principalPaid = (borrower.loanAmount || 0) - (borrower.remaining || 0);
  const pct = Math.max(0, Math.min(
    100,
    borrower.loanAmount ? Math.round((principalPaid / borrower.loanAmount) * 100) : 0
  ));

  addKV("Loan Amount",           fmt(borrower.loanAmount));
  addKV("Principal Paid",        fmt(principalPaid));
  addKV("Outstanding Principal", fmt(borrower.remaining));
  addKV("Recovery Percentage",   `${pct}%`);
  addKV("Interest Type",
    borrower.interestType === "percent" ? "Percentage" : "Fixed"
  );
  addKV("Interest Rate / Month",
    borrower.interestType === "percent"
      ? `${borrower.interestValue}%`
      : fmt(borrower.interestValue)
  );

  y += 4;
  addSeparator();

  // ══ INTEREST & PAYMENTS ═══════════════════════════════════════════════════
  addSection("INTEREST & PAYMENTS");

  const unpaid       = borrower.unpaidInterestPartial ?? borrower.accruedInterest ?? 0;
  const interestDue  = borrower.interestDueThisPeriod  ?? 0;
  const interestPaid = borrower.interestPaidThisPeriod ?? 0;
  const totalInterestCollected =
    (borrower.payments || []).reduce((sum, p) => {
      const split = getPaymentSplit(p);
      return sum + (split.interest || 0);
    }, 0);

  addKV("Interest Due This Month",  fmt(interestDue));
  addKV("Interest Paid This Month", fmt(interestPaid));
  addKV("Total Interest Collected", fmt(totalInterestCollected));
  addKV(
    "Unpaid Interest",
    fmt(unpaid),
    unpaid > 0 ? [220, 38, 38] : [22, 27, 39]
  );

  y += 4;
  addSeparator();

  // ══ COMPLETE PAYMENT HISTORY ══════════════════════════════════════════════
  addSection("COMPLETE PAYMENT HISTORY");

  const payments = (borrower.payments || []).filter(
    (p) => p.type !== "Interest Capitalized" && p.allocation !== "capitalize"
  );

  // Column X positions
  const col = {
    date:      margin + 8,
    cycle:     margin + 78,
    type:      margin + 148,
    principal: margin + 270,
    interest:  margin + 350,
    amount:    pageW - margin - 8,
  };

  // fix #4 — header drawing extracted so it can repeat after page breaks
  const drawPaymentHeader = () => {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(80, 80, 80);
    doc.text("Date",      col.date,      y);
    doc.text("Cycle",     col.cycle,     y);
    doc.text("Type",      col.type,      y);
    doc.text("Principal", col.principal, y);
    doc.text("Interest",  col.interest,  y);
    doc.text("Amount",    col.amount,    y, { align: "right" });
    y += 4;
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageW - margin, y);
    y += 8;
  };

  const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  if (payments.length > 0) {
    drawPaymentHeader();

    payments.forEach((p) => {
      // fix #4 — re-draw headers on every new page
      if (y > pageH - 60) {
        doc.addPage();
        y = margin + 10;
        drawPaymentHeader();
      }

      const split  = getPaymentSplit(p);
      const amount = p.amount || 0;
      const cycleStr = (p.cycleMonth !== undefined && p.cycleMonth !== null &&
                        p.cycleYear  !== undefined && p.cycleYear  !== null)
        ? `${MONTHS_SHORT[p.cycleMonth]} ${p.cycleYear}` : "—";
      const typeStr = (p.lateDays && p.lateDays > 0)
        ? `${p.type || p.allocation} (+${p.lateDays}d)` : String(p.type || p.allocation);

      doc.setFontSize(8.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(40, 40, 40);
      doc.text(String(p.date),     col.date,      y);
      doc.text(cycleStr,           col.cycle,     y);
      doc.text(typeStr,            col.type,      y);
      doc.text(fmt(split.principal), col.principal, y);
      doc.text(fmt(split.interest),  col.interest,  y);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(22, 27, 39);
      doc.text(fmt(amount), col.amount, y, { align: "right" });

      y += lineH;
    });
  } else {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 120, 120);
    doc.text("No payments recorded.", margin + 8, y);
    y += lineH;
  }

  y += 4;
  addSeparator();

  // ══ PENALTIES ═════════════════════════════════════════════════════════════
  if (borrower.penalties && borrower.penalties.length > 0) {
    addSection("PENALTIES");

    borrower.penalties.forEach((penalty) => {
      checkPage(25);
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(80, 80, 80);
      doc.text(String(penalty.date || "Penalty"), margin + 8, y);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      doc.text(fmt(penalty.amount), pageW - margin - 8, y, { align: "right" });
      y += lineH;
    });

    y += 4;
    addSeparator();
  }

  // ══ FOOTER ════════════════════════════════════════════════════════════════
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(150, 150, 150);
  doc.text("Report generated by FinTrack", margin, y);
  y += 12;
  doc.text(`Borrower Report as of ${dateStr}`, margin, y);

  // Save — one file per borrower
  const filename = `fintrack-${borrower.name.replace(/\s+/g, "-")}-report-${
    new Date().toISOString().slice(0, 10)
  }.pdf`;
  doc.save(filename);
  return filename;
}

// ─────────────────────────────────────────────────────────────────────────────
//  generateAllBorrowerReports(borrowers)
//
//  Convenience wrapper — loops over a borrowers array and generates one PDF
//  per borrower. Returns an array of filenames.
// ─────────────────────────────────────────────────────────────────────────────
export function generateAllBorrowerReports(borrowers = []) {
  return borrowers.map((b) => generateBorrowerReport(b));
}

// ─────────────────────────────────────────────────────────────────────────────
//  generateFintrackReport({ borrowers, stats })
//
//  Portfolio-level summary report (one combined PDF).
//  Shows metadata, financial summary, then a compact card per borrower.
// ─────────────────────────────────────────────────────────────────────────────
export function generateFintrackReport({ borrowers, stats }) {
  const doc    = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 40;
  let y        = margin;
  const pageW  = doc.internal.pageSize.getWidth();
  const pageH  = doc.internal.pageSize.getHeight();
  const lineH  = 13;
  // fix #2 — half-width so two-column layout stays on the page
  const colW   = (pageW - 2 * margin) / 2;

  const checkPage = (needed = 60) => {
    if (y > pageH - needed) { doc.addPage(); y = margin; }
  };

  const addSeparator = (thickness = 0.5, color = [200, 200, 200]) => {
    checkPage(20);
    doc.setDrawColor(...color);
    doc.setLineWidth(thickness);
    doc.line(margin, y, pageW - margin, y);
    y += 8;
  };

  const addSection = (text) => {
    checkPage(40);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(40, 40, 40);
    doc.text(text, margin, y);
    y += lineH;
    addSeparator(0.5, [210, 210, 210]);
  };

  const dateStr = new Date().toLocaleDateString("en-IN", {
    year: "numeric", month: "long", day: "numeric",
  });

  // ══ HEADER ════════════════════════════════════════════════════════════════
  doc.setFontSize(24);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(22, 27, 39);
  doc.text("FINTRACK", margin, y);
  y += 20;

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 100, 100);
  doc.text("Portfolio Finance Report", margin, y);
  y += 14;

  addSeparator(1.2, [60, 60, 60]);

  // ══ METADATA ══════════════════════════════════════════════════════════════
  y += 2;
  const recoveryRate = stats.totalGiven
    ? Math.round((stats.totalPrincipalCollected / stats.totalGiven) * 100)
    : 0;

  [
    ["Report Generated", dateStr],
    ["Total Borrowers",  borrowers.length],
    ["Active Loans",     stats.active],
    ["Recovery Rate",    `${recoveryRate}%`],
  ].forEach(([label, value]) => {
    checkPage();
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(110, 110, 110);
    doc.text(String(label), margin, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(20, 20, 20);
    doc.text(String(value), margin + 120, y);
    y += lineH;
  });

  y += 6;
  addSeparator();

  // ══ FINANCIAL SUMMARY ═════════════════════════════════════════════════════
  addSection("FINANCIAL SUMMARY");

  const summaryRows = [
    ["Total Disbursed",       fmt(stats.totalGiven)],
    ["Principal Collected",   fmt(stats.totalPrincipalCollected)],
    ["Interest Collected",    fmt(stats.totalInterestCollected)],
    ["Outstanding Principal", fmt(stats.totalRemaining)],
    ["Unpaid Interest",       fmt(stats.totalUnpaidInterest)],
  ];

  summaryRows.forEach(([desc, amt], idx) => {
    checkPage();
    const isLast = idx === summaryRows.length - 1;
    doc.setFontSize(9);
    doc.setFont("helvetica", isLast ? "bold" : "normal");
    doc.setTextColor(isLast ? 0 : 40, isLast ? 0 : 40, isLast ? 0 : 40);
    doc.text(desc, margin + 10, y);
    doc.text(amt, pageW - margin - 10, y, { align: "right" });
    y += lineH;
  });

  y += 6;
  addSeparator();

  // ══ BORROWER DETAILS ══════════════════════════════════════════════════════
  // fix #1 — single forEach, no dead-code fragment
  addSection("BORROWER DETAILS");

  borrowers.forEach((b, idx) => {
    checkPage(140);

    const principalPaid = (b.loanAmount || 0) - (b.remaining || 0);
    const pct = Math.max(0, Math.min(
      100,
      b.loanAmount ? Math.round((principalPaid / b.loanAmount) * 100) : 0
    ));
    const unpaid       = b.unpaidInterestPartial ?? b.accruedInterest ?? 0;
    const interestDue  = b.interestDueThisPeriod  ?? 0;
    const interestPaid = b.interestPaidThisPeriod ?? 0;

    // Name row
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 27, 39);
    doc.text(`${idx + 1}. ${b.name}`, margin, y);
    y += lineH;

    // Sub-line
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(110, 110, 110);
    doc.text(
      `Phone: ${b.phone}  |  Type: ${getLoanTypeLabel(b.loanType)}  |  Status: ${b.status.toUpperCase()}`,
      margin, y
    );
    y += lineH - 1;

    // Box
    const boxStartY = y;
    const rows      = unpaid > 0 ? 5 : 4;
    const boxH      = rows * lineH + 12;
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.5);
    doc.rect(margin, y - 2, pageW - 2 * margin, boxH, "S");
    y += 6;

    // fix #2 — correct colW for two-column grid
    const lx = margin + 8;
    const lv = margin + 90;
    const rx = margin + colW + 8;
    const rv = margin + colW + 90;

    const cell = (label, value, x, vx, red = false) => {
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(80, 80, 80);
      doc.text(label, x, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...(red ? [220, 38, 38] : [20, 20, 20]));
      doc.text(value, vx, y);
    };

    cell("Loan Amount:",    fmt(b.loanAmount),   lx, lv);
    cell("Outstanding:",    fmt(b.remaining),    rx, rv);
    y += lineH;

    cell("Principal Paid:", fmt(principalPaid),  lx, lv);
    cell("Recovery:",       `${pct}%`,           rx, rv);
    y += lineH;

    cell("Interest Due/Mo:", fmt(interestDue),   lx, lv);
    cell("Interest Paid:",   fmt(interestPaid),  rx, rv);
    y += lineH;

    const rateLabel = b.interestType === "percent"
      ? `${b.interestValue}%/mo` : fmt(b.interestValue);
    cell("Interest Rate:", rateLabel, lx, lv);
    cell("Status:",        b.status,  rx, rv);
    y += lineH;

    if (unpaid > 0) {
      doc.setFontSize(8.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(220, 38, 38);
      doc.text(`! Unpaid Interest: ${fmt(unpaid)}`, lx, y);
      y += lineH;
    }

    y = boxStartY + boxH + 6;

    // Recent payments (last 3)
    const recent = (b.payments || [])
      .filter((p) => p.type !== "Interest Capitalized" && p.allocation !== "capitalize")
      .slice(0, 3);

    if (recent.length > 0) {
      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(80, 80, 80);
      doc.text("Recent Payments:", lx, y);
      y += lineH - 2;

      recent.forEach((p) => {
        checkPage(20);
        const split  = getPaymentSplit(p);
        const amount = p.amount || 0;
        let txt = `${p.date}  —  ${p.type || p.allocation}`;
        if (split.principal > 0 && split.interest > 0)
          txt += `  [P: ${fmt(split.principal)}  I: ${fmt(split.interest)}]`;

        doc.setFont("helvetica", "normal");
        doc.setTextColor(100, 100, 100);
        doc.text(txt, margin + 12, y);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(22, 27, 39);
        doc.text(fmt(amount), pageW - margin - 10, y, { align: "right" });
        y += lineH - 2;
      });
    }

    y += 10;
  });

  // ══ FOOTER ════════════════════════════════════════════════════════════════
  addSeparator();
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(150, 150, 150);
  doc.text("Report generated by FinTrack", margin, y);
  y += 12;
  doc.text(`Portfolio as of ${dateStr}`, margin, y);

  const filename = `fintrack-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}
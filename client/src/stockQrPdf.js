import { jsPDF } from "jspdf";

function printText(value) {
  return String(value ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
}

function fitLine(pdf, text, available, overflow = false) {
  if (!overflow && pdf.getTextWidth(text) <= available) return text;
  const characters = Array.from(text);
  while (characters.length && pdf.getTextWidth(characters.join("") + "...") > available) characters.pop();
  return characters.join("").trimEnd() + "...";
}

function drawQr(pdf, qr, x, y, size) {
  const moduleSize = size / qr.size;
  pdf.setFillColor(255);
  pdf.rect(x, y, size, size, "F");
  pdf.setFillColor(0);
  for (const [column, row, width] of qr.runs) {
    pdf.rect(x + column * moduleSize, y + row * moduleSize, width * moduleSize, moduleSize, null);
  }
  pdf.fill();
}

export function buildStockQrPdf(labels, layout) {
  const { pageWidth, pageHeight, margin, gap, columns, rows, labelHeight, qrSize } = layout;
  const labelsPerPage = columns * rows;
  if (!labels.length || labelsPerPage < 1) throw new Error("Aucune étiquette QR à exporter.");

  const paper = [pageWidth, pageHeight];
  const pdf = new jsPDF({ unit: "mm", format: paper, compress: true, precision: 6 });
  pdf.setProperties({ title: "Étiquettes QR · Engineering" });
  const labelWidth = (pageWidth - 2 * margin - (columns - 1) * gap) / columns;
  const textWidth = labelWidth - 7;

  labels.forEach((label, index) => {
    const position = index % labelsPerPage;
    if (!position && index > 0) pdf.addPage(paper);
    const x = margin + (position % columns) * (labelWidth + gap);
    const y = margin + Math.floor(position / columns) * (labelHeight + gap);
    const center = x + labelWidth / 2;
    pdf.setDrawColor(134, 151, 168);
    pdf.setLineWidth(0.18);
    pdf.setFillColor(255);
    pdf.rect(x, y, labelWidth, labelHeight, "FD");

    const tag = printText(label.tag);
    pdf.setTextColor(17, 35, 56);
    pdf.setFont("helvetica", "bold").setFontSize(11);
    if (pdf.getTextWidth(tag) > textWidth) pdf.setFontSize(9);
    pdf.text(fitLine(pdf, tag, textWidth), center, y + 6.2, { align: "center" });

    drawQr(pdf, label.qr, center - qrSize / 2, y + 8.5, qrSize);

    const designation = printText(label.designation);
    pdf.setFont("helvetica", "normal").setFontSize(9);
    const lines = pdf.splitTextToSize(designation, textWidth);
    lines.slice(0, 2).forEach((line, lineIndex) => {
      const truncated = lineIndex === 1 && lines.length > 2;
      pdf.text(fitLine(pdf, line, textWidth, truncated), center, y + qrSize + 13 + lineIndex * 3.5, { align: "center" });
    });
    const place = [label.site, label.location].map(printText).filter(Boolean).join(" · ");
    pdf.setFontSize(8).setTextColor(62, 78, 95);
    pdf.text(fitLine(pdf, place, textWidth), center, y + labelHeight - 4.2, { align: "center" });
  });

  return pdf.output("blob");
}

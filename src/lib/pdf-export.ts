import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export async function generatePdfBlob(elementId: string): Promise<{ blob: Blob; pdf: jsPDF }> {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error(`Element with id ${elementId} not found`);
  }

  // Render element to high-res canvas with accurate window dimensions
  const canvas = await html2canvas(element, {
    scale: 2.5,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: element.scrollWidth,
  });

  const imgData = canvas.toDataURL('image/jpeg', 0.95);

  // A4 dimensions in mm: 210 x 297
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();

  const margin = 10;
  const contentWidth = pdfWidth - margin * 2;
  const contentHeight = (canvas.height * contentWidth) / canvas.width;

  // Add memo image centered
  pdf.addImage(imgData, 'JPEG', margin, margin, contentWidth, Math.min(contentHeight, pdfHeight - margin * 2));

  const blob = pdf.output('blob');
  return { blob, pdf };
}

export async function generatePdfFile(elementId: string, filename: string): Promise<File> {
  const { blob } = await generatePdfBlob(elementId);
  const cleanFilename = filename.replace(/[^a-zA-Z0-9_\u0900-\u097F-]/g, '_') + '.pdf';
  return new File([blob], cleanFilename, { type: 'application/pdf' });
}

export async function exportElementToPdf(elementId: string, filename: string): Promise<void> {
  const { pdf } = await generatePdfBlob(elementId);
  const cleanFilename = filename.replace(/[^a-zA-Z0-9_\u0900-\u097F-]/g, '_') + '.pdf';
  pdf.save(cleanFilename);
}

import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

export async function generatePdfBlob(elementId: string): Promise<{ blob: Blob; pdf: jsPDF }> {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error(`Element with id ${elementId} not found`);
  }

  // Ensure web fonts (Inter, Noto Sans Devanagari) are loaded before capturing
  if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
    await (document as any).fonts.ready;
  }

  const canvas = await html2canvas(element, {
    scale: 2.4,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: Math.max(element.scrollWidth, 820),
  });

  const imgData = canvas.toDataURL('image/jpeg', 0.94);

  // A4 dimensions in mm: 210 x 297
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();

  const margin = 8;
  const maxContentWidth = pdfWidth - margin * 2;
  const maxContentHeight = pdfHeight - margin * 2;

  let drawWidth = maxContentWidth;
  let drawHeight = (canvas.height * drawWidth) / canvas.width;

  // Scale down proportionally if content height exceeds 1 A4 page so it strictly stays 1 page
  if (drawHeight > maxContentHeight) {
    const ratio = maxContentHeight / drawHeight;
    drawHeight = maxContentHeight;
    drawWidth = drawWidth * ratio;
  }

  const offsetX = (pdfWidth - drawWidth) / 2;
  pdf.addImage(imgData, 'JPEG', offsetX, margin, drawWidth, drawHeight);

  const blob = pdf.output('blob');
  return { blob, pdf };
}

export async function generatePdfBase64(elementId: string): Promise<string> {
  const { blob } = await generatePdfBlob(elementId);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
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

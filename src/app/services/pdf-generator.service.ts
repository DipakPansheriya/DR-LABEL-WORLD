import { Injectable } from '@angular/core';
import { Timestamp } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import moment from 'moment';
import { ToWords } from 'to-words';
import { PurchaseBill } from '../models/purchase.model';
import { Quotation } from '../models/quotation.model';
import { AccountStatementResult } from '../models/ledger.model';
import { formatPdfCurrency, roundAmount } from '../pipe/amount.pipe';
import { SIGNATURE_IMAGE_PATH } from '../constants/pdf.constants';

@Injectable({
  providedIn: 'root',
})
export class PdfGeneratorService {
  private toWords = new ToWords({
    localeCode: 'en-IN',
    converterOptions: {
      currency: true,
      ignoreDecimal: false,
      ignoreZeroCurrency: false,
    },
  });

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = url;
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
    });
  }

  private toJsDate(value: any): Date {
    if (value instanceof Timestamp) {
      return value.toDate();
    }
    if (value && typeof value.toDate === 'function') {
      return value.toDate();
    }
    if (value && value.seconds) {
      return new Date(value.seconds * 1000);
    }
    if (value) {
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) {
        return parsed;
      }
    }
    return new Date();
  }

  private async buildPurchaseBillDoc(
    bill: PurchaseBill,
    firmDetails: any,
    showLogo: boolean = true
  ): Promise<jsPDF> {
    const doc = new jsPDF();
    let logoImg: HTMLImageElement | null = null;
    let sigImg: HTMLImageElement | null = null;
    if (showLogo) {
      try {
        logoImg = await this.loadImage('assets/images/logos/BestLogo.jpeg');
      } catch (e) {
        console.warn('Failed to load logo image:', e);
      }
    }
    try {
      sigImg = await this.loadImage(SIGNATURE_IMAGE_PATH);
    } catch (e) {
      console.warn('Failed to load signature image:', e);
    }

    const themeColor: [number, number, number] = [27, 54, 93];
    const borderColor: [number, number, number] = [180, 180, 180];
    const headerEndY = 62;

    // Pre-calculate supplier info box height so multi-line addresses never overflow
    const supplierAddr = (bill.purchasePartyAddress || '').trim();
    const supplierAddrLines = supplierAddr
      ? doc.splitTextToSize(supplierAddr, 92).slice(0, 3)
      : [];
    const hasMobile = Boolean(bill.purchasePartyMobile);
    const hasGst = Boolean(bill.purchasePartyGstNo);
    const contactLinesCount = (hasMobile ? 1 : 0) + (hasGst ? 1 : 0);
    const leftContentEnd =
      headerEndY +
      13 +
      supplierAddrLines.length * 4.5 +
      contactLinesCount * 4.8 +
      3;
    const infoEndY = Math.max(headerEndY + 30, leftContentEnd);
    const tableStartY = infoEndY + 3;

    const drawHeaderAndBorder = () => {
      // Outer A4 border
      doc.setDrawColor(80, 80, 80);
      doc.setLineWidth(0.5);
      doc.rect(10, 10, 190, 277);

      // Top title bar
      doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.rect(10, 10, 190, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('PURCHASE BILL', 105, 18, { align: 'center' });

      // Divider below title
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.setLineWidth(0.3);
      doc.line(10, 22, 200, 22);

      // Company logo (left)
      if (logoImg) {
        let imgWidth = 38;
        let imgHeight = (logoImg.height / logoImg.width) * imgWidth;
        const maxLogoHeight = 36;
        if (imgHeight > maxLogoHeight) {
          imgHeight = maxLogoHeight;
          imgWidth = (logoImg.width / logoImg.height) * imgHeight;
        }
        const logoY = 22 + (40 - imgHeight) / 2;
        doc.addImage(logoImg, 'JPEG', 15, logoY, imgWidth, imgHeight);
      }

      // Company header (center)
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text((firmDetails?.header || 'Company Name').toString(), 105, 33, {
        align: 'center',
      });

      if (firmDetails?.subHeader) {
        doc.setTextColor(80, 80, 80);
        doc.setFontSize(12);
        doc.text(firmDetails.subHeader.toString(), 105, 41, {
          align: 'center',
        });
      }

      const contactParts: string[] = [];
      if (firmDetails?.GSTNo) {
        contactParts.push(`GSTIN: ${firmDetails.GSTNo}`);
      }
      if (firmDetails?.mobileNO) {
        contactParts.push(`Mobile: ${firmDetails.mobileNO}`);
      }
      if (contactParts.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(0, 0, 0);
        doc.text(contactParts.join('   |   '), 105, 50, { align: 'center' });
      }

      if (firmDetails?.address) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(70, 70, 70);
        const firmAddr = doc
          .splitTextToSize(firmDetails.address.toString(), 110)
          .slice(0, 1);
        if (firmAddr.length > 0) {
          doc.text(firmAddr[0], 105, 57, { align: 'center' });
        }
      }

      // Info section grid lines
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.line(10, headerEndY, 200, headerEndY);
      doc.line(110, headerEndY, 110, infoEndY);
      doc.line(110, headerEndY + 15, 200, headerEndY + 15);
      doc.line(155, headerEndY, 155, headerEndY + 15);
      doc.line(10, infoEndY, 200, infoEndY);

      // Left: Supplier (From)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text('Supplier (From):', 13, headerEndY + 5);

      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text((bill.purchasePartyName || 'N/A').toString(), 13, headerEndY + 11);

      let cursorY = headerEndY + 16;
      if (supplierAddrLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(60, 60, 60);
        supplierAddrLines.forEach((line: string) => {
          doc.text(line, 13, cursorY);
          cursorY += 4.5;
        });
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      if (bill.purchasePartyMobile) {
        doc.text(`Mobile: ${bill.purchasePartyMobile}`, 13, cursorY + 0.5);
        cursorY += 4.8;
      }
      if (bill.purchasePartyGstNo) {
        doc.text(`GSTIN: ${bill.purchasePartyGstNo}`, 13, cursorY + 0.5);
      }

      // Right Top-Left: Bill No.
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Purchase Bill No.', 113, headerEndY + 5);
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text((bill.billNo || 'N/A').toString(), 113, headerEndY + 11);

      // Right Top-Right: Bill Date
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Bill Date', 158, headerEndY + 5);
      const formattedDate = moment(this.toJsDate(bill.billDate)).format(
        'DD/MM/YYYY'
      );
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text(formattedDate, 158, headerEndY + 11);

      // Right Bottom: Remarks / Items summary
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Remarks', 113, headerEndY + 20);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      const remarkText = (bill.remarks || '-').toString();
      const remarkLines = doc.splitTextToSize(remarkText, 84).slice(0, 1);
      doc.text(remarkLines[0] || '-', 113, headerEndY + 26);
    };

    const products = Array.isArray(bill.products) ? bill.products : [];
    const tableBody: any[] = products.map((p, index) => {
      const qty = Number(p.quantity) || 0;
      const rate = Number(p.purchaseRate) || 0;
      const amt = roundAmount(qty * rate);
      return [
        (index + 1).toString(),
        p.productName || '',
        p.hsnSac || '-',
        qty.toString(),
        formatPdfCurrency(rate),
        formatPdfCurrency(amt),
      ];
    });

    if (tableBody.length < 9) {
      const remaining = 9 - tableBody.length;
      for (let i = 0; i < remaining; i++) {
        tableBody.push(['', '', '', '', '', '']);
      }
    }

    const grandTotalVal = roundAmount(
      products.reduce(
        (sum, p) =>
          sum + (Number(p.quantity) || 0) * (Number(p.purchaseRate) || 0),
        0
      )
    );

    autoTable(doc, {
      head: [['Sr', 'Description of Goods', 'HSN/SAC', 'Quantity', 'Rate', 'Amount']],
      body: tableBody,
      startY: tableStartY,
      margin: { top: tableStartY, bottom: 18, left: 10, right: 10 },
      styles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontSize: 10.5,
        font: 'helvetica',
        cellPadding: 2.0,
        lineColor: [180, 180, 180],
        lineWidth: 0.3,
      },
      headStyles: {
        fillColor: themeColor,
        textColor: [255, 255, 255],
        fontSize: 9.0,
        font: 'helvetica',
        fontStyle: 'bold',
        cellPadding: 2.8,
        lineColor: themeColor,
        lineWidth: 0.3,
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 93, halign: 'left', fontStyle: 'bold' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
        5: { cellWidth: 25, halign: 'right', fontStyle: 'bold' },
      },
      didDrawPage: () => {
        drawHeaderAndBorder();
      },
    });

    let tableFinalY = (doc as any).lastAutoTable?.finalY || tableStartY;
    const totalsBoxHeight = 14;
    const signatureHeight = 28;
    const spacing = 6;
    const totalRequiredHeight = totalsBoxHeight + spacing + signatureHeight + 8;

    // Prevent totals, signature, or footer from overlapping long product tables
    if (tableFinalY + totalRequiredHeight > 280) {
      doc.addPage();
      drawHeaderAndBorder();
      tableFinalY = tableStartY;
    }

    const totalsBoxY = tableFinalY + 2;
    const footerStartY = totalsBoxY + totalsBoxHeight + 5;

    // Left: Amount in Words
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.setLineWidth(0.3);
    doc.rect(10, totalsBoxY, 110, totalsBoxHeight, 'S');

    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Amount (in words):', 13, totalsBoxY + 4);

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(9.5);
    const convertedWords = this.toWords.convert(grandTotalVal);
    const wordsLines = doc.splitTextToSize(convertedWords, 104).slice(0, 2);
    wordsLines.forEach((line: string, idx: number) => {
      doc.text(line, 13, totalsBoxY + 8.5 + idx * 4);
    });

    // Right: Grand Total Box
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(120, totalsBoxY, 80, totalsBoxHeight, 'S');
    doc.setFontSize(11.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('Grand Total:', 123, totalsBoxY + 8.5);
    doc.text(formatPdfCurrency(grandTotalVal), 197, totalsBoxY + 8.5, {
      align: 'right',
    });

    // Signature Block
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(120, footerStartY, 80, signatureHeight, 'S');
    const compForName = `For ${firmDetails?.header || 'Company Name'}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 0, 0);
    doc.text(compForName.substring(0, 40), 123, footerStartY + 5.5);

    if (sigImg) {
      const maxSigW = 38;
      const maxSigH = 13;
      let drawW = maxSigW;
      let drawH = maxSigH;
      if (sigImg.width && sigImg.height) {
        const ratio = Math.min(maxSigW / sigImg.width, maxSigH / sigImg.height);
        drawW = sigImg.width * ratio;
        drawH = sigImg.height * ratio;
      }
      const sigX = 120 + (80 - drawW) / 2;
      const sigY = footerStartY + 7 + (maxSigH - drawH) / 2;
      doc.addImage(sigImg, 'PNG', sigX, sigY, drawW, drawH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Authorised Signatory', 144, footerStartY + 24.5);

    // Page numbering and footer on every page
    const totalPages = (doc.internal as any).getNumberOfPages
      ? (doc.internal as any).getNumberOfPages()
      : doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9.5);
      doc.setTextColor(120, 120, 120);
      doc.text('Thank you for your business!', 105, 285, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Page ${i} of ${totalPages}`, 197, 285, { align: 'right' });
    }

    return doc;
  }

  async downloadPurchaseBillPdf(
    bill: PurchaseBill,
    firmDetails: any,
    showLogo: boolean = true
  ): Promise<void> {
    const doc = await this.buildPurchaseBillDoc(bill, firmDetails, showLogo);
    const safeBillNo = (bill.billNo || 'Bill').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeParty = (bill.purchasePartyName || 'Supplier').replace(/\s+/g, '_');
    doc.save(`PurchaseBill_${safeBillNo}_${safeParty}.pdf`);
  }

  async printPurchaseBillPdf(
    bill: PurchaseBill,
    firmDetails: any,
    showLogo: boolean = true
  ): Promise<void> {
    const doc = await this.buildPurchaseBillDoc(bill, firmDetails, showLogo);
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const newTab = window.open(url);
    if (newTab) {
      newTab.onload = () => {
        newTab.focus();
        newTab.print();
      };
    }
  }

  private async buildQuotationDoc(
    quotation: Quotation,
    firmDetails: any,
    showLogo: boolean = true
  ): Promise<jsPDF> {
    const doc = new jsPDF();
    let logoImg: HTMLImageElement | null = null;
    let sigImg: HTMLImageElement | null = null;
    if (showLogo) {
      try {
        logoImg = await this.loadImage('assets/images/logos/BestLogo.jpeg');
      } catch (e) {
        console.warn('Failed to load logo image:', e);
      }
    }
    try {
      sigImg = await this.loadImage(SIGNATURE_IMAGE_PATH);
    } catch (e) {
      console.warn('Failed to load signature image:', e);
    }

    const isGst = Boolean(quotation.isGst);
    const themeColor: [number, number, number] = [27, 54, 93];
    const borderColor: [number, number, number] = [180, 180, 180];
    const headerEndY = 62;

    const partyAddr = (quotation.partyAddress || '').trim();
    const partyAddrLines = partyAddr
      ? doc.splitTextToSize(partyAddr, 92).slice(0, 3)
      : [];
    const hasMobile = Boolean(quotation.partyMobile);
    const hasGst = isGst && Boolean(quotation.partyGstNo);
    const contactLinesCount = (hasMobile ? 1 : 0) + (hasGst ? 1 : 0);
    const leftContentEnd =
      headerEndY +
      13 +
      partyAddrLines.length * 4.5 +
      contactLinesCount * 4.8 +
      3;
    const infoEndY = Math.max(headerEndY + 30, leftContentEnd);
    const tableStartY = infoEndY + 3;

    const drawHeaderAndBorder = () => {
      doc.setDrawColor(80, 80, 80);
      doc.setLineWidth(0.5);
      doc.rect(10, 10, 190, 277);

      doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.rect(10, 10, 190, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(isGst ? 'QUOTATION (GST)' : 'QUOTATION', 105, 18, { align: 'center' });

      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.setLineWidth(0.3);
      doc.line(10, 22, 200, 22);

      if (logoImg) {
        let imgWidth = 38;
        let imgHeight = (logoImg.height / logoImg.width) * imgWidth;
        const maxLogoHeight = 36;
        if (imgHeight > maxLogoHeight) {
          imgHeight = maxLogoHeight;
          imgWidth = (logoImg.width / logoImg.height) * imgHeight;
        }
        const logoY = 22 + (40 - imgHeight) / 2;
        doc.addImage(logoImg, 'JPEG', 15, logoY, imgWidth, imgHeight);
      }

      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text((firmDetails?.header || 'Company Name').toString(), 105, 33, {
        align: 'center',
      });

      if (firmDetails?.subHeader) {
        doc.setTextColor(80, 80, 80);
        doc.setFontSize(12);
        doc.text(firmDetails.subHeader.toString(), 105, 41, {
          align: 'center',
        });
      }

      const contactParts: string[] = [];
      if (firmDetails?.GSTNo) {
        contactParts.push(`GSTIN: ${firmDetails.GSTNo}`);
      }
      if (firmDetails?.mobileNO) {
        contactParts.push(`Mobile: ${firmDetails.mobileNO}`);
      }
      if (contactParts.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(0, 0, 0);
        doc.text(contactParts.join('   |   '), 105, 50, { align: 'center' });
      }

      if (firmDetails?.address) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(70, 70, 70);
        const firmAddr = doc
          .splitTextToSize(firmDetails.address.toString(), 110)
          .slice(0, 1);
        if (firmAddr.length > 0) {
          doc.text(firmAddr[0], 105, 57, { align: 'center' });
        }
      }

      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.line(10, headerEndY, 200, headerEndY);
      doc.line(110, headerEndY, 110, infoEndY);
      doc.line(110, headerEndY + 15, 200, headerEndY + 15);
      doc.line(155, headerEndY, 155, headerEndY + 15);
      doc.line(10, infoEndY, 200, infoEndY);

      // Left: Customer (Quote To)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text('Quotation To:', 13, headerEndY + 5);

      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text((quotation.partyName || 'N/A').toString(), 13, headerEndY + 11);

      let cursorY = headerEndY + 16;
      if (partyAddrLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(60, 60, 60);
        partyAddrLines.forEach((line: string) => {
          doc.text(line, 13, cursorY);
          cursorY += 4.5;
        });
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      if (quotation.partyMobile) {
        doc.text(`Mobile: ${quotation.partyMobile}`, 13, cursorY + 0.5);
        cursorY += 4.8;
      }
      if (isGst && quotation.partyGstNo) {
        doc.text(`GSTIN: ${quotation.partyGstNo}`, 13, cursorY + 0.5);
      }

      // Right Top-Left: Quotation No.
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Quotation No.', 113, headerEndY + 5);
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text((quotation.quotationNo || 'N/A').toString(), 113, headerEndY + 11);

      // Right Top-Right: Quotation Date
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Quotation Date', 158, headerEndY + 5);
      const formattedDate = moment(this.toJsDate(quotation.quotationDate)).format(
        'DD/MM/YYYY'
      );
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text(formattedDate, 158, headerEndY + 11);

      // Right Bottom: Remarks
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Remarks', 113, headerEndY + 20);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      const remarkText = (quotation.remarks || '-').toString();
      const remarkLines = doc.splitTextToSize(remarkText, 84).slice(0, 1);
      doc.text(remarkLines[0] || '-', 113, headerEndY + 26);
    };

    const products = Array.isArray(quotation.products) ? quotation.products : [];
    const tableBody: any[] = products.map((p, index) => {
      const qty = Number(p.quantity) || 0;
      const rate = Number(p.sellingRate) || 0;
      const amt = roundAmount(qty * rate);
      return [
        (index + 1).toString(),
        p.productName || '',
        p.hsnSac || '-',
        qty.toString(),
        formatPdfCurrency(rate),
        formatPdfCurrency(amt),
      ];
    });

    if (tableBody.length < 9) {
      const remaining = 9 - tableBody.length;
      for (let i = 0; i < remaining; i++) {
        tableBody.push(['', '', '', '', '', '']);
      }
    }

    const subTotalVal = roundAmount(
      products.reduce(
        (sum, p) =>
          sum + (Number(p.quantity) || 0) * (Number(p.sellingRate) || 0),
        0
      )
    );
    const isIgst =
      isGst &&
      (quotation.gstTaxType === 'IGST' ||
        (quotation.igstPercentage || 0) > 0 ||
        (quotation.igstAmount || 0) > 0);
    const cgstPct =
      isGst && !isIgst ? Number(quotation.cgstPercentage ?? firmDetails?.cgstPercentage ?? 0) : 0;
    const sgstPct =
      isGst && !isIgst ? Number(quotation.sgstPercentage ?? firmDetails?.sgstPercentage ?? 0) : 0;
    const igstPct = isIgst ? Number(quotation.igstPercentage ?? 0) : 0;
    const cgstAmt = isGst && !isIgst ? roundAmount(subTotalVal * (cgstPct / 100)) : 0;
    const sgstAmt = isGst && !isIgst ? roundAmount(subTotalVal * (sgstPct / 100)) : 0;
    const igstAmt = isIgst ? roundAmount(subTotalVal * (igstPct / 100)) : 0;
    const grandTotalVal = roundAmount(subTotalVal + cgstAmt + sgstAmt + igstAmt);

    autoTable(doc, {
      head: [['Sr', 'Description of Goods', 'HSN/SAC', 'Quantity', 'Rate', 'Amount']],
      body: tableBody,
      startY: tableStartY,
      margin: { top: tableStartY, bottom: 18, left: 10, right: 10 },
      styles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontSize: 10.5,
        font: 'helvetica',
        cellPadding: 2.0,
        lineColor: [180, 180, 180],
        lineWidth: 0.3,
      },
      headStyles: {
        fillColor: themeColor,
        textColor: [255, 255, 255],
        fontSize: 9.0,
        font: 'helvetica',
        fontStyle: 'bold',
        cellPadding: 2.8,
        lineColor: themeColor,
        lineWidth: 0.3,
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 93, halign: 'left', fontStyle: 'bold' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
        5: { cellWidth: 25, halign: 'right', fontStyle: 'bold' },
      },
      didDrawPage: () => {
        drawHeaderAndBorder();
      },
    });

    let tableFinalY = (doc as any).lastAutoTable?.finalY || tableStartY;
    const totalsBoxHeight = isGst ? (isIgst ? 18 : 22) : 14;
    const signatureHeight = 28;
    const spacing = 6;
    const totalRequiredHeight = totalsBoxHeight + spacing + signatureHeight + 8;

    if (tableFinalY + totalRequiredHeight > 280) {
      doc.addPage();
      drawHeaderAndBorder();
      tableFinalY = tableStartY;
    }

    const totalsBoxY = tableFinalY + 2;
    let footerStartY = totalsBoxY + totalsBoxHeight + 5;

    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.setLineWidth(0.3);
    doc.rect(10, totalsBoxY, 110, totalsBoxHeight, 'S');

    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Amount (in words):', 13, totalsBoxY + 4);

    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(9.5);
    const convertedWords = this.toWords.convert(grandTotalVal);
    const wordsLines = doc.splitTextToSize(convertedWords, 104).slice(0, 2);
    wordsLines.forEach((line: string, idx: number) => {
      doc.text(line, 13, totalsBoxY + 8.5 + idx * 4);
    });

    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(120, totalsBoxY, 80, totalsBoxHeight, 'S');

    if (isGst) {
      let rowY = totalsBoxY + 4.5;
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0, 0, 0);
      doc.text('Gross Amount:', 123, rowY);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(subTotalVal), 197, rowY, { align: 'right' });

      if (isIgst) {
        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`IGST (${igstPct}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(igstAmt), 197, rowY, { align: 'right' });
      } else {
        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`CGST (${cgstPct}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(cgstAmt), 197, rowY, { align: 'right' });

        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`SGST (${sgstPct}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(sgstAmt), 197, rowY, { align: 'right' });
      }

      doc.line(120, rowY + 1.5, 200, rowY + 1.5);
      rowY += 5.2;
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Grand Total:', 123, rowY);
      doc.text(formatPdfCurrency(grandTotalVal), 197, rowY, { align: 'right' });
    } else {
      doc.setFontSize(11.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('Grand Total:', 123, totalsBoxY + 8.5);
      doc.text(formatPdfCurrency(grandTotalVal), 197, totalsBoxY + 8.5, {
        align: 'right',
      });
    }

    const trimmedNote = (quotation.importantNote || '').trim();
    const noteLines: string[] = trimmedNote
      ? doc.splitTextToSize(trimmedNote, 102)
      : [];
    const noteBoxHeight = trimmedNote
      ? Math.max(signatureHeight, 8 + noteLines.length * 4.2 + 2)
      : signatureHeight;

    if (trimmedNote && footerStartY + noteBoxHeight > 280) {
      doc.addPage();
      drawHeaderAndBorder();
      footerStartY = tableStartY;
    }

    if (trimmedNote) {
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.rect(10, footerStartY, 108, noteBoxHeight, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text('Important Note:', 13, footerStartY + 5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(40, 40, 40);
      noteLines.forEach((line: string, idx: number) => {
        doc.text(line, 13, footerStartY + 10 + idx * 4.2);
      });
    }

    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(120, footerStartY, 80, signatureHeight, 'S');
    const compForName = `For ${firmDetails?.header || 'Company Name'}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 0, 0);
    doc.text(compForName.substring(0, 40), 123, footerStartY + 5.5);

    if (sigImg) {
      const maxSigW = 38;
      const maxSigH = 13;
      let drawW = maxSigW;
      let drawH = maxSigH;
      if (sigImg.width && sigImg.height) {
        const ratio = Math.min(maxSigW / sigImg.width, maxSigH / sigImg.height);
        drawW = sigImg.width * ratio;
        drawH = sigImg.height * ratio;
      }
      const sigX = 120 + (80 - drawW) / 2;
      const sigY = footerStartY + 7 + (maxSigH - drawH) / 2;
      doc.addImage(sigImg, 'PNG', sigX, sigY, drawW, drawH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Authorised Signatory', 144, footerStartY + 24.5);

    const totalPages = (doc.internal as any).getNumberOfPages
      ? (doc.internal as any).getNumberOfPages()
      : doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9.5);
      doc.setTextColor(120, 120, 120);
      doc.text('Thank you for your business!', 105, 285, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Page ${i} of ${totalPages}`, 197, 285, { align: 'right' });
    }

    return doc;
  }

  async downloadQuotationPdf(
    quotation: Quotation,
    firmDetails: any,
    showLogo: boolean = true
  ): Promise<void> {
    const doc = await this.buildQuotationDoc(quotation, firmDetails, showLogo);
    const safeNo = (quotation.quotationNo || 'Quotation').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeParty = (quotation.partyName || 'Customer').replace(/\s+/g, '_');
    doc.save(`Quotation_${safeNo}_${safeParty}.pdf`);
  }

  async printQuotationPdf(
    quotation: Quotation,
    firmDetails: any,
    showLogo: boolean = true
  ): Promise<void> {
    const doc = await this.buildQuotationDoc(quotation, firmDetails, showLogo);
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const newTab = window.open(url);
    if (newTab) {
      newTab.onload = () => {
        newTab.focus();
        newTab.print();
      };
    }
  }

  async buildAccountStatementDoc(
    statement: AccountStatementResult,
    showLogo: boolean = true
  ): Promise<jsPDF> {
    const doc = new jsPDF('p', 'mm', 'a4');
    let logoImg: HTMLImageElement | null = null;
    if (showLogo) {
      try {
        logoImg = await this.loadImage('assets/images/logos/BestLogo.jpeg');
      } catch (e) {
        console.warn('Failed to load logo image:', e);
      }
    }

    const firm = statement.firm || {};
    const party = statement.party || {};
    const partyName =
      `${party.firstName || ''} ${party.lastName || ''}`.trim() || 'Party';
    const partyAddr = (party.partyAddress || '').trim();
    const fromStr = moment(statement.startDate).format('DD/MM/YYYY');
    const toStr = moment(statement.endDate).format('DD/MM/YYYY');

    const themeColor: [number, number, number] = [27, 54, 93];
    const borderColor: [number, number, number] = [180, 180, 180];

    const firmAddrLines = doc.splitTextToSize(firm.address || '', 120).slice(0, 2);
    const partyAddrLines = partyAddr
      ? doc.splitTextToSize(partyAddr, 115).slice(0, 2)
      : [];

    const headerTopY = 10;
    const firmEndY = 38 + firmAddrLines.length * 4;
    const partyBoxEndY = firmEndY + 14 + partyAddrLines.length * 4;
    const tableStartY = partyBoxEndY + 2;

    const drawHeader = () => {
      doc.setDrawColor(80, 80, 80);
      doc.setLineWidth(0.4);
      doc.rect(10, headerTopY, 190, 277);

      doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.rect(10, headerTopY, 190, 10, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('ACCOUNT STATEMENT', 105, headerTopY + 6.8, { align: 'center' });

      if (logoImg) {
        let imgW = 24;
        let imgH = (logoImg.height / logoImg.width) * imgW;
        if (imgH > 18) {
          imgH = 18;
          imgW = (logoImg.width / logoImg.height) * imgH;
        }
        doc.addImage(logoImg, 'JPEG', 14, headerTopY + 12, imgW, imgH);
      }

      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(firm.header || 'Company Name', 105, headerTopY + 16, {
        align: 'center',
      });

      doc.setTextColor(40, 40, 40);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      firmAddrLines.forEach((line: string, idx: number) => {
        doc.text(line, 105, headerTopY + 21 + idx * 4, { align: 'center' });
      });

      const contactParts: string[] = [];
      if (firm.mobileNO) contactParts.push(`Mob: ${firm.mobileNO}`);
      if (firm.GSTNo) contactParts.push(`GSTIN: ${firm.GSTNo}`);
      if (contactParts.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(
          contactParts.join('  |  '),
          105,
          headerTopY + 22 + firmAddrLines.length * 4,
          { align: 'center' }
        );
      }

      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.line(10, firmEndY, 200, firmEndY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text(`Account Statement For: ${partyName}`, 13, firmEndY + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(50, 50, 50);
      partyAddrLines.forEach((line: string, idx: number) => {
        doc.text(line, 13, firmEndY + 10 + idx * 4);
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`From: ${fromStr}`, 197, firmEndY + 5.5, { align: 'right' });
      doc.text(`To: ${toStr}`, 197, firmEndY + 10.5, { align: 'right' });

      doc.line(10, partyBoxEndY, 200, partyBoxEndY);
    };

    const bodyRows: any[] = [];
    bodyRows.push([
      '',
      '',
      '',
      { content: 'Opening Balance', styles: { fontStyle: 'bold' } },
      '',
      '',
      {
        content: statement.openingBalanceFormatted,
        styles: { fontStyle: 'bold', halign: 'right' },
      },
    ]);

    statement.rows.forEach((row) => {
      bodyRows.push([
        moment(row.date).format('DD/MM/YYYY'),
        row.docOrChqNo || '-',
        row.type,
        row.particulars || '',
        row.creditAmount > 0 ? formatPdfCurrency(row.creditAmount) : '0.00',
        row.debitAmount > 0 ? formatPdfCurrency(row.debitAmount) : '0.00',
        row.runningBalanceFormatted,
      ]);
    });

    autoTable(doc, {
      head: [
        [
          'Date',
          'Doc/Chq. No.',
          'Type',
          'Particulars',
          'Credit',
          'Debit',
          'Closing Balance',
        ],
      ],
      body: bodyRows,
      startY: tableStartY,
      margin: { top: tableStartY, bottom: 20, left: 10, right: 10 },
      styles: {
        fillColor: [255, 255, 255],
        textColor: [20, 20, 20],
        fontSize: 8.2,
        font: 'helvetica',
        cellPadding: 1.8,
        lineColor: [200, 200, 200],
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: themeColor,
        textColor: [255, 255, 255],
        fontSize: 8.2,
        font: 'helvetica',
        fontStyle: 'bold',
        cellPadding: 2.2,
        lineColor: themeColor,
      },
      columnStyles: {
        0: { cellWidth: 21, halign: 'left' },
        1: { cellWidth: 24, halign: 'left' },
        2: { cellWidth: 13, halign: 'center' },
        3: { cellWidth: 46, halign: 'left' },
        4: { cellWidth: 26, halign: 'right' },
        5: { cellWidth: 26, halign: 'right' },
        6: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
      },
      didDrawPage: () => {
        drawHeader();
      },
    });

    let finalY = (doc as any).lastAutoTable?.finalY || tableStartY;
    if (finalY + 22 > 282) {
      doc.addPage();
      drawHeader();
      finalY = tableStartY;
    }

    const summaryY = finalY + 3;
    doc.setFillColor(245, 247, 250);
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(10, summaryY, 190, 14, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(0, 0, 0);
    doc.text(
      `Total Credit: ${formatPdfCurrency(statement.totalCredit)}`,
      14,
      summaryY + 6
    );
    doc.text(
      `Total Debit: ${formatPdfCurrency(statement.totalDebit)}`,
      78,
      summaryY + 6
    );
    doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
    doc.text(
      `Closing Balance: ${statement.closingBalanceFormatted}`,
      196,
      summaryY + 6,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 100, 100);
    doc.text(
      `Opening Balance: ${statement.openingBalanceFormatted}`,
      14,
      summaryY + 11.5
    );

    const totalPages = (doc.internal as any).getNumberOfPages
      ? (doc.internal as any).getNumberOfPages()
      : doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 120);
      doc.text(`Page ${i} of ${totalPages}`, 197, 285, { align: 'right' });
    }

    return doc;
  }

  async downloadAccountStatementPdf(
    statement: AccountStatementResult,
    showLogo: boolean = true
  ): Promise<void> {
    const doc = await this.buildAccountStatementDoc(statement, showLogo);
    const safeParty = (statement.party?.firstName || 'Party').replace(/\s+/g, '_');
    const fromTag = moment(statement.startDate).format('DD-MM-YYYY');
    const toTag = moment(statement.endDate).format('DD-MM-YYYY');
    doc.save(`Account_Statement_${safeParty}_${fromTag}_${toTag}.pdf`);
  }

  async printAccountStatementPdf(
    statement: AccountStatementResult,
    showLogo: boolean = true
  ): Promise<void> {
    const doc = await this.buildAccountStatementDoc(statement, showLogo);
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const newTab = window.open(url);
    if (newTab) {
      newTab.onload = () => {
        newTab.focus();
        newTab.print();
      };
    }
  }

  async openAccountStatementPdf(
    statement: AccountStatementResult,
    showLogo: boolean = true
  ): Promise<void> {
    const doc = await this.buildAccountStatementDoc(statement, showLogo);
    const blob = doc.output('blob');
    window.open(URL.createObjectURL(blob), '_blank');
  }
}

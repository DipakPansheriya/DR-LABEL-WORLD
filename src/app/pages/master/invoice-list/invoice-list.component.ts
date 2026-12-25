import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableDataSource } from '@angular/material/table';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { LedgerService } from 'src/app/services/ledger.service';
import { Timestamp } from 'firebase/firestore';
import { roundAmount, formatPdfCurrency } from 'src/app/pipe/amount.pipe';
import { FormBuilder, FormGroup } from '@angular/forms';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import moment from 'moment';
import { ToWords } from 'to-words';
import { DeliveryStickerDialogComponent } from '../delivery-sticker-dialog/delivery-sticker-dialog.component';
import { SIGNATURE_IMAGE_PATH, isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';
import { PaymentExtensionDialogComponent } from './payment-extension-dialog/payment-extension-dialog.component';
import { PaymentListComponent } from './payment-list/payment-list.component';
import { addDaysToDate, computeInvoicePaymentStatus, toJsDate } from 'src/app/models/payment-extension.model';

@Component({
  selector: 'app-invoice-list',
  templateUrl: './invoice-list.component.html',
  styleUrls: ['./invoice-list.component.scss']
})
export class InvoiceListComponent implements OnInit {
  firmList: any[] = [];
  partyList: any[] = [];
  invoiceList: any[] = [];
  invoiceListFilter: any[] = [];

  searchTerm: string = '';
  searchText: string = '';
  selectedPartyId: any = '';
  gstTypeFilter: string = 'All';
  statusFilter: string = 'All';
  paymentReceiveData: any[] = [];
  dateRangeForm: FormGroup;

  filteredPartyList: any[] = [];
  invoiceListDataSource = new MatTableDataSource<any>([]);

  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator = Object.create(null);

  invoiceListColumns: string[] = [
    'srNo',
    'invoiceNo',
    'partyName',
    'invoiceDate',
    'paymentConditionDays',
    'dueDate',
    'paymentStatus',
    'gstType',
    'totalAmount',
    'action'
  ];

  toWords = new ToWords({
    localeCode: 'en-IN',
    converterOptions: {
      currency: true,
      ignoreDecimal: false,
      ignoreZeroCurrency: false,
    },
  });

  constructor(
    private dialog: MatDialog,
    private firebaseCollectionService: FirebaseCollectionService,
    private ledgerService: LedgerService,
    private fb: FormBuilder,
    private snackBar: MatSnackBar
  ) {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    this.dateRangeForm = this.fb.group({
      start: [firstDay],
      end: [lastDay]
    });
  }

  ngOnInit(): void {
    this.loadData();

    this.dateRangeForm.valueChanges.subscribe((range) => {
      if (range?.start && range?.end) {
        this.getInvoiceData();
      }
    });
  }

  loadData(): void {
    this.firebaseCollectionService.getDocuments('CompanyList', 'FirmList').then((firms) => {
      this.firmList = sortFirms(firms || []);
    });

    this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList').then((parties) => {
      this.partyList = parties || [];
      this.filteredPartyList = [...this.partyList];
    });

    this.getPaymentReceiveList();
    this.getInvoiceData();
  }

  async getPaymentReceiveList(): Promise<void> {
    try {
      const payments = await this.firebaseCollectionService.getDocuments('CompanyList', 'PaymentReceiveList');
      this.paymentReceiveData = payments || [];
      this.applyCombinedFilters();
    } catch (err) {
      console.error('Error fetching payment receive list:', err);
    }
  }

  getChalanReceivedAmount(invoice: any): number {
    if (!invoice || !Array.isArray(this.paymentReceiveData) || !Array.isArray(invoice.chalanIds)) return 0;
    const chalanSet = new Set<string>(invoice.chalanIds.filter((cid: string) => Boolean(cid)));
    let total = 0;
    this.paymentReceiveData.forEach((record: any) => {
      if (chalanSet.has(record.invoiceId) && Array.isArray(record.payments)) {
        total += record.payments.reduce(
          (sum: number, p: any) => sum + (Number(p.paymentReceive) || 0),
          0
        );
      }
    });
    return roundAmount(total);
  }

  getInvoiceReceivedAmount(invoice: any): number {
    if (!invoice || !Array.isArray(this.paymentReceiveData)) return 0;
    const targetIds = new Set<string>();
    if (invoice.id) targetIds.add(invoice.id);
    if (Array.isArray(invoice.chalanIds)) {
      invoice.chalanIds.forEach((cid: string) => {
        if (cid) targetIds.add(cid);
      });
    }
    let total = 0;
    this.paymentReceiveData.forEach((record: any) => {
      if (targetIds.has(record.invoiceId) && Array.isArray(record.payments)) {
        total += record.payments.reduce(
          (sum: number, p: any) => sum + (Number(p.paymentReceive) || 0),
          0
        );
      }
    });
    return roundAmount(total);
  }

  getInvoiceData(): void {
    this.firebaseCollectionService.getDocuments('CompanyList', 'InvoiceList').then((invoices) => {
      const rawStart = this.dateRangeForm.value.start;
      const rawEnd = this.dateRangeForm.value.end;

      if (rawStart && rawEnd) {
        const start = new Date(rawStart);
        start.setHours(0, 0, 0, 0);

        const end = new Date(rawEnd);
        end.setHours(23, 59, 59, 999);

        // Filter invoices by date range
        this.invoiceList = (invoices || []).filter((item) => {
          const invDate = this.convertTimestampToDate(item.invoiceDate);
          return invDate && invDate >= start && invDate <= end;
        });
      } else {
        this.invoiceList = invoices || [];
      }

      this.invoiceListFilter = [...this.invoiceList];

      // Custom filterPredicate for searching
      this.invoiceListDataSource.filterPredicate = (data: any, filterValue: string) => {
        const num = (data.invoiceNo || '').toLowerCase();
        const party = (data.partyName || '').toLowerCase();
        const amount = (data.grandTotal || '').toString();
        const term = filterValue.trim().toLowerCase();
        return num.includes(term) || party.includes(term) || amount.includes(term);
      };

      this.applyCombinedFilters();
      this.invoiceListDataSource.paginator = this.paginator;
    }).catch((err) => {
      console.error('Error fetching invoices:', err);
    });
  }

  applyFilter(filterValue: string): void {
    this.searchText = filterValue.trim().toLowerCase();
    this.invoiceListDataSource.filter = this.searchText;
    if (this.invoiceListDataSource.paginator) {
      this.invoiceListDataSource.paginator.firstPage();
    }
  }

  filterPartyList(): void {
    const term = this.searchTerm.toLowerCase();
    this.filteredPartyList = this.partyList.filter((p) =>
      p.firstName.toLowerCase().includes(term)
    );
  }

  partyChange(event: any): void {
    this.selectedPartyId = event.value;
    this.filteredPartyList = [...this.partyList];
    this.applyCombinedFilters();
    this.searchTerm = '';
  }

  gstTypeChange(event: any): void {
    this.gstTypeFilter = event.value;
    this.applyCombinedFilters();
  }

  statusChange(event: any): void {
    this.statusFilter = event.value || 'All';
    this.applyCombinedFilters();
  }

  applyCombinedFilters(): void {
    let filtered = [...this.invoiceListFilter];

    if (this.selectedPartyId) {
      filtered = filtered.filter((inv) => inv.partyId === this.selectedPartyId);
    }

    if (this.gstTypeFilter !== 'All') {
      const isGstRequired = this.gstTypeFilter === 'GST';
      filtered = filtered.filter((inv) => (inv.isGst || false) === isGstRequired);
    }

    if (this.statusFilter && this.statusFilter !== 'All') {
      filtered = filtered.filter(
        (inv) => this.getPaymentStatusInfo(inv).status === this.statusFilter
      );
    }

    this.invoiceListDataSource.data = filtered;
    if (this.searchText) {
      this.invoiceListDataSource.filter = this.searchText;
    }
    if (this.invoiceListDataSource.paginator) {
      this.invoiceListDataSource.paginator.firstPage();
    }
  }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    if (element && element.seconds) {
      return new Date(element.seconds * 1000);
    }
    if (element) {
      return new Date(element);
    }
    return null;
  }

  getPaymentConditionDays(invoice: any): number {
    if (invoice?.paymentConditionDays !== undefined && invoice?.paymentConditionDays !== null) {
      return Number(invoice.paymentConditionDays) || 0;
    }
    const party = this.partyList.find((p) => p.id === invoice?.partyId);
    return Number(party?.paymentConditionDays) || 0;
  }

  getOriginalDueDate(invoice: any): Date | null {
    const existing = toJsDate(invoice?.originalDueDate);
    if (existing) return existing;
    const invDate = this.convertTimestampToDate(invoice?.invoiceDate);
    if (!invDate) return null;
    return addDaysToDate(invDate, this.getPaymentConditionDays(invoice));
  }

  getCurrentDueDate(invoice: any): Date | null {
    return toJsDate(invoice?.currentDueDate) || this.getOriginalDueDate(invoice);
  }

  getPaymentStatusInfo(invoice: any): {
    status: string;
    daysDiff: number;
    received: number;
    outstanding: number;
  } {
    const currentDue = this.getCurrentDueDate(invoice);
    const totalReceived = this.getInvoiceReceivedAmount(invoice);
    return computeInvoicePaymentStatus(
      {
        ...invoice,
        currentDueDate: currentDue,
      },
      totalReceived
    );
  }

  openPaymentDialog(invoice: any): void {
    const chalanPaid = this.getChalanReceivedAmount(invoice);
    const cleanObj = {
      ...invoice,
      action: 'Add Payment',
      netAmount: roundAmount(Number(invoice.grandTotal) || 0),
      priorPaidAmount: chalanPaid,
    };
    const dialogRef = this.dialog.open(PaymentListComponent, {
      data: cleanObj,
      width: '700px',
    });
    dialogRef.afterClosed().subscribe(async (submitted) => {
      if (submitted) {
        await this.getPaymentReceiveList();
        if (invoice?.id) {
          const received = this.getInvoiceReceivedAmount(invoice);
          const grandTotal = roundAmount(Number(invoice.grandTotal) || 0);
          const newStatus =
            grandTotal > 0 && received >= grandTotal
              ? 'Done'
              : received > 0
                ? 'Partial'
                : 'Pending';
          invoice.paymentStatus = newStatus;
          await this.firebaseCollectionService.updateDocument(
            'CompanyList',
            invoice.id,
            { paymentStatus: newStatus },
            'InvoiceList'
          );
          this.applyCombinedFilters();
        }
      }
    });
  }

  openAddPaymentDaysDialog(invoice: any): void {
    const matchedParty = this.partyList.find((p: any) => p.id === invoice.partyId) || null;
    const dialogRef = this.dialog.open(PaymentExtensionDialogComponent, {
      data: { invoice, party: matchedParty },
      width: '720px',
      maxWidth: '95vw',
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result && invoice?.id) {
        this.firebaseCollectionService
          .updateDocument('CompanyList', invoice.id, result, 'InvoiceList')
          .then(() => {
            this.getInvoiceData();
          });
      }
    });
  }

  viewInvoice(invoice: any): void {
    this.dialog.open(InvoicePreviewDialogComponent, {
      data: invoice,
      width: '700px'
    });
  }

  editImportantNote(invoice: any): void {
    const dialogRef = this.dialog.open(InvoiceEditNoteDialogComponent, {
      data: { ...invoice },
      width: '540px',
      maxWidth: '95vw'
    });

    dialogRef.afterClosed().subscribe((result: { importantNote: string; poNumber: string; poDate: any } | undefined) => {
      if (result && invoice?.id) {
        this.firebaseCollectionService
          .updateDocument('CompanyList', invoice.id, result, 'InvoiceList')
          .then(() => {
            this.getInvoiceData();
          });
      }
    });
  }

  openDeliveryAddressPrint(invoice: any): void {
    const matchedParty = this.partyList.find((p: any) => p.id === invoice.partyId) || null;
    const matchedFirm = this.firmList.find((f: any) => f.id === invoice.firmId) || this.firmList[0] || null;

    const dialogRef = this.dialog.open(DeliveryStickerDialogComponent, {
      data: {
        partyId: invoice.partyId,
        party: matchedParty,
        firm: matchedFirm,
        referenceLabel: 'Invoice No',
        referenceNo: (invoice.invoiceNo || '').toString(),
      },
      width: '560px',
      maxWidth: '95vw',
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList').then((parties) => {
          this.partyList = parties || [];
          this.filteredPartyList = [...this.partyList];
        });
      }
    });
  }

  deleteInvoice(invoice: any): void {
    const dialogRef = this.dialog.open(InvoiceDeleteDialogComponent, {
      data: invoice
    });

    dialogRef.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.firebaseCollectionService.deleteDocument('CompanyList', invoice.id, 'InvoiceList').then(async () => {
          await this.ledgerService.softDeleteInvoiceLedgerEntry(invoice.id);
          this.getInvoiceData();
        });
      }
    });
  }

  loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = url;
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
    });
  }

  // Helper to load image as Base64 (Approach 2)
  loadImageAsBase64(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.src = url;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } else {
          reject(new Error('Canvas Context not found'));
        }
      };
      img.onerror = (err) => reject(err);
    });
  }

  async downloadPDF(invoice: any): Promise<void> {
    const doc = new jsPDF();
    const firmDetails = this.firmList.find((id: any) => id.id === invoice.firmId) || this.firmList[0];
    let logoImg: HTMLImageElement | null = null;
    let qrImg: any = null;
    if (isPrimaryFirm(firmDetails, this.firmList)) {
      try {
        logoImg = await this.loadImage('assets/images/logos/BestLogo.jpeg');
      } catch (e) {
        console.warn('Failed to load logo image:', e);
      }
    }

    try {
      // Approach 1 (Recommended): Load image from Angular assets folder
      qrImg = await this.loadImage('assets/images/Qr-code.jpg');
      // Approach 2 (Alternative): If you strictly want Base64 conversion, uncomment below:
      // qrImg = await this.loadImageAsBase64('assets/images/qr-code.png');
    } catch (e) {
      console.warn('Failed to load QR code image:', e);
    }
    let sigImage: HTMLImageElement | null = null;
    try {
      sigImage = await this.loadImage(SIGNATURE_IMAGE_PATH);
    } catch (e) {
      console.warn('Failed to load signature image:', e);
    }

    this.drawInvoicePage(doc, invoice, true, sigImage, logoImg, qrImg);

    // Page Numbering
    doc.setPage(1);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text('Page 1 of 1', 190, 286, { align: 'right' });

    const pdfFileName = `${invoice.invoiceNo}_${invoice.partyName.replace(/\s+/g, '_')}.pdf`;
    doc.save(pdfFileName);
  }

  async shareOnWhatsApp(invoice: any): Promise<void> {
    const snackRef = this.snackBar.open('Preparing Invoice PDF for WhatsApp...', '', {
      duration: 8000,
    });

    try {
      await this.downloadPDF(invoice);
      snackRef.dismiss();

      const matchedParty = this.partyList.find((p: any) => p.id === invoice.partyId);
      const partyName = (invoice.partyName || matchedParty?.firstName || '').trim();
      const rawMobile = (matchedParty?.partyMobile || '')
        .toString()
        .replace(/\D/g, '');

      const amount = `₹${Number(invoice.grandTotal || 0).toFixed(2)}`;
      const message =
        `Hello ${partyName},\n\nPlease find the attached Invoice.\n\n` +
        `Invoice No: ${invoice.invoiceNo}\n` +
        `Amount: ${amount}\n\n` +
        `Please check the PDF file sent along with this message.\n\nThank You.`;
      const encoded = encodeURIComponent(message);

      let whatsappUrl: string;
      if (rawMobile && rawMobile.length >= 10) {
        const fullPhone =
          rawMobile.startsWith('91') && rawMobile.length === 12
            ? rawMobile
            : `91${rawMobile.slice(-10)}`;
        whatsappUrl = `https://wa.me/${fullPhone}?text=${encoded}`;
      } else {
        whatsappUrl = 'https://web.whatsapp.com/';
      }

      setTimeout(() => {
        window.open(whatsappUrl, '_blank');
        this.snackBar.open(
          'PDF downloaded! Drag & drop it into the WhatsApp chat.',
          'OK',
          { duration: 6000, horizontalPosition: 'center', verticalPosition: 'top' }
        );
      }, 800);
    } catch (err: any) {
      snackRef.dismiss();
      this.snackBar.open(`Error: ${err?.message || err}`, 'Close', {
        duration: 5000,
      });
    }
  }

  async printInvoice(invoice: any): Promise<void> {
    const doc = new jsPDF();
    const firmDetails = this.firmList.find((id: any) => id.id === invoice.firmId) || this.firmList[0];
    let logoImg: HTMLImageElement | null = null;
    let qrImg: any = null;
    if (isPrimaryFirm(firmDetails, this.firmList)) {
      try {
        logoImg = await this.loadImage('assets/images/logos/BestLogo.jpeg');
      } catch (e) {
        console.warn('Failed to load logo image:', e);
      }
    }

    try {
      qrImg = await this.loadImage('assets/images/Qr-code.jpg');
    } catch (e) {
      console.warn('Failed to load QR code image:', e);
    }
    let sigImage: HTMLImageElement | null = null;
    try {
      sigImage = await this.loadImage(SIGNATURE_IMAGE_PATH);
    } catch (e) {
      console.warn('Failed to load signature image:', e);
    }

    const addColorContent = () => {
      this.drawInvoicePage(doc, invoice, true, sigImage, logoImg, qrImg);
    };

    const addBlackWhiteContent = () => {
      this.drawInvoicePage(doc, invoice, false, sigImage, logoImg, qrImg);
    };

    addColorContent();

    // Page Numbering
    const totalPages = doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(120, 120, 120);
      doc.text(`Page ${i} of ${totalPages}`, 190, 286, { align: 'right' });
    }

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

  drawInvoicePage(doc: jsPDF, invoice: any, isColor: boolean, sigImage: any = null, logoImg: any = null, qrImg: any = null): void {
    const themeColor: [number, number, number] = isColor ? [27, 54, 93] : [0, 0, 0];
    const textColor = [0, 0, 0];
    const borderColor = [180, 180, 180];
    const firmDetails = this.firmList.find((id: any) => id.id === invoice.firmId);

    const invType: string = invoice.invoiceType || (invoice.isGst ? 'GST' : 'Without GST');

    const drawHeaderAndBorder = (pageNumber: number, isGstHeader: boolean) => {
      const matchedParty = (this.partyList || []).find((p: any) => p.id === invoice.partyId) || (this as any).showSelectedPartyData;

      doc.setDrawColor(80, 80, 80);
      doc.setLineWidth(0.5);
      doc.rect(10, 10, 190, 277);

      doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.rect(10, 10, 190, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14.5);

      let titleLabel = 'TAX INVOICE';
      if (invType === 'GST' || invType === 'All Chalans GST') titleLabel = 'TAX INVOICE';
      else if (invType === 'Without GST' || invType === 'Non-GST' || invType === 'All Chalans Non-GST') titleLabel = 'WITHOUT GST INVOICE';
      else if (invType === 'Mixed') titleLabel = 'TAX INVOICE (GST & NON-GST)';
      doc.text(titleLabel, 105, 18, { align: 'center' });

      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.setLineWidth(0.3);
      doc.line(10, 22, 200, 22);

      const isGstDoc = isGstHeader;
      const contactY = isGstDoc ? 50 : 41;
      const headerEndY = isGstDoc ? 53 : 44;

      if (logoImg) {
        let imgWidth = 36;
        let imgHeight = (logoImg.height / logoImg.width) * imgWidth;
        const maxLogoHeight = isGstDoc ? 28 : 20;
        if (imgHeight > maxLogoHeight) {
          imgHeight = maxLogoHeight;
          imgWidth = (logoImg.width / logoImg.height) * imgHeight;
        }
        const logoAreaHeight = isGstDoc ? 31 : 22;
        const logoY = 22 + (logoAreaHeight - imgHeight) / 2;
        doc.addImage(logoImg, 'JPEG', 15, logoY, imgWidth, imgHeight);
      }

      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(21);
      doc.text(firmDetails.header, 105, 29, { align: 'center' });

      doc.setTextColor(80, 80, 80);
      doc.setFontSize(12);
      doc.text(firmDetails.subHeader, 105, 34.5, { align: 'center' });

      if (isGstDoc) {
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);

        const maxWidth = 110;
        const addressLines = doc.splitTextToSize(
          firmDetails.address || '',
          maxWidth
        );

        addressLines.forEach((line: string, index: number) => {
          doc.text(line, 105, 39 + (index * 4.5), {
            align: 'center'
          });
        });
      }

      const mobStr = `Mobile: ${firmDetails.mobileNO}`;
      let contactRow = '';
      if (isGstDoc) {
        const gstinStr = `GSTIN: ${firmDetails.GSTNo}`;
        contactRow = `${gstinStr}   |   ${mobStr}`;
      } else {
        contactRow = `${mobStr}`;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text(contactRow, 105, contactY, { align: 'center' });

      const trimmedPoNo = (invoice.poNumber || '').trim();
      const parsedPoDate = invoice.poDate ? this.convertTimestampToDate(invoice.poDate) : null;
      const formattedPoDate = parsedPoDate ? moment(parsedPoDate).format('DD/MM/YYYY') : '';
      const hasPo = Boolean(trimmedPoNo || formattedPoDate);

      // Measure party address for dynamic height & clear padding
      const pAddr = matchedParty?.partyAddress || '';
      const pAddrLines = doc.splitTextToSize(pAddr, 92);
      let pContactY = headerEndY + 15.2 + (pAddrLines.length > 0 ? pAddrLines.length * 4.2 : 4.2) + 0.5;

      const minBuyerBoxHeight = hasPo ? 37 : 28;
      const calculatedBuyerHeight = Math.max(minBuyerBoxHeight, (pContactY + 5) - headerEndY);
      const infoEndY = headerEndY + calculatedBuyerHeight;

      doc.line(10, headerEndY, 200, headerEndY);
      doc.line(110, headerEndY, 110, infoEndY);
      doc.line(110, headerEndY + 13, 200, headerEndY + 13);
      if (hasPo) {
        doc.line(110, headerEndY + 25, 200, headerEndY + 25);
      }
      doc.line(148, headerEndY, 148, infoEndY);
      doc.line(10, infoEndY, 200, infoEndY);

      // Left: Buyer (Bill To)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text('Buyer (Bill To):', 13, headerEndY + 4.5);

      const pName = matchedParty
        ? `${matchedParty.firstName} ${matchedParty.lastName || ''}`.trim()
        : (invoice.partyName || '');
      doc.setFontSize(12.5);
      doc.setTextColor(0, 0, 0);
      doc.text((pName || '').toString(), 13, headerEndY + 10.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(60, 60, 60);
      pAddrLines.forEach((line: string, idx: number) => {
        doc.text(line, 13, headerEndY + 15.2 + idx * 4.2);
      });

      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      if (matchedParty?.partyMobile) {
        doc.text(`Mobile: ${matchedParty.partyMobile}`, 13, pContactY);
        if (matchedParty?.gstNumber && isGstDoc) {
          doc.text(`GST: ${matchedParty.gstNumber}`, 60, pContactY);
        }
      } else if (matchedParty?.gstNumber && isGstDoc) {
        doc.text(`GST: ${matchedParty.gstNumber}`, 13, pContactY);
      }

      // Right: 2×2 grid
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Invoice No.', 113, headerEndY + 3.8);
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text((invoice.invoiceNo || '').toString(), 113, headerEndY + 8.2);

      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Invoice Date', 151, headerEndY + 3.8);
      const invDate = this.convertTimestampToDate(invoice.invoiceDate) || new Date();
      const formattedDate = moment(invDate).format('DD/MM/YYYY');
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text(formattedDate, 151, headerEndY + 8.2);

      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Party Code No.', 113, headerEndY + 17);
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      const partyKhataNo = matchedParty?.partyKhataNo || 'N/A';
      doc.text((partyKhataNo || 'N/A').toString(), 113, headerEndY + 21.2);

      doc.setFontSize(9.5);
      doc.setTextColor(100, 100, 100);
      doc.text('Billing Period', 151, headerEndY + 17);
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      const startFmt = moment(this.convertTimestampToDate(invoice.startDate)).format('DD/MM/YYYY');
      const endFmt = moment(this.convertTimestampToDate(invoice.endDate)).format('DD/MM/YYYY');
      doc.text(`${startFmt} to ${endFmt}`, 151, headerEndY + 21.2);

      if (hasPo) {
        if (trimmedPoNo) {
          doc.setFontSize(9.5);
          doc.setTextColor(100, 100, 100);
          doc.text('PO Number', 113, headerEndY + 28.8);
          doc.setFontSize(10.5);
          doc.setTextColor(0, 0, 0);
          doc.text(trimmedPoNo.substring(0, 18), 113, headerEndY + 33.4);
        }
        if (formattedPoDate) {
          doc.setFontSize(9.5);
          doc.setTextColor(100, 100, 100);
          doc.text('PO Date', 151, headerEndY + 28.8);
          doc.setFontSize(10.5);
          doc.setTextColor(0, 0, 0);
          doc.text(formattedPoDate, 151, headerEndY + 33.4);
        }
      }

      return infoEndY;
    };

    // ── Determine Header End Y ──────────────────────────────────────────────────
    const showGstHeader = invType === 'GST' || invType === 'All Chalans GST' || invType === 'Mixed';
    const headerEndY = drawHeaderAndBorder(1, showGstHeader);
    const tableStartY = headerEndY + 2.5;

    // ── PRE-ANALYZE CONTENT DENSITY FOR SMART SINGLE-PAGE SCALING ──────────────
    const declText = firmDetails?.declaration
      || 'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.';
    const declParagraphs = declText.split(/\r?\n/);
    const declLinesUnscaled: string[] = [];
    declParagraphs.forEach((p: string) => {
      if (p.trim().length > 0) {
        const wrapped = doc.splitTextToSize(p, 86);
        declLinesUnscaled.push(...wrapped);
      }
    });

    const rawTerms: string[] = [
      firmDetails?.term1 || '',
      firmDetails?.term2 || '',
      firmDetails?.term3 || '',
      firmDetails?.term4 || '',
      firmDetails?.term5 || '',
    ].filter((t: string) => t.trim().length > 0);

    let totalTermsLinesUnscaled = 0;
    const termsLineData: string[][] = [];
    if (rawTerms.length > 0) {
      rawTerms.forEach((term: string, idx: number) => {
        const paragraphs = term.split(/\r?\n/);
        const termWrapped: string[] = [];
        paragraphs.forEach((p: string, pIdx: number) => {
          const prefix = pIdx === 0 ? `${idx + 1}. ` : '   ';
          const wrapped = doc.splitTextToSize(`${prefix}${p}`, 91);
          termWrapped.push(...wrapped);
        });
        termsLineData.push(termWrapped);
        totalTermsLinesUnscaled += termWrapped.length;
      });
    }

    // Determine density level: High density compacts table cell padding & line pitches
    const totalContentLines = declLinesUnscaled.length + totalTermsLinesUnscaled;
    const isHighDensity = totalContentLines > 10;
    const isUltraHighDensity = totalContentLines > 16;

    // Adaptive Parameters
    const tablePadding = isUltraHighDensity ? 1.0 : (isHighDensity ? 1.15 : 1.3);
    const tableFontSize = isUltraHighDensity ? 8.8 : (isHighDensity ? 9.2 : 9.6);
    const declLinePitch = isUltraHighDensity ? 2.8 : (isHighDensity ? 3.1 : 3.4);
    const declFontSize = isUltraHighDensity ? 8.0 : (isHighDensity ? 8.4 : 8.8);
    const termsLinePitch = isUltraHighDensity ? 2.8 : (isHighDensity ? 3.1 : 3.4);
    const termsFontSize = isUltraHighDensity ? 8.0 : (isHighDensity ? 8.4 : 8.8);
    const hasPoFields = Boolean((invoice.poNumber || '').trim() || invoice.poDate);
    const targetMinRows = (hasPoFields || isHighDensity || invType === 'Mixed') ? 10 : 12;

    // ── Helper: Draw Product Table (Fits Single A4 Page) ──────────────────────
    const drawProductTable = (
      products: any[],
      startYPos: number,
      isGstSection: boolean,
      sectionLabel: string,
      isLastSection: boolean = true,
      totalInvoiceProducts: number = products.length
    ): number => {
      if (products.length === 0 && !isLastSection) return startYPos;

      let tableBody: any[] = products.map((p: any, index: number) => {
        const qty = Number(p.productQuantity) || 0;
        const rate = Number(p.productPrice) || 0;
        const amt = qty * rate;
        return [
          (index + 1).toString(),
          p.productName || '',
          p.hsnSac || '-',
          qty.toString(),
          formatPdfCurrency(rate),
          formatPdfCurrency(amt)
        ];
      });

      // Maintain compact row capacity so totals + footer fit comfortably on a single A4 page
      if (isLastSection && totalInvoiceProducts < targetMinRows) {
        const remaining = targetMinRows - totalInvoiceProducts;
        for (let i = 0; i < remaining; i++) {
          tableBody.push(['', '', '', '', '', '']);
        }
      }

      if (invType === 'Mixed') {
        const sectionColor: [number, number, number] = isGstSection ? [16, 116, 80] : [71, 85, 105];
        doc.setFillColor(sectionColor[0], sectionColor[1], sectionColor[2]);
        doc.rect(10, startYPos, 190, 5.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(255, 255, 255);
        doc.text(sectionLabel, 105, startYPos + 3.8, { align: 'center' });
        startYPos += 5.5;
      }

      autoTable(doc, {
        head: [['Sr', 'Description of Goods', 'HSN/SAC', 'Quantity', 'Rate', 'Amount']],
        body: tableBody,
        startY: startYPos,
        margin: { top: tableStartY, bottom: 5, left: 10, right: 10 },
        styles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          fontSize: tableFontSize,
          font: 'helvetica',
          cellPadding: tablePadding,
          lineColor: [180, 180, 180],
          lineWidth: 0.3,
        },
        headStyles: {
          fillColor: themeColor,
          textColor: [255, 255, 255],
          fontSize: tableFontSize - 0.5,
          font: 'helvetica',
          fontStyle: 'bold',
          cellPadding: tablePadding + 0.4,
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
        didDrawPage: (data) => {
          drawHeaderAndBorder(1, showGstHeader);
        }
      });

      return (doc as any).lastAutoTable.finalY || startYPos;
    };

    let lastTableY = tableStartY;

    if (invType === 'GST' || invType === 'All Chalans GST') {
      const gstProds = invType === 'All Chalans GST' ? (invoice.products || []) : (invoice.gstProducts || invoice.products || []);
      lastTableY = drawProductTable(gstProds, tableStartY, true, 'GST Products', true, gstProds.length);
    } else if (invType === 'Without GST' || invType === 'Non-GST' || invType === 'All Chalans Non-GST') {
      const nonGstProds = invoice.nonGstProducts || invoice.products || [];
      lastTableY = drawProductTable(nonGstProds, tableStartY, false, 'Non-GST Products', true, nonGstProds.length);
    } else {
      const gstProds = invoice.gstProducts || [];
      const nonGstProds = invoice.nonGstProducts || [];
      const totalProds = gstProds.length + nonGstProds.length;
      lastTableY = drawProductTable(gstProds, tableStartY, true, 'Section 1 – GST Products', false, totalProds);
      lastTableY = drawProductTable(nonGstProds, lastTableY + 2.5, false, 'Section 2 – Non-GST Products', true, totalProds);
    }

    // ── Calculate Totals Box ───────────────────────────────────────────────────
    const isGstInvoice = invType === 'GST' || invType === 'All Chalans GST';
    const isMixed = invType === 'Mixed';
    const isIgstInvoice =
      (isGstInvoice || isMixed) &&
      (invoice.gstTaxType === 'IGST' ||
        (invoice.igstPercentage || 0) > 0 ||
        (invoice.igstAmount || 0) > 0);

    const gstProdTotal = roundAmount((invoice.gstProducts || []).reduce((s: number, p: any) => s + ((Number(p.productPrice) || 0) * (Number(p.productQuantity) || 0)), 0));
    const cgstAmt = isIgstInvoice ? 0 : roundAmount(gstProdTotal * ((invoice.cgstPercentage || 0) / 100));
    const sgstAmt = isIgstInvoice ? 0 : roundAmount(gstProdTotal * ((invoice.sgstPercentage || 0) / 100));
    const igstAmt = isIgstInvoice ? roundAmount(gstProdTotal * ((invoice.igstPercentage || 0) / 100)) : 0;
    const gstGrandTotal = roundAmount(gstProdTotal + cgstAmt + sgstAmt + igstAmt);
    const nonGstTotal = roundAmount((invoice.nonGstProducts || []).reduce((s: number, p: any) => s + ((Number(p.productPrice) || 0) * (Number(p.productQuantity) || 0)), 0));
    const combinedGrandTotal = roundAmount(gstGrandTotal + nonGstTotal);

    let totalsBoxHeight: number;
    if (isMixed) {
      totalsBoxHeight = 32;
    } else if (invType === 'All Chalans GST') {
      totalsBoxHeight = nonGstTotal > 0 ? 26 : 18;
    } else if (isGstInvoice) {
      totalsBoxHeight = isIgstInvoice ? 15 : 18;
    } else {
      totalsBoxHeight = 11;
    }

    const totalsBoxY = lastTableY + 2;

    const PAGE_BOTTOM = 287;
    const THANK_YOU_HEIGHT = 4.5;
    const THANK_YOU_GAP = 1.5;

    const declContentHeight = Math.max(26, 4 + declLinesUnscaled.length * declLinePitch + 1.5);
    const topRowHeight = Math.max(26, declContentHeight);

    const termsContentHeight = rawTerms.length > 0
      ? Math.max(20, 4 + totalTermsLinesUnscaled * termsLinePitch + 1.5)
      : 20;
    const bottomRowHeight = Math.max(20, termsContentHeight);

    let grandTotalForWords: number;
    if (invType === 'All Chalans GST') {
      grandTotalForWords = combinedGrandTotal;
    } else if (invType === 'GST') {
      grandTotalForWords = gstGrandTotal;
    } else if (invType === 'Without GST' || invType === 'Non-GST' || invType === 'All Chalans Non-GST') {
      grandTotalForWords = nonGstTotal;
    } else {
      grandTotalForWords = combinedGrandTotal;
    }

    // Left: Amount in Words
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.setLineWidth(0.3);
    doc.rect(10, totalsBoxY, 110, totalsBoxHeight, 'S');
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Amount Chargeable (in words):', 13, totalsBoxY + 3.5);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(10);
    const convertedWords = this.toWords.convert(grandTotalForWords);
    const wordsLines = doc.splitTextToSize(convertedWords, 104);
    wordsLines.forEach((line: string, idx: number) => {
      doc.text(line, 13, totalsBoxY + 7.5 + idx * 3.8);
    });

    // Right: Totals Grid
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(120, totalsBoxY, 80, totalsBoxHeight, 'S');
    let rowY = totalsBoxY + 3.2;
    doc.setFontSize(10);

    if (isMixed) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(16, 116, 80);
      doc.text('GST Section:', 123, rowY);
      rowY += 3.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.text('GST Gross:', 123, rowY);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(gstProdTotal), 197, rowY, { align: 'right' });

      rowY += 3.5;
      doc.setFont('helvetica', 'normal');
      doc.text(`CGST (${invoice.cgstPercentage || 0}%):`, 123, rowY);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(cgstAmt), 197, rowY, { align: 'right' });

      rowY += 3.5;
      doc.setFont('helvetica', 'normal');
      doc.text(`SGST (${invoice.sgstPercentage || 0}%):`, 123, rowY);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(sgstAmt), 197, rowY, { align: 'right' });

      rowY += 3.5;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(16, 116, 80);
      doc.text('GST Sub-Total:', 123, rowY);
      doc.text(formatPdfCurrency(gstGrandTotal), 197, rowY, { align: 'right' });

      rowY += 3.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Non-GST Section:', 123, rowY);
      rowY += 3.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.text('Non-GST Gross:', 123, rowY);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(nonGstTotal), 197, rowY, { align: 'right' });

      doc.line(120, rowY + 1.0, 200, rowY + 1.0);
      rowY += 4.0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text('Grand Total:', 123, rowY);
      doc.text(formatPdfCurrency(combinedGrandTotal), 197, rowY, { align: 'right' });

    } else if (invType === 'All Chalans GST') {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      if (nonGstTotal > 0) {
        doc.text('GST Gross:', 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(gstProdTotal), 197, rowY, { align: 'right' });

        rowY += 4.2;
        doc.setFont('helvetica', 'normal');
        doc.text(`CGST (${invoice.cgstPercentage || 0}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(cgstAmt), 197, rowY, { align: 'right' });

        rowY += 4.2;
        doc.setFont('helvetica', 'normal');
        doc.text(`SGST (${invoice.sgstPercentage || 0}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(sgstAmt), 197, rowY, { align: 'right' });

        rowY += 4.2;
        doc.setFont('helvetica', 'normal');
        doc.text('Non-GST Gross:', 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(nonGstTotal), 197, rowY, { align: 'right' });

        doc.line(120, rowY + 1.0, 200, rowY + 1.0);
        rowY += 4.2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Grand Total:', 123, rowY);
        doc.text(formatPdfCurrency(combinedGrandTotal), 197, rowY, { align: 'right' });
      } else {
        doc.text('Gross Amount:', 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(gstProdTotal), 197, rowY, { align: 'right' });

        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`CGST (${invoice.cgstPercentage || 0}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(cgstAmt), 197, rowY, { align: 'right' });

        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`SGST (${invoice.sgstPercentage || 0}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(sgstAmt), 197, rowY, { align: 'right' });

        doc.line(120, rowY + 1.2, 200, rowY + 1.2);
        rowY += 4.5;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Grand Total:', 123, rowY);
        doc.text(formatPdfCurrency(gstGrandTotal), 197, rowY, { align: 'right' });
      }
    } else if (isGstInvoice) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.text('Gross Amount:', 123, rowY);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(gstProdTotal), 197, rowY, { align: 'right' });

      if (isIgstInvoice) {
        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`IGST (${invoice.igstPercentage || 0}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(igstAmt), 197, rowY, { align: 'right' });
      } else {
        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`CGST (${invoice.cgstPercentage || 0}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(cgstAmt), 197, rowY, { align: 'right' });

        rowY += 4.5;
        doc.setFont('helvetica', 'normal');
        doc.text(`SGST (${invoice.sgstPercentage || 0}%):`, 123, rowY);
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfCurrency(sgstAmt), 197, rowY, { align: 'right' });
      }

      doc.line(120, rowY + 1.2, 200, rowY + 1.2);
      rowY += 4.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Grand Total:', 123, rowY);
      doc.text(formatPdfCurrency(gstGrandTotal), 197, rowY, { align: 'right' });
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.text('Gross Amount:', 123, rowY);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfCurrency(nonGstTotal), 197, rowY, { align: 'right' });

      doc.line(120, rowY + 1.8, 200, rowY + 1.8);
      rowY += 4.8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Grand Total:', 123, rowY);
      doc.text(formatPdfCurrency(nonGstTotal), 197, rowY, { align: 'right' });
    }

    // ── FOOTER GRID: ALWAYS 100% SINGLE A4 PAGE BOUNDED ───────────────────────
    let footerStartY = totalsBoxY + totalsBoxHeight + 2;
    const requiredFooterBlock = topRowHeight + 2 + bottomRowHeight + THANK_YOU_HEIGHT + 3;
    if (footerStartY + requiredFooterBlock > PAGE_BOTTOM) {
      doc.addPage();
      const nextHeaderEndY = drawHeaderAndBorder(
        (doc.internal as any).getNumberOfPages ? (doc.internal as any).getNumberOfPages() : doc.internal.pages.length - 1,
        showGstHeader
      );
      footerStartY = nextHeaderEndY + 3;
    }

    // ── TOP ROW ─────────────────────────────────────────────────────────────
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.setLineWidth(0.3);
    doc.rect(10, footerStartY, 95, topRowHeight, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 100, 100);
    doc.text('Bank Details:', 12, footerStartY + 3.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.0);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.text(`Bank Name: ${firmDetails?.bankName || 'N/A'}`, 12, footerStartY + 8.5);
    doc.text(`A/C No: ${firmDetails?.bankAccountNo || 'N/A'}`, 12, footerStartY + 13.5);
    doc.text(`IFSC Code: ${firmDetails?.ifscCode || 'N/A'}`, 12, footerStartY + 18.5);
    doc.text(`Branch: ${firmDetails?.branchName || '-'}`, 12, footerStartY + 23.5);

    // Add QR Code in the empty right-side space of the Bank Details box
    if (qrImg) {
      const boxRightX = 105; // Bank Details box starts at 10 and has width 95
      const padding = 2; // Padding from top/bottom/right borders
      const maxQrSize = topRowHeight - (padding * 2); // Dynamically scale to fit box height

      let qrWidth = maxQrSize;
      let qrHeight = maxQrSize;

      // Proportionally scale if the image is an HTMLImageElement (Approach 1)
      if (typeof qrImg !== 'string' && qrImg.width) {
        qrWidth = (qrImg.width / qrImg.height) * qrHeight;
      }

      // Maximum safe width to avoid overlapping IFSC/Branch text (approx X=80)
      if (qrWidth > 35) {
        qrWidth = 35;
        qrHeight = typeof qrImg !== 'string' ? (qrImg.height / qrImg.width) * qrWidth : 35;
      }

      const qrX = boxRightX - qrWidth - padding; // Align to the right edge of the box
      const qrY = footerStartY + (topRowHeight - qrHeight) / 2; // Center vertically in box

      doc.addImage(qrImg, 'JPEG', qrX, qrY, qrWidth, qrHeight);
    }

    // Top-Right: Declaration
    doc.rect(110, footerStartY, 90, topRowHeight, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 100, 100);
    doc.text('Declaration:', 112, footerStartY + 3.8);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(declFontSize);
    doc.setTextColor(80, 80, 80);
    declLinesUnscaled.forEach((line: string, idx: number) => {
      doc.text(line, 112, footerStartY + 7.5 + idx * declLinePitch);
    });

    // ── BOTTOM ROW ──────────────────────────────────────────────────────────
    const row2Y = footerStartY + topRowHeight + 2;

    // Bottom-Left: Terms & Conditions
    doc.rect(10, row2Y, 95, bottomRowHeight, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 100, 100);
    doc.text('Terms & Conditions:', 12, row2Y + 3.8);

    if (rawTerms.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(termsFontSize);
      doc.setTextColor(60, 60, 60);
      let tcLineY = row2Y + 7.5;
      termsLineData.forEach((wrapped: string[]) => {
        wrapped.forEach((wl: string) => {
          doc.text(wl, 12, tcLineY);
          tcLineY += termsLinePitch;
        });
      });
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(termsFontSize);
      doc.setTextColor(140, 140, 140);
      doc.text('Standard terms apply.', 12, row2Y + 7.5);
    }

    // Bottom-Right: Authorised Signatory
    doc.rect(110, row2Y, 90, bottomRowHeight, 'S');
    const compForName = `For ${firmDetails?.header || 'Company Name'}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.text(compForName.substring(0, 42), 112, row2Y + 4.5);
    if (sigImage) {
      const maxSigW = 40;
      const maxSigH = 11;
      let drawW = maxSigW;
      let drawH = maxSigH;
      if (typeof sigImage !== 'string' && sigImage.width && sigImage.height) {
        const ratio = Math.min(maxSigW / sigImage.width, maxSigH / sigImage.height);
        drawW = sigImage.width * ratio;
        drawH = sigImage.height * ratio;
      }
      const sigX = 110 + (90 - drawW) / 2;
      const sigY = row2Y + bottomRowHeight - 5.5 - drawH;
      doc.addImage(sigImage, 'PNG', sigX, sigY, drawW, drawH);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Authorised Signatory', 142, row2Y + bottomRowHeight - 2.5);

    const trimmedNote = (invoice.importantNote || '').trim();
    let finalContentBottomY = row2Y + bottomRowHeight;

    if (trimmedNote) {
      const noteLines: string[] = doc.splitTextToSize(trimmedNote, 184);
      const noteLinePitch = 3.8;
      const noteBoxHeight = 6.5 + noteLines.length * noteLinePitch + 1.5;
      let noteY = finalContentBottomY + 2;

      if (noteY + noteBoxHeight + THANK_YOU_HEIGHT + 2 > PAGE_BOTTOM) {
        doc.addPage();
        const nextHeaderEndY = drawHeaderAndBorder(
          (doc.internal as any).getNumberOfPages ? (doc.internal as any).getNumberOfPages() : doc.internal.pages.length - 1,
          showGstHeader
        );
        noteY = nextHeaderEndY + 3;
      }

      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.setLineWidth(0.3);
      doc.rect(10, noteY, 190, noteBoxHeight, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text('Important Note:', 13, noteY + 4.2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(40, 40, 40);
      noteLines.forEach((line: string, idx: number) => {
        doc.text(line, 13, noteY + 8.5 + idx * noteLinePitch);
      });
      finalContentBottomY = noteY + noteBoxHeight;
    }

    // ── THANK YOU MESSAGE ───────────────────────────────────────────────────
    const thankYouY = Math.min(finalContentBottomY + THANK_YOU_GAP + 3.5, PAGE_BOTTOM - 1.5);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(120, 120, 120);
    doc.text(`Thank you for your business!`, 105, thankYouY, { align: 'center' });
  }
}

/* ──────────────────────────────────────────────────────────
   INVOICE PREVIEW DIALOG COMPONENT
   ────────────────────────────────────────────────────────── */
@Component({
  selector: 'app-invoice-preview-dialog',
  template: `
    <h2 mat-dialog-title class="dialog-header d-flex justify-content-between align-items-center">
      <span>Invoice Details - {{ invoice.invoiceNo }}</span>
      <span class="badge" [ngClass]="invoice.isGst ? 'badge-gst' : 'badge-nongst'">
        {{ invoice.isGst ? 'GST' : 'Without GST' }}
      </span>
    </h2>
    <mat-dialog-content class="mat-typography custom-content">
      <div class="info-block m-b-16">
        <div class="row">
          <div class="col-6">
            <strong>Customer:</strong> {{ invoice.partyName }}<br>
            <strong>Billing Period:</strong> {{ startDateFmt }} to {{ endDateFmt }}
          </div>
          <div class="col-6 text-right">
            <strong>Invoice Date:</strong> {{ invoiceDateFmt }}<br>
            <strong>Referenced Chalans:</strong> {{ invoice.chalanNos?.join(', ') || '-' }}
          </div>
        </div>
      </div>

      <div class="table-responsive">
        <table class="table-preview w-100">
          <thead>
            <tr>
              <th class="text-center" style="width: 50px;">Sr</th>
              <th class="text-left">Item Description</th>
              <th class="text-center" style="width: 80px;">HSN/SAC</th>
              <th class="text-center" style="width: 80px;">Qty</th>
              <th class="text-right" style="width: 100px;">Rate</th>
              <th class="text-right" style="width: 120px;">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let item of invoice.products; let i = index">
              <td class="text-center">{{ i + 1 }}</td>
              <td class="text-left f-w-600">{{ item.productName }}</td>
              <td class="text-center">{{ item.hsnSac || '-' }}</td>
              <td class="text-center f-w-600">{{ item.productQuantity }}</td>
              <td class="text-right">{{ item.productPrice | amount }}</td>
              <td class="text-right f-w-600">{{ (item.productQuantity * item.productPrice) | amount }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="totals-block m-t-16 p-12 rounded">
        <div class="d-flex justify-content-between m-b-6">
          <span>Gross Total:</span>
          <span>{{ invoice.productTotal | amount }}</span>
        </div>
        <ng-container *ngIf="invoice.isGst">
          <ng-container *ngIf="invoice.gstTaxType === 'IGST' || (invoice.igstAmount || 0) > 0; else previewCgstSgst">
            <div class="d-flex justify-content-between m-b-6">
              <span>IGST ({{ invoice.igstPercentage || 0 }}%):</span>
              <span>{{ invoice.igstAmount | amount }}</span>
            </div>
          </ng-container>
          <ng-template #previewCgstSgst>
            <div class="d-flex justify-content-between m-b-6">
              <span>CGST ({{ invoice.cgstPercentage }}%):</span>
              <span>{{ invoice.cgstAmount | amount }}</span>
            </div>
            <div class="d-flex justify-content-between m-b-6">
              <span>SGST ({{ invoice.sgstPercentage }}%):</span>
              <span>{{ invoice.sgstAmount | amount }}</span>
            </div>
          </ng-template>
        </ng-container>
        <hr class="m-y-8">
        <div class="d-flex justify-content-between f-w-700 text-primary f-s-16">
          <span>Grand Total:</span>
          <span>{{ invoice.grandTotal | amount }}</span>
        </div>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions class="p-16 justify-content-end">
      <button mat-flat-button color="primary" mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .dialog-header {
      margin: 0;
      padding: 16px 24px;
      border-bottom: 1px solid #e2e8f0;
    }
    .custom-content {
      padding: 20px 24px;
      background-color: #f8fafc;
    }
    .info-block {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 16px;
      font-size: 13px;
      color: #334155;
    }
    .badge {
      font-size: 11px;
      font-weight: 700;
      padding: 4px 8px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    .badge-gst {
      background-color: #ecfdf5;
      color: #059669;
      border: 1px solid #a7f3d0;
    }
    .badge-nongst {
      background-color: #f1f5f9;
      color: #475569;
      border: 1px solid #cbd5e1;
    }
    .table-preview {
      border-collapse: collapse;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
      
      th {
        background-color: #f8fafc;
        color: #475569;
        font-size: 12px;
        font-weight: 600;
        border-bottom: 1px solid #e2e8f0;
        padding: 10px;
      }
      td {
        border-bottom: 1px solid #f1f5f9;
        padding: 10px;
        font-size: 12.5px;
      }
    }
    .totals-block {
      background: #fff;
      border: 1px solid #e2e8f0;
      font-size: 13px;
    }
  `]
})
export class InvoicePreviewDialogComponent implements OnInit {
  startDateFmt: string = '';
  endDateFmt: string = '';
  invoiceDateFmt: string = '';

  constructor(
    @Inject(MAT_DIALOG_DATA) public invoice: any
  ) { }

  ngOnInit(): void {
    this.startDateFmt = moment(this.convertTimestampToDate(this.invoice.startDate)).format('DD/MM/YYYY');
    this.endDateFmt = moment(this.convertTimestampToDate(this.invoice.endDate)).format('DD/MM/YYYY');
    this.invoiceDateFmt = moment(this.convertTimestampToDate(this.invoice.invoiceDate)).format('DD/MM/YYYY');
  }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    if (element && element.seconds) {
      return new Date(element.seconds * 1000);
    }
    if (element) {
      return new Date(element);
    }
    return null;
  }
}

/* ──────────────────────────────────────────────────────────
   INVOICE DELETE CONFIRMATION DIALOG
   ────────────────────────────────────────────────────────── */
@Component({
  selector: 'app-invoice-delete-dialog',
  template: `
    <h2 mat-dialog-title class="text-danger font-weight-bold">Confirm Delete</h2>
    <mat-dialog-content class="mat-typography">
      <p class="f-s-14">Are you sure you want to delete invoice <span class="font-weight-bold text-danger">{{ data.invoiceNo }}</span>?</p>
    </mat-dialog-content>
    <mat-dialog-actions class="p-16 justify-content-end">
      <button mat-stroked-button color="primary" [mat-dialog-close]="false" class="m-r-8">Cancel</button>
      <button mat-flat-button color="warn" [mat-dialog-close]="true">Yes, Delete</button>
    </mat-dialog-actions>
  `
})
export class InvoiceDeleteDialogComponent {
  constructor(
    @Inject(MAT_DIALOG_DATA) public data: any
  ) { }
}

/* ──────────────────────────────────────────────────────────
   INVOICE EDIT IMPORTANT NOTE DIALOG
   ────────────────────────────────────────────────────────── */
@Component({
  selector: 'app-invoice-edit-note-dialog',
  template: `
    <h2 mat-dialog-title class="f-w-700">Edit PO &amp; Note - {{ data?.invoiceNo }}</h2>
    <mat-dialog-content class="mat-typography p-t-8">
      <div class="row m-t-8">
        <div class="col-6">
          <mat-form-field appearance="outline" class="w-100">
            <mat-label>PO Number</mat-label>
            <input type="text" matInput [(ngModel)]="poNumber" placeholder="Enter PO Number" />
          </mat-form-field>
        </div>
        <div class="col-6">
          <mat-form-field appearance="outline" class="w-100">
            <mat-label>PO Date</mat-label>
            <input matInput [matDatepicker]="poEditPicker" [(ngModel)]="poDate" placeholder="DD/MM/YYYY" />
            <mat-datepicker-toggle matSuffix [for]="poEditPicker"></mat-datepicker-toggle>
            <mat-datepicker #poEditPicker></mat-datepicker>
          </mat-form-field>
        </div>
      </div>
      <mat-form-field appearance="outline" class="w-100 m-t-8">
        <mat-label>Important Note</mat-label>
        <textarea
          matInput
          rows="4"
          [(ngModel)]="noteText"
          placeholder="Enter important note here..."
        ></textarea>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions class="p-16 justify-content-end">
      <button mat-stroked-button [mat-dialog-close]="undefined" class="m-r-8">Cancel</button>
      <button
        mat-flat-button
        color="primary"
        [mat-dialog-close]="{ importantNote: noteText.trim(), poNumber: poNumber.trim(), poDate: poDate || null }"
      >
        Save
      </button>
    </mat-dialog-actions>
  `
})
export class InvoiceEditNoteDialogComponent {
  noteText: string = '';
  poNumber: string = '';
  poDate: Date | null = null;

  constructor(@Inject(MAT_DIALOG_DATA) public data: any) {
    this.noteText = data?.importantNote || '';
    this.poNumber = data?.poNumber || '';
    const rawDate = data?.poDate;
    if (rawDate instanceof Timestamp) {
      this.poDate = rawDate.toDate();
    } else if (rawDate && typeof rawDate.toDate === 'function') {
      this.poDate = rawDate.toDate();
    } else if (rawDate && rawDate.seconds) {
      this.poDate = new Date(rawDate.seconds * 1000);
    } else if (rawDate) {
      const parsed = new Date(rawDate);
      this.poDate = isNaN(parsed.getTime()) ? null : parsed;
    }
  }
}

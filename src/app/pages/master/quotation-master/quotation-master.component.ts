import { Component, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableDataSource } from '@angular/material/table';
import { Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { Quotation } from 'src/app/models/quotation.model';
import { isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { PdfGeneratorService } from 'src/app/services/pdf-generator.service';
import { QuotationDialogComponent } from './quotation-dialog/quotation-dialog.component';
import { CreateInvoiceDialogComponent } from './create-invoice-dialog/create-invoice-dialog.component';

@Component({
  selector: 'app-quotation-master',
  templateUrl: './quotation-master.component.html',
  styleUrls: ['./quotation-master.component.scss'],
})
export class QuotationMasterComponent implements OnInit {
  firmList: any[] = [];
  partyList: any[] = [];
  filteredPartyList: any[] = [];
  quotationList: Quotation[] = [];
  allQuotationsInDateRange: Quotation[] = [];
  allQuotationsRaw: Quotation[] = [];
  existingInvoices: any[] = [];

  searchTerm: string = '';
  searchText: string = '';
  selectedPartyId: string = '';
  dateRangeForm: FormGroup;
  totalQuotationAmount: number = 0;

  displayedColumns: string[] = [
    'srNo',
    'quotationNo',
    'quotationDate',
    'partyName',
    'itemCount',
    'grandTotal',
    'action',
  ];

  dataSource = new MatTableDataSource<Quotation>([]);
  @ViewChild(MatPaginator, { static: true }) paginator!: MatPaginator;

  constructor(
    private dialog: MatDialog,
    private fb: FormBuilder,
    private firebaseCollectionService: FirebaseCollectionService,
    private pdfGeneratorService: PdfGeneratorService,
    private snackBar: MatSnackBar,
    private router: Router
  ) {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    this.dateRangeForm = this.fb.group({
      start: [firstDay],
      end: [lastDay],
    });
  }

  ngOnInit(): void {
    this.loadReferenceData();
    this.getQuotations();

    this.dateRangeForm.valueChanges.subscribe((range) => {
      if (range?.start && range?.end) {
        this.getQuotations();
      }
    });
  }

  loadReferenceData(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'FirmList')
      .then((firms) => {
        this.firmList = sortFirms(firms || []);
      })
      .catch((err) => console.error('Error fetching firms:', err));

    this.firebaseCollectionService
      .getDocuments('CompanyList', 'PartyList')
      .then((parties) => {
        this.partyList = parties || [];
        this.filteredPartyList = [...this.partyList];
      })
      .catch((err) => console.error('Error fetching parties:', err));

    this.loadExistingInvoices();
  }

  loadExistingInvoices(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'InvoiceList')
      .then((invoices) => {
        this.existingInvoices = (invoices || []).filter(
          (inv: any) => inv?.isDeleted !== true
        );
      })
      .catch((err) => console.error('Error fetching invoices:', err));
  }

  getExistingInvoiceForQuotation(quotation: Quotation): any | null {
    if (!quotation || !this.existingInvoices.length) return null;
    return (
      this.existingInvoices.find(
        (inv: any) =>
          (quotation.id && inv?.quotationId === quotation.id) ||
          (quotation.quotationNo && inv?.quotationNo === quotation.quotationNo)
      ) || null
    );
  }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    if (element && typeof element.toDate === 'function') {
      return element.toDate();
    }
    if (element && element.seconds) {
      return new Date(element.seconds * 1000);
    }
    if (element) {
      const d = new Date(element);
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  getQuotations(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'QuotationList')
      .then((quotations) => {
        this.allQuotationsRaw = (quotations || []) as Quotation[];
        const rawStart = this.dateRangeForm.value.start;
        const rawEnd = this.dateRangeForm.value.end;

        let filtered = [...this.allQuotationsRaw];
        if (rawStart && rawEnd) {
          const start = new Date(rawStart);
          start.setHours(0, 0, 0, 0);
          const end = new Date(rawEnd);
          end.setHours(23, 59, 59, 999);

          filtered = filtered.filter((item) => {
            const qDate = this.convertTimestampToDate(item.quotationDate);
            return qDate && qDate >= start && qDate <= end;
          });
        }

        filtered.sort((a, b) => {
          const tA = this.convertTimestampToDate(a.quotationDate)?.getTime() || 0;
          const tB = this.convertTimestampToDate(b.quotationDate)?.getTime() || 0;
          return tB - tA;
        });

        this.allQuotationsInDateRange = filtered;
        this.applyCombinedFilters();
      })
      .catch((error) => {
        console.error('Error fetching quotations:', error);
      });
  }

  private generateNextQuotationNo(): string {
    if (!this.allQuotationsRaw || this.allQuotationsRaw.length === 0) {
      return 'QUO-0001';
    }
    const numbers = this.allQuotationsRaw.map((q) => {
      const match = (q.quotationNo || '').match(/QUO-(\d+)/i);
      return match ? parseInt(match[1], 10) : 0;
    });
    const maxVal = Math.max(...numbers, 0);
    return `QUO-${(maxVal + 1).toString().padStart(4, '0')}`;
  }

  filterPartyList(): void {
    const term = this.searchTerm.toLowerCase();
    this.filteredPartyList = this.partyList.filter((p) =>
      (p.firstName || '').toLowerCase().includes(term)
    );
  }

  partyChange(event: any): void {
    this.selectedPartyId = event.value || '';
    this.filteredPartyList = [...this.partyList];
    this.searchTerm = '';
    this.applyCombinedFilters();
  }

  applyFilter(filterValue: string): void {
    this.searchText = filterValue.trim().toLowerCase();
    this.dataSource.filter = this.searchText;
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
    this.calculateTotal();
  }

  applyCombinedFilters(): void {
    let list = [...this.allQuotationsInDateRange];
    if (this.selectedPartyId) {
      list = list.filter((q) => q.partyId === this.selectedPartyId);
    }
    this.quotationList = list;
    this.dataSource = new MatTableDataSource<Quotation>(this.quotationList);
    this.dataSource.filterPredicate = (data: Quotation, filter: string) => {
      const dataStr = `
        ${data.quotationNo || ''}
        ${data.partyName || ''}
        ${data.grandTotal || ''}
        ${data.remarks || ''}
      `.toLowerCase();
      return dataStr.includes(filter);
    };
    this.dataSource.paginator = this.paginator;
    if (this.searchText) {
      this.dataSource.filter = this.searchText;
    }
    this.calculateTotal();
  }

  calculateTotal(): void {
    const rows = this.dataSource?.filteredData || this.quotationList || [];
    this.totalQuotationAmount = roundAmount(
      rows.reduce((sum, q) => sum + (Number(q.grandTotal) || 0), 0)
    );
  }

  openQuotationDialog(action: 'Add' | 'Edit' | 'Delete', obj: any): void {
    const dialogData = {
      ...obj,
      action,
      ...(action === 'Add' ? { nextQuotationNo: this.generateNextQuotationNo() } : {}),
    };

    const dialogRef = this.dialog.open(QuotationDialogComponent, {
      data: dialogData,
      width: action === 'Delete' ? '420px' : '920px',
      maxWidth: '95vw',
      disableClose: action !== 'Delete',
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;

      if (result.event === 'Add') {
        this.firebaseCollectionService
          .addDocument('CompanyList', result.data, 'QuotationList')
          .then(() => {
            this.getQuotations();
          });
      } else if (result.event === 'Edit' && obj?.id) {
        this.firebaseCollectionService
          .updateDocument('CompanyList', obj.id, result.data, 'QuotationList')
          .then(() => {
            this.getQuotations();
          });
      } else if (result.event === 'Delete' && obj?.id) {
        this.firebaseCollectionService
          .deleteDocument('CompanyList', obj.id, 'QuotationList')
          .then(() => {
            this.getQuotations();
          });
      }
    });
  }

  openCreateInvoiceDialog(quotation: Quotation): void {
    const firmDetails = this.getFirmDetailsForQuotation(quotation);
    const partyDetails =
      this.partyList.find((p) => p.id === quotation.partyId) || null;
    const existingInvoice = this.getExistingInvoiceForQuotation(quotation);

    const dialogRef = this.dialog.open(CreateInvoiceDialogComponent, {
      data: {
        quotation,
        firmDetails,
        partyDetails,
        existingInvoice,
      },
      width: '560px',
      maxWidth: '95vw',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;
      if (result.action === 'created' || result.action === 'openExisting') {
        this.loadExistingInvoices();
        const invoiceNo =
          result.invoiceNo || result.invoice?.invoiceNo || '';
        this.router.navigate(['/master/invoicelist'], {
          ...(invoiceNo ? { queryParams: { invoiceNo } } : {}),
        });
      }
    });
  }

  private getFirmDetailsForQuotation(quotation: Quotation): any {
    if (quotation.firmId) {
      const matched = this.firmList.find((f) => f.id === quotation.firmId);
      if (matched) return matched;
    }
    return this.firmList[0] || {};
  }

  downloadPDF(quotation: Quotation): void {
    const firm = this.getFirmDetailsForQuotation(quotation);
    const showLogo = isPrimaryFirm(firm, this.firmList);
    this.pdfGeneratorService.downloadQuotationPdf(quotation, firm, showLogo);
  }

  printPDF(quotation: Quotation): void {
    const firm = this.getFirmDetailsForQuotation(quotation);
    const showLogo = isPrimaryFirm(firm, this.firmList);
    this.pdfGeneratorService.printQuotationPdf(quotation, firm, showLogo);
  }

  async shareOnWhatsApp(quotation: Quotation): Promise<void> {
    const firm = this.getFirmDetailsForQuotation(quotation);
    const showLogo = isPrimaryFirm(firm, this.firmList);
    const snackRef = this.snackBar.open('Preparing Quotation PDF for WhatsApp...', '', {
      duration: 8000,
    });

    try {
      await this.pdfGeneratorService.downloadQuotationPdf(quotation, firm, showLogo);
      snackRef.dismiss();

      const matchedParty = this.partyList.find((p) => p.id === quotation.partyId);
      const partyName = (quotation.partyName || matchedParty?.firstName || '').trim();
      const rawMobile = (quotation.partyMobile || matchedParty?.partyMobile || '')
        .toString()
        .replace(/\D/g, '');

      const amount = `₹${Number(quotation.grandTotal || 0).toFixed(2)}`;
      const message =
        `Hello ${partyName},\n\nPlease find the attached Quotation.\n\n` +
        `Quotation No: ${quotation.quotationNo}\n` +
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
}

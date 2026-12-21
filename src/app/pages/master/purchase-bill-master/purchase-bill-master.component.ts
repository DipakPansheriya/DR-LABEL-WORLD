import { Component, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { Timestamp } from 'firebase/firestore';
import { PurchaseBill, PurchaseParty } from 'src/app/models/purchase.model';
import { isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { PdfGeneratorService } from 'src/app/services/pdf-generator.service';
import { PurchaseBillDialogComponent } from './purchase-bill-dialog/purchase-bill-dialog.component';

@Component({
  selector: 'app-purchase-bill-master',
  templateUrl: './purchase-bill-master.component.html',
  styleUrls: ['./purchase-bill-master.component.scss'],
})
export class PurchaseBillMasterComponent implements OnInit {
  firmList: any[] = [];
  purchasePartyList: PurchaseParty[] = [];
  filteredPartyList: PurchaseParty[] = [];
  purchaseBillList: PurchaseBill[] = [];
  allBillsInDateRange: PurchaseBill[] = [];

  searchTerm: string = '';
  searchText: string = '';
  selectedPartyId: string = '';
  dateRangeForm: FormGroup;
  totalPurchaseAmount: number = 0;

  displayedColumns: string[] = [
    'srNo',
    'billNo',
    'billDate',
    'purchasePartyName',
    'itemCount',
    'grandTotal',
    'action',
  ];

  dataSource = new MatTableDataSource<PurchaseBill>([]);
  @ViewChild(MatPaginator, { static: true }) paginator!: MatPaginator;

  constructor(
    private dialog: MatDialog,
    private fb: FormBuilder,
    private firebaseCollectionService: FirebaseCollectionService,
    private pdfGeneratorService: PdfGeneratorService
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
    this.getPurchaseBills();

    this.dateRangeForm.valueChanges.subscribe((range) => {
      if (range?.start && range?.end) {
        this.getPurchaseBills();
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
      .getDocuments('CompanyList', 'PurchasePartyList')
      .then((parties) => {
        this.purchasePartyList = parties || [];
        this.filteredPartyList = [...this.purchasePartyList];
      })
      .catch((err) => console.error('Error fetching purchase parties:', err));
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

  getPurchaseBills(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'PurchaseBillList')
      .then((bills) => {
        const rawStart = this.dateRangeForm.value.start;
        const rawEnd = this.dateRangeForm.value.end;

        let filtered = (bills || []) as PurchaseBill[];
        if (rawStart && rawEnd) {
          const start = new Date(rawStart);
          start.setHours(0, 0, 0, 0);
          const end = new Date(rawEnd);
          end.setHours(23, 59, 59, 999);

          filtered = filtered.filter((item) => {
            const bDate = this.convertTimestampToDate(item.billDate);
            return bDate && bDate >= start && bDate <= end;
          });
        }

        filtered.sort((a, b) => {
          const tA = this.convertTimestampToDate(a.billDate)?.getTime() || 0;
          const tB = this.convertTimestampToDate(b.billDate)?.getTime() || 0;
          return tB - tA;
        });

        this.allBillsInDateRange = filtered;
        this.applyCombinedFilters();
      })
      .catch((error) => {
        console.error('Error fetching purchase bills:', error);
      });
  }

  filterPartyList(): void {
    const term = this.searchTerm.toLowerCase();
    this.filteredPartyList = this.purchasePartyList.filter((p) =>
      (p.partyName || '').toLowerCase().includes(term)
    );
  }

  partyChange(event: any): void {
    this.selectedPartyId = event.value || '';
    this.filteredPartyList = [...this.purchasePartyList];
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
    let list = [...this.allBillsInDateRange];
    if (this.selectedPartyId) {
      list = list.filter((b) => b.purchasePartyId === this.selectedPartyId);
    }
    this.purchaseBillList = list;
    this.dataSource = new MatTableDataSource<PurchaseBill>(
      this.purchaseBillList
    );
    this.dataSource.filterPredicate = (data: PurchaseBill, filter: string) => {
      const dataStr = `
        ${data.billNo || ''}
        ${data.purchasePartyName || ''}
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
    const rows = this.dataSource?.filteredData || this.purchaseBillList || [];
    this.totalPurchaseAmount = roundAmount(
      rows.reduce((sum, b) => sum + (Number(b.grandTotal) || 0), 0)
    );
  }

  openBillDialog(action: 'Add' | 'Edit' | 'Delete', obj: any): void {
    const dialogRef = this.dialog.open(PurchaseBillDialogComponent, {
      data: { ...obj, action },
      width: action === 'Delete' ? '420px' : '920px',
      maxWidth: '95vw',
      disableClose: action !== 'Delete',
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;

      if (result.event === 'Add') {
        this.firebaseCollectionService
          .addDocument('CompanyList', result.data, 'PurchaseBillList')
          .then(() => {
            this.getPurchaseBills();
          });
      } else if (result.event === 'Edit' && obj?.id) {
        this.firebaseCollectionService
          .updateDocument(
            'CompanyList',
            obj.id,
            result.data,
            'PurchaseBillList'
          )
          .then(() => {
            this.getPurchaseBills();
          });
      } else if (result.event === 'Delete' && obj?.id) {
        this.firebaseCollectionService
          .deleteDocument('CompanyList', obj.id, 'PurchaseBillList')
          .then(() => {
            this.getPurchaseBills();
          });
      }
    });
  }

  private getFirmDetailsForBill(bill: PurchaseBill): any {
    if (bill.firmId) {
      const matched = this.firmList.find((f) => f.id === bill.firmId);
      if (matched) return matched;
    }
    return this.firmList[0] || {};
  }

  downloadPDF(bill: PurchaseBill): void {
    const firm = this.getFirmDetailsForBill(bill);
    const showLogo = isPrimaryFirm(firm, this.firmList);
    this.pdfGeneratorService.downloadPurchaseBillPdf(bill, firm, showLogo);
  }

  printPDF(bill: PurchaseBill): void {
    const firm = this.getFirmDetailsForBill(bill);
    const showLogo = isPrimaryFirm(firm, this.firmList);
    this.pdfGeneratorService.printPurchaseBillPdf(bill, firm, showLogo);
  }
}

import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { Timestamp } from 'firebase/firestore';
import { roundAmount, formatPdfCurrency } from 'src/app/pipe/amount.pipe';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import moment from 'moment';
import { ToWords } from 'to-words';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { SIGNATURE_IMAGE_PATH, isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';
import { addDaysToDate } from 'src/app/models/payment-extension.model';

// ─── Invoice Type Selection Dialog ─────────────────────────────────────────────

@Component({
  selector: 'app-invoice-type-dialog',
  template: `
    <div class="invoice-type-dialog">
      <h2 mat-dialog-title class="dialog-title">
        <span class="title-icon-wrap">
          <i-tabler name="receipt" class="icon-22"></i-tabler>
        </span>
        Select Invoice Type
      </h2>

      <mat-dialog-content class="dialog-content">
        <!-- Chalan Summary Banner -->
        <div class="chalan-summary-banner">
          <div class="summary-row">
            <span class="summary-label">
              <i-tabler name="receipt-tax" class="icon-14 m-r-4"></i-tabler>
              GST Chalans Found
            </span>
            <span class="summary-count gst-count">{{ data.gstCount }}</span>
          </div>
          <div class="summary-divider"></div>
          <div class="summary-row">
            <span class="summary-label">
              <i-tabler name="receipt-off" class="icon-14 m-r-4"></i-tabler>
              Non-GST Chalans Found
            </span>
            <span class="summary-count nongst-count">{{ data.nonGstCount }}</span>
          </div>
        </div>

        <p class="info-text">
          This party has both <strong>GST</strong> and <strong>Non-GST</strong> chalans in the selected period.
          Please choose how to generate the invoice:
        </p>

        <!-- Invoice Type Selection -->
        <mat-radio-group [(ngModel)]="selectedType" class="type-radio-group">
          <mat-radio-button value="GST" class="type-radio-btn gst-radio" [disabled]="data?.gstCount === 0">
            <div class="radio-content">
              <div class="radio-title">
                <i-tabler name="receipt-tax" class="icon-16 m-r-6"></i-tabler>
                GST Invoice Only
              </div>
              <div class="radio-sub">Include only GST chalans ({{ data.gstCount }}). CGST &amp; SGST will be applied.</div>
            </div>
          </mat-radio-button>

          <mat-radio-button value="Without GST" class="type-radio-btn nongst-radio" [disabled]="data?.nonGstCount === 0">
            <div class="radio-content">
              <div class="radio-title">
                <i-tabler name="receipt-off" class="icon-16 m-r-6"></i-tabler>
                Without GST Invoice Only
              </div>
              <div class="radio-sub">Include only Without GST chalans ({{ data.nonGstCount }}). No tax applied.</div>
            </div>
          </mat-radio-button>

          <mat-radio-button value="All Chalans" class="type-radio-btn all-radio" [disabled]="(data?.gstCount + data?.nonGstCount) === 0">
            <div class="radio-content">
              <div class="radio-title">
                <i-tabler name="copy" class="icon-16 m-r-6"></i-tabler>
                All Chalans Invoice ({{ data.gstCount + data.nonGstCount }})
              </div>
              <div class="radio-sub">Include ALL Chalans (GST + Non-GST) in a single invoice.</div>
            </div>
          </mat-radio-button>
        </mat-radio-group>

        <!-- GST Toggle Section -->
        <div *ngIf="selectedType === 'All Chalans'" class="gst-toggle-section m-t-16">
          <label class="toggle-label f-w-600 text-dark m-b-6 d-block">GST Calculation</label>
          <mat-radio-group [(ngModel)]="gstToggle" class="toggle-radio-group">
            <mat-radio-button value="ON" class="toggle-radio-btn">GST ON</mat-radio-button>
            <mat-radio-button value="OFF" class="toggle-radio-btn">GST OFF</mat-radio-button>
          </mat-radio-group>
        </div>
      </mat-dialog-content>

      <mat-dialog-actions class="dialog-actions">
        <button mat-stroked-button [disabled]="isSubmitted" (click)="cancel()">Cancel</button>
        <button mat-flat-button color="primary" [disabled]="!selectedType || isSubmitted" (click)="confirm()">
          <i-tabler name="check" class="icon-16 m-r-6"></i-tabler>
          Confirm
        </button>
      </mat-dialog-actions>
    </div>
  `,
  styles: [`
    .invoice-type-dialog { min-width: 420px; max-width: 500px; }
    .dialog-title {
      display: flex; align-items: center; gap: 10px;
      padding: 20px 24px 16px; border-bottom: 1px solid #e2e8f0;
      margin: 0; font-size: 17px; font-weight: 700; color: #1e293b;
    }
    .title-icon-wrap { color: #0b66e4; display: flex; align-items: center; }
    .dialog-content { padding: 20px 24px !important; }
    .chalan-summary-banner {
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;
      padding: 12px 16px; margin-bottom: 16px; display: flex; align-items: center; gap: 0;
    }
    .summary-row { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .summary-label { display: flex; align-items: center; font-size: 13px; color: #475569; font-weight: 500; }
    .summary-count { font-size: 20px; font-weight: 800; }
    .gst-count { color: #059669; }
    .nongst-count { color: #64748b; }
    .summary-divider { width: 1px; height: 32px; background: #e2e8f0; margin: 0 16px; }
    .info-text { font-size: 13px; color: #64748b; margin-bottom: 16px; line-height: 1.5; }
    .type-radio-group { display: flex; flex-direction: column; gap: 10px; }
    .type-radio-btn {
      border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;
      transition: all 0.2s ease; cursor: pointer;
    }
    .type-radio-btn:hover { border-color: #0b66e4; background: #f0f7ff; }
    ::ng-deep .type-radio-btn.mat-radio-checked.gst-radio { border-color: #059669; background: #f0fdf4; }
    ::ng-deep .type-radio-btn.mat-radio-checked.nongst-radio { border-color: #64748b; background: #f8fafc; }
    ::ng-deep .type-radio-btn.mat-radio-checked.mixed-radio { border-color: #7c3aed; background: #faf5ff; }
    ::ng-deep .type-radio-btn.mat-radio-checked.all-radio { border-color: #3b82f6; background: #eff6ff; }
    ::ng-deep .type-radio-btn .mat-radio-label { width: 100%; align-items: flex-start; }
    ::ng-deep .type-radio-btn .mat-radio-label-content { flex: 1; padding-left: 12px; }
    .radio-content { display: flex; flex-direction: column; gap: 3px; }
    .radio-title { display: flex; align-items: center; font-size: 14px; font-weight: 700; color: #1e293b; }
    .radio-sub { font-size: 12px; color: #64748b; line-height: 1.4; }
    .dialog-actions { padding: 16px 24px; border-top: 1px solid #e2e8f0; gap: 10px; justify-content: flex-end; }
    .gst-toggle-section {
      background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 14px 16px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .toggle-radio-group { display: flex; gap: 20px; }
    .toggle-radio-btn { font-size: 13px; font-weight: 600; }
  `]
})
export class InvoiceTypeDialogComponent {
  selectedType: string = '';
  gstToggle: 'ON' | 'OFF' = 'OFF';
  isSubmitted: boolean = false;

  constructor(
    public dialogRef: MatDialogRef<InvoiceTypeDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: { gstCount: number; nonGstCount: number }
  ) {
    if (this.data) {
      if (this.data.gstCount > 0 && this.data.nonGstCount === 0) {
        this.selectedType = 'GST';
      } else if (this.data.nonGstCount > 0 && this.data.gstCount === 0) {
        this.selectedType = 'Without GST';
      }
    }
  }

  confirm(): void {
    if (this.isSubmitted) return;
    this.isSubmitted = true;
    if (this.selectedType === 'All Chalans') {
      this.dialogRef.close(this.gstToggle === 'ON' ? 'All Chalans GST' : 'All Chalans Non-GST');
    } else {
      this.dialogRef.close(this.selectedType);
    }
  }

  cancel(): void {
    if (this.isSubmitted) return;
    this.isSubmitted = true;
    this.dialogRef.close(null);
  }
}

// ─── Invoice Component ──────────────────────────────────────────────────────────

@Component({
  selector: 'app-invoice',
  templateUrl: './invoice.component.html',
  styleUrls: ['./invoice.component.scss']
})
export class InvoiceComponent implements OnInit {
  invoiceForm: FormGroup;
  partyList: any[] = [];
  filteredPartyList: any[] = [];
  chalanList: any[] = [];
  orderList: any[] = [];
  firmList: any[] = [];
  existingInvoiceList: any[] = [];

  searchTerm: string = '';
  showSelectedPartyData: any = null;

  // All matching chalans for the selected party + date range
  matchingChalans: any[] = [];

  // Split by type
  gstChalans: any[] = [];
  nonGstChalans: any[] = [];

  // Invoice type: 'GST' | 'Non-GST' | 'Mixed' | null
  invoiceType: string | null = null;

  // Consolidated products per type
  allProducts: any[] = [];
  gstProducts: any[] = [];
  nonGstProducts: any[] = [];

  /** Legacy: combined list used in preview table for single-type invoices */
  get consolidatedProducts(): any[] {
    if (this.invoiceType === 'Mixed') {
      // Mixed: combined for reference
      return [...this.gstProducts, ...this.nonGstProducts];
    }
    // For GST, Non-GST, or All Chalans types return the unified list
    return this.allProducts;
  }

  duplicateInvoiceNo: string = '';
  duplicateExists: boolean = false;
  isDialogOpen: boolean = false;
  isSaving: boolean = false;

  // GST section totals
  gstProductTotal: number = 0;
  cgstPercentage: number = 0;
  sgstPercentage: number = 0;
  cgstAmount: number = 0;
  sgstAmount: number = 0;
  gstGrandTotal: number = 0;

  // Non-GST section totals
  nonGstProductTotal: number = 0;

  // Combined grand total
  grandTotal: number = 0;

  // Legacy aliases for template compatibility
  get productTotal(): number {
    if (this.invoiceType === 'GST' || this.invoiceType === 'All Chalans GST') return this.gstProductTotal;
    if (this.invoiceType === 'Without GST' || this.invoiceType === 'Non-GST' || this.invoiceType === 'All Chalans Non-GST') return this.nonGstProductTotal;
    return this.gstProductTotal + this.nonGstProductTotal;
  }

  toWords = new ToWords({
    localeCode: 'en-IN',
    converterOptions: {
      currency: true,
      ignoreDecimal: false,
      ignoreZeroCurrency: false,
    },
  });

  constructor(
    private fb: FormBuilder,
    private firebaseCollectionService: FirebaseCollectionService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.buildForm();
    this.loadData();

    this.invoiceForm.get('dateFilter')?.valueChanges.subscribe((filter) => {
      this.applyQuickFilter(filter);
    });

    // Watch key fields to auto-fetch chalans
    let lastPartyId = '';
    let lastStartDate = '';
    let lastEndDate = '';
    this.invoiceForm.valueChanges.subscribe((val) => {
      if (val.party && val.startDate && val.endDate) {
        const startStr = val.startDate.toString();
        const endStr = val.endDate.toString();
        if (val.party !== lastPartyId || startStr !== lastStartDate || endStr !== lastEndDate) {
          lastPartyId = val.party;
          lastStartDate = startStr;
          lastEndDate = endStr;
          this.searchTerm = '';
          this.showSelectedPartyData = this.partyList.find((p: any) => p.id === val.party);
          this.invoiceForm.patchValue({ allowDuplicateOverride: false }, { emitEvent: false });
          this.invoiceType = null;
          this.resetCalculations();
          this.fetchAndConsolidateChalans();
        }
      } else {
        lastPartyId = '';
        lastStartDate = '';
        lastEndDate = '';
        this.resetCalculations();
      }
    });
  }


  // Refresh product lists based on GST checkbox
  refreshProductLists(): void {
    this.gstProducts = this.allProducts.filter(p => p.isGst);
    this.nonGstProducts = this.allProducts.filter(p => !p.isGst);
  }

  // Handle GST toggle
  onGstToggle(product: any): void {
    // GST toggle should only affect calculations, not product filtering
    this.refreshProductLists();
    this.runTotalsCalculations();
  }

  buildForm(): void {
    this.invoiceForm = this.fb.group({
      firmId: [''],
      party: ['', Validators.required],
      dateFilter: ['This Month'],
      startDate: [null, Validators.required],
      endDate: [null, Validators.required],
      allowDuplicateOverride: [false],
      importantNote: [''],
      poNumber: [''],
      poDate: [null]
    });
    this.applyQuickFilter('This Month');
  }

  async loadData(): Promise<void> {
    try {
      const [parties, chalans, orders, firms, invoices] = await Promise.all([
        this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList'),
        this.firebaseCollectionService.getDocuments('CompanyList', 'ChalanList'),
        this.firebaseCollectionService.getDocuments('CompanyList', 'OrderList'),
        this.firebaseCollectionService.getDocuments('CompanyList', 'FirmList'),
        this.firebaseCollectionService.getDocuments('CompanyList', 'InvoiceList')
      ]);

      this.partyList = parties || [];
      this.filteredPartyList = [...this.partyList];
      this.chalanList = chalans || [];
      this.orderList = orders || [];
      this.firmList = sortFirms(firms || []);
      this.existingInvoiceList = invoices || [];
      if (this.firmList.length > 0 && !this.invoiceForm.get('firmId')?.value) {
        this.invoiceForm.patchValue({ firmId: this.firmList[0].id }, { emitEvent: false });
      }

      console.log('--- [Debug] loadData Completed ---');
      console.log('Parties:', this.partyList.length);
      console.log('Chalans:', this.chalanList.length);
      console.log('Orders:', this.orderList.length);
      console.log('Firms:', this.firmList.length);
      console.log('Existing Invoices:', this.existingInvoiceList.length);
    } catch (err) {
      console.error('Error loading data:', err);
    }
  }

  filterPartyList(): void {
    const term = this.searchTerm.toLowerCase();
    this.filteredPartyList = this.partyList.filter((p) =>
      p.firstName.toLowerCase().includes(term)
    );
  }

  partyChange(event: any): void {
    this.resetCalculations();
    this.searchTerm = '';
    const partyId = event.value;
    this.showSelectedPartyData = this.partyList.find((p) => p.id === partyId);
    this.invoiceForm.patchValue({ allowDuplicateOverride: false }, { emitEvent: false });
    this.invoiceType = null;
  }

  applyQuickFilter(filter: string): void {
    const today = new Date();
    let start = new Date();
    let end = new Date();

    if (filter === 'Today') {
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (filter === 'This Week') {
      const diff = today.getDate() - today.getDay() + (today.getDay() === 0 ? -6 : 1);
      start = new Date(today.setDate(diff));
      start.setHours(0, 0, 0, 0);
      end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
    } else if (filter === 'This Month') {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
      end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (filter === 'Last Month') {
      start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999);
    } else {
      // Custom - let user choose manually
      return;
    }

    this.invoiceForm.patchValue({
      startDate: start,
      endDate: end
    }, { emitEvent: true });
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

  fetchAndConsolidateChalans(): void {
    if (this.isSaving) return;
    const partyId = this.invoiceForm.get('party')?.value;
    const rawStart = this.invoiceForm.get('startDate')?.value;
    const rawEnd = this.invoiceForm.get('endDate')?.value;

    if (!partyId || !rawStart || !rawEnd) {
      this.resetCalculations();
      return;
    }

    const start = new Date(rawStart);
    start.setHours(0, 0, 0, 0);

    const end = new Date(rawEnd);
    end.setHours(23, 59, 59, 999);

    // Filter all chalans for this party in the date range
    this.matchingChalans = this.chalanList.filter((chalan) => {
      if (chalan.partyId !== partyId) return false;
      const cDate = this.convertTimestampToDate(chalan.chalanDate);
      return cDate && cDate >= start && cDate <= end;
    });

    if (this.matchingChalans.length === 0) {
      this.resetCalculations();
      return;
    }

    // Sort ascending by date
    this.matchingChalans.sort((a, b) => {
      const dateA = this.convertTimestampToDate(a.chalanDate)?.getTime() || 0;
      const dateB = this.convertTimestampToDate(b.chalanDate)?.getTime() || 0;
      return dateA - dateB;
    });

    // Split into GST and Non-GST groups (supporting both boolean and string flags)
    this.gstChalans = this.matchingChalans.filter((c) => c.isGst === true || c.isGst === 'true');
    this.nonGstChalans = this.matchingChalans.filter((c) => c.isGst !== true && c.isGst !== 'true');

    console.log('--- [Debug] fetchAndConsolidateChalans ---');
    console.log('Matching Chalans Total:', this.matchingChalans.length);
    console.log('GST Chalans:', this.gstChalans.length);
    console.log('Non-GST Chalans:', this.nonGstChalans.length);

    if (this.matchingChalans.length > 0) {
      this.openInvoiceTypeDialog();
    }
  }

  openInvoiceTypeDialog(): void {
    if (this.isDialogOpen) return;
    this.isDialogOpen = true;

    const dialogRef = this.dialog.open(InvoiceTypeDialogComponent, {
      data: {
        gstCount: this.gstChalans.length,
        nonGstCount: this.nonGstChalans.length
      },
      disableClose: true,
      width: '500px'
    });

    dialogRef.afterClosed().subscribe((result: string | null) => {
      this.isDialogOpen = false;
      if (result) {
        this.applyInvoiceType(result);
      } else {
        this.resetFormAndState();
      }
    });
  }

  applyInvoiceType(type: string): void {
    this.invoiceType = type;

    // Log details required by user
    const finalSelectedChalans = type === 'GST' ? this.gstChalans : (type === 'Without GST' || type === 'Non-GST') ? this.nonGstChalans : this.matchingChalans;
    console.log('Selected Invoice Type', type);
    console.log('Matching Chalans', this.matchingChalans);
    console.log('GST Chalans', this.gstChalans);
    console.log('Without GST Chalans', this.nonGstChalans);
    console.log('Final Chalans Passed To Consolidation', finalSelectedChalans);

    // Consolidate products
    if (type === 'Mixed') {
      // Mixed mode: keep separate GST / Non-GST lists
      this.gstProducts = this.consolidateProducts(this.gstChalans);
      this.nonGstProducts = this.consolidateProducts(this.nonGstChalans);
      this.allProducts = [];
    } else if (type === 'GST') {
      this.allProducts = this.consolidateProducts(this.gstChalans);
      this.gstProducts = [];
      this.nonGstProducts = [];
    } else if (type === 'Without GST' || type === 'Non-GST') {
      this.allProducts = this.consolidateProducts(this.nonGstChalans);
      this.gstProducts = [];
      this.nonGstProducts = [];
    } else if (type === 'All Chalans GST' || type === 'All Chalans Non-GST') {
      // Load all chalans irrespective of GST toggle; default GST checkboxes based on chalan type
      this.allProducts = this.consolidateProducts(this.matchingChalans);
      if (type === 'All Chalans Non-GST') {
        this.allProducts.forEach((p) => (p.isGst = false));
      }
      this.gstProducts = [];
      this.nonGstProducts = [];
    } else {
      // Fallback: treat as single list based on matching chalans
      this.allProducts = this.consolidateProducts(this.matchingChalans);
      this.gstProducts = [];
      this.nonGstProducts = [];
    }
    // Ensure GST/Non‑GST arrays reflect current checkbox states
    this.refreshProductLists();

    // Check duplicate
    const partyId = this.invoiceForm.get('party')?.value;
    this.checkDuplicateInvoice(partyId);

    // Run totals
    this.runTotalsCalculations();
  }

  consolidateProducts(chalans: any[]): any[] {
    const products: any[] = [];
    console.log(`--- [Debug] Consolidating products for ${chalans.length} chalans ---`);
    chalans.forEach((chalan, index) => {
      console.log(`Chalan #${index + 1}: ID=${chalan.id}, ChalanNo=${chalan.chalanNo}, partyOrderId=${chalan.partyOrderId}`);
      const order = this.orderList.find((o) => o.id === chalan.partyOrderId);
      const isGst = chalan.isGst === true || chalan.isGst === 'true';
      if (order) {
        console.log(`  -> Found matching Order ID=${order.id}`);
        if (order.products) {
          console.log(`  -> Order has ${order.products.length} products`);
          order.products.forEach((p: any, pIdx: number) => {
            console.log(`    Product #${pIdx + 1}: Name="${p.productName}", Qty=${p.productQuantity}, Price=${p.productPrice}`);
            const qty = Number(p.productQuantity) || 0;
            const price = Number(p.productPrice) || 0;

            const existingProductIndex = products.findIndex(
              (prod) => prod.productName === p.productName && prod.productShockId === (p.productShockId || '') && prod.productPrice === price
            );

            if (existingProductIndex > -1) {
              products[existingProductIndex].productQuantity += qty;
              if (isGst) {
                products[existingProductIndex].isGst = true;
              }
            } else {
              products.push({
                productName: p.productName,
                productShockId: p.productShockId || '',
                hsnSac: p.hsnSac || '',
                productQuantity: qty,
                productPrice: price,
                isGst: isGst,
                // Preserve source for potential debugging
                sourceChalanId: chalan.id,
                sourceChalanNo: chalan.chalanNo
              });
            }
          });
        } else {
          console.warn(`  -> Warning: Order ID=${order.id} has no products array!`);
        }
      } else {
        console.warn(`  -> Warning: No matching Order found in orderList for partyOrderId=${chalan.partyOrderId}`);
      }
    });
    return products;
  }

  checkDuplicateInvoice(partyId: string): void {
    // Determine which chalan IDs are included based on invoice type
    let chalanIds: string[] = [];
    if (this.invoiceType === 'GST') {
      chalanIds = this.gstChalans.map((c) => c.id).sort();
    } else if (this.invoiceType === 'Without GST' || this.invoiceType === 'Non-GST') {
      chalanIds = this.nonGstChalans.map((c) => c.id).sort();
    } else {
      chalanIds = this.matchingChalans.map((c) => c.id).sort();
    }

    const duplicate = this.existingInvoiceList.find((inv) => {
      if (inv.partyId !== partyId) return false;
      const allInvIds = [...(inv.gstChalanIds || []), ...(inv.nonGstChalanIds || []), ...(inv.chalanIds || [])].sort();
      if (allInvIds.length !== chalanIds.length) return false;
      return chalanIds.every((id, idx) => id === allInvIds[idx]);
    });

    if (duplicate) {
      this.duplicateInvoiceNo = duplicate.invoiceNo;
      this.duplicateExists = true;
    } else {
      this.duplicateInvoiceNo = '';
      this.duplicateExists = false;
    }
  }

  get selectedFirm(): any {
    const firmId = this.invoiceForm?.get('firmId')?.value;
    return this.firmList.find((f) => f.id === firmId) || this.firmList[0] || null;
  }

  onFirmChange(): void {
    this.runTotalsCalculations();
  }

  runTotalsCalculations(): void {
    // GST section
    if (this.gstProducts.length > 0) {
      this.gstProductTotal = roundAmount(
        this.gstProducts.reduce((sum, p) => sum + (p.productPrice * p.productQuantity), 0)
      );
      const activeFirm = this.selectedFirm;
      if (activeFirm) {
        this.cgstPercentage = activeFirm.cgstPercentage || 0;
        this.sgstPercentage = activeFirm.sgstPercentage || 0;
        this.cgstAmount = roundAmount(this.gstProductTotal * (this.cgstPercentage / 100));
        this.sgstAmount = roundAmount(this.gstProductTotal * (this.sgstPercentage / 100));
      }
      this.gstGrandTotal = roundAmount(this.gstProductTotal + this.cgstAmount + this.sgstAmount);
    } else {
      this.gstProductTotal = 0;
      this.cgstPercentage = 0;
      this.sgstPercentage = 0;
      this.cgstAmount = 0;
      this.sgstAmount = 0;
      this.gstGrandTotal = 0;
    }

    // Non-GST section
    this.nonGstProductTotal = this.nonGstProducts.length > 0
      ? roundAmount(this.nonGstProducts.reduce((sum, p) => sum + (p.productPrice * p.productQuantity), 0))
      : 0;

    // Combined grand total
    this.grandTotal = roundAmount(this.gstGrandTotal + this.nonGstProductTotal);
  }

  resetCalculations(): void {
    this.gstProducts = [];
    this.nonGstProducts = [];
    this.matchingChalans = [];
    this.gstChalans = [];
    this.nonGstChalans = [];
    this.invoiceType = null;
    this.gstProductTotal = 0;
    this.cgstPercentage = 0;
    this.sgstPercentage = 0;
    this.cgstAmount = 0;
    this.sgstAmount = 0;
    this.gstGrandTotal = 0;
    this.nonGstProductTotal = 0;
    this.grandTotal = 0;
    this.duplicateExists = false;
    this.duplicateInvoiceNo = '';
  }

  get currentDate(): Date {
    return new Date();
  }

  get partyPaymentConditionDays(): number {
    return Math.max(0, Number(this.showSelectedPartyData?.paymentConditionDays) || 0);
  }

  get calculatedDueDate(): Date {
    return addDaysToDate(this.currentDate, this.partyPaymentConditionDays);
  }

  resetFormAndState(): void {
    this.invoiceForm.patchValue({
      party: '',
      dateFilter: 'This Month',
      allowDuplicateOverride: false,
      importantNote: '',
      poNumber: '',
      poDate: null
    }, { emitEvent: false });
    this.applyQuickFilter('This Month');
    this.resetCalculations();
  }

  isGstParty(): boolean {
    if (!this.showSelectedPartyData) return false;
    return this.showSelectedPartyData.partyGstType === 'GST Party' ||
      (!this.showSelectedPartyData.partyGstType && !!this.showSelectedPartyData.gstNumber);
  }

  async generateNextInvoiceNo(): Promise<string> {
    const invoices = await this.firebaseCollectionService.getDocuments('CompanyList', 'InvoiceList');
    if (!invoices || invoices.length === 0) {
      return 'INV-0001';
    }
    const numbers = invoices.map(inv => {
      const match = inv.invoiceNo?.match(/INV-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    });
    const maxVal = Math.max(...numbers, 0);
    return `INV-${(maxVal + 1).toString().padStart(4, '0')}`;
  }

  async saveInvoice(): Promise<void> {
    if (this.isSaving) {
      console.warn('[Saving] Save is already in progress.');
      return;
    }

    // 1. Check form validity
    if (this.invoiceForm.invalid) {
      console.warn('[Validation] Invoice form is invalid.');
      this.snackBar.open('Please fill in all required form fields.', 'Close', { duration: 4000 });
      return;
    }

    // 2. Check if invoiceType is set
    if (!this.invoiceType) {
      console.warn('[Validation] No Invoice Type specified.');
      this.snackBar.open('Please select an Invoice Type.', 'Close', { duration: 4000 });
      return;
    }

    // 3. Check for matching products based on the invoice type
    const productsToSave = this.consolidatedProducts;
    if (productsToSave.length === 0) {
      console.warn('[Validation] No products found to save.');
      this.snackBar.open('No chalans or products found for the selected invoice typp', 'Close', { duration: 4000 });
      return;
    }

    // 4. Check for duplicate override
    if (this.duplicateExists && !this.invoiceForm.get('allowDuplicateOverride')?.value) {
      console.warn('[Validation] Duplicate invoice exists and override is not checked.');
      this.snackBar.open(`Invoice ${this.duplicateInvoiceNo} already exists for this exact set of Chalans. Check override to proceed.`, 'Close', { duration: 5000 });
      return;
    }

    this.isSaving = true;
    const partyName = this.showSelectedPartyData
      ? `${this.showSelectedPartyData.firstName} ${this.showSelectedPartyData.lastName || ''}`.trim()
      : 'N/A';

    console.log('--- [Debug] Before Invoice Creation ---');
    console.log('Selected Party:', partyName);
    console.log('Start Date:', this.invoiceForm.value.startDate);
    console.log('End Date:', this.invoiceForm.value.endDate);
    console.log('Invoice Type:', this.invoiceType);
    console.log('Total Chalan Count:', this.matchingChalans.length);
    console.log('GST Chalan Count:', this.gstChalans.length);
    console.log('Without GST Chalan Count:', this.nonGstChalans.length);
    console.log('Consolidated Products Count:', this.consolidatedProducts.length);
    console.log('Form Validity:', this.invoiceForm.valid);
    console.log('Duplicate Exists:', this.duplicateExists);
    console.log('Duplicate Override Checked:', this.invoiceForm.get('allowDuplicateOverride')?.value);

    try {
      const invoiceNo = await this.generateNextInvoiceNo();
      console.log('[Saving] Generated Invoice No:', invoiceNo);

      const invoiceDate = new Date();
      const paymentConditionDays = this.partyPaymentConditionDays;
      const originalDueDate = addDaysToDate(invoiceDate, paymentConditionDays);

      const payload: any = {
        invoiceNo: invoiceNo,
        invoiceDate: invoiceDate,
        paymentConditionDays: paymentConditionDays,
        originalDueDate: originalDueDate,
        currentDueDate: originalDueDate,
        totalAdditionalDays: 0,
        paymentExtensions: [],
        paymentStatus: 'Pending',
        startDate: this.invoiceForm.value.startDate,
        endDate: this.invoiceForm.value.endDate,
        partyId: this.invoiceForm.value.party,
        partyName: partyName,
        invoiceType: this.invoiceType,

        // GST section
        gstChalanIds: this.gstChalans.map((c) => c.id),
        gstChalanNos: this.gstChalans.map((c) => c.chalanNo),
        gstProducts: this.gstProducts,
        gstProductTotal: this.gstProductTotal,
        cgstPercentage: this.cgstPercentage,
        sgstPercentage: this.sgstPercentage,
        cgstAmount: this.cgstAmount,
        sgstAmount: this.sgstAmount,
        gstGrandTotal: this.gstGrandTotal,

        // Non-GST section
        nonGstChalanIds: this.nonGstChalans.map((c) => c.id),
        nonGstChalanNos: this.nonGstChalans.map((c) => c.chalanNo),
        nonGstProducts: this.nonGstProducts,
        nonGstProductTotal: this.nonGstProductTotal,

        // Combined
        grandTotal: this.grandTotal,
        firmId: this.selectedFirm?.id || '',

        // Legacy fields for backward compatibility
        isGst: this.invoiceType === 'GST' || this.invoiceType === 'All Chalans GST',
        chalanIds: [...this.gstChalans.map((c) => c.id), ...this.nonGstChalans.map((c) => c.id)],
        chalanNos: [...this.gstChalans.map((c) => c.chalanNo), ...this.nonGstChalans.map((c) => c.chalanNo)],
        products: productsToSave,
        productTotal: this.productTotal,
        importantNote: (this.invoiceForm.get('importantNote')?.value || '').trim(),
        poNumber: (this.invoiceForm.get('poNumber')?.value || '').trim(),
        poDate: this.invoiceForm.get('poDate')?.value || null,
      };

      console.log('[Saving] Writing invoice payload to Firestore:', payload);
      await this.firebaseCollectionService.addDocument('CompanyList', payload, 'InvoiceList');
      console.log('[Saving] Firestore write successful.');

      // Reload invoices
      const invoices = await this.firebaseCollectionService.getDocuments('CompanyList', 'InvoiceList');
      this.existingInvoiceList = invoices || [];

      // Success Notification
      this.snackBar.open(`Invoice ${invoiceNo} created successfully!`, 'Close', { duration: 3000 });

      // Close all open dialogs immediately
      this.dialog.closeAll();

      // Clear form/state safely without destroying subscriptions
      const oldPartyData = this.showSelectedPartyData;
      this.invoiceForm.patchValue({
        party: '',
        dateFilter: 'This Month',
        allowDuplicateOverride: false,
        importantNote: '',
        poNumber: '',
        poDate: null
      }, { emitEvent: false });
      this.applyQuickFilter('This Month');

      this.showSelectedPartyData = oldPartyData;
      this.invoiceType = null;
      if (oldPartyData) {
        this.invoiceForm.patchValue({ party: oldPartyData.id });
      }

      // Open PDF preview
      console.log('[Saving] Launching PDF generation...');
      await this.generatePDF(payload);

      // Navigate to Invoice List
      console.log('[Saving] Navigating to Invoice List...');
      this.router.navigate(['/master/invoicelist']);

    } catch (err) {
      console.error('Error saving invoice:', err);
      this.snackBar.open('Error saving invoice. Please check the logs.', 'Close', { duration: 4000 });
    } finally {
      this.isSaving = false;
    }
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

  loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = url;
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
    });
  }

  async generatePDF(invoice: any): Promise<void> {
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

    // ── Shared header/border drawing ──────────────────────────────────────────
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

    const gstProdTotal = roundAmount((invoice.gstProducts || []).reduce((s: number, p: any) => s + ((Number(p.productPrice) || 0) * (Number(p.productQuantity) || 0)), 0));
    const cgstAmt = roundAmount(gstProdTotal * ((invoice.cgstPercentage || 0) / 100));
    const sgstAmt = roundAmount(gstProdTotal * ((invoice.sgstPercentage || 0) / 100));
    const gstGrandTotal = roundAmount(gstProdTotal + cgstAmt + sgstAmt);
    const nonGstTotal = roundAmount((invoice.nonGstProducts || []).reduce((s: number, p: any) => s + ((Number(p.productPrice) || 0) * (Number(p.productQuantity) || 0)), 0));
    const combinedGrandTotal = roundAmount(gstGrandTotal + nonGstTotal);

    let totalsBoxHeight: number;
    if (isMixed) {
      totalsBoxHeight = 32;
    } else if (invType === 'All Chalans GST') {
      totalsBoxHeight = nonGstTotal > 0 ? 26 : 18;
    } else if (isGstInvoice) {
      totalsBoxHeight = 18;
    } else {
      totalsBoxHeight = 11;
    }

    const totalsBoxY = lastTableY + 2;

    // Gracefully move to next page if unusually long product list leaves insufficient room for totals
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


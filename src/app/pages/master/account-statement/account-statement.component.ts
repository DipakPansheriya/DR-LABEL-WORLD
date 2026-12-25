import { Component, Inject, OnInit, Optional } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';
import {
  AccountStatementResult,
  PartyLedgerTransaction,
  PartyOpeningBalance,
} from 'src/app/models/ledger.model';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { LedgerService } from 'src/app/services/ledger.service';
import { PdfGeneratorService } from 'src/app/services/pdf-generator.service';

@Component({
  selector: 'app-account-statement',
  templateUrl: './account-statement.component.html',
})
export class AccountStatementComponent implements OnInit {
  filterForm!: FormGroup;
  firmList: any[] = [];
  partyList: any[] = [];
  filteredParties: any[] = [];
  partySearch = '';

  ledgerTransactions: PartyLedgerTransaction[] = [];
  historicalInvoices: any[] = [];
  openingBalances: PartyOpeningBalance[] = [];

  statement: AccountStatementResult | null = null;
  isGenerating = false;

  displayedColumns: string[] = [
    'date',
    'docOrChqNo',
    'type',
    'particulars',
    'credit',
    'debit',
    'closingBalance',
  ];

  constructor(
    private fb: FormBuilder,
    private dialog: MatDialog,
    private firebaseCollectionService: FirebaseCollectionService,
    private ledgerService: LedgerService,
    private pdfGeneratorService: PdfGeneratorService,
    private snackBar: MatSnackBar
  ) {
    const now = new Date();
    const fyStartYear =
      now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const startDate = new Date(fyStartYear, 3, 1);
    const endDate = new Date(fyStartYear + 1, 2, 31);

    this.filterForm = this.fb.group({
      firmId: [''],
      partyId: ['', Validators.required],
      startDate: [startDate, Validators.required],
      endDate: [endDate, Validators.required],
    });
  }

  ngOnInit(): void {
    this.loadData();
  }

  async loadData(): Promise<void> {
    try {
      const [firms, parties, ledger, invoices, obs] = await Promise.all([
        this.firebaseCollectionService.getDocuments('CompanyList', 'FirmList'),
        this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList'),
        this.firebaseCollectionService.getDocuments(
          'CompanyList',
          'partyLedgerTransactions'
        ),
        this.firebaseCollectionService.getDocuments('CompanyList', 'InvoiceList'),
        this.firebaseCollectionService.getDocuments(
          'CompanyList',
          'PartyOpeningBalanceList'
        ),
      ]);

      this.firmList = sortFirms(firms || []);
      if (this.firmList.length > 0 && !this.filterForm.get('firmId')?.value) {
        this.filterForm.patchValue({ firmId: this.firmList[0].id });
      }
      this.partyList = parties || [];
      this.filteredParties = [...this.partyList];
      this.ledgerTransactions = (ledger || []) as PartyLedgerTransaction[];
      this.historicalInvoices = invoices || [];
      this.openingBalances = (obs || []) as PartyOpeningBalance[];
    } catch (err) {
      console.error('Error loading account statement data:', err);
    }
  }

  filterParties(): void {
    const term = this.partySearch.toLowerCase();
    this.filteredParties = this.partyList.filter((p) =>
      `${p.firstName || ''} ${p.lastName || ''}`.toLowerCase().includes(term)
    );
  }

  get selectedFirm(): any {
    const firmId = this.filterForm.get('firmId')?.value;
    return this.firmList.find((f) => f.id === firmId) || this.firmList[0] || {};
  }

  get selectedParty(): any {
    const partyId = this.filterForm.get('partyId')?.value;
    return this.partyList.find((p) => p.id === partyId) || null;
  }

  getCurrentOpeningBalance(): PartyOpeningBalance | null {
    const firmId = this.selectedFirm?.id || '';
    const partyId = this.filterForm.get('partyId')?.value || '';
    if (!partyId) return null;
    return (
      this.openingBalances.find(
        (ob) => ob.partyId === partyId && (!firmId || ob.firmId === firmId)
      ) || null
    );
  }

  async generateStatement(): Promise<void> {
    if (this.filterForm.invalid) {
      this.filterForm.markAllAsTouched();
      this.snackBar.open(
        'Please select Party, Start Date, and End Date.',
        'Close',
        { duration: 3500 }
      );
      return;
    }

    const v = this.filterForm.value;
    const startDate = new Date(v.startDate);
    const endDate = new Date(v.endDate);

    if (startDate.getTime() > endDate.getTime()) {
      this.snackBar.open(
        'Start Date cannot be after End Date.',
        'Close',
        { duration: 4000 }
      );
      return;
    }

    this.isGenerating = true;
    try {
      await this.loadData();
      this.statement = this.ledgerService.buildAccountStatement({
        firm: this.selectedFirm,
        party: this.selectedParty,
        startDate,
        endDate,
        ledgerTransactions: this.ledgerTransactions,
        historicalInvoices: this.historicalInvoices,
        openingBalanceRecord: this.getCurrentOpeningBalance(),
      });
    } finally {
      this.isGenerating = false;
    }
  }

  openOpeningBalanceDialog(): void {
    const party = this.selectedParty;
    if (!party) {
      this.snackBar.open('Please select a Party first.', 'Close', {
        duration: 3000,
      });
      return;
    }

    const dialogRef = this.dialog.open(OpeningBalanceDialogComponent, {
      data: {
        firm: this.selectedFirm,
        party,
        existing: this.getCurrentOpeningBalance(),
      },
      width: '440px',
      maxWidth: '95vw',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe(async (res) => {
      if (!res) return;
      await this.ledgerService.saveOpeningBalance(res);
      this.snackBar.open('Opening Balance saved!', 'Close', { duration: 3000 });
      await this.generateStatement();
    });
  }

  viewPdf(): void {
    if (!this.statement) return;
    const showLogo = isPrimaryFirm(this.selectedFirm, this.firmList);
    this.pdfGeneratorService.openAccountStatementPdf(this.statement, showLogo);
  }

  downloadPdf(): void {
    if (!this.statement) return;
    const showLogo = isPrimaryFirm(this.selectedFirm, this.firmList);
    this.pdfGeneratorService.downloadAccountStatementPdf(this.statement, showLogo);
  }

  printPdf(): void {
    if (!this.statement) return;
    const showLogo = isPrimaryFirm(this.selectedFirm, this.firmList);
    this.pdfGeneratorService.printAccountStatementPdf(this.statement, showLogo);
  }

  async shareOnWhatsApp(): Promise<void> {
    if (!this.statement) return;
    const showLogo = isPrimaryFirm(this.selectedFirm, this.firmList);
    await this.pdfGeneratorService.downloadAccountStatementPdf(
      this.statement,
      showLogo
    );

    const party = this.statement.party;
    const partyName =
      `${party?.firstName || ''} ${party?.lastName || ''}`.trim();
    const rawMobile = (party?.partyMobile || '').toString().replace(/\D/g, '');
    const msg =
      `Hello ${partyName},\n\nPlease find the attached Account Statement.\n\n` +
      `Closing Balance: ${this.statement.closingBalanceFormatted}\n\n` +
      `Please check the PDF file sent along with this message.\n\nThank You.`;
    const encoded = encodeURIComponent(msg);

    let url = 'https://web.whatsapp.com/';
    if (rawMobile && rawMobile.length >= 10) {
      const phone =
        rawMobile.startsWith('91') && rawMobile.length === 12
          ? rawMobile
          : `91${rawMobile.slice(-10)}`;
      url = `https://wa.me/${phone}?text=${encoded}`;
    }

    setTimeout(() => {
      window.open(url, '_blank');
      this.snackBar.open(
        'PDF downloaded! Drag & drop it into the WhatsApp chat.',
        'OK',
        { duration: 6000, horizontalPosition: 'center', verticalPosition: 'top' }
      );
    }, 800);
  }
}

@Component({
  selector: 'app-opening-balance-dialog',
  template: `
    <h2 mat-dialog-title class="p-b-12 b-b-1">
      <strong>Opening Balance — {{ data.party?.firstName }}</strong>
    </h2>
    <mat-dialog-content class="p-t-16">
      <form [formGroup]="obForm">
        <mat-form-field appearance="outline" class="w-100 m-b-10">
          <mat-label>Opening Balance Amount (₹) *</mat-label>
          <input type="number" matInput formControlName="openingBalanceAmount" min="0" step="0.01" />
          <mat-error *ngIf="obForm.get('openingBalanceAmount')?.invalid">
            Enter a valid non-negative amount
          </mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-100 m-b-10">
          <mat-label>Balance Type *</mat-label>
          <mat-select formControlName="openingBalanceType">
            <mat-option value="DB">Debit (DB) — Receivable</mat-option>
            <mat-option value="CR">Credit (CR) — Advance / Payable</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-100">
          <mat-label>Effective Date *</mat-label>
          <input matInput [matDatepicker]="effPicker" formControlName="effectiveDate" />
          <mat-datepicker-toggle matIconSuffix [for]="effPicker"></mat-datepicker-toggle>
          <mat-datepicker #effPicker></mat-datepicker>
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="p-16">
      <button mat-stroked-button type="button" (click)="dialogRef.close()">Cancel</button>
      <button mat-flat-button color="primary" type="button" [disabled]="obForm.invalid" (click)="save()">
        Save Opening Balance
      </button>
    </mat-dialog-actions>
  `,
})
export class OpeningBalanceDialogComponent implements OnInit {
  obForm!: FormGroup;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<OpeningBalanceDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any,
    private ledgerService: LedgerService
  ) {}

  ngOnInit(): void {
    const existing: PartyOpeningBalance | null = this.data?.existing || null;
    const effDate = existing?.effectiveDate
      ? this.ledgerService.toJsDate(existing.effectiveDate) || new Date()
      : new Date(new Date().getFullYear(), 3, 1);

    this.obForm = this.fb.group({
      openingBalanceAmount: [
        existing?.openingBalanceAmount ?? 0,
        [Validators.required, Validators.min(0)],
      ],
      openingBalanceType: [
        existing?.openingBalanceType || 'DB',
        Validators.required,
      ],
      effectiveDate: [effDate, Validators.required],
    });
  }

  save(): void {
    if (this.obForm.invalid) return;
    const v = this.obForm.value;
    this.dialogRef.close({
      firmId: this.data.firm?.id || '',
      partyId: this.data.party?.id || '',
      openingBalanceAmount: Number(v.openingBalanceAmount) || 0,
      openingBalanceType: v.openingBalanceType,
      effectiveDate: v.effectiveDate,
    });
  }
}

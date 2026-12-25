import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableDataSource } from '@angular/material/table';
import { BankMaster } from 'src/app/models/ledger.model';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';

@Component({
  selector: 'app-bank-master',
  templateUrl: './bank-master.component.html',
})
export class BankMasterComponent implements OnInit {
  displayedColumns: string[] = ['srNo', 'bankName', 'status', 'action'];
  dataSource = new MatTableDataSource<BankMaster>([]);
  bankList: BankMaster[] = [];

  @ViewChild(MatPaginator, { static: true }) paginator!: MatPaginator;

  constructor(
    private dialog: MatDialog,
    private firebaseCollectionService: FirebaseCollectionService,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.loadBanks();
  }

  loadBanks(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'BankList')
      .then((banks) => {
        this.bankList = (banks || []) as BankMaster[];
        this.dataSource = new MatTableDataSource<BankMaster>(this.bankList);
        this.dataSource.paginator = this.paginator;
      })
      .catch((err) => console.error('Error fetching banks:', err));
  }

  applyFilter(value: string): void {
    this.dataSource.filter = value.trim().toLowerCase();
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  openBankDialog(action: 'Add' | 'Edit', bank?: BankMaster): void {
    const dialogRef = this.dialog.open(BankMasterDialogComponent, {
      data: { ...(bank || {}), action },
      width: '440px',
      maxWidth: '95vw',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (!res) return;
      const now = new Date();
      if (res.event === 'Add') {
        const payload: BankMaster = {
          ...res.data,
          createdAt: now,
          updatedAt: now,
        };
        this.firebaseCollectionService
          .addDocument('CompanyList', payload, 'BankList')
          .then(() => this.loadBanks());
      } else if (res.event === 'Edit' && bank?.id) {
        const payload = {
          ...res.data,
          updatedAt: now,
        };
        this.firebaseCollectionService
          .updateDocument('CompanyList', bank.id, payload, 'BankList')
          .then(() => this.loadBanks());
      }
    });
  }

  toggleStatus(bank: BankMaster): void {
    if (!bank.id) return;
    const nextState = !bank.isActive;
    this.firebaseCollectionService
      .updateDocument(
        'CompanyList',
        bank.id,
        { isActive: nextState, updatedAt: new Date() },
        'BankList'
      )
      .then(() => {
        this.snackBar.open(
          `Bank "${bank.bankName}" ${nextState ? 'activated' : 'deactivated'}.`,
          'Close',
          { duration: 3000 }
        );
        this.loadBanks();
      });
  }

  async deleteBank(bank: BankMaster): Promise<void> {
    if (!bank.id) return;
    try {
      const payments =
        (await this.firebaseCollectionService.getDocuments(
          'CompanyList',
          'PartyPaymentList'
        )) || [];
      const isReferenced = payments.some((p: any) => p.bankId === bank.id);
      if (isReferenced) {
        this.snackBar.open(
          `Cannot delete "${bank.bankName}" because it is used in existing payment records. Deactivate it instead.`,
          'Close',
          { duration: 5000 }
        );
        return;
      }

      if (confirm(`Are you sure you want to delete bank "${bank.bankName}"?`)) {
        await this.firebaseCollectionService.deleteDocument(
          'CompanyList',
          bank.id,
          'BankList'
        );
        this.loadBanks();
      }
    } catch (err) {
      console.error('Error deleting bank:', err);
    }
  }
}

@Component({
  selector: 'app-bank-master-dialog',
  template: `
    <h2 mat-dialog-title class="p-b-12 b-b-1">
      <strong>{{ action }} Bank</strong>
    </h2>
    <mat-dialog-content class="p-t-16">
      <form [formGroup]="bankForm">
        <mat-form-field appearance="outline" class="w-100 m-b-12">
          <mat-label>Bank Name *</mat-label>
          <input
            matInput
            formControlName="bankName"
            placeholder="e.g. HDFC Bank - Main A/c"
            autocomplete="off"
          />
          <mat-error *ngIf="bankForm.get('bankName')?.hasError('required')">
            Bank Name is required
          </mat-error>
        </mat-form-field>

        <mat-slide-toggle formControlName="isActive" color="primary">
          Active (available in Party Payment dropdown)
        </mat-slide-toggle>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="p-16">
      <button mat-stroked-button type="button" (click)="dialogRef.close()">
        Cancel
      </button>
      <button
        mat-flat-button
        color="primary"
        type="button"
        [disabled]="bankForm.invalid"
        (click)="save()"
      >
        {{ action === 'Add' ? 'Save Bank' : 'Update Bank' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class BankMasterDialogComponent implements OnInit {
  bankForm!: FormGroup;
  action: 'Add' | 'Edit';

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<BankMasterDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) {
    this.action = data?.action || 'Add';
  }

  ngOnInit(): void {
    this.bankForm = this.fb.group({
      bankName: [this.data?.bankName || '', Validators.required],
      isActive: [this.data?.isActive !== undefined ? this.data.isActive : true],
    });
  }

  save(): void {
    if (this.bankForm.invalid) {
      this.bankForm.markAllAsTouched();
      return;
    }
    this.dialogRef.close({
      event: this.action,
      data: {
        bankName: (this.bankForm.value.bankName || '').trim(),
        isActive: Boolean(this.bankForm.value.isActive),
      },
    });
  }
}

import { Component, Inject, OnInit, Optional } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { PurchaseParty } from 'src/app/models/purchase.model';

@Component({
  selector: 'app-purchase-party-dialog',
  templateUrl: './purchase-party-dialog.component.html',
  styleUrls: ['../purchase-party-master.component.scss'],
})
export class PurchasePartyDialogComponent implements OnInit {
  partyForm!: FormGroup;
  action: 'Add' | 'Edit' | 'Delete';
  local_data: any;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<PurchasePartyDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) {
    this.local_data = { ...data };
    this.action = this.local_data.action || 'Add';
  }

  ngOnInit(): void {
    this.buildForm();
    if (this.action === 'Edit') {
      this.partyForm.patchValue({
        partyName: this.local_data.partyName || '',
        partyAddress: this.local_data.partyAddress || '',
        partyMobile: this.local_data.partyMobile || '',
        gstNumber: this.local_data.gstNumber || '',
        contactPerson: this.local_data.contactPerson || '',
        panNo: this.local_data.panNo || '',
        email: this.local_data.email || '',
      });
    }
  }

  buildForm(): void {
    this.partyForm = this.fb.group({
      partyName: ['', [Validators.required]],
      partyAddress: ['', [Validators.required]],
      partyMobile: [
        '',
        [Validators.required, Validators.pattern('^[0-9]{10}$')],
      ],
      gstNumber: [''],
      contactPerson: [''],
      panNo: [''],
      email: ['', [Validators.email]],
    });
  }

  doAction(): void {
    if (this.action === 'Delete') {
      this.dialogRef.close({ event: 'Delete' });
      return;
    }

    if (this.partyForm.invalid) {
      this.partyForm.markAllAsTouched();
      return;
    }

    const v = this.partyForm.value;
    const now = new Date();
    const payload: PurchaseParty = {
      partyName: (v.partyName || '').trim(),
      partyAddress: (v.partyAddress || '').trim(),
      partyMobile: (v.partyMobile || '').toString().trim(),
      gstNumber: (v.gstNumber || '').trim().toUpperCase(),
      contactPerson: (v.contactPerson || '').trim(),
      panNo: (v.panNo || '').trim().toUpperCase(),
      email: (v.email || '').trim(),
      updatedAt: now,
      ...(this.action === 'Add' ? { createdAt: now } : {}),
    };

    this.dialogRef.close({ event: this.action, data: payload });
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }
}

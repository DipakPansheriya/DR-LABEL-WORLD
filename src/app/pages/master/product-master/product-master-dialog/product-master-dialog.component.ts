import { Component, Inject, OnInit, Optional } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { Timestamp } from 'firebase/firestore';

@Component({
  selector: 'app-product-master-dialog',
  templateUrl: './product-master-dialog.component.html',
  styleUrls: ['./product-master-dialog.component.scss']
})
export class ProductMasterDialogComponent {
  peoductForm: FormGroup;
  action: string;
  local_data: any;
  partyList: any = [];

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<ProductMasterDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any,
    private firebaseCollectionService: FirebaseCollectionService
  ) {
    this.local_data = { ...data };
    this.action = this.local_data.action;
  }

  ngOnInit(): void {
    this.buildForm()
    if (this.action === 'Edit') {
      this.peoductForm.controls['productName'].setValue(this.local_data.productName)
      this.peoductForm.controls['productDes'].setValue(this.local_data.productDes)
    }
  }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    return null;
  }

  buildForm() {
    this.peoductForm = this.fb.group({
      productName: ['', Validators.required],
      productDes: [''],
    })
  }


  doAction(): void {
    const payload = {
      productName: this.peoductForm.value.productName,
      productDes: this.peoductForm.value.productDes,
      finalShockCount : 0
    }
    this.dialogRef.close({ event: this.action, data: payload });
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }
}


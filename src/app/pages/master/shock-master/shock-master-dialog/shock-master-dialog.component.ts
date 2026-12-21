import { Component, Inject, Optional } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Timestamp } from 'firebase/firestore';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';

@Component({
  selector: 'app-shock-master-dialog',
  templateUrl: './shock-master-dialog.component.html',
  styleUrls: ['./shock-master-dialog.component.scss']
})
export class ShockMasterDialogComponent {
  shockForm: FormGroup;
  action: string;
  local_data: any;
  productList: any = [];
  searchByproduct: string = '';
  filteredProductList = [...this.productList];



  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<ShockMasterDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any,
    private firebaseCollectionService: FirebaseCollectionService
  ) {
    this.local_data = { ...data };
    this.action = this.local_data.action;
  }

  ngOnInit(): void {
    this.getProdutList()
    this.buildForm()
    if (this.action === 'Edit') {
      console.log('this.local_data==>' , this.local_data);
      
      this.shockForm.controls['productName'].setValue(this.local_data.productId)
      this.shockForm.controls['shockDate'].setValue(this.convertTimestampToDate(this.local_data.shockDate))
      this.shockForm.controls['totalShock'].setValue(this.local_data.totalShock)
    }
    console.log('local_data==>>', this.local_data);
    
  }

  getProdutList(){
    this.firebaseCollectionService.getDocuments('CompanyList', 'ProductList').then((party) => {
      this.productList = party
      this.filteredProductList = party
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    return null;
  }

  buildForm() {
    this.shockForm = this.fb.group({
      productName: ['', Validators.required],
      shockDate: [new Date()],
      totalShock: [0],
    })
  }


  doAction(): void {
    const payload = {
      productId: this.shockForm.value.productName ? this.shockForm.value.productName : this.local_data.productId,
      shockDate: this.shockForm.value.shockDate,
      totalShock: this.shockForm.value.totalShock ? this.shockForm.value.totalShock : this.local_data.totalShock,
    }
    this.dialogRef.close({ event: this.action, data: payload });
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }

  
    // Method to filter product list based on search input
    filterProductList() {
      if (this.searchByproduct) {
        this.filteredProductList = this.productList.filter((product:any) => 
          product.productName.toLowerCase().includes(this.searchByproduct.toLowerCase())
        );
      } else {
        this.filteredProductList = this.productList;
      }
    }
}

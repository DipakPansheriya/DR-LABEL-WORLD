import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatTableDataSource } from '@angular/material/table';
import { Timestamp } from 'firebase/firestore';
import {
  PurchaseBill,
  PurchaseBillProduct,
  PurchaseParty,
} from 'src/app/models/purchase.model';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { sortFirms } from 'src/app/constants/pdf.constants';

@Component({
  selector: 'app-purchase-bill-dialog',
  templateUrl: './purchase-bill-dialog.component.html',
  styleUrls: ['./purchase-bill-dialog.component.scss'],
})
export class PurchaseBillDialogComponent implements OnInit {
  billForm!: FormGroup;
  action: 'Add' | 'Edit' | 'Delete';
  local_data: any;

  purchasePartyList: PurchaseParty[] = [];
  filteredPartyList: PurchaseParty[] = [];
  productList: any[] = [];
  filteredProductList: any[] = [];
  firmList: any[] = [];

  selectedPartyData: PurchaseParty | null = null;
  searchPartyTerm: string = '';
  searchProductTerm: string = '';

  // Line-item entry fields
  entryProduct: any = null;
  entryHsn: string = '';
  entryQuantity: number | null = null;
  entryRate: number | null = null;
  editingProductIndex: number | null = null;

  displayedColumns: string[] = [
    'srNo',
    'productName',
    'hsnSac',
    'quantity',
    'purchaseRate',
    'amount',
    'actions',
  ];
  productsTableDataSource = new MatTableDataSource<any>([]);

  @ViewChild('quantityInput') quantityInput: any;
  @ViewChild('rateInput') rateInput: any;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<PurchaseBillDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any,
    private firebaseCollectionService: FirebaseCollectionService
  ) {
    this.local_data = { ...data };
    this.action = this.local_data.action || 'Add';
  }

  ngOnInit(): void {
    this.buildForm();

    if (this.action === 'Delete') {
      return;
    }

    this.loadReferenceData();

    if (this.action === 'Edit') {
      this.billForm.patchValue({
        firmId: this.local_data.firmId || '',
        purchasePartyId: this.local_data.purchasePartyId || '',
        billNo: this.local_data.billNo || '',
        billDate: this.convertTimestampToDate(this.local_data.billDate) || new Date(),
        remarks: this.local_data.remarks || '',
      });

      if (Array.isArray(this.local_data.products)) {
        this.local_data.products.forEach((p: PurchaseBillProduct) => {
          this.pushProductRow(p);
        });
      }
      this.updateTableDataSource();
    }
  }

  buildForm(): void {
    this.billForm = this.fb.group({
      firmId: [''],
      purchasePartyId: ['', Validators.required],
      billNo: ['', Validators.required],
      billDate: [new Date(), Validators.required],
      remarks: [''],
      products: this.fb.array([]),
    });
  }

  get productsFormArray(): FormArray {
    return this.billForm.get('products') as FormArray;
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

  loadReferenceData(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'PurchasePartyList')
      .then((parties) => {
        this.purchasePartyList = parties || [];
        this.filteredPartyList = [...this.purchasePartyList];
        const currentPartyId = this.billForm.get('purchasePartyId')?.value;
        if (currentPartyId) {
          this.selectedPartyData =
            this.purchasePartyList.find((p) => p.id === currentPartyId) || null;
        }
      })
      .catch((err) => console.error('Error fetching purchase parties:', err));

    this.firebaseCollectionService
      .getDocuments('CompanyList', 'ProductList')
      .then((products) => {
        this.productList = products || [];
        this.filteredProductList = [...this.productList];
      })
      .catch((err) => console.error('Error fetching products:', err));

    this.firebaseCollectionService
      .getDocuments('CompanyList', 'FirmList')
      .then((firms) => {
        this.firmList = sortFirms(firms || []);
        if (this.firmList.length > 0 && !this.billForm.get('firmId')?.value) {
          this.billForm.patchValue({ firmId: this.firmList[0].id });
        }
      })
      .catch((err) => console.error('Error fetching firms:', err));
  }

  filterPartyList(): void {
    const term = this.searchPartyTerm.toLowerCase();
    this.filteredPartyList = this.purchasePartyList.filter((p) =>
      (p.partyName || '').toLowerCase().includes(term)
    );
  }

  filterProductList(): void {
    const term = this.searchProductTerm.toLowerCase();
    this.filteredProductList = this.productList.filter((p) =>
      (p.productName || '').toLowerCase().includes(term)
    );
  }

  onPartyChange(event: any): void {
    const partyId = event.value;
    this.searchPartyTerm = '';
    this.filteredPartyList = [...this.purchasePartyList];
    this.selectedPartyData =
      this.purchasePartyList.find((p) => p.id === partyId) || null;
  }

  compareProducts(a: any, b: any): boolean {
    if (!a || !b) return a === b;
    if (a.id && b.id) return a.id === b.id;
    return a.productName === b.productName;
  }

  onEntryProductChange(event: any): void {
    const prod = event.value;
    this.searchProductTerm = '';
    this.filteredProductList = [...this.productList];
    if (prod) {
      this.entryHsn = prod.hsnSac || '';
      setTimeout(() => {
        if (this.quantityInput?.nativeElement) {
          this.quantityInput.nativeElement.focus();
          this.quantityInput.nativeElement.select();
        }
      }, 50);
    }
  }

  focusRateInput(): void {
    if (this.entryQuantity && this.entryQuantity > 0 && this.rateInput?.nativeElement) {
      this.rateInput.nativeElement.focus();
      this.rateInput.nativeElement.select();
    }
  }

  get currentLineAmount(): number {
    const qty = Number(this.entryQuantity) || 0;
    const rate = Number(this.entryRate) || 0;
    return roundAmount(qty * rate);
  }

  private pushProductRow(item: PurchaseBillProduct): void {
    this.productsFormArray.push(
      this.fb.group({
        productId: [item.productId || ''],
        productName: [item.productName || '', Validators.required],
        hsnSac: [item.hsnSac || ''],
        quantity: [item.quantity || 0, [Validators.required, Validators.min(0.01)]],
        purchaseRate: [item.purchaseRate || 0, [Validators.required, Validators.min(0.01)]],
        amount: [roundAmount((item.quantity || 0) * (item.purchaseRate || 0))],
      })
    );
  }

  addOrUpdateProduct(): void {
    if (!this.entryProduct || !this.entryQuantity || this.entryQuantity <= 0 || !this.entryRate || this.entryRate <= 0) {
      return;
    }

    const isObj = typeof this.entryProduct === 'object' && this.entryProduct !== null;
    const productName = isObj ? this.entryProduct.productName : String(this.entryProduct);
    const productId = isObj ? this.entryProduct.id || '' : '';
    const qty = Number(this.entryQuantity);
    const rate = Number(this.entryRate);

    const row: PurchaseBillProduct = {
      productId,
      productName,
      hsnSac: (this.entryHsn || '').trim(),
      quantity: qty,
      purchaseRate: rate,
      amount: roundAmount(qty * rate),
    };

    if (this.editingProductIndex !== null) {
      this.productsFormArray.at(this.editingProductIndex).patchValue(row);
      this.editingProductIndex = null;
    } else {
      this.pushProductRow(row);
    }

    this.entryProduct = null;
    this.entryHsn = '';
    this.entryQuantity = null;
    this.entryRate = null;
    this.updateTableDataSource();
  }

  editProductRow(index: number): void {
    const row = this.productsFormArray.at(index).value;
    const matched =
      this.productList.find(
        (p) => p.id === row.productId || p.productName === row.productName
      ) || { id: row.productId, productName: row.productName, hsnSac: row.hsnSac };

    this.entryProduct = matched;
    this.entryHsn = row.hsnSac || '';
    this.entryQuantity = row.quantity;
    this.entryRate = row.purchaseRate;
    this.editingProductIndex = index;
  }

  deleteProductRow(index: number): void {
    if (this.editingProductIndex === index) {
      this.editingProductIndex = null;
      this.entryProduct = null;
      this.entryHsn = '';
      this.entryQuantity = null;
      this.entryRate = null;
    }
    this.productsFormArray.removeAt(index);
    this.updateTableDataSource();
  }

  updateTableDataSource(): void {
    this.productsTableDataSource.data = [...(this.productsFormArray.value || [])];
  }

  get subTotal(): number {
    const total = (this.productsFormArray.value || []).reduce(
      (sum: number, item: any) =>
        sum + (Number(item.quantity) || 0) * (Number(item.purchaseRate) || 0),
      0
    );
    return roundAmount(total);
  }

  get grandTotal(): number {
    return this.subTotal;
  }

  doAction(): void {
    if (this.action === 'Delete') {
      this.dialogRef.close({ event: 'Delete' });
      return;
    }

    if (this.billForm.invalid || this.productsFormArray.length === 0) {
      this.billForm.markAllAsTouched();
      return;
    }

    const v = this.billForm.value;
    const products: PurchaseBillProduct[] = (v.products || []).map((p: any) => {
      const qty = Number(p.quantity) || 0;
      const rate = Number(p.purchaseRate) || 0;
      return {
        productId: p.productId || '',
        productName: p.productName || '',
        hsnSac: p.hsnSac || '',
        quantity: qty,
        purchaseRate: rate,
        amount: roundAmount(qty * rate),
      };
    });

    const total = roundAmount(
      products.reduce((sum, p) => sum + p.amount, 0)
    );
    const now = new Date();
    const party = this.selectedPartyData;

    const payload: PurchaseBill = {
      firmId: v.firmId || this.firmList[0]?.id || this.local_data?.firmId || '',
      purchasePartyId: v.purchasePartyId,
      purchasePartyName: party?.partyName || this.local_data?.purchasePartyName || '',
      purchasePartyAddress: party?.partyAddress || this.local_data?.purchasePartyAddress || '',
      purchasePartyMobile: party?.partyMobile || this.local_data?.purchasePartyMobile || '',
      purchasePartyGstNo: party?.gstNumber || this.local_data?.purchasePartyGstNo || '',
      billNo: (v.billNo || '').trim(),
      billDate: v.billDate,
      products,
      subTotal: total,
      grandTotal: total,
      remarks: (v.remarks || '').trim(),
      updatedAt: now,
      ...(this.action === 'Add' ? { createdAt: now } : {}),
    };

    this.dialogRef.close({ event: this.action, data: payload });
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }
}

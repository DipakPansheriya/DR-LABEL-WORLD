import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatTableDataSource } from '@angular/material/table';
import { Timestamp } from 'firebase/firestore';
import { Quotation, QuotationProduct } from 'src/app/models/quotation.model';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { GstCalculationResult, GstCalculationService } from 'src/app/services/gst-calculation.service';
import { sortFirms } from 'src/app/constants/pdf.constants';

@Component({
  selector: 'app-quotation-dialog',
  templateUrl: './quotation-dialog.component.html',
  styleUrls: ['./quotation-dialog.component.scss'],
})
export class QuotationDialogComponent implements OnInit {
  quotationForm!: FormGroup;
  action: 'Add' | 'Edit' | 'Delete';
  local_data: any;

  partyList: any[] = [];
  filteredPartyList: any[] = [];
  productList: any[] = [];
  filteredProductList: any[] = [];
  firmList: any[] = [];
  invoiceList: any[] = [];

  selectedPartyData: any = null;
  searchPartyTerm: string = '';
  searchProductTerm: string = '';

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
    'sellingRate',
    'amount',
    'actions',
  ];
  productsTableDataSource = new MatTableDataSource<any>([]);

  @ViewChild('quantityInput') quantityInput: any;
  @ViewChild('rateInput') rateInput: any;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<QuotationDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any,
    private firebaseCollectionService: FirebaseCollectionService,
    private gstCalculationService: GstCalculationService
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
      this.quotationForm.patchValue({
        firmId: this.local_data.firmId || '',
        partyId: this.local_data.partyId || '',
        quotationNo: this.local_data.quotationNo || '',
        quotationDate:
          this.convertTimestampToDate(this.local_data.quotationDate) ||
          new Date(),
        isGst: this.local_data.isGst || false,
        remarks: this.local_data.remarks || '',
        importantNote: this.local_data.importantNote || '',
      });

      if (Array.isArray(this.local_data.products)) {
        this.local_data.products.forEach((p: QuotationProduct) => {
          this.pushProductRow(p);
        });
      }
      this.updateTableDataSource();
    } else if (this.local_data.nextQuotationNo) {
      this.quotationForm.patchValue({
        quotationNo: this.local_data.nextQuotationNo,
      });
    }
  }

  buildForm(): void {
    this.quotationForm = this.fb.group({
      firmId: [''],
      partyId: ['', Validators.required],
      quotationNo: ['', Validators.required],
      quotationDate: [new Date(), Validators.required],
      isGst: [false],
      remarks: [''],
      importantNote: [''],
      products: this.fb.array([]),
    });
  }

  get productsFormArray(): FormArray {
    return this.quotationForm.get('products') as FormArray;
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
      .getDocuments('CompanyList', 'PartyList')
      .then((parties) => {
        this.partyList = parties || [];
        this.filteredPartyList = [...this.partyList];
        const currentPartyId = this.quotationForm.get('partyId')?.value;
        if (currentPartyId) {
          this.selectedPartyData =
            this.partyList.find((p) => p.id === currentPartyId) || null;
        }
      })
      .catch((err) => console.error('Error fetching parties:', err));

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
        if (this.firmList.length > 0 && !this.quotationForm.get('firmId')?.value) {
          this.quotationForm.patchValue({ firmId: this.firmList[0].id });
        }
      })
      .catch((err) => console.error('Error fetching firms:', err));

    this.firebaseCollectionService
      .getDocuments('CompanyList', 'InvoiceList')
      .then((invoices) => {
        this.invoiceList = (invoices || []).filter((inv: any) => inv?.isDeleted !== true);
        if (this.entryProduct && this.editingProductIndex === null && this.entryRate == null) {
          this.updateEntryPriceForSelectedProduct();
        }
      })
      .catch((err) => console.error('Error fetching invoices for price lookup:', err));
  }

  filterPartyList(): void {
    const term = this.searchPartyTerm.toLowerCase();
    this.filteredPartyList = this.partyList.filter((p) =>
      (p.firstName || '').toLowerCase().includes(term)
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
    this.filteredPartyList = [...this.partyList];
    this.selectedPartyData =
      this.partyList.find((p) => p.id === partyId) || null;
    if (this.selectedPartyData) {
      const defaultIsGst =
        this.selectedPartyData.partyGstType === 'GST Party' ||
        (!this.selectedPartyData.partyGstType && !!this.selectedPartyData.gstNumber);
      this.quotationForm.patchValue({ isGst: defaultIsGst });
    } else {
      this.quotationForm.patchValue({ isGst: false });
    }

    if (this.entryProduct && this.editingProductIndex === null) {
      this.updateEntryPriceForSelectedProduct();
    }
  }

  private getInvoiceSortTime(inv: any): number {
    const invDate = this.convertTimestampToDate(inv?.invoiceDate);
    if (invDate) return invDate.getTime();
    const created = this.convertTimestampToDate(inv?.createdAt);
    return created ? created.getTime() : 0;
  }

  private findLatestInvoicePriceForPartyAndProduct(
    partyId: string,
    prod: any
  ): number | null {
    const fallbackPrice =
      prod?.productPrice != null && prod.productPrice !== ''
        ? Number(prod.productPrice)
        : null;

    if (!partyId || !prod || !this.invoiceList || this.invoiceList.length === 0) {
      return fallbackPrice;
    }

    const partyInvoices = this.invoiceList
      .filter((inv: any) => inv?.partyId === partyId && inv?.isDeleted !== true)
      .sort((a: any, b: any) => {
        const diff = this.getInvoiceSortTime(b) - this.getInvoiceSortTime(a);
        if (diff !== 0) return diff;
        const numA = parseInt((a?.invoiceNo || '').match(/(\d+)/)?.[1] || '0', 10);
        const numB = parseInt((b?.invoiceNo || '').match(/(\d+)/)?.[1] || '0', 10);
        return numB - numA;
      });

    const prodId = prod?.id || '';
    const prodNameLower = (prod?.productName || '').trim().toLowerCase();

    for (const inv of partyInvoices) {
      const candidateProducts = [
        ...(Array.isArray(inv.gstProducts) ? inv.gstProducts : []),
        ...(Array.isArray(inv.nonGstProducts) ? inv.nonGstProducts : []),
        ...(Array.isArray(inv.products) ? inv.products : []),
      ];

      const matched = candidateProducts.find((p: any) => {
        const idMatch =
          Boolean(prodId) &&
          (p?.productId === prodId || p?.productShockId === prodId);
        const nameMatch =
          Boolean(prodNameLower) &&
          (p?.productName || '').trim().toLowerCase() === prodNameLower;
        return idMatch || nameMatch;
      });

      if (matched) {
        const rate = matched.productPrice ?? matched.sellingRate;
        if (rate != null && rate !== '' && !isNaN(Number(rate))) {
          return Number(rate);
        }
      }
    }

    return fallbackPrice;
  }

  updateEntryPriceForSelectedProduct(): void {
    if (!this.entryProduct) return;
    const partyId = this.quotationForm.get('partyId')?.value || '';
    const suggested = this.findLatestInvoicePriceForPartyAndProduct(
      partyId,
      this.entryProduct
    );
    this.entryRate = suggested;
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
      if (this.editingProductIndex === null) {
        this.updateEntryPriceForSelectedProduct();
      }
      setTimeout(() => {
        if (this.quantityInput?.nativeElement) {
          this.quantityInput.nativeElement.focus();
          this.quantityInput.nativeElement.select();
        }
      }, 50);
    }
  }

  focusRateInput(): void {
    if (
      this.entryQuantity &&
      this.entryQuantity > 0 &&
      this.rateInput?.nativeElement
    ) {
      this.rateInput.nativeElement.focus();
      this.rateInput.nativeElement.select();
    }
  }

  get currentLineAmount(): number {
    const qty = Number(this.entryQuantity) || 0;
    const rate = Number(this.entryRate) || 0;
    return roundAmount(qty * rate);
  }

  private pushProductRow(item: QuotationProduct): void {
    this.productsFormArray.push(
      this.fb.group({
        productId: [item.productId || ''],
        productName: [item.productName || '', Validators.required],
        hsnSac: [item.hsnSac || ''],
        quantity: [
          item.quantity || 0,
          [Validators.required, Validators.min(0.01)],
        ],
        sellingRate: [
          item.sellingRate || 0,
          [Validators.required, Validators.min(0.01)],
        ],
        amount: [roundAmount((item.quantity || 0) * (item.sellingRate || 0))],
      })
    );
  }

  addOrUpdateProduct(): void {
    if (
      !this.entryProduct ||
      !this.entryQuantity ||
      this.entryQuantity <= 0 ||
      !this.entryRate ||
      this.entryRate <= 0
    ) {
      return;
    }

    const isObj =
      typeof this.entryProduct === 'object' && this.entryProduct !== null;
    const productName = isObj
      ? this.entryProduct.productName
      : String(this.entryProduct);
    const productId = isObj ? this.entryProduct.id || '' : '';
    const qty = Number(this.entryQuantity);
    const rate = Number(this.entryRate);

    const row: QuotationProduct = {
      productId,
      productName,
      hsnSac: (this.entryHsn || '').trim(),
      quantity: qty,
      sellingRate: rate,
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
      ) || {
        id: row.productId,
        productName: row.productName,
        hsnSac: row.hsnSac,
      };

    this.entryProduct = matched;
    this.entryHsn = row.hsnSac || '';
    this.entryQuantity = row.quantity;
    this.entryRate = row.sellingRate;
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
    this.productsTableDataSource.data = [
      ...(this.productsFormArray.value || []),
    ];
  }

  get subTotal(): number {
    const total = (this.productsFormArray.value || []).reduce(
      (sum: number, item: any) =>
        sum + (Number(item.quantity) || 0) * (Number(item.sellingRate) || 0),
      0
    );
    return roundAmount(total);
  }

  get isGstEnabled(): boolean {
    return Boolean(this.quotationForm?.get('isGst')?.value);
  }

  get selectedFirm(): any {
    const fId = this.quotationForm?.get('firmId')?.value;
    return this.firmList.find((f) => f.id === fId) || this.firmList[0] || null;
  }

  get gstSummary(): GstCalculationResult {
    // Backward compatibility: when editing a historical quotation whose Party doesn't have gstTaxType yet,
    // preserve the quotation's saved GST rates if Party wasn't reconfigured.
    if (
      this.action === 'Edit' &&
      this.isGstEnabled &&
      this.selectedPartyData &&
      !this.selectedPartyData.gstTaxType &&
      this.local_data?.partyId === this.selectedPartyData.id &&
      ((this.local_data?.cgstPercentage || 0) > 0 ||
        (this.local_data?.sgstPercentage || 0) > 0 ||
        (this.local_data?.igstPercentage || 0) > 0)
    ) {
      const legacyTaxType =
        this.local_data.gstTaxType === 'IGST' || (this.local_data.igstPercentage || 0) > 0
          ? 'IGST'
          : 'CGST_SGST';
      const cgstPct = legacyTaxType === 'CGST_SGST' ? Number(this.local_data.cgstPercentage) || 0 : 0;
      const sgstPct = legacyTaxType === 'CGST_SGST' ? Number(this.local_data.sgstPercentage) || 0 : 0;
      const igstPct = legacyTaxType === 'IGST' ? Number(this.local_data.igstPercentage) || 0 : 0;
      const cgstAmt = roundAmount(this.subTotal * (cgstPct / 100));
      const sgstAmt = roundAmount(this.subTotal * (sgstPct / 100));
      const igstAmt = roundAmount(this.subTotal * (igstPct / 100));
      const totalTax = roundAmount(cgstAmt + sgstAmt + igstAmt);
      return {
        valid: true,
        errorMessage: '',
        isGst: true,
        gstTaxType: legacyTaxType,
        cgstPercentage: cgstPct,
        sgstPercentage: sgstPct,
        igstPercentage: igstPct,
        cgstAmount: cgstAmt,
        sgstAmount: sgstAmt,
        igstAmount: igstAmt,
        totalTaxAmount: totalTax,
        grandTotal: roundAmount(this.subTotal + totalTax),
      };
    }

    return this.gstCalculationService.calculateGst(
      this.subTotal,
      this.isGstEnabled,
      this.selectedPartyData,
      this.selectedFirm
    );
  }

  get cgstPercentage(): number {
    return this.gstSummary.cgstPercentage;
  }

  get sgstPercentage(): number {
    return this.gstSummary.sgstPercentage;
  }

  get igstPercentage(): number {
    return this.gstSummary.igstPercentage;
  }

  get cgstAmount(): number {
    return this.gstSummary.cgstAmount;
  }

  get sgstAmount(): number {
    return this.gstSummary.sgstAmount;
  }

  get igstAmount(): number {
    return this.gstSummary.igstAmount;
  }

  get grandTotal(): number {
    return this.gstSummary.grandTotal;
  }

  doAction(): void {
    if (this.action === 'Delete') {
      this.dialogRef.close({ event: 'Delete' });
      return;
    }

    if (
      this.quotationForm.invalid ||
      this.productsFormArray.length === 0 ||
      (this.isGstEnabled && !this.gstSummary.valid)
    ) {
      this.quotationForm.markAllAsTouched();
      return;
    }

    const v = this.quotationForm.value;
    const products: QuotationProduct[] = (v.products || []).map((p: any) => {
      const qty = Number(p.quantity) || 0;
      const rate = Number(p.sellingRate) || 0;
      return {
        productId: p.productId || '',
        productName: p.productName || '',
        hsnSac: p.hsnSac || '',
        quantity: qty,
        sellingRate: rate,
        amount: roundAmount(qty * rate),
      };
    });

    const total = roundAmount(products.reduce((sum, p) => sum + p.amount, 0));
    const now = new Date();
    const party = this.selectedPartyData;
    const partyName = party
      ? `${party.firstName || ''} ${party.lastName || ''}`.trim()
      : this.local_data?.partyName || '';

    const payload: Quotation = {
      firmId: v.firmId || this.firmList[0]?.id || this.local_data?.firmId || '',
      partyId: v.partyId,
      partyName,
      partyAddress: party?.partyAddress || this.local_data?.partyAddress || '',
      partyMobile: party?.partyMobile || this.local_data?.partyMobile || '',
      partyGstNo: party?.gstNumber || this.local_data?.partyGstNo || '',
      quotationNo: (v.quotationNo || '').trim(),
      quotationDate: v.quotationDate,
      products,
      subTotal: total,
      productTotal: total,
      isGst: this.isGstEnabled,
      gstTaxType: this.isGstEnabled ? this.gstSummary.gstTaxType : 'CGST_SGST',
      cgstPercentage: this.cgstPercentage,
      sgstPercentage: this.sgstPercentage,
      igstPercentage: this.igstPercentage,
      cgstAmount: this.cgstAmount,
      sgstAmount: this.sgstAmount,
      igstAmount: this.igstAmount,
      grandTotal: this.grandTotal,
      remarks: (v.remarks || '').trim(),
      importantNote: (v.importantNote || '').trim(),
      updatedAt: now,
      ...(this.action === 'Add' ? { createdAt: now } : {}),
    };

    this.dialogRef.close({ event: this.action, data: payload });
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }
}

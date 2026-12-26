import { Component, OnInit, ViewChild } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableDataSource } from '@angular/material/table';
import { Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { sortFirms } from 'src/app/constants/pdf.constants';
import { addDaysToDate } from 'src/app/models/payment-extension.model';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { GstCalculationResult, GstCalculationService } from 'src/app/services/gst-calculation.service';
import { InvoiceNumberService } from 'src/app/services/invoice-number.service';
import { LedgerService } from 'src/app/services/ledger.service';

@Component({
  selector: 'app-direct-invoice',
  templateUrl: './direct-invoice.component.html',
  styleUrls: ['./direct-invoice.component.scss'],
})
export class DirectInvoiceComponent implements OnInit {
  invoiceForm!: FormGroup;

  firmList: any[] = [];
  partyList: any[] = [];
  filteredPartyList: any[] = [];
  productList: any[] = [];
  filteredProductList: any[] = [];
  invoiceList: any[] = [];

  selectedPartyData: any = null;
  searchPartyTerm: string = '';
  searchProductTerm: string = '';

  entryProduct: any = null;
  entryHsn: string = '';
  entryQuantity: number | null = null;
  entryRate: number | null = null;
  editingProductIndex: number | null = null;

  isSaving = false;
  nextInvoiceNoPreview = '--';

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
    private firebaseCollectionService: FirebaseCollectionService,
    private gstCalculationService: GstCalculationService,
    private invoiceNumberService: InvoiceNumberService,
    private ledgerService: LedgerService,
    private snackBar: MatSnackBar,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.buildForm();
    this.loadReferenceData();
  }

  buildForm(): void {
    this.invoiceForm = this.fb.group({
      firmId: [''],
      partyId: ['', Validators.required],
      invoiceDate: [new Date(), Validators.required],
      isGst: [false],
      poNumber: [''],
      poDate: [null],
      importantNote: [''],
      products: this.fb.array([]),
    });
  }

  get productsFormArray(): FormArray {
    return this.invoiceForm.get('products') as FormArray;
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
        if (this.firmList.length > 0 && !this.invoiceForm.get('firmId')?.value) {
          this.invoiceForm.patchValue({ firmId: this.firmList[0].id });
        }
      })
      .catch((err) => console.error('Error fetching firms:', err));

    this.firebaseCollectionService
      .getDocuments('CompanyList', 'InvoiceList')
      .then((invoices) => {
        this.invoiceList = (invoices || []).filter(
          (inv: any) => inv?.isDeleted !== true
        );
        if (
          this.entryProduct &&
          this.editingProductIndex === null &&
          this.entryRate == null
        ) {
          this.updateEntryPriceForSelectedProduct();
        }
      })
      .catch((err) =>
        console.error('Error fetching invoices for price lookup:', err)
      );
  }

  async refreshNextInvoicePreview(): Promise<void> {
    const partyId = this.invoiceForm?.get('partyId')?.value || '';
    this.nextInvoiceNoPreview =
      await this.invoiceNumberService.previewNextInvoiceNoForParty(partyId);
  }

  onFirmChange(): void {}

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
        (!this.selectedPartyData.partyGstType &&
          !!this.selectedPartyData.gstNumber);
      this.invoiceForm.patchValue({ isGst: defaultIsGst });
    } else {
      this.invoiceForm.patchValue({ isGst: false });
    }

    if (this.entryProduct && this.editingProductIndex === null) {
      this.updateEntryPriceForSelectedProduct();
    }
    this.refreshNextInvoicePreview();
  }

  get partyGstTypeLabel(): string {
    if (!this.selectedPartyData) return '';
    const isGstParty =
      this.selectedPartyData.partyGstType === 'GST Party' ||
      (!this.selectedPartyData.partyGstType &&
        !!this.selectedPartyData.gstNumber);
    return isGstParty ? 'GST Registered Party' : 'Non-GST Party';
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

    if (
      !partyId ||
      !prod ||
      !this.invoiceList ||
      this.invoiceList.length === 0
    ) {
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
    const partyId = this.invoiceForm.get('partyId')?.value || '';
    this.entryRate = this.findLatestInvoicePriceForPartyAndProduct(
      partyId,
      this.entryProduct
    );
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

  private pushProductRow(item: any): void {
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

    const row = {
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
    return Boolean(this.invoiceForm?.get('isGst')?.value);
  }

  get selectedFirm(): any {
    const fId = this.invoiceForm?.get('firmId')?.value;
    return this.firmList.find((f) => f.id === fId) || this.firmList[0] || null;
  }

  get gstSummary(): GstCalculationResult {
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

  async saveDirectInvoice(): Promise<void> {
    if (this.isSaving) return;

    if (this.invoiceForm.invalid) {
      this.invoiceForm.markAllAsTouched();
      this.snackBar.open('Please fill in all required fields.', 'Close', {
        duration: 4000,
      });
      return;
    }

    if (this.productsFormArray.length === 0) {
      this.snackBar.open('Please add at least one product.', 'Close', {
        duration: 4000,
      });
      return;
    }

    const gst = this.gstSummary;
    if (!gst.valid) {
      this.snackBar.open(gst.errorMessage, 'Close', { duration: 5000 });
      return;
    }

    this.isSaving = true;

    try {
      const v = this.invoiceForm.value;
      const selectedFirmId = v.firmId || this.selectedFirm?.id || '';
      const isPrimary = !this.firmList.length || selectedFirmId === this.firmList[0]?.id;
      const invoiceDate: Date = v.invoiceDate
        ? new Date(v.invoiceDate)
        : new Date();
      const paymentConditionDays = Math.max(
        0,
        Number(this.selectedPartyData?.paymentConditionDays) || 0
      );
      const originalDueDate = addDaysToDate(invoiceDate, paymentConditionDays);

      const mappedProducts = (v.products || []).map((p: any) => ({
        productId: p.productId || '',
        productShockId: p.productId || '',
        productName: p.productName || '',
        hsnSac: p.hsnSac || '',
        productQuantity: Number(p.quantity) || 0,
        productPrice: Number(p.sellingRate) || 0,
      }));

      const subTotalVal = this.subTotal;
      const isGst = this.isGstEnabled;
      const invoiceType = isGst ? 'GST' : 'Without GST';
      const gstProductTotal = isGst ? subTotalVal : 0;
      const cgstAmt = gst.cgstAmount;
      const sgstAmt = gst.sgstAmount;
      const igstAmt = gst.igstAmount;
      const gstGrandTotal = isGst
        ? roundAmount(gstProductTotal + cgstAmt + sgstAmt + igstAmt)
        : 0;
      const nonGstProductTotal = isGst ? 0 : subTotalVal;
      const grandTotalVal = gst.grandTotal;

      const party = this.selectedPartyData;
      const partyName = party
        ? `${party.firstName || ''} ${party.lastName || ''}`.trim()
        : 'N/A';

      const payload: any = {
        invoiceNo: '',
        invoiceDate,
        paymentConditionDays,
        originalDueDate,
        currentDueDate: originalDueDate,
        totalAdditionalDays: 0,
        paymentExtensions: [],
        paymentStatus: 'Pending',
        startDate: invoiceDate,
        endDate: invoiceDate,
        partyId: v.partyId,
        partyName,
        invoiceType,

        gstChalanIds: [],
        gstChalanNos: [],
        gstProducts: isGst ? mappedProducts : [],
        gstProductTotal,
        gstTaxType: isGst ? gst.gstTaxType : 'CGST_SGST',
        cgstPercentage: gst.cgstPercentage,
        sgstPercentage: gst.sgstPercentage,
        igstPercentage: gst.igstPercentage,
        cgstAmount: cgstAmt,
        sgstAmount: sgstAmt,
        igstAmount: igstAmt,
        gstGrandTotal,

        nonGstChalanIds: [],
        nonGstChalanNos: [],
        nonGstProducts: isGst ? [] : mappedProducts,
        nonGstProductTotal,

        grandTotal: grandTotalVal,
        firmId: v.firmId || this.selectedFirm?.id || '',

        isGst,
        chalanIds: [],
        chalanNos: [],
        products: mappedProducts,
        productTotal: subTotalVal,
        importantNote: (v.importantNote || '').trim(),
        poNumber: (v.poNumber || '').trim(),
        poDate: v.poDate || null,
      };

      const { invoiceId, invoiceNo, payload: savedPayload } =
        await this.invoiceNumberService.createInvoiceWithPartySequence(
          v.partyId,
          (generatedNo: string) => ({
            ...payload,
            invoiceNo: generatedNo,
          })
        );
      await this.ledgerService.syncInvoiceDebitEntry(invoiceId, savedPayload);

      this.snackBar.open(
        `Invoice ${invoiceNo} created successfully!`,
        'Close',
        { duration: 4000 }
      );
      this.router.navigate(['/master/invoicelist']);
    } catch (err: any) {
      console.error('Error creating direct invoice:', err);
      this.snackBar.open(
        err?.message || 'Failed to create invoice. Please try again.',
        'Close',
        { duration: 5000 }
      );
    } finally {
      this.isSaving = false;
    }
  }

  resetForm(): void {
    this.productsFormArray.clear();
    this.updateTableDataSource();
    this.selectedPartyData = null;
    this.entryProduct = null;
    this.entryHsn = '';
    this.entryQuantity = null;
    this.entryRate = null;
    this.editingProductIndex = null;
    this.invoiceForm.patchValue({
      firmId: this.firmList[0]?.id || '',
      partyId: '',
      invoiceDate: new Date(),
      isGst: false,
      poNumber: '',
      poDate: null,
      importantNote: '',
    });
  }
}

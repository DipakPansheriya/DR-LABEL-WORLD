import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { FormArray, FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { Timestamp } from 'firebase/firestore';
import { roundAmount } from 'src/app/pipe/amount.pipe';
import { MatTableDataSource } from '@angular/material/table';
import { sortFirms } from 'src/app/constants/pdf.constants';

@Component({
  selector: 'app-order-dialog',
  templateUrl: './order-dialog.component.html',
  styleUrls: ['./order-dialog.component.scss'],
})
export class OrderDialogComponent implements OnInit {
  orderForm: FormGroup;
  action: string;
  local_data: any;
  partyList: any = [];
  productList: any = [];
  ChalanList: any = [];
  OrderList: any = [];
  showseletedPartyData: any
  searchTerm: string = '';
  searchByproduct: string = '';
  filteredPartyList = [...this.partyList];
  filteredProductList = [...this.productList];
  selectedPartyId: any
  firmList: any = [];

  // Redesigned product entry properties
  entryProduct: any = null;
  entryHsn: string = '';
  entryQuantity: number | null = null;
  entryPrice: number | null = null;
  editingProductIndex: number | null = null;
  displayedColumns: string[] = ['srNo', 'productName', 'hsnSac', 'productQuantity', 'productPrice', 'amount', 'actions'];
  productsTableDataSource = new MatTableDataSource<any>([]);

  @ViewChild('productDropdown') productDropdown: any;
  @ViewChild('quantityInput') quantityInput: any;
  @ViewChild('priceInput') priceInput: any;
  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<OrderDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any,
    private firebaseCollectionService: FirebaseCollectionService
  ) {
    this.local_data = { ...data };
    this.action = this.local_data.action;
  }

  ngOnInit(): void {
    this.buildForm()
    this.getProdutList()
    this.getChalanData()
    this.getOrderData()
    if (this.action === 'Edit') {
      this.orderForm.controls['party'].setValue(this.local_data.partyId)
      this.orderForm.controls['partyOrder'].setValue(this.local_data.partyOrder)
      this.orderForm.controls['orderDate'].setValue(this.convertTimestampToDate(this.local_data.orderDate))
      this.orderForm.controls['deliveryDate'].setValue(this.convertTimestampToDate(this.local_data.deliveryDate))
      this.orderForm.controls['orderStatus'].setValue(this.local_data.orderStatus)
      this.orderForm.controls['isGst'].setValue(this.local_data.isGst || false)
      this.orderForm.controls['importantNote'].setValue(this.local_data.importantNote || '')
      this.orderForm.controls['poNumber'].setValue(this.local_data.poNumber || '')
      this.orderForm.controls['poDate'].setValue(this.convertTimestampToDate(this.local_data.poDate))
      this.local_data.products.forEach((element: any) => {
        this.addProduct(element);
      });
    }
    this.getPartyData();
    this.getFirmData();
    this.updateTableDataSource();
  }

  filterPartyList(): void {
    const lowerCaseTerm = this.searchTerm.toLowerCase();
    this.filteredPartyList = this.partyList.filter((party: any) =>
      party.firstName.toLowerCase().includes(lowerCaseTerm)
    );
  }

  getChalanData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'ChalanList').then((chalan) => {
      this.ChalanList = chalan
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }

  getOrderData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'OrderList').then((Order) => {
      this.OrderList = Order
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }


  // Method to filter product list based on search input
  filterProductList() {
    if (this.searchByproduct) {
      this.filteredProductList = this.productList.filter((product: any) =>
        product.productName.toLowerCase().includes(this.searchByproduct.toLowerCase())
      );
    } else {
      this.filteredProductList = this.productList;
    }
  }

  productChange(event: any) {
    // Find party by selectedPartyId
    this.filteredProductList = this.productList
    const findparty = this.ChalanList.filter((id: any) => id.partyId === this.selectedPartyId);

    // Find the object with the maximum chalanNo
    const maxChalanObj = findparty.length > 0
      ? findparty.find((chalanObj: any) => chalanObj.chalanNo === Math.max(...findparty.map((chalanObj: any) => chalanObj.chalanNo)))
      : null;

    // Find the order list associated with the partyOrderId
    const findOrderListProducts = this.OrderList.find((id: any) => id.id === maxChalanObj.partyOrderId)?.products;

    // Iterate over the products and update the form controls
    findOrderListProducts?.forEach((element: any) => {
      // Iterate over the FormArray controls
      this.getProductsFormArry().controls.forEach((setElement: any) => {
        // Check if the current control matches the productShockId
        if (setElement.value.productName?.id === element.productShockId) {
          // Update the productPrice control
          if (setElement.controls['productPrice']) {
            setElement.controls['productPrice'].setValue(element.productPrice || 0);
          }
          // Pre-populate HSN/SAC from previous order if available
          if (setElement.controls['hsnSac'] && element.hsnSac) {
            setElement.controls['hsnSac'].setValue(element.hsnSac);
          }
        }
      });
    });
    this.searchByproduct = '';  // Clear search field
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

  buildForm() {
    this.orderForm = this.fb.group({
      party: ['', Validators.required],
      partyOrder: ['', [Validators.required]],
      orderDate: [new Date(), Validators.required],
      deliveryDate: [new Date(), Validators.required],
      products: this.fb.array([]),
      orderStatus: [''],
      isGst: [false],
      importantNote: [''],
      poNumber: [''],
      poDate: [null],
      firmId: ['']
    })
  }

  partyChange(data: any) {
    this.selectedPartyId = data.value;
    this.searchTerm = '';
    this.showseletedPartyData = this.partyList.find((id: any) => id.id === data.value);
    this.orderForm.controls['partyOrder'].setValue(this.showseletedPartyData?.partyKhataNo);
    // Default isGst from the party's registration type, but keep it editable
    if (this.showseletedPartyData) {
      const defaultIsGst =
        this.showseletedPartyData.partyGstType === 'GST Party' ||
        (!this.showseletedPartyData.partyGstType && !!this.showseletedPartyData.gstNumber);
      this.orderForm.controls['isGst'].setValue(defaultIsGst);
    } else {
      this.orderForm.controls['isGst'].setValue(false);
    }

    // Reload latest selling price if a product is already selected
    if (this.entryProduct) {
      this.updateEntryPriceForSelectedProduct();
    }
  }

  /** Label describing the party's registered GST status (for UI hint only) */
  get partyGstTypeLabel(): string {
    if (!this.showseletedPartyData) return '';
    const isGstParty =
      this.showseletedPartyData.partyGstType === 'GST Party' ||
      (!this.showseletedPartyData.partyGstType && !!this.showseletedPartyData.gstNumber);
    return isGstParty ? 'GST Registered Party' : 'Non-GST Party';
  }

  getProductsFormArry() {
    return this.orderForm.get('products') as FormArray
  }

  addProduct(product?: any) {
    this.getProductsFormArry().push(
      this.fb.group({
        productName: [product?.productName || '', [Validators.required]],
        hsnSac: [product?.hsnSac || '', Validators.pattern('^[0-9]*$')],
        productPrice: [product?.productPrice || '', Validators.required],
        productQuantity: [product?.productQuantity || '', Validators.required],
        productChalanNo: [product?.productChalanNo || ''],
        productShockId: [product?.productShockId || ''],
      })
    );
    this.updateTableDataSource();
  }

  removeProduct(index: any) {
    this.getProductsFormArry().removeAt(index);
    this.updateTableDataSource();
  }

  getPartyData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList').then((party) => {
      if (party && party.length > 0) {
        this.partyList = party
        this.filteredPartyList = party
        const selectedId = this.orderForm.get('party')?.value;
        if (selectedId) {
          this.showseletedPartyData = this.partyList.find((id: any) => id.id === selectedId);
        }
      }
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }

  getFirmData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'FirmList').then((firms) => {
      if (firms && firms.length > 0) {
        this.firmList = sortFirms(firms);
        if (!this.orderForm.get('firmId')?.value) {
          this.orderForm.patchValue({ firmId: this.firmList[0].id });
        }
      }
    }).catch((error) => {
      console.error('Error fetching firms:', error);
    });
  }

  getProductTotal(): number {
    const total = this.orderForm.value.products.reduce((acc: number, curr: any) => {
      const price = parseFloat(curr.productPrice) || 0;
      const qty = parseFloat(curr.productQuantity) || 0;
      return acc + (price * qty);
    }, 0);
    return roundAmount(total);
  }

  get isGstEnabled(): boolean {
    return false;
  }

  get cgstPercentage(): number {
    return 0;
  }

  get sgstPercentage(): number {
    return 0;
  }

  get cgstAmount(): number {
    return 0;
  }

  get sgstAmount(): number {
    return 0;
  }

  get grandTotal(): number {
    return this.getProductTotal();
  }

  doAction(): void {
    const products: Array<any> = []; // Initialize products as an array

    this.orderForm.value.products.forEach((element: any) => {
      const isObject = typeof element.productName === 'object' && element.productName !== null;
      products.push({
        productChalanNo: element.productChalanNo || '',
        productName: isObject ? element.productName.productName : element.productName,
        hsnSac: element.hsnSac || '',
        productPrice: element.productPrice,
        productQuantity: element.productQuantity,
        productShockId: isObject ? element.productName.id : (element.productShockId || '')
      });
    });

    const productTotal = roundAmount(this.getProductTotal());
    const isGst = this.orderForm.value.isGst || false;
    const cgstPercentage = 0;
    const sgstPercentage = 0;
    const cgstAmount = 0;
    const sgstAmount = 0;
    const grandTotal = productTotal;

    const payload = {
      partyId: this.orderForm.value.party,
      partyOrder: this.orderForm.value.partyOrder,
      orderDate: this.orderForm.value.orderDate,
      deliveryDate: this.orderForm.value.deliveryDate,
      products: products,
      orderStatus: this.orderForm.value.orderStatus ? this.orderForm.value.orderStatus : 'Pending',
      isCreated: false,
      isGst: isGst,
      productTotal: productTotal,
      cgstPercentage: cgstPercentage,
      sgstPercentage: sgstPercentage,
      cgstAmount: cgstAmount,
      sgstAmount: sgstAmount,
      grandTotal: grandTotal,
      importantNote: (this.orderForm.value.importantNote || '').trim(),
      poNumber: (this.orderForm.value.poNumber || '').trim(),
      poDate: this.orderForm.value.poDate || null,
      firmId: this.orderForm.value.firmId || this.firmList[0]?.id || ''
    }
    this.dialogRef.close({ event: this.action, data: payload });
  }


  getProdutList() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'ProductList').then((party) => {
      this.productList = party
      this.filteredProductList = party

      // Auto-map string values to product objects in Edit mode
      if (this.action === 'Edit') {
        const formArray = this.getProductsFormArry();
        formArray.controls.forEach((control: any) => {
          const currentVal = control.get('productName')?.value;
          if (typeof currentVal === 'string') {
            const matchedProduct = this.productList.find((p: any) => p.productName === currentVal);
            if (matchedProduct) {
              control.get('productName')?.setValue(matchedProduct);
            }
          }
        });
      }
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }

  updateEntryPriceForSelectedProduct() {
    if (!this.entryProduct) return;
    const prod = this.entryProduct;
    let foundPrice = prod.productPrice || null;

    if (this.selectedPartyId && this.ChalanList.length > 0) {
      // 1. Filter by selected Party
      const partyChalans = this.ChalanList.filter((c: any) => c.partyId === this.selectedPartyId);

      // 3. Sort previous Chalans by Date (Newest First)
      partyChalans.sort((a: any, b: any) => {
        const dateA = this.convertTimestampToDate(a.chalanDate)?.getTime() || 0;
        const dateB = this.convertTimestampToDate(b.chalanDate)?.getTime() || 0;
        return dateB - dateA;
      });

      // Search through sorted chalans
      for (const chalan of partyChalans) {
        const prevOrder = this.OrderList.find((o: any) => o.id === chalan.partyOrderId);
        if (prevOrder && prevOrder.products) {
          // 2. Filter by selected Product
          const matchedProd = prevOrder.products.find((p: any) => p.productShockId === prod.id || p.productName === prod.productName);
          if (matchedProd && matchedProd.productPrice != null) {
            // 4 & 5. Pick the latest matching Product Rate
            foundPrice = matchedProd.productPrice;
            break;
          }
        }
      }
    }
    this.entryPrice = foundPrice;
  }

  onEntryProductChange(event: any) {
    const prod = event.value;
    if (prod) {
      this.entryHsn = prod.hsnSac || '';

      this.updateEntryPriceForSelectedProduct();

      // Auto focus Quantity field
      setTimeout(() => {
        if (this.quantityInput && this.quantityInput.nativeElement) {
          this.quantityInput.nativeElement.focus();
          this.quantityInput.nativeElement.select();
        }
      }, 50);
    }
  }

  focusPriceOrAdd() {
    if (this.entryQuantity && this.entryQuantity > 0) {
      if (this.priceInput && this.priceInput.nativeElement) {
        this.priceInput.nativeElement.focus();
        this.priceInput.nativeElement.select();
      }
    }
  }

  addOrUpdateProduct() {
    if (!this.entryProduct || !this.entryQuantity || !this.entryPrice) {
      return;
    }

    const isObject = typeof this.entryProduct === 'object' && this.entryProduct !== null;
    const productNameStr = isObject ? this.entryProduct.productName : this.entryProduct;
    const productShockIdVal = isObject ? this.entryProduct.id : '';

    const prodObj = {
      productName: productNameStr,
      hsnSac: this.entryHsn || '',
      productQuantity: Number(this.entryQuantity),
      productPrice: Number(this.entryPrice),
      productChalanNo: '',
      productShockId: productShockIdVal
    };

    if (this.editingProductIndex !== null) {
      // Update existing item
      const formArray = this.getProductsFormArry();
      formArray.at(this.editingProductIndex).patchValue(prodObj);
      this.editingProductIndex = null;
    } else {
      // Add new item
      this.addProduct(prodObj);
    }

    // Reset entry fields
    this.entryProduct = null;
    this.entryHsn = '';
    this.entryQuantity = null;
    this.entryPrice = null;

    // Focus product select
    setTimeout(() => {
      if (this.productDropdown) {
        this.productDropdown.focus();
      }
    }, 50);

    this.updateTableDataSource();
  }

  editProductRow(index: number) {
    const group = this.getProductsFormArry().at(index).value;

    // Find the product item in productList that matches by shock ID or product name
    const matchedProduct = this.productList.find((p: any) => p.id === group.productShockId || p.productName === group.productName) || { productName: group.productName, id: group.productShockId, hsnSac: group.hsnSac };

    this.entryProduct = matchedProduct;
    this.entryHsn = group.hsnSac || '';
    this.entryQuantity = group.productQuantity;
    this.entryPrice = group.productPrice;
    this.editingProductIndex = index;

    // Focus Quantity input
    setTimeout(() => {
      if (this.quantityInput && this.quantityInput.nativeElement) {
        this.quantityInput.nativeElement.focus();
        this.quantityInput.nativeElement.select();
      }
    }, 50);
  }

  deleteProductRow(index: number) {
    this.removeProduct(index);
  }

  updateTableDataSource() {
    this.productsTableDataSource.data = this.getProductsFormArry().value || [];
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }
}
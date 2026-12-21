export interface PurchaseParty {
  id?: string;
  partyName: string;
  partyAddress: string;
  partyMobile: string;
  gstNumber?: string;
  contactPerson?: string;
  panNo?: string;
  email?: string;
  isDeleted?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface PurchaseBillProduct {
  productId: string;
  productName: string;
  hsnSac?: string;
  quantity: number;
  purchaseRate: number;
  amount: number;
}

export interface PurchaseBill {
  id?: string;
  firmId: string;
  purchasePartyId: string;
  purchasePartyName: string;
  purchasePartyAddress?: string;
  purchasePartyMobile?: string;
  purchasePartyGstNo?: string;
  billNo: string;
  billDate: any;
  products: PurchaseBillProduct[];
  subTotal: number;
  grandTotal: number;
  remarks?: string;
  isDeleted?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

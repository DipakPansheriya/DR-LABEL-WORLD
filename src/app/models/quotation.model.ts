export interface QuotationProduct {
  productId: string;
  productName: string;
  hsnSac?: string;
  quantity: number;
  sellingRate: number;
  amount: number;
}

export interface Quotation {
  id?: string;
  firmId: string;
  partyId: string;
  partyName: string;
  partyAddress?: string;
  partyMobile?: string;
  partyGstNo?: string;
  quotationNo: string;
  quotationDate: any;
  products: QuotationProduct[];
  subTotal: number;
  productTotal?: number;
  isGst?: boolean;
  gstTaxType?: 'CGST_SGST' | 'IGST';
  cgstPercentage?: number;
  sgstPercentage?: number;
  igstPercentage?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  grandTotal: number;
  remarks?: string;
  importantNote?: string;
  isDeleted?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

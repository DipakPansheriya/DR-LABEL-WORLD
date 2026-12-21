import { Component, OnInit, ViewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { Timestamp } from 'firebase/firestore';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { ProductDialogComponent } from './product-dialog/product-dialog.component';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import moment from 'moment';
import { ToWords } from 'to-words';
import { FormBuilder, FormGroup } from '@angular/forms';
import { PaymentListComponent } from '../invoice-list/payment-list/payment-list.component';
import { roundAmount, formatPdfCurrency } from 'src/app/pipe/amount.pipe';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DeliveryStickerDialogComponent } from '../delivery-sticker-dialog/delivery-sticker-dialog.component';
import { SIGNATURE_IMAGE_PATH, isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';
@Component({
  selector: 'app-chalan-list',
  templateUrl: './chalan-list.component.html',
  styleUrls: ['./chalan-list.component.scss']
})
export class ChalanListComponent implements OnInit {

  firmList: any = [];
  partyList: any = [];
  orderList: any = [];
  searchTerm: string = '';
  selectedPartyId: any = '';
  chalanTypeFilter: string = 'All';
  filteredPartyList = [...this.partyList];
  paymentReceiveData: any = [];
  toWords = new ToWords({
    localeCode: 'en-IN',
    converterOptions: {
      currency: true,
      ignoreDecimal: false,
      ignoreZeroCurrency: false,
    },
  });
  partyDetails: any
  firmDetails: any
  selectedOrderData: any
  netAmountTotalParty: number = 0
  receivedTotalParty: number = 0
  pendingBalance: number = 0

  @ViewChild(MatTable, { static: true }) table: MatTable<any> = Object.create(null);
  chalanListColumns: string[] = [
    'srNo',
    'partyName',
    'partyOrder',
    'chalanNo',
    'chalanDate',
    'type',
    'netAmount',
    'recived',
    'action',
  ];

  chalanList: any = []
  chalanListFilter: any = []
  netAmount: number = 0
  dateRangeForm: FormGroup;
  chalanListDataSource = new MatTableDataSource(this.chalanList);
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator = Object.create(null);

  constructor(
    private dialog: MatDialog,
    private firebaseCollectionService: FirebaseCollectionService,
    private fb: FormBuilder,
    private snackBar: MatSnackBar
  ) {
    // Get the current month start and end dates
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    // Initialize the form with default values
    this.dateRangeForm = this.fb.group({
      start: [firstDayOfMonth], // First day of the current month
      end: [lastDayOfMonth],   // Last day of the current month
    });
    this.getChalanData();

  }

  ngOnInit(): void {
    this.getFirmData();
    this.getPartyData();
    this.getOrderData();
    this.getPaymentReceiveList();


    this.dateRangeForm.valueChanges.subscribe((value) => {
      if (value?.start && value?.end) {
        this.getChalanData()
      }
    });
  }

  applyFilter(filterValue: string): void {
    this.chalanListDataSource.filter = filterValue.trim().toLowerCase();
    this.showTotal();
  }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    return null;
  }

  getPartyName(partyId: string): string {
    return this.partyList.find((partyObj: any) => partyObj.id === partyId)?.firstName
  }

  getOrderNo(partyOrderId: string): string {
    return this.orderList.find((orderObj: any) => orderObj.id === partyOrderId)?.partyOrder
  }

  getChalanData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'ChalanList').then((chalan) => {
      const dateRangeFormStart = new Date(this.dateRangeForm.value.start); // Convert start date
      const dateRangeFormEnd = new Date(this.dateRangeForm.value.end); // Convert end date

      // Set to start of day and end of day for proper comparison
      dateRangeFormStart.setHours(0, 0, 0, 0);
      dateRangeFormEnd.setHours(23, 59, 59, 999);

      // Filter the chalanList based on the date range
      this.chalanList = chalan.filter(item => {
        const chalanDate = this.convertTimestampToDate(item.chalanDate); // Convert Firebase timestamp to Date
        return chalanDate && chalanDate >= dateRangeFormStart && chalanDate <= dateRangeFormEnd; // Filter by date range
      });

      if (this.chalanList && this.chalanList.length > 0) {
        this.chalanListFilter = this.chalanList
        this.chalanListDataSource.filterPredicate = (data: any, filter) => {
          // Fetch relevant fields for filtering
          const srNo = (data.srNo || '').toString();
          const partyName = this.getPartyName(data.partyId);
          const partyOrder = this.getOrderNo(data.partyOrderId);
          const chalanNo = (data.chalanNo || '').toString();
          const chalanDate = this.convertTimestampToDate(data.chalanDate);
          const netAmount = (data.netAmount || '').toString();
          const received = this.getPaymentReceiveAmount(data);

          // Combine all fields into a single string for filtering
          const dataStr = `
          ${srNo}
          ${partyName}
          ${partyOrder}
          ${chalanNo}
          ${chalanDate}
          ${netAmount}
          ${received}
        `.toLowerCase();
          return dataStr.includes(filter.trim().toLowerCase());
        };
        this.applyCombinedFilters();
      } else {
        this.chalanList = [];
        this.chalanListDataSource = new MatTableDataSource(this.chalanList);
        this.showTotal();
      }

      this.chalanListDataSource.paginator = this.paginator;
    }).catch((error) => {
      console.error('Error fetching chalan:', error);
    });
  }

  ngAfterViewInit(): void {
    this.chalanListDataSource.paginator = this.paginator;
  }

  getFirmData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'FirmList').then((firms) => {
      if (firms && firms.length > 0) {
        this.firmList = sortFirms(firms);
      }
    }).catch((error) => {
      console.error('Error fetching firms:', error);
    });
  }

  getOrderData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'OrderList').then((order) => {
      if (order && order.length > 0) {
        this.orderList = order
      }
    }).catch((error) => {
      console.error('Error fetching order:', error);
    });
  }

  getPartyData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList').then((party) => {
      if (party && party.length > 0) {
        this.partyList = party
        this.filteredPartyList = party
      }
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }

  deleteChalan(action: any, obj: any) {
    obj.action = action;
    const dialogRef = this.dialog.open(ProductDialogComponent, {
      data: obj,
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.event === 'Delete') {
        this.firebaseCollectionService.deleteDocument('CompanyList', obj.id, 'ChalanList').then(() => {
          this.getChalanData();
        });
      }
    })
  }

  getProductList(action: any, obj: any) {

    obj.action = action;
    const dialogRef = this.dialog.open(ProductDialogComponent, {
      data: obj,
      width: '700px'
    });
  }
  async downloadPDF(data: any) {
    this.getPartyDetails(data.partyId)
    this.getFirmDetails(data.firmId)
    this.selectedOrderData = this.orderList.find((obj: any) => obj.id === data.partyOrderId)
    await this.generatePDF(data)
  }

  openDeliveryAddressPrint(data: any): void {
    const matchedParty = this.partyList.find((p: any) => p.id === data.partyId) || null;
    const matchedFirm = this.firmList.find((f: any) => f.id === data.firmId) || this.firmList[0] || null;

    const dialogRef = this.dialog.open(DeliveryStickerDialogComponent, {
      data: {
        partyId: data.partyId,
        party: matchedParty,
        firm: matchedFirm,
        referenceLabel: 'Chalan No',
        referenceNo: (data.chalanNo || '').toString(),
      },
      width: '560px',
      maxWidth: '95vw',
    });

    dialogRef.afterClosed().subscribe((res) => {
      if (res?.updated) {
        this.getPartyData();
      }
    });
  }

  async shareOnWhatsApp(data: any) {
    this.getPartyDetails(data.partyId);
    this.getFirmDetails(data.firmId);
    this.selectedOrderData = this.orderList.find((obj: any) => obj.id === data.partyOrderId);

    const snackRef = this.snackBar.open('Preparing PDF for WhatsApp...', '', { duration: 8000 });

    try {
      const doc = new jsPDF();
      let logoImg: HTMLImageElement | null = null;
      let sigImg: HTMLImageElement | null = null;
      if (isPrimaryFirm(this.firmDetails, this.firmList)) {
        try {
          logoImg = await this.loadImage('assets/images/logos/BestLogo.jpeg');
        } catch (e) {
          console.warn('Failed to load logo image:', e);
        }
      }
      try {
        sigImg = await this.loadImage(SIGNATURE_IMAGE_PATH);
      } catch (e) {
        console.warn('Failed to load signature image:', e);
      }

      const products = this.selectedOrderData?.products || [];
      const isGst = false;
      const cgstPct = 0;
      const sgstPct = 0;
      const grandTotalVal = this.getChalanProductTotal(data);

      const jsDate = data.chalanDate?.seconds
        ? new Date(data.chalanDate.seconds * 1000)
        : data.chalanDate || new Date();

      const partyOrderVal = this.selectedOrderData?.partyOrder || '';
      const chalanNoVal = (data.chalanNo || '').toString();
      const partyName = ((this.partyDetails?.firstName || '') + ' ' + (this.partyDetails?.lastName || '')).trim();
      const partyMobile = (this.partyDetails?.partyMobile || '').toString().replace(/\D/g, '');
      const importantNoteVal = (data.importantNote || this.selectedOrderData?.importantNote || '').trim();
      const poNumberVal = (data.poNumber || this.selectedOrderData?.poNumber || '').trim();
      const poDateVal = data.poDate || this.selectedOrderData?.poDate || null;

      // Generate color single-page PDF
      this.drawInvoicePage(doc, chalanNoVal, jsDate, partyOrderVal, products, isGst, cgstPct, sgstPct, 0, 0, grandTotalVal, true, sigImg, logoImg, importantNoteVal, poNumberVal, poDateVal);

      // Add page number
      doc.setPage(1);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(120, 120, 120);
      doc.text('Page 1 of 1', 190, 286, { align: 'right' });

      // Step 1: Auto-download the PDF
      const pdfFileName = `Chalan_${chalanNoVal}_${partyName.replace(/\s+/g, '_')}.pdf`;
      doc.save(pdfFileName);

      snackRef.dismiss();

      // Step 2: Build prefilled WhatsApp message
      const amount = grandTotalVal?.toFixed ? `\u20b9${Number(grandTotalVal).toFixed(2)}` : `\u20b9${grandTotalVal}`;
      const message =
        `Hello ${partyName},\n\nPlease find the attached Chalan.\n\n` +
        `Chalan No: ${chalanNoVal}\n` +
        `Amount: ${amount}\n\n` +
        `Please check the PDF file sent along with this message.\n\nThank You.`;

      const encoded = encodeURIComponent(message);

      // Step 3: Open WhatsApp with party number (if available)
      let whatsappUrl: string;
      if (partyMobile && partyMobile.length >= 10) {
        // Add country code 91 (India) if not already present
        const fullPhone = partyMobile.startsWith('91') && partyMobile.length === 12
          ? partyMobile
          : `91${partyMobile.slice(-10)}`;
        whatsappUrl = `https://wa.me/${fullPhone}?text=${encoded}`;
      } else {
        // No phone: open WhatsApp Web without number
        whatsappUrl = `https://web.whatsapp.com/`;
      }

      // Small delay so the PDF download starts before WhatsApp opens
      setTimeout(() => {
        window.open(whatsappUrl, '_blank');
        this.snackBar.open(
          'PDF downloaded! Drag & drop it into the WhatsApp chat.',
          'OK',
          { duration: 6000, horizontalPosition: 'center', verticalPosition: 'top' }
        );
      }, 800);

    } catch (err: any) {
      snackRef.dismiss();
      this.snackBar.open(`Error: ${err?.message || err}`, 'Close', { duration: 5000 });
    }
  }

  getPartyDetails(partyId: any) {
    this.partyDetails = this.partyList.find((id: any) => id.id === partyId)
  }

  getFirmDetails(firmId: any) {
    this.firmDetails = this.firmList.find((id: any) => id.id === firmId) || this.firmList[0];
  }

  filterPartyList(): void {
    const lowerCaseTerm = this.searchTerm.toLowerCase();
    this.filteredPartyList = this.partyList.filter((party: any) =>
      party.firstName.toLowerCase().includes(lowerCaseTerm)
    );
  }

  partyChange(data: any) {
    this.selectedPartyId = data.value;
    this.filteredPartyList = this.partyList;
    this.applyCombinedFilters();
    this.searchTerm = '';
  }

  chalanTypeChange(event: any) {
    this.chalanTypeFilter = event.value;
    this.applyCombinedFilters();
  }

  applyCombinedFilters() {
    let filteredList = [...this.chalanListFilter];

    if (this.selectedPartyId) {
      filteredList = filteredList.filter((id: any) => id.partyId === this.selectedPartyId);
    }

    if (this.chalanTypeFilter !== 'All') {
      const isGstRequired = this.chalanTypeFilter === 'GST';
      filteredList = filteredList.filter((id: any) => (id.isGst || false) === isGstRequired);
    }

    this.chalanList = filteredList;
    this.chalanListDataSource = new MatTableDataSource(this.chalanList);
    this.chalanListDataSource.paginator = this.paginator;
    this.showTotal();
  }

  loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = url;
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
    });
  }

  async generatePDF(seletedChalan: any) {
    const doc = new jsPDF();
    let logoImg: HTMLImageElement | null = null;
    let sigImg: HTMLImageElement | null = null;
    if (isPrimaryFirm(this.firmDetails, this.firmList)) {
      try {
        logoImg = await this.loadImage('assets/images/logos/BestLogo.jpeg');
      } catch (e) {
        console.warn('Failed to load logo image:', e);
      }
    }
    try {
      sigImg = await this.loadImage(SIGNATURE_IMAGE_PATH);
    } catch (e) {
      console.warn('Failed to load signature image:', e);
    }

    const products = this.selectedOrderData?.products || [];
    const isGst = false;
    const cgstPct = 0;
    const sgstPct = 0;
    const cgstAmt = 0;
    const sgstAmt = 0;
    const grandTotalVal = this.getChalanProductTotal(seletedChalan);

    const jsDate = seletedChalan.chalanDate?.seconds
      ? new Date(seletedChalan.chalanDate.seconds * 1000)
      : seletedChalan.chalanDate || new Date();

    const partyOrderVal = this.selectedOrderData?.partyOrder || '';
    const chalanNoVal = (seletedChalan.chalanNo || '').toString();
    const importantNoteVal = (seletedChalan.importantNote || this.selectedOrderData?.importantNote || '').trim();
    const poNumberVal = (seletedChalan.poNumber || this.selectedOrderData?.poNumber || '').trim();
    const poDateVal = seletedChalan.poDate || this.selectedOrderData?.poDate || null;

    const addContent = () => {
      this.drawInvoicePage(
        doc,
        chalanNoVal,
        jsDate,
        partyOrderVal,
        products,
        isGst,
        cgstPct,
        sgstPct,
        cgstAmt,
        sgstAmt,
        grandTotalVal,
        true,
        sigImg,
        logoImg,
        importantNoteVal,
        poNumberVal,
        poDateVal
      );
    };

    const addBlackWhiteContent = () => {
      this.drawInvoicePage(
        doc,
        chalanNoVal,
        jsDate,
        partyOrderVal,
        products,
        isGst,
        cgstPct,
        sgstPct,
        cgstAmt,
        sgstAmt,
        grandTotalVal,
        false,
        sigImg,
        logoImg,
        importantNoteVal,
        poNumberVal,
        poDateVal
      );
    };

    addContent();

    // Page Numbering
    const totalPages = doc.internal.pages.length - 1;
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(120, 120, 120);
      doc.text(`Page ${i} of ${totalPages}`, 190, 286, { align: 'right' });
    }

    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    window.open(url);
    const pdfFileName = `${seletedChalan.chalanNo}_${this.partyDetails?.firstName + (this.partyDetails?.lastName || '')}.pdf`;
    doc.save(pdfFileName);
  }

  drawInvoicePage(
    doc: jsPDF,
    chalanNo: string,
    chalanDate: any,
    partyOrder: string,
    products: any[],
    isGst: boolean,
    cgstPercentage: number,
    sgstPercentage: number,
    cgstAmount: number,
    sgstAmount: number,
    grandTotal: number,
    isColor: boolean,
    sigImage: any = null,
    logoImg: any = null,
    importantNote: string = '',
    poNumber: string = '',
    poDate: any = null
  ) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const themeColor: [number, number, number] = isColor ? [27, 54, 93] : [0, 0, 0];
    const textColor = [0, 0, 0];
    const borderColor = [180, 180, 180];

    const drawHeaderAndBorder = (pageNumber: number) => {
      // Draw outer page border
      doc.setDrawColor(80, 80, 80);
      doc.setLineWidth(0.5);
      doc.rect(10, 10, 190, 277);

      // Top Title Bar Y = 10 to 22 (Height 12)
      doc.setFillColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.rect(10, 10, 190, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('DELIVERY CHALAN', 105, 18, { align: 'center' });

      // Divider below title
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.setLineWidth(0.3);
      doc.line(10, 22, 200, 22);

      // MAIN COMPANY HEADER Y = 22 to 62
      const isGstDoc = isGst; // From parameters
      const headerEndY = 62;

      // Logo Left Side
      if (logoImg) {
        let imgWidth = 38; // Increased by approx 15% from 33
        let imgHeight = (logoImg.height / logoImg.width) * imgWidth;
        const maxLogoHeight = 36;
        if (imgHeight > maxLogoHeight) {
          imgHeight = maxLogoHeight;
          imgWidth = (logoImg.width / logoImg.height) * imgHeight;
        }
        // Center vertically in Y = 22 to 62 (height 40)
        const logoY = 22 + (40 - imgHeight) / 2;
        doc.addImage(logoImg, 'JPEG', 15, logoY, imgWidth, imgHeight);
      }

      // Center Company Information
      // Smart Business Management
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text(this.firmDetails.header, 105, 33, { align: 'center' });

      doc.setTextColor(80, 80, 80);
      doc.setFontSize(13);
      doc.text(this.firmDetails.subHeader, 105, 42, { align: 'center' });

      // Contact Information Row (mobile only)
      const mobStr = `Mobile: ${this.firmDetails.mobileNO}`;
      const contactRow = mobStr;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0);
      doc.text(contactRow, 105, 51, { align: 'center' });

      // Line below company header
      doc.line(10, headerEndY, 200, headerEndY);

      // INFORMATION SECTION Y = headerEndY to headerEndY + 30 (Height 30)
      const infoEndY = headerEndY + 30;

      // Vertical line separating left and right
      doc.line(110, headerEndY, 110, infoEndY);

      // Horizontal line inside right grid splitting top and bottom rows
      doc.line(110, headerEndY + 15, 200, headerEndY + 15);

      const trimmedPoNo = (poNumber || '').trim();
      let formattedPoDate = '';
      if (poDate) {
        let jsPoDate: Date | null = null;
        if (poDate instanceof Timestamp) { jsPoDate = poDate.toDate(); }
        else if (typeof poDate.toDate === 'function') { jsPoDate = poDate.toDate(); }
        else if (poDate.seconds) { jsPoDate = new Date(poDate.seconds * 1000); }
        else {
          const parsed = new Date(poDate);
          if (!isNaN(parsed.getTime())) jsPoDate = parsed;
        }
        if (jsPoDate) formattedPoDate = moment(jsPoDate).format('DD/MM/YYYY');
      }
      const hasPo = Boolean(trimmedPoNo || formattedPoDate);

      // Vertical line inside right grid splitting top row (or full height if PO details exist)
      doc.line(155, headerEndY, 155, hasPo ? infoEndY : headerEndY + 15);

      // Bottom line of the header section
      doc.line(10, infoEndY, 200, infoEndY);

      // --- LEFT SECTION: Buyer (Bill To) ---
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text('Buyer (Bill To):', 13, headerEndY + 5);

      const pName = ((this.partyDetails?.firstName || '') + ' ' + (this.partyDetails?.lastName || '')).trim();
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text((pName || '').toString(), 13, headerEndY + 11);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(60, 60, 60);
      const pAddr = this.partyDetails?.partyAddress || '';
      const pAddrLines = doc.splitTextToSize(pAddr, 92).slice(0, 2);
      pAddrLines.forEach((line: string, idx: number) => {
        doc.text(line, 13, headerEndY + 17 + idx * 5);
      });

      let pContactY = headerEndY + 17 + pAddrLines.length * 5 + 1;
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      if (this.partyDetails?.partyMobile) {
        doc.text(`Mobile: ${this.partyDetails.partyMobile}`, 13, pContactY);
      }

      // --- RIGHT SECTION: Chalan Header Grid ---

      // Top Left Grid (Chalan No)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text('Chalan No.', 113, headerEndY + 5);
      doc.setFontSize(11.5);
      doc.setTextColor(0, 0, 0);
      doc.text((chalanNo || '').toString(), 113, headerEndY + 11);

      // Top Right Grid (Chalan Date)
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text('Chalan Date', 158, headerEndY + 5);

      let jsDate: any = null;
      if (chalanDate instanceof Timestamp) { jsDate = chalanDate.toDate(); }
      else if (chalanDate) { jsDate = new Date(chalanDate); }
      else { jsDate = new Date(); }
      const formattedDate = moment(jsDate).format('DD/MM/YYYY');

      doc.setFontSize(11.5);
      doc.setTextColor(0, 0, 0);
      doc.text(formattedDate, 158, headerEndY + 11);

      // Bottom Grid (Party Khata No - left, PO details - right if present)
      doc.setFontSize(10);
      doc.setTextColor(100, 100, 100);
      doc.text('Party Khata No.', 113, headerEndY + 20);
      doc.setFontSize(11.5);
      doc.setTextColor(0, 0, 0);
      const partyKhataNo = this.partyDetails?.partyKhataNo || 'N/A';
      doc.text((partyKhataNo || 'N/A').toString(), 113, headerEndY + 26);

      if (hasPo) {
        if (trimmedPoNo && formattedPoDate) {
          doc.setFontSize(8.5);
          doc.setTextColor(100, 100, 100);
          doc.text('PO No:', 158, headerEndY + 19.5);
          doc.setTextColor(0, 0, 0);
          doc.text(trimmedPoNo.substring(0, 16), 169, headerEndY + 19.5);

          doc.setTextColor(100, 100, 100);
          doc.text('PO Date:', 158, headerEndY + 26);
          doc.setTextColor(0, 0, 0);
          doc.text(formattedPoDate, 172, headerEndY + 26);
        } else if (trimmedPoNo) {
          doc.setFontSize(10);
          doc.setTextColor(100, 100, 100);
          doc.text('PO Number', 158, headerEndY + 20);
          doc.setFontSize(11);
          doc.setTextColor(0, 0, 0);
          doc.text(trimmedPoNo.substring(0, 18), 158, headerEndY + 26);
        } else if (formattedPoDate) {
          doc.setFontSize(10);
          doc.setTextColor(100, 100, 100);
          doc.text('PO Date', 158, headerEndY + 20);
          doc.setFontSize(11);
          doc.setTextColor(0, 0, 0);
          doc.text(formattedPoDate, 158, headerEndY + 26);
        }
      }
    };

    let tableBody = [];
    const productRows = products.map((p: any, index: number) => {
      const qty = Number(p.productQuantity) || 0;
      const rate = Number(p.productPrice) || 0;
      const amt = qty * rate;
      return [
        (index + 1).toString(),
        p.productName || '',
        p.hsnSac || '-',
        qty.toString(),
        formatPdfCurrency(rate),
        formatPdfCurrency(amt)
      ];
    });

    tableBody = [...productRows];

    if (tableBody.length < 13) {
      const remaining = 13 - tableBody.length;
      for (let i = 0; i < remaining; i++) {
        tableBody.push(['', '', '', '', '', '']);
      }
    }

    const prodTotal = roundAmount(products.reduce((sum: number, p: any) => sum + ((Number(p.productPrice) || 0) * (Number(p.productQuantity) || 0)), 0));
    const cgstAmt = 0;
    const sgstAmt = 0;
    const grandTotalVal = prodTotal;

    autoTable(doc, {
      head: [['Sr', 'Description of Goods', 'HSN/SAC', 'Quantity', 'Rate', 'Amount']],
      body: tableBody,
      startY: 95,
      margin: { top: 95, bottom: 45, left: 10, right: 10 },
      styles: {
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontSize: 13,
        font: 'helvetica',
        cellPadding: 2.0,
        lineColor: [180, 180, 180],
        lineWidth: 0.3,
      },
      headStyles: {
        fillColor: themeColor,
        textColor: [255, 255, 255],
        fontSize: 9.0,
        font: 'helvetica',
        fontStyle: 'bold',
        cellPadding: 3,
        lineColor: themeColor,
        lineWidth: 0.3,
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 93, halign: 'left', fontStyle: 'bold' }, // Bold product description
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 20, halign: 'center', fontStyle: 'bold' }, // Bold quantity
        4: { cellWidth: 20, halign: 'right', fontStyle: 'bold' }, // Bold rate
        5: { cellWidth: 25, halign: 'right', fontStyle: 'bold' }, // Bold amount
      },
      didDrawPage: (data) => {
        drawHeaderAndBorder(data.pageNumber);
      }
    });

    let tableFinalY = (doc as any).lastAutoTable.finalY || 95;
    const totalsBoxHeight = 12;
    const footerHeight = 28;
    const spacing = 4;
    const totalRequiredHeight = totalsBoxHeight + spacing + footerHeight;

    if (tableFinalY + totalRequiredHeight > 280) {
      doc.addPage();
      tableFinalY = 95;
      const newPageNum = doc.internal.pages.length - 1;
      drawHeaderAndBorder(newPageNum);
    }

    // Totals Box + Amount in Words Y = tableFinalY + 2
    const totalsBoxY = tableFinalY + 2;
    let footerStartY = totalsBoxY + totalsBoxHeight + 6;

    // Left: Amount in Words Card
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.setLineWidth(0.3);
    doc.rect(10, totalsBoxY, 110, totalsBoxHeight, 'S');

    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Amount Chargeable (in words):', 13, totalsBoxY + 4);

    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(10);
    const convertedWords = this.toWords.convert(grandTotalVal);
    const wordsLines = doc.splitTextToSize(convertedWords, 104);
    wordsLines.forEach((line: string, idx: number) => {
      doc.text(line, 13, totalsBoxY + 8.5 + idx * 4.5);
    });

    // Right: Totals Grid Box
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(120, totalsBoxY, 80, totalsBoxHeight, 'S');

    let rowY = totalsBoxY + 7;
    doc.setFontSize(11.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('Grand Total:', 123, rowY);
    doc.text(formatPdfCurrency(grandTotalVal), 197, rowY, { align: 'right' });

    const trimmedNote = (importantNote || '').trim();
    const noteLines: string[] = trimmedNote ? doc.splitTextToSize(trimmedNote, 102) : [];
    const noteBoxHeight = trimmedNote ? Math.max(28, 8 + noteLines.length * 4.2 + 2) : 28;
    if (trimmedNote && footerStartY + noteBoxHeight > 280) {
      doc.addPage();
      const newPageNum = doc.internal.pages.length - 1;
      drawHeaderAndBorder(newPageNum);
      footerStartY = 95;
    }

    if (trimmedNote) {
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.rect(10, footerStartY, 108, noteBoxHeight, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(themeColor[0], themeColor[1], themeColor[2]);
      doc.text('Important Note:', 13, footerStartY + 5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(40, 40, 40);
      noteLines.forEach((line: string, idx: number) => {
        doc.text(line, 13, footerStartY + 10 + idx * 4.2);
      });
    }

    // Signature Block X = 120 to 200
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.rect(120, footerStartY, 80, 28, 'S');

    const compForName = `For ${this.firmDetails?.header || 'Company Name'}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.text(compForName.substring(0, 40), 123, footerStartY + 5.5);

    if (sigImage) {
      const maxSigW = 38;
      const maxSigH = 13;
      let drawW = maxSigW;
      let drawH = maxSigH;
      if (typeof sigImage !== 'string' && sigImage.width && sigImage.height) {
        const ratio = Math.min(maxSigW / sigImage.width, maxSigH / sigImage.height);
        drawW = sigImage.width * ratio;
        drawH = sigImage.height * ratio;
      }
      const sigX = 120 + (80 - drawW) / 2;
      const sigY = footerStartY + 7 + (maxSigH - drawH) / 2;
      doc.addImage(sigImage, 'PNG', sigX, sigY, drawW, drawH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Authorised Signatory', 144, footerStartY + 25.5);

    // Footer Text
    const footerTextY = 286;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(120, 120, 120);
    const footerText = `Thank you for your business!`;
    doc.text(footerText, 105, footerTextY, { align: 'center' });
  }

  textHexToRgb(hex: any) {
    hex = hex.replace('#', '');
    const bigint = parseInt(hex, 16);
    const tr = (bigint >> 16) & 255;
    const tg = (bigint >> 8) & 255;
    const tb = bigint & 255;

    return { tr, tg, tb };
  }

  bgHexToRgb(hex: any) {
    hex = hex.replace('#', '');
    const bigint = parseInt(hex, 16);
    const br = (bigint >> 16) & 255;
    const bg = (bigint >> 8) & 255;
    const bb = bigint & 255;

    return { br, bg, bb };
  }

  getPaymentList(action: any, obj: any) {
    obj.action = action;
    const cleanObj = { ...obj, netAmount: this.getChalanProductTotal(obj) };
    const dialogRef = this.dialog.open(PaymentListComponent, {
      data: cleanObj,
      width: action !== 'Delete' ? '700px' : ''
    });
    dialogRef.afterClosed().subscribe((result) => {
      this.getPaymentReceiveList()
    })
  }

  getPaymentReceiveList() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'PaymentReceiveList').then((payment) => {
      this.paymentReceiveData = payment;
      this.showTotal(); // Recalculate when payment data refreshes
    })
  }

  getPaymentReceiveAmount(data: any) {
    const paymentData = this.paymentReceiveData?.find((obj: any) => obj.invoiceId === data.id)?.payments;
    if (Array.isArray(paymentData) && paymentData.length > 0) {
      return paymentData.map((id: any) => id.paymentReceive).reduce((a: any, b: any) => a + b, 0);
    }
    return 0;
  }


  getFilteredData(filterValue: string = ''): any[] {
    // Ensure data source is valid and apply filter
    if (!this.chalanListDataSource) {
      this.chalanListDataSource = new MatTableDataSource(this.chalanList); // Initialize if needed
    }
    this.chalanListDataSource.filter = filterValue.trim().toLowerCase();

    // Return filtered data or empty array if undefined
    return this.chalanListDataSource.filteredData || [];
  }

  getChalanProductTotal(item: any): number {
    if (!item) return 0;
    return roundAmount(item.productTotal || (item.isGst ? (item.netAmount - (item.cgstAmount || 0) - (item.sgstAmount || 0)) : item.netAmount));
  }

  getTotal(field: 'netAmount' | 'received', filterValue: string = ''): number {
    // Get the filtered data
    const filteredData = this.getFilteredData(filterValue);

    // Use reduce with an initial value of 0
    return filteredData.reduce((total: number, item: any) => {
      if (field === 'netAmount') {
        return total + this.getChalanProductTotal(item);
      }
      if (field === 'received') {
        return total + this.getPaymentReceiveAmount(item);
      }
      return total;
    }, 0); // Initial value is 0
  }


  showTotal() {
    const list = this.chalanListDataSource?.filteredData || this.chalanList || [];
    this.netAmountTotalParty = list.reduce((sum: number, item: any) => sum + this.getChalanProductTotal(item), 0);
    this.receivedTotalParty = list.reduce((sum: number, item: any) => sum + this.getPaymentReceiveAmount(item), 0);
    this.pendingBalance = this.netAmountTotalParty - this.receivedTotalParty;
  }
}
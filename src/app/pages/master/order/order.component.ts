import { Component } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { OrderDialogComponent } from './order-dialog/order-dialog.component';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { Timestamp } from 'firebase/firestore';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SpinnerService } from 'src/app/services/spinner.service';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import moment from 'moment';
import { ToWords } from 'to-words';
import { roundAmount, formatPdfCurrency } from 'src/app/pipe/amount.pipe';
import { SIGNATURE_IMAGE_PATH, isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';

@Component({
  selector: 'app-order',
  templateUrl: './order.component.html',
  styleUrls: ['./order.component.scss']
})
export class OrderComponent {

  partyList: any = [];
  firmList: any = [];
  productList: any = [];
  netAmount: number = 0
  selectedPartyChalanNo: number = 0
  partyDetails: any
  firmDetails: any
  imageUrl: string | ArrayBuffer | null = null;
  toWords = new ToWords({
    localeCode: 'en-IN',
    converterOptions: {
      currency: true,
      ignoreDecimal: false,
      ignoreZeroCurrency: false,
    },
  });

  constructor(private dialog: MatDialog, private firebaseCollectionService: FirebaseCollectionService,
    private firestore: AngularFirestore, private snackBar: MatSnackBar,
    private spinnerService: SpinnerService
  ) { }

  ngAfterViewInit(): void {
    this.getPartyData();
    this.getFirmData();
    this.getProdutList();
  }

  async addDocument(collectionName: string, documentData: any, subCollectionName?: string): Promise<string> {
    this.spinnerService.setSpinner(true);
    const companyId: any = localStorage.getItem('uid'); // Retrieve the company ID

    try {
      let collectionRef: any = this.firestore.collection(collectionName).doc(companyId);

      if (subCollectionName) {
        collectionRef = collectionRef.collection(subCollectionName);
      }

      const payload = {
        ...documentData,
        isDeleted: false,
      };

      // Adding the document and returning the DocumentReference
      const docRef = await collectionRef.add(payload);

      const documentId = docRef.id; // Retrieve the document ID

      // Display success notification
      this.snackBar.open('Document added successfully', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });

      return documentId; // Return the document ID
    } catch (error: any) {
      console.error('Error adding document:', error); // Log error details
      this.snackBar.open(`Error adding document: ${error.message}`, 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });
      throw error; // Re-throw the error for further handling
    } finally {
      this.spinnerService.setSpinner(false);
    }
  }


  getPartyData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList').then((party) => {
      this.partyList = party
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }



  addDesign(action: string, obj: any) {
    obj.action = action;
    const dialogRef = this.dialog.open(OrderDialogComponent, {
      data: obj,
    });

    dialogRef.afterClosed().subscribe(async (result) => {
      if (!result) return;

      try {
        if (result.event === 'Add') {
          // Fetch Chalan list and calculate maxChalanNo
          const chalan = await this.firebaseCollectionService.getDocuments('CompanyList', 'ChalanList');
          const chalanData = chalan.filter((chalanObj: any) => chalanObj.partyId === result.data.partyId);

          const maxChalanNo =
            chalanData.length > 0
              ? Math.max(...chalanData.map((chalanObj: any) => Number(chalanObj.chalanNo) || 0)) + 1
              : Number(this.partyList.find((partyObj: any) => partyObj.id === result.data.partyId)?.chalanNoSeries) || 0;

          this.selectedPartyChalanNo = maxChalanNo;

          // Add document to the collection
          const docRef = await this.addDocument('CompanyList', result.data, 'OrderList');

          // Save Chalan data and refresh the order list
          await this.savechalanData(result, docRef);
        } else if (result.event === 'Edit') {
          // Update the document
          await this.firebaseCollectionService.updateDocument('CompanyList', obj.id, result.data, 'OrderList');
        } else if (result.event === 'Delete') {
          // Delete the document
          await this.firebaseCollectionService.deleteDocument('CompanyList', obj.id, 'OrderList');
        }
      } catch (error) {
        console.error('Error handling dialog result:', error);
      }
    });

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

  getProdutList() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'ProductList').then((party) => {
      this.productList = party
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }

  async savechalanData(orderdata: any, partyOrderId: any) {
    const products = orderdata.data.products;

    // Calculate the net amount by summing up the dynamically computed total amounts.
    this.netAmount = roundAmount(products.reduce(
      (sum: number, p: any) =>
        sum + (p.productPrice && p.productQuantity ? p.productPrice * p.productQuantity : 0),
      0
    ));


    const selectedFirmId = orderdata.data.firmId || this.firmList[0]?.id || '';

    const payload = {
      firmId: selectedFirmId,
      partyId: orderdata.data.partyId,
      partyOrderId: partyOrderId,
      chalanDate: orderdata.data.orderDate,
      chalanNo: this.selectedPartyChalanNo,
      netAmount: this.netAmount,
      isCreated: false,
      isGst: orderdata.data.isGst || false,
      productTotal: this.netAmount,
      cgstPercentage: 0,
      sgstPercentage: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      grandTotal: this.netAmount,
      importantNote: orderdata.data.importantNote || '',
      poNumber: orderdata.data.poNumber || '',
      poDate: orderdata.data.poDate || null
    }
    orderdata.data.products.forEach((element: any) => {
      element.productShockId
      const findProduct = this.productList.find((id: any) => id.id === element.productShockId)
      if (findProduct) {
        findProduct.finalShockCount -= Number(element.productQuantity);
        this.firebaseCollectionService.updateDocument('CompanyList', findProduct.id, findProduct, 'ProductList');
      }
    });
    this.firebaseCollectionService.addDocument('CompanyList', payload, 'ChalanList');
    this.getPartyDetails(orderdata.data.partyId)
    this.getFirmDetails(selectedFirmId)
    await this.generatePDF(orderdata)
  }

  getPartyName(partyId: string): string {
    return this.partyList.find((partyObj: any) => partyObj.id === partyId)?.firstName
  }



  getPartyDetails(partyId: any) {
    this.partyDetails = this.partyList.find((id: any) => id.id === partyId)
  }

  getFirmDetails(firmId: any) {
    this.firmDetails = this.firmList.find((id: any) => id.id === firmId)
  }

  loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = url;
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
    });
  }

  async generatePDF(orderdata: any) {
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

    const products = orderdata.data.products || [];
    const isGst = false;
    const cgstPct = 0;
    const sgstPct = 0;
    const cgstAmt = 0;
    const sgstAmt = 0;
    const grandTotalVal = this.netAmount;
    const chalanDateVal = orderdata.data.orderDate || new Date();
    const partyOrderVal = orderdata.data.partyOrder || '';
    const chalanNoVal = (this.selectedPartyChalanNo || '').toString();
    const importantNoteVal = (orderdata.data.importantNote || '').trim();
    const poNumberVal = (orderdata.data.poNumber || '').trim();
    const poDateVal = orderdata.data.poDate || null;

    const addContent = () => {
      this.drawInvoicePage(
        doc,
        chalanNoVal,
        chalanDateVal,
        partyOrderVal,
        products,
        isGst,
        cgstPct,
        sgstPct,
        cgstAmt,
        sgstAmt,
        grandTotalVal,
        true,
        sigImg || this.imageUrl,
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
        chalanDateVal,
        partyOrderVal,
        products,
        isGst,
        cgstPct,
        sgstPct,
        cgstAmt,
        sgstAmt,
        grandTotalVal,
        false,
        sigImg || this.imageUrl,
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
    const newTab = window.open(url);
    if (newTab) {
      newTab.onload = () => {
        newTab.focus();
        newTab.print();
      };
    }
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
        1: { cellWidth: 93, halign: 'left', fontStyle: 'bold' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
        5: { cellWidth: 25, halign: 'right', fontStyle: 'bold' },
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
}

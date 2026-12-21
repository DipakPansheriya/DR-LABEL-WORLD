import { Component, Inject, OnInit, Optional } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  DEFAULT_STICKER_SIZES,
  DeliveryStickerDialogData,
  StickerSizeOption,
} from 'src/app/models/delivery-sticker.model';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { partyMasterDialogComponent } from '../party-master/party-master.component';

@Component({
  selector: 'app-delivery-sticker-dialog',
  templateUrl: './delivery-sticker-dialog.component.html',
  styleUrls: ['./delivery-sticker-dialog.component.scss'],
})
export class DeliveryStickerDialogComponent implements OnInit {
  party: any = null;
  firm: any = null;
  referenceLabel: string = '';
  referenceNo: string = '';

  isLoading: boolean = false;
  errorMessage: string = '';
  addressUpdated: boolean = false;

  stickerSizes: StickerSizeOption[] = DEFAULT_STICKER_SIZES;
  selectedSize: StickerSizeOption = DEFAULT_STICKER_SIZES[0];

  constructor(
    public dialogRef: MatDialogRef<DeliveryStickerDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: DeliveryStickerDialogData,
    private firebaseCollectionService: FirebaseCollectionService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar
  ) {
    this.party = data?.party ? { ...data.party } : null;
    this.firm = data?.firm || null;
    this.referenceLabel = data?.referenceLabel || '';
    this.referenceNo = data?.referenceNo || '';
  }

  ngOnInit(): void {
    // Always fetch latest party document when partyId is provided so newly saved addresses appear
    if (this.data?.partyId) {
      this.fetchLatestParty(this.data.partyId);
    } else if (!this.party) {
      this.errorMessage = 'Associated party details could not be found.';
    }
  }

  async fetchLatestParty(partyId: string): Promise<void> {
    this.isLoading = true;
    this.errorMessage = '';
    try {
      const latest = await this.firebaseCollectionService.getDocumentById(
        'CompanyList',
        partyId,
        'PartyList'
      );
      if (latest) {
        this.party = latest;
      } else if (!this.party) {
        this.errorMessage = 'Party record not found or has been deleted.';
      }
    } catch (err) {
      console.error('Error loading party for sticker:', err);
      if (!this.party) {
        this.errorMessage = 'Failed to load party delivery address.';
      }
    } finally {
      this.isLoading = false;
    }
  }

  get receiverName(): string {
    if (!this.party) return '';
    return `${this.party.firstName || ''} ${this.party.lastName || ''}`.trim();
  }

  get deliveryAddress(): string {
    return (this.party?.deliveryAddress || '').trim();
  }

  get hasDeliveryAddress(): boolean {
    return this.deliveryAddress.length > 0;
  }

  get contactNumber(): string {
    return (this.party?.partyMobile || '').toString().trim();
  }

  get companyName(): string {
    return (this.firm?.header || '').toString().trim();
  }

  get companyMobile(): string {
    return (this.firm?.mobileNO || '').toString().trim();
  }

  openUpdatePartyAddress(): void {
    if (!this.party) return;

    const editDialogRef = this.dialog.open(partyMasterDialogComponent, {
      data: { ...this.party, action: 'Edit' },
    });

    editDialogRef.afterClosed().subscribe(async (result) => {
      if (result?.event === 'Edit' && this.party?.id) {
        try {
          await this.firebaseCollectionService.updateDocument(
            'CompanyList',
            this.party.id,
            result.data,
            'PartyList'
          );
          this.party = { ...this.party, ...result.data };
          this.addressUpdated = true;
        } catch (err) {
          console.error('Error updating party delivery address:', err);
        }
      }
    });
  }

  private escapeHtml(value: string): string {
    return (value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  printSticker(): void {
    if (!this.hasDeliveryAddress) return;

    const widthMm = this.selectedSize.widthMm;
    const heightMm = this.selectedSize.heightMm;

    const refHtml =
      this.referenceNo && this.referenceLabel
        ? `<div class="ref-badge">${this.escapeHtml(this.referenceLabel)}: ${this.escapeHtml(this.referenceNo)}</div>`
        : '';

    const phoneHtml = this.contactNumber
      ? `<div class="receiver-phone"><strong>Contact:</strong> ${this.escapeHtml(this.contactNumber)}</div>`
      : '';

    const senderHtml = this.companyName
      ? `
        <div class="sender-section">
          <div class="section-tag">FROM</div>
          <div class="sender-name">${this.escapeHtml(this.companyName)}</div>
          ${this.companyMobile ? `<div class="sender-phone">Ph: ${this.escapeHtml(this.companyMobile)}</div>` : ''}
        </div>
      `
      : '';

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Delivery Address Sticker</title>
          <style>
            @page {
              size: ${widthMm}mm ${heightMm}mm;
              margin: 0;
            }
            * {
              box-sizing: border-box;
            }
            html, body {
              margin: 0;
              padding: 0;
              width: 100%;
              height: 100%;
              font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
              background: #ffffff;
              color: #000000;
            }
            .print-wrapper {
              width: 100%;
              min-height: 100%;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 4mm;
            }
            .sticker {
              width: ${widthMm - 8}mm;
              min-height: ${heightMm - 8}mm;
              border: 1.5pt solid #000000;
              border-radius: 2mm;
              padding: 5mm;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
            }
            .sticker-header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 1.2pt solid #000000;
              padding-bottom: 3mm;
              margin-bottom: 4mm;
            }
            .header-title {
              font-size: 11pt;
              font-weight: 800;
              letter-spacing: 0.8pt;
              text-transform: uppercase;
            }
            .ref-badge {
              font-size: 9pt;
              font-weight: 600;
            }
            .receiver-section {
              flex: 1;
              display: flex;
              flex-direction: column;
              justify-content: flex-start;
            }
            .section-tag {
              font-size: 8.5pt;
              font-weight: 700;
              letter-spacing: 1pt;
              color: #333333;
              margin-bottom: 2mm;
              text-transform: uppercase;
            }
            .receiver-name {
              font-size: 15pt;
              font-weight: 800;
              line-height: 1.25;
              margin-bottom: 3mm;
              word-break: break-word;
            }
            .receiver-address {
              font-size: 11.5pt;
              line-height: 1.45;
              white-space: pre-line;
              word-break: break-word;
              margin-bottom: 4mm;
            }
            .receiver-phone {
              font-size: 11pt;
              margin-top: auto;
              padding-top: 2mm;
            }
            .sender-section {
              border-top: 1pt dashed #444444;
              padding-top: 3mm;
              margin-top: 4mm;
            }
            .sender-name {
              font-size: 10.5pt;
              font-weight: 700;
            }
            .sender-phone {
              font-size: 9.5pt;
              color: #222222;
              margin-top: 1mm;
            }
          </style>
        </head>
        <body>
          <div class="print-wrapper">
            <div class="sticker">
              <div class="sticker-header">
                <div class="header-title">Deliver To</div>
                ${refHtml}
              </div>
              <div class="receiver-section">
                <div class="section-tag">TO / RECEIVER</div>
                <div class="receiver-name">${this.escapeHtml(this.receiverName)}</div>
                <div class="receiver-address">${this.escapeHtml(this.deliveryAddress)}</div>
                ${phoneHtml}
              </div>
              ${senderHtml}
            </div>
          </div>
          <script>
            window.onload = function () {
              window.focus();
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    const printWindow = window.open('', '_blank', 'width=520,height=720');
    if (!printWindow) {
      this.snackBar.open(
        'Pop-up blocked. Please allow pop-ups to print the delivery sticker.',
        'Close',
        { duration: 4000 }
      );
      return;
    }

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  }

  closeDialog(): void {
    this.dialogRef.close({ updated: this.addressUpdated, party: this.party });
  }
}

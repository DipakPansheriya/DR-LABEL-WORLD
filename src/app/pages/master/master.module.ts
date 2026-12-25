import { NgModule } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';

import { MasterRoutes, MasterRoutingModule } from './master-routing.module';
import { PartyMasterComponent, partyMasterDialogComponent } from './party-master/party-master.component';
import { FirmMasterComponent, firmMasterDialogComponent } from './firm-master/firm-master.component';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatNativeDateModule } from '@angular/material/core';
import { RouterModule } from '@angular/router';
import { TablerIconsModule } from 'angular-tabler-icons';
import { MaterialModule } from 'src/app/material.module';
import { OrderComponent } from './order/order.component';
import { OrderDialogComponent } from './order/order-dialog/order-dialog.component';
import { ChalanListComponent } from './chalan-list/chalan-list.component';
import { ProductDialogComponent } from './chalan-list/product-dialog/product-dialog.component';
import { MatPaginatorModule } from '@angular/material/paginator';
import { ProductMasterComponent } from './product-master/product-master.component';
import { ShockMasterComponent } from './shock-master/shock-master.component';
import { ProductMasterDialogComponent } from './product-master/product-master-dialog/product-master-dialog.component';
import { ShockMasterDialogComponent } from './shock-master/shock-master-dialog/shock-master-dialog.component';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { PaymentListComponent } from './invoice-list/payment-list/payment-list.component';
import { SubscriptionsComponent } from './subscriptions/subscriptions.component';
import { CustomerProfileComponent } from './customer-profile/customer-profile.component';
import { AddPaymentDialogComponent } from './subscriptions/add-payment-dialog/add-payment-dialog.component';
import { AmountPipe } from 'src/app/pipe/amount.pipe';
import { InvoiceComponent, InvoiceTypeDialogComponent } from './invoice/invoice.component';
import { InvoiceListComponent, InvoicePreviewDialogComponent, InvoiceDeleteDialogComponent, InvoiceEditNoteDialogComponent } from './invoice-list/invoice-list.component';
import { PurchasePartyMasterComponent } from './purchase-party-master/purchase-party-master.component';
import { PurchasePartyDialogComponent } from './purchase-party-master/purchase-party-dialog/purchase-party-dialog.component';
import { PurchaseBillMasterComponent } from './purchase-bill-master/purchase-bill-master.component';
import { PurchaseBillDialogComponent } from './purchase-bill-master/purchase-bill-dialog/purchase-bill-dialog.component';
import { QuotationMasterComponent } from './quotation-master/quotation-master.component';
import { QuotationDialogComponent } from './quotation-master/quotation-dialog/quotation-dialog.component';
import { CreateInvoiceDialogComponent } from './quotation-master/create-invoice-dialog/create-invoice-dialog.component';
import { DirectInvoiceComponent } from './direct-invoice/direct-invoice.component';
import { BankMasterComponent, BankMasterDialogComponent } from './bank-master/bank-master.component';
import { PartyPaymentComponent, PartyPaymentDialogComponent } from './party-payment/party-payment.component';
import { AccountStatementComponent, OpeningBalanceDialogComponent } from './account-statement/account-statement.component';
import { DeliveryStickerDialogComponent } from './delivery-sticker-dialog/delivery-sticker-dialog.component';
import { PaymentExtensionDialogComponent } from './invoice-list/payment-extension-dialog/payment-extension-dialog.component';

@NgModule({
  declarations: [
    PartyMasterComponent,
    FirmMasterComponent,
    partyMasterDialogComponent,
    firmMasterDialogComponent,
    OrderComponent,
    OrderDialogComponent,
    ChalanListComponent,
    ProductDialogComponent,
    ProductMasterComponent,
    ShockMasterComponent,
    ProductMasterDialogComponent,
    ShockMasterDialogComponent,
    PaymentListComponent,
    SubscriptionsComponent,
    CustomerProfileComponent,
    AddPaymentDialogComponent,
    InvoiceComponent,
    InvoiceTypeDialogComponent,
    InvoiceListComponent,
    InvoicePreviewDialogComponent,
    InvoiceDeleteDialogComponent,
    InvoiceEditNoteDialogComponent,
    PurchasePartyMasterComponent,
    PurchasePartyDialogComponent,
    PurchaseBillMasterComponent,
    PurchaseBillDialogComponent,
    QuotationMasterComponent,
    QuotationDialogComponent,
    CreateInvoiceDialogComponent,
    DirectInvoiceComponent,
    BankMasterComponent,
    BankMasterDialogComponent,
    PartyPaymentComponent,
    PartyPaymentDialogComponent,
    AccountStatementComponent,
    OpeningBalanceDialogComponent,
    DeliveryStickerDialogComponent,
    PaymentExtensionDialogComponent
  ],
  imports: [
    CommonModule,
    MasterRoutingModule,
    RouterModule.forChild(MasterRoutes),
    MaterialModule,
    FormsModule,
    ReactiveFormsModule,
    TablerIconsModule,
    MatNativeDateModule,
    MatPaginatorModule,
    MatDatepickerModule,
    AmountPipe
  ],
  providers: [DatePipe]
})
export class MasterModule { }

import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PartyMasterComponent } from './party-master/party-master.component';
import { FirmMasterComponent } from './firm-master/firm-master.component';
import { FullComponent } from 'src/app/layouts/full/full.component';
import { OrderComponent } from './order/order.component';
import { ChalanListComponent } from './chalan-list/chalan-list.component';
import { ProductMasterComponent } from './product-master/product-master.component';
import { ShockMasterComponent } from './shock-master/shock-master.component';
import { SubscriptionsComponent } from './subscriptions/subscriptions.component';
import { SubscriptionGuard } from 'src/app/services/subscription.guard';
import { OwnerGuard } from 'src/app/services/owner.guard';
import { CustomerProfileComponent } from './customer-profile/customer-profile.component';
import { InvoiceComponent } from './invoice/invoice.component';
import { InvoiceListComponent } from './invoice-list/invoice-list.component';
import { PurchasePartyMasterComponent } from './purchase-party-master/purchase-party-master.component';
import { PurchaseBillMasterComponent } from './purchase-bill-master/purchase-bill-master.component';
import { QuotationMasterComponent } from './quotation-master/quotation-master.component';

export const MasterRoutes: Routes = [
  {
    path: '',
    component: FullComponent,
    canActivate: [SubscriptionGuard],
    canActivateChild: [SubscriptionGuard],
    children: [
      {
        path: 'partymaster',
        component: PartyMasterComponent,
        data: {
          title: 'Party Master',
          urls: [
            { title: 'Master', url: '/master/partymaster' },
            { title: 'Party Master' },
          ],
        },
      },
      {
        path: 'firmmaster',
        component: FirmMasterComponent,
        data: {
          title: 'Firm Master',
          urls: [
            { title: 'Master', url: '/master/firmmaster' },
            { title: 'Firm Master' },
          ],
        },
      },
      {
        path: 'product',
        component: ProductMasterComponent,
        data: {
          title: 'Product List',
          urls: [
            { title: 'Product', url: '/master/product' },
            { title: 'Product' },
          ],
        },
      },
      {
        path: 'shock',
        component: ShockMasterComponent,
        data: {
          title: 'Shock Management',
          urls: [
            { title: 'Master', url: '/master/shock' },
            { title: 'Shock' },
          ],
        },
      },
      {
        path: 'order',
        component: OrderComponent,
        data: {
          title: 'Chalan',
          urls: [
            { title: 'Master', url: '/master/order' },
            { title: 'Chalan' },
          ],
        },
      },
      {
        path: 'chalanlist',
        component: ChalanListComponent,
        data: {
          title: 'Chalan List',
          urls: [
            { title: 'Master', url: '/master/chalanlist' },
            { title: 'Chalan List' },
          ],
        },
      },
      {
        path: 'invoice',
        component: InvoiceComponent,
        canActivate: [SubscriptionGuard],
        data: {
          title: 'Invoice Generation',
          urls: [
            { title: 'Master', url: '/master/partymaster' },
            { title: 'Invoice Generation' },
          ],
        },
      },
      {
        path: 'invoicelist',
        component: InvoiceListComponent,
        canActivate: [SubscriptionGuard],
        data: {
          title: 'Invoice List',
          urls: [
            { title: 'Master', url: '/master/partymaster' },
            { title: 'Invoice List' },
          ],
        },
      },
      {
        path: 'purchase-party',
        component: PurchasePartyMasterComponent,
        canActivate: [SubscriptionGuard],
        data: {
          title: 'Purchase Party Master',
          urls: [
            { title: 'Master', url: '/master/purchase-party' },
            { title: 'Purchase Party Master' },
          ],
        },
      },
      {
        path: 'purchase-bill',
        component: PurchaseBillMasterComponent,
        canActivate: [SubscriptionGuard],
        data: {
          title: 'Purchase Bill',
          urls: [
            { title: 'Master', url: '/master/purchase-bill' },
            { title: 'Purchase Bill' },
          ],
        },
      },
      {
        path: 'quotation',
        component: QuotationMasterComponent,
        canActivate: [SubscriptionGuard],
        data: {
          title: 'Quotation',
          urls: [
            { title: 'Master', url: '/master/quotation' },
            { title: 'Quotation' },
          ],
        },
      },
      {
        path: 'subscription-management',
        component: SubscriptionsComponent,
        canActivate: [OwnerGuard],
        data: {
          title: 'Subscription Management',
          urls: [
            { title: 'Master', url: '/master/partymaster' },
            { title: 'Subscription Management' },
          ],
        },
      },
      {
        path: 'subscription-management/profile/:id',
        component: CustomerProfileComponent,
        canActivate: [OwnerGuard],
        data: {
          title: 'Customer Profile',
          urls: [
            { title: 'Subscription Management', url: '/master/subscription-management' },
            { title: 'Customer Profile' },
          ],
        },
      },
      {
        path: 'my-profile',
        component: CustomerProfileComponent,
        canActivate: [SubscriptionGuard],
        data: {
          title: 'My Subscription',
          urls: [
            { title: 'Product', url: '/master/product' },
            { title: 'My Subscription' },
          ],
        },
      }
    ],
  }
];

@NgModule({
  imports: [RouterModule.forChild(MasterRoutes)],
  exports: [RouterModule]
})
export class MasterRoutingModule { }

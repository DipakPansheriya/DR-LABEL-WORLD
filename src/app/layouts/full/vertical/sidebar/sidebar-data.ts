import { NavItem } from './nav-item/nav-item';

export const navItems: NavItem[] = [
  {
    navCap: 'Overview',
  },
  {
    displayName: 'My Subscription',
    iconName: 'crown',
    route: '/master/my-profile',
  },
  {
    navCap: 'Billing & Operations',
  },
  {
    displayName: 'Product Master',
    iconName: 'package',
    route: '/master/product',
  },
  {
    displayName: 'Create Challan',
    iconName: 'truck-delivery',
    route: '/master/order',
  },
  {
    displayName: 'Challan List',
    iconName: 'list-details',
    route: '/master/chalanlist',
  },
  {
    displayName: 'Create Invoice',
    iconName: 'file-invoice',
    route: '/master/invoice',
  },
  {
    displayName: 'Invoice List',
    iconName: 'files',
    route: '/master/invoicelist',
  },
  {
    displayName: 'Quotations',
    iconName: 'file-description',
    route: '/master/quotation',
  },
  {
    displayName: 'Purchase Bills',
    iconName: 'shopping-cart',
    route: '/master/purchase-bill',
  },
  {
    navCap: 'Masters',
  },
  {
    displayName: 'Sales Party Master',
    iconName: 'users',
    route: '/master/partymaster',
  },
  {
    displayName: 'Purchase Party Master',
    iconName: 'building-store',
    route: '/master/purchase-party',
  },
  {
    displayName: 'Firm Master',
    iconName: 'building',
    route: '/master/firmmaster',
  },
];

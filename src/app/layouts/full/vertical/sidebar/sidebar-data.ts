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
    displayName: 'Quotations',
    iconName: 'file-description',
    route: '/master/quotation',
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
    displayName: 'Purchase Bills',
    iconName: 'shopping-cart',
    route: '/master/purchase-bill',
  },
  {
    displayName: 'Account Statements',
    iconName: 'book',
    route: '/master/account-statement',
    children: [
      {
        displayName: 'Party Account Statement',
        iconName: 'file-spreadsheet',
        route: '/master/account-statement',
      },
      {
        displayName: 'Party Payment Entry',
        iconName: 'cash',
        route: '/master/party-payment',
      },
      {
        displayName: 'Bank Master',
        iconName: 'building-bank',
        route: '/master/bank-master',
      },
    ],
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

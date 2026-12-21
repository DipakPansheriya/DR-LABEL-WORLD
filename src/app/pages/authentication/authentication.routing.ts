import { Routes } from '@angular/router';

import { AppSideForgotPasswordComponent } from './side-forgot-password/side-forgot-password.component';
import { AppSideLoginComponent } from './side-login/side-login.component';
import { AppSideRegisterComponent } from './side-register/side-register.component';
import { BlankComponent } from 'src/app/layouts/blank/blank.component';
import { SubscriptionExpiredComponent } from './subscription-expired/subscription-expired.component';

export const AuthenticationRoutes: Routes = [
  {
    path: '',
    component: BlankComponent,
    children: [
      {
        path: 'side-login',
        component: AppSideLoginComponent,
      },
      {
        path: 'side-register',
        component: AppSideRegisterComponent,
      },
      {
        path: 'side-forgot-pwd',
        component: AppSideForgotPasswordComponent
      },
      {
        path: 'subscription-expired',
        component: SubscriptionExpiredComponent
      }
    ]
  }
];

import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { BlankComponent } from './layouts/blank/blank.component';
import { FullComponent } from './layouts/full/full.component';

const routes: Routes = [
  {
    path: '',
    redirectTo: '/authentication/side-login',
    pathMatch: 'full'
  },
  {
    path: 'dashboard',
    redirectTo: '/master/product',
    pathMatch: 'full'
  },
  {
    path: 'subscription-management',
    redirectTo: '/master/subscription-management',
    pathMatch: 'full'
  },
  {
    path: '',
    component: BlankComponent,
    children: [
      {
        path: 'authentication',
        loadChildren: () =>
          import('./pages/authentication/authentication.module').then(
            (m) => m.AuthenticationModule
          ),
      },
      {
        path: 'pdf',
        loadChildren: () =>
          import('./pages/public-pdf/public-pdf.module').then(
            (m) => m.PublicPdfModule
          ),
      }
    ],
  },
  {
    path: 'master',
    loadChildren: () =>
      import('./pages/master/master.module').then((m) => m.MasterModule),
  },
  {
    path: '**',
    redirectTo: '/authentication/side-login',
  }
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}

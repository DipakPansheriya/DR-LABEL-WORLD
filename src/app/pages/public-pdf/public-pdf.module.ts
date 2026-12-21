import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { PublicPdfViewerComponent } from './public-pdf-viewer.component';

const routes: Routes = [
  {
    path: '',
    component: PublicPdfViewerComponent,
  },
];

@NgModule({
  declarations: [PublicPdfViewerComponent],
  imports: [CommonModule, RouterModule.forChild(routes)],
})
export class PublicPdfModule {}

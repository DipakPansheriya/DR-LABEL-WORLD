import { Component, ViewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { Timestamp } from 'firebase/firestore';
import { ProductMasterDialogComponent } from './product-master-dialog/product-master-dialog.component';

@Component({
  selector: 'app-product-master',
  templateUrl: './product-master.component.html',
  styleUrls: ['./product-master.component.scss']
})
export class ProductMasterComponent {

  @ViewChild(MatTable, { static: true }) table: MatTable<any> = Object.create(null);
  orderColumns: string[] = [
    'srNo',
    'ProductName',
    'ProductDes',
    'action',
  ];
  orderList: any = [];
  partyList: any = [];
  stausList: any = ["Pending", "In Progress", "Rejected", "Cancelled", "Done"]

  dataSource = new MatTableDataSource(this.orderList);
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator = Object.create(null);

  constructor(private dialog: MatDialog, private firebaseCollectionService: FirebaseCollectionService) { }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    return null;
  }

  applyFilter(filterValue: string): void {
    this.dataSource.filter = filterValue.trim().toLowerCase();
  }

  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.getOrderData();
  }

  getOrderData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'ProductList').then((order) => {
      this.orderList = order
      if (order && order.length > 0) {
        this.dataSource = new MatTableDataSource(this.orderList);
      } else {
        this.orderList = [];
        this.dataSource = new MatTableDataSource(this.orderList);
      }
      // Attach paginator after reinitializing dataSource
      this.dataSource.paginator = this.paginator;
    }).catch((error) => {
      console.error('Error fetching order:', error);
    });
  }

  addDesign(action: string, obj: any) {
    obj.action = action;
    const dialogRef = this.dialog.open(ProductMasterDialogComponent, {
      data: obj,
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.event === 'Add') {
        this.firebaseCollectionService.addDocument('CompanyList', result.data, 'ProductList').then(() => {
          this.getOrderData();
        });
      }
      if (result?.event === 'Edit') {
        this.firebaseCollectionService.updateDocument('CompanyList', obj.id, result.data, 'ProductList').then(() => {
          this.getOrderData();
        });
      }
      if (result?.event === 'Delete') {
        this.firebaseCollectionService.deleteDocument('CompanyList', obj.id, 'ProductList').then(() => {
          this.getOrderData();
        });
      }
    });
  }

  getPartyName(partyId: string): string {
    return this.partyList.find((partyObj: any) => partyObj.id === partyId)?.firstName
  }

  changeStatus(status: string, element: any): any {
    element.orderStatus = status;
    this.firebaseCollectionService.updateDocument('CompanyList', element.id, element, 'OrderList').then(() => {
      this.getOrderData();
    });
  }
}

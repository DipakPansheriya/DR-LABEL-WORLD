import { Component, ViewChild } from '@angular/core';
import { ShockMasterDialogComponent } from './shock-master-dialog/shock-master-dialog.component';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { Timestamp } from 'firebase/firestore';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';

@Component({
  selector: 'app-shock-master',
  templateUrl: './shock-master.component.html',
  styleUrls: ['./shock-master.component.scss']
})
export class ShockMasterComponent {

  @ViewChild(MatTable, { static: true }) table: MatTable<any> = Object.create(null);
  orderColumns: string[] = [
    'srNo',
    'ShockName',
    'ShockDate',
    'TotalShock',
    'action',
  ];
  orderList: any = [];
  partyList: any = [];
  productList: any = [];

  stausList: any =["Pending", "In Progress", "Rejected", "Cancelled", "Done"]

  dataSource = new MatTableDataSource(this.orderList);
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator = Object.create(null);

  constructor(private dialog: MatDialog, private firebaseCollectionService: FirebaseCollectionService) {
    this.getProdutList();
    this.getOrderData();
   }

  convertTimestampToDate(element: any): Date | null {
    if (element instanceof Timestamp) {
      return element.toDate();
    }
    return null;
  }

  applyFilter(filterValue: string): void{
      this.dataSource.filter = filterValue.trim().toLowerCase();
  }
  
  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
  }

  getOrderData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'ShockList').then((order) => {
      this.orderList = order
      if (order && order.length > 0) {
        this.dataSource = new MatTableDataSource(this.orderList);
        this.dataSource.filterPredicate = (data: any, filter) => {
          const ShockName = this.getProduct(data.productId)
          const ShockDate = this.convertTimestampToDate(data.shockDate);

          // Combine all fields into a single string
          const dataStr = `
        ${ShockName}
        ${ShockDate}
        ${data.totalShock}
      `.toLowerCase();

          return dataStr.includes(filter);
        };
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
    const dialogRef = this.dialog.open(ShockMasterDialogComponent, {
      data: obj,
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.event === 'Add') {
        this.firebaseCollectionService.addDocument('CompanyList', result.data, 'ShockList').then(() => {
          this.getOrderData();
        });
        const findProduct = this.productList?.find((id:any) => id.id === result?.data?.productId)
        if (findProduct) {
          findProduct.finalShockCount += Number(result?.data?.totalShock) || 0;
          this.firebaseCollectionService.updateDocument('CompanyList', findProduct.id, findProduct, 'ProductList');
        }
      }
      if (result?.event === 'Edit') {
        this.firebaseCollectionService.updateDocument('CompanyList', obj.id, result.data, 'ShockList').then(() => {
          this.getOrderData();
        });
        const findProduct = this.productList?.find((id:any) => id.id === result?.data.productId)
        if (findProduct) {
          findProduct.finalShockCount -= Number(obj.totalShock);
          findProduct.finalShockCount += Number(result.data.totalShock) || 0;
          this.firebaseCollectionService.updateDocument('CompanyList', findProduct.id, findProduct, 'ProductList');
        }
      }
      if (result?.event === 'Delete') {
        this.firebaseCollectionService.deleteDocument('CompanyList', obj.id, 'ShockList').then(() => {
          this.getOrderData();
        });
        const findProduct = this.productList?.find((id:any) => id.id === result?.data.productId)
        if (findProduct) {
          findProduct.finalShockCount -= Number(result.data.totalShock);
          this.firebaseCollectionService.updateDocument('CompanyList', findProduct.id, findProduct, 'ProductList');
        }
      }
    });
  }

  getProdutList(){
    this.firebaseCollectionService.getDocuments('CompanyList', 'ProductList').then((party) => {
      this.productList = party
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }

  getProduct(partyId: string): string {  
    return this.productList.find((partyObj: any) => partyObj.id === partyId)?.productName
  }

  changeStatus(status: string, element: any): any {
    element.orderStatus = status;
    this.firebaseCollectionService.updateDocument('CompanyList', element.id, element, 'OrderList').then(() => {
      this.getOrderData();
    });
  }
}

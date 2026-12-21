import { AfterViewInit, Component, ViewChild } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';
import { PurchaseParty } from 'src/app/models/purchase.model';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { PurchasePartyDialogComponent } from './purchase-party-dialog/purchase-party-dialog.component';

@Component({
  selector: 'app-purchase-party-master',
  templateUrl: './purchase-party-master.component.html',
  styleUrls: ['./purchase-party-master.component.scss'],
})
export class PurchasePartyMasterComponent implements AfterViewInit {
  partyColumns: string[] = [
    'srno',
    'partyName',
    'contactPerson',
    'gstNumber',
    'partyAddress',
    'partyMobile',
    'action',
  ];

  purchasePartyList: PurchaseParty[] = [];
  dataSource = new MatTableDataSource<PurchaseParty>([]);
  @ViewChild(MatPaginator, { static: true }) paginator!: MatPaginator;

  constructor(
    private dialog: MatDialog,
    private firebaseCollectionService: FirebaseCollectionService
  ) {}

  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.getPurchasePartyData();
  }

  applyFilter(filterValue: string): void {
    this.dataSource.filter = filterValue.trim().toLowerCase();
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  getPurchasePartyData(): void {
    this.firebaseCollectionService
      .getDocuments('CompanyList', 'PurchasePartyList')
      .then((parties) => {
        this.purchasePartyList = parties || [];
        this.dataSource = new MatTableDataSource<PurchaseParty>(
          this.purchasePartyList
        );

        this.dataSource.filterPredicate = (
          data: PurchaseParty,
          filter: string
        ) => {
          const dataStr = `
            ${data.partyName || ''}
            ${data.contactPerson || ''}
            ${data.gstNumber || ''}
            ${data.partyAddress || ''}
            ${data.partyMobile || ''}
            ${data.panNo || ''}
            ${data.email || ''}
          `.toLowerCase();
          return dataStr.includes(filter);
        };

        this.dataSource.paginator = this.paginator;
      })
      .catch((error) => {
        console.error('Error fetching purchase parties:', error);
      });
  }

  openPartyDialog(action: 'Add' | 'Edit' | 'Delete', obj: any): void {
    const dialogRef = this.dialog.open(PurchasePartyDialogComponent, {
      data: { ...obj, action },
      width: action === 'Delete' ? '420px' : '650px',
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;

      if (result.event === 'Add') {
        this.firebaseCollectionService
          .addDocument('CompanyList', result.data, 'PurchasePartyList')
          .then(() => this.getPurchasePartyData());
      } else if (result.event === 'Edit' && obj?.id) {
        this.firebaseCollectionService
          .updateDocument(
            'CompanyList',
            obj.id,
            result.data,
            'PurchasePartyList'
          )
          .then(() => this.getPurchasePartyData());
      } else if (result.event === 'Delete' && obj?.id) {
        this.firebaseCollectionService
          .deleteDocument('CompanyList', obj.id, 'PurchasePartyList')
          .then(() => this.getPurchasePartyData());
      }
    });
  }
}

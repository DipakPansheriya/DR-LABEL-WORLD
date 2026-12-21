import { Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';
import { SpinnerService } from 'src/app/services/spinner.service';
import { isPrimaryFirm, sortFirms } from 'src/app/constants/pdf.constants';


@Component({
  selector: 'app-firm-master',
  templateUrl: './firm-master.component.html',
  styleUrls: ['./firm-master.component.scss']
})
export class FirmMasterComponent {
  @ViewChild(MatTable, { static: true }) table: MatTable<any> = Object.create(null);
  firmMasterColumns: string[] = [
    '#',
    'header',
    'Subheader',
    'GSTMo',
    'cgst',
    'sgst',
    'PanNo',
    'MobileNo',
    'PersonalMobileNo',
    'email',
    'BankName',
    'BankIFSC',
    'BankAccountNo',
    'Address',
    'action',
  ];
  firmList: any = [];

  dataSource = new MatTableDataSource(this.firmList);
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator = Object.create(null);

  constructor(private dialog: MatDialog, private firebaseCollectionService: FirebaseCollectionService) { }


  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.getFirmData()
  }

  generateRandomNumber(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  applyFilter(filterValue: string): void {
    this.dataSource.filter = filterValue.trim().toLowerCase();
    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  isFirstFirm(firm: any): boolean {
    return isPrimaryFirm(firm, this.firmList);
  }

  getFirmData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'FirmList').then((firms) => {
      this.firmList = sortFirms(firms || []);
      this.dataSource = new MatTableDataSource(this.firmList);
      this.dataSource.paginator = this.paginator;
    }).catch((error) => {
      console.error('Error fetching firms:', error);
    });
  }
  addFirm(action: string, obj: any) {
    obj.action = action;
    const dialogRef = this.dialog.open(firmMasterDialogComponent, {
      data: obj,
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.event === 'Add') {
        const payload = {
          ...result.data,
          isPrimary: this.firmList.length === 0,
          createdAt: new Date(),
        };
        this.firebaseCollectionService.addDocument('CompanyList', payload, 'FirmList').then(() => {
          this.getFirmData();
        });
      }
      if (result?.event === 'Edit') {
        this.firmList.forEach((element: any) => {
          if (obj.id === element.id) {
            this.firebaseCollectionService.updateDocument('CompanyList', obj.id, result.data, 'FirmList').then(() => {
              this.getFirmData();
            });
          }
        });
      }
      if (result?.event === 'Delete') {
        this.firebaseCollectionService.deleteDocument('CompanyList', obj.id, 'FirmList').then(() => {
          this.getFirmData();
        });
      }
    });
  }
}

@Component({
  selector: 'app-firm-master-dialog',
  templateUrl: 'firm-master-dialog.html',
  styleUrls: ['./firm-master.component.scss']
})


export class firmMasterDialogComponent implements OnInit {
  firmForm: FormGroup;
  action: string;
  local_data: any;

  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<firmMasterDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) {

    this.local_data = { ...data };
    this.action = this.local_data.action;
  }
  ngOnInit(): void {
    this.formBuild()
    if (this.action === 'Edit') {
      this.firmForm.controls['header'].setValue(this.local_data.header)
      this.firmForm.controls['subHeader'].setValue(this.local_data.subHeader)
      this.firmForm.controls['address'].setValue(this.local_data.address)
      this.firmForm.controls['GSTNo'].setValue(this.local_data.GSTNo)
      this.firmForm.controls['cgstPercentage'].setValue(this.local_data.cgstPercentage)
      this.firmForm.controls['sgstPercentage'].setValue(this.local_data.sgstPercentage)
      this.firmForm.controls['panNo'].setValue(this.local_data.panNo)
      this.firmForm.controls['mobileNO'].setValue(this.local_data.mobileNO)
      this.firmForm.controls['personalMobileNo'].setValue(this.local_data.personalMobileNo)
      this.firmForm.controls['email'].setValue(this.local_data.email)
      this.firmForm.controls['bankName'].setValue(this.local_data.bankName)
      this.firmForm.controls['ifscCode'].setValue(this.local_data.ifscCode)
      this.firmForm.controls['bankAccountNo'].setValue(this.local_data.bankAccountNo)
      this.firmForm.controls['branchName'].setValue(this.local_data.branchName || '')
      this.firmForm.controls['declaration'].setValue(this.local_data.declaration || '')
      this.firmForm.controls['term1'].setValue(this.local_data.term1 || '')
      this.firmForm.controls['term2'].setValue(this.local_data.term2 || '')
      this.firmForm.controls['term3'].setValue(this.local_data.term3 || '')
      this.firmForm.controls['term4'].setValue(this.local_data.term4 || '')
      this.firmForm.controls['term5'].setValue(this.local_data.term5 || '')
    }
  }

  formBuild() {
    this.firmForm = this.fb.group({
      header: ['', [Validators.required, Validators.pattern('^[a-zA-Z ]+$')]],
      subHeader: ['', [Validators.required, Validators.pattern('^[a-zA-Z ]+$')]],
      address: ['', Validators.required],
      GSTNo: [''],
      cgstPercentage: ['', [Validators.pattern('^[0-9]+(\.[0-9]{1,2})?$')]],
      sgstPercentage: ['', [Validators.pattern('^[0-9]+(\.[0-9]{1,2})?$')]],
      panNo: [''],
      mobileNO: ['', [Validators.required, Validators.pattern('^[0-9]{10}$')]],
      personalMobileNo: ['', [Validators.required, Validators.pattern('^[0-9]{10}$')]],
      email: [''],
      bankName: [''],
      ifscCode: [''],
      bankAccountNo: [''],
      branchName: ['', [Validators.maxLength(100)]],
      declaration: ['', [Validators.maxLength(1000)]],
      term1: ['', [Validators.maxLength(200)]],
      term2: ['', [Validators.maxLength(200)]],
      term3: ['', [Validators.maxLength(200)]],
      term4: ['', [Validators.maxLength(200)]],
      term5: ['', [Validators.maxLength(200)]],
    })
  }

  doAction(): void {
    const payload = {
      header: this.firmForm.value.header,
      subHeader: this.firmForm.value.subHeader,
      address: this.firmForm.value.address,
      GSTNo: this.firmForm.value.GSTNo,
      cgstPercentage: this.firmForm.value.cgstPercentage,
      sgstPercentage: this.firmForm.value.sgstPercentage,
      panNo: this.firmForm.value.panNo,
      mobileNO: this.firmForm.value.mobileNO,
      personalMobileNo: this.firmForm.value.personalMobileNo,
      email: this.firmForm.value.email,
      bankName: this.firmForm.value.bankName,
      ifscCode: this.firmForm.value.ifscCode,
      bankAccountNo: this.firmForm.value.bankAccountNo,
      branchName: this.firmForm.value.branchName || '',
      declaration: this.firmForm.value.declaration || '',
      term1: this.firmForm.value.term1 || '',
      term2: this.firmForm.value.term2 || '',
      term3: this.firmForm.value.term3 || '',
      term4: this.firmForm.value.term4 || '',
      term5: this.firmForm.value.term5 || '',
    }
    this.dialogRef.close({ event: this.action, data: payload });

  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }
}

import { AfterViewInit, Component, Inject, OnInit, Optional, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTable, MatTableDataSource } from '@angular/material/table';
import { FirebaseCollectionService } from 'src/app/services/firebase-collection.service';

@Component({
  selector: 'app-party-master',
  templateUrl: './party-master.component.html',
  styleUrls: ['./party-master.component.scss']
})
export class PartyMasterComponent implements AfterViewInit {
  @ViewChild(MatTable, { static: true }) table: MatTable<any> = Object.create(null);
  partyColumns: string[] = [
    'srno',
    'PartyName',
    'partyKhataNo',
    'gstNumber',
    'gstConfig',
    'startingInvoiceNumber',
    'Address',
    'PartyMobile',
    'paymentConditionDays',
    'action',
  ];


  partyList: any = []

  dataSource: any = new MatTableDataSource(this.partyList);
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator = Object.create(null);

  constructor(private dialog: MatDialog, private firebaseCollectionService: FirebaseCollectionService) { }


  applyFilter(filterValue: string): void {
    this.dataSource.filter = filterValue.trim().toLowerCase();
  }

  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.getPartyData()
  }

  getPartyData() {
    this.firebaseCollectionService.getDocuments('CompanyList', 'PartyList').then((party) => {
      this.partyList = party;
      if (party && party.length > 0) {
        this.dataSource = new MatTableDataSource(this.partyList);

        // Define a filter predicate for party data
        this.dataSource.filterPredicate = (data: any, filter: string) => {
          const partyName = data.firstName || '';
          const partyKhataNo = data.partyKhataNo || '';
          // const partyGSTIN = data.partyGSTIN || '';
          const chalanNo = data.chalanNoSeries || '';
          const address = data.partyAddress || '';
          // const partyPan = data.partyPanNo || '';
          const partyMobile = data.partyMobile || '';
          const gstNumber = data.gstNumber || '';

          // Combine all fields into a single string for filtering
          console.log('partyName--->', partyName);

          const dataStr = `
            ${partyName}
            ${partyKhataNo}
            ${chalanNo}
            ${address}
            ${partyMobile}
            ${gstNumber}
          `.toLowerCase();

          return dataStr.includes(filter);
        };
      } else {
        this.partyList = [];
        this.dataSource = new MatTableDataSource(this.partyList);
      }

      // Attach paginator after reinitializing dataSource
      this.dataSource.paginator = this.paginator;
    }).catch((error) => {
      console.error('Error fetching party:', error);
    });
  }


  addParty(action: string, obj: any) {
    obj.action = action;
    const dialogRef = this.dialog.open(partyMasterDialogComponent, { data: obj });

    dialogRef.afterClosed().subscribe((result) => {
      if (result?.event === 'Add') {
        this.firebaseCollectionService.addDocument('CompanyList', result.data, 'PartyList').then(() => {
          this.getPartyData();
        });
      }
      if (result?.event === 'Edit') {
        this.partyList.forEach((element: any) => {
          if (obj.id === element.id) {
            this.firebaseCollectionService.updateDocument('CompanyList', obj.id, result.data, 'PartyList').then(() => {
              this.getPartyData();
            });
          }
        });
      }
      if (result?.event === 'Delete') {
        this.firebaseCollectionService.deleteDocument('CompanyList', obj.id, 'PartyList').then(() => {
          this.getPartyData();
        });
      }
    });
  }
}


@Component({
  selector: 'app-party-master-dialog',
  templateUrl: 'party-master-dialog.html',
  styleUrls: ['./party-master.component.scss']
})

export class partyMasterDialogComponent implements OnInit {
  partyForm: FormGroup;
  action: string;
  local_data: any;
  colorCode: any = [
    {
      bgColor: '#9370DB',
      fontColor: '#ffffff',
    },
    {
      bgColor: '#00008B',
      fontColor: '#ffffff',
    },
    {
      bgColor: '#008B8B',
      fontColor: '#ffffff',
    },
    {
      bgColor: '#8B008B',
      fontColor: '#ffffff',
    },
    {
      bgColor: '#483D8B',
      fontColor: '#ffffff',
    },
    {
      bgColor: '#20B2AA',
      fontColor: '#ffffff',
    },
    {
      bgColor: '#DDA0DD',
      fontColor: '#020202',
    },
    {
      bgColor: '#87CEEB',
      fontColor: '#020202',
    },
    {
      bgColor: '#40E0D0',
      fontColor: '#020202',
    },
    {
      bgColor: '#9ACD32',
      fontColor: '#020202',
    },

  ]


  constructor(
    private fb: FormBuilder,
    public dialogRef: MatDialogRef<partyMasterDialogComponent>,
    @Optional() @Inject(MAT_DIALOG_DATA) public data: any
  ) {

    this.local_data = { ...data };
    this.action = this.local_data.action;
  }
  ngOnInit(): void {
    this.buildForm()
    if (this.action === 'Edit') {
      this.partyForm.controls['firstName'].setValue(this.local_data.firstName)
      this.partyForm.controls['lastName'].setValue(this.local_data.lastName)
      this.partyForm.controls['partyAddress'].setValue(this.local_data.partyAddress)
      // this.partyForm.controls['partyGSTIN'].setValue(this.local_data.partyGSTIN)
      this.partyForm.controls['gstNumber'].setValue(this.local_data.gstNumber || '')
      this.partyForm.controls['chalanNoSeries'].setValue(this.local_data.chalanNoSeries)
      this.partyForm.controls['startingInvoiceNumber'].setValue(this.local_data.startingInvoiceNumber ?? '')
      // this.partyForm.controls['partyPanNo'].setValue(this.local_data.partyPanNo)
      this.partyForm.controls['partyMobile'].setValue(this.local_data.partyMobile)
      // this.partyForm.controls['partyColorCode'].setValue(this.local_data.partyColorCode)
      this.partyForm.controls['partyKhataNo'].setValue(this.local_data.partyKhataNo)
      
      const defaultGstType = this.local_data.partyGstType || (this.local_data.gstNumber ? 'GST Party' : 'Non-GST Party');
      this.partyForm.controls['partyGstType'].setValue(defaultGstType)
      this.partyForm.controls['gstTaxType'].setValue(this.local_data.gstTaxType || 'CGST_SGST');
      this.partyForm.controls['cgstPercentage'].setValue(this.local_data.cgstPercentage ?? 0);
      this.partyForm.controls['sgstPercentage'].setValue(this.local_data.sgstPercentage ?? 0);
      this.partyForm.controls['igstPercentage'].setValue(this.local_data.igstPercentage ?? 0);
      this.partyForm.controls['deliveryAddress'].setValue(this.local_data.deliveryAddress || '')
      this.partyForm.controls['paymentConditionDays'].setValue(this.local_data.paymentConditionDays ?? 0)
    }

    this.partyForm.get('gstTaxType')?.valueChanges.subscribe((taxType: string) => {
      if (taxType === 'CGST_SGST') {
        this.partyForm.patchValue({ igstPercentage: 0 }, { emitEvent: false });
      } else if (taxType === 'IGST') {
        this.partyForm.patchValue(
          { cgstPercentage: 0, sgstPercentage: 0 },
          { emitEvent: false }
        );
      }
    });
  }

  buildForm() {
    this.partyForm = this.fb.group({
      firstName: ['', [Validators.required, Validators.pattern('^[a-zA-Z ]+$')]],
      lastName: [''],
      partyAddress: [''],
      partyGSTIN: [''],
      gstNumber: [''],
      chalanNoSeries: [''],
      startingInvoiceNumber: [
        '',
        this.action === 'Add'
          ? [Validators.required, Validators.min(1), Validators.pattern('^[0-9]+$')]
          : [Validators.min(1), Validators.pattern('^[0-9]+$')],
      ],
      partyPanNo: [''],
      partyMobile: [''],
      partyColorCode: [''],
      partyKhataNo: [''],
      partyGstType: ['Non-GST Party', Validators.required],
      gstTaxType: ['CGST_SGST'],
      cgstPercentage: [0, [Validators.min(0), Validators.max(100), Validators.pattern('^[0-9]+(\\.[0-9]{1,2})?$')]],
      sgstPercentage: [0, [Validators.min(0), Validators.max(100), Validators.pattern('^[0-9]+(\\.[0-9]{1,2})?$')]],
      igstPercentage: [0, [Validators.min(0), Validators.max(100), Validators.pattern('^[0-9]+(\\.[0-9]{1,2})?$')]],
      deliveryAddress: [''],
      paymentConditionDays: [0, [Validators.min(0), Validators.pattern('^[0-9]*$')]]
    })
  }

  doAction(): void {
    const gstTaxType = this.partyForm?.value?.gstTaxType === 'IGST' ? 'IGST' : 'CGST_SGST';
    const cgstPercentage =
      gstTaxType === 'CGST_SGST'
        ? Math.max(0, Number(this.partyForm?.value?.cgstPercentage) || 0)
        : 0;
    const sgstPercentage =
      gstTaxType === 'CGST_SGST'
        ? Math.max(0, Number(this.partyForm?.value?.sgstPercentage) || 0)
        : 0;
    const igstPercentage =
      gstTaxType === 'IGST'
        ? Math.max(0, Number(this.partyForm?.value?.igstPercentage) || 0)
        : 0;

    const rawStartInv = this.partyForm?.value?.startingInvoiceNumber;
    const parsedStartInv =
      rawStartInv !== null && rawStartInv !== undefined && rawStartInv !== ''
        ? Math.max(1, parseInt(rawStartInv, 10))
        : null;

    const payload = {
      // id: this.local_data.id ? this.local_data.id : '',
      firstName: this.partyForm?.value?.firstName,
      lastName: this.partyForm?.value?.lastName,
      partyAddress: this.partyForm?.value?.partyAddress,
      partyGSTIN: this.partyForm?.value?.partyGSTIN,
      gstNumber: this.partyForm?.value?.gstNumber || '',
      chalanNoSeries: this.partyForm?.value?.chalanNoSeries,
      ...(parsedStartInv !== null ? { startingInvoiceNumber: parsedStartInv } : {}),
      partyPanNo: this.partyForm?.value?.partyPanNo,
      partyMobile: this.partyForm?.value?.partyMobile,
      partyColorCode: this.partyForm?.value?.partyColorCode,
      partyKhataNo: this.partyForm?.value?.partyKhataNo,
      partyGstType: this.partyForm?.value?.partyGstType || 'Non-GST Party',
      gstTaxType,
      cgstPercentage,
      sgstPercentage,
      igstPercentage,
      deliveryAddress: this.partyForm?.value?.deliveryAddress || '',
      paymentConditionDays: Math.max(0, parseInt(this.partyForm?.value?.paymentConditionDays, 10) || 0),
    }

    this.dialogRef.close({ event: this.action, data: payload });
  }

  closeDialog(): void {
    this.dialogRef.close({ event: 'Cancel' });
  }
}
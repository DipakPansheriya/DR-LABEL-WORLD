import { Component, Inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { MatSnackBar } from '@angular/material/snack-bar';
import firebase from 'firebase/compat/app';
import { roundAmount } from 'src/app/pipe/amount.pipe';

@Component({
  selector: 'app-add-payment-dialog',
  templateUrl: './add-payment-dialog.component.html'
})
export class AddPaymentDialogComponent implements OnInit {
  form: FormGroup;
  isEditMode: boolean = false;
  customer: any;
  payment: any;
  currentUserEmail: string = '';

  paymentMethods = [
    'Google Pay',
    'PhonePe',
    'Paytm',
    'UPI',
    'Cash',
    'Bank Transfer',
    'Cheque',
    'Other'
  ];

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<AddPaymentDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private firestore: AngularFirestore,
    private afAuth: AngularFireAuth,
    private snackBar: MatSnackBar
  ) {
    this.customer = data.customer;
    this.payment = data.payment;
    this.isEditMode = !!data.payment;
  }

  ngOnInit(): void {
    // Fetch logged-in user email for audit logs asynchronously in the background
    this.afAuth.currentUser.then(user => {
      if (user) {
        this.currentUserEmail = user.email || user.uid;
      }
    }).catch(err => {
      console.warn('Failed to fetch logged-in user info:', err);
    });

    const defaultUnit = this.isEditMode ? (this.payment.durationUnit || 'Months') : 'Months';
    const defaultValue = this.isEditMode ? (this.payment.durationValue || this.payment.planDurationMonths || 1) : 1;
    const defaultAmount = this.isEditMode 
      ? this.payment.paymentAmount 
      : (this.customer.monthlyCharge || 500) * defaultValue;

    this.form = this.fb.group({
      paymentAmount: [defaultAmount, [Validators.required, Validators.min(0)]],
      paymentMethod: [this.isEditMode ? this.payment.paymentMethod : 'UPI', Validators.required],
      durationValue: [defaultValue, [Validators.required, Validators.min(1)]],
      durationUnit: [defaultUnit, Validators.required],
      notes: [this.isEditMode ? this.payment.notes : '']
    });

    // Auto-calculate default amount when duration value or unit changes
    const recalculateAmount = () => {
      const val = this.form.get('durationValue')?.value;
      const unit = this.form.get('durationUnit')?.value;
      if (val && val > 0 && unit) {
        const monthlyCharge = this.customer.monthlyCharge || 500;
        let amount = monthlyCharge;
        if (unit === 'Months') {
          amount = monthlyCharge * val;
        } else if (unit === 'Years') {
          amount = monthlyCharge * 12 * val;
        } else if (unit === 'Days') {
          amount = (monthlyCharge / 30) * val;
        }
        this.form.patchValue({
          paymentAmount: roundAmount(amount)
        });
      }
    };

    this.form.get('durationValue')?.valueChanges.subscribe(() => recalculateAmount());
    this.form.get('durationUnit')?.valueChanges.subscribe(() => recalculateAmount());
  }

  async onSubmit() {
    if (this.form.invalid) return;

    const values = this.form.value;
    const now = new Date();

    try {
      const durationVal = Number(values.durationValue);
      const durationUnit = values.durationUnit;
      const planDurationMonths = durationUnit === 'Months' ? durationVal : (durationUnit === 'Years' ? durationVal * 12 : roundAmount(durationVal / 30));

      if (this.isEditMode) {
        // Edit Payment Mode
        const startDate = this.convertTimestampToDate(this.payment.subscriptionStartDate) || now;
        const endDate = new Date(startDate);
        if (durationUnit === 'Days') {
          endDate.setDate(endDate.getDate() + durationVal);
        } else if (durationUnit === 'Months') {
          endDate.setMonth(endDate.getMonth() + durationVal);
        } else if (durationUnit === 'Years') {
          endDate.setFullYear(endDate.getFullYear() + durationVal);
        }

        const paymentUpdates = {
          paymentAmount: roundAmount(Number(values.paymentAmount)),
          paymentMethod: values.paymentMethod,
          durationValue: durationVal,
          durationUnit: durationUnit,
          planDurationMonths: planDurationMonths,
          subscriptionEndDate: firebase.firestore.Timestamp.fromDate(endDate),
          notes: values.notes,
          updatedAt: firebase.firestore.Timestamp.fromDate(now),
          updatedBy: this.currentUserEmail
        };

        await this.firestore
          .collection('subscriptionPayments')
          .doc(this.payment.paymentId)
          .update(paymentUpdates);

        // Update stats (recalculate total payments and subscription dates for customer)
        await this.recalculateCustomerStats(this.customer.id);

        this.snackBar.open('Payment updated successfully', 'Close', {
          duration: 3000,
          horizontalPosition: 'right',
          verticalPosition: 'top'
        });
      } else {
        // Add Payment Mode
        // Renewal Logic:
        // Check if customer current subscription is active
        const secureNow = new Date();
        const currentEndDate = this.convertTimestampToDate(this.customer.subscriptionEndDate);
        const currentStatus = this.customer.subscriptionStatus || 'expired';

        const isExpired = !currentEndDate || currentStatus === 'expired' || currentStatus === 'suspended' || currentEndDate <= secureNow;

        let startDate: Date;
        if (isExpired) {
          startDate = now;
        } else {
          startDate = currentEndDate;
        }

        const endDate = new Date(startDate);
        if (durationUnit === 'Days') {
          endDate.setDate(endDate.getDate() + durationVal);
        } else if (durationUnit === 'Months') {
          endDate.setMonth(endDate.getMonth() + durationVal);
        } else if (durationUnit === 'Years') {
          endDate.setFullYear(endDate.getFullYear() + durationVal);
        }

        // 1. Create Payment History document
        const paymentId = this.firestore.createId();
        const paymentRecord = {
          paymentId: paymentId,
          customerId: this.customer.id,
          customerName: `${this.customer.firstName || ''} ${this.customer.lastName || ''} (${this.customer.companyName || 'N/A'})`.trim(),
          paymentDate: firebase.firestore.Timestamp.fromDate(now),
          paymentAmount: roundAmount(Number(values.paymentAmount)),
          paymentMethod: values.paymentMethod,
          durationValue: durationVal,
          durationUnit: durationUnit,
          planDurationMonths: planDurationMonths,
          subscriptionStartDate: firebase.firestore.Timestamp.fromDate(startDate),
          subscriptionEndDate: firebase.firestore.Timestamp.fromDate(endDate),
          notes: values.notes,
          createdBy: this.currentUserEmail,
          createdAt: firebase.firestore.Timestamp.fromDate(now),
          updatedAt: firebase.firestore.Timestamp.fromDate(now),
          isDeleted: false
        };

        await this.firestore
          .collection('subscriptionPayments')
          .doc(paymentId)
          .set(paymentRecord);

        // 2. Update Customer Subscription & Activate Account automatically
        const userUpdates = {
          subscriptionStatus: 'active',
          planDurationMonths: planDurationMonths,
          subscriptionStartDate: firebase.firestore.Timestamp.fromDate(startDate),
          subscriptionEndDate: firebase.firestore.Timestamp.fromDate(endDate),
          lastPaymentDate: firebase.firestore.Timestamp.fromDate(now)
        };

        await this.firestore
          .collection('CompanyList')
          .doc(this.customer.id)
          .update(userUpdates);

        // Recalculate financial summary statistics on customer doc
        await this.recalculateCustomerStats(this.customer.id);

        this.snackBar.open('Payment added and subscription activated', 'Close', {
          duration: 3000,
          horizontalPosition: 'right',
          verticalPosition: 'top'
        });
      }

      this.dialogRef.close(true);
    } catch (err: any) {
      console.error(err);
      this.snackBar.open(`Error: ${err.message}`, 'Close', {
        duration: 5000,
        horizontalPosition: 'right',
        verticalPosition: 'top'
      });
    }
  }

  // Recalculate customer's total payments, last payment date and active subscription details
  private async recalculateCustomerStats(customerId: string) {
    const paymentsSnapshot = await this.firestore
      .collection('subscriptionPayments', ref => ref.where('customerId', '==', customerId))
      .get()
      .toPromise();

    if (!paymentsSnapshot) return;

    let totalAmount = 0;
    let latestPaymentDate: any = null;
    let latestPayment: any = null;

    paymentsSnapshot.forEach(doc => {
      const data: any = doc.data();
      if (data?.isDeleted === true) {
        return;
      }
      totalAmount += Number(data.paymentAmount) || 0;
      
      const payDate = data.paymentDate;
      if (payDate) {
        if (!latestPaymentDate || payDate.toDate() > latestPaymentDate.toDate()) {
          latestPaymentDate = payDate;
          latestPayment = data;
        }
      }
    });

    const updates: any = {
      totalPaymentsReceived: roundAmount(totalAmount),
      lastPaymentDate: latestPaymentDate
    };

    if (latestPayment) {
      const secureNow = new Date();
      const expiryDateTime = this.convertTimestampToDate(latestPayment.subscriptionEndDate);
      // Single source of truth: full datetime comparison
      const isExpired = !expiryDateTime || secureNow > expiryDateTime;

      updates.subscriptionStatus = isExpired ? 'expired' : 'active';
      updates.planDurationMonths = latestPayment.planDurationMonths || 0;
      updates.subscriptionStartDate = latestPayment.subscriptionStartDate || null;
      updates.subscriptionEndDate = latestPayment.subscriptionEndDate || null;
    } else {
      updates.subscriptionStatus = 'expired';
      updates.planDurationMonths = 0;
      updates.subscriptionStartDate = null;
      updates.subscriptionEndDate = null;
    }

    await this.firestore
      .collection('CompanyList')
      .doc(customerId)
      .update(updates);
  }

  convertTimestampToDate(timestamp: any): Date | null {
    if (timestamp && typeof timestamp.toDate === 'function') {
      return timestamp.toDate();
    }
    if (timestamp instanceof Date) {
      return timestamp;
    }
    if (timestamp) {
      return new Date(timestamp);
    }
    return null;
  }

  close() {
    this.dialogRef.close(false);
  }
}

import { Component, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableDataSource } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { AddPaymentDialogComponent } from '../subscriptions/add-payment-dialog/add-payment-dialog.component';
import { SubscriptionService } from 'src/app/services/subscription.service';
import firebase from 'firebase/compat/app';
import { roundAmount } from 'src/app/pipe/amount.pipe';

@Component({
  selector: 'app-customer-profile',
  templateUrl: './customer-profile.component.html',
  styleUrls: ['./customer-profile.component.scss']
})
export class CustomerProfileComponent implements OnInit {
  customerId: string = '';
  customer: any = null;
  isOwner: boolean = false;
  currentUserId: string = '';
  loading: boolean = true;
  showMonthlyCharge = false;

  // Payments properties
  displayedColumns: string[] = ['paymentDate', 'amount', 'method', 'duration', 'startDate', 'endDate', 'notes', 'createdBy', 'actions'];
  dataSource = new MatTableDataSource<any>([]);
  private paginator!: MatPaginator;
  @ViewChild(MatPaginator) set matPaginator(mp: MatPaginator) {
    this.paginator = mp;
    this.dataSource.paginator = this.paginator;
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private firestore: AngularFirestore,
    private afAuth: AngularFireAuth,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private subService: SubscriptionService
  ) { }

  async ngOnInit(): Promise<void> {
    this.afAuth.authState.subscribe(async (user) => {
      if (!user) {
        this.router.navigate(['/authentication/side-login']);
        return;
      }
      this.currentUserId = user.uid;

      // 1. Fetch current user profile to determine if they are the Owner
      const doc = await this.firestore.collection('CompanyList').doc(user.uid).get().toPromise();
      const profile: any = doc?.data();

      if (profile && profile.isDeleted !== true) {
        this.isOwner = profile.role === 'owner' || profile.role === 'admin' || profile.isAdmin === true;
      }

      // 2. Determine target customer ID
      this.route.params.subscribe(params => {
        const routeId = params['id'];

        if (routeId) {
          // If accessing specific profile, must be Owner
          if (!this.isOwner) {
            this.snackBar.open('Access Denied: Only owners can view other customer profiles.', 'Close', {
              duration: 3000,
              horizontalPosition: 'right',
              verticalPosition: 'top'
            });
            this.router.navigate(['/dashboard']);
            return;
          }
          this.customerId = routeId;
        } else {
          // Accessing own profile
          this.customerId = user.uid;
        }

        this.loadCustomerData();
      });
    });
  }

  loadCustomerData() {
    this.loading = true;

    // Subscribe to customer's real-time changes
    this.firestore.collection('CompanyList').doc(this.customerId).valueChanges({ idField: 'id' }).subscribe((customerDoc: any) => {
      if (!customerDoc || customerDoc.isDeleted === true) {
        this.snackBar.open('Customer not found.', 'Close', { duration: 3000 });
        this.router.navigate(['/master/subscription-management']);
        return;
      }
      this.customer = customerDoc;

      // Calculate missing billing summary properties
      if (this.customer.totalPaymentsReceived === undefined) {
        this.customer.totalPaymentsReceived = 0;
      }

      // If Owner, load complete payment history for this customer
      if (this.isOwner) {
        this.loadPaymentHistory();
      } else {
        this.loading = false;
      }
    }, error => {
      console.error(error);
      this.loading = false;
    });
  }

  loadPaymentHistory() {
    this.firestore
      .collection('subscriptionPayments', ref =>
        ref.where('customerId', '==', this.customerId)
          .orderBy('paymentDate', 'desc')
      )
      .valueChanges({ idField: 'paymentId' })
      .subscribe((payments: any[]) => {
        this.dataSource.data = payments.filter((p: any) => p.isDeleted !== true);
        this.loading = false;
      }, error => {
        console.error('Error loading payment history:', error);
        this.loading = false;
      });
  }

  // Quick configuration of monthly pricing by Owner
  updateMonthlyCharge(newCharge: string) {
    const charge = roundAmount(Number(newCharge));
    if (isNaN(charge) || charge < 0) {
      this.snackBar.open('Invalid amount entered.', 'Close', { duration: 3000 });
      return;
    }

    this.firestore.collection('CompanyList').doc(this.customerId).update({
      monthlyCharge: charge
    }).then(() => {
      this.snackBar.open('Monthly charge updated successfully.', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top'
      });
    }).catch(err => {
      this.snackBar.open(`Error updating monthly charge: ${err.message}`, 'Close', { duration: 3000 });
    });
  }

  openAddPaymentDialog() {
    const dialogRef = this.dialog.open(AddPaymentDialogComponent, {
      width: '460px',
      data: {
        customer: this.customer
      }
    });

    dialogRef.afterClosed().subscribe(updated => {
      if (updated) {
        // Real-time subscription will trigger reload automatically
      }
    });
  }

  openEditPaymentDialog(payment: any) {
    const dialogRef = this.dialog.open(AddPaymentDialogComponent, {
      width: '460px',
      data: {
        customer: this.customer,
        payment: payment
      }
    });

    dialogRef.afterClosed().subscribe(updated => {
      if (updated) {
        // Real-time updates trigger automatically
      }
    });
  }

  async deletePayment(payment: any) {
    if (!confirm(`Are you sure you want to delete this payment record of ₹${payment.paymentAmount}?`)) {
      return;
    }

    try {
      await this.firestore
        .collection('subscriptionPayments')
        .doc(payment.paymentId)
        .update({ isDeleted: true });

      await this.recalculateCustomerStats(this.customerId);

      this.snackBar.open('Payment record deleted successfully.', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top'
      });
    } catch (err: any) {
      console.error('Error deleting payment:', err);
      this.snackBar.open(`Error deleting payment: ${err.message}`, 'Close', { duration: 5000 });
    }
  }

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



  updateSubscriptionStatus(newStatus: string) {
    if (!newStatus) return;

    this.firestore.collection('CompanyList').doc(this.customerId).update({
      subscriptionStatus: newStatus
    }).then(() => {
      this.snackBar.open('Subscription status updated successfully.', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top'
      });
    }).catch(err => {
      console.error(err);
      this.snackBar.open(`Error updating status: ${err.message}`, 'Close', { duration: 3000 });
    });
  }

  // Helper date conversions
  getRemainingDays(endDateTimestamp: any): number {
    const expiryDateTime = this.convertTimestampToDate(endDateTimestamp);
    if (!expiryDateTime) return 0;

    const secureNow = new Date();
    const diffMs = expiryDateTime.getTime() - secureNow.getTime();
    if (diffMs <= 0) return 0;
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
  }

  /**
   * Single source of truth: full datetime comparison.
   * secureNow > expiryDateTime = Expired, regardless of Firestore status field.
   */
  getRemainingTime(endDateTimestamp: any): string {
    const expiryDateTime = this.convertTimestampToDate(endDateTimestamp);
    if (!expiryDateTime) return 'Expired';

    const secureNow = new Date();
    const diffMs = expiryDateTime.getTime() - secureNow.getTime();

    // Full datetime: if current moment is past the expiry moment → Expired
    if (diffMs <= 0) return 'Expired';

    const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

    if (days === 0 && hours === 0) {
      return `${minutes} Minute(s)`;
    } else if (days === 0) {
      return `${hours} Hour(s) ${minutes} Min`;
    } else {
      return `${days} Day(s) ${hours} Hr(s)`;
    }
  }

  getStatusColor(status: string): string {
    switch (status) {
      case 'active':
        return 'bg-light-success text-success';
      case 'expired':
        return 'bg-light-error text-error';
      case 'suspended':
        return 'bg-light-warning text-warning';
      case 'locked':
        return 'bg-light-danger text-danger';
      default:
        return 'bg-light-accent text-accent';
    }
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
}

import { Component, OnInit, ViewChild } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatTableDataSource } from '@angular/material/table';

@Component({
  selector: 'app-subscriptions',
  templateUrl: './subscriptions.component.html',
  styleUrls: ['./subscriptions.component.scss']
})
export class SubscriptionsComponent implements OnInit {
  displayedColumns: string[] = ['srNo', 'companyName', 'userName', 'monthlyCharge', 'startDate', 'endDate', 'remainingDays', 'status', 'actions'];
  dataSource = new MatTableDataSource<any>([]);
  userList: any[] = [];

  // Stats properties
  totalCustomers: number = 0;
  activeCustomers: number = 0;
  expiredCustomers: number = 0;
  expiringSoonCustomers: number = 0;
  monthlyRevenue: number = 0;
  totalRevenueCollected: number = 0;
  pendingRenewals: number = 0;

  @ViewChild(MatPaginator) paginator!: MatPaginator;

  constructor(private firestore: AngularFirestore, private dialog: MatDialog) {}

  ngOnInit(): void {
    this.getSubscriptions();
  }

  getSubscriptions() {
    this.firestore.collection('CompanyList').valueChanges({ idField: 'id' }).subscribe((docs: any[]) => {
      // Filter out admin/owner users and soft-deleted accounts; only keep active client company accounts
      this.userList = docs.filter(doc => doc.isDeleted !== true && doc.email && doc.role !== 'owner' && doc.role !== 'admin' && !doc.isAdmin);
      this.dataSource.data = this.userList;
      this.dataSource.paginator = this.paginator;

      this.calculateStats();
    });

    this.firestore.collection('subscriptionPayments').valueChanges().subscribe((payments: any[]) => {
      this.totalRevenueCollected = payments
        .filter(p => p.isDeleted !== true)
        .reduce((acc, curr) => acc + (Number(curr.paymentAmount) || 0), 0);
    });
  }

  calculateStats() {
    this.totalCustomers = this.userList.length;
    this.activeCustomers = 0;
    this.expiredCustomers = 0;
    this.expiringSoonCustomers = 0;
    this.pendingRenewals = 0;
    let totalMonthlyRevenue = 0;

    const secureNow = new Date();
    const thirtyDaysFromNow = new Date(secureNow.getTime() + 30 * 24 * 60 * 60 * 1000);

    this.userList.forEach(user => {
      const expiryDateTime = this.convertTimestampToDate(user.subscriptionEndDate);

      // Single source of truth: full datetime comparison
      const isExpired = !expiryDateTime || secureNow > expiryDateTime;

      if (isExpired) {
        this.expiredCustomers++;
        this.pendingRenewals++;
      } else {
        // Active
        this.activeCustomers++;
        
        // Expiring soon: active and ends within 30 days
        if (expiryDateTime && expiryDateTime <= thirtyDaysFromNow) {
          this.expiringSoonCustomers++;
        }

        // Revenue calculations (use configured monthlyCharge, fallback to 500)
        const monthlyCharge = user.monthlyCharge !== undefined ? (Number(user.monthlyCharge) || 0) : 500;
        totalMonthlyRevenue += monthlyCharge;
      }
    });

    this.monthlyRevenue = totalMonthlyRevenue;
  }

  applyFilter(filterValue: string) {
    this.dataSource.filter = filterValue.trim().toLowerCase();
  }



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

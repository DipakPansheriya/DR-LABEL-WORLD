import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { TablerIconsModule } from 'angular-tabler-icons';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';

@Component({
  selector: 'app-subscription-expired',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatButtonModule, TablerIconsModule],
  templateUrl: './subscription-expired.component.html',
  styleUrls: ['./subscription-expired.component.scss'],
  providers: [DatePipe]
})
export class SubscriptionExpiredComponent implements OnInit {
  companyName: string = '';
  planName: string = '';
  expiryDate: any = null;

  constructor(
    private firestore: AngularFirestore,
    private afAuth: AngularFireAuth,
    private router: Router,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit(): void {
    this.afAuth.authState.subscribe((user) => {
      if (user) {
        this.firestore.collection('CompanyList').doc(user.uid).valueChanges().subscribe((profile: any) => {
          if (profile) {
            this.companyName = profile.companyName || 'Not Set';
            this.planName = profile.planName || 'Trial Plan';
            this.expiryDate = profile.subscriptionEndDate ? profile.subscriptionEndDate.toDate() : null;
          }
        });
      }
    });
  }

  logout() {
    this.afAuth.signOut().then(() => {
      localStorage.clear();
      this.router.navigate(['/authentication/side-login']);
    });
  }

  contactSupport() {
    window.location.href = `mailto:support@bestlabelhub.com?subject=Subscription Issue - ${this.companyName}`;
  }

  renewSubscription() {
    this.snackBar.open('Subscription renewal request sent to the administrator. We will contact you shortly.', 'Close', {
      duration: 5000,
      horizontalPosition: 'right',
      verticalPosition: 'top',
    });
  }
}

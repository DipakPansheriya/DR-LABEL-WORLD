import { Injectable } from '@angular/core';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import firebase from 'firebase/compat/app';
import moment from 'moment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  constructor(private afAuth: AngularFireAuth, private snackBar: MatSnackBar, private firestore: AngularFirestore, private router: Router) { }

  // Sign in with email and password
  async signIn(email: any, password: any) {
    try {
      const result: any = await this.afAuth.signInWithEmailAndPassword(email, password);

      // Fetch user data from Firestore
      const userDoc = await this.firestore.collection('CompanyList').doc(result.user?.uid).get().toPromise();
      let userData: any = userDoc?.data();

      // Auto-promote designated owner email or domains to owner role and active state
      const emailLower = (email || '').toLowerCase().trim();
      const isOwnerEmail = emailLower === 'dkpasneriya61@gmail.com' || emailLower === 'dkpanseriya61@gmail.com' || emailLower.endsWith('@owner.com') || emailLower.endsWith('@admin.com');

      if (isOwnerEmail && userData && (userData.role !== 'owner' || userData.isDisabled)) {
        await this.firestore.collection('CompanyList').doc(result.user?.uid).update({
          role: 'owner',
          isDisabled: false,
          subscriptionStatus: 'active',
          planName: 'Owner Unlimited Plan',
          planDurationMonths: 1200
        });
        const updatedDoc = await this.firestore.collection('CompanyList').doc(result.user?.uid).get().toPromise();
        userData = updatedDoc?.data();
      }

      if (userData?.isDisabled || userData?.isDeleted === true) {
        this.snackBar.open('This account is not active!!', 'Close', {
          duration: 3000,
          horizontalPosition: 'right',
          verticalPosition: 'top',
        });
        throw new Error("This account is not active.");
      }

      // Check subscription status if user is not owner
      const isOwner = userData?.role === 'owner' || userData?.role === 'admin' || userData?.isAdmin === true;
      if (userData && !isOwner && userData.subscriptionStatus) {
        const secureNow = new Date();

        // Full datetime comparison: secureNow > expiryDateTime means expired
        let isExpiredDate = false;
        let formattedDate = 'unknown date';
        if (userData.subscriptionEndDate) {
          const expiryDateTime: Date = userData.subscriptionEndDate.toDate();
          isExpiredDate = secureNow > expiryDateTime;
          formattedDate = moment(expiryDateTime).format('DD-MMM-YYYY hh:mm A');
        }

        if (userData.subscriptionStatus === 'expired' || userData.subscriptionStatus === 'suspended' || isExpiredDate) {
          // Auto-correct stale status for old/existing users
          if (userData.subscriptionStatus !== 'expired' && userData.subscriptionStatus !== 'suspended') {
            await this.firestore.collection('CompanyList').doc(result.user?.uid).update({
              subscriptionStatus: 'expired'
            });
          }
          localStorage.setItem('authToken', result.user._delegate.accessToken);
          localStorage.setItem('uid', result.user._delegate.uid);
          localStorage.setItem('userEmail', result.user._delegate.email);
          this.router.navigate(['/authentication/subscription-expired']);

          this.snackBar.open(`Your subscription expired on ${formattedDate}. Please renew to continue.`, 'Close', {
            duration: 5000,
            horizontalPosition: 'right',
            verticalPosition: 'top',
          });
          return result;
        }
      }

      localStorage.setItem('authToken', result.user._delegate.accessToken);
      localStorage.setItem('uid', result.user._delegate.uid);
      localStorage.setItem('userEmail', result.user._delegate.email);

      if (isOwner) {
        this.router.navigate(['/master/subscription-management']);
      } else {
        this.router.navigate(['/master/product']);
      }

      this.snackBar.open('Login successful', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });
      return result;
    } catch (error) {
      console.error("Error signing in", error);
      this.snackBar.open(`${error}`, 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });
      throw error;
    }
  }

  async signUp(signUpData: any) {
    try {
      const result: any = await this.afAuth.createUserWithEmailAndPassword(signUpData.email, signUpData.password);

      const now = new Date();
      const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      const emailLower = (signUpData.email || '').toLowerCase().trim();
      const isOwnerEmail = emailLower === 'dkpasneriya61@gmail.com' || emailLower === 'dkpanseriya61@gmail.com' || emailLower.endsWith('@owner.com') || emailLower.endsWith('@admin.com');
      const assignedRole = isOwnerEmail ? 'owner' : 'user';
      const isDisabledState = isOwnerEmail ? false : true;

      await this.firestore.collection('CompanyList').doc(result.user?.uid).set({
        email: signUpData.email,
        password: signUpData.password,
        firstName: signUpData.firstName,
        lastName: signUpData.lastName,
        companyName: signUpData.companyName,
        mobileNo: signUpData.mobileNo,
        isDisabled: isDisabledState,
        role: assignedRole,
        subscriptionStartDate: isOwnerEmail ? firebase.firestore.Timestamp.fromDate(now) : null,
        subscriptionEndDate: isOwnerEmail ? firebase.firestore.Timestamp.fromDate(thirtyDaysFromNow) : null,
        subscriptionStatus: isOwnerEmail ? 'active' : 'expired',
        planName: isOwnerEmail ? 'Owner Unlimited' : 'Custom Subscription',
        planDurationMonths: isOwnerEmail ? 1200 : 0,
        monthlyCharge: isOwnerEmail ? 0 : 500,
        totalPaymentsReceived: 0,
        lastPaymentDate: null,
        isDeleted: false
      });

      this.snackBar.open(`Account created: ${result.user._delegate.email}`, 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });
      return result;
    } catch (error) {
      this.snackBar.open(`${error}`, 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });
      throw error;
    }
  }

  // Sign out
  async signOut() {
    await this.afAuth.signOut();
  }

  // Sign in with Google
  async googleSignIn() {
    try {
      const result = await this.afAuth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
      return result;
    } catch (error) {
      console.error("Error with Google sign in", error);
      throw error;
    }
  }

  // Forgot Password
  async forgotPassword(email: any) {
    try {
      await this.afAuth.sendPasswordResetEmail(email);
      this.snackBar.open('Password reset email sent. Please check your inbox.', 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });
    } catch (error) {
      console.error('Error sending password reset email', error);
      this.snackBar.open(`Failed to send password reset email: ${error}`, 'Close', {
        duration: 3000,
        horizontalPosition: 'right',
        verticalPosition: 'top',
      });
      throw error;
    }
  }

}

import { Injectable } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { Router } from '@angular/router';
import { BehaviorSubject, firstValueFrom, interval, Subscription } from 'rxjs';
import moment from 'moment';
import firebase from 'firebase/compat/app';

@Injectable({
  providedIn: 'root'
})
export class SubscriptionService {
  private subscriptionData$ = new BehaviorSubject<any>(null);
  public currentSubscription$ = this.subscriptionData$.asObservable();

  private warningMessage$ = new BehaviorSubject<string>('');
  public warning$ = this.warningMessage$.asObservable();

  private secureOffset: number = 0;
  private validationTimerSub: Subscription | null = null;

  constructor(
    private firestore: AngularFirestore,
    private afAuth: AngularFireAuth,
    private router: Router
  ) {
    this.initSessionCheck();
  }

  // Initialize and listen to current user's profile
  private initSessionCheck() {
    this.afAuth.authState.subscribe(async (user) => {
      if (user) {
        const uid = user.uid;

        // Calculate secure clock offset against server timestamp
        try {
          await this.firestore.collection('CompanyList').doc(uid).update({
            lastActive: firebase.firestore.FieldValue.serverTimestamp()
          });
          const doc = await this.firestore.collection('CompanyList').doc(uid).get({ source: 'server' }).toPromise();
          const data: any = doc?.data();
          if (data && data.lastActive) {
            const serverTime = data.lastActive.toDate().getTime();
            this.secureOffset = serverTime - Date.now();
          }
        } catch (e) {
          console.warn('Failed to calculate secure server timestamp offset', e);
        }

        // Subscribe to real-time changes
        this.firestore.collection('CompanyList').doc(uid).valueChanges().subscribe((profile: any) => {
          if (profile && profile.isDeleted !== true) {
            // Check if subscription fields are missing, and if so, auto-initialize default trial plan (backward compatibility)
            if (!profile.subscriptionStatus) {
              this.initializeDefaultSubscription(uid, profile);
              return;
            }

            this.subscriptionData$.next(profile);
            this.validateSubscriptionState(uid, profile);
            
            // Set up background continuous validation
            if (this.validationTimerSub) {
              this.validationTimerSub.unsubscribe();
            }
            this.validationTimerSub = interval(60000).subscribe(() => {
              const currentProfile = this.subscriptionData$.getValue();
              if (currentProfile) {
                this.validateSubscriptionState(uid, currentProfile);
              }
            });
          } else if (profile && profile.isDeleted === true) {
            this.subscriptionData$.next(null);
            this.warningMessage$.next('');
          }
        });
      } else {
        if (this.validationTimerSub) {
          this.validationTimerSub.unsubscribe();
          this.validationTimerSub = null;
        }
        this.subscriptionData$.next(null);
        this.warningMessage$.next('');
      }
    });
  }

  private async initializeDefaultSubscription(uid: string, profile: any) {
    const now = new Date();
    const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const updates = {
      subscriptionStartDate: firebase.firestore.Timestamp.fromDate(now),
      subscriptionEndDate: firebase.firestore.Timestamp.fromDate(thirtyDaysFromNow),
      subscriptionStatus: 'active',
      planName: 'Custom Subscription',
      planDurationMonths: 1,
      role: profile.role || 'user'
    };

    await this.firestore.collection('CompanyList').doc(uid).update(updates);
  }

  // Get secure current date (tamper proof)
  public getSecureDate(): Date {
    return new Date(Date.now() + this.secureOffset);
  }

  // Real-time checks — uses full datetime as single source of truth
  private validateSubscriptionState(uid: string, profile: any) {
    if (profile.role === 'owner' || profile.role === 'admin' || profile.isAdmin === true) {
      this.warningMessage$.next('');
      return;
    }

    // Full datetime comparison: current datetime vs exact expiry datetime
    const secureNow = this.getSecureDate();
    const expiryDateTime: Date | null = profile.subscriptionEndDate
      ? profile.subscriptionEndDate.toDate()
      : null;

    const status = profile.subscriptionStatus;

    // Determine expiry using full datetime — secureNow > expiryDateTime means expired
    const isDateExpired = !expiryDateTime || secureNow > expiryDateTime;
    const isStatusExpired = status === 'expired' || status === 'suspended' || status === 'locked';
    const isExpired = isStatusExpired || isDateExpired;

    if (isDateExpired && !isStatusExpired) {
      // Auto-correct stale 'active' status in Firestore for old/existing users
      this.firestore.collection('CompanyList').doc(uid).update({
        subscriptionStatus: 'expired'
      });
    }

    if (isExpired) {
      this.warningMessage$.next('');
      if (this.router.url !== '/authentication/subscription-expired') {
        this.router.navigate(['/authentication/subscription-expired']);
      }
      return;
    }

    // Subscription is active — calculate remaining time for warning banner
    const formattedDate = moment(expiryDateTime).format('DD-MMM-YYYY hh:mm A');
    const diffMs = expiryDateTime!.getTime() - secureNow.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    const diffDays = diffMs / (1000 * 60 * 60 * 24);

    if (diffDays <= 1) {
      // Less than 1 day: show hours
      const hours = Math.floor(diffHours);
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      if (hours === 0) {
        this.warningMessage$.next(`Your subscription expires in ${minutes} minute(s) (${formattedDate}).`);
      } else {
        this.warningMessage$.next(`Your subscription expires in ${hours} hour(s) ${minutes} minute(s) (${formattedDate}).`);
      }
    } else if (diffDays <= 2) {
      this.warningMessage$.next(`Your subscription will expire tomorrow (${formattedDate}).`);
    } else if (diffDays <= 30) {
      this.warningMessage$.next(`Your subscription will expire on ${formattedDate}.`);
    } else {
      this.warningMessage$.next('');
    }
  }

  // Method to check if current route access is permitted — full datetime comparison
  public async canAccess(): Promise<boolean> {
    let profile = this.subscriptionData$.getValue();
    let uid = '';

    if (!profile) {
      const user = await firstValueFrom(this.afAuth.authState);
      if (!user) {
        return false;
      }
      uid = user.uid;
      // Get current profile
      const doc = await this.firestore.collection('CompanyList').doc(uid).get().toPromise();
      profile = doc?.data();
    }

    if (!profile || profile.isDeleted === true) return false;

    // Check role bypass
    if (profile.role === 'owner' || profile.role === 'admin' || profile.isAdmin === true) {
      return true;
    }

    // Initialize if missing
    if (!profile.subscriptionStatus) {
      if (!uid) {
        const user = await firstValueFrom(this.afAuth.authState);
        if (user) uid = user.uid;
      }
      if (uid) await this.initializeDefaultSubscription(uid, profile);
      return true;
    }

    const secureNow = this.getSecureDate();
    const expiryDateTime: Date | null = profile.subscriptionEndDate
      ? profile.subscriptionEndDate.toDate()
      : null;

    const status = profile.subscriptionStatus;

    // Status-based block (suspended, locked, manually expired)
    if (status === 'suspended' || status === 'locked') {
      return false;
    }

    // Full datetime check: secureNow > expiryDateTime means expired
    const isDateExpired = !expiryDateTime || secureNow > expiryDateTime;

    if (isDateExpired) {
      // Auto-correct stale status for old/existing users
      if (status !== 'expired') {
        if (!uid) {
          const user = await firstValueFrom(this.afAuth.authState);
          if (user) uid = user.uid;
        }
        if (uid) {
          await this.firestore.collection('CompanyList').doc(uid).update({
            subscriptionStatus: 'expired'
          });
        }
      }
      return false;
    }

    // status === 'expired' in DB but date is still future → treat as active
    // (edge case: manually overridden; date is authoritative)
    return true;
  }
}

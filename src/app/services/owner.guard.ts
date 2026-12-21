import { Injectable } from '@angular/core';
import { CanActivate, ActivatedRouteSnapshot, RouterStateSnapshot, Router } from '@angular/router';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { firstValueFrom } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class OwnerGuard implements CanActivate {
  constructor(
    private afAuth: AngularFireAuth,
    private firestore: AngularFirestore,
    private router: Router
  ) { }

  async canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Promise<boolean> {
    const user = await firstValueFrom(this.afAuth.authState);
    if (!user) {
      this.router.navigate(['/authentication/side-login']);
      return false;
    }

    const doc = await this.firestore.collection('CompanyList').doc(user.uid).get().toPromise();
    const profile: any = doc?.data();

    // Check if the user is active and is the owner (role === 'owner') or other admin flags
    if (profile && profile.isDeleted !== true && (profile.role === 'owner' || profile.role === 'admin' || profile.isAdmin === true)) {
      return true;
    }

    // Redirect normal users to /dashboard (which redirects to /master/product)
    this.router.navigate(['/dashboard']);
    return false;
  }
}

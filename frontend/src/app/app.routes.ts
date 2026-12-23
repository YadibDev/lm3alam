import { Routes } from '@angular/router';
import { authGuard, guestGuard, incompleteProfileGuard } from './auth/auth.guard';
import { Account } from './pages/account/account';
import { Login } from './pages/login/login';
import { Welcome } from './pages/welcome/welcome';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', title: 'Connexion · maalem', component: Login, canActivate: [guestGuard] },
  {
    path: 'welcome',
    title: 'Votre profil · maalem',
    component: Welcome,
    canActivate: [incompleteProfileGuard],
  },
  { path: 'account', title: 'Mon compte · maalem', component: Account, canActivate: [authGuard] },
  { path: '**', redirectTo: 'login' },
];

import { Routes } from '@angular/router';
import { authGuard } from './auth/auth.guard';
import { Account } from './pages/account/account';
import { Login } from './pages/login/login';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', component: Login },
  { path: 'account', component: Account, canActivate: [authGuard] },
  { path: '**', redirectTo: 'login' },
];

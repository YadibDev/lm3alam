import { Routes } from '@angular/router';

import { SoonPage } from './base/soon-page';

export const routes: Routes = [
  // person 3: the normal user
  { path: '', loadComponent: () => import('./user/home/home-page').then((m) => m.HomePage), title: 'maalem' },
  {
    path: 'new/:trade',
    loadComponent: () => import('./user/new-job/new-job-page').then((m) => m.NewJobPage),
    title: 'Nouvelle demande · maalem',
  },
  {
    path: 'jobs/:id/offers',
    loadComponent: () => import('./user/offers/offers-page').then((m) => m.OffersPage),
    title: 'Offres · maalem',
  },
  {
    path: 'jobs/:id',
    loadComponent: () => import('./user/job/job-page').then((m) => m.JobPage),
    title: 'Ma demande · maalem',
  },

  // STAND-IN for person 1's login page
  { path: 'login', loadComponent: () => import('./base/login-page').then((m) => m.LoginPage), title: 'Se connecter · maalem' },

  // STAND-INS: pages of the others (docs/stand-ins.md)
  { path: 'account', component: SoonPage, data: { active: 'jobs' }, title: 'Mon compte · maalem' },
  { path: 'maalems/:id', component: SoonPage, title: 'Maalem · maalem' },
  { path: 'maalem', component: SoonPage, title: 'Espace maalem · maalem' },
  { path: 'maalem/**', component: SoonPage, title: 'Espace maalem · maalem' },
  { path: 'bouch3ayb', component: SoonPage, data: { active: 'bouch3ayb' }, title: 'Bouch3ayb · maalem' },
  { path: 'ar', component: SoonPage, title: 'العربية · maalem' },
  { path: '**', component: SoonPage, data: { notFound: true }, title: 'maalem' },
];

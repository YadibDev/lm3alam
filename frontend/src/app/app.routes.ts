import { Routes } from '@angular/router';

import { SoonPage } from './base/soon-page';
import { setLanguage } from './texts/texts';

export const routes: Routes = [
  // person 3: the normal user. A `title` is a key of texts.titles (base/page-titles.ts).
  { path: '', loadComponent: () => import('./user/home/home-page').then((m) => m.HomePage), title: 'home' },
  {
    path: 'new/:trade',
    loadComponent: () => import('./user/new-job/new-job-page').then((m) => m.NewJobPage),
    title: 'newJob',
  },
  {
    path: 'jobs/:id/offers',
    loadComponent: () => import('./user/offers/offers-page').then((m) => m.OffersPage),
    title: 'offers',
  },
  {
    path: 'jobs/:id',
    loadComponent: () => import('./user/job/job-page').then((m) => m.JobPage),
    title: 'job',
  },

  // The page that presents maalem to new visitors
  {
    path: 'welcome',
    loadComponent: () => import('./landing/landing-page').then((m) => m.LandingPage),
    title: 'maalem',
  },

  // STAND-IN for person 1's login page
  { path: 'login', loadComponent: () => import('./base/login-page').then((m) => m.LoginPage), title: 'login' },

  // STAND-INS: pages of the others (docs/stand-ins.md)
  { path: 'account', component: SoonPage, data: { active: 'jobs' }, title: 'account' },
  { path: 'maalems/:id', component: SoonPage, title: 'maalemProfile' },
  { path: 'maalem', component: SoonPage, title: 'maalemSpace' },
  { path: 'maalem/**', component: SoonPage, title: 'maalemSpace' },

  // A link to a language (/ar, /fr) chooses it and opens the home page.
  {
    path: 'ar',
    redirectTo: () => {
      setLanguage('ar');
      return '/';
    },
  },
  {
    path: 'fr',
    redirectTo: () => {
      setLanguage('fr');
      return '/';
    },
  },
  { path: '**', component: SoonPage, data: { notFound: true }, title: 'home' },
];

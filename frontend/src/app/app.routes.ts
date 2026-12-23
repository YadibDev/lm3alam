import { Routes } from '@angular/router';

import {
  authGuard,
  finishProfileGuard,
  guestGuard,
  incompleteProfileGuard,
} from './auth/auth.guard';
import { SoonPage } from './base/soon-page';
import { visitorGuard } from './base/visitor-guard';
import { setLanguage } from './texts/texts';

/** The pages for everyone. A user who has not filled the profile form yet is sent to it first. */
const pages: Routes = [
  // person 4: the page that presents maalem to visitors. Someone signed in goes to /home.
  {
    path: '',
    pathMatch: 'full',
    canActivate: [visitorGuard],
    loadComponent: () => import('./landing/landing-page').then((m) => m.LandingPage),
    title: 'maalem',
  },

  // person 3: the normal user. A `title` is a key of texts.titles (base/page-titles.ts).
  {
    path: 'home',
    loadComponent: () => import('./user/home/home-page').then((m) => m.HomePage),
    title: 'home',
  },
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
    path: 'about',
    loadComponent: () => import('./landing/landing-page').then((m) => m.LandingPage),
    title: 'maalem',
  },

  // person 1: the account
  {
    path: 'account',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/account/account').then((m) => m.Account),
    title: 'account',
  },

  // The maalem side: jobs near the maalem and their offers. On a phone, `:id` is a page of its own.
  ...(['maalem', 'maalem/jobs/:id', 'maalem/applications', 'maalem/applications/:id'] as const).map(
    (path) => ({
      path,
      loadComponent: () => import('./maalem/maalem-page').then((m) => m.MaalemPage),
      data: { tab: path.includes('applications') ? 'applications' : 'jobs' },
      title: 'maalemSpace',
    }),
  ),

  {
    path: 'maalem/earnings',
    loadComponent: () => import('./maalem/earnings-page').then((m) => m.EarningsPage),
    title: 'maalemSpace',
  },
  { path: 'maalem/**', redirectTo: '/maalem' }, // stay on the maalem side

  // person 1: the public profile of a maalem
  {
    path: 'maalems/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/maalem-profile/maalem-profile').then((m) => m.MaalemProfile),
    title: 'maalemProfile',
  },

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

export const routes: Routes = [
  // person 1: the login. A `title` is a key of texts.titles.
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
    title: 'login',
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
    data: { register: true },
    title: 'register',
  },
  {
    path: 'welcome',
    canActivate: [incompleteProfileGuard],
    loadComponent: () => import('./pages/welcome/welcome').then((m) => m.Welcome),
    title: 'welcome',
  },
  { path: '', canActivateChild: [finishProfileGuard], children: pages },
];

import { Component } from '@angular/core';

/** The yellow tape of the home page beside (or above, on a phone) the page's own content. */
@Component({
  selector: 'app-auth-frame',
  styleUrl: './auth-frame.css',
  template: `
    <header class="tape">
      <p class="logo" translate="no">maalem</p>
      <p class="slogan">Le bon maalem, au prix que vous acceptez.</p>
      <p class="slogan-ar" lang="ar" dir="rtl">المعلّم المناسب، بالثمن الذي تقبله.</p>
    </header>
    <main>
      <div class="content"><ng-content /></div>
    </main>
  `,
})
export class AuthFrame {}

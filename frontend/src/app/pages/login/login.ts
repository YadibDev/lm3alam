import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
})
export class Login {
  private readonly route = inject(ActivatedRoute);

  readonly errorMessage = this.getErrorMessage();

  private getErrorMessage(): string | null {
    switch (this.route.snapshot.queryParamMap.get('error')) {
      case 'email_conflict':
        return 'This Google email is already linked to another account.';
      case 'identity':
        return 'Google could not verify your account. Please try again.';
      case 'oauth':
        return 'Google sign-in could not be completed. Please try again.';
      default:
        return null;
    }
  }
}

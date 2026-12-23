import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthFrame } from '../../auth-frame/auth-frame';

@Component({
  imports: [AuthFrame],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {
  private readonly route = inject(ActivatedRoute);

  readonly errorMessage = this.getErrorMessage();

  private getErrorMessage(): string | null {
    switch (this.route.snapshot.queryParamMap.get('error')) {
      case 'email_conflict':
        return 'Cette adresse Google est déjà liée à un autre compte.';
      case 'identity':
        return 'Google n’a pas pu vérifier votre compte. Réessayez.';
      case 'oauth':
        return 'La connexion avec Google n’a pas abouti. Réessayez.';
      default:
        return null;
    }
  }
}

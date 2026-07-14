import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from './auth.service';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  isSubmitting = signal(false);
  errorMessage = signal<string | null>(null);

  loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  onSubmit(): void {
    if (this.loginForm.invalid) {
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    const credentials = this.loginForm.getRawValue() as { email: string; password: string; };

    this.authService.login(credentials)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (response) => {
          console.log('Login successful!', response);

          const userPayload = {
            ...response.user,
            id: response.user.id || response.user._id
          };

          const { role, status } = userPayload;
          if (role === 'admin') {
            this.router.navigate(['/admin']);
          } else if (role === 'courier') {
            this.router.navigate(['/courier-dashboard']);
          } else if (role === 'store-owner') {
            if (status !== 'approved') {
              this.router.navigate(['/pending-approval']);
            } else {
              this.router.navigate(['/store-dashboard']);
            }
          } else {
            this.router.navigate(['/']);
          }
        },
        error: (error) => {
          this.errorMessage.set(error.error?.message || 'Login failed. Please check your credentials.');
          console.error('Login failed:', error);
        },
      });
  }
}
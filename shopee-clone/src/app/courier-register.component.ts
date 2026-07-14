import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-courier-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="flex items-center justify-center min-h-screen bg-gray-100">
      <div class="w-full max-w-md p-8 space-y-6 bg-white rounded-lg shadow-md">
        <h2 class="text-2xl font-bold text-center text-gray-900">Become a Courier</h2>
        <form [formGroup]="registerForm" (ngSubmit)="onSubmit()" class="space-y-6">
          <div>
            <label for="name" class="block text-sm font-medium text-gray-700">Full Name</label>
            <input id="name" type="text" formControlName="name" required
                   class="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:ring-orange-500 focus:border-orange-500">
          </div>
          <div>
            <label for="email" class="block text-sm font-medium text-gray-700">Email address</label>
            <input id="email" type="email" formControlName="email" required
                   class="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:ring-orange-500 focus:border-orange-500">
          </div>
          <div>
            <label for="password" class="block text-sm font-medium text-gray-700">Password</label>
            <input id="password" type="password" formControlName="password" required
                   class="w-full px-3 py-2 mt-1 border border-gray-300 rounded-md shadow-sm focus:ring-orange-500 focus:border-orange-500">
          </div>

          @if (errorMessage()) {
            <div class="p-3 text-sm text-red-700 bg-red-100 rounded-md">{{ errorMessage() }}</div>
          }

          <div>
            <button type="submit" [disabled]="registerForm.invalid || isSubmitting()"
                    class="w-full px-4 py-2 font-medium text-white bg-orange-600 rounded-md hover:bg-orange-700 disabled:bg-gray-400">
              @if (isSubmitting()) { <span>Creating account...</span> } @else { <span>Sign Up as Courier</span> }
            </button>
          </div>
        </form>
        <p class="text-sm text-center text-gray-600">
          Already have an account? <a routerLink="/login" class="font-medium text-orange-600 hover:text-orange-500">Sign in</a>
        </p>
      </div>
    </div>
  `,
})
export class CourierRegisterComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);

  isSubmitting = signal(false);
  errorMessage = signal<string | null>(null);

  registerForm = this.fb.group({
    name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  onSubmit(): void {
    if (this.registerForm.invalid) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    const credentials = this.registerForm.getRawValue() as { name: string; email: string; password: string; };
    this.authService.registerCourier(credentials)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => this.router.navigate(['/courier-dashboard']),
        error: (err) => {
          let message = 'Registration failed. Please try again.';
          if (err.status === 0) {
            message = 'Could not connect to the server. Please ensure it is running.';
          } else if (err.error?.message) {
            message = err.error.message;
          }
          this.errorMessage.set(message);
        },
      });
  }
}
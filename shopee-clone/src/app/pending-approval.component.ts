import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-pending-approval',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="text-center bg-white p-12 rounded-lg shadow-md">
      <h1 class="text-3xl font-bold text-orange-500 mb-4">Request Submitted!</h1>
      <p class="text-lg text-gray-700">Your request to become a seller is currently under review.</p>
      <p class="text-gray-600 mt-2">You will be notified once a decision has been made. Thank you for your patience.</p>
      <a routerLink="/" class="mt-8 inline-block px-6 py-3 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300">Return to Home</a>
    </div>
  `,
})
export class PendingApprovalComponent {}
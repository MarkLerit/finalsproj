import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-order-confirmation',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="text-center bg-white p-12 rounded-lg shadow-md">
      <h1 class="text-3xl font-bold text-green-600 mb-4">Thank You!</h1>
      <p class="text-lg text-gray-700">Your order has been placed successfully.</p>
      <a routerLink="/" class="mt-8 inline-block px-6 py-3 bg-orange-500 text-white rounded-md hover:bg-orange-600">Continue Shopping</a>
    </div>
  `,
})
export class OrderConfirmationComponent {}
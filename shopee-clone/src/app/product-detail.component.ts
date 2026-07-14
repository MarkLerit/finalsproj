import { Component } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="bg-white p-8 rounded-lg shadow-md">
      <h1 class="text-3xl font-bold mb-4">Product Detail Page</h1>
      <p class="text-lg">Displaying details for Product ID: <span class="font-semibold text-orange-500">{{ productId }}</span></p>
      <a routerLink="/" class="text-orange-500 hover:underline mt-6 inline-block">&larr; Back to Home</a>
    </div>
  `,
})
export class ProductDetailComponent {
  productId: string | null = null;

  constructor(private route: ActivatedRoute) {
    this.productId = this.route.snapshot.paramMap.get('id');
  }
}
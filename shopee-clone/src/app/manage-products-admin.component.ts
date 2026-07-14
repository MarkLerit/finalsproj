import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-manage-products-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './manage-products-admin.component.html',
})
export class ManageProductsAdminComponent implements OnInit {
  products: any[] = [];
  filteredProducts: any[] = [];
  searchTerm = '';
  sortBy = 'name';
  sortDirection = 'asc';

  private readonly productsApiUrl = `${inject(API_URL)}/api/products`;
  private readonly adminApiUrl = `${inject(API_URL)}/api/admin/products`;

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.http.get<any[]>(this.productsApiUrl).subscribe({
      next: (data) => {
        this.products = data;
        this.applyFiltersAndSorting(); // This line correctly populates filteredProducts
      },
      error: (err) => console.error('Failed to load products', err),
    });
  }

  applyFiltersAndSorting(): void {
    let products = [...this.products];

    // Search
    if (this.searchTerm) {
      products = products.filter((p) =>
        p.name.toLowerCase().includes(this.searchTerm.toLowerCase())
      );
    }

    // Sort
    products.sort((a, b) => {
      const valA = a[this.sortBy];
      const valB = b[this.sortBy];
      let comparison = 0;

      if (valA > valB) {
        comparison = 1;
      } else if (valA < valB) {
        comparison = -1;
      }

      return this.sortDirection === 'desc' ? comparison * -1 : comparison;
    });

    this.filteredProducts = products;
  }

  onSearchChange(): void {
    this.applyFiltersAndSorting();
  }

  onSortChange(): void {
    this.applyFiltersAndSorting();
  }

  updateProductStatus(productId: string, status: string): void {
    this.http
      .put(`${this.adminApiUrl}/${productId}/status`, { status })
      .subscribe({
        next: () => {
          console.log(`Product ${productId} status updated to ${status}`);
          this.loadProducts(); // Refresh list
        },
        error: (err) => console.error('Failed to update product status', err),
      });
  }

  deleteProduct(productId: string): void {
    if (confirm('Are you sure you want to permanently delete this product?')) {
      this.http.delete(`${this.productsApiUrl}/${productId}`).subscribe({
        next: () => {
          console.log(`Product ${productId} deleted.`);
          this.loadProducts(); // Refresh list
        },
        error: (err) => console.error('Failed to delete product', err),
      });
    }
  }
}
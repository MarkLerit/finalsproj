import { Component, effect, inject, signal, computed } from '@angular/core';
import { RouterLink, RouterOutlet, Router, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { API_URL } from './api-url.token';
import { toSignal } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-store-dashboard',
  standalone: true,
  imports: [RouterLink, RouterOutlet, RouterLinkActive, CommonModule],
  templateUrl: './store-dashboard.component.html',
})
export class StoreDashboardComponent {
  public readonly apiUrl = inject(API_URL);
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  public readonly router = inject(Router);

  private readonly currentUser = toSignal(this.authService.currentUser$, {
    initialValue: this.authService.currentUserValue
  });

  // Template State Streams (Set to public so template can read them flawlessly)
  public readonly selectedCategory = signal<string>('All');
  public readonly categories = signal<string[]>(['All', 'Clothing', 'Electronics', 'Home', 'Groceries']);

  public readonly myProducts = signal<any[]>([]); 
  public readonly vendorName = signal('');
  public readonly isLoading = signal(true);
  public readonly stats = signal({ totalRevenue: 0, pendingBalance: 0 });
  public readonly pendingOrdersCount = signal(0);

  /**
   * Computed product stream that filters items by selection
   */
  public readonly filteredProducts = computed(() => {
    const products = this.myProducts();
    const activeFilter = this.selectedCategory();

    if (activeFilter === 'All') {
      return products;
    }

    return products.filter(p => p.category?.toLowerCase() === activeFilter.toLowerCase());
  });

  constructor() {
    effect(() => {
      const user = this.currentUser();
      if (user) {
        this.vendorName.set(user.name || user.username || 'Siyapi Vendor');
        this.loadVendorData(user.id);
      } else {
        this.isLoading.set(false);
      }
    });
  }

  private loadVendorData(userId: string): void {
    this.isLoading.set(true);
    this.loadVendorProducts(userId);
    this.loadVendorStats(userId);
    this.loadPendingOrders(userId);
  }

  private loadVendorProducts(userId: string): void {
    this.http.get<any[]>(`${this.apiUrl}/api/products?ownerId=${userId}`).subscribe({
      next: (products) => {
        this.myProducts.set(products);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load vendor products:', err);
        this.isLoading.set(false);
      }
    });
  }

  private loadVendorStats(userId: string): void {
    this.http.get<any>(`${this.apiUrl}/api/vendor/${userId}/stats`).subscribe(stats => {
      this.stats.set(stats);
    });
  }

  private loadPendingOrders(userId: string): void {
    this.http.get<any[]>(`${this.apiUrl}/api/orders/vendor/${userId}`).subscribe({
      next: (products) => {
        const pending = products.filter(p => p.status === 'Ready for Pickup' || p.status === 'Processing');
        this.pendingOrdersCount.set(pending.length);
      },
      error: (err) => {
        console.error('Failed to load vendor products:', err);
      }
    });
  }
}
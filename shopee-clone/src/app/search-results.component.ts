import { Component, OnInit, OnDestroy, PLATFORM_ID, ChangeDetectorRef, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule, DecimalPipe } from '@angular/common'; 
import { FormsModule } from '@angular/forms'; // <-- Added for sorting dropdown binding
import { CartService } from './cart.service';
import { AuthService } from './auth.service';
import { ChatService } from './chat.service';
import { Subscription } from 'rxjs';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-search-results',
  standalone: true,
  imports: [CommonModule, RouterLink, DecimalPipe, FormsModule], // Added DecimalPipe & FormsModule
  templateUrl: './search-results.component.html',
})
export class SearchResultsComponent implements OnInit, OnDestroy {
  searchTerm: string = '';
  products: any[] = [];
  filteredProducts: any[] = [];
  sortBy: string = 'default'; // New tracking property
  showAuthWarningModal = false;
  selectedProduct: any = null; 
  
  protected readonly apiUrl = inject(API_URL);
  private readonly platformId = inject(PLATFORM_ID); // Fixed: Safe Injection Function
  private querySub: Subscription | undefined;

  constructor(
    private route: ActivatedRoute,
    private http: HttpClient,
    private cartService: CartService,
    private authService: AuthService,
    private chatService: ChatService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.querySub = this.route.queryParams.subscribe(params => {
      this.searchTerm = params['q'] || '';
      const ownerId = params['ownerId'] as string | undefined;
      const category = params['category'] as string | undefined;

      if (isPlatformBrowser(this.platformId)) {
        this.loadProducts(ownerId, category);
      }
    });
  }

  ngOnDestroy(): void {
    this.querySub?.unsubscribe();
  }

  loadProducts(ownerId?: string, category?: string): void {
    let url = `${this.apiUrl}/api/products`;
    const queryParams = new URLSearchParams();

    if (ownerId) {
      queryParams.append('ownerId', ownerId);
    }
    if (category) {
      queryParams.append('category', category);
    }

    if (queryParams.toString()) {
      url += `?${queryParams.toString()}`;
    }

    this.http.get<any[]>(url).subscribe({
      next: (products) => {
        this.products = products.filter(p => !p.status || p.status === 'active');
        this.applyFiltersAndSorting();
      },
      error: (err) => {
        console.error('Failed to load products:', err);
        this.filteredProducts = [];
        this.cdr.detectChanges();
      }
    });
  }

  applyFiltersAndSorting(): void {
    const searchWords = this.searchTerm.toLowerCase().split(' ').filter(word => word.length > 0);
    let result = [...this.products];

    // 1. Filter
    if (searchWords.length > 0) {
      result = result.filter(p => {
        const productNameLower = p.name.toLowerCase();
        return searchWords.every(word => productNameLower.includes(word));
      });
    }

    // 2. Sort
    if (this.sortBy === 'az') {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else if (this.sortBy === 'za') {
      result.sort((a, b) => b.name.localeCompare(a.name));
    } else if (this.sortBy === 'dateAdded') {
      result.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    } else if (this.sortBy === 'dateModified') {
      result.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
    } else if (this.sortBy === 'mostBuy') {
      result.sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
    } else if (this.sortBy === 'mostReviewed') {
      result.sort((a, b) => (b.reviewCount || 0) - (a.reviewCount || 0));
    }

    this.filteredProducts = result;
    this.cdr.detectChanges();
  }

  onSortChange(): void {
    this.applyFiltersAndSorting();
  }

  addToCart(product: any): void {
    if (this.authService.currentUserValue) {
      this.cartService.addToCart(product);
      alert(`${product.name} has been added to your cart!`);
    } else {
      this.showAuthWarningModal = true;
    }
  }

  openProductModal(product: any): void {
    this.selectedProduct = product;
  }

  closeProductModal(): void {
    this.selectedProduct = null;
  }

  closeAuthWarningModal(): void {
    this.showAuthWarningModal = false;
  }

  chatWithVendor(vendorId: string) {
    if (!this.authService.currentUserValue) {
      this.showAuthWarningModal = true;
      this.closeProductModal();
      return;
    }
    if (vendorId) {
      this.chatService.startOrGetConversation(vendorId);
      this.closeProductModal();
    }
  }
}
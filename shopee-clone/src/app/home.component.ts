import { Component, OnInit, PLATFORM_ID, ChangeDetectorRef, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CartService } from './cart.service';
import { AuthService } from './auth.service';
import { ChatService } from './chat.service';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, CommonModule, DecimalPipe, FormsModule],
  templateUrl: './home.component.html',
})
export class HomeComponent implements OnInit {
  products: any[] = [];
  filteredProducts: any[] = [];
  categories: string[] = []; 
  selectedCategory: string = ''; 
  sortBy: string = 'default'; // New tracking property
  selectedProduct: any = null;
  searchTerm: string = '';
  showAuthWarningModal = false;
  
  protected readonly apiUrl = inject(API_URL);
  private readonly platformId = inject(PLATFORM_ID);

  constructor(
    private http: HttpClient,
    private cartService: CartService,
    private router: Router,
    private authService: AuthService,
    private chatService: ChatService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => {
        this.loadProducts();
      }, 0);
    }
  }

  loadProducts(): void {
    this.http.get<any[]>(`${this.apiUrl}/api/products`).subscribe({
      next: (data) => {
        this.products = data.filter(p => !p.status || p.status === 'active');
        
        const uniqueCategories = new Set<string>();
        this.products.forEach(p => {
          if (p.category && p.category.trim() !== '') {
            uniqueCategories.add(p.category.trim());
          }
        });
        this.categories = Array.from(uniqueCategories);

        this.applyFilters();
        this.cdr.detectChanges(); 
      },
      error: (err) => {
        console.error('Automatic background home sync failed:', err);
      }
    });
  }

  applyFilters(): void {
    // 1. Filter
    let result = this.products.filter(product => {
      const matchesSearch = product.name.toLowerCase().includes(this.searchTerm.toLowerCase());
      const matchesCategory = this.selectedCategory ? product.category === this.selectedCategory : true;
      return matchesSearch && matchesCategory;
    });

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
  }

  selectCategory(category: string): void {
    this.selectedCategory = this.selectedCategory === category ? '' : category;
    this.applyFilters();
  }

  onSortChange(): void {
    this.applyFilters();
  }

  addToCart(product: any): void {
    if (this.authService.currentUserValue) {
      this.cartService.addToCart(product);
      alert(`${product.name} has been added to your cart!`);
    } else {
      this.showAuthWarningModal = true;
    }
  }

  onSearch(event?: Event): void {
    if (event) {
      this.searchTerm = (event.target as HTMLInputElement).value.toLowerCase();
    }
    this.applyFilters();
  }

  performSearch(): void {
    this.router.navigate(['/search'], { queryParams: { q: this.searchTerm } });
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
import { Component, OnInit, OnDestroy, Inject, PLATFORM_ID, NgZone, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser, Location, DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { switchMap, catchError } from 'rxjs/operators';
import { ChatService } from './chat.service';
import { AuthService } from './auth.service';
import { API_URL } from './api-url.token';
import { FormsModule } from '@angular/forms';
import { CartService } from './cart.service';

@Component({
  selector: 'app-store',
  standalone: true,
  imports: [CommonModule, RouterLink, DecimalPipe, FormsModule],
  templateUrl: './store.component.html',
})
export class StoreComponent implements OnInit, OnDestroy {
  public vendor: any | null = null;
  public products: any[] | null = null;
  public filteredProducts: any[] | null = null;
  public categories: string[] = [];
  public isLoading = true;
  public isMapModalOpen = false;
  public selectedProduct: any | null = null;
  public showAuthWarningModal = false;
  public searchTerm: string = '';
  public selectedCategory: string = 'All';
  public vendorAverageRating: number = 0;
  public vendorReviewCount: number = 0;

  private map: any;
  private modalMap: any;
  private L: any;
  private isBrowser: boolean;

  public readonly apiUrl = inject(API_URL);
  
  constructor(
    private route: ActivatedRoute,
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: object,
    private chatService: ChatService,
    private authService: AuthService,
    private cartService: CartService,
    private router: Router,
    private zone: NgZone,
    private cdr: ChangeDetectorRef,
    private location: Location
  ) {
    this.isBrowser = isPlatformBrowser(this.platformId);
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(
      switchMap(params => {
        const vendorId = params.get('id');
        if (!vendorId) {
          return of({ vendor: null, products: [] });
        }
        const vendor$ = this.http.get(`${this.apiUrl}/api/users/${vendorId}`).pipe(catchError(() => of(null)));
        const products$ = this.http.get<any[]>(`${this.apiUrl}/api/products?ownerId=${vendorId}`).pipe(catchError(() => of([])));
        
        return forkJoin({ vendor: vendor$, products: products$ });
      })
    ).subscribe(({ vendor, products }) => {
      this.zone.run(() => {
        this.vendor = vendor;
        this.products = products;
        this.filteredProducts = products;
        if (products) {
          this.categories = ['All', ...new Set(products.map(p => p.category).filter(Boolean))];

          // Calculate vendor's overall rating from all their products
          let totalRatingPoints = 0;
          let totalReviews = 0;
          products.forEach(p => {
            if (p.reviewCount > 0) {
              totalRatingPoints += p.averageRating * p.reviewCount;
              totalReviews += p.reviewCount;
            }
          });
          this.vendorReviewCount = totalReviews;
          this.vendorAverageRating = totalReviews > 0 ? totalRatingPoints / totalReviews : 0;
        }
        this.isLoading = false;
        this.cdr.detectChanges();

        if (this.vendor && this.isBrowser) {
          setTimeout(() => this.initMap(), 50);
        }
      });
    });
  }

  /**
   * Action trigger for clicking categories directly inside the layout
   */
  public changeCategory(category: string): void {
    this.selectedCategory = category;
    this.applyFilters();
  }

  public applyFilters(): void {
    if (!this.products) {
      this.filteredProducts = [];
      return;
    }
    let tempProducts = [...this.products];

    // Filter by category (Case insensitive comparison adds defensive safety)
    if (this.selectedCategory && this.selectedCategory !== 'All') {
      tempProducts = tempProducts.filter(p => 
        p.category?.toLowerCase() === this.selectedCategory.toLowerCase()
      );
    }

    // Filter by search term
    if (this.searchTerm) {
      const lowerCaseSearch = this.searchTerm.toLowerCase();
      tempProducts = tempProducts.filter(p => p.name.toLowerCase().includes(lowerCaseSearch));
    }

    this.filteredProducts = tempProducts;
    this.cdr.detectChanges();
  }

  public openProductModal(product: any): void {
    this.selectedProduct = product;
  }

  public closeProductModal(): void {
    this.selectedProduct = null;
  }

  public addToCart(product: any): void {
    if (this.authService.currentUserValue) {
      this.cartService.addToCart(product);
      alert(`${product.name} has been added to your cart!`);
    } else {
      this.showAuthWarningModal = true;
    }
  }

  public closeAuthWarningModal(): void {
    this.showAuthWarningModal = false;
  }

  public chatWithVendor() {
    if (!this.authService.currentUserValue) {
      alert('You must be logged in to start a chat.');
      this.router.navigate(['/login']);
      return;
    }
    
    if (this.vendor) {
      this.chatService.startOrGetConversation(this.vendor._id);
    }
  }

  public openMapModal() {
    this.isMapModalOpen = true;
    this.cdr.detectChanges();

    setTimeout(() => {
      this.initModalMap();
    }, 150);
  }

  public closeMapModal() {
    this.isMapModalOpen = false;
    this.cdr.detectChanges();
  }

  public goBack(): void {
    this.location.back();
  }

  private async initMap(): Promise<void> {
    if (!this.isBrowser || this.map || !document.getElementById('store-map')) return;
    if (!this.vendor?.location?.coordinates || (this.vendor.location.coordinates[0] === 0 && this.vendor.location.coordinates[1] === 0)) return;

    try {
      const leafletModule = await import('leaflet');
      this.L = leafletModule.default ? leafletModule.default : leafletModule;

      const [lng, lat] = this.vendor.location.coordinates;

      const slimPinSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 36"><path fill="#f97316" d="M12 0C7 0 3 4 3 9c0 7 9 27 9 27s9-20 9-27c0-5-4-9-9-9zm0 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8z"/></svg>`;
      const customMarkerIcon = this.L.divIcon({
        className: 'custom-pin',
        html: `<div style="width: 24px; height: 36px; filter: drop-shadow(0px 6px 3px rgba(0,0,0,0.3));">${slimPinSvg}</div>`,
        iconSize: [24, 36],
        iconAnchor: [12, 36],
        popupAnchor: [0, -36]
      });

      this.zone.runOutsideAngular(() => {
        this.map = this.L.map('store-map', {
          scrollWheelZoom: false,
          dragging: false,
          zoomControl: false
        }).setView([lat, lng], 15);

        this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors'
        }).addTo(this.map);

        this.L.marker([lat, lng], { icon: customMarkerIcon }).addTo(this.map);
      });
    } catch (e) {
      console.error('Header map failed to load', e);
    }
  }

  private async initModalMap(): Promise<void> {
    if (!this.isBrowser) return;

    const mapElement = document.getElementById('modal-store-map');
    if (!mapElement) return;

    if (!this.vendor?.location?.coordinates || (this.vendor.location.coordinates[0] === 0 && this.vendor.location.coordinates[1] === 0)) {
      mapElement.innerHTML = `<div class="flex items-center justify-center h-full w-full text-gray-500 font-medium">Store coordinates are not available.</div>`;
      return;
    }

    try {
      const leafletModule = await import('leaflet');
      this.L = leafletModule.default ? leafletModule.default : leafletModule;

      const [lng, lat] = this.vendor.location.coordinates;

      if (this.modalMap) {
        this.modalMap.remove();
        this.modalMap = null;
      }
      mapElement.innerHTML = ''; 

      const slimPinSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 36"><path fill="#f97316" d="M12 0C7 0 3 4 3 9c0 7 9 27 9 27s9-20 9-27c0-5-4-9-9-9zm0 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8z"/></svg>`;
      const customMarkerIcon = this.L.divIcon({
        className: 'custom-pin',
        html: `<div style="width: 24px; height: 36px; filter: drop-shadow(0px 6px 3px rgba(0,0,0,0.3));">${slimPinSvg}</div>`,
        iconSize: [24, 36],
        iconAnchor: [12, 36],
        popupAnchor: [0, -36]
      });

      this.zone.runOutsideAngular(() => {
        this.modalMap = this.L.map('modal-store-map').setView([lat, lng], 15);

        this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors'
        }).addTo(this.modalMap);

        const marker = this.L.marker([lat, lng], { icon: customMarkerIcon }).addTo(this.modalMap);
        
        setTimeout(() => {
          if (this.modalMap) {
            this.modalMap.invalidateSize();
            marker.bindPopup(`<b>${this.vendor.name || 'Store'}</b>'s Location`).openPopup();
          }
        }, 150);
      });
    } catch (error) {
      console.error('Failed to initialize Leaflet map in modal:', error);
      mapElement.innerHTML = `<div class="flex items-center justify-center h-full w-full text-red-500 font-medium">Failed to load map engine.</div>`;
    }
  }

  ngOnDestroy(): void {
    if (this.map) this.map.remove();
    if (this.modalMap) this.modalMap.remove();
  }
}
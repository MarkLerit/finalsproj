import { Component, OnInit, AfterViewInit, OnDestroy, Inject, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Observable, firstValueFrom } from 'rxjs';
import { map } from 'rxjs/operators';

import { AuthService } from './auth.service';
import { CartItem } from './cart.service';
import { CheckoutService } from './checkout.service';
import { CartService } from './cart.service'; // To clear the main cart
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './checkout.component.html',
})
export class CheckoutComponent implements OnInit, AfterViewInit, OnDestroy {
  checkoutItems$!: Observable<CartItem[]>;
  totalPrice$!: Observable<number>;
  shippingForm: FormGroup;
  currentUser: any;

  private map: any;
  private marker: any;
  private L: any;
  private isBrowser: boolean;
  protected readonly apiUrl = inject(API_URL);

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
    private authService: AuthService,
    private checkoutService: CheckoutService,
    private cartService: CartService,
    @Inject(PLATFORM_ID) private platformId: object
  ) {
    this.isBrowser = isPlatformBrowser(this.platformId);
    this.currentUser = this.authService.currentUserValue;

    this.shippingForm = this.fb.group({
      name: [this.currentUser?.name || '', Validators.required],
      contactNumber: ['', [Validators.required, Validators.pattern('^09[0-9]{9}$')]],
      address: [this.currentUser?.address || '', Validators.required],
      latitude: [this.currentUser?.location?.coordinates[1] || 14.5995, Validators.required],
      longitude: [this.currentUser?.location?.coordinates[0] || 120.9842, Validators.required],
    });
  }

  ngOnInit(): void {
    this.checkoutItems$ = this.checkoutService.itemsToCheckout$;
    const items = this.checkoutService.getItems();
    if (items.length === 0) {
      this.router.navigate(['/cart']);
      return;
    }

    this.totalPrice$ = this.checkoutItems$.pipe(
      map(items => items.reduce((acc, item) => acc + item.product.price * item.quantity, 0))
    );
  }

  ngAfterViewInit(): void {
    if (this.isBrowser) {
      this.initMap();
    }
  }

  private async initMap(): Promise<void> {
    this.L = await import('leaflet');

    const slimPinSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 36"><path fill="#f97316" d="M12 0C7 0 3 4 3 9c0 7 9 27 9 27s9-20 9-27c0-5-4-9-9-9zm0 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8z"/></svg>`;
    const customMarkerIcon = this.L.divIcon({
      className: 'custom-pin',
      html: `<div style="width: 24px; height: 36px; filter: drop-shadow(0px 6px 3px rgba(0,0,0,0.3));">${slimPinSvg}</div>`,
      iconSize: [24, 36], iconAnchor: [12, 36], popupAnchor: [0, -36]
    });

    const [lat, lng] = [this.shippingForm.get('latitude')?.value, this.shippingForm.get('longitude')?.value];
    this.map = this.L.map('checkout-map').setView([lat, lng], 16);
    this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap' }).addTo(this.map);
    this.marker = this.L.marker([lat, lng], { draggable: true, icon: customMarkerIcon }).addTo(this.map);

    this.marker.on('dragend', (event: any) => {
      const pos = event.target.getLatLng();
      this.shippingForm.patchValue({ latitude: pos.lat, longitude: pos.lng });
      this.reverseGeocode(pos);
    });
  }

  private async reverseGeocode(latlng: any): Promise<void> {
    if (!this.isBrowser) return;
    const apiUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latlng.lat}&lon=${latlng.lng}`;
    try {
      const result = await firstValueFrom(this.http.get<any>(apiUrl));
      if (result?.display_name) this.shippingForm.patchValue({ address: result.display_name });
    } catch (error) { console.error('Reverse geocoding error:', error); }
  }

  async searchAddress(): Promise<void> {
    const address = this.shippingForm.get('address')?.value;
    if (!address || !this.isBrowser) return;
    const apiUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`;
    try {
      const results = await firstValueFrom(this.http.get<any[]>(apiUrl));
      if (results?.length > 0) {
        const { lat, lon } = results[0];
        const newLatLng = this.L.latLng(lat, lon);
        this.shippingForm.patchValue({ latitude: lat, longitude: lon });
        this.map.setView(newLatLng, 16);
        this.marker.setLatLng(newLatLng);
      } else { alert('Address not found. Please try again or drag the pin manually.'); }
    } catch (error) { console.error('Geocoding error:', error); alert('Error finding address.'); }
  }

  async placeOrder(): Promise<void> {
    if (this.shippingForm.invalid) {
      alert('Please fill in all required shipping details.');
      return;
    }

    const items = this.checkoutService.getItems();
    if (items.length === 0) {
      this.router.navigate(['/cart']);
      return;
    }

    const { address, latitude, longitude, name, contactNumber } = this.shippingForm.value;
    const orderPayload = {
      userId: this.currentUser.id,
      items: items,
      shippingDetails: {
        name, contactNumber, address,
        location: { type: 'Point', coordinates: [longitude, latitude] }
      }
    };

    this.http.post(`${this.apiUrl}/api/orders`, orderPayload).subscribe({
      next: () => {
        const checkedOutIds = items.map(item => item.product._id);
        checkedOutIds.forEach(id => this.cartService.removeFromCart(id));
        this.checkoutService.clearItems();
        this.router.navigate(['/order-confirmation']);
      },
      error: (err) => alert(`Checkout failed: ${err.error?.message || 'An unknown error occurred'}`),
    });
  }

  ngOnDestroy(): void {
    if (this.map) this.map.remove();
  }
}
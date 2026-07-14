import { Component, AfterViewInit, OnDestroy, Inject, PLATFORM_ID, NgZone, inject, effect, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api-url.token';
import { toSignal } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-store-setup',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './store-setup.component.html',
})
export class StoreSetupComponent implements AfterViewInit, OnDestroy {
  storeForm: FormGroup;
  
  private map: any;
  private marker: any;
  private L: any; 
  private isBrowser: boolean;
  private readonly apiUrl = inject(API_URL);
  private readonly authService = inject(AuthService);
  private readonly currentUser = toSignal(this.authService.currentUser$);

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: object,
    private zone: NgZone
  ) {
    this.isBrowser = isPlatformBrowser(this.platformId);
    this.storeForm = this.fb.group({
      storeName: ['', Validators.required],
      address: ['', Validators.required],
      latitude: [14.5995, Validators.required],
      longitude: [120.9842, Validators.required],
    });

    effect(() => {
      const user = this.currentUser();
      if (user && !this.storeForm.get('storeName')?.value) {
        this.storeForm.patchValue({ storeName: `${user.name}'s Store` });
      }
    });
  }


  ngAfterViewInit(): void {
    if (this.isBrowser) {
      this.initMap();
    }
  }

private async initMap(): Promise<void> {
    this.L = await import('leaflet');

    // A much slimmer, modern teardrop map pin SVG
    const slimPinSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 36">
        <path fill="#f97316" d="M12 0C7 0 3 4 3 9c0 7 9 27 9 27s9-20 9-27c0-5-4-9-9-9zm0 13a4 4 0 1 1 0-8 4 4 0 0 1 0 8z"/>
      </svg>`;

    // Updated dimensions to match the new 24x36 slim profile
    const customMarkerIcon = this.L.divIcon({
      className: 'custom-pin', 
      html: `<div style="width: 24px; height: 36px; filter: drop-shadow(0px 6px 3px rgba(0,0,0,0.3));">${slimPinSvg}</div>`,
      iconSize: [24, 36],
      iconAnchor: [12, 36], // Dead-center horizontally (12), all the way at the bottom (36)
      popupAnchor: [0, -36]
    });

    this.map = this.L.map('map').setView([14.5995, 120.9842], 13); 

    this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);

    this.marker = this.L.marker(this.map.getCenter(), { 
      draggable: true,
      icon: customMarkerIcon 
    }).addTo(this.map);

    this.marker.on('dragend', (event: any) => {
      const position = event.target.getLatLng();
      this.zone.run(() => {
        this.storeForm.patchValue({
          latitude: position.lat,
          longitude: position.lng
        });
        this.reverseGeocode(position);
      });
    });
  }

  private async reverseGeocode(latlng: any): Promise<void> {
    if (!this.isBrowser) return;

    const apiUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latlng.lat}&lon=${latlng.lng}`;

    try {
      const result = await firstValueFrom(this.http.get<any>(apiUrl));
      if (result && result.display_name) {
        this.storeForm.patchValue({ address: result.display_name });
      }
    } catch (error) {
      console.error('Reverse geocoding error:', error);
    }
  }

  async searchAddress(): Promise<void> {
    const address = this.storeForm.get('address')?.value;
    if (!address || !this.isBrowser) return;

    const apiUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`;

    try {
      const results = await firstValueFrom(this.http.get<any[]>(apiUrl));
      if (results && results.length > 0) {
        const { lat, lon } = results[0];
        const newLatLng = this.L.latLng(lat, lon);

        this.storeForm.patchValue({ latitude: lat, longitude: lon });
        this.map.setView(newLatLng, 16);
        this.marker.setLatLng(newLatLng);
      } else {
        alert('Address not found. Please try a different address or drag the pin manually.');
      }
    } catch (error) {
      console.error('Geocoding error:', error);
      alert('There was an error finding the address. Please try again later.');
    }
  }

  onSubmit(): void {
    const user = this.currentUser();
    if (this.storeForm.invalid || !user) {
      return;
    }

    const { storeName, address, latitude, longitude } = this.storeForm.value;
    const payload = {
      storeName,
      address,
      location: {
        type: 'Point',
        coordinates: [longitude, latitude]
      }
    };

    const requestUrl = `${this.apiUrl}/api/users/${user.id}/request-store-owner`;
    this.http.post(requestUrl, payload).subscribe({
      next: () => {
        alert('Your store request has been submitted for approval!');
        this.authService.logout();
        this.router.navigate(['/login']);
      },
      error: (err: any) => console.error('Failed to submit store request', err),
    });
  }

  ngOnDestroy(): void {
    if (this.map) {
      this.map.remove();
    }
  }
}
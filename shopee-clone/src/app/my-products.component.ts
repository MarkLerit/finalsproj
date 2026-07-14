import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';
import { Subscription } from 'rxjs';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-my-products',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './my-products.component.html',
})
export class MyProductsComponent implements OnInit, OnDestroy {
  showModal = false;
  isEditMode = false;
  currentProductId: string | null = null;
  productForm: FormGroup;
  selectedFile: File | null = null;
  products: any[] = []; 
  private storeOwnerId: string | null = null;
  private userSub!: Subscription;

  private readonly apiUrl = `${inject(API_URL)}/api/products`;

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef // <-- FIXED: Swapped NgZone for ChangeDetectorRef
  ) {
    this.productForm = this.fb.group({
      name: ['', Validators.required],
      description: ['', Validators.required],
      price: ['', [Validators.required, Validators.min(0)]],
      stock: ['', [Validators.required, Validators.min(0)]],
      imageUrl: [''],
      category: ['Uncategorized', Validators.required],
    });
  }

  ngOnInit(): void {
    this.userSub = this.authService.currentUser$.subscribe((user: any) => {
      if (user) {
        this.storeOwnerId = user.id;
        this.loadProducts();
      }
    });
  }

  ngOnDestroy(): void {
    this.userSub?.unsubscribe();
  }

  loadProducts(): void {
    if (!this.storeOwnerId) {
      console.error('Store owner ID not found. Please log in.');
      return;
    }
    this.http.get<any[]>(`${this.apiUrl}?ownerId=${this.storeOwnerId}`).subscribe({
      next: (data) => {
        this.products = data;
        this.cdr.detectChanges(); // <-- FIXED: Instantly render products list
      },
      error: (err) => console.error('Failed to load products', err),
    });
  }

  openModal(isEdit = false, product: any = null): void {
    this.isEditMode = isEdit;
    this.currentProductId = null;
    this.selectedFile = null;
    this.productForm.reset();

    if (isEdit && product) {
      this.currentProductId = product._id;
      this.productForm.patchValue(product);
    }

    this.showModal = true;
    this.cdr.detectChanges(); // <-- FIXED: Instantly pop open the modal
  }

  closeModal(): void {
    this.showModal = false;
    this.cdr.detectChanges(); // <-- FIXED: Instantly close the modal
  }

  onFileSelected(event: Event): void {
    this.selectedFile = (event.target as HTMLInputElement).files?.[0] || null;
  }

  onProductSubmit(): void {
    if (this.productForm.invalid) {
      return;
    }

    if (this.selectedFile) {
      const formData = new FormData();
      formData.append('image', this.selectedFile, this.selectedFile.name);

      this.http.post<any>(`${this.apiUrl.replace('/api/products', '')}/api/upload`, formData).subscribe({
        next: (uploadRes) => {
          this.productForm.patchValue({ imageUrl: uploadRes.filePath });
          this.saveProductData();
        },
        error: (err) => console.error('Image upload failed', err),
      });
    } else {
      this.saveProductData();
    }
  }

  private saveProductData(): void {
    if (this.isEditMode) {
      if (!this.currentProductId) return;
      this.http.put(`${this.apiUrl}/${this.currentProductId}`, this.productForm.value).subscribe({
        next: () => this.handleSuccess('Product updated successfully!'),
        error: (err) => console.error('Failed to update product', err),
      });
    } else {
      const productData = { ...this.productForm.value, owner: this.storeOwnerId };
      this.http.post(this.apiUrl, productData).subscribe({
        next: () => this.handleSuccess('Product added successfully!'),
        error: (err) => console.error('Failed to add product', err),
      });
    }
  }

  deleteProduct(productId: string): void {
    if (confirm('Are you sure you want to delete this product?')) {
      this.http.delete(`${this.apiUrl}/${productId}`).subscribe({
        next: () => this.handleSuccess('Product deleted successfully!'),
        error: (err) => console.error('Failed to delete product', err),
      });
    }
  }

  private handleSuccess(message: string): void {
    console.log(message);
    this.loadProducts();
    this.closeModal();
    // No need to call cdr.detectChanges() here because loadProducts() and closeModal() already call it!
  }
}
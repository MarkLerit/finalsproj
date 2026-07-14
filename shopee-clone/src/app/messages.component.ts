import { Component, OnDestroy, ViewChild, ElementRef, AfterViewChecked, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ChatService } from './chat.service';
import { AuthService } from './auth.service';
import { HttpClient } from '@angular/common/http';
import { API_URL } from './api-url.token';
import { toSignal } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './messages.component.html',
})
export class MessagesComponent implements OnDestroy, AfterViewChecked {
  @ViewChild('messageContainer') private messageContainer!: ElementRef;

  private readonly http = inject(HttpClient);
  // Fixed: changed from private to protected so the HTML template can read it safely
  protected readonly apiUrl = inject(API_URL);
  
  public readonly chatService = inject(ChatService);
  public readonly authService = inject(AuthService);

  protected readonly currentUser = toSignal(this.authService.currentUser$, { initialValue: this.authService.currentUserValue });
  protected readonly conversations = toSignal(this.chatService.conversations$, { initialValue: [] });
  protected readonly activeConversation = toSignal(this.chatService.activeConversation$, { initialValue: null });
  protected readonly messages = toSignal(this.chatService.messages$, { initialValue: [] });

  protected readonly newMessage = signal('');
  protected readonly isSelectionMode = signal(false);
  protected readonly selectedMessageIds = signal(new Set<string>());
  protected readonly editingMessageId = signal<string | null>(null);
  protected readonly editingText = signal('');

  private shouldScrollToBottom = true;

  constructor() {
    this.chatService.fetchConversations();

    effect(() => {
      const active = this.activeConversation();
      if (active) {
        this.shouldScrollToBottom = true;
        this.markActiveChatAsRead();
      }
    });

    effect(() => {
      const currentMessages = this.messages();
      if (currentMessages && currentMessages.length > 0) {
        this.shouldScrollToBottom = true;
      }
    });
  }

  ngAfterViewChecked() { 
    if (this.shouldScrollToBottom) {
      this.scrollToBottom();
      this.shouldScrollToBottom = false;
    }
  }
  
  ngOnDestroy() { 
    this.chatService.clearActiveConversation();
  }

  selectConversation(convo: any) { 
    this.isSelectionMode.set(false);
    this.selectedMessageIds.set(new Set());
    this.cancelEdit();
    this.chatService.setActiveConversation(convo);
  }

  /* ========================================================================
     CRUD OPERATIONS (Create, Read, Update, Delete) & PINNING
     ======================================================================== */

  sendMessage() {
    if (!this.newMessage().trim()) return;
    this.chatService.sendMessage({ type: 'text', text: this.newMessage() });
    this.newMessage.set('');
    this.shouldScrollToBottom = true;
  }

  enterEditMode(message: any) {
    if (!this.canEditMessage(message)) {
      alert('Messages can only be edited within 15 minutes of being sent.');
      return;
    }
    this.editingMessageId.set(message._id);
    this.editingText.set(message.text || '');
  }

  canEditMessage(message: any): boolean {
    if (!message || !message.createdAt) return false;
    const messageTime = new Date(message.createdAt).getTime();
    const currentTime = new Date().getTime();
    return (currentTime - messageTime) <= (15 * 60 * 1000);
  }

  cancelEdit() {
    this.editingMessageId.set(null);
    this.editingText.set('');
  }

  saveEdit() {
    if (this.editingMessageId() && this.editingText().trim()) {
      this.chatService.editMessage(this.editingMessageId()!, this.editingText());
    }
    this.cancelEdit();
  }

  deleteSingleMessage(messageId: string) {
    if (confirm('Delete this message for you? This cannot be undone.')) {
      this.chatService.deleteMessage(messageId);
      this.selectedMessageIds.update(set => { set.delete(messageId); return new Set(set); });
    }
  }

  bulkDelete() {
    if (this.selectedMessageIds().size === 0) return;
    if (confirm(`Delete ${this.selectedMessageIds().size} selected messages? This cannot be undone.`)) {
      this.chatService.bulkDeleteMessages(Array.from(this.selectedMessageIds()));
      this.selectedMessageIds.set(new Set());
      this.isSelectionMode.set(false);
    }
  }

  togglePinConversation(event: Event, convo: any) {
    event.stopPropagation();
    convo.isPinnedByCurrentUser = !convo.isPinnedByCurrentUser;
    if (this.chatService.togglePinConversation) {
      this.chatService.togglePinConversation(convo._id, convo.isPinnedByCurrentUser);
    }
  }

  togglePinMessage(msg: any) {
    msg.isPinned = !msg.isPinned;
    if (this.chatService.togglePinMessage) {
      this.chatService.togglePinMessage(msg._id, msg.isPinned);
    }
  }

  private markActiveChatAsRead() {
    const activeConvo = this.activeConversation();
    if (!activeConvo || !this.currentUser()) return;
    const conversationId = activeConvo._id;
    
    if (this.chatService.markAsRead) {
      this.chatService.markAsRead(conversationId);
    } else {
      this.http.post(`${this.apiUrl}/api/conversations/${conversationId}/read`, {}).subscribe();
    }
  }

  /* ========================================================================
     HELPERS & LAYOUT PROPERTIES
     ======================================================================== */

  toggleSelectionMode() {
    this.isSelectionMode.update(v => !v);
    this.selectedMessageIds.set(new Set());
  }

  toggleMessageSelection(messageId: string) {
    this.selectedMessageIds.update(set => {
      if (set.has(messageId)) set.delete(messageId);
      else set.add(messageId);
      return new Set(set);
    });
  }

  openImage(msgOrUrl: any): void {
    if (!msgOrUrl) return;
    let fullUrl = '';
    
    if (typeof msgOrUrl === 'string') {
      fullUrl = msgOrUrl.startsWith('http') ? msgOrUrl : `${this.apiUrl || 'http://localhost:5000'}${msgOrUrl.startsWith('/') ? '' : '/'}${msgOrUrl}`;
    } else {
      fullUrl = this.getValidImageUrl(msgOrUrl);
    }
    
    if (fullUrl) {
      window.open(fullUrl, '_blank');
    }
  }

  getReceiver(convo: any): any {
    const user = this.currentUser() || this.authService.currentUserValue;
    if (!convo || !convo.participants || !user) return null;
    const currentId = String(user.id || user._id);
    return convo.participants.find((p: any) => String(p._id || p) !== currentId);
  }

  isOwnMessage(msg: any): boolean {
    const user = this.currentUser() || this.authService.currentUserValue;
    if (!msg || !user) return false;

    const senderId = msg.senderId || 
                     msg.userId || 
                     msg.sender?._id || 
                     msg.sender?.id || 
                     (typeof msg.sender === 'string' ? msg.sender : null);
                     
    const currentId = user._id || user.id || user.uid;

    if (!senderId || !currentId) return false;
    return String(senderId) === String(currentId);
  }

  getValidImageUrl(msg: any): string {
    if (!msg) return '';
    let path = msg.imageUrl || msg.image || msg.fileUrl;
    if (!path) return '';
    
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return path;
    }
    
    path = path.replace(/\\/g, '/');
    const cleanPath = path.startsWith('/') ? path : '/' + path;
    const baseUrl = this.apiUrl || 'http://localhost:5000';
    
    return `${baseUrl}${cleanPath}`;
  }

  getSenderAvatar(msg: any): string {
    const fallbackName = msg.sender?.name || 'User';
    const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(fallbackName)}&background=random`;
    if (!msg?.sender) return fallbackUrl;
    const avatarPath = msg.sender.profileImageUrl;
    return avatarPath ? (avatarPath.startsWith('http') ? avatarPath : `${this.apiUrl}${avatarPath}`) : fallbackUrl;
  }

  private scrollToBottom(): void {
    try { 
      if (this.messageContainer) {
        this.messageContainer.nativeElement.scrollTop = this.messageContainer.nativeElement.scrollHeight; 
      }
    } catch (err) { }
  }

  async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    const formData = new FormData();
    formData.append('image', file);
    
    try {
      const uploadRes: any = await firstValueFrom(this.http.post(`${this.apiUrl}/api/upload`, formData));
      this.chatService.sendMessage({ type: 'image', imageUrl: uploadRes.filePath });
      this.shouldScrollToBottom = true;
    } catch (err) {
      console.error('Image upload for chat failed', err);
      alert('Failed to send image.');
    }
    input.value = ''; 
  }
}
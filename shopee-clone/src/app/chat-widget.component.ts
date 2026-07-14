import { Component, inject, ViewChild, ElementRef, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { ChatService } from './chat.service';
import { AuthService } from './auth.service';
import { API_URL } from './api-url.token';

@Component({
  selector: 'app-chat-widget',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chat-widget.component.html',
})
export class ChatWidgetComponent {
  protected readonly apiUrl = inject(API_URL);
  protected readonly chatService = inject(ChatService);
  private readonly authService = inject(AuthService);

  protected readonly isOpen = toSignal(this.chatService.isWidgetOpen$);
  protected readonly currentUser = toSignal(this.authService.currentUser$);
  protected readonly conversations = toSignal(this.chatService.conversations$, { initialValue: [] });
  protected readonly activeConversation = toSignal(this.chatService.activeConversation$);
  protected readonly messages = toSignal(this.chatService.messages$, { initialValue: [] });

  // Converted to Signal to match updated standard practices
  protected readonly newMessage = signal('');

  @ViewChild('messageContainer') private messageContainer!: ElementRef;

  backToConversations(): void {
    this.chatService.setActiveConversation(null);
  }

  selectConversation(conversation: any): void {
    this.chatService.setActiveConversation(conversation);
  }

  sendMessage(): void {
    if (this.newMessage().trim()) {
      this.chatService.sendMessage({ type: 'text', text: this.newMessage() });
      this.newMessage.set('');
    }
  }

  // Helper method matching MessagesComponent extraction strategy to identify dynamic participant entities
  getReceiverId(convo: any): string {
    const user = this.currentUser();
    if (!convo || !convo.participants || !user) return '';
    const currentId = String(user.id || user._id);
    const receiver = convo.participants.find((p: any) => String(p._id || p) !== currentId);
    return receiver ? String(receiver._id || receiver) : '';
  }

  getReceiverName(convo: any): string {
    const user = this.currentUser();
    if (!convo || !convo.participants || !user) return 'User';
    const currentId = String(user.id || user._id);
    const receiver = convo.participants.find((p: any) => String(p._id || p) !== currentId);
    return receiver?.name || 'User';
  }

  getReceiverAvatar(convo: any): string {
    const user = this.currentUser();
    if (!convo || !convo.participants || !user) return 'https://via.placeholder.com/40';
    const currentId = String(user.id || user._id);
    const receiver = convo.participants.find((p: any) => String(p._id || p) !== currentId);
    
    if (receiver && receiver.profileImageUrl) {
      return receiver.profileImageUrl.startsWith('http') ? receiver.profileImageUrl : this.apiUrl + receiver.profileImageUrl;
    }
    return 'https://via.placeholder.com/40';
  }

  isOwnMessage(msg: any): boolean {
    const user = this.currentUser();
    if (!msg || !user) return false;
    const currentId = String(user.id || user._id);
    const senderId = String(msg.senderId || msg.sender?._id || msg.sender || msg.userId);
    return senderId === currentId;
  }
}
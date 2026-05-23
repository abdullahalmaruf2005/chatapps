/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  createdAt: number;
}

export interface PrivateInfo {
  phoneNumber: string;
  createdAt: number;
}

export interface ChatRoom {
  id: string;
  name?: string;
  isGroup: boolean;
  members: string[]; // List of user UIDs
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageSenderName?: string;
  lastMessageSentAt?: number;
  createdAt: number;
  createdBy: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderPhoto: string;
  sentAt: number;
}

export interface UserAccount {
  uid: string;
  displayName: string;
  photoURL: string;
  phoneNumber: string;
  isDemo?: boolean;
}

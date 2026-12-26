export type UserGender = 'male' | 'female' | 'other';

export interface MyKasUserProfile {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  memberId: string;
  avatarUrl: string | null;
  phoneNumber?: string | null;
  birthDate?: string | null;
  gender?: UserGender | null;
  currency: string;
  pinEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateUserProfileInput {
  fullName?: string;
  username?: string;
  avatarUrl?: string | null;
  phoneNumber?: string | null;
  birthDate?: string | null;
  gender?: UserGender | null;
  currency?: string;
  pinEnabled?: boolean;
}

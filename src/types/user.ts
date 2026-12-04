export interface MyKasUserProfile {
  uid: string;
  fullName: string;
  username: string;
  email: string;
  memberId: string;
  avatarUrl: string | null;
  currency: 'IDR';
  pinEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateUserProfileInput {
  fullName?: string;
  username?: string;
  avatarUrl?: string | null;
  pinEnabled?: boolean;
}

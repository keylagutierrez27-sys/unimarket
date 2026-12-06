/** Tokens exist only in development/test with MAIL_MODE=test. Never persist them. */
export interface AuthActionDto {
  message: string;
  verificationToken?: string;
  resetToken?: string;
}
export interface FacultyDto {
  id: string;
  name: string;
}
export interface SchoolDto {
  id: string;
  name: string;
  facultyId: string;
}
export interface PublicUserDto {
  id: string;
  displayName: string;
  school: SchoolDto | null;
  faculty: FacultyDto | null;
  bio: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  reputation: { average: number | null; count: number };
}
export interface PrivateUserDto {
  id: string;
  email: string;
  displayName: string;
  schoolId: string | null;
  facultyId: string | null;
  bio: string;
  avatarMediaId: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  enabled: boolean;
  role: 'STUDENT' | 'ADMIN';
  version: number;
}
export interface SessionDto {
  user: PrivateUserDto | null;
  expiresAt: string | null;
  csrfToken: string | null;
}
export interface ListingDto {
  id: string;
  owner: PublicUserDto;
  type: 'PRODUCT' | 'SERVICE';
  title: string;
  description: string;
  category: { id: string; name: string; listingType: 'PRODUCT' | 'SERVICE' };
  currency: 'PEN';
  status: 'AVAILABLE' | 'PAUSED' | 'SOLD' | 'UNAVAILABLE';
  images: { mediaId: string; url: string; position: number }[];
  createdAt: string;
  updatedAt: string;
  version: number;
  pricingMode: 'FIXED' | 'QUOTE';
  priceCents: number | null;
  condition?: 'LIKE_NEW' | 'GOOD' | 'FAIR';
  serviceKind?: 'TUTORING' | 'PROGRAMMING' | 'DESIGN' | 'PRINTING';
  modality?: 'IN_PERSON' | 'ONLINE' | 'BOTH';
}
export interface PageDto<T> {
  items: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface PrivateListingDto {
  listing: ListingDto;
  restricted: boolean;
  restrictionReason: string | null;
  imageIds: string[];
}

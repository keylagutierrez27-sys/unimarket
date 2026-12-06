import type { ListingContent, ListingStatus } from '../domain/listing';
import type { SearchCriteria } from '../domain/search-criteria';
import type { Actor } from '../../../platform/domain/actor';
import type { PublicUser } from '../../users/application/ports';
export interface Category {
  id: string;
  name: string;
  listingType: 'PRODUCT' | 'SERVICE';
  slug: string;
}
export interface StoredListing {
  id: string;
  ownerId: string;
  content: ListingContent;
  status: ListingStatus;
  restricted: boolean;
  version: number;
  createdAt: number;
  updatedAt: number;
}
export interface ListingDto {
  id: string;
  owner: PublicUser;
  type: ListingContent['type'];
  title: string;
  description: string;
  category: { id: string; name: string; listingType: ListingContent['type'] };
  currency: 'PEN';
  status: ListingStatus;
  images: { mediaId: string; url: string; position: number }[];
  createdAt: string;
  updatedAt: string;
  version: number;
  pricingMode: 'FIXED' | 'QUOTE';
  priceCents: number | null;
  condition?: ListingContent['condition'];
  serviceKind?: ListingContent['serviceKind'];
  modality?: ListingContent['modality'];
}
export interface PrivateListing {
  listing: ListingDto;
  restricted: boolean;
  restrictionReason: string | null;
  imageIds: string[];
}
export interface Page<T> {
  items: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface OwnQuery {
  status?: ListingStatus;
  type?: 'PRODUCT' | 'SERVICE';
  page: number;
  pageSize: number;
}
export interface CatalogRepository {
  categories(type?: 'PRODUCT' | 'SERVICE'): Promise<Category[]>;
  category(id: string): Promise<Category | null>;
  search(query: SearchCriteria): Promise<Page<ListingDto>>;
  publicListing(id: string): Promise<ListingDto | null>;
  own(id: string, actor: Actor): Promise<StoredListing | null>;
  ownDto(id: string, actor: Actor): Promise<PrivateListing | null>;
  ownPage(actor: Actor, q: OwnQuery): Promise<Page<PrivateListing>>;
  create(
    actor: Actor,
    id: string,
    content: ListingContent,
    now: number,
    op: string,
  ): Promise<PrivateListing>;
  update(
    actor: Actor,
    listing: StoredListing,
    content: ListingContent,
    now: number,
    op: string,
  ): Promise<PrivateListing>;
  status(
    actor: Actor,
    listing: StoredListing,
    status: ListingStatus,
    now: number,
    op: string,
  ): Promise<PrivateListing>;
}

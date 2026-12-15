export interface ListingReader {
  available(
    id: string,
  ): Promise<{
    id: string;
    ownerId: string;
    title: string;
    type: 'PRODUCT' | 'SERVICE';
    priceCents: number | null;
  } | null>;
}

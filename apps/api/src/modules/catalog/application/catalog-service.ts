import {
  validateListing,
  nextStatus,
  type ListingContent,
  type ListingStatus,
} from '../domain/listing';
import { validateSearch, type SearchCriteria } from '../domain/search-criteria';
import { requireThat, notFound, conflict } from '../../../platform/domain/errors';
import type { Clock, IdGenerator } from '../../../platform/application/ports';
import type { Actor } from '../../../platform/domain/actor';
import type { CatalogRepository, OwnQuery } from './ports';
export class CatalogService {
  constructor(
    private repo: CatalogRepository,
    private clock: Clock,
    private ids: IdGenerator,
  ) {}
  categories(type?: 'PRODUCT' | 'SERVICE') {
    return this.repo.categories(type);
  }
  search(query: SearchCriteria) {
    validateSearch(query);
    return this.repo.search(query);
  }
  async detail(id: string) {
    return (await this.repo.publicListing(id)) ?? notFound();
  }
  ownPage(actor: Actor, q: OwnQuery) {
    return this.repo.ownPage(actor, q);
  }
  async own(actor: Actor, id: string) {
    return (await this.repo.ownDto(id, actor)) ?? notFound();
  }
  private async validate(content: ListingContent) {
    validateListing(content);
    const cat = await this.repo.category(content.categoryId);
    requireThat(cat && cat.listingType === content.type, 'Categoría incompatible');
    const kinds: Record<string, string> = {
      tutorias: 'TUTORING',
      programacion: 'PROGRAMMING',
      diseno: 'DESIGN',
      impresiones: 'PRINTING',
    };
    if (content.type === 'SERVICE' && kinds[cat.slug])
      requireThat(kinds[cat.slug] === content.serviceKind, 'Clase de servicio incompatible');
  }
  async create(actor: Actor, content: ListingContent) {
    await this.validate(content);
    return this.repo.create(actor, this.ids.id(), content, this.clock.now(), this.ids.id());
  }
  async update(actor: Actor, id: string, version: number, content: ListingContent) {
    const old = (await this.repo.own(id, actor)) ?? notFound();
    if (old.restricted || old.version !== version) conflict();
    requireThat(content.type === old.content.type, 'No puede cambiar el tipo');
    await this.validate(content);
    return this.repo.update(actor, old, content, this.clock.now(), this.ids.id());
  }
  async changeStatus(actor: Actor, id: string, version: number, status: ListingStatus) {
    const old = (await this.repo.own(id, actor)) ?? notFound();
    if (old.restricted || old.version !== version) conflict();
    const next = nextStatus(old.content.type, old.status, status);
    if (next === old.status) return this.own(actor, id);
    if (next === 'AVAILABLE') await this.validate(old.content);
    return this.repo.status(actor, old, next, this.clock.now(), this.ids.id());
  }
}

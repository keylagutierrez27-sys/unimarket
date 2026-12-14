import { ProfileDashboard } from './ProfileDashboard';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { PrivateUserDto, SchoolDto } from '@unimarket/contracts/responses';
import { useSession, useDraft } from '../../app/session';
import { useQuery } from '../../app/use-query';
import { ApiError, errorMessage } from '../../app/api-client';
import { ErrorNotice, Loading, PageHeading } from '../../components/forms/feedback';
import { ImageUploader, type ImageItem } from '../../components/forms/ImageUploader';
interface Draft {
  displayName: string;
  schoolId: string;
  bio: string;
  images: ImageItem[];
  version: number;
  removeAvatar: boolean;
}
type SchoolDirectory = ReturnType<typeof useQuery<{ items: SchoolDto[] }>>;
function ProfileForm({
  initial,
  schools,
  onSaved,
}: {
  initial: PrivateUserDto;
  schools: SchoolDirectory;
  onSaved(profile: PrivateUserDto): void;
}) {
  const session = useSession();
  const [draft, setDraft, clear] = useDraft<Draft>('profile:' + initial.id, () => ({
    displayName: initial.displayName,
    schoolId: initial.schoolId ?? '',
    bio: initial.bio,
    images: initial.avatarMediaId
      ? [
          {
            key: initial.avatarMediaId,
            mediaId: initial.avatarMediaId,
            previewUrl: '/api/v1/me/media/' + initial.avatarMediaId,
            status: 'ready',
            claimed: true,
          },
        ]
      : [],
    version: initial.version,
    removeAvatar: false,
  }));
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [conflict, setConflict] = useState(false),
    [saved, setSaved] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaved(false);
    setBusy(true);
    try {
      if (draft.images.some((i) => i.status !== 'ready'))
        throw new Error('Espera o reintenta la carga de tu foto.');
      const next = await session.request<PrivateUserDto>('/me', {
        method: 'PATCH',
        body: JSON.stringify({
          expectedVersion: draft.version,
          displayName: draft.displayName,
          schoolId: draft.schoolId || null,
          bio: draft.bio,
          ...(draft.removeAvatar
            ? { avatarMediaId: null }
            : draft.images[0]?.mediaId && draft.images[0].mediaId !== initial.avatarMediaId
              ? { avatarMediaId: draft.images[0].mediaId }
              : {}),
        }),
      });
      setDraft((old) => ({
        ...old,
        version: next.version,
        removeAvatar: false,
        images: old.images.map((i) => ({ ...i, claimed: true })),
      }));
      clear();
      setConflict(false);
      setSaved(true);
      onSaved(next);
      await session.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setConflict(e instanceof ApiError && e.status === 409);
    } finally {
      setBusy(false);
    }
  }
  async function reconcile() {
    try {
      const current = await session.request<PrivateUserDto>('/me');
      setDraft((old) => ({ ...old, version: current.version }));
      setConflict(false);
      setError(
        'Actualizamos la versión y conservamos tu borrador. Revisa los datos antes de guardar.',
      );
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const disabled = busy || session.status !== 'authenticated';
  return (
    <form className="surface editor-form" onSubmit={submit}>
      <ErrorNotice message={error}>
        {conflict && (
          <button type="button" onClick={() => void reconcile()}>
            Usar versión actual y conservar mi borrador
          </button>
        )}
      </ErrorNotice>
      {saved && (
        <p className="notice success" role="status">
          Perfil actualizado.
        </p>
      )}
      <div className="two-columns">
        <label>
          Nombre visible
          <input
            value={draft.displayName}
            minLength={2}
            maxLength={80}
            required
            onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
          />
        </label>
        <label>
          Correo institucional
          <input value={initial.email} readOnly />
          <small>Tu correo verificado no se modifica desde el perfil.</small>
        </label>
      </div>
      <label>
        Escuela profesional
        <select
          value={draft.schoolId}
          onChange={(e) => setDraft({ ...draft, schoolId: e.target.value })}
        >
          <option value="">Sin indicar</option>
          {schools.data?.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {schools.error && (
        <p role="alert">
          No pudimos cargar las escuelas.{' '}
          <button type="button" onClick={schools.reload}>
            Reintentar
          </button>
        </p>
      )}
      <label>
        Sobre mí
        <textarea
          rows={4}
          maxLength={1000}
          value={draft.bio}
          onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
        />
      </label>
      <ImageUploader
        key={initial.version}
        items={draft.images}
        onChange={(next) =>
          setDraft((old) => {
            const images = typeof next === 'function' ? next(old.images) : next;
            return { ...old, images, removeAvatar: images.length === 0 };
          })
        }
        displayName={draft.displayName}
        purpose="PROFILE"
        max={1}
        label="Foto de perfil"
        disabled={disabled}
      />
      <button
        className="button"
        disabled={disabled || draft.images.some((i) => i.status !== 'ready')}
      >
        {busy ? 'Guardando…' : 'Guardar perfil'}
      </button>
    </form>
  );
}
export function ProfilePage() {
  const session = useSession(),
    [profile, setProfile] = useState<PrivateUserDto | null>(null),
    [error, setError] = useState(''),
    schools = useQuery<{ items: SchoolDto[] }>('/schools'),
    editor = useRef<HTMLElement>(null);
  useEffect(() => {
    let active = true;
    session
      .request<PrivateUserDto>('/me')
      .then((p) => {
        if (active) setProfile(p);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [session.request]);
  return (
    <section className="personal-workspace profile-workspace">
      <PageHeading eyebrow="TU CUENTA" title="Mi perfil">
        <p>Cuéntale a tu comunidad quién eres.</p>
      </PageHeading>
      <ErrorNotice message={error} />
      {!profile && !error && <Loading />}
      {profile && (
        <>
          <ProfileDashboard
            profile={profile}
            schoolName={
              profile.schoolId
                ? (schools.data?.items.find((s) => s.id === profile.schoolId)?.name ??
                  'Escuela profesional no disponible')
                : 'Escuela profesional no indicada'
            }
            onEdit={() => {
              editor.current?.scrollIntoView({
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                  ? 'auto'
                  : 'smooth',
                block: 'start',
              });
              editor.current
                ?.querySelector<HTMLInputElement>('input:not([readonly])')
                ?.focus({ preventScroll: true });
            }}
          />
          <section
            ref={editor}
            className="profile-editor-panel"
            aria-labelledby="profile-editor-heading"
          >
            <h2 id="profile-editor-heading">Editar perfil</h2>
            <ProfileForm initial={profile} schools={schools} onSaved={setProfile} />
          </section>
        </>
      )}
    </section>
  );
}

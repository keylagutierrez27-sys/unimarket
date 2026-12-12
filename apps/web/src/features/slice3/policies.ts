export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const evidenceAccept =
  '.jpg,.jpeg,.jfif,.png,.webp,.pdf,image/jpeg,image/pjpeg,image/png,image/webp,application/pdf';
export function notificationPath(value: string) {
  if (
    !/^\/(solicitudes|acuerdos|tutorias|incidentes|administracion|mis-publicaciones|perfil|notificaciones|oferentes)(\/|$)/.test(
      value,
    ) ||
    /\\|\.\.|%2e|%2f|%5c|\/\//i.test(value)
  )
    return '/notificaciones';
  return value;
}
export function toInstant(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    throw new Error('Completa una fecha y hora válidas.');
  return new Date(value + '-05:00').toISOString();
}
export const limaInput = (value: string) =>
  new Date(Date.parse(value) - 5 * 3600000).toISOString().slice(0, 16);
export const limaDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('es-PE', {
        timeZone: 'America/Lima',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(value))
    : 'Sin registrar';
export function validateEvidenceSelection(files: File[], existing: number) {
  if (!files.length || files.length + existing > 5)
    throw new Error('Máximo 5 evidencias por incidente.');
  for (const f of files) {
    if (f.size < 1 || f.size > 5000000)
      throw new Error('Cada archivo debe pesar entre 1 byte y 5 MB.');
    if (
      !['image/jpeg', 'image/pjpeg', 'image/png', 'image/webp', 'application/pdf'].includes(
        f.type,
      ) &&
      !(f.type === '' && /\.(jpe?g|jfif|png|webp|pdf)$/i.test(f.name))
    )
      throw new Error('Usa JPG, JFIF, PNG, WebP o PDF.');
  }
}
export function normalizedFile(file: File) {
  if (file.type) return file;
  const extension = file.name.split('.').pop()?.toLowerCase();
  return new File([file], file.name, {
    type:
      extension === 'pdf'
        ? 'application/pdf'
        : extension === 'png'
          ? 'image/png'
          : extension === 'webp'
            ? 'image/webp'
            : 'image/jpeg',
    lastModified: file.lastModified,
  });
}
export async function saveXlsx(blob: Blob, kind: string) {
  if (blob.type !== XLSX_MIME) throw new Error('La respuesta no es un archivo Excel válido.');
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  try {
    link.href = url;
    link.download = 'unimarket-' + kind + '.xlsx';
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}

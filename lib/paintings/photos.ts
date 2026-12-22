export const maxPhotos = 6;

export type PhotoRow = {
  photo_path: string | null;
  secondary_paths: string[];
  photo_ids: string[];
};

export function pathsOf(row: PhotoRow): string[] {
  return row.photo_path ? [row.photo_path, ...row.secondary_paths] : [];
}

// Resolve only IDs attached to the authorized snapshot, never client paths.
export function planPhotos(row: PhotoRow, order: string[], target: string, uploaded: string | null) {
  const paths = pathsOf(row);
  if (paths.length !== row.photo_ids.length || new Set(order).size !== order.length ||
      order.some(id => !row.photo_ids.includes(id))) return null;
  const next = order.map(id => paths[row.photo_ids.indexOf(id)]);
  if (uploaded) {
    if (target === 'add') next.push(uploaded);
    else if (order.includes(target)) next[order.indexOf(target)] = uploaded;
    else return null;
  }
  if (next.length > maxPhotos) return null;
  return { next, removed: paths.filter(path => !next.includes(path)) };
}

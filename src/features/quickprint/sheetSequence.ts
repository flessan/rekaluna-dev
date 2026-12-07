type Sheet<T> = { photos: T[] } | { pdf: T };

export function paginate<T extends { pdfPage?: number }>(items: T[], perPage: number) {
  const sheets: Sheet<T>[] = [];
  let photos: T[] = [];
  const flush = () => {
    if (photos.length) sheets.push({ photos });
    photos = [];
  };
  for (const item of items) {
    if (item.pdfPage !== undefined) {
      flush();
      sheets.push({ pdf: item });
    } else {
      photos.push(item);
      if (photos.length === perPage) flush();
    }
  }
  flush();
  return sheets;
}

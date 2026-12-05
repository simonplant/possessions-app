/** Browser helper: attaches an image to an item as its photo via POST /api/items/[id]/documents. */
export async function attachPhoto(itemId: string, image: Blob, filename = 'photo.jpg') {
  const form = new FormData();
  form.append('file', image, filename);
  form.append('kind', 'photo');
  const response = await fetch(`/api/items/${itemId}/documents`, { method: 'POST', body: form });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'Photo upload failed');
  }
}

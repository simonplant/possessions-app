// The inventory domain (intent/mcp-core/plan-w2.md). Every write runs in one transaction that
// records one change; reads are scoped to one user and exclude deleted rows.
export { createPlace, updatePlace, deletePlace } from './places';
export { addItems, updateItem, moveItems, setItemState, deleteItem } from './items';
export { attachFile } from './files';
export { undoChange } from './undo';
export {
  getItem,
  getPlace,
  listPlaces,
  getHistory,
  inventorySummary,
  coverPhotos,
  coverPhotoIds,
  photoThumbnailKeys,
} from './reads';
export { searchItems } from './search';
export { uploadPhotos, listCaptures, captureBytes } from './captures';

/** Largest file attachFile stores (R7). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Largest request body: one file at the cap plus multipart framing. Next's proxy buffers up to this. */
export const MAX_BODY_BYTES = MAX_FILE_BYTES + 64 * 1024;

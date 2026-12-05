/** Largest file attachFile stores (R7). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Largest request body: one file at the cap as base64 JSON (4/3) plus framing. Next's proxy buffers up to this. */
export const MAX_BODY_BYTES = Math.ceil((MAX_FILE_BYTES * 4) / 3) + 64 * 1024;

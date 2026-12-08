// Shared by the server (extractCvText) and the upload forms; must not import unpdf.
export const MAX_CV_BYTES = 5 * 1024 * 1024
export const CV_SIZE_ERROR = 'El archivo supera 5 MB.'

/** The Spanish error when a CV file is too big, else null. */
export const cvSizeError = (bytes: number): string | null => (bytes > MAX_CV_BYTES ? CV_SIZE_ERROR : null)

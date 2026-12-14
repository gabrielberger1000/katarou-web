/**
 * UI bio limit per the design (the server allows 1000; stricter here is
 * safe). The guided bio prompts (pr.bioHint, pr.bioPlaceholder) are written
 * to fit it; profileCopy.test.ts checks that.
 */
export const BIO_MAX = 200;

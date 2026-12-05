export const PERSON_NAME_ERROR = 'Enter a name using letters only.';

const PERSON_NAME_PATTERN = /^[\p{L}\s'\-.]{2,100}$/u;
const HAS_LETTER_PATTERN = /\p{L}/u;

export function validatePersonName(name: string): string | null {
  const trimmed = name.trim();
  if (
    trimmed.length < 2 ||
    trimmed.length > 100 ||
    !PERSON_NAME_PATTERN.test(trimmed) ||
    !HAS_LETTER_PATTERN.test(trimmed)
  ) {
    return PERSON_NAME_ERROR;
  }
  return null;
}

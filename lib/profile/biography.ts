export const biographyLimit = 5000;

export function validateBiography(input: unknown) {
  if (typeof input !== 'string' || input.includes('\0')) {
    return { error: 'Enter a plain-text biography or leave it blank.' } as const;
  }
  const value = input.replace(/\r\n?/g, '\n').trim();
  if (Array.from(value).length > biographyLimit) {
    return { error: 'Use 5,000 characters or fewer for the biography.' } as const;
  }
  return { value } as const;
}

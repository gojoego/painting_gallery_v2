export function validateDisplayName(input: unknown) {
  const value = typeof input === 'string' ? input.trim().replace(/\s+/gu, ' ') : '';
  if (!value) return { error: 'Enter a display name.' } as const;
  if (Array.from(value).length > 80) {
    return { error: 'Use 80 characters or fewer.' } as const;
  }
  return { value } as const;
}

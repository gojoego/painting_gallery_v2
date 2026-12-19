export const passwordHint = 'Use 8 to 128 characters. Spaces count.';

export function newPassword(form: FormData) {
  const password = form.get('newPassword');
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return { error: passwordHint } as const;
  }
  if (password !== form.get('confirmation')) {
    return { error: 'The new passwords do not match.' } as const;
  }
  return { password } as const;
}

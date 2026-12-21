// Wait for observable UI changes without guessing how long a render takes.
export async function waitFor(condition, description) {
  const deadline = performance.now() + 5000;
  while (!condition()) {
    if (performance.now() >= deadline) throw new Error(description);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

import { createRoot } from 'react-dom/client';
import { PaintingForm } from '../app/admin/paintings/[id]/painting-form';
import { paintingSchema, canPublish } from '../lib/painting';

function check(value, message) {
  if (!value) throw new Error(message);
}
const tick = () => new Promise(resolve => setTimeout(resolve, 50));
const root = createRoot(document.querySelector('div'));
let painting = { id: 'test', medium: 'Old', depth: 1, availability: 'available', price_cents: null };
const render = () => root.render(<PaintingForm painting={painting} />);
let accessUnavailable = false;
let writes = 0;
let submissions = 0;
window.save = async (_, previous, form) => {
  submissions++;
  await tick();
  if (accessUnavailable) {
    return { error: 'Could not confirm the save. Check the painting before trying again.' };
  }
  const parsed = paintingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: 'Invalid price' };
  const values = parsed.data;
  if (values.visibility === 'published' && !canPublish({ ...values, photo_path: null })) {
    return { error: 'Missing photo' };
  }
  if (++writes === 1) return { error: 'Database failure' };
  painting = { ...painting, ...values, price_cents: values.price };
  render();
  return { success: 'Saved' };
};

async function run() {
  render();
  await tick();
  const form = document.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const input = { title: '  New  ', medium: '', description: 'Line one\n\nLine two',
    width: '12.50', height: '24', depth: '', price: '2.345', availability: 'sold' };
  for (const [name, value] of Object.entries(input)) field(name).value = value;
  const submit = visibility => form.querySelector('button[value="' + visibility + '"]').click();
  async function failure(visibility, message) {
    submit(visibility);
    await new Promise(resolve => setTimeout(resolve, 10));
    check(form.querySelector('fieldset').disabled, 'pending');
    submit(visibility);
    await tick();
    await tick();
    const alert = form.querySelector('[role=alert]').textContent;
    check(alert.includes(message) && alert.includes(visibility), 'feedback');
    for (const [name, value] of Object.entries(input)) check(field(name).value === value, name);
  }
  await failure('draft', 'Invalid price');
  field('price').value = input.price = '2.34';
  await failure('published', 'Missing photo');
  const transfer = new DataTransfer();
  const file = new File(['photo'], 'sample.png', { type: 'image/png' });
  transfer.items.add(file);
  field('photo').files = transfer.files;
  accessUnavailable = true;
  await failure('hidden', 'Could not confirm the save');
  check(form.isConnected && field('photo').files[0] === file, 'editor reset after access check failed');
  accessUnavailable = false;
  await failure('hidden', 'Database failure');
  check(field('photo').files[0] === file, 'lost selected file');
  submit('hidden');
  await tick();
  await tick();
  check(submissions === 5 && writes === 2, 'duplicate submission');
  check(form.querySelector('[role=status]') && !field('photo').files.length, 'successful save');
  check(field('title').value === 'New' && painting.visibility === 'hidden', 'saved values');
  field('availability').value = 'available';
  field('availability').dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  check(!form.querySelector('[role=status]'), 'stale success');
  document.title = 'PASS';
}
run().catch(error => { document.title = error.message; });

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
  painting = { ...painting, ...values, photo_path: 'new.webp', price_cents: values.price };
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
  const saved = () => form.querySelector('img[src^="/artwork/"]');
  const preview = () => form.querySelector('img[src^="blob:"]');
  const button = text => [...form.querySelectorAll('button')].find(b => b.textContent === text);
  const sources = new Map();
  const create = URL.createObjectURL.bind(URL);
  URL.createObjectURL = blob => {
    const url = create(blob);
    sources.set(url, blob);
    return url;
  };
  const revoked = new Set();
  const revoke = URL.revokeObjectURL.bind(URL);
  URL.revokeObjectURL = url => { revoked.add(url); revoke(url); };
  async function select(file) {
    const transfer = new DataTransfer();
    if (file) transfer.items.add(file);
    field('photo').files = transfer.files;
    field('photo').dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    for (let i = 0; i < 500 && form.textContent.includes('Preparing image...'); i++) await tick();
    check(!form.textContent.includes('Preparing image...'), 'preparation timeout');
  }

  check(button('Choose image') && field('photo').hidden, 'custom picker');
  const canvas = document.createElement('canvas');
  canvas.width = 3;
  canvas.height = 2;
  const png = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), c => c.charCodeAt(0));
  for (const size of [3 * 1024 ** 2 + 1, 4 * 1024 ** 2]) {
    const photo = new File([png, new Uint8Array(size - png.length)], 'canvas.png', { type: 'image/png' });
    await select(photo);
    check(preview() && !saved() && form.textContent.includes('Selected image (unsaved)'), 'new selection');
    check(button('Change image') && !button('Cancel replacement'), 'new image controls');
    button('Remove selection').click();
    await tick();
    check(!preview() && button('Choose image'), 'remove new selection');
  }
  painting = { ...painting, photo_path: 'old.webp' };
  render();
  await tick();
  const mobile = Number(new URLSearchParams(location.search).get('width')) < 800;
  check(matchMedia('(max-width: 800px)').matches === mobile, 'viewport');
  let file;
  let url;
  for (const format of ['JPEG', 'PNG', 'WebP']) {
    const type = 'image/' + format.toLowerCase();
    const bytes = Uint8Array.from(atob(canvas.toDataURL(type).split(',')[1]), c => c.charCodeAt(0));
    const filename = '<strong data-filename-probe>sample&' + 'W'.repeat(190) + '.' + format.toLowerCase();
    file = new File([bytes], filename, { type });
    await select(file);
    check(form.querySelector('bdi')?.textContent === filename, 'filename displayed literally');
    check(!form.querySelector('[data-filename-probe]'), 'filename created an HTML element');
    const name = form.querySelector('bdi');
    check(name.title === filename && name.scrollWidth > name.clientWidth &&
      getComputedStyle(name).textOverflow === 'ellipsis', 'long filename');
    check(name.nextElementSibling.getBoundingClientRect().top >= name.getBoundingClientRect().bottom &&
      document.documentElement.scrollWidth <= innerWidth, 'metadata layout');
    for (const image of [saved(), preview()]) {
      const style = getComputedStyle(image);
      check(style.objectFit === 'contain' && parseFloat(style.maxHeight) <= (mobile ? 260 : 320), 'canvas fit');
    }
    check(!url || revoked.has(url), 'changed URL');
    check(button('Change image') && form.textContent.includes('Replacement image (unsaved)'), 'replacement');
    check(form.textContent.includes(format + ' · ' + file.size + ' B'), 'metadata');
    url = preview().src;
    check(sources.get(url) === file, 'preview source');
  }
  field('photo').dispatchEvent(new Event('cancel'));
  await select(null);
  check(preview().src === url && field('photo').files[0] === file, 'cancel');
  button('Cancel replacement').click();
  await tick();
  check(!preview() && revoked.has(url) && !field('photo').files.length, 'remove');
  check(saved().src.endsWith('?v=old.webp') && document.activeElement === button('Choose image'), 'saved image and focus');
  await select(file);
  check(preview() && field('photo').files[0] === file, 'reselect');
  for (const [invalid, message] of [
    [new File(['gif'], 'sample.gif', { type: 'image/gif' }), 'Use a JPEG'],
    [new File([new Uint8Array(20 * 1024 ** 2 + 1)], 'large.png', { type: 'image/png' }), 'up to 20 MiB'],
  ]) {
    const count = sources.size;
    await select(invalid);
    check(sources.size === count && form.textContent.includes('Rejected image') &&
      !form.textContent.includes('Replacement image (unsaved)'), 'rejected state');
    check(button('Cancel replacement') && button('Change image').getAttribute('aria-describedby').includes('photo-error')
      && form.querySelector('#photo-error').textContent.includes('Change image'), 'recovery');
    check(!preview() && form.querySelector('[role=alert]').textContent.includes(message), 'invalid selection');
    submit('draft');
    await tick();
    check(submissions === 2, 'invalid upload reached server');
  }
  await select(file);
  url = preview().src;
  accessUnavailable = true;
  await failure('hidden', 'Could not confirm the save');
  check(preview().src === url && form.isConnected && field('photo').files[0] === file, 'editor reset after access check failed');
  accessUnavailable = false;
  await failure('hidden', 'Database failure');
  check(preview().src === url && field('photo').files[0] === file, 'lost selected file');
  submit('hidden');
  await tick();
  await tick();
  check(!preview() && revoked.has(url) && button('Choose image'), 'clear preview');
  check(saved().src.endsWith('?v=new.webp'), 'refreshed saved image');
  check(submissions === 5 && writes === 2, 'duplicate submission');
  check(form.querySelector('[role=status]') && !field('photo').files.length, 'successful save');
  check(field('title').value === 'New' && painting.visibility === 'hidden', 'saved values');
  field('availability').value = 'available';
  field('availability').dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  check(!form.querySelector('[role=status]'), 'stale success');
  document.title = 'PASS';
}
run().catch(error => { document.title = error.message; })
  .finally(() => fetch('/result?status=' + encodeURIComponent(document.title)));

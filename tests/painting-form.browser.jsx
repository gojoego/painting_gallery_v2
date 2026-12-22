import { waitFor } from './browser-wait.mjs';
import { createRoot } from 'react-dom/client';
import { ProfileForm } from '../app/admin/profile/profile-form';
import { PasswordForm } from '../app/admin/profile/password-form';
import { PaintingForm } from '../app/admin/paintings/[id]/painting-form';
import { paintingSchema, canPublish } from '../lib/paintings/painting';

function check(value, message) {
  if (!value) throw new Error(message);
}
const tick = () => new Promise(resolve => setTimeout(resolve, 50));
const root = createRoot(document.querySelector('div'));
let painting = { id: 'test', revision: 'original', medium: 'Old', depth: 1, availability: 'available', price_cents: null };
let mount = 0;
// Observe the incoming revision independently of the editor's retained baseline.
const render = () => root.render(<>
  <span hidden data-rendered-revision={painting.revision} />
  <PaintingForm key={mount} painting={painting} />
</>);

async function mountEditor(previous) {
  mount++;
  render();
  const editor = () => document.querySelector('input[name=revision]')?.form;
  await waitFor(() => {
    const current = editor();
    return current && current !== previous;
  }, 'fresh painting editor did not mount');
  return editor();
}

let accessUnavailable = false;
let writes = 0;
let submissions = 0;
const uploads = [];
let pendingSave;
window.save = async (_, previous, form) => {
  submissions++;
  if (form.get('photo')?.size) uploads.push(form.get('photo'));
  await pendingSave?.promise;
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
  painting = { ...painting, ...values, revision: 'saved', photo_ids: ['new'], price_cents: values.price };
  render();
  return { success: 'Saved', saved: painting };
};

function guarded() {
  return !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
}

async function edit(field, value) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await tick();
}

async function checkProfile() {
  let saved = false;
  window.profile = async (previous, form) => ({
    version: 'test', value: form.get('display_name'), biography: form.get('biography'),
    saved, error: saved ? undefined : 'Save failed',
  });
  root.render(<><ProfileForm name="Studio" biography="" version="test" /><PasswordForm /></>);
  await waitFor(() => document.querySelector('input[name=display_name]') &&
    document.querySelector('input[name=currentPassword]'), 'profile forms did not mount');
  const [profile, security] = document.forms;
  const name = profile.elements.namedItem('display_name');
  const bio = profile.elements.namedItem('biography');
  check(!guarded(), 'stale editor listener');
  await edit(name, 'Draft');
  check(guarded(), 'profile name dirty');
  await edit(name, 'Studio');
  check(!guarded(), 'profile name restored');
  await edit(bio, 'New biography');
  profile.requestSubmit();
  await tick();
  check(guarded() && bio.value === 'New biography', 'profile failure');
  const passwords = [...security.querySelectorAll('input')];
  const toggle = security.querySelector('button[type=button]');
  toggle.click();
  await tick();
  check(passwords[0].type === 'text', 'show current password');
  toggle.click();
  await tick();
  check(passwords[0].type === 'password', 'hide current password');
  for (const field of passwords) field.value = crypto.randomUUID();
  security.requestSubmit();
  await tick();
  check([...security.querySelectorAll('input')].every(field => !field.value), 'password fields cleared');
  check(guarded() && bio.value === 'New biography', 'password action lost profile edits');
  saved = true;
  profile.requestSubmit();
  await tick();
  check(!guarded(), 'saved profile');
  await edit(bio, '');
  check(guarded(), 'edited after save');
  await edit(bio, 'New biography');
  check(!guarded(), 'restored saved biography');
  await edit(name, 'Discard me');
  const link = document.createElement('a');
  link.href = '/discarded';
  document.body.append(link);
  link.click();
  check(document.querySelector('dialog[open]'), 'discard dialog');
  sessionStorage.setItem('discard-confirmed', 'yes');
  document.querySelector('dialog button:last-child').click();
}

async function run() {
  let form = await mountEditor();
  const field = name => form.elements.namedItem(name);
  await edit(field('title'), 'New title');
  check(guarded() && form.textContent.includes('Unsaved changes'), 'painting dirty');
  const link = document.createElement('a');
  link.href = '/admin';
  document.body.append(link);
  link.click();
  check(form.querySelector('dialog[open]'), 'leave warning');
  form.querySelector('dialog button').click();
  check(!form.querySelector('dialog[open]') && field('title').value === 'New title', 'continue editing');
  await edit(field('title'), '');
  check(!guarded(), 'painting restored');
  const input = { title: '  New  ', medium: '', description: 'Line one\n\nLine two',
    width: '12.50', height: '24', depth: '', price: '2.345', availability: 'sold' };
  for (const [name, value] of Object.entries(input)) field(name).value = value;
  const submit = visibility => form.querySelector('button[value="' + visibility + '"]').click();
  async function failure(visibility, message) {
    pendingSave = Promise.withResolvers();
    submit(visibility);
    await waitFor(() => form.querySelector('fieldset').disabled, 'pending');
    submit(visibility);
    pendingSave.resolve();
    await waitFor(() => !form.querySelector('fieldset').disabled && form.querySelector('[role=alert]'), 'failure feedback');
    const alert = form.querySelector('[role=alert]').textContent;
    check(alert.includes(message) && alert.includes(visibility), 'feedback');
    for (const [name, value] of Object.entries(input)) check(field(name).value === value, name);
  }
  field('availability').dispatchEvent(new Event('change', { bubbles: true }));
  await failure('draft', 'Invalid price');
  check(guarded(), 'failed save lost changes');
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
    await prepared();
  }

  async function prepared() {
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
    check(field('photo').files[0] === photo, 'small file changed');
    check(preview() && !saved() && form.textContent.includes('Selected image (unsaved)'), 'new selection');
    check(button('Change image') && !button('Cancel replacement'), 'new image controls');
    button('Remove selection').click();
    await tick();
    check(!preview() && button('Choose image'), 'remove new selection');
  }
  // Open an existing painting as a fresh editor, carrying the fixture inputs.
  painting = { ...painting, photo_ids: ['old'] };
  form = await mountEditor(form);
  for (const [name, value] of Object.entries(input)) field(name).value = value;
  field('availability').dispatchEvent(new Event('change', { bubbles: true }));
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
  check(saved().src.endsWith('?photo=old') && document.activeElement === button('Choose image'), 'saved image and focus');
  await select(file);
  check(preview() && field('photo').files[0] === file, 'reselect');
  const zone = button('Change image').closest('.border-dashed');
  async function drag(type, ...files) {
    const dataTransfer = new DataTransfer();
    for (const item of files) dataTransfer.items.add(item);
    if (!files.length) dataTransfer.setData('text/plain', 'text');
    const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
    zone.dispatchEvent(event);
    if (type !== 'dragleave') check(event.defaultPrevented, 'navigation');
    await tick();
  }
  await drag('dragover', file);
  check(zone.textContent.includes('Drop image here'), 'highlight');
  await drag('dragleave', file);
  check(!zone.textContent.includes('Drop image here'), 'leave');
  const entry = DataTransferItem.prototype.webkitGetAsEntry;
  DataTransferItem.prototype.webkitGetAsEntry = () => ({ isDirectory: true });
  await drag('drop', file);
  DataTransferItem.prototype.webkitGetAsEntry = entry;
  check(zone.textContent.includes('Folders and links'), 'folder');
  await drag('drop', file, file);
  check(zone.textContent.includes('one image'), 'multiple files');
  await drag('drop');
  check(zone.textContent.includes('Folders and links'), 'non-file');
  await drag('drop', new File(['gif'], 'test.gif', { type: 'image/gif' }));
  check(!preview() && form.textContent.includes('Rejected image'), 'unsupported drop');
  const huge = png.slice();
  new DataView(huge.buffer).setUint32(16, 30000000);
  for (const [invalid, message] of [
    [new File([huge], 'huge.png', { type: 'image/png' }), '40 megapixels'],
    [new File(['broken'], 'broken.png', { type: 'image/png' }), 'Cannot read'],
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
  const limit = 4 * 1024 ** 2;
  const transparent = new File([png, new Uint8Array(limit)], 'transparent.png', { type: 'image/png' });
  const webp = Uint8Array.from(atob(canvas.toDataURL('image/webp').split(',')[1]), c => c.charCodeAt(0));
  await select(new File([webp, new Uint8Array(limit)], 'sample.webp', { type: 'image/webp' }));
  check(field('photo').files[0]?.type === 'image/webp' && field('photo').files[0].size <= limit, 'WebP optimization');
  const nativeEncode = HTMLCanvasElement.prototype.toBlob;
  for (const output of [null, new Blob([new Uint8Array(limit + 1)], { type: 'image/webp' })]) {
    let attempts = 0;
    HTMLCanvasElement.prototype.toBlob = callback => { attempts++; callback(output); };
    await select(transparent);
    check(attempts === (output ? 3 : 1) && !preview() && !field('photo').files.length, 'encoding failure');
    submit('draft');
    check(submissions === 2, 'failed encoding submitted');
  }
  HTMLCanvasElement.prototype.toBlob = nativeEncode;
  await select(transparent);
  const alpha = await createImageBitmap(field('photo').files[0]);
  const context = canvas.getContext('2d');
  context.drawImage(alpha, 0, 0);
  check(alpha.width === 3 && alpha.height === 2 && context.getImageData(0, 0, 1, 1).data[3] === 0, 'alpha and no upscale');
  alpha.close();

  for (const remove of [true, false]) {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
      gate.then(() => nativeEncode.call(this, callback, ...args));
    };
    await drag('drop', transparent);
    check(form.textContent.includes('Preparing image...') && button('Save draft').disabled, 'pending');
    form.requestSubmit();
    check(!field('photo').files.length && submissions === 2, 'pending submission');
    if (remove) button('Cancel replacement').click();
    else await drag('drop', file);
    release();
    await prepared();
    check(remove ? !preview() : sources.get(preview().src) === file, 'stale result');
    HTMLCanvasElement.prototype.toBlob = nativeEncode;
  }

  const original = new File([await (await fetch('/photo.jpg')).blob()], 'phone.jpg', { type: 'image/jpeg' });
  await drag('drop', original);
  await prepared();
  file = field('photo').files[0];
  check(original.size > limit && file?.size <= limit && file.type === 'image/jpeg', 'JPEG optimization');
  check(form.textContent.includes('phone.jpg') && form.textContent.includes('Optimized: JPEG'), 'optimized metadata');
  const rotated = await createImageBitmap(file);
  check(rotated.width === 1600 && rotated.height === 2400, 'orientation and aspect ratio');
  rotated.close();
  await fetch('/measurement?' + file.size);
  url = preview().src;
  check(sources.get(url) === file, 'optimized preview');
  const baseline = painting;
  painting = { ...painting, revision: 'concurrent', title: 'Other edit', photo_ids: ['other'] };
  render();
  await waitFor(() => document.querySelector('[data-rendered-revision="concurrent"]'),
    'concurrent painting revision did not commit');
  check(form.isConnected && field('title').value === input.title && field('revision').value === 'original' &&
    saved().src.endsWith('?photo=old') && preview().src === url, 'revalidation mixed the editing baseline');
  let deleteRevision;
  window.confirmDeletion = async (_, revision) => {
    deleteRevision = revision;
    return { error: 'Stale deletion' };
  };
  const openDeletion = [...document.querySelectorAll('button')].find(b => b.textContent === 'Delete painting');
  openDeletion.click();
  const deletion = document.querySelector('dialog[open]');
  check(!deletion.textContent.includes('Other edit'), 'delete confirmation switched snapshots');
  deletion.querySelector('[name=confirm]').click();
  await waitFor(() => deletion.querySelector('[role=alert]'), 'stale deletion feedback');
  check(deleteRevision === 'original', 'delete used a concurrent revision');
  deletion.querySelector('button').click();
  painting = baseline;
  accessUnavailable = true;
  await failure('hidden', 'Could not confirm the save');
  check(preview().src === url && form.isConnected && field('photo').files[0] === file, 'editor reset after access check failed');
  accessUnavailable = false;
  await failure('hidden', 'Database failure');
  check(preview().src === url && field('photo').files[0] === file, 'lost selected file');
  submit('hidden');
  await waitFor(() => field('revision').value === 'saved', 'successful save');
  check(!preview() && revoked.has(url) && button('Choose image'), 'clear preview');
  check(field('revision').value === 'saved', 'confirmed revision');
  check(saved().src.endsWith('?photo=new'), 'refreshed saved image');
  check(uploads.length === 3 && uploads.every(upload => upload === file), 'same optimized file on retries');
  check(submissions === 5 && writes === 2, 'duplicate submission');
  check(form.querySelector('[role=status]') && !field('photo').files.length, 'successful save');
  check(field('title').value === 'New' && painting.visibility === 'hidden', 'saved values');
  field('availability').value = 'available';
  field('availability').dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  check(!form.querySelector('[role=status]'), 'stale success');
  await tick();
  check(guarded(), 'availability dirty');
  field('availability').value = 'sold';
  field('availability').dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  check(!guarded(), 'saved fields restored');
  await select(transparent);
  check(guarded(), 'pending image alone');
  button('Cancel replacement').click();
  await tick();
  check(!guarded(), 'image cancellation restored saved state');
  painting = { ...painting, photo_ids: ['first', 'second', 'third'] };
  form = await mountEditor(form);
  const ids = () => new FormData(form).getAll('photoId').join();
  button('Make primary').click();
  await tick();
  check(ids() === 'second,first,third' && guarded(), 'primary selection');
  button('Move down').click();
  await tick();
  check(ids() === 'second,third,first', 'secondary order');
  button('Remove photo').click();
  await tick();
  check(ids() === 'third,first' && new FormData(form).get('removedId') === 'second', 'staged removal');
  button('Undo photo changes').click();
  await tick();
  check(ids() === 'first,second,third' && !guarded(), 'undo');
  field('target').value = 'add';
  field('target').dispatchEvent(new Event('change', { bubbles: true }));
  await select(transparent);
  check(new FormData(form).get('target') === 'add' && button('Remove selection'), 'individual addition');
  button('Remove selection').click();
  await tick();
  await checkProfile();
}
run().catch(error => fetch('/result?status=' + encodeURIComponent(error.message)));

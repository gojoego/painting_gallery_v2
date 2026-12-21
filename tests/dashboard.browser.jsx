import { waitFor } from './browser-wait.mjs';
import { CollectionForm } from '../app/admin/collections/collection-form';
import { DeleteButton } from '../app/admin/paintings/[id]/delete-button';
import { OrderForm } from '../app/admin/order/order-form';
import { Photos } from '../app/gallery/[id]/photos';
import Gallery from '../app/gallery/page';
import { createRoot } from 'react-dom/client';
import { Inactivity } from '../app/admin/inactivity';
import { UnsavedChanges } from '../app/admin/unsaved-changes';
import Admin from '../app/admin/page';

const tick = () => new Promise(resolve => setTimeout(resolve, 60));
function check(value, message) {
  if (!value) throw new Error(message);
}
const paintings = [
  { id: 'tall', medium: 'Oil on canvas', price_cents: 1200, created_at: '2026-01-03', photo_path: 'private-a', title: 'W'.repeat(200), visibility: 'hidden', availability: 'sold' },
  { id: 'wide', collection_id: 'series', featured: true, medium: 'Oil on linen', price_cents: null, created_at: '2026-01-02', photo_path: 'private-b', title: 'Landscape', visibility: 'published', availability: 'available' },
  { id: 'blank', medium: null, price_cents: 500, created_at: '2026-01-01', title: null, visibility: 'draft', availability: 'available' },
];
let queries = 0;
let rows = paintings;
window.created = window.exited = 0;
const root = createRoot(document.querySelector('main'));
const buttons = () => [...document.querySelectorAll('[role=group] button')];
const links = () => [...document.querySelectorAll('a[href^="/admin/paintings/"]')];

function selected(index) {
  check(buttons().length === 2 && buttons().every((button, i) =>
    button.getAttribute('aria-pressed') === String(i === index) && button.tabIndex === 0
    && button.textContent === ['Grid', 'List'][i]), 'accessible selected state ' + index);
  check(document.querySelector(index ? '.admin-list' : '.studio-grid'), 'layout ' + index);
}

async function choose(index) {
  const button = buttons()[index];
  button.focus();
  button.click();
  await tick();
  selected(index);
  check(document.activeElement === button, 'focus retained');
}

function summary() {
  return [...document.querySelectorAll('dl > div')].map(card =>
    card.querySelector('dt').textContent + '=' + card.querySelector('dd').textContent).join(',');
}

async function checkManagement() {
  const search = document.querySelector('input[type=search]');
  const [visibility, availability, sort, collection] = document.querySelectorAll('select');
  const reset = [...document.querySelectorAll('button')].find(button => button.textContent === 'Reset filters');
  const count = document.querySelector('[role=status]');
  const totals = 'Total paintings=3,Published=1,Available=2,Sold=1';
  const order = () => links().map(link => link.pathname.split('/').pop()).join(',');
  check(summary() === totals, 'collection totals');
  for (const field of [search, visibility, availability, sort, collection, reset]) {
    field.focus();
    check(field === document.activeElement && field.tabIndex === 0, 'control keyboard access');
    if (field !== reset) check(field.labels.length === 1, 'control label');
  }
  async function change(field, value) {
    const prototype = field === search ? HTMLInputElement.prototype : HTMLSelectElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, value);
    field.dispatchEvent(new Event(field === search ? 'input' : 'change', { bubbles: true }));
    await tick();
  }
  for (const [value, expected] of Object.entries({
    oldest: 'blank,wide,tall', az: 'wide,blank,tall', za: 'tall,blank,wide',
    low: 'blank,tall,wide', high: 'tall,blank,wide', newest: 'tall,wide,blank',
  })) {
    await change(sort, value);
    check(order() === expected, 'dashboard sort ' + value);
  }
  await change(collection, 'series');
  check(order() === 'wide' && links()[0].textContent.includes('Featured'), 'collection and featured flag');
  await change(collection, 'none');
  check(order() === 'tall,blank', 'unassigned filter');
  await change(collection, '');
  await change(search, 'dSCa');
  check(order() === 'wide', 'title search');
  await change(search, 'UnTiT');
  check(order() === 'blank', 'untitled search');
  await change(search, 'IL on');
  await change(sort, 'oldest');
  check(order() === 'wide,tall' && count.textContent === '2 paintings', 'medium and sort');
  await change(visibility, 'hidden');
  await change(availability, 'sold');
  for (const view of [0, 1]) {
    await choose(view);
    check(order() === 'tall' && count.textContent === '1 painting', 'combined filters');
    check(summary() === totals && document.documentElement.scrollWidth <= innerWidth, 'mobile totals');
  }
  await change(availability, 'available');
  check(!links().length && count.textContent === '0 paintings' && summary() === totals &&
    document.querySelector('.empty-state').textContent.includes('No matching paintings'), 'no results');
  reset.click();
  await tick();
  selected(1);
  check(!search.value && !visibility.value && !availability.value && sort.value === 'newest' &&
    order() === 'tall,wide,blank' && count.textContent === '3 paintings', 'reset controls and results');
}

async function run() {
  const denied = new Error('denied');
  window.artist = () => { throw denied; };
  check(await Admin({ searchParams: Promise.resolve({}) }).catch(error => error) === denied, 'artist guard');
  window.artist = () => ({
    from(table) {
      if (table === 'painting_lifecycle') return { select() { return this; }, neq() { return this; }, order: () => ({ data: [] }) };
      if (table === 'collections') return { select: () => ({ order: () => ({ data: [{ id: 'series', name: 'Oils' }] }) }) };
      check(table === 'paintings', 'collection');
      return this;
    },
    select() { return this; },
    order(column, options) {
      if (column === 'created_at') {
        check(options.ascending === false, 'creation order');
        return this;
      }
      check(column === 'id' && options.ascending === true, 'tie breaker');
      queries++;
      return { data: rows };
    },
  });
  async function render(key) {
    const page = await Admin({ searchParams: Promise.resolve({}) });
    root.render(<div key={key}>{page}</div>);
    await tick();
  }
  await render('initial');
  if (!sessionStorage.getItem('reloaded')) {
    selected(0);
    await choose(1);
    sessionStorage.setItem('reloaded', 'yes');
    location.reload();
    return;
  }
  selected(1);
  const cards = links();
  check(cards.length === 3 && document.querySelector('a[href="/admin/profile"]'), 'profile and paintings');
  for (const [i, painting] of paintings.entries()) {
    const card = cards[i];
    check(card.pathname === '/admin/paintings/' + painting.id && card.tabIndex === 0, 'editor link');
    check(card.textContent.includes(painting.title ?? 'Untitled') && card.textContent.includes(painting.visibility)
      && card.textContent.toLowerCase().includes(painting.availability), 'painting details');
    if (painting.photo_path) {
      const img = card.querySelector('img');
      await img.decode();
      check(img.getAttribute('src') === '/artwork/' + painting.id, 'authorized route');
    } else check(card.textContent.includes('No photo'), 'placeholder');
  }
  for (const [width, columns] of [[1280, 4], [800, 3], [451, 2], [390, 2], [320, 1]]) {
    window.frameElement.style.width = width + 'px';
    await tick();
    for (const view of [0, 1]) {
      await choose(view);
      check(innerWidth === width && document.documentElement.scrollWidth <= width, 'overflow ' + width + '/' + view);
      if (!view) check(getComputedStyle(cards[0].parentElement).gridTemplateColumns.split(' ').length === columns, 'columns ' + width);
      check(links().every((card, i) => card === cards[i]), 'stable links');
      for (const img of document.images) check(getComputedStyle(img).objectFit === 'contain', 'full image');
    }
  }
  const tabOrder = [...document.querySelectorAll('a[href], button, input, select')];
  const start = tabOrder.indexOf(buttons()[0]);
  check(tabOrder[start + 1] === buttons()[1] && tabOrder[start + 2] === document.querySelector('input[type=search]'), 'selector to editor tab order');
  for (const target of [...buttons(), ...cards]) {
    target.focus();
    check(document.activeElement === target && target.tabIndex === 0, 'keyboard focus');
  }
  await checkManagement();
  check(queries === 1, 'view changes fetched data');
  const originalFetch = window.fetch;
  window.fetch = async () => { window.exited++; return new Response(null, { status: 503 }); };
  for (const button of document.querySelectorAll('form button')) button.click();
  await tick();
  window.fetch = originalFetch;
  check(document.querySelector('dialog[open] [role=alert]'), 'manual sign-out failure');
  check(window.created === 1 && window.exited === 1, 'create and sign out');
  localStorage.setItem('studio.artworkView', 'invalid');
  await render('invalid');
  selected(0);
  Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  await render('blocked');
  selected(0);
  await choose(1);
  rows = [];
  await render('empty');
  check(summary() === 'Total paintings=0,Published=0,Available=0,Sold=0', 'empty totals');
  check(document.querySelector('.empty-state').textContent.includes('Your next painting'), 'empty message');
  check(!links().length && document.querySelector('.empty-state') && document.body.textContent.includes('Create a painting'), 'empty');
  await choose(1);
  check(document.querySelector('.empty-state'), 'empty list');
  await artworkControls();
  root.unmount();
  await checkInactivity();
  return 'PASS';
}
async function artworkControls() {
  let saved = { id: 'series', revision: 'one', name: 'Dawn', description: 'Morning' };
  let submitted;
  window.collection = form => {
    submitted = Object.fromEntries(form);
    if (submitted.intent === 'reload') return { saved, success: 'Reloaded' };
    if (submitted.revision !== saved.revision) return { error: 'Conflict' };
    if (!submitted.name.trim()) return { error: 'Invalid' };
    saved = { ...saved, name: submitted.name, revision: 'three' };
    return { saved, success: 'Saved' };
  };
  const renderCollection = () => root.render(<CollectionForm key={saved.id} item={saved} />);
  renderCollection();
  await tick();
  const fields = () => document.querySelector('form').elements;
  const submit = async intent => {
    document.querySelector('button[value=' + intent + ']').click();
    await tick();
  };
  fields().namedItem('name').value = '   ';
  await submit('update');
  check(fields().namedItem('name').value === '   ', 'retain invalid input');
  fields().namedItem('name').value = 'Local edit';
  // Second editor saves, then an unrelated collection action revalidates the page.
  saved = { ...saved, revision: 'two', name: 'Other edit', description: 'Evening' };
  renderCollection();
  await tick();
  await submit('update');
  check(submitted.revision === 'one' && submitted.description === 'Morning' &&
    submitted.name === 'Local edit' && document.querySelector('[role=alert]'), 'stale edit');
  fields().namedItem('confirm').checked = true;
  await submit('delete');
  check(submitted.revision === 'one' && saved.name === 'Other edit', 'stale delete');
  await submit('reload');
  check(fields().namedItem('name').value === 'Other edit' && fields().description.value === 'Evening', 'reload');
  fields().namedItem('name').value = 'New edit';
  await submit('update');
  check(fields().revision.value === 'three' && fields().namedItem('name').value === 'New edit', 'advance saved baseline');
  let attempts = 0;
  const deletion = Promise.withResolvers();
  window.removePainting = async () => { attempts++; await deletion.promise; return { error: 'Stale revision' }; };
  root.render(<DeleteButton id="tall" revision="test" title="Sunset" />);
  await tick();
  const remove = document.querySelector('button');
  const dialog = document.querySelector('dialog');
  remove.click();
  check(dialog.open && dialog.textContent.includes('Sunset') && dialog.textContent.includes('permanently'), 'confirmation');
  dialog.querySelector('button').click();
  check(!dialog.open && !attempts, 'cancel deletion');
  remove.click();
  const confirm = dialog.querySelector('[name=confirm]');
  confirm.click();
  await waitFor(() => confirm.disabled, 'deletion pending');
  confirm.click();
  deletion.resolve();
  await waitFor(() => dialog.querySelector('[role=alert]'), 'deletion result');
  check(attempts === 1 && dialog.querySelector('[role=alert]'), 'duplicate deletion');

  let order;
  window.order = form => { order = form.getAll('painting'); return { error: 'Stale order' }; };
  root.render(<OrderForm items={paintings.map(p => ({ ...p, revision: p.id }))} saved={false} />);
  await tick();
  const down = document.querySelector('li button:last-child');
  down.focus();
  check(down === document.activeElement, 'keyboard reorder');
  down.click();
  await tick();
  check(document.querySelector('li input').value === 'wide' && document.documentElement.scrollWidth <= innerWidth, 'mobile order');
  document.querySelector('form').requestSubmit();
  await tick();
  check(order.join() === 'wide,tall,blank' && document.querySelector('[role=alert]'), 'order persistence payload');
  const transfer = new DataTransfer();
  const rows = document.querySelectorAll('li');
  rows[0].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: transfer }));
  rows[1].dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));
  await tick();
  check(document.querySelector('li input').value === 'tall', 'drag order');

  root.render(<Photos id="tall" title="Painting" images={['first','second']} />);
  await tick();
  const second = document.querySelectorAll('button')[1];
  second.focus();
  second.click();
  await tick();
  check(document.querySelector('img').src.endsWith('?photo=second') && second.getAttribute('aria-pressed') === 'true', 'thumbnail');
  window.publicWorks = [{ ...paintings[1], collection: { id: 'series', name: 'Oils' } },
    { ...paintings[2], visibility: 'published' }];
  window.publicWorks.push(...['third', 'fourth'].map(id => ({ ...window.publicWorks[1], id })));
  root.render(await Gallery({ searchParams: Promise.resolve({}) }));
  await tick();
  check([...document.querySelectorAll('.art-card img')].map(img => img.loading).join() ===
    'eager,eager,eager,lazy', 'first gallery row loading');
  root.render(await Gallery({ searchParams: Promise.resolve({ collection: 'series' }) }));
  await tick();
  check(document.querySelectorAll('.art-card').length === 1 && document.querySelector('a[href="/gallery"]'), 'public series');
}

// Independent same-origin browsing contexts share storage and BroadcastChannel.
// Only the test clock is accelerated. The component uses its production limits.
async function timerTab() {
  Date.now = () => parent.clock;
  // Run the actual timer callbacks with a shortened wait in the final case.
  if (location.search === '?fast') {
    const schedule = window.setTimeout.bind(window);
    window.setTimeout = (fn, delay, ...args) => {
      if (delay === 28 * 60_000 || delay === 1000) {
        return schedule(() => {
          parent.clock += delay === 1000 ? 120_000 : delay;
          fn(...args);
        }, 150);
      }
      return schedule(fn, delay, ...args);
    };
  }
  window.fetch = async (url, options) => {
    if (url !== '/admin/sign-out' || options.method !== 'POST') throw new Error('unexpected request');
    parent.requests++;
    return new Response(null, { status: parent.respond });
  };
  root.render(<><Inactivity /><UnsavedChanges dirty saving={false} /><a href="/away">Leave</a></>);
  await tick();
  window.ready = true;
}

async function checkInactivity() {
  parent.clock = Date.now();
  parent.requests = 0;
  parent.respond = 503;
  async function openTab(path = '/timer') {
    const tab = parent.document.createElement('iframe');
    tab.src = path;
    parent.document.body.append(tab);
    for (let i = 0; i < 50 && !tab.contentWindow.ready; i++) await tick();
    check(tab.contentWindow.ready, 'timer tab mounted');
    return tab.contentWindow;
  }
  const first = await openTab();
  const other = await openTab();
  const warning = tab => tab.document.querySelector('dialog[open][aria-labelledby=idle-title]');
  const advance = async (seconds, tab) => {
    parent.clock += seconds * 1000;
    tab.dispatchEvent(new tab.Event('pageshow'));
    await tick();
  };
  await advance(27 * 60, first);
  first.dispatchEvent(new first.Event('keydown'));
  await tick();
  await advance(3 * 60, other);
  check(!warning(other) && !parent.requests, 'cross-tab activity');
  await advance(25 * 60, other);
  check(warning(other)?.textContent.includes('2:00') && warning(other).textContent.includes('unsaved'), '28 minute warning');
  await advance(61, other);
  check(warning(other).textContent.includes('0:59'), 'wall-clock countdown');
  await advance(0, first);
  warning(first).querySelector('button').click();
  await tick();
  check(!warning(first) && !warning(other) && !parent.requests, 'stay signed in across tabs');
  first.document.querySelector('a').click();
  check(first.document.querySelector('dialog[open]'), 'dirty prompt open');
  await advance(31 * 60, first);
  check(parent.requests === 1 && warning(first)?.querySelector('[role=alert]'), 'sleep and failed sign-out');
  check(!first.dispatchEvent(new first.Event('beforeunload', { cancelable: true })), 'failure preserved edits');
  parent.respond = 204;
  warning(first).querySelector('button').click();
  for (let i = 0; i < 50 && [first, other].some(tab => tab.location.pathname !== '/admin/login'); i++) await tick();
  check([first, other].every(tab => tab.location.search === '?expired=1'), 'confirmed logout propagated');
  const manual = await openTab();
  await advance(28 * 60, manual);
  warning(manual).querySelector('button:last-child').click();
  for (let i = 0; i < 50 && manual.location.pathname !== '/admin/login'; i++) await tick();
  check(manual.location.pathname === '/admin/login' && !manual.location.search, 'explicit sign out');
  const automatic = await openTab('/timer?fast');
  for (let i = 0; i < 50 && automatic.location.pathname !== '/admin/login'; i++) await tick();
  check(automatic.location.search === '?expired=1', 'automatic sign-out from scheduled timers');
}

if (location.pathname === '/timer') timerTab();
else run().catch(error => error.message).then(status => {
  if (status) fetch('/result?status=' + encodeURIComponent(status));
});

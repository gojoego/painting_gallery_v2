import { createRoot } from 'react-dom/client';
import Admin from '../app/admin/page';

const tick = () => new Promise(resolve => setTimeout(resolve, 60));
function check(value, message) {
  if (!value) throw new Error(message);
}
const paintings = [
  { id: 'tall', medium: 'Oil on canvas', price_cents: 1200, created_at: '2026-01-03', photo_path: 'private-a', title: 'W'.repeat(200), visibility: 'hidden', availability: 'sold' },
  { id: 'wide', medium: 'Oil on linen', price_cents: null, created_at: '2026-01-02', photo_path: 'private-b', title: 'Landscape', visibility: 'published', availability: 'available' },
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
  const [visibility, availability, sort] = document.querySelectorAll('select');
  const reset = [...document.querySelectorAll('button')].find(button => button.textContent === 'Reset filters');
  const count = document.querySelector('[role=status]');
  const totals = 'Total paintings=3,Published=1,Available=2,Sold=1';
  const order = () => links().map(link => link.pathname.split('/').pop()).join(',');
  check(summary() === totals, 'collection totals');
  for (const field of [search, visibility, availability, sort, reset]) {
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
  check(await Admin().catch(error => error) === denied, 'artist guard');
  window.artist = () => ({
    from(table) { check(table === 'paintings', 'collection'); return this; },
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
    const page = await Admin();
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
  for (const button of document.querySelectorAll('form button')) button.click();
  await tick();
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
  return 'PASS';
}
run().catch(error => error.message).then(status => {
  if (status) fetch('/result?status=' + encodeURIComponent(status));
});

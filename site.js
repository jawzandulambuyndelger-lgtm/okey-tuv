const header = document.querySelector('.header');
const menuToggle = header.querySelector('.menu-toggle');
const primaryNav = header.querySelector('#primary-nav');
const smallScreen = window.matchMedia('(max-width: 900px)');

function setMenu(open) {
  const isMobile = smallScreen.matches;
  menuToggle.hidden = !isMobile;
  header.classList.toggle('has-mobile-menu', isMobile);
  header.classList.toggle('menu-open', isMobile && open);
  menuToggle.setAttribute('aria-expanded', String(isMobile && open));
  primaryNav.inert = isMobile && !open;
}

setMenu(false);
smallScreen.addEventListener('change', () => setMenu(false));
menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
primaryNav.addEventListener('click', event => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('menu-open')) {
    setMenu(false);
    menuToggle.focus();
  }
});
document.addEventListener('click', event => {
  if (header.classList.contains('menu-open') && !header.contains(event.target)) setMenu(false);
});

const topbar = document.querySelector('.topbar');
new IntersectionObserver(([entry]) => {
  header.classList.toggle('is-stuck', entry.boundingClientRect.bottom <= 0);
}).observe(topbar);

const sectionLinks = [...header.querySelectorAll('nav a[data-section]')]
  .map(link => ({ link, section: location.pathname === '/' && document.getElementById(link.dataset.section) }))
  .filter(({ section }) => section);

function highlightSection() {
  const marker = header.getBoundingClientRect().bottom + 24;
  let active;
  let closest = -Infinity;

  for (const { link, section } of sectionLinks) {
    const top = section.getBoundingClientRect().top;
    if (top <= marker && top >= closest) {
      active = link;
      closest = top;
    }
  }

  for (const { link } of sectionLinks) {
    if (link === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

new ResizeObserver(() => {
  document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  highlightSection();
}).observe(header);
window.addEventListener('scroll', highlightSection, { passive: true });
highlightSection();

const tabs = document.querySelector('.catalog-tabs');

if (tabs) {
  const cards = [...document.querySelectorAll('.catalog [data-category]')];
  const status = document.querySelector('#filter-status');
  const empty = document.querySelector('#no-results');
  const tabButtons = [...tabs.querySelectorAll('button[data-group]')];
  const normalize = value => value.normalize('NFKC').toLocaleLowerCase('mn').trim();

  function filterCatalog() {
    const params = new URLSearchParams(location.search);
    const query = normalize((params.get('q') ?? '').slice(0, 120));
    const category = params.get('category') ?? '';
    const group = tabButtons.find(tab => tab.dataset.group === category
      || tab.dataset.members.split(' ').includes(category))?.dataset.group ?? '';
    const brand = params.get('brand');
    const country = params.get('country');
    let count = 0;
    for (const card of cards) {
      card.hidden = !query.split(/\s+/).every(word => normalize(card.dataset.search).includes(word))
        || (group && card.dataset.group !== group)
        || (brand && card.dataset.brand !== brand)
        || (country && card.dataset.country !== country);
      if (!card.hidden) count++;
    }
    status.textContent = `${count} бүтээгдэхүүн`;
    empty.hidden = count > 0;
    for (const tab of tabButtons) tab.setAttribute('aria-pressed', String(tab.dataset.group === group));
  }

  filterCatalog();
  tabs.hidden = false;
  tabs.addEventListener('click', event => {
    const tab = event.target.closest('button[data-group]');
    if (!tab) return;
    const query = tab.dataset.group ? `?category=${encodeURIComponent(tab.dataset.group)}` : '';
    history.replaceState(null, '', location.pathname + query + location.hash);
    filterCatalog();
  });
  window.addEventListener('popstate', filterCatalog);
}

for (const gallery of document.querySelectorAll('.gallery')) {
  const mainImage = gallery.querySelector('figure img');
  const source = gallery.querySelector('.gallery-source');
  const thumbnails = [...gallery.querySelectorAll('button')];
  for (const button of thumbnails) {
    button.addEventListener('click', () => {
      const image = button.querySelector('img');
      mainImage.src = image.src;
      mainImage.alt = image.alt;
      if (source) {
        source.hidden = !button.dataset.source;
        if (button.dataset.source) source.href = button.dataset.source;
      }
      for (const thumbnail of thumbnails) thumbnail.setAttribute('aria-pressed', String(thumbnail === button));
    });
  }
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-dialog], button[data-dialog]');
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const dialog = document.getElementById(link.dataset.dialog);
  if (!dialog?.showModal) return;
  event.preventDefault();
  if (!dialog.open) dialog.showModal();
});

for (const quotation of document.querySelectorAll('.quote-form')) {
  const product = new URLSearchParams(location.search).get('product');
  if ([...quotation.elements.product.options].some(option => option.value === product)) {
    quotation.elements.product.value = product;
  }
  const phone = quotation.elements.phone;
  const notes = quotation.elements.notes;
  const status = quotation.nextElementSibling;
  const button = quotation.querySelector('button');
  const buttonLabel = button.textContent;
  let pending = false;
  let previousPayload;
  let requestKey;

  function report(message, state) {
    status.hidden = false;
    status.dataset.state = state;
    status.textContent = message;
  }

  function updateNotes() {
    notes.required = quotation.elements.product.value === 'other';
    notes.labels[0].firstChild.textContent = notes.required ? 'Бүтээгдэхүүний нэр, нэмэлт тайлбар' : 'Нэмэлт тайлбар';
    notes.setCustomValidity('');
  }

  updateNotes();
  quotation.elements.product.addEventListener('change', updateNotes);
  quotation.addEventListener('input', event => event.target.setCustomValidity(''));
  quotation.addEventListener('invalid', event => {
    const field = event.target;
    if (field.validity.customError) return;
    if (field.validity.valueMissing) field.setCustomValidity('Энэ талбарыг бөглөнө үү.');
    else if (field.validity.typeMismatch) field.setCustomValidity('И-мэйл хаягийн форматыг шалгана уу.');
    else if (field.name === 'quantity') field.setCustomValidity('0.001-ээс 1,000,000 хүртэлх тоо хэмжээ оруулна уу.');
    else field.setCustomValidity('Оруулсан мэдээллээ шалгана уу.');
  }, true);
  quotation.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending) return;
    const normalizedPhone = phone.value.replace(/[\s()-]/g, '');
    if (!/^(?:\+976)?[1-9]\d{7}$/.test(normalizedPhone)) {
      phone.setCustomValidity('Монголын 8 оронтой утасны дугаар оруулна уу.');
      phone.reportValidity();
      return;
    }
    const fields = Object.fromEntries(new FormData(quotation));
    fields.quantity = String(quotation.elements.quantity.valueAsNumber);
    const payload = JSON.stringify(fields);
    if (payload !== previousPayload) {
      requestKey = globalThis.crypto?.randomUUID?.() ?? null;
      previousPayload = payload;
    }
    pending = true;
    button.disabled = true;
    button.textContent = 'Илгээж байна…';
    quotation.setAttribute('aria-busy', 'true');
    status.hidden = true;
    try {
      if (!requestKey) throw new Error('Вебсайтыг HTTPS эсвэл localhost хаягаар нээж дахин оролдоно уу.');
      const response = await fetch('/api/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestKey },
        body: payload,
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || !result.reference) {
        report(result.message ?? 'Хүсэлт хадгалагдсангүй. Дахин оролдоно уу.', 'error');
        return;
      }
      quotation.hidden = true;
      previousPayload = undefined;
      report(`Таны хүсэлт бүртгэгдлээ. Бүртгэлийн дугаар ${result.reference}.`, 'success');
    } catch (error) {
      report(requestKey ? 'Сервертэй холбогдож чадсангүй. Дахин оролдоно уу.' : error.message, 'error');
    } finally {
      pending = false;
      button.disabled = false;
      button.textContent = buttonLabel;
      quotation.removeAttribute('aria-busy');
      status.focus();
    }
  });
}

const contact = document.querySelector('.quick-contact');

if (contact) {
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && contact.open) {
      contact.open = false;
      if (contact.contains(document.activeElement)) contact.querySelector('summary').focus();
    }
  });
}

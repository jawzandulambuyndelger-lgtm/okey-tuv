import { readFileSync } from 'node:fs';
import { brands, catalogGroups, categories, products, units } from './catalog.mjs';

const shell = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
export const projects = JSON.parse(readFileSync(new URL('./projects.json', import.meta.url), 'utf8'));
const brandNames = new Map(brands);
const categoryNames = new Map(categories);
const groupByCategory = new Map(catalogGroups.flatMap(([group, , members]) => members.map(member => [member, group])));
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const productPath = product => `/products/${product.id}/`;
const logoFile = logo => `/assets/brands/${logo.includes('.') ? logo : logo + '.png'}`;

function page(title, description, main) {
  return shell
    .replace(/<title>.*?<\/title>/, () => `<title>${escape(title)} | ОКЕЙ Төв</title>`)
    .replace(/(<meta name="description" content=")[^"]+/, (_, prefix) => prefix + escape(description))
    .replace(/<!-- MAIN START -->[\s\S]*?<!-- MAIN END -->/, () => main);
}

function picture(image, loading = 'lazy') {
  return `<img src="${escape(image.file)}" alt="${escape(image.alt)}" loading="${loading}" decoding="async">`;
}

function productArtwork(product, loading) {
  const image = product.images[0];
  if (image) return picture(image, loading);
  const logo = brands.find(([id]) => id === product.brand)?.[2];
  return logo
    ? `<div class="brand-artwork">${picture({ file: logoFile(logo), alt: brandNames.get(product.brand) }, loading)}</div>`
    : `<div class="brand-artwork">${escape(brandNames.get(product.brand) ?? product.name)}</div>`;
}

function sourceLinks(product) {
  return `${product.source ? `<a href="${escape(product.source)}">Нийтлэл ↗</a>` : ''}
    ${product.maker ? `<a href="${escape(product.maker)}">Үйлдвэрлэгч ↗</a>` : ''}`;
}

function cards(items) {
  return `<div class="catalog">${items.map(product => {
    const brand = brandNames.get(product.brand);
    const category = categoryNames.get(product.category);
    const searchText = [product.name, brand, category, product.country, product.description, product.keywords, ...product.facts.map(([, value]) => value)].join(' ');
    return `<article class="card" data-category="${product.category}" data-group="${groupByCategory.get(product.category)}" data-brand="${product.brand ?? ''}" data-country="${escape(product.country)}" data-search="${escape(searchText)}">
      <a class="card-image ${product.poster ? 'poster' : ''}" href="${productPath(product)}" data-dialog="detail-${product.id}" aria-label="${escape(product.name)} — дэлгэрэнгүй">
        ${productArtwork(product)}
      </a>
      <div class="card-body">
        <p class="eyebrow">${escape([product.country, brand].filter(Boolean).join(' · '))}</p>
        <h3><a href="${productPath(product)}" data-dialog="detail-${product.id}">${escape(product.name)}</a></h3>
        <p>${escape(product.description)}</p>
        <div class="card-links">
          <a class="text-link" href="${productPath(product)}" data-dialog="detail-${product.id}">Дэлгэрэнгүй ↗</a>
        </div>
      </div>
    </article>`;
  }).join('')}</div>`;
}

function detailDialogs(items) {
  return items.map(product => dialog(`detail-${product.id}`, product.name, `
    <div class="detail-preview">
      <div class="dialog-artwork card-image ${product.poster ? 'poster' : ''}">${productArtwork(product)}</div>
      <div>${productDetails(product)}</div>
    </div>
  `)).join('');
}

function dialog(id, title, content) {
  return `<dialog class="site-dialog" id="${id}" aria-labelledby="${id}-title">
    <div class="dialog-header"><h2 id="${id}-title">${escape(title)}</h2>
      <form method="dialog"><button class="button button-light" aria-label="Цонх хаах">×</button></form>
    </div>${content}
  </dialog>`;
}

function productDetails(product) {
  const facts = [
    ...(product.brand ? [['Брэнд', brandNames.get(product.brand)]] : []),
    ...(product.country ? [['Үйлдвэрлэсэн улс', product.country]] : []),
    ...product.facts,
    ...(product.price != null ? [['Үнэ', product.price]] : []),
    ...(product.stock != null ? [['Үлдэгдэл', product.stock]] : []),
  ];
  return `<p>${escape(product.detail ?? product.description)}</p>
    ${facts.length ? `<dl class="specs">${facts.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : ''}`;
}

const faq = [
  ['Бүтээгдэхүүний үнийг яаж мэдэх вэ?', 'Та <a href="tel:+97677110556">7711-0556</a>, <a href="tel:+97611328454">11-328454</a> дугаарт холбогдон тухайн өдрийн бэлэн нөөц болон бөөний, жижиглэнгийн үнийн мэдээллийг авах боломжтой.'],
  ['Хэрхэн захиалах вэ?', 'Бэлэн байгаа барааг манай худалдааны төв дээр ирж үзэн шууд худалдан авах, эсвэл утсаар захиалга өгч Улаанбаатар хот дотор хүргүүлэн авах боломжтой.'],
  ['Испани плита хэрхэн захиалах вэ?', 'Бид Испанийн STN Cerámica үйлдвэрээс барилгын төслүүдэд зориулан 1 контейнер (1,000–1,200 м²) болон түүнээс дээш хэмжээгээр захиалга авдаг. Захиалга баталгаажсанаас хойш 2–3 сарын хугацаанд үйлдвэрээс шууд нийлүүлнэ. Төслийн захиалгын <a href="tel:+97699179777">9917-9777</a>, <a href="tel:+97688139150">8813-9150</a> дугаарт холбогдоно уу.'],
  ['Германы ламинатан шалны загварыг хаанаас үзэх вэ?', 'Сүхбаатар дүүрэг, Монгол Улсын Консерватори (Хөгжим бүжгийн коллеж)-ийн замын урд талд, 64-ийн автобусны буудлын дэргэдэх "ОКЕЙ Төв" дэлгүүрт хүрэлцэн ирж бодит загваруудыг үзэх боломжтой.'],
  ['Хүргэлт, нийлүүлэлтийн нөхцөлийг хэрхэн мэдэх вэ?', 'Худалдан авалтын үнийн дүн болон хэмжээнээс хамааран Улаанбаатар хот дотор хүргэлтийн үйлчилгээ үзүүлдэг. Дэлгэрэнгүй нөхцөлийг худалдааны зөвлөхөөс лавлана уу.'],
  ['Материалаа хэрхэн арчлах вэ?', 'Ламинатан шал, хулдаас, плитаны гадаргууг гэмтээхгүй цэвэрлэх, өнгө сэргээх зориулалттай БНСУ-ын GranzeWax (HJ-610) зэрэг мэргэжлийн арчилгааны бодисуудыг манай төвөөс авах боломжтой бөгөөд худалдааны зөвлөхүүд ашиглах зааврыг өгнө.'],
  ['ОКЕЙ төвтэй яаж холбогдох вэ?', 'Ерөнхий лавлах <a href="tel:+97677110556">7711-0556</a>, худалдааны зөвлөх <a href="tel:+97611328454">11-328454</a>, төслийн захиалга <a href="tel:+97699179777">9917-9777</a> дугаараар болон манай <a href="https://www.facebook.com/profile.php?id=100063902324347">албан ёсны Facebook хуудсаар</a> холбогдоорой.'],
];

export function homePage() {
  const featured = products.filter(product => product.featured);
  return shell.replace('<!-- FEATURED -->', () => cards(featured) + detailDialogs(featured))
    .replace('<!-- BRANDS -->', () => `<section class="brand-section"><div class="wrap section">
      <h2>Бидний хамтран ажилладаг брэндүүд</h2>
      <div class="brand-grid">${brands.map(([id, name, logo]) => `<button class="brand-card" type="button" data-dialog="brand-${id}" aria-haspopup="dialog" aria-label="${escape(name)} — дэлгэрэнгүй">
        <span class="brand-mark">${logo ? picture({ file: logoFile(logo), alt: '' }) : `<strong>${escape(name)}</strong>`}</span>
      </button>`).join('')}</div>
      ${brands.map(([id, name, logo, description]) => dialog(`brand-${id}`, name, `
        ${logo ? `<div class="brand-mark brand-dialog-mark">${picture({ file: logoFile(logo), alt: '' })}</div>` : ''}
        <p>${escape(description)}</p>
      `)).join('')}
    </div></section>`)
    .replace('<!-- PORTFOLIO -->', () => projects.length ? `<section class="wrap section" id="portfolio"><h2>Хэрэгжүүлсэн төслүүд</h2>
      ${projectCards()}
    </section>` : '');
}

export function faqPage() {
  return page('Түгээмэл асуулт, хариулт', 'ОКЕЙ төвийн түгээмэл асуулт, хариулт.', `<section class="faq-section" id="faq"><div class="wrap section faq-inner">
      <h1 class="page-title">Түгээмэл асуулт, хариулт</h1>
      <div class="accordion">${faq.map(([question, answer]) => `<details name="faq">
        <summary>${escape(question)} <span aria-hidden="true">+</span></summary>
        <div><p>${answer}</p></div>
      </details>`).join('')}</div>
    </div></section>`);
}

const options = entries => entries.map(([value, name]) => `<option value="${escape(value)}">${escape(name)}</option>`).join('');

export function catalogPage() {
  return page('Бүтээгдэхүүний каталог', 'Барилгын болон дотор заслын материалыг ангилал, брэнд, улсаар шүүж үзэх.', `
    <section class="wrap section" id="catalog">
      <a class="text-link back-link" href="/#materials">← Нүүр хуудас</a>
      <h1 class="page-title">Бүтээгдэхүүний каталог</h1>
      <div class="catalog-tabs" role="group" aria-label="Бүтээгдэхүүний ангилал" hidden>
        ${[['', 'Бүгд', []], ...catalogGroups].map(([value, name, members]) => `<button class="button button-light" type="button" data-group="${value}" data-members="${members.join(' ')}" aria-pressed="${!value}">${escape(name)}</button>`).join('')}
      </div>
      <p class="catalog-status" role="status" id="filter-status"></p>
      ${cards(products)}
      <div class="empty-state" id="no-results" hidden>
        <p>Энэ хайлт, шүүлтүүрт тохирох бүтээгдэхүүн одоогоор нийтлэгдээгүй байна.</p>
        <a class="text-link" href="tel:+97677110556">Худалдааны зөвлөхөөс лавлах ↗</a>
      </div>
    </section>
    ${detailDialogs(products)}`);
}

function gallery(images, poster = false) {
  const [first] = images;
  return `<div class="gallery ${poster ? 'gallery-poster' : ''}">
    <figure>${picture(first, 'eager')}
      ${first.source ? `<figcaption><a class="text-link gallery-source" href="${escape(first.source)}">Зургийн эх сурвалж ↗</a></figcaption>` : ''}
    </figure>
    ${images.length > 1 ? `<div class="thumbnails" role="group" aria-label="Нэмэлт зургууд">
      ${images.map((image, index) => `<button type="button" aria-pressed="${index === 0}" aria-label="${escape(image.alt)}" data-source="${escape(image.source ?? '')}">${picture(image)}</button>`).join('')}
    </div>` : ''}
  </div>`;
}

export function productPage(product) {
  const similar = products.filter(candidate => candidate.id !== product.id && candidate.category === product.category);
  return page(product.name, product.description, `
    <section class="wrap section">
      <a class="text-link back-link" href="/catalog/?category=${product.category}">← ${escape(categoryNames.get(product.category))}</a>
      <div class="detail-grid">
        ${product.images.length ? gallery(product.images, product.poster) : `<figure class="detail-brand">${productArtwork(product)}<figcaption>Бүтээгдэхүүний зураг хараахан нийтлэгдээгүй.</figcaption></figure>`}
        <div>
          <p class="eyebrow">${escape(categoryNames.get(product.category))}</p>
          <h1 class="page-title">${escape(product.name)}</h1>
          ${productDetails(product)}
          ${product.price == null || product.stock == null ? '<p class="muted">Үнэ, бэлэн нөөцийг худалдааны зөвлөхөөс лавлана уу.</p>' : ''}
          <div class="actions">
            <a class="button button-dark" href="tel:${product.category === 'tiles' ? '+97699179777' : '+97677110556'}">Утасдах ↗</a>
            <a class="button button-light" href="/catalog/">Бусад бүтээгдэхүүн үзэх</a>
          </div>
          <div class="card-links detail-sources">${sourceLinks(product)}</div>
        </div>
      </div>
      <div class="related">
        <h2>Ижил ангиллын бүтээгдэхүүн</h2>
        ${similar.length ? cards(similar) : '<p class="muted">Энэ ангилалд өөр бүтээгдэхүүн одоогоор нийтлэгдээгүй байна.</p>'}
      </div>
    </section>
    ${detailDialogs(similar)}`);
}

function projectCards() {
  return `<div class="catalog">${projects.map(project => `<article class="card">
    <a class="card-image" href="/portfolio/${project.id}/">${picture(project.images[0])}</a>
    <div class="card-body"><h3>${escape(project.name)}</h3>
      <p>${escape(project.materials.join(', '))}</p><p>${escape(project.summary)}</p>
      <a class="text-link" href="/portfolio/${project.id}/">Дэлгэрэнгүй үзэх ↗</a>
    </div>
  </article>`).join('')}</div>`;
}

export function projectPage(project) {
  const used = project.products.map(id => products.find(product => product.id === id));
  return page(project.name, project.summary, `<section class="wrap section">
    <a class="text-link back-link" href="/#portfolio">← Хэрэгжүүлсэн төслүүд</a>
    <h1 class="page-title">${escape(project.name)}</h1>
    <div class="detail-grid project-gallery">${gallery(project.images)}
      <div><p>${escape(project.description)}</p>
        <h2>Ашигласан материал</h2>
        <ul>${project.materials.map(material => `<li>${escape(material)}</li>`).join('')}</ul>
      </div>
    </div>
    ${used.length ? `<div class="related"><h2>Ашигласан бүтээгдэхүүн</h2>${cards(used)}</div>${detailDialogs([...new Set(used)])}` : ''}
  </section>`);
}

function quoteForm() {
  return `<form class="quote-form" action="/api/quotations" method="post">
    <label>Овог нэр<input name="name" autocomplete="name" required minlength="2" maxlength="100"></label>
    <label>Утасны дугаар<input name="phone" type="tel" autocomplete="tel" inputmode="tel" required maxlength="20" placeholder="9911 2233"></label>
    <label>И-мэйл (заавал биш)<input name="email" type="email" autocomplete="email" maxlength="254"></label>
    <label>Сонирхож буй бүтээгдэхүүн<select name="product" required>
      <option value="">Бүтээгдэхүүн сонгох</option>${options(products.map(product => [product.id, product.name]))}
      <option value="other">Бусад бүтээгдэхүүн</option>
    </select></label>
    <label>Тоо хэмжээ<input name="quantity" type="number" inputmode="decimal" min="0.001" max="1000000" step="0.001" required></label>
    <label>Хэмжих нэгж<select name="unit" required><option value="">Нэгж сонгох</option>${options(units.map(unit => [unit, unit]))}</select></label>
    <label class="quote-wide">Нэмэлт тайлбар<textarea name="notes" rows="3" maxlength="1500"></textarea></label>
    <button type="submit" class="button button-yellow quote-wide">Хүсэлт илгээх</button>
  </form>
  <p class="quote-status" role="status" tabindex="-1" hidden></p>`;
}

export function projectOrdersPage() {
  const steps = [
    ['Загвар ба хэмжээ сонгох', 'Манай оффис дээр ирж бодит дээж болон каталогоос сонголтоо хийж, шаардлагатай м²-ыг тооцоолно.'],
    ['Үнийн санал ба гэрээ', 'Төслийн хэмжээнээс хамаарсан тусгай хөнгөлөлттэй үнийн санал авч, нийлүүлэлтийн гэрээ байгуулна.'],
    ['Үйлдвэрлэл ба тээвэрлэлт', 'Испани дахь үйлдвэрт захиалга өгч, контейнероор Улаанбаатар хот руу тээвэрлэнэ (2–3 сар).'],
    ['Хүлээлгэн өгөх', 'Гаалийн бүрдүүлэлт хийгдсэн барааг таны барилгын талбайд эсвэл агуулахад хүлээлгэн өгнө.'],
  ];
  return page('Төслийн захиалга', 'Испани плита ба барилгын материалын бөөний нийлүүлэлт.', `
    <section class="project project-page-hero"><div class="wrap section">
      <p class="eyebrow eyebrow-light">ТӨСЛИЙН ЗАХИАЛГА</p>
      <h1 class="page-title">Барилгын төслийн бөөний нийлүүлэлт — Үйлдвэрээс таны талбайд шууд</h1>
      <p>Испанийн STN Cerámica плита, Германы ламинатан шал болон БНСУ-ын барилгын химийн нэмэлтүүдийг төслийн хэмжээгээр хамгийн таатай нөхцөлөөр нийлүүлнэ.</p>
      <div class="actions">
        <a class="button button-yellow" href="tel:+97699179777">9917-9777 Залгах</a>
        <a class="button button-outline" href="tel:+97688139150">8813-9150 Залгах</a>
      </div>
    </div></section>
    <section class="wrap section">
      <h2>Испани плитаны захиалгын нөхцөл</h2>
      <dl class="about-stats project-stats">
        <div><dt>1 контейнер</dt><dd>Захиалгын доод хэмжээ · 1,000–1,200 м²</dd></div>
        <div><dt>2–3 сар</dt><dd>Үйлдвэрээс шууд нийлүүлэх хугацаа</dd></div>
        <div><dt>100+ загвар</dt><dd>Гадна фасад, дотор хана, шалны плита</dd></div>
      </dl>
      <h2>Захиалга хийх алхам</h2>
      <ol class="project-steps">${steps.map(([title, detail], index) => `<li><span aria-hidden="true">${index + 1}</span><div><h3>${escape(title)}</h3><p>${escape(detail)}</p></div></li>`).join('')}</ol>
    </section>`);
}

export function aboutPage() {
  const home = homePage();
  return page('Бидний тухай', 'ОКЕЙ төвийн түүх ба хамтрагч брэндүүд.',
    home.match(/<section[^>]*id="about"[\s\S]*?<\/section>/)[0]
      .replace('<h2 id="about-title">', '<h1 class="page-title" id="about-title">')
      .replace('</h2>', '</h1>')
    + home.match(/<section class="brand-section"[\s\S]*?<\/section>/)[0]);
}

export function contactPage() {
  const contact = homePage().match(/<section[^>]*id="location"[\s\S]*?<\/section>/)[0]
    .replace('<h2 id="location-title">', '<h1 class="page-title" id="location-title">')
    .replace('</h2>', '</h1>');
  return page('Холбоо барих', 'ОКЕЙ төвийн хаяг, утас, газрын зураг.', contact);
}

export function quotationPage() {
  return page('Үнийн санал авах', 'ОКЕЙ төвд бүтээгдэхүүний үнийн саналын хүсэлт илгээх.', `
    <section class="wrap section quote-layout">
      <div>
        <a class="text-link back-link" href="/catalog/">← Бүтээгдэхүүний каталог</a>
        <h1 class="page-title">Үнийн санал авах</h1>
        <p>Бүтээгдэхүүн болон хэрэгтэй хэмжээгээ оруулна уу. Холбоо барих мэдээллийг хүсэлтийг боловсруулахад ашиглана.</p>
        <a class="text-link" href="tel:+97677110556">Утсаар лавлах · 7711 0556 ↗</a>
      </div>
      <div>${quoteForm()}</div>
    </section>`);
}

export function notFoundPage() {
  return page('Хуудас олдсонгүй', 'ОКЕЙ төвийн хуудас олдсонгүй.', `<section class="wrap section">
    <h1 class="page-title">Хуудас олдсонгүй</h1>
    <p>Холбоосыг шалгах эсвэл бүтээгдэхүүний каталог руу орно уу.</p>
    <a class="button button-dark" href="/catalog/">Каталог үзэх ↗</a>
  </section>`);
}

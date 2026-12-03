(() => {
  'use strict';

  const config = window.VYB_CONFIG;
  if (!config) throw new Error('Falta config.js. Generá la página con tools/build.mjs.');

  const mode = config.mode === 'booking' ? 'booking' : 'basic';
  const languages = config.language.available;
  let language = config.language.default;
  const $ = id => document.getElementById(id);
  const local = value => value && typeof value === 'object' ? (value[language] ?? value.en ?? '') : (value ?? '');
  const t = key => config.translations[language]?.[key] ?? config.translations[config.language.default]?.[key] ?? key;

  function validHttpsUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value.trim());
      return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }

  function safeImageSource(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    const source = value.trim();
    if (/[\u0000-\u001f\u007f<>"'\\]/.test(source) || source.startsWith('/') || source.startsWith('//') || source.split('/').includes('..')) return '';
    if (/^[a-z][a-z\d+.-]*:/i.test(source)) return validHttpsUrl(source);
    return source.startsWith('assets/') ? source : '';
  }

  const bookingMode = config.booking?.mode === 'modal' ? 'modal' : 'external';
  const candidateBookingUrl = validHttpsUrl(config.booking?.url);
  let bookingUrl = candidateBookingUrl;
  if (bookingMode === 'modal' && candidateBookingUrl) {
    const embeddedUrl = new URL(candidateBookingUrl);
    if (embeddedUrl.port || !embeddedUrl.hostname.toLowerCase().endsWith('.setmore.com')) bookingUrl = '';
  }
  const bookingUrlWasProvided = Boolean(String(config.booking?.url || '').trim());
  const whatsappUrl = externalAction('whatsapp');
  const requestConfig = config.booking?.request;
  const consultationForm = $('consultation-form');
  const consultationOnly = mode === 'booking' && config.booking?.consultationOnly === true && Boolean(whatsappUrl && consultationForm);
  const hasRequest = !consultationOnly && mode === 'booking' && Boolean(requestConfig && whatsappUrl && config.services?.length);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const requestService = $('request-service');
  const requestVariant = $('request-variant');
  const requestRemoval = $('request-removal');
  const requestAvailability = $('request-availability');
  const requestError = $('request-error');
  const serviceDisplay = config.serviceDisplay || { price: true, duration: true };

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach(element => { element.textContent = value ?? ''; });
  }

  function applyBranding() {
    const colorVariables = { ...(config.template?.defaults?.colors || {}), ...(config.brand?.colors || {}) };
    const cssMap = config.colorVariables || {};
    for (const [key, value] of Object.entries(colorVariables)) {
      const variable = cssMap[key] || defaultColorVariables[key];
      if (variable && /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) document.documentElement.style.setProperty(variable, value);
    }

    const business = config.business;
    setText('[data-business-name]', business.name);
    setText('[data-business-tagline]', business.tagline || '');
    setText('[data-business-demo]', business.demoLabel || '');
    setText('[data-copyright-year]', business.copyrightYear || new Date().getFullYear());
    setText('[data-business-year]', business.established || '');
    setText('[data-business-monogram]', makeMonogram());
    setText('[data-business-initial]', business.name.trim().charAt(0).toUpperCase());
    $('brand-link').setAttribute('aria-label', business.name);
    $('brand-link').title = business.name;
    $('hero-title').classList.toggle('hero-title-compact', config.brand?.compactHeroTitle === true);
    $('demo-ribbon').hidden = !business.demoLabel;
    $('footer-demo-label').hidden = !business.demoLabel;
    $('sample-price-note').hidden = !business.demoLabel;
    $('established').hidden = !business.established;

    const initials = business.name.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    $('brand-icon').textContent = initials;
    document.querySelector('.art-monogram').textContent = initials;
    const logo = safeImageSource(config.brand?.logoImage);
    if (logo) {
      const image = document.createElement('img');
      image.src = logo;
      image.alt = business.name + ' logo';
      $('brand-icon').replaceChildren(image);
    }
    const typography = {
      editorial: { sans: "'Manrope', sans-serif", display: "'Cormorant Garamond', Georgia, serif" },
      modern: { sans: "'Manrope', sans-serif", display: "'Manrope', sans-serif" },
      system: { sans: 'system-ui, sans-serif', display: 'Georgia, serif' }
    }[config.brand?.typography || 'editorial'];
    if (typography) { document.documentElement.style.setProperty('--sans', typography.sans); document.documentElement.style.setProperty('--display', typography.display); }
    document.title = config.seo.title;
    $('meta-description').content = config.seo.description;
  }

  const defaultColorVariables = {
    primary: '--gold', secondary: '--ink-2', backgroundDark: '--black', accentLight: '--gold-light',
    backgroundLight: '--paper', backgroundSoft: '--paper-soft', muted: '--muted', white: '--white', text: '--ink', button: '--button',
    buttonText: '--button-text', servicesBackground: '--services-bg', heroBackground: '--hero-bg',
    manifestoBackground: '--manifesto-bg', footerBackground: '--footer-bg', textOnDark: '--text-on-dark',
    textMutedOnDark: '--text-muted-on-dark', textMutedOnLight: '--text-muted-on-light',
    cardBackground: '--card-bg', cardBorder: '--card-border'
  };

  function makeMonogram() {
    const words = config.business.name.trim().split(/\s+/).filter(Boolean);
    return words.length > 1 ? `${words[0][0]} / ${words.at(-1)[0]}`.toUpperCase() : words[0].slice(0, 2).toUpperCase();
  }

  function applyImages() {
    const hero = safeImageSource(config.images.hero);
    const manifesto = safeImageSource(config.images.manifesto);
    $('hero-image').hidden = !hero;
    // Keep the interactive palette when a studio photo replaces the hero illustration.
    $('gallery-palette').hidden = !hero || Boolean(config.decorations?.length);
    const paletteHost = hero ? $('gallery-palette') : $('hero-art');
    const palette = $('editorial-art');
    if (palette.parentElement !== paletteHost) paletteHost.append(palette);
    palette.classList.toggle('reveal', Boolean(hero));
    $('story').hidden = config.showStory === false;
    $('studio-photo').hidden = !manifesto;
    const cover = $('hero-image').querySelector('img');
    if (cover) cover.alt = local(config.images.heroAlt);
    if (manifesto) $('manifesto-image').style.backgroundImage = `url("${manifesto.replaceAll('"', '%22')}")`;
    $('manifesto-image').setAttribute('aria-label', t('storyPhotoNote'));
  }

  function applyTranslations() {
    document.documentElement.lang = language;
    document.querySelectorAll('[data-i18n]').forEach(element => { element.textContent = t(element.dataset.i18n); });
    if (bookingUrl || consultationOnly) document.querySelector('[data-booking-unconfigured]')?.setAttribute('hidden', '');
    const nextLanguage = languages.find(candidate => candidate !== language);
    const languageButton = $('lang-toggle');
    languageButton.innerHTML = nextLanguage ? `${nextLanguage.toUpperCase()} <span aria-hidden="true">↗</span>` : '';
    languageButton.hidden = !nextLanguage;
    languageButton.setAttribute('aria-label', nextLanguage ? t('switchLanguage').replace('{language}', t(`languageName_${nextLanguage}`)) : '');
    $('main-nav').setAttribute('aria-label', t('navLabel'));
    $('menu-toggle').setAttribute('aria-label', $('main-nav').classList.contains('is-open') ? t('closeMenu') : t('openMenu'));
    $('lightbox-close').setAttribute('aria-label', t('galleryClose'));
    $('image-lightbox').setAttribute('aria-label', t('gallerySelected'));
    if ($('booking-modal')) {
      $('booking-modal-close').setAttribute('aria-label', t('bookingModalClose'));
      $('booking-frame').title = t('bookingModalTitle');
    }
    applyImages();
    renderServices();
    renderGallery();
    renderDecorations();
    renderBookingWorkflow();
    if (consultationOnly) renderConsultationAttachments();
    renderFaq();
    renderAftercare();
    renderHours();
    renderContacts();
    renderActions();
    observeRevealElements();
  }

  function formatPrice(amount, currency) {
    return new Intl.NumberFormat(config.language.numberLocale || (language === 'es' ? 'es-US' : 'en-US'), {
      style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2
    }).format(amount);
  }

  function makeServiceNode(service, index) {
    const action = mode === 'booking' ? document.createElement(!hasRequest && bookingUrl && bookingMode === 'external' ? 'a' : 'button') : document.createElement('div');
    action.id = 'service-' + service.id;
    if (mode === 'basic') action.tabIndex = -1;
    action.className = 'service-row reveal' + (mode === 'basic' ? ' service-row-static' : '');
    if (action.tagName === 'A') {
      action.href = bookingUrl;
      action.target = '_blank';
      action.rel = 'noopener noreferrer';
      action.setAttribute('aria-label', `${local(service.title)} — ${t('bookNow')}`);
    } else if (mode === 'booking') {
      action.type = 'button';
      action.setAttribute('aria-label', `${local(service.title)} — ${t('bookNow')}`);
      action.addEventListener('click', () => {
        if (consultationOnly) {
          closeMenu();
          $('consultation-subject').value = local(service.title);
          $('consultation-subject').focus({preventScroll:true});
          consultationForm.scrollIntoView({behavior: motion.matches ? 'instant' : 'smooth', block:'center'});
          return;
        }
        if (hasRequest) { openRequest(service.id); return; }
        if (bookingUrl && bookingMode === 'modal') openBookingModal(action);
        else showBookingStatus();
      });
    }

    if (service.image) {
      const image = document.createElement('img'); image.className = 'service-image'; image.src = safeImageSource(service.image); image.alt = local(service.title); image.loading = 'lazy'; image.width = 72; image.height = 72; action.append(image);
    }
    const number = document.createElement('span');
    number.className = 'service-index';
    number.textContent = String(index + 1).padStart(2, '0');
    const copy = document.createElement('span');
    copy.className = 'service-copy';
    const title = document.createElement('strong');
    title.textContent = local(service.title);
    copy.append(title);
    const descriptionText = local(service.description);
    if (descriptionText) {
      const description = document.createElement('small');
      description.textContent = descriptionText;
      copy.append(description);
    }
    if (Array.isArray(service.variants)) {
      const options = document.createElement('span');
      options.className = 'service-variants';
      for (const variant of service.variants) {
        const item = document.createElement('span');
        const label = document.createElement('span');
        label.textContent = local(variant.label);
        item.append(label);
        if (serviceDisplay.price) {
          const price = document.createElement('b');
          price.textContent = formatPrice(variant.price, service.currency);
          item.append(price);
        }
        options.append(item);
      }
      if (!service.variants.length && serviceDisplay.price) options.textContent = t('priceOnRequest');
      if (options.hasChildNodes()) copy.append(options);
    }
    if (Array.isArray(service.variants)) action.removeAttribute('aria-label');
    action.append(number, copy);
    if (serviceDisplay.duration) {
      const duration = document.createElement('span');
      duration.className = 'service-duration';
      duration.textContent = local(service.duration);
      action.append(duration);
    }
    if (serviceDisplay.price && !Array.isArray(service.variants)) {
      const price = document.createElement('span');
      price.className = 'service-price';
      price.textContent = formatPrice(service.price, service.currency);
      action.append(price);
    }
    if (mode === 'booking') {
      const icon = document.createElement('span');
      icon.className = 'service-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '↗';
      action.append(icon);
    }
    return action;
  }

  function renderServices() {
    const section = $('services');
    const list = $('service-list');
    const services = config.services || [];
    section.hidden = services.length === 0;
    list.dataset.showPrice = String(serviceDisplay.price);
    list.dataset.showDuration = String(serviceDisplay.duration);
    list.replaceChildren();
    services.forEach((service, index) => {
      const row = makeServiceNode(service, index);
      row.style.setProperty('--reveal-delay', (index % 3) * 55 + 'ms');
      list.append(row);
    });
    const priceNote = local(requestConfig?.priceNote);
    $('price-note').textContent = priceNote;
    $('price-note').hidden = !priceNote;
    const extraNote = local(requestConfig?.priceExtraNote);
    $('price-extra-note').textContent = extraNote;
    $('price-extra-note').hidden = !extraNote;
    const guide = $('service-guide');
    guide.replaceChildren(...services.map(service => {
      const link = document.createElement('a');
      link.href = '#service-' + service.id;
      link.textContent = local(service.title);
      return link;
    }));
    guide.hidden = services.length === 0;
  }

  function renderGallery() {
    const grid = $('gallery-grid');
    const gallery = config.images.gallery || [];
    $('gallery-inspiration').hidden = gallery.length > 0;
    grid.hidden = gallery.length === 0;
    grid.classList.toggle('gallery-flex', gallery.length !== 5);
    grid.classList.toggle('gallery-track', gallery.length > 3);
    $('gallery-controls').hidden = gallery.length <= 3;
    grid.replaceChildren();
    gallery.forEach((itemData, index) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'gallery-item reveal ' + (index === 0 && gallery.length === 3 ? 'gallery-large' : 'gallery-small') + (index === 2 && gallery.length === 3 ? ' second-small' : '');
      tile.dataset.imageIndex = String(index);
      tile.style.setProperty('--reveal-delay', (index % 3) * 65 + 'ms');
      const image = document.createElement('img');
      image.src = safeImageSource(itemData.src);
      image.alt = local(itemData.alt);
      image.loading = 'lazy';
      tile.append(image);
      if (config.images.showGalleryCaptions !== false) {
        const overlay = document.createElement('span');
        overlay.className = 'gallery-overlay';
        const label = document.createElement('span');
        label.textContent = local(itemData.label || itemData.caption || itemData.alt);
        const arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        overlay.append(label, arrow);
        tile.append(overlay);
      }
      grid.append(tile);
    });
    updateGalleryControls();
  }

  function renderDecorations() {
    const decorations = config.decorations || [];
    $('decorations').hidden = decorations.length === 0;
    $('decorations-list').replaceChildren(...decorations.map(name => {
      const item = document.createElement('li');
      item.textContent = local(name);
      return item;
    }));
  }

  const galleryTrack = $('gallery-grid');
  const galleryBack = $('gallery-back');
  const galleryNext = $('gallery-next');
  function updateGalleryControls() {
    galleryBack.disabled = galleryTrack.scrollLeft <= 1;
    galleryNext.disabled = galleryTrack.scrollLeft + galleryTrack.clientWidth >= galleryTrack.scrollWidth - 1;
  }
  function scrollGallery(direction) {
    const tile = galleryTrack.firstElementChild;
    if (!tile) return;
    const gap = parseFloat(getComputedStyle(galleryTrack).columnGap) || 0;
    galleryTrack.scrollBy({left: direction * (tile.offsetWidth + gap), behavior: motion.matches ? 'instant' : 'smooth'});
  }
  galleryBack.addEventListener('click', () => scrollGallery(-1));
  galleryNext.addEventListener('click', () => scrollGallery(1));
  galleryTrack.addEventListener('scroll', updateGalleryControls, { passive: true });
  window.addEventListener('resize', updateGalleryControls);

  function populateSelect(select, entries, label) {
    const value = select.value;
    const first = new Option(t('requestPlaceholder'), '');
    select.replaceChildren(first, ...entries.map(item => new Option(local(item[label]), item.id)));
    if (entries.some(item => item.id === value)) select.value = value;
  }

  function currentService() {
    return config.services.find(service => service.id === requestService.value);
  }

  function updateServiceOptions() {
    const service = currentService();
    const variants = service?.variants || [];
    populateSelect(requestVariant, variants, 'label');
    requestVariant.required = variants.length > 0;
    requestVariant.disabled = !requestVariant.required;
    $('request-variant-label').hidden = requestVariant.disabled;
    const removalIncluded = Boolean(service && service.id === requestConfig.standaloneRemovalService);
    requestRemoval.required = !removalIncluded;
    requestRemoval.disabled = removalIncluded;
    $('request-removal-label').hidden = removalIncluded;
  }

  function renderBookingWorkflow() {
    const policies = requestConfig?.policies || [];
    $('booking-workflow').hidden = !hasRequest;
    if (consultationForm) consultationForm.hidden = !consultationOnly;
    document.querySelectorAll('[data-guided-booking]').forEach(link => {
      link.hidden = link.hash === '#policies' ? !policies.length : !(hasRequest || consultationOnly);
    });
    $('policies').hidden = !policies.length;
    $('policy-list').replaceChildren(...policies.map((item, index) => {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      const paragraph = document.createElement('p');
      summary.textContent = local(item.title);
      paragraph.textContent = local(item.text);
      details.className = 'reveal';
      details.style.setProperty('--reveal-delay', (index % 3) * 50 + 'ms');
      details.append(summary, paragraph);
      return details;
    }));
    if (!hasRequest) return;
    $('booking-note').querySelector('[data-i18n="readPolicies"]').hidden = !policies.length;
    $('booking-note-title').textContent = requestConfig.depositPercent
      ? t('depositHeadline').replace('{percent}', requestConfig.depositPercent) : t('bookingPhotoTitle');
    $('booking-note').querySelector('[data-i18n="depositLabel"]').hidden = !requestConfig.depositPercent;
    $('booking-note').querySelector('[data-i18n="depositHelp"]').hidden = !requestConfig.depositPercent;
    populateSelect(requestService, config.services, 'title');
    populateSelect(requestRemoval, requestConfig.removalOptions, 'label');
    updateServiceOptions();
    if (!requestError.hidden) requestError.textContent = t('requestError');
  }

  function renderFaq() {
    if (!config.faq) return;
    const list = $('faq-list');
    const expanded = [...list.children].map(item => item.open);
    list.replaceChildren(...config.faq.map((entry, index) => {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      const answer = document.createElement('p');
      details.open = Boolean(expanded[index]);
      summary.textContent = local(entry.question);
      answer.textContent = local(entry.answer);
      if (entry.policyLink && !$('policies').hidden) {
        const link = document.createElement('a');
        link.href = '#policies';
        link.className = 'text-link';
        link.textContent = t('readPolicies');
        answer.append(document.createElement('br'), link);
      }
      details.append(summary, answer);
      return details;
    }));
  }

  function openRequest(id) {
    closeMenu();
    if (id && requestService.value !== id) {
      requestService.value = id;
      requestVariant.value = '';
      updateServiceOptions();
    }
    const target = id && requestVariant.required ? requestVariant : requestService;
    target.focus({preventScroll: true});
    $('booking-request').scrollIntoView({behavior: motion.matches ? 'instant' : 'smooth', block: 'center'});
  }

  requestService.addEventListener('change', () => {
    requestVariant.value = '';
    updateServiceOptions();
  });
  $('booking-request').addEventListener('change', event => event.target.removeAttribute('aria-invalid'));
  $('booking-request').addEventListener('submit', event => {
    event.preventDefault();
    if (!hasRequest) return;
    const fields = [requestService, requestVariant, requestRemoval];
    const invalid = fields.filter(field => !field.validity.valid);
    fields.forEach(field => {
      if (invalid.includes(field)) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    });
    requestError.hidden = !invalid.length;
    if (invalid.length) {
      requestError.textContent = t('requestError');
      invalid[0].focus();
      return;
    }
    const service = currentService();
    const variant = service.variants?.find(item => item.id === requestVariant.value);
    const removal = requestConfig.removalOptions.find(item => item.id === requestRemoval.value);
    const availability = requestAvailability.value.trim();
    const message = [
      t('requestIntro'),
      t('requestService') + ': ' + local(service.title),
      variant && t('requestVariant') + ': ' + local(variant.label),
      !requestRemoval.disabled && removal && t('requestRemoval') + ' ' + local(removal.label),
      availability && t('requestAvailabilityMessage') + ': ' + availability,
      requestConfig.depositPercent && t('requestDepositMessage')
    ].filter(Boolean).join('\n');
    window.location.assign(whatsappUrl + '?text=' + encodeURIComponent(message));
  });

  function consultationFiles() {
    return [...$('consultation-files').files, ...$('consultation-camera').files];
  }

  function renderConsultationAttachments() {
    const files = consultationFiles();
    const shareAvailable = files.length > 0 && navigator.canShare?.({files});
    $('consultation-selected').textContent = files.map(file => file.name).join(', ');
    $('consultation-clear').hidden = files.length === 0;
    $('consultation-share').hidden = !shareAvailable;
    $('consultation-help').textContent = t(shareAvailable ? 'consultationShareHelp' : files.length ? 'consultationManualHelp' : 'consultationHelp');
  }

  if (consultationOnly) {
    const subject = $('consultation-subject');
    const description = $('consultation-description');
    for (const field of [subject, description]) {
      field.addEventListener('input', () => field.setCustomValidity(''));
    }
    for (const id of ['consultation-files', 'consultation-camera']) {
      $(id).addEventListener('change', renderConsultationAttachments);
    }
    $('consultation-clear').addEventListener('click', () => {
      $('consultation-files').value = '';
      $('consultation-camera').value = '';
      $('consultation-files').focus();
      renderConsultationAttachments();
    });
    consultationForm.addEventListener('submit', async event => {
      event.preventDefault();
      for (const field of [subject, description]) {
        field.setCustomValidity(field.value.trim() ? '' : t('consultationRequired'));
      }
      if (!consultationForm.reportValidity()) return;
      const message = [
        t('consultationIntro'),
        t('consultationSubject') + ': ' + subject.value.trim(),
        t('consultationDescription') + ': ' + description.value.trim()
      ].join('\n\n');
      if (event.submitter === $('consultation-share')) {
        try {
          await navigator.share({text:message, files:consultationFiles()});
        } catch (error) {
          if (error.name !== 'AbortError') $('consultation-help').textContent = t('consultationManualHelp');
        }
        return;
      }
      window.location.assign(whatsappUrl + '?text=' + encodeURIComponent(message));
    });
  }

  function renderAftercare() {
    const care = config.aftercare;
    $('aftercare').hidden = !care;
    $('aftercare-link').hidden = !care;
    if (!care) return;
    $('aftercare-intro').textContent = local(care.intro);
    $('aftercare-extra-intro').textContent = local(care.extraIntro);
    $('aftercare-reminder').textContent = local(care.reminder);
    $('aftercare-reminder-box').hidden = !local(care.reminder);
    $('aftercare-extra-card').hidden = !care.extra?.length;
    for (const [id, tips] of [['aftercare-essential', care.essential], ['aftercare-extra', care.extra || []]]) {
      $(id).replaceChildren(...tips.map(text => {
        const item = document.createElement('li');
        item.textContent = local(text);
        return item;
      }));
    }
  }

  function renderHours() {
    const details = config.businessDetails || {};
    const address = local(details.address);
    const hours = details.hours || [];
    $('location-block').hidden = !address;
    $('business-address').textContent = address;
    $('business-address-note').textContent = local(details.addressNote);
    $('hours-block').hidden = hours.length === 0;
    $('hours-note').textContent = local(details.hoursNote);
    const list = $('hours-list');
    list.replaceChildren();
    hours.forEach(item => {
      const row = document.createElement('div');
      row.className = 'hours-row';
      const label = document.createElement('span');
      label.textContent = local(item.label);
      const value = document.createElement('span');
      value.textContent = local(item.value);
      row.append(label, value);
      list.append(row);
    });
    $('visit-card').hidden = !address && hours.length === 0 && !(config.contact?.phone || config.contact?.email || config.contact?.whatsapp || config.contact?.socials?.length);
  }

  function addContactLink(parent, label, value, href, external = false) {
    if (!value || !href) return;
    const link = document.createElement('a');
    link.href = href;
    link.textContent = `${label}: ${value}`;
    if (external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    parent.append(link);
  }

  function renderContacts() {
    const contact = config.contact || {};
    const links = $('contact-links');
    links.replaceChildren();
    const phone = String(contact.phone || '').trim();
    const email = String(contact.email || '').trim();
    addContactLink(links, t('phoneLabel'), phone, phone ? 'tel:' + phone.replace(/[^\d+]/g, '') : '');
    addContactLink(links, t('emailLabel'), email, email ? 'mailto:' + email : '');
    addContactLink(links, t('whatsappLabel'), local(contact.whatsappLabel) || contact.whatsapp || '', whatsappUrl, true);
    const floating = $('whatsapp-float');
    floating.hidden = !whatsappUrl;
    if (whatsappUrl) {
      floating.href = whatsappUrl;
      floating.setAttribute('aria-label', t('bookingWhatsApp'));
      floating.title = t('bookingWhatsApp');
    }
    for (const social of contact.socials || []) addContactLink(links, social.label, social.handle || social.url, validHttpsUrl(social.url), true);
    $('contact-block').hidden = links.childElementCount === 0;
    const footerLinks = $('footer-contact-links');
    footerLinks.replaceChildren(...[...links.children].map(link => link.cloneNode(true)));
    $('footer-contact-block').hidden = links.childElementCount === 0;
  }

  function externalAction(type) {
    const contact = config.contact || {};
    if (type === 'whatsapp' && contact.whatsapp) return `https://wa.me/${String(contact.whatsapp).replace(/\D/g, '')}`;
    if (type === 'phone' && contact.phone) return 'tel:' + contact.phone.replace(/[^\d+]/g, '');
    if (type === 'email' && contact.email) return 'mailto:' + contact.email;
    if (type === 'contact') return $('contact-block').hidden ? '' : '#contact-block';
    if (type === 'visit') return $('visit-card').hidden ? '' : '#visit-card';
    return '';
  }

  function makeBasicAction(container, key, className) {
    container.replaceChildren();
    const configured = config.actions?.basic?.[key];
    if (!configured) return;
    const href = configured.type === 'section'
      ? (['#visit', '#visit-card', '#services', '#gallery', '#story'].includes(configured.target) && $(configured.target.slice(1)) && !$(configured.target.slice(1)).hidden ? configured.target : '')
      : externalAction(configured.type);
    if (!href) return;
    const link = document.createElement('a');
    link.className = className;
    link.href = href;
    link.append(document.createTextNode(local(configured.label) + ' '));
    const arrow = document.createElement('span');
    arrow.className = 'button-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    link.append(arrow);
    container.append(link);
  }

  function makeBookingAction(container, className, key, openCalendar = false) {
    container.replaceChildren();
    if (mode !== 'booking') return;
    const isAgendaButton = container.id === 'manifesto-primary-action';
    if (isAgendaButton && (consultationOnly || (hasRequest && !bookingUrl))) return;
    const guided = !openCalendar && (hasRequest || consultationOnly) && !isAgendaButton;
    const action = document.createElement(guided || (bookingUrl && bookingMode === 'external') ? 'a' : 'button');
    action.className = className;
    if (guided) {
      action.href = '#booking';
      action.addEventListener('click', () => closeMenu());
    } else if (bookingUrl && bookingMode === 'external') {
      action.href = bookingUrl;
      action.target = '_blank';
      action.rel = 'noopener noreferrer';
      action.setAttribute('aria-label', `${t(key)} — ${t('bookingOpenExternal')}`);
    } else if (bookingUrl && bookingMode === 'modal') {
      action.type = 'button';
      action.setAttribute('aria-haspopup', 'dialog');
      action.addEventListener('click', () => openBookingModal(action));
    } else {
      action.type = 'button';
      action.addEventListener('click', () => showBookingStatus());
    }
    action.append(document.createTextNode(t(key) + ' '));
    const arrow = document.createElement('span');
    arrow.className = 'button-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    action.append(arrow);
    container.append(action);
  }

  function renderActions() {
    const header = $('header-booking-action');
    const hero = $('hero-primary-action');
    const manifesto = $('manifesto-primary-action');
    const visit = $('visit-primary-action');
    if (mode === 'booking') {
      const consultationCalendar = consultationOnly && Boolean(bookingUrl);
      makeBookingAction(header, 'button button-outline header-book', consultationCalendar ? 'manifestoBooking' : 'bookNow', consultationCalendar);
      makeBookingAction(hero, 'button button-gold', consultationCalendar ? 'manifestoBooking' : 'heroBooking', consultationCalendar);
      makeBookingAction(manifesto, 'button button-gold', 'manifestoBooking');
      makeBookingAction(visit, 'button button-dark', 'visitBooking');
    } else {
      header.replaceChildren();
      makeBasicAction(hero, 'primary', 'button button-gold');
      makeBasicAction(manifesto, 'manifesto', 'button button-gold');
      makeBasicAction(visit, 'visit', 'button button-dark');
    }
  }

  function showBookingStatus(moveFocus = true) {
    const status = $('booking-status');
    if (!status) return;
    status.hidden = false;
    status.textContent = bookingUrlWasProvided ? t('bookingInvalidUrl') : t('bookingNotConfigured');
    if (!moveFocus) return;
    status.focus({ preventScroll: true });
    status.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  }

  const bookingModal = $('booking-modal');
  let previousBookingFocus = null;
  let inertBackground = [];
  function openBookingModal(trigger) {
    if (!bookingModal || !bookingUrl || bookingMode !== 'modal') { showBookingStatus(); return; }
    previousBookingFocus = trigger || document.activeElement;
    const frame = $('booking-frame');
    frame.src = bookingUrl;
    $('booking-fallback').href = bookingUrl;
    $('booking-fallback').hidden = false;
    bookingModal.hidden = false;
    inertBackground = [...document.body.children]
      .filter(element => element !== bookingModal)
      .map(element => [element, element.inert]);
    inertBackground.forEach(([element]) => { element.inert = true; });
    document.body.classList.add('modal-open');
    $('booking-modal-close').focus();
  }
  function closeBookingModal() {
    if (!bookingModal || bookingModal.hidden) return;
    bookingModal.hidden = true;
    $('booking-frame').removeAttribute('src');
    $('booking-fallback').removeAttribute('href');
    $('booking-fallback').hidden = true;
    inertBackground.forEach(([element, wasInert]) => { element.inert = wasInert; });
    inertBackground = [];
    document.body.classList.remove('modal-open');
    previousBookingFocus?.focus();
  }
  if (bookingModal) {
    $('booking-modal-close').addEventListener('click', closeBookingModal);
    bookingModal.addEventListener('click', event => { if (event.target === bookingModal) closeBookingModal(); });
  }

  $('lang-toggle').addEventListener('click', () => {
    const next = languages.find(candidate => candidate !== language);
    if (!next) return;
    language = next;
    applyTranslations();
    if ($('booking-status') && !$('booking-status').hidden) showBookingStatus(false);
  });

  const menuButton = $('menu-toggle');
  const nav = $('main-nav');
  function closeMenu() {
    nav.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', t('openMenu'));
  }
  menuButton.addEventListener('click', () => {
    const open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', t(open ? 'closeMenu' : 'openMenu'));
  });
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
  document.querySelectorAll('.footer-right a, .brand').forEach(link => link.addEventListener('click', closeMenu));

  const siteHeader = document.querySelector('.site-header');
  const themedSections = [...document.querySelectorAll('[data-header-theme]')];
  let themeFrame = 0;
  function updateHeaderTheme() {
    themeFrame = 0;
    const marker = siteHeader.getBoundingClientRect().bottom + 1;
    const current = themedSections.find(section => {
      const rect = section.getBoundingClientRect();
      return rect.top <= marker && rect.bottom > marker;
    });
    siteHeader.classList.toggle('header-light', current?.dataset.headerTheme === 'light');
  }
  function scheduleHeaderThemeUpdate() {
    if (!themeFrame) themeFrame = window.requestAnimationFrame(updateHeaderTheme);
  }
  window.addEventListener('scroll', scheduleHeaderThemeUpdate, { passive: true });
  window.addEventListener('resize', scheduleHeaderThemeUpdate);

  const lightbox = $('image-lightbox');
  const lightboxImage = $('lightbox-image');
  const lightboxClose = $('lightbox-close');
  const lightboxPrevious = $('lightbox-previous');
  const lightboxNext = $('lightbox-next');
  const lightboxControls = $('lightbox-controls');
  const lightboxCaption = $('lightbox-caption');
  const lightboxPosition = $('lightbox-position');
  const lightboxItems = config.images.gallery || [];
  let lightboxIndex = 0;
  let previousGalleryFocus = null;

  function showLightboxImage(index) {
    lightboxIndex = index;
    const item = lightboxItems[index];
    lightboxImage.src = safeImageSource(item.large || item.src);
    lightboxImage.alt = local(item.alt);
    lightboxCaption.textContent = config.images.showGalleryCaptions === false ? '' : local(item.caption);
    lightboxCaption.hidden = !lightboxCaption.textContent;
    lightboxPosition.textContent = `${index + 1} / ${lightboxItems.length}`;
  }

  function stepLightbox(direction) {
    const count = lightboxItems.length;
    if (count > 1) showLightboxImage((lightboxIndex + direction + count) % count);
  }

  function openLightbox(tile) {
    const index = Number(tile.dataset.imageIndex);
    if (!lightboxItems[index]) return;
    previousGalleryFocus = tile;
    lightboxControls.hidden = lightboxItems.length < 2;
    showLightboxImage(index);
    lightbox.hidden = false;
    document.body.classList.add('modal-open');
    lightboxClose.focus();
  }
  function closeLightbox() {
    lightbox.hidden = true;
    lightboxImage.removeAttribute('src');
    document.body.classList.remove('modal-open');
    previousGalleryFocus?.focus();
  }
  $('gallery-grid').addEventListener('click', event => {
    const tile = event.target.closest('[data-image-index]');
    if (tile) openLightbox(tile);
  });
  lightboxClose.addEventListener('click', closeLightbox);
  lightboxPrevious.addEventListener('click', () => stepLightbox(-1));
  lightboxNext.addEventListener('click', () => stepLightbox(1));
  lightbox.addEventListener('click', event => { if (event.target === lightbox) closeLightbox(); });
  document.addEventListener('keydown', event => {
    if (!lightbox.hidden) {
      if (event.key === 'Escape') closeLightbox();
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        stepLightbox(event.key === 'ArrowLeft' ? -1 : 1);
      }
      if (event.key === 'Tab') {
        const last = lightboxControls.hidden ? lightboxClose : lightboxNext;
        if (event.shiftKey && document.activeElement === lightboxClose) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); lightboxClose.focus(); }
      }
      return;
    }
    if (bookingModal && !bookingModal.hidden && event.key === 'Escape') closeBookingModal();
    if (bookingModal && !bookingModal.hidden && event.key === 'Tab') {
      const stops = [$('booking-modal-close'), $('booking-frame'), ...(!$('booking-fallback').hidden ? [$('booking-fallback')] : [])].filter(element => element && !element.hidden);
      const first = stops[0], last = stops.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      closeMenu();
      menuButton.focus();
    }
  });

  const revealObserver = 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? new IntersectionObserver(entries => {
        entries.forEach(({target, isIntersecting}) => {
          if (!isIntersecting) return;
          target.classList.add('is-visible');
          revealObserver.unobserve(target);
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -20px 0px' })
    : null;

  function observeRevealElements() {
    if (!revealObserver) return;
    document.querySelectorAll('.reveal:not(.will-reveal)').forEach(item => {
      item.classList.add('will-reveal');
      revealObserver.observe(item);
    });
  }

  applyBranding();
  applyTranslations();
  updateHeaderTheme();
})();

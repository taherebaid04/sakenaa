/* Main application controller. */
const SakinaApp = {
  activeSection: 'home',
  favFilter: 'all',
  compareIds: [],
  propertySort: 'default',
  hideViewed: localStorage.getItem('sakina_hide_viewed') === 'true',
  displayCurrency: 'EGP',
  displayAreaUnit: 'm2',
  exchangeRates: { EGP: 1 },
  exchangeRateDate: '',
  language: localStorage.getItem('sakina_language') === 'en' ? 'en' : 'ar',
  theme: localStorage.getItem('sakina_theme') === 'day' ? 'day' : 'night',
  affordabilityLimit: null,
  speechSequence: 0,
  featuredPropertyIndex: 0,
  featuredRotationTimer: null,
  translationObserver: null,
  mapInstance: null,
  mapLayerGroup: null,
  mapLibraryPromise: null,
  resizeObserver: null,
  tourInterval: null,
  touchGlow: null,

  init() {
    document.body.dataset.theme = this.theme;
    this.setLanguageAttributes();
    this.translationObserver = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.type === 'characterData') {
          this.translateTextNode(record.target);
        } else {
          record.addedNodes.forEach((node) => this.translateSubtree(node));
        }
      });
    });
    this.translationObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
    this.touchGlow = new TouchGlowEffect();
    this.updateViewportBadge();
    this.bindViewportListeners();
    this.updateViewedButton();
    this.loadExchangeRates();
    this.applyTranslations();
    this.initChatWelcome();
    this.navigate('home');
    this.applyTranslations();
    const sharedPropertyId = new URLSearchParams(window.location.search).get('property');
    if (sharedPropertyId) this.openPropertyModal(sharedPropertyId);
    this.speakWelcome(false);
  },

  setLanguageAttributes() {
    document.documentElement.lang = this.language;
    document.documentElement.dir = this.language === 'ar' ? 'rtl' : 'ltr';
    document.body.dataset.language = this.language;
    document.title = this.language === 'ar'
      ? 'سكينة | Sakina Real Estate — منصة العقارات الذكية'
      : 'Sakina | Smart Real Estate Platform';
  },

  translateText(text, language = this.language) {
    const translations = language === 'en'
      ? TRANSLATION_ENTRIES
      : TRANSLATION_ENTRIES.map(([arabic, english]) => [english, arabic]);
    const containsArabic = /[\u0600-\u06FF]/.test(text);
    return translations.reduce((value, [source, target]) => {
      if (language === 'ar' && containsArabic && /[A-Za-z]/.test(source)) return value;
      if (source !== source.trim() || !/^[A-Za-z\u0600-\u06FF]/.test(source) || !/[A-Za-z\u0600-\u06FF]$/.test(source)) {
        return value.split(source).join(target);
      }
      const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundary = new RegExp(`(^|[^A-Za-z\\u0600-\\u06FF])${escaped}(?=$|[^A-Za-z\\u0600-\\u06FF])`, 'g');
      return value.replace(boundary, (_, prefix) => `${prefix}${target}`);
    }, text);
  },

  translateTextNode(node) {
    if (node.parentElement?.closest('#languageToggleBtn, #themeToggleBtn, [data-no-translate]')) return;
    const translated = this.translateText(node.nodeValue);
    if (translated !== node.nodeValue) node.nodeValue = translated;
  },

  translateSubtree(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      this.translateTextNode(node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest?.('#languageToggleBtn, #themeToggleBtn')) return;
    if (node.closest?.('[data-no-translate]')) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
      acceptNode: (textNode) => textNode.parentElement?.closest('[data-no-translate]')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
    });
    while (walker.nextNode()) this.translateTextNode(walker.currentNode);
    [node, ...node.querySelectorAll('[title], [placeholder], [aria-label]')].forEach((element) => {
      ['title', 'placeholder', 'aria-label'].forEach((attribute) => {
        if (element.hasAttribute(attribute)) element.setAttribute(attribute, this.translateText(element.getAttribute(attribute)));
      });
    });
  },

  applyTranslations() {
    this.setLanguageAttributes();
    this.translateSubtree(document.body);
    document.querySelectorAll('[title], [placeholder], [aria-label]').forEach((element) => {
      if (!element.matches('#languageToggleBtn, #themeToggleBtn') && !element.closest('[data-no-translate]')) {
        ['title', 'placeholder', 'aria-label'].forEach((attribute) => {
          if (element.hasAttribute(attribute)) element.setAttribute(attribute, this.translateText(element.getAttribute(attribute)));
        });
      }
    });
    this.updatePreferenceButtons();
  },

  updatePreferenceButtons() {
    const languageButton = document.getElementById('languageToggleBtn');
    const themeButton = document.getElementById('themeToggleBtn');
    if (languageButton) {
      languageButton.innerHTML = `<i class="fa-solid fa-globe" aria-hidden="true"></i> ${this.language === 'ar' ? 'English' : 'العربية'}`;
      languageButton.setAttribute('aria-label', this.language === 'ar' ? 'تغيير اللغة' : 'Change language');
    }
    const whatsappButton = document.querySelector('.wa-float');
    if (whatsappButton) {
      const greeting = this.language === 'en'
        ? 'Hello, I would like to enquire about properties.'
        : 'مرحباً، أود الاستفسار عن العقارات';
      whatsappButton.href = `https://wa.me/?text=${encodeURIComponent(greeting)}`;
    }
    if (themeButton) {
      const dayLabel = this.language === 'ar' ? 'التبديل إلى الوضع النهاري' : 'Switch to day mode';
      const nightLabel = this.language === 'ar' ? 'التبديل إلى الوضع الليلي' : 'Switch to night mode';
      const label = this.theme === 'night' ? dayLabel : nightLabel;
      themeButton.innerHTML = this.theme === 'night'
        ? '<i class="fa-solid fa-sun" aria-hidden="true"></i>'
        : '<i class="fa-solid fa-moon" aria-hidden="true"></i>';
      themeButton.setAttribute('aria-label', label);
      themeButton.title = label;
    }
    const voiceButton = document.getElementById('voiceBtn');
    if (voiceButton) {
      const label = this.language === 'ar' ? 'استمع إلى شرح الموقع' : 'Listen to the site guide';
      voiceButton.setAttribute('aria-label', label);
      voiceButton.title = label;
    }
    const glowButton = document.getElementById('glowToggleBtn');
    if (glowButton) {
      const enabled = Boolean(this.touchGlow?.enabled);
      const label = enabled
        ? (this.language === 'ar' ? 'إيقاف تأثير الإضاءة' : 'Turn off glow effects')
        : (this.language === 'ar' ? 'تفعيل تأثير الإضاءة' : 'Turn on glow effects');
      glowButton.innerHTML = `<i class="fa-solid ${enabled ? 'fa-wand-magic-sparkles' : 'fa-wand-magic'}" aria-hidden="true"></i>`;
      glowButton.setAttribute('aria-label', label);
      glowButton.setAttribute('aria-pressed', String(enabled));
      glowButton.title = label;
    }
    const priceLabel = document.getElementById('maxPriceLabel');
    const priceRange = document.getElementById('maxPriceRange');
    if (priceLabel && priceRange) priceLabel.textContent = this.formatEGP(priceRange.value);
    this.updateExchangeRateStatus();
  },

  toggleLanguage() {
    this.language = this.language === 'ar' ? 'en' : 'ar';
    localStorage.setItem('sakina_language', this.language);
    this.setLanguageAttributes();
    this.navigate(this.activeSection);
    this.applyTranslations();
  },

  toggleTheme() {
    this.theme = this.theme === 'night' ? 'day' : 'night';
    localStorage.setItem('sakina_theme', this.theme);
    document.body.dataset.theme = this.theme;
    this.updatePreferenceButtons();
  },

  async loadExchangeRates() {
    try {
      const response = await fetch('https://open.er-api.com/v6/latest/EGP');
      if (!response.ok) throw new Error(`Exchange-rate service returned ${response.status}`);
      const result = await response.json();
      if (result.result !== 'success' || !Number.isFinite(result.rates?.USD) || !Number.isFinite(result.rates?.SAR)) {
        throw new Error('Exchange-rate service returned invalid data');
      }
      this.exchangeRates = { EGP: 1, USD: result.rates.USD, SAR: result.rates.SAR };
      this.exchangeRateDate = result.time_last_update_utc || '';
      ['USD', 'SAR'].forEach((currency) => {
        const option = document.querySelector(`#displayCurrency option[value="${currency}"]`);
        if (option) option.disabled = false;
      });
      this.updateExchangeRateStatus();
      if (this.activeSection === 'properties') this.renderPropertiesView();
      if (this.activeSection === 'favorites') this.renderPropertiesView();
      if (this.activeSection === 'home') this.renderHomeView();
    } catch (error) {
      this.exchangeRateError = error;
      this.updateExchangeRateStatus();
      console.error('Unable to load currency exchange rates:', error);
    }
  },

  updateExchangeRateStatus() {
    const status = document.getElementById('exchangeRateStatus');
    if (!status) return;
    if (this.exchangeRates.USD && this.exchangeRates.SAR) {
      const rateDate = new Date(this.exchangeRateDate).toLocaleString(this.language === 'en' ? 'en-US' : 'ar-EG');
      status.textContent = this.language === 'en'
        ? `Exchange rates updated ${rateDate}. Conversions are approximate.`
        : `تم تحديث أسعار الصرف ${rateDate} — التحويل تقريبي.`;
    } else {
      status.textContent = this.language === 'en'
        ? 'Live exchange rates are unavailable. Prices remain in EGP.'
        : 'أسعار الصرف المباشرة غير متاحة حالياً؛ ستظل الأسعار بالجنيه المصري.';
    }
  },

  setDisplayCurrency(currency) {
    if (!Object.prototype.hasOwnProperty.call(this.exchangeRates, currency)) {
      this.showToast('تعذر تغيير العملة؛ أسعار الصرف غير متاحة.');
      document.getElementById('displayCurrency').value = 'EGP';
      return;
    }
    this.displayCurrency = currency;
    this.refreshPropertyDisplay();
  },

  setDisplayAreaUnit(unit) {
    this.displayAreaUnit = unit;
    this.refreshPropertyDisplay();
  },

  refreshPropertyDisplay() {
    if (this.activeSection === 'home') this.renderHomeView();
    if (this.activeSection === 'properties' || this.activeSection === 'favorites') this.renderPropertiesView();
    if (this.currentPropertyId && document.getElementById('propertyModal').classList.contains('open')) {
      this.renderPropertyModal(this.getProperty(this.currentPropertyId));
    }
  },

  formatPrice(amount) {
    const rate = this.exchangeRates[this.displayCurrency] || 1;
    const converted = Number(amount || 0) * rate;
    return new Intl.NumberFormat(this.language === 'en' ? 'en-US' : 'ar-EG', {
      style: 'currency',
      currency: this.displayCurrency,
      maximumFractionDigits: 0
    }).format(converted);
  },

  formatArea(area) {
    const value = Number(area) || 0;
    if (this.displayAreaUnit === 'ft2') {
      const amount = value * 10.7639;
      return `${amount.toLocaleString(this.language === 'en' ? 'en-US' : 'ar-EG', { maximumFractionDigits: 0 })} ${this.language === 'en' ? 'sq ft' : 'قدم²'}`;
    }
    if (this.displayAreaUnit === 'feddan') {
      const amount = value / 4200;
      return `${amount.toLocaleString(this.language === 'en' ? 'en-US' : 'ar-EG', { maximumFractionDigits: 3 })} ${this.language === 'en' ? 'feddan' : 'فدان'}`;
    }
    if (this.displayAreaUnit === 'qirat') {
      const amount = value / 175;
      return `${amount.toLocaleString(this.language === 'en' ? 'en-US' : 'ar-EG', { maximumFractionDigits: 2 })} ${this.language === 'en' ? 'qirat' : 'قيراط'}`;
    }
    return `${value.toLocaleString(this.language === 'en' ? 'en-US' : 'ar-EG')} ${this.language === 'en' ? 'm²' : 'م²'}`;
  },

  openAffordabilityModal() {
    this.updateAffordabilityInputs();
    this.openModal('affordabilityModal');
  },

  updateAffordabilityInputs() {
    const monthly = document.getElementById('affordabilityMode').value === 'monthly';
    document.getElementById('affordabilityTerms').hidden = !monthly;
    document.getElementById('affordabilityAmountLabel').textContent =
      monthly ? 'القسط الشهري (ج.م)' : 'الميزانية المتاحة (ج.م)';
  },

  calculateAffordability(event) {
    event.preventDefault();
    const amount = Math.max(0, Number(document.getElementById('affordabilityAmount').value) || 0);
    const monthly = document.getElementById('affordabilityMode').value === 'monthly';
    const downPct = Math.min(90, Math.max(0, Number(document.getElementById('affordabilityDownPct').value) || 0));
    const years = Math.min(15, Math.max(1, Number(document.getElementById('affordabilityYears').value) || 1));
    this.affordabilityLimit = monthly ? (amount * years * 12) / (1 - downPct / 100) : amount;
    this.closeModal('affordabilityModal');
    this.navigate('properties');
    this.showToast(`العقارات المناسبة حتى ${this.formatEGP(this.affordabilityLimit)}`);
  },

  clearAffordabilityFilter() {
    this.affordabilityLimit = null;
    this.renderPropertiesView();
  },

  getSavedSearches() {
    try {
      const searches = JSON.parse(localStorage.getItem('sakina_saved_searches_v1') || '[]');
      return Array.isArray(searches) ? searches : [];
    } catch {
      return [];
    }
  },

  saveSearchAlert() {
    const searches = this.getSavedSearches();
    searches.unshift({
      id: `SS-${Date.now()}`,
      query: document.getElementById('searchInput').value.trim(),
      type: document.getElementById('typeFilter').value,
      delivery: document.getElementById('deliveryFilter').value,
      maxPrice: Number(document.getElementById('maxPriceRange').value),
      minArea: Number(document.getElementById('minAreaFilter').value) || 0,
      maxArea: Number(document.getElementById('maxAreaFilter').value) || 0
    });
    localStorage.setItem('sakina_saved_searches_v1', JSON.stringify(searches.slice(0, 10)));
    this.renderSavedSearches();
    this.showToast('تم حفظ البحث بنجاح');
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => this.showToast('تعذر تفعيل إشعارات المتصفح؛ ستظل التنبيهات داخل الموقع متاحة.'));
    }
  },

  renderSavedSearches() {
    const box = document.getElementById('savedSearchAlerts');
    if (!box) return;
    const searches = this.getSavedSearches();
    if (!searches.length) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `<span class="muted"><i class="fa-solid fa-bell" aria-hidden="true"></i> سيتم تنبيهك داخل الموقع عند إضافة عقار يطابق هذا البحث.</span>
      ${searches.map((search) => `
        <div class="saved-search-chip">
          <span><i class="fa-solid fa-bookmark" aria-hidden="true"></i> ${this.escapeHTML(search.query || (search.type === 'all' ? 'كل العقارات' : search.type))}</span>
          <button class="btn btn-secondary btn-sm" onclick="SakinaApp.applySavedSearch('${this.escapeHTML(search.id)}')">تطبيق</button>
          <button class="btn btn-danger btn-sm" onclick="SakinaApp.removeSavedSearch('${this.escapeHTML(search.id)}')">إزالة التنبيه</button>
        </div>`).join('')}`;
  },

  applySavedSearch(id) {
    const search = this.getSavedSearches().find((item) => item.id === id);
    if (!search) return;
    document.getElementById('searchInput').value = search.query || '';
    document.getElementById('typeFilter').value = search.type || 'all';
    document.getElementById('deliveryFilter').value = search.delivery || 'all';
    document.getElementById('maxPriceRange').value = search.maxPrice || 25000000;
    document.getElementById('minAreaFilter').value = search.minArea || '';
    document.getElementById('maxAreaFilter').value = search.maxArea || '';
    this.onPriceRangeChange(document.getElementById('maxPriceRange').value);
  },

  removeSavedSearch(id) {
    const searches = this.getSavedSearches().filter((item) => item.id !== id);
    localStorage.setItem('sakina_saved_searches_v1', JSON.stringify(searches));
    this.renderSavedSearches();
  },

  matchesSavedSearch(property, search) {
    const query = String(search.query || '').trim().toLowerCase();
    const matchesQuery = !query || [property.title, property.city, property.type]
      .some((value) => String(value || '').toLowerCase().includes(query));
    return matchesQuery &&
      (!search.type || search.type === 'all' || property.type === search.type) &&
      (!search.delivery || search.delivery === 'all' || property.delivery === search.delivery) &&
      Number(property.price) <= Number(search.maxPrice || Infinity) &&
      Number(property.area) >= Number(search.minArea || 0) &&
      (!Number(search.maxArea) || Number(property.area) <= Number(search.maxArea));
  },

  notifyMatchingSavedSearch(property) {
    const matches = this.getSavedSearches().filter((search) => this.matchesSavedSearch(property, search));
    if (!matches.length) return;
    const message = `عقار جديد يطابق بحثك المحفوظ: ${property.title}`;
    this.showToast(message);
    if ('Notification' in window && Notification.permission === 'granted') {
      const notification = new Notification('عقار جديد يطابق بحثك المحفوظ', { body: property.title });
      notification.onclick = () => {
        window.focus();
        this.openPropertyModal(property.id);
      };
    }
  },

  showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = this.translateText(msg);
    el.classList.add('show');
    window.clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => el.classList.remove('show'), 2600);
  },

  formatEGP(num) {
    const value = Number(num || 0);
    return this.language === 'en'
      ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EGP', maximumFractionDigits: 0 }).format(value)
      : `${value.toLocaleString('ar-EG')} ج.م`;
  },

  /* ---------- الرسالة الترحيبية الصوتية ---------- */
  speakWelcome(manual = false) {
    const text = this.language === 'en'
      ? 'Welcome to Sakina Real Estate. Explore properties, calculate installments and use the interactive map.'
      : 'أهلاً بك في منصة سكينة العقارية. يمكنك استعراض العقارات والغرف، وحساب الأقساط، واستخدام الخريطة التفاعلية.';
    if (!this.speakText(text)) {
      if (manual) this.showToast('أهلاً بك في منصة سكينة العقارية');
      return;
    }
    if (manual) this.showToast('تم تشغيل الرسالة الترحيبية الصوتية');
  },

  speakText(text, language = this.language) {
    if (!('speechSynthesis' in window)) return false;
    const robotDock = document.querySelector('.robot-dock');
    window.speechSynthesis.cancel();
    const sequence = ++this.speechSequence;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'en' ? 'en-US' : 'ar-EG';
    utterance.rate = 0.96;
    const stopRobotAnimation = () => {
      if (sequence === this.speechSequence) robotDock?.classList.remove('speaking');
    };
    utterance.onend = stopRobotAnimation;
    utterance.onerror = stopRobotAnimation;
    robotDock?.classList.add('speaking');
    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch (error) {
      stopRobotAnimation();
      console.error('Unable to play speech audio:', error);
      return false;
    }
  },

  speakSiteGuide() {
    const text = this.language === 'en'
      ? [
          'Welcome to Sakina, your interactive real-estate guide.',
          'On the Home page, review the market snapshot, featured property and your booked viewings. Use the top navigation to open Properties, Favorites, the Map, Calculators, this Guide or the Database.',
          'In Properties, search by name or location, filter by home type, delivery status, area and maximum price, then sort by lowest price, newest listing or largest area. You can hide properties you have already viewed and change the displayed area unit.',
          'Open a property card for its rooms, interior tour, confirmed amenities, utility and extra-cost details, price-per-area comparison, update information and available contact options. A direct-owner badge is not independently verified. Use Quick Read to hear the property details in Arabic, share its link, or report an unavailable listing.',
          'Save homes with the heart button and find them in Favorites. Add up to three properties to the comparison bar and select Compare Now to review them together.',
          'Save a search to keep its filters and receive a browser notification when a matching new listing is added, if notifications are allowed.',
          'On the Map, filter property types, show all locations or select a marker to open a property; the map can also be viewed full-screen.',
          'The calculators estimate buying power, installment plans, rental return, finishing and furnishing costs, and renting versus buying. Results are estimates, not financial offers.',
          'Book a viewing and choose a contact preference. WhatsApp is available for enquiries. Reports and booking records are stored locally in this browser.',
          'The Database lets you add, edit or remove listings and import, export or restore local data. Open it only when you need to manage listings.',
          'Use the header controls to switch Arabic or English, change the day or night theme, and toggle glow effects. The Sakina assistant can answer questions; use the speaker button to replay this guide.'
        ].join(' ')
      : [
          'أهلاً بك في سكينة، دليلك العقاري التفاعلي.',
          'في الصفحة الرئيسية تقدر تشوف ملخص السوق، والعقار المميز، ومواعيد المعاينات المحجوزة. استخدم شريط التنقل لفتح العقارات أو المفضلة أو الخريطة أو الحاسبات أو هذا الدليل أو قاعدة البيانات.',
          'في صفحة العقارات ابحث بالاسم أو المنطقة، وحدد نوع الوحدة وحالة التسليم والمساحة والحد الأقصى للسعر، ثم رتّب النتائج بالأقل سعراً أو الأحدث أو الأكبر مساحة. يمكنك إخفاء العقارات التي شاهدتها وتغيير وحدة عرض المساحة.',
          'افتح بطاقة العقار لمشاهدة الغرف والجولة الداخلية والمرافق المسجلة وتفاصيل العدادات والمصاريف الإضافية ومقارنة سعر المتر ومعلومات التحديث وطرق التواصل. شارة المالك المباشر غير مؤكدة بشكل مستقل. استخدم القراءة السريعة لسماع التفاصيل بالعربية، أو شارك الرابط، أو أبلغ عن إعلان غير متاح.',
          'احفظ العقارات بزر القلب واعثر عليها في صفحة المفضلة. أضف حتى ثلاث وحدات إلى شريط المقارنة، ثم اضغط قارن الآن لمراجعتها معاً.',
          'احفظ البحث للاحتفاظ بفلاتره، واستقبل إشعاراً من المتصفح عند إضافة عقار جديد يطابقه، إذا سمحت بالإشعارات.',
          'في الخريطة صفِّ أنواع العقارات، أو أظهر كل المواقع، أو اختر دبوساً لفتح تفاصيل الوحدة. ويمكن عرض الخريطة بملء الشاشة.',
          'تساعدك الحاسبات على تقدير القدرة الشرائية وخطط الأقساط والعائد الإيجاري وتكلفة التشطيب والفرش ومقارنة الإيجار بالتمليك. النتائج تقديرية وليست عرضاً مالياً.',
          'احجز معاينة واختر طريقة أو وقت التواصل المناسب. يمكنك الاستفسار عبر واتساب. تُحفظ البلاغات وسجلات الحجوزات محلياً في هذا المتصفح.',
          'تتيح قاعدة البيانات إضافة العقارات وتعديلها أو حذفها، واستيراد البيانات المحلية وتصديرها أو استعادتها. افتحها فقط عندما تريد إدارة الإعلانات.',
          'من أزرار الشريط العلوي بدّل بين العربية والإنجليزية، والوضع النهاري والليلي، وتأثيرات الإضاءة. ويمكنك سؤال مساعد سكينة، أو الضغط على السماعة لإعادة هذا الشرح.'
        ].join(' ');
    if (!this.speakText(text)) {
      this.showToast('ميزة القراءة الصوتية غير مدعومة في هذا المتصفح.');
      return;
    }
    this.showToast('تم تشغيل شرح الموقع صوتياً');
  },

  toggleGlow() {
    if (!this.touchGlow) return;
    const next = !this.touchGlow.enabled;
    this.touchGlow.setEnabled(next);
    this.updatePreferenceButtons();
    this.showToast(next ? 'تم تفعيل تأثير التوهج والتموج' : 'تم إيقاف تأثير التوهج والتموج');
  },

  /* ---------- نظام التحميل المعزول حسب الأيقونة المفتوحة ---------- */
  clearInactiveSections(targetSection) {
    if (targetSection !== 'home') {
      document.getElementById('homeStats').innerHTML = '';
      document.getElementById('homeMarketBars').innerHTML = '';
      document.getElementById('homeFeaturedBox').innerHTML = '';
      document.getElementById('bookingsList').innerHTML = '';
    }
    if (targetSection !== 'properties') {
      document.getElementById('propertiesGrid').innerHTML = '';
    }
    if (targetSection !== 'favorites') {
      document.getElementById('favoritesGrid').innerHTML = '';
    }
    if (targetSection !== 'map' && this.mapLayerGroup) {
      this.mapLayerGroup.clearLayers();
    }
    if (targetSection !== 'database') {
      document.getElementById('dbTableBody').innerHTML = '';
    }
  },

  animateVisibleIcons() {
    const controls = new Set([...document.querySelectorAll(
      '.topbar button, .topbar .brand, .page-section.active button, .robot-dock button, .wa-float'
    )].filter((element) =>
      element.closest('.topbar') ||
      element.matches('.prop-fav-btn, .robot-dock button, .wa-float') ||
      Boolean(element.querySelector('i[class*="fa-"]'))
    ));
    const icons = new Set(document.querySelectorAll(
      '.topbar i[class*="fa-"], .topbar .nav-btn > span:first-child, .topbar .brand-badge, ' +
      '.page-section.active i[class*="fa-"], .robot-dock .robot-avatar'
    ));
    const prepareEntrance = (element, className, animationName, delay) => {
      element.classList.remove(className);
      element.style.setProperty('--icon-entry-delay', delay);
      const finishEntrance = (event) => {
        if (event.target !== element || event.animationName !== animationName) return;
        element.classList.remove(className);
        element.style.removeProperty('--icon-entry-delay');
        element.removeEventListener('animationend', finishEntrance);
      };
      element.addEventListener('animationend', finishEntrance);
    };

    const controlElements = [...controls];
    const iconElements = [...icons];
    controlElements.forEach((element, index) => {
      prepareEntrance(element, 'control-entrance', 'controlEntrance', `${Math.min(index * 24, 360)}ms`);
    });
    iconElements.forEach((element, index) => {
      prepareEntrance(element, 'icon-entrance', 'iconEntrance', `${Math.min(index * 30, 420)}ms`);
    });
    void document.body.offsetWidth;
    controlElements.forEach((element) => element.classList.add('control-entrance'));
    iconElements.forEach((element) => element.classList.add('icon-entrance'));
  },

  navigate(section) {
    const labels = this.language === 'en'
      ? {
          home: 'Home',
          properties: 'Properties & Rooms',
          favorites: 'Favorites',
          map: 'Interactive Map',
          calculators: 'Smart Calculators',
          guide: 'Website Guide',
          database: 'Property Database'
        }
      : {
          home: 'الرئيسية',
          properties: 'العقارات والغرف',
          favorites: 'المفضلة',
          map: 'الخريطة التفاعلية',
          calculators: 'الحاسبات الذكية',
          guide: 'دليل الموقع',
          database: 'الداتا بيز المعزولة'
        };

    if (section !== 'home') this.stopFeaturedRotation();
    this.activeSection = section;
    this.clearInactiveSections(section);

    document.querySelectorAll('.page-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `section-${section}`);
    });

    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === section);
    });

    document.getElementById('activeSectionLabel').textContent = labels[section] || section;
    document.getElementById('isolationStatus').textContent = this.language === 'en'
      ? `Isolation mode: loaded data for (${labels[section]})`
      : `وضع العزل نشط: تم تحميل بيانات (${labels[section]}) فقط`;

    if (section === 'home') {
      this.renderHomeView();
      this.startFeaturedRotation();
    }
    if (section === 'properties' || section === 'favorites') this.renderPropertiesView();
    if (section === 'map') this.renderMapView();
    if (section === 'calculators') this.renderCalculatorsView();
    if (section === 'database') this.renderDatabaseView();
    this.animateVisibleIcons();
  },

  /* ---------- 1. قسم الرئيسية ---------- */
  renderHomeView() {
    const props = SakinaDB.getCatalog();
    const favs = SakinaDB.getFavorites();
    const bookings = SakinaDB.getBookings();

    const avgPrice = props.length
      ? Math.round(props.reduce((acc, p) => acc + Number(p.price || 0), 0) / props.length)
      : 0;

    document.getElementById('homeStats').innerHTML = `
      <div class="stat-box"><strong>${props.length}</strong><span>وحدة عقارية متاحة</span></div>
      <div class="stat-box"><strong>${favs.length}</strong><span>وحدة في المفضلة</span></div>
      <div class="stat-box"><strong>${this.formatPrice(avgPrice)}</strong><span>متوسط سعر الوحدة</span></div>
    `;
    const categories = [
      { label: 'شقق', count: props.filter((property) => property.type === 'شقة').length },
      { label: 'فيلات', count: props.filter((property) => property.type === 'فيلا').length },
      { label: 'جاهزة للاستلام', count: props.filter((property) => property.delivery === 'استلام فوري').length }
    ];
    document.getElementById('homeMarketBars').innerHTML = categories.map(({ label, count }) => {
      const percent = props.length ? Math.round((count / props.length) * 100) : 0;
      return `<div class="home-market-bar">
        <div class="home-market-label"><span>${label}</span><strong>${count}</strong></div>
        <div class="home-market-track" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
          <span style="--bar-value:${percent}%"></span>
        </div>
      </div>`;
    }).join('');

    this.renderFeaturedProperty(props);
    this.renderBookingsList(bookings);
  },

  renderFeaturedProperty(properties = SakinaDB.getCatalog()) {
    const box = document.getElementById('homeFeaturedBox');
    if (!box) return;
    if (!properties.length) {
      this.featuredPropertyIndex = 0;
      box.innerHTML = '';
      return;
    }

    this.featuredPropertyIndex = ((this.featuredPropertyIndex % properties.length) + properties.length) % properties.length;
    const featured = properties[this.featuredPropertyIndex];
    const propertyId = this.escapeHTML(featured.id);
    const cover = featured.coverImage || '';
    const previousLabel = this.language === 'en' ? 'Previous featured property' : 'العقار المميز السابق';
    const nextLabel = this.language === 'en' ? 'Next featured property' : 'العقار المميز التالي';
    const groupLabel = this.language === 'en' ? 'Featured property navigation' : 'التنقل بين العقارات المميزة';
    const previousIcon = this.language === 'en' ? 'fa-chevron-left' : 'fa-chevron-right';
    const nextIcon = this.language === 'en' ? 'fa-chevron-right' : 'fa-chevron-left';
    const disabled = properties.length < 2 ? 'disabled' : '';

    box.innerHTML = `
      <div class="featured-card">
        <div class="featured-visual">${this.createAssemblyMarkup(cover, featured.title)}</div>
        <div class="featured-body">
          <span class="pill">وحدة مميزة — ${this.escapeHTML(featured.city)}</span>
          <h3>${this.escapeHTML(featured.title)}</h3>
          <div class="prop-price">${this.formatPrice(featured.price)}</div>
          <p class="muted">${this.formatArea(featured.area)} • ${featured.rooms} غرف • ${this.escapeHTML(featured.delivery)}</p>
          <div class="btn-row mt-12">
            <button class="btn btn-primary btn-sm" onclick="SakinaApp.openPropertyModal('${propertyId}')">
              جولة داخل الغرف
            </button>
            <button class="btn btn-secondary btn-sm" onclick="SakinaApp.openBookingModal('${propertyId}')">
              حجز معاينة
            </button>
          </div>
          <div class="featured-carousel-controls" role="group" aria-label="${groupLabel}">
            <button class="icon-btn" type="button" aria-label="${previousLabel}" title="${previousLabel}" ${disabled} onclick="SakinaApp.changeFeaturedProperty(-1)">
              <i class="fa-solid ${previousIcon}" aria-hidden="true"></i>
            </button>
            <span>${this.featuredPropertyIndex + 1} / ${properties.length}</span>
            <button class="icon-btn" type="button" aria-label="${nextLabel}" title="${nextLabel}" ${disabled} onclick="SakinaApp.changeFeaturedProperty(1)">
              <i class="fa-solid ${nextIcon}" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      </div>
    `;
    this.setAssemblyImage(box.querySelector('.property-assembly'), cover);
  },

  changeFeaturedProperty(step) {
    const properties = SakinaDB.getCatalog();
    if (properties.length < 2) return;
    this.featuredPropertyIndex = (this.featuredPropertyIndex + step + properties.length) % properties.length;
    this.renderFeaturedProperty(properties);
  },

  startFeaturedRotation() {
    if (
      this.featuredRotationTimer ||
      this.activeSection !== 'home' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      SakinaDB.getCatalog().length < 2
    ) return;

    this.featuredRotationTimer = window.setInterval(() => {
      const box = document.getElementById('homeFeaturedBox');
      if (
        this.activeSection !== 'home' ||
        document.hidden ||
        box?.matches(':hover, :focus-within')
      ) return;
      this.changeFeaturedProperty(1);
    }, 6000);
  },

  stopFeaturedRotation() {
    if (!this.featuredRotationTimer) return;
    window.clearInterval(this.featuredRotationTimer);
    this.featuredRotationTimer = null;
  },

  createAssemblyMarkup(image, alt, className = '') {
    const shards = Array.from({ length: 16 }, (_, index) => {
      const row = Math.floor(index / 4);
      const column = index % 4;
      const scatterX = (column - 1.5) * 44 + (row % 2 ? 18 : -18);
      const scatterY = (row - 1.5) * 42 + (column % 2 ? -14 : 14);
      const rotation = (index % 2 ? 1 : -1) * (12 + index * 1.5);
      return `<span class="property-shard" style="--scatter-x:${scatterX}px;--scatter-y:${scatterY}px;--scatter-rotate:${rotation}deg;--shard-delay:${index * 12}ms;background-position:${column * 100 / 3}% ${row * 100 / 3}%"></span>`;
    }).join('');
    return `<div class="property-assembly ${className}" role="img" aria-label="${this.escapeHTML(alt)}">${shards}</div>`;
  },

  setAssemblyImage(assembly, image) {
    if (!assembly) return;
    let safeImage = '';
    try {
      const parsed = new URL(image, window.location.href);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') safeImage = parsed.href;
    } catch {
      safeImage = '';
    }
    assembly.querySelectorAll('.property-shard').forEach((shard) => {
      shard.style.backgroundImage = safeImage ? `url("${safeImage.replace(/["\\\n\r]/g, '')}")` : '';
    });
  },

  renderBookingsList(bookings = SakinaDB.getBookings()) {
    const box = document.getElementById('bookingsList');
    if (!box) return;
    if (!bookings.length) {
      box.innerHTML = `<p class="muted">لا توجد معاينات محجوزة بعد. اضغط على "حجز موعد جديد" لجدولة زيارة أو مكالمة.</p>`;
      return;
    }
    box.innerHTML = bookings
      .map(
        (b) => `
      <div class="booking-item">
        <strong>${this.escapeHTML(b.propertyTitle)}</strong>
        <span>العميل: ${this.escapeHTML(b.name)} (${this.escapeHTML(b.phone)})</span>
        <span class="muted">${this.escapeHTML(b.type)} — بتاريخ ${this.escapeHTML(b.date)}</span>
        ${b.contactPreference ? `<span class="muted">وقت التواصل: ${this.escapeHTML(b.contactPreference)}</span>` : ''}
        <button class="btn btn-danger btn-sm mt-12" onclick="SakinaApp.cancelBooking('${this.escapeHTML(b.id)}')">إلغاء الحجز</button>
      </div>
    `
      )
      .join('');
  },

  /* ---------- 2. قسم العقارات والغرف ---------- */
  setFavFilter(mode, btn) {
    this.favFilter = mode;
    document.querySelectorAll('.chip-btn').forEach((b) => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    this.renderPropertiesView();
  },

  getViewedPropertyIds() {
    try {
      const ids = JSON.parse(localStorage.getItem('sakina_viewed_properties_v1') || '[]');
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  },

  markPropertyViewed(id) {
    const viewed = new Set(this.getViewedPropertyIds());
    viewed.add(id);
    localStorage.setItem('sakina_viewed_properties_v1', JSON.stringify([...viewed]));
  },

  updateViewedButton() {
    const button = document.getElementById('hideViewedBtn');
    if (!button) return;
    button.classList.toggle('active', this.hideViewed);
    button.setAttribute('aria-pressed', String(this.hideViewed));
  },

  toggleHideViewed() {
    this.hideViewed = !this.hideViewed;
    localStorage.setItem('sakina_hide_viewed', String(this.hideViewed));
    this.updateViewedButton();
    this.renderPropertiesView();
  },

  onPriceRangeChange(val) {
    document.getElementById('maxPriceLabel').textContent = this.formatEGP(val);
    this.renderPropertiesView();
  },

  renderPropertiesView() {
    if (!['properties', 'favorites'].includes(this.activeSection)) return;

    const favoritesPage = this.activeSection === 'favorites';
    if (!favoritesPage) {
      this.renderSavedSearches();
      this.renderAffordabilityStatus();
    }
    const all = SakinaDB.getCatalog();
    const favs = new Set(SakinaDB.getFavorites());
    const viewed = new Set(this.getViewedPropertyIds());
    const q = favoritesPage ? '' : (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
    const type = favoritesPage ? 'all' : (document.getElementById('typeFilter')?.value || 'all');
    const delivery = favoritesPage ? 'all' : (document.getElementById('deliveryFilter')?.value || 'all');
    const maxPrice = favoritesPage
      ? Infinity
      : Math.min(
          Number(document.getElementById('maxPriceRange')?.value || 999999999),
          this.affordabilityLimit || Infinity
        );
    const minArea = favoritesPage ? 0 : Number(document.getElementById('minAreaFilter')?.value || 0);
    const maxArea = favoritesPage ? Infinity : Number(document.getElementById('maxAreaFilter')?.value || Infinity);

    const filtered = all.filter((p) => {
      const matchSearch =
        !q ||
        String(p.title || '').toLowerCase().includes(q) ||
        String(p.city || '').toLowerCase().includes(q) ||
        String(p.type || '').toLowerCase().includes(q);
      const matchType = type === 'all' || p.type === type;
      const matchDelivery = delivery === 'all' || p.delivery === delivery;
      const matchPrice = Number(p.price) <= maxPrice;
      const matchArea = Number(p.area) >= minArea && Number(p.area) <= maxArea;
      const matchFav = favoritesPage ? favs.has(p.id) : this.favFilter !== 'fav' || favs.has(p.id);
      const matchViewed = favoritesPage || !this.hideViewed || !viewed.has(p.id);
      return matchSearch && matchType && matchDelivery && matchPrice && matchArea && matchFav && matchViewed;
    });

    const grid = document.getElementById(favoritesPage ? 'favoritesGrid' : 'propertiesGrid');
    if (!filtered.length) {
      const emptyMessage = favoritesPage
        ? 'لم تحفظ أي عقار في المفضلة بعد.'
        : 'لا توجد وحدات مطابقة للفلاتر الحالية.';
      grid.innerHTML = `<div class="panel"><p class="muted">${emptyMessage}</p></div>`;
      return;
    }

    const sorted = [...filtered];
    if (this.propertySort === 'price') sorted.sort((a, b) => Number(a.price) - Number(b.price));
    if (this.propertySort === 'newest') sorted.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    if (this.propertySort === 'area') sorted.sort((a, b) => Number(b.area) - Number(a.area));

    grid.innerHTML = sorted
      .map((p, index) => {
        const isFav = favs.has(p.id);
        const isCompared = this.compareIds.includes(p.id);
        const img = p.coverImage || '';
        const estMonthly = Math.round((p.price * 0.8) / 72);
        const priceInfo = this.getPricePerMeterInfo(p);
        const hasPriceReduction = Number(p.previousPrice) > Number(p.price);
        const isNewToday = p.createdAt && Date.now() - new Date(p.createdAt).getTime() < 86400000;
        const waMsg = encodeURIComponent(
          `مرحباً سكينة، أرغب في الاستفسار عن وحدة: ${p.title} (${p.city}) بسعر ${this.formatEGP(p.price)}.`
        );

        return `
          <article class="prop-card" style="--item-index:${Math.min(index, 7)}" tabindex="0" role="button" aria-label="عرض تفاصيل ${this.escapeHTML(p.title)}" onpointermove="SakinaApp.tiltPropertyCard(event, this)" onpointerleave="SakinaApp.resetPropertyCardTilt(this)" onclick="if (!event.target.closest('button,a')) SakinaApp.openPropertyModal('${this.escapeHTML(p.id)}')" onkeydown="if (event.target === this && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); SakinaApp.openPropertyModal('${this.escapeHTML(p.id)}'); }">
            <div class="prop-media">
              <img src="${this.escapeHTML(img)}" alt="${this.escapeHTML(p.title)}" loading="lazy" />
              <span class="prop-badge">${this.escapeHTML(p.type)} • ${this.escapeHTML(p.delivery)}</span>
              ${isNewToday ? '<span class="new-today-badge"><i class="fa-solid fa-certificate" aria-hidden="true"></i> جديد اليوم</span>' : ''}
              ${hasPriceReduction ? '<span class="price-drop-badge"><i class="fa-solid fa-arrow-trend-down" aria-hidden="true"></i> تم تخفيض السعر</span>' : ''}
              <button class="prop-fav-btn ${isFav ? 'active' : ''}" onclick="SakinaApp.toggleFavorite('${this.escapeHTML(p.id)}')" aria-label="إضافة للمفضلة">
                <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart" aria-hidden="true"></i>
              </button>
            </div>
            <div class="prop-body">
              <h3>${this.escapeHTML(p.title)}</h3>
              <p class="muted"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${this.escapeHTML(p.city)}</p>
              ${p.ownerDirect ? '<span class="direct-owner-badge"><i class="fa-solid fa-user-check" aria-hidden="true"></i> مالك مباشرة - بدون عمولة</span>' : ''}
              <span class="listing-update"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> ${this.escapeHTML(this.formatListingUpdate(p.updatedAt))}</span>
              <div class="prop-price">${this.formatPrice(p.price)}</div>
              ${hasPriceReduction ? `<del class="previous-price">${this.formatEGP(p.previousPrice)}</del>` : ''}
              <div class="price-meter"><i class="fa-solid fa-tags" aria-hidden="true"></i> سعر المتر: ${this.formatPrice(priceInfo.pricePerMeter)}<small>${this.escapeHTML(priceInfo.average ? `${priceInfo.status} · ${this.formatPrice(priceInfo.average)}` : priceInfo.status)}</small></div>
              <div class="prop-meta">
                <span>${this.escapeHTML(p.type)}</span>
                <span>${this.formatArea(p.area)}</span>
                <span>${this.escapeHTML(p.rooms)} غرف</span>
                <span>قسط تقديري ${this.formatEGP(estMonthly)} شهرياً</span>
              </div>
              <div class="btn-row">
                <button class="btn btn-primary btn-sm" onclick="SakinaApp.openPropertyModal('${this.escapeHTML(p.id)}')">التفاصيل والجولة</button>
                <button class="btn btn-secondary btn-sm" onclick="SakinaApp.openBookingModal('${this.escapeHTML(p.id)}')">حجز معاينة</button>
                <button class="btn btn-outline btn-sm" onclick="SakinaApp.toggleCompare('${this.escapeHTML(p.id)}')">${isCompared ? '✓ تمت المقارنة' : '<i class="fa-solid fa-scale-unbalanced" aria-hidden="true"></i> قارن'}</button>
                <button class="btn btn-secondary btn-sm" onclick="SakinaApp.shareProperty('${this.escapeHTML(p.id)}')"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> مشاركة</button>
                <button class="btn btn-secondary btn-sm" onclick="SakinaApp.speakPropertySummary('${this.escapeHTML(p.id)}')"><i class="fa-solid fa-volume-high" aria-hidden="true"></i> قراءة سريعة</button>
                <button class="btn btn-secondary btn-sm" onclick="SakinaApp.reportListing('${this.escapeHTML(p.id)}')"><i class="fa-solid fa-flag" aria-hidden="true"></i> الإبلاغ</button>
                <a class="btn btn-whatsapp btn-sm" href="https://wa.me/?text=${waMsg}" target="_blank" rel="noopener noreferrer">واتساب</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  },

  tiltPropertyCard(event, card) {
    if (event.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounds = card.getBoundingClientRect();
    const horizontal = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    const vertical = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    card.style.setProperty('--card-tilt-x', `${-vertical * 4}deg`);
    card.style.setProperty('--card-tilt-y', `${horizontal * 5}deg`);
  },

  resetPropertyCardTilt(card) {
    card.style.setProperty('--card-tilt-x', '0deg');
    card.style.setProperty('--card-tilt-y', '0deg');
  },

  setPropertySort(mode, button) {
    this.propertySort = mode;
    document.querySelectorAll('.quick-sort-row .chip-btn').forEach((item) => item.classList.toggle('active', item === button));
    this.renderPropertiesView();
  },

  renderAffordabilityStatus() {
    const box = document.getElementById('affordabilityStatus');
    if (!box) return;
    box.hidden = !this.affordabilityLimit;
    if (this.affordabilityLimit) {
      box.innerHTML = `<span>مطابقة لقدرتك الشرائية حتى ${this.formatEGP(this.affordabilityLimit)}</span>
        <button class="btn btn-secondary btn-sm" onclick="SakinaApp.clearAffordabilityFilter()">إلغاء التصفية</button>`;
    } else {
      box.innerHTML = '';
    }
  },

  escapeHTML(value) {
    const element = document.createElement('span');
    element.textContent = String(value ?? '');
    return element.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  },

  getProperty(id) {
    return SakinaDB.getById(id);
  },

  toggleFavorite(id) {
    SakinaDB.toggleFavorite(id);
    this.renderPropertiesView();
    if (this.activeSection === 'home') this.renderHomeView();
  },

  getPricePerMeterInfo(property) {
    const peers = SakinaDB.getCatalog().filter((item) =>
      item.id !== property.id &&
      item.city === property.city &&
      Number(item.area) > 0 &&
      Number(item.price) > 0
    );
    const pricePerMeter = Number(property.price) / Math.max(1, Number(property.area));
    if (!peers.length) {
      return { pricePerMeter, average: null, status: 'لا توجد عقارات أخرى في المنطقة للمقارنة.' };
    }
    const average = peers.reduce((sum, item) => sum + Number(item.price) / Number(item.area), 0) / peers.length;
    const difference = (pricePerMeter - average) / average;
    const status = difference < -0.05
      ? 'أقل من متوسط المنطقة'
      : difference > 0.05
        ? 'أعلى من متوسط المنطقة'
        : 'قريب من متوسط المنطقة';
    return { pricePerMeter, average, status };
  },

  formatListingUpdate(value) {
    if (!value) return 'آخر تحديث غير محدد';
    const timestamp = new Date(value).getTime();
    if (!Number.isFinite(timestamp)) return 'آخر تحديث غير محدد';
    const elapsed = Math.max(0, Date.now() - timestamp);
    const units = [
      ['year', 31536000000],
      ['month', 2592000000],
      ['day', 86400000],
      ['hour', 3600000],
      ['minute', 60000]
    ];
    const [unit, size] = units.find(([, unitSize]) => elapsed >= unitSize) || ['minute', 60000];
    const amount = Math.floor(elapsed / size);
    const relative = new Intl.RelativeTimeFormat(this.language === 'en' ? 'en' : 'ar', { numeric: 'auto' }).format(-amount, unit);
    return this.language === 'en' ? `Updated ${relative}` : `مُحدّث ${relative}`;
  },

  renderAmenitySections(property) {
    return Object.entries(AMENITY_GROUPS).map(([group, definition]) => {
      const selected = new Set(property.amenities?.[group] || []);
      return `
        <section class="amenities-section">
          <h4>${definition.title}</h4>
          <div class="amenities-grid">
            ${definition.items.map((item) => {
              const isAvailable = selected.has(item.id);
              return `<button type="button" class="amenity-chip ${isAvailable ? 'available' : ''}" aria-pressed="${isAvailable}" title="${this.escapeHTML(isAvailable ? 'متوفر' : 'غير محدد')}" onclick="SakinaApp.toggleAmenity('${this.escapeHTML(property.id)}','${group}','${item.id}')">
                <i class="fa-solid ${item.icon}" aria-hidden="true"></i><span>${item.label}</span>
                <small>${isAvailable ? 'متوفر' : 'غير محدد'}</small>
              </button>`;
            }).join('')}
          </div>
        </section>`;
    }).join('');
  },

  renderCostDisclosure(property) {
    const expenses = property.extraCosts || {};
    const entries = [
      ['maintenance', 'وديعة الصيانة'],
      ['meters', 'عدادات المرافق'],
      ['parking', 'الجراج']
    ];
    const labels = {
      included: 'شامل',
      excluded: 'غير شامل',
      unknown: 'غير محدد'
    };
    return `
      <section class="cost-disclosure">
        <h4><i class="fa-solid fa-receipt" aria-hidden="true"></i> المصاريف الإضافية</h4>
        <div class="prop-meta">
          ${entries.map(([key, label]) => `<span>${label}: ${labels[expenses[key]] || labels.unknown}</span>`).join('')}
        </div>
      </section>`;
  },

  toggleAmenity(propertyId, group, amenityId) {
    if (!AMENITY_GROUPS[group]?.items.some((item) => item.id === amenityId)) return;
    const property = SakinaDB.getById(propertyId);
    if (!property) return;
    const amenities = { nearby: [], facilities: [], utilities: [], connectivity: [], orientation: [], ...property.amenities };
    const values = new Set(amenities[group] || []);
    if (values.has(amenityId)) values.delete(amenityId);
    else values.add(amenityId);
    amenities[group] = [...values];
    property.amenities = amenities;
    property.updatedAt = new Date().toISOString();
    SakinaDB.saveProperty(property);
    this.renderPropertyModal(property);
    this.showToast(values.has(amenityId) ? 'تم تحديد الميزة كمتوفرة' : 'تم إلغاء تحديد الميزة');
  },

  shareProperty(id, useNativeShare = false) {
    const property = this.getProperty(id);
    if (!property) return;
    const url = new URL(window.location.href);
    url.searchParams.set('property', id);
    if (useNativeShare && navigator.share) {
      navigator.share({ title: property.title, text: property.city, url: url.href })
        .catch((error) => {
          if (error.name !== 'AbortError') this.showToast('تعذر مشاركة الرابط');
        });
      return;
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url.href)
        .then(() => this.showToast('تم نسخ رابط العقار'))
        .catch(() => this.showToast('تعذر مشاركة الرابط'));
      return;
    }
    this.copyText(url.href);
  },

  speakPropertySummary(id) {
    const property = this.getProperty(id);
    if (!property) return;
    const localize = (value) => this.translateText(String(value || ''), 'ar');
    const speakable = (value) => localize(value).trim().replace(/[.!?،؛؟]+$/, '');
    const title = speakable(property.title);
    const type = speakable(property.type);
    const city = speakable(property.city);
    const delivery = speakable(property.delivery);
    const area = Number(property.area).toLocaleString('ar-EG');
    const rooms = Number(property.rooms).toLocaleString('ar-EG');
    const roomDetails = Array.isArray(property.roomsList)
      ? property.roomsList.filter((room) => room && (room.name || room.desc))
      : [];
    const interior = roomDetails.length
      ? roomDetails.map((room) => {
          const name = speakable(room.name);
          const description = speakable(room.desc);
          return name && description ? `${name}: ${description}` : name || description;
        }).join('. ')
      : 'لا تتوفر تفاصيل داخلية لهذا العقار حالياً.';
    const confirmedAmenities = Object.entries(property.amenities || {}).flatMap(([group, ids]) => {
      if (!Array.isArray(ids)) return [];
      const items = AMENITY_GROUPS[group]?.items || [];
      return ids.map((id) => items.find((item) => item.id === id)?.label).filter(Boolean);
    }).map(speakable);
    const amenities = confirmedAmenities.length
      ? confirmedAmenities.join(', ')
      : 'لا توجد مرافق مؤكدة مسجلة حالياً.';
    const price = `${Number(property.price).toLocaleString('ar-EG')} جنيه مصري`;
    const text = `${title}. ${type} في ${city}. المساحة ${area} متر مربع، وعدد الغرف ${rooms}. السعر ${price}. ${delivery}. تفاصيل داخلية: ${interior}. المرافق المؤكدة: ${amenities}.`;
    if (!this.speakText(text, 'ar')) this.showToast('ميزة القراءة الصوتية غير مدعومة في هذا المتصفح.');
  },

  reportListing(id) {
    const property = this.getProperty(id);
    if (!property || !window.confirm(`هل تريد الإبلاغ عن عدم توفر "${property.title}"؟`)) return;
    let reports;
    try {
      reports = JSON.parse(localStorage.getItem('sakina_listing_reports_v1') || '[]');
      if (!Array.isArray(reports)) reports = [];
    } catch {
      reports = [];
    }
    reports.push({ propertyId: id, reportedAt: new Date().toISOString() });
    localStorage.setItem('sakina_listing_reports_v1', JSON.stringify(reports));
    this.showToast('تم تسجيل البلاغ محلياً على هذا الجهاز.');
  },

  updatePropertyPrice(id) {
    const property = this.getProperty(id);
    if (!property) return;
    const entered = window.prompt('أدخل السعر الجديد بالجنيه المصري:', property.price);
    if (entered === null) return;
    const price = Number(entered);
    if (!Number.isFinite(price) || price <= 0) {
      this.showToast('أدخل سعراً صحيحاً أكبر من صفر');
      return;
    }
    SakinaDB.updatePrice(id, price);
    this.renderDatabaseView();
    this.showToast('تم تحديث السعر');
  },

  renderQuickCompareBar() {
    const bar = document.getElementById('quickCompareBar');
    if (!bar) return;
    const properties = this.compareIds.map((id) => this.getProperty(id)).filter(Boolean);
    bar.classList.toggle('open', properties.length > 0);
    bar.innerHTML = properties.length
      ? `<strong><i class="fa-solid fa-layer-group" aria-hidden="true"></i> المقارنة السريعة</strong>
        <div class="quick-compare-items">${properties.map((property) => `
          <span class="quick-compare-item">${this.escapeHTML(property.title)}
            <button type="button" aria-label="احذف من المقارنة" onclick="SakinaApp.toggleCompare('${this.escapeHTML(property.id)}')">×</button>
          </span>`).join('')}</div>
        <button class="btn btn-primary btn-sm" onclick="SakinaApp.openCompareModal()">قارن الآن</button>`
      : '';
  },

  toggleCompare(id) {
    if (this.compareIds.includes(id)) {
      this.compareIds = this.compareIds.filter((propertyId) => propertyId !== id);
    } else if (this.compareIds.length >= 3) {
      this.showToast('يمكنك مقارنة 3 وحدات كحد أقصى');
      return;
    } else {
      this.compareIds.push(id);
    }
    document.getElementById('compareCount').textContent = this.compareIds.length;
    this.renderQuickCompareBar();
    this.renderPropertiesView();
    if (document.getElementById('compareModal').classList.contains('open')) this.renderCompareModal();
  },

  openCompareModal() {
    this.renderCompareModal();
    this.openModal('compareModal');
  },

  renderCompareModal() {
    const body = document.getElementById('compareModalBody');
    const properties = this.compareIds.map((id) => this.getProperty(id)).filter(Boolean);
    if (!properties.length) {
      body.innerHTML = '<p class="muted">اختر وحدتين أو أكثر من قسم العقارات لبدء المقارنة.</p>';
      return;
    }
    body.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr><th>الخاصية</th>${properties.map((p) => `<th>${this.escapeHTML(p.title)}</th>`).join('')}</tr></thead>
        <tbody>
          <tr><th>الموقع</th>${properties.map((p) => `<td>${this.escapeHTML(p.city)}</td>`).join('')}</tr>
          <tr><th>النوع</th>${properties.map((p) => `<td>${this.escapeHTML(p.type)}</td>`).join('')}</tr>
          <tr><th>السعر</th>${properties.map((p) => `<td>${this.formatEGP(p.price)}</td>`).join('')}</tr>
          <tr><th>المساحة</th>${properties.map((p) => `<td>${this.escapeHTML(p.area)} م²</td>`).join('')}</tr>
          <tr><th>الغرف</th>${properties.map((p) => `<td>${this.escapeHTML(p.rooms)}</td>`).join('')}</tr>
          <tr><th>التسليم</th>${properties.map((p) => `<td>${this.escapeHTML(p.delivery)}</td>`).join('')}</tr>
          <tr><th>إزالة</th>${properties.map((p) => `<td><button class="btn btn-danger btn-sm" onclick="SakinaApp.toggleCompare('${this.escapeHTML(p.id)}')">إزالة</button></td>`).join('')}</tr>
        </tbody>
      </table></div>`;
  },

  openModal(id) {
    document.getElementById(id)?.classList.add('open');
  },

  closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
    if (id === 'propertyModal') this.stopTour();
  },

  closeModalOnBackdrop(event, id) {
    if (event.target.id === id) this.closeModal(id);
  },

  openPropertyModal(id) {
    const property = this.getProperty(id);
    if (!property) {
      this.showToast('تعذر العثور على العقار');
      return;
    }
    this.markPropertyViewed(id);
    this.stopTour();
    this.currentPropertyId = id;
    this.currentRoomIndex = 0;
    document.getElementById('modalPropTitle').textContent = property.title;
    this.renderPropertyModal(property);
    this.openModal('propertyModal');
    if (this.activeSection === 'properties') this.renderPropertiesView();
  },

  renderPropertyModal(property) {
    const rooms = property.roomsList?.length ? property.roomsList : [{ name: property.title, img: '', desc: 'لا تتوفر صور لهذه الوحدة حالياً.' }];
    const room = rooms[this.currentRoomIndex] || rooms[0];
    const priceInfo = this.getPricePerMeterInfo(property);
    const reduced = Number(property.previousPrice) > Number(property.price);
    document.getElementById('modalPropBody').innerHTML = `
      <div class="room-stage ${this.tourInterval ? 'tour-active' : ''}">
        ${this.createAssemblyMarkup(room.img, room.name, 'property-assembly-modal')}
      </div>
      <div class="room-tabs">
        ${rooms.map((item, index) => `<button class="chip-btn ${index === this.currentRoomIndex ? 'active' : ''}" onclick="SakinaApp.setRoomIndex(${index})">${this.escapeHTML(item.name)}</button>`).join('')}
      </div>
      <h3 class="mt-16">${this.escapeHTML(room.name)}</h3>
      <p class="muted">${this.escapeHTML(room.desc || '')}</p>
      <div class="listing-trustline">
        ${property.ownerDirect ? '<span class="direct-owner-badge"><i class="fa-solid fa-user-check" aria-hidden="true"></i> مالك مباشرة - بدون عمولة</span>' : '<span class="muted">المالك المباشر: غير مؤكد</span>'}
        <span class="listing-update"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> ${this.escapeHTML(this.formatListingUpdate(property.updatedAt))}</span>
        ${property.createdAt && Date.now() - new Date(property.createdAt).getTime() < 86400000 ? '<span class="new-today-badge"><i class="fa-solid fa-certificate" aria-hidden="true"></i> جديد اليوم</span>' : ''}
      </div>
      <div class="prop-meta mt-12">
        <span>${this.escapeHTML(property.city)}</span><span>${this.escapeHTML(property.type)}</span>
        <span>${this.formatArea(property.area)}</span><span>${this.formatPrice(property.price)}</span>
      </div>
      ${reduced ? `<p class="price-drop-badge"><i class="fa-solid fa-arrow-trend-down" aria-hidden="true"></i> تم تخفيض السعر — كان ${this.formatPrice(property.previousPrice)}</p>` : ''}
      <div class="price-meter mt-12"><i class="fa-solid fa-tags" aria-hidden="true"></i> سعر المتر: ${this.formatPrice(priceInfo.pricePerMeter)}
        <small>${this.escapeHTML(priceInfo.average ? `${priceInfo.status} · ${this.formatPrice(priceInfo.average)}` : priceInfo.status)}</small>
      </div>
      ${this.renderCostDisclosure(property)}
      ${this.renderAmenitySections(property)}
      <div class="btn-row mt-16">
        <button class="btn btn-secondary btn-sm" onclick="SakinaApp.toggleTour()">${this.tourInterval ? 'إيقاف الجولة' : '▶ تشغيل الجولة'}</button>
        <button class="btn btn-primary btn-sm" onclick="SakinaApp.openBookingModal('${this.escapeHTML(property.id)}')">حجز معاينة</button>
        <button class="btn btn-secondary btn-sm" onclick="SakinaApp.speakPropertySummary('${this.escapeHTML(property.id)}')"><i class="fa-solid fa-volume-high" aria-hidden="true"></i> قراءة سريعة</button>
        <button class="btn btn-secondary btn-sm" onclick="SakinaApp.shareProperty('${this.escapeHTML(property.id)}')"><i class="fa-solid fa-link" aria-hidden="true"></i> نسخ الرابط</button>
        <button class="btn btn-secondary btn-sm" onclick="SakinaApp.shareProperty('${this.escapeHTML(property.id)}', true)"><i class="fa-solid fa-share-nodes" aria-hidden="true"></i> مشاركة</button>
        <button class="btn btn-danger btn-sm" onclick="SakinaApp.reportListing('${this.escapeHTML(property.id)}')"><i class="fa-solid fa-flag" aria-hidden="true"></i> الإبلاغ عن إعلان غير متاح</button>
      </div>`;
    this.setAssemblyImage(document.querySelector('#modalPropBody .property-assembly'), room.img);
  },

  setRoomIndex(index) {
    const property = this.getProperty(this.currentPropertyId);
    if (!property?.roomsList?.length) return;
    this.currentRoomIndex = (index + property.roomsList.length) % property.roomsList.length;
    this.renderPropertyModal(property);
  },

  toggleTour() {
    if (this.tourInterval) {
      this.stopTour();
      this.renderPropertyModal(this.getProperty(this.currentPropertyId));
      return;
    }
    const property = this.getProperty(this.currentPropertyId);
    if (!property?.roomsList || property.roomsList.length < 2) {
      this.showToast('لا توجد غرف إضافية لعرض الجولة');
      return;
    }
    this.tourInterval = window.setInterval(() => {
      this.currentRoomIndex = (this.currentRoomIndex + 1) % property.roomsList.length;
      this.renderPropertyModal(property);
    }, 3500);
    this.renderPropertyModal(property);
  },

  stopTour() {
    window.clearInterval(this.tourInterval);
    this.tourInterval = null;
  },

  openBookingModal(propertyId = '') {
    const properties = SakinaDB.getCatalog();
    const select = document.getElementById('bookingProperty');
    select.innerHTML = properties.map((p) => `<option value="${this.escapeHTML(p.id)}">${this.escapeHTML(p.title)} — ${this.escapeHTML(p.city)}</option>`).join('');
    if (propertyId && properties.some((property) => property.id === propertyId)) select.value = propertyId;
    const dateInput = document.getElementById('bookingDate');
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    dateInput.min = now.toISOString().slice(0, 16);
    dateInput.value = dateInput.min;
    this.openModal('bookingModal');
  },

  handleBookingSubmit(event) {
    event.preventDefault();
    const property = this.getProperty(document.getElementById('bookingProperty').value);
    if (!property) {
      this.showToast('اختر عقاراً صالحاً للحجز');
      return;
    }
    const booking = {
      id: `BK-${Date.now()}`,
      propertyId: property.id,
      propertyTitle: property.title,
      name: document.getElementById('bookingName').value.trim(),
      phone: document.getElementById('bookingPhone').value.trim(),
      type: document.getElementById('bookingType').value,
      date: document.getElementById('bookingDate').value,
      contactPreference: document.getElementById('bookingContactPreference').value
    };
    if (!booking.name || !booking.phone || !booking.date) {
      this.showToast('يرجى استكمال بيانات الحجز');
      return;
    }
    const bookings = SakinaDB.getBookings();
    bookings.unshift(booking);
    SakinaDB.saveBookings(bookings);
    event.target.reset();
    this.closeModal('bookingModal');
    if (this.activeSection === 'home') this.renderBookingsList(bookings);
    this.showToast('تم تسجيل موعدك بنجاح');
  },

  cancelBooking(id) {
    const bookings = SakinaDB.getBookings().filter((booking) => booking.id !== id);
    SakinaDB.saveBookings(bookings);
    this.renderBookingsList(bookings);
    this.showToast('تم إلغاء الحجز');
  },

  loadMapLibrary() {
    if (window.L) return Promise.resolve();
    if (this.mapLibraryPromise) return this.mapLibraryPromise;
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    stylesheet.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
    stylesheet.crossOrigin = '';
    document.head.appendChild(stylesheet);
    this.mapLibraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.crossOrigin = '';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Leaflet could not be loaded'));
      document.body.appendChild(script);
    }).catch((error) => {
      this.mapLibraryPromise = null;
      throw error;
    });
    return this.mapLibraryPromise;
  },

  async renderMapView() {
    document.getElementById('viewportBadge').textContent = `${window.innerWidth} × ${window.innerHeight}`;
    if (!window.L) {
      try {
        await this.loadMapLibrary();
      } catch (error) {
        document.getElementById('mapSelectedCard').innerHTML = this.language === 'en'
          ? '<span class="muted">The map could not load. Check your internet connection and try again.</span>'
          : '<span class="muted">تعذر تحميل الخريطة. تحقق من اتصال الإنترنت ثم حاول مرة أخرى.</span>';
        console.error('Unable to load the map library:', error);
        return;
      }
    }
    if (!this.mapInstance) {
      this.mapInstance = window.L.map('sakinaMap').setView([30.0444, 31.2357], 6);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(this.mapInstance);
      this.mapLayerGroup = window.L.layerGroup().addTo(this.mapInstance);
    }
    this.mapLayerGroup.clearLayers();
    const filter = document.getElementById('mapTypeFilter').value;
    const properties = SakinaDB.getCatalog().filter((p) => filter === 'all' || p.type === filter);
    properties.filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))).forEach((p) => {
      const marker = window.L.marker([Number(p.lat), Number(p.lng)]).addTo(this.mapLayerGroup);
      marker.on('click', () => {
        document.getElementById('mapSelectedCard').innerHTML =
          `<strong>${this.escapeHTML(p.title)}</strong><p class="muted">${this.escapeHTML(p.city)} · ${this.formatEGP(p.price)}</p>
          <button class="btn btn-primary btn-sm" onclick="SakinaApp.openPropertyModal('${this.escapeHTML(p.id)}')">تفاصيل العقار</button>
          <button class="btn btn-secondary btn-sm" onclick="SakinaApp.openBookingModal('${this.escapeHTML(p.id)}')">حجز معاينة</button>`;
      });
      marker.bindPopup(`<strong>${this.escapeHTML(p.title)}</strong><br>${this.formatEGP(p.price)}`);
    });
    window.setTimeout(() => this.mapInstance?.invalidateSize(), 100);
  },

  fitAllMapMarkers() {
    if (!this.mapLayerGroup || !this.mapLayerGroup.getLayers().length) {
      this.showToast('لا توجد مواقع محددة على الخريطة');
      return;
    }
    this.mapInstance.fitBounds(this.mapLayerGroup.getBounds().pad(0.15));
  },

  toggleMapFullscreen() {
    document.getElementById('mapStage').classList.toggle('is-fullscreen');
    window.setTimeout(() => this.mapInstance?.invalidateSize(), 150);
  },

  updateViewportBadge() {
    const badge = document.getElementById('viewportBadge');
    if (badge) badge.textContent = `${window.innerWidth} × ${window.innerHeight}`;
  },

  bindViewportListeners() {
    window.addEventListener('resize', () => {
      this.updateViewportBadge();
      if (this.activeSection === 'map') this.mapInstance?.invalidateSize();
    });
  },

  renderCalculatorsView() {
    const select = document.getElementById('calcPropertySelect');
    const selected = select.value;
    select.innerHTML = `<option value="">اختر وحدة (اختياري)</option>${SakinaDB.getCatalog().map((p) => `<option value="${this.escapeHTML(p.id)}">${this.escapeHTML(p.title)} — ${this.formatEGP(p.price)}</option>`).join('')}`;
    select.value = selected;
    this.calculateInstallment();
    this.calculateROI();
    this.calculateFinishing();
    this.calculateRentBuy();
  },

  switchCalcTab(tab, button) {
    document.querySelectorAll('.tab-btn').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelectorAll('.calc-pane').forEach((pane) => pane.classList.toggle('active', pane.id === `calc-${tab}`));
  },

  applyPropertyToInstallment(id) {
    const property = this.getProperty(id);
    if (!property) return;
    document.getElementById('instPrice').value = property.price;
    document.getElementById('finArea').value = property.area;
    this.calculateInstallment();
    this.calculateFinishing();
  },

  calculateInstallment() {
    const price = Math.max(0, Number(document.getElementById('instPrice').value) || 0);
    const downPct = Math.min(90, Math.max(0, Number(document.getElementById('instDownPct').value) || 0));
    const years = Math.min(15, Math.max(1, Number(document.getElementById('instYears').value) || 1));
    const rate = Math.max(0, Number(document.getElementById('instRate').value) || 0) / 100;
    const frequency = document.getElementById('instFrequency').value;
    const perYear = frequency === 'annual' ? 1 : frequency === 'quarterly' ? 4 : 12;
    const down = price * downPct / 100;
    const principal = price - down;
    const count = years * perYear;
    const total = principal * (1 + rate * years);
    const installment = count ? total / count : 0;
    const labels = { monthly: 'شهري', quarterly: 'ربع سنوي', annual: 'سنوي' };
    document.getElementById('instSummaryCards').innerHTML = `
      <div class="metric-box"><small>المقدم</small><strong>${this.formatEGP(down)}</strong></div>
      <div class="metric-box"><small>قيمة القسط (${labels[frequency]})</small><strong>${this.formatEGP(installment)}</strong></div>
      <div class="metric-box"><small>إجمالي السداد</small><strong>${this.formatEGP(down + total)}</strong></div>`;
    document.getElementById('instSummaryText').textContent = `سعر الوحدة: ${this.formatEGP(price)}\nالمقدم: ${this.formatEGP(down)} (${downPct}%)\nعدد الأقساط: ${count}\nالقسط ${labels[frequency]}: ${this.formatEGP(installment)}\nإجمالي السداد التقديري: ${this.formatEGP(down + total)}\nالحساب تقديري ولا يمثل عرضاً تمويلياً.`;
    document.getElementById('instScheduleBody').innerHTML = Array.from({ length: Math.min(count, 60) }, (_, index) => {
      const remaining = Math.max(0, total - installment * (index + 1));
      return `<tr><td>${index + 1}</td><td>${this.formatEGP(installment)}</td><td>${this.formatEGP(remaining)}</td></tr>`;
    }).join('');
  },

  calculateROI() {
    const price = Math.max(0, Number(document.getElementById('roiPrice').value) || 0);
    const rent = Math.max(0, Number(document.getElementById('roiMonthlyRent').value) || 0);
    const expensePct = Math.min(100, Math.max(0, Number(document.getElementById('roiExpensePct').value) || 0));
    const gross = rent * 12;
    const net = gross * (1 - expensePct / 100);
    const yieldPct = price ? (net / price) * 100 : 0;
    const payback = net ? price / net : 0;
    document.getElementById('roiMetrics').innerHTML = `
      <div class="metric-box"><small>العائد السنوي الصافي</small><strong>${this.formatEGP(net)}</strong></div>
      <div class="metric-box"><small>العائد السنوي</small><strong>${yieldPct.toFixed(2)}%</strong></div>
      <div class="metric-box"><small>مدة استرداد رأس المال</small><strong>${payback ? `${payback.toFixed(1)} سنة` : '—'}</strong></div>`;
    document.getElementById('roiSummaryText').textContent = `الإيجار السنوي الإجمالي: ${this.formatEGP(gross)}\nالمصاريف المقدرة: ${expensePct}%\nصافي الدخل السنوي: ${this.formatEGP(net)}\nالعائد السنوي الصافي: ${yieldPct.toFixed(2)}%\nالأرقام تقديرية.`;
  },

  calculateFinishing() {
    const area = Math.max(0, Number(document.getElementById('finArea').value) || 0);
    const rate = Number(document.getElementById('finTier').value) || 0;
    const extras = (document.getElementById('finAc').checked ? 140000 : 0) +
      (document.getElementById('finKitchen').checked ? 180000 : 0) +
      (document.getElementById('finSmart').checked ? 95000 : 0);
    const base = area * rate;
    const total = base + extras;
    document.getElementById('finMetrics').innerHTML = `
      <div class="metric-box"><small>تكلفة التشطيب</small><strong>${this.formatEGP(base)}</strong></div>
      <div class="metric-box"><small>الإضافات</small><strong>${this.formatEGP(extras)}</strong></div>
      <div class="metric-box"><small>الإجمالي</small><strong>${this.formatEGP(total)}</strong></div>`;
    document.getElementById('finSummaryText').textContent = `المساحة: ${area} م²\nسعر التشطيب للمتر: ${this.formatEGP(rate)}\nالتشطيب الأساسي: ${this.formatEGP(base)}\nالإضافات: ${this.formatEGP(extras)}\nالإجمالي التقديري: ${this.formatEGP(total)}`;
  },

  calculateRentBuy() {
    const rent = Math.max(0, Number(document.getElementById('rbRent').value) || 0);
    const down = Math.max(0, Number(document.getElementById('rbDown').value) || 0);
    const installment = Math.max(0, Number(document.getElementById('rbInstallment').value) || 0);
    const years = Math.min(30, Math.max(1, Number(document.getElementById('rbYears').value) || 1));
    const months = years * 12;
    const rentTotal = rent * months;
    const buyTotal = down + installment * months;
    const difference = Math.abs(rentTotal - buyTotal);
    const economical = rentTotal < buyTotal ? 'الإيجار أقل إنفاقاً نقدياً' : 'التمليك أقل إنفاقاً نقدياً';
    document.getElementById('rentBuyMetrics').innerHTML = `
      <div class="metric-box"><small>إجمالي الإيجار</small><strong>${this.formatEGP(rentTotal)}</strong></div>
      <div class="metric-box"><small>المقدم والأقساط</small><strong>${this.formatEGP(buyTotal)}</strong></div>
      <div class="metric-box"><small>الفرق التقديري</small><strong>${this.formatEGP(difference)}</strong></div>
      <div class="metric-box"><small>الأقل إنفاقاً نقدياً</small><strong>${economical}</strong></div>`;
    document.getElementById('rentBuySummary').textContent =
      `فترة المقارنة: ${years} سنة\nإجمالي الإيجار: ${this.formatEGP(rentTotal)}\nالمقدم والأقساط: ${this.formatEGP(buyTotal)}\n${economical} بفارق ${this.formatEGP(difference)}.\nهذه مقارنة للتدفقات النقدية فقط ولا تحتسب قيمة العقار أو رسومه.`;
  },

  renderDatabaseView() {
    document.getElementById('dbTableBody').innerHTML = SakinaDB.getAll().map((p) => `
      <tr>
        <td>${this.escapeHTML(p.id)}</td><td>${this.escapeHTML(p.title)}</td><td>${this.escapeHTML(p.city)}</td>
        <td>${this.escapeHTML(p.type)}</td><td>${this.escapeHTML(p.area)} م² / ${this.escapeHTML(p.rooms)}</td>
        <td>${this.formatEGP(p.price)}</td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="SakinaApp.updatePropertyPrice('${this.escapeHTML(p.id)}')">تعديل السعر</button>
          <button class="btn btn-danger btn-sm" onclick="SakinaApp.deleteProperty('${this.escapeHTML(p.id)}')">حذف</button>
        </td>
      </tr>`).join('');
  },

  handleAddProperty(event) {
    event.preventDefault();
    const property = {
      id: `SK-${Date.now()}`,
      title: document.getElementById('newTitle').value.trim(),
      city: document.getElementById('newCity').value.trim(),
      type: document.getElementById('newType').value,
      price: Number(document.getElementById('newPrice').value),
      area: Number(document.getElementById('newArea').value),
      rooms: Number(document.getElementById('newRooms').value),
      delivery: document.getElementById('newDelivery').value,
      roomsList: [],
      ownerDirect: document.getElementById('newOwnerDirect').checked,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      extraCosts: {
        maintenance: document.getElementById('newMaintenance').value,
        meters: document.getElementById('newMeters').value,
        parking: document.getElementById('newParking').value
      },
      amenities: { nearby: [], facilities: [], utilities: [], connectivity: [], orientation: [] }
    };
    if (!property.title || !property.city || property.price <= 0 || property.area <= 0 || property.rooms < 1) {
      this.showToast('تحقق من بيانات العقار المدخلة');
      return;
    }
    SakinaDB.add(property);
    event.target.reset();
    this.renderDatabaseView();
    this.showToast('تمت إضافة الوحدة إلى قاعدة البيانات');
    this.notifyMatchingSavedSearch(property);
  },

  deleteProperty(id) {
    SakinaDB.remove(id);
    this.compareIds = this.compareIds.filter((propertyId) => propertyId !== id);
    document.getElementById('compareCount').textContent = this.compareIds.length;
    this.renderQuickCompareBar();
    this.renderDatabaseView();
    this.showToast('تم حذف الوحدة');
  },

  exportDatabaseJSON() {
    const blob = new Blob([JSON.stringify(SakinaDB.getAll(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sakina-properties.json';
    anchor.click();
    URL.revokeObjectURL(url);
  },

  importDatabaseJSON(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const ids = new Set();
        const invalid = !Array.isArray(parsed) || parsed.some((property) => {
          if (
            !property ||
            typeof property.id !== 'string' ||
            !property.id.trim() ||
            ids.has(property.id) ||
            typeof property.title !== 'string' ||
            typeof property.city !== 'string' ||
            !Number.isFinite(Number(property.price)) ||
            !Number.isFinite(Number(property.area)) ||
            !Array.isArray(property.roomsList)
          ) return true;
          ids.add(property.id);
          return false;
        });
        if (invalid) throw new Error('Invalid property data');
        SakinaDB.saveAll(parsed);
        this.renderDatabaseView();
        this.showToast('تم استيراد قاعدة البيانات بنجاح');
      } catch {
        this.showToast('ملف JSON غير صالح أو لا يحتوي على بيانات عقارية صحيحة');
      } finally {
        event.target.value = '';
      }
    };
    reader.onerror = () => {
      event.target.value = '';
      this.showToast('تعذر قراءة الملف');
    };
    reader.readAsText(file);
  },

  resetDatabase() {
    if (!window.confirm('هل تريد استعادة قاعدة البيانات الافتراضية؟')) return;
    SakinaDB.reset();
    this.compareIds = [];
    document.getElementById('compareCount').textContent = '0';
    this.renderQuickCompareBar();
    this.renderDatabaseView();
    this.showToast('تمت استعادة البيانات الافتراضية');
  },

  copyText(text) {
    const value = String(text || '');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value)
        .then(() => this.showToast('تم نسخ النص'))
        .catch(() => this.showToast('تعذر النسخ من المتصفح'));
      return;
    }
    const input = document.createElement('textarea');
    input.value = value;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    this.showToast(copied ? 'تم نسخ النص' : 'تعذر النسخ من المتصفح');
  },

  sendWhatsAppText(text) {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  },

  initChatWelcome() {
    const messages = document.getElementById('chatMessages');
    if (messages && !messages.children.length) this.appendChatMessage('أهلاً بك! يمكنني مساعدتك في العقارات والحاسبات.', 'bot');
  },

  appendChatMessage(text, sender) {
    const message = document.createElement('div');
    message.className = `msg ${sender}`;
    message.textContent = text;
    const messages = document.getElementById('chatMessages');
    messages.appendChild(message);
    messages.scrollTop = messages.scrollHeight;
    return message;
  },

  toggleChat(open = true) {
    document.getElementById('chatWidget').classList.toggle('open', open);
    if (open) document.getElementById('chatInput').focus();
  },

  askQuickPrompt(text) {
    this.appendChatMessage(text, 'user');
    this.respondToChat(text);
  },

  handleChatSubmit(event) {
    event.preventDefault();
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text) return;
    this.appendChatMessage(text, 'user');
    input.value = '';
    this.respondToChat(text);
  },

  respondToChat(text) {
    const question = text.toLowerCase();
    const english = this.language === 'en';
    let response;
    if (/قسط|حاسب|installment|payment|calculator/.test(question)) {
      response = english
        ? 'Open Smart Calculators and enter the property price, down payment and payment term for an estimate.'
        : 'يمكنك فتح قسم الحاسبات واختيار سعر الوحدة والمقدم ومدة السداد للحصول على تقدير فوري.';
    } else if (/عقار|وحد|شقة|فيلا|property|properties|home|villa/.test(question)) {
      const count = SakinaDB.getCatalog().length;
      response = english
        ? `There are currently ${count} properties. Open Properties to search, filter and view listing details.`
        : `لدينا حالياً ${count} وحدة. افتح قسم العقارات للبحث والتصفية ومشاهدة التفاصيل.`;
    } else if (/حجز|معاين|booking|viewing|appointment/.test(question)) {
      response = english
        ? 'You can book a viewing from the home page or from any property’s details.'
        : 'يمكنك حجز معاينة من زر "حجز معاينة" في الصفحة الرئيسية أو داخل تفاصيل العقار.';
    } else {
      response = english
        ? 'I’m happy to help. Ask me about properties, installments or booking a viewing.'
        : 'يسعدني مساعدتك! اسألني عن العقارات المتاحة أو الأقساط أو طريقة حجز معاينة.';
    }
    this.appendChatMessage(response, 'bot');
    if (!this.speakText(response)) this.showToast('ميزة القراءة الصوتية غير مدعومة في هذا المتصفح.');
  }
};

window.addEventListener('DOMContentLoaded', () => SakinaApp.init());
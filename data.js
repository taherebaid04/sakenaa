/* =========================================================================
   1. تأثير التوهج والتموج عند اللمس أو الماوس (TouchGlowEffect)
   ========================================================================= */
class TouchGlowEffect {
  constructor(options = {}) {
    this.glow = document.getElementById(options.glowId || 'touch-glow');
    this.rippleContainer = document.getElementById(options.rippleContainerId || 'ripple-container');
    this.maxRipples = options.maxRipples || 18;
    this.enabled = true;

    if (!this.glow || !this.rippleContainer) return;

    this.isPointerDown = false;
    this.targetX = 0;
    this.targetY = 0;
    this.rafId = null;

    this.boundPointerDown = this.handlePointerDown.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundPointerEnd = this.handlePointerEnd.bind(this);
    this.boundMouseLeave = this.handleMouseLeave.bind(this);
    this.boundControlClick = this.handleControlClick.bind(this);

    this.init();
  }

  init() {
    window.addEventListener('pointerdown', this.boundPointerDown, { passive: true });
    window.addEventListener('pointermove', this.boundPointerMove, { passive: true });
    window.addEventListener('pointerup', this.boundPointerEnd, { passive: true });
    window.addEventListener('pointercancel', this.boundPointerEnd, { passive: true });
    window.addEventListener('click', this.boundControlClick);
    document.addEventListener('mouseleave', this.boundMouseLeave);
  }

  handleControlClick(event) {
    if (!this.enabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const control = event.target.closest?.('button, a, [role="button"]');
    if (!control) return;
    const target = control.querySelector('i, svg') || control;
    target.classList.remove('icon-flash');
    void target.offsetWidth;
    target.classList.add('icon-flash');
    target.addEventListener('animationend', () => target.classList.remove('icon-flash'), { once: true });
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    if (!this.enabled) {
      this.glow.classList.remove('active');
      this.rippleContainer.replaceChildren();
    }
  }

  handlePointerDown(e) {
    if (!this.enabled) return;
    this.isPointerDown = true;
    this.scheduleMove(e.clientX, e.clientY);
    this.glow.classList.add('active');
    this.createRipple(e.clientX, e.clientY);
  }

  handlePointerMove(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' || this.isPointerDown) {
      this.scheduleMove(e.clientX, e.clientY);
      if (e.pointerType === 'mouse') {
        this.glow.classList.add('active');
      }
    }
  }

  handlePointerEnd(e) {
    this.isPointerDown = false;
    if (e.pointerType !== 'mouse' || !this.enabled) {
      this.glow.classList.remove('active');
    }
  }

  handleMouseLeave() {
    this.isPointerDown = false;
    this.glow.classList.remove('active');
  }

  scheduleMove(x, y) {
    this.targetX = x;
    this.targetY = y;

    if (this.rafId !== null) return;

    this.rafId = window.requestAnimationFrame(() => {
      const scale = this.glow.classList.contains('active') ? 1 : 0.8;
      this.glow.style.transform = `translate3d(${this.targetX}px, ${this.targetY}px, 0) translate(-50%, -50%) scale(${scale})`;
      this.rafId = null;
    });
  }

  createRipple(x, y) {
    while (this.rippleContainer.childElementCount >= this.maxRipples) {
      this.rippleContainer.firstElementChild?.remove();
    }

    const ripple = document.createElement('span');
    ripple.className = 'touch-ripple';
    ripple.style.setProperty('--rx', `${x}px`);
    ripple.style.setProperty('--ry', `${y}px`);

    const cleanup = () => {
      window.clearTimeout(fallbackTimer);
      ripple.remove();
    };

    const fallbackTimer = window.setTimeout(cleanup, 900);
    ripple.addEventListener('animationend', cleanup, { once: true });

    this.rippleContainer.appendChild(ripple);
  }
}

/* =========================================================================
   2. قاعدة البيانات المحلية المعزولة (SakinaDB)
   ========================================================================= */
const DEFAULT_PROPERTIES = [
  {
    id: 'SK-101',
    title: 'شقة بانورامية مطلة على اللاندسكيب',
    city: 'التجمع الخامس',
    type: 'شقة',
    price: 5400000,
    area: 165,
    rooms: 3,
    delivery: 'استلام فوري',
    lat: 30.0074,
    lng: 31.4913,
    roomsList: [
      {
        name: 'الريسبشن والمعيشة',
        img: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80',
        desc: 'صالة استقبال واسعة بإضاءة طبيعية وإطلالة مباشرة على المساحات الخضراء.'
      },
      {
        name: 'غرفة النوم الرئيسية',
        img: 'https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=1000&q=80',
        desc: 'غرفة نوم رئيسية مريحة بمساحة جيدة وحمام داخلي وتشطيب هادئ.'
      },
      {
        name: 'غرفة نوم إضافية',
        img: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1000&q=80',
        desc: 'غرفة مناسبة للأطفال أو للضيوف أو مكتب منزلي عملي.'
      }
    ]
  },
  {
    id: 'SK-102',
    title: 'فيلا مستقلة بحديقة خاصة وحوض سباحة',
    city: 'الشيخ زايد',
    type: 'فيلا',
    price: 18500000,
    area: 380,
    rooms: 5,
    delivery: 'استلام فوري',
    lat: 30.0566,
    lng: 30.9744,
    roomsList: [
      {
        name: 'الواجهة والحديقة',
        img: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1000&q=80',
        desc: 'فيلا عصرية بحديقة خاصة وجلسة خارجية مظللة.'
      },
      {
        name: 'صالة المعيشة العائلية',
        img: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=80',
        desc: 'مساحة معيشة مفتوحة بأسقف مرتفعة وتفاصيل ديكور متوازنة.'
      },
      {
        name: 'المطبخ الحديث',
        img: 'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1000&q=80',
        desc: 'مطبخ عملي واسع مع جزيرة تحضير مركزية.'
      }
    ]
  },
  {
    id: 'SK-103',
    title: 'بنتهاوس بتراس واسع وإطلالة بحرية',
    city: 'الساحل الشمالي',
    type: 'بنتهاوس',
    price: 12200000,
    area: 220,
    rooms: 4,
    delivery: 'تحت الإنشاء',
    lat: 30.8925,
    lng: 28.9482,
    roomsList: [
      {
        name: 'التراس والإطلالة',
        img: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1000&q=80',
        desc: 'تراس مفتوح للاستجمام والاستمتاع بنسيم البحر.'
      },
      {
        name: 'غرفة المعيشة',
        img: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=80',
        desc: 'تصميم مشرق بألوان فاتحة مريحة للعين.'
      }
    ]
  },
  {
    id: 'SK-104',
    title: 'تاون هاوس عصري في حي سكني متكامل',
    city: 'العاصمة الإدارية الجديدة',
    type: 'تاون هاوس',
    price: 9800000,
    area: 245,
    rooms: 4,
    delivery: 'تحت الإنشاء',
    lat: 30.0131,
    lng: 31.7977,
    roomsList: [
      {
        name: 'الواجهة الأمامية',
        img: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80',
        desc: 'تصميم معماري حديث وموقع قريب من المحاور الرئيسية.'
      },
      {
        name: 'غرفة النوم الرئيسية',
        img: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1000&q=80',
        desc: 'إضاءة هادئة وتوزيع عملي للمساحات.'
      }
    ]
  },
  {
    id: 'SK-105',
    title: 'دوبلكس فاخر بحديقة أمامية',
    city: '6 أكتوبر',
    type: 'دوبلكس',
    price: 7900000,
    area: 210,
    rooms: 3,
    delivery: 'استلام فوري',
    lat: 29.9611,
    lng: 30.9296,
    roomsList: [
      {
        name: 'صالة الاستقبال',
        img: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1000&q=80',
        desc: 'دوبلكس بطابقين يجمع بين خصوصية الفيلا وسهولة الشقة.'
      },
      {
        name: 'غرفة نوم علوية',
        img: 'https://images.unsplash.com/photo-1615873968403-89e068629265?auto=format&fit=crop&w=1000&q=80',
        desc: 'غرفة هادئة في الدور العلوي بإطلالة مميزة.'
      }
    ]
  },
  {
    id: 'SK-106',
    title: 'وحدة إدارية وتجارية جاهزة للتشغيل',
    city: 'العاشر من رمضان',
    type: 'تجاري / إداري',
    price: 4200000,
    area: 115,
    rooms: 2,
    delivery: 'استلام فوري',
    lat: 30.2964,
    lng: 31.7417,
    roomsList: [
      {
        name: 'مساحة العمل الرئيسية',
        img: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80',
        desc: 'مساحة عملية مناسبة للشركات والعيادات والمكاتب الهندسية.'
      },
      {
        name: 'غرفة اجتماعات',
        img: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1000&q=80',
        desc: 'غرفة مجهزة للاجتماعات واستقبال العملاء.'
      }
    ]
  },
  {
    id: 'SK-107',
    title: 'شقة عصرية قريبة من الخدمات والمدارس',
    city: 'المعادي',
    type: 'شقة',
    price: 6100000,
    area: 175,
    rooms: 3,
    delivery: 'استلام فوري',
    lat: 29.9602,
    lng: 31.2569,
    roomsList: [
      {
        name: 'غرفة المعيشة والطعام',
        img: 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=1000&q=80',
        desc: 'موقع حيوي هادئ وسط الأشجار والخدمات اليومية.'
      },
      {
        name: 'غرفة النوم',
        img: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1000&q=80',
        desc: 'مساحة مريحة وتهوية طبيعية ممتازة.'
      }
    ]
  },
  {
    id: 'SK-108',
    title: 'شقة سكنية بإطلالة على المرسى',
    city: 'الجونة',
    type: 'شقة',
    price: 10500000,
    area: 150,
    rooms: 2,
    delivery: 'استلام فوري',
    lat: 27.3964,
    lng: 33.6789,
    roomsList: [
      {
        name: 'إطلالة المرسى',
        img: 'https://images.unsplash.com/photo-1600607687644-c7171b42498f?auto=format&fit=crop&w=1000&q=80',
        desc: 'أجواء ساحلية هادئة مناسبة للسكن أو الإيجار السياحي.'
      },
      {
        name: 'غرفة النوم الرئيسية',
        img: 'https://images.unsplash.com/photo-1540518614846-7eded433c457?auto=format&fit=crop&w=1000&q=80',
        desc: 'تصميم مريح بإطلالة هادئة.'
      }
    ]
  },
  {
    id: 'SK-109',
    title: 'فيلا عائلية بحديقة في الشيخ زايد',
    city: 'الشيخ زايد',
    type: 'فيلا',
    price: 22500000,
    area: 420,
    rooms: 6,
    delivery: 'استلام فوري',
    lat: 30.0452,
    lng: 30.9708,
    roomsList: [
      {
        name: 'الواجهة والحديقة',
        img: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1000&q=80',
        desc: 'فيلا عائلية واسعة مع حديقة خاصة.'
      },
      {
        name: 'صالة المعيشة العائلية',
        img: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=80',
        desc: 'صالة معيشة واسعة مناسبة للعائلة.'
      }
    ]
  },
  {
    id: 'SK-110',
    title: 'فيلا مستقلة بتصميم حديث في الشيخ زايد',
    city: 'الشيخ زايد',
    type: 'فيلا',
    price: 16800000,
    area: 310,
    rooms: 5,
    delivery: 'تحت الإنشاء',
    lat: 30.0682,
    lng: 30.9794,
    roomsList: [
      {
        name: 'الواجهة الأمامية',
        img: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=80',
        desc: 'تصميم حديث بخطوط بسيطة ومساحات مضيئة.'
      },
      {
        name: 'المطبخ الحديث',
        img: 'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1000&q=80',
        desc: 'مطبخ واسع بتصميم عملي.'
      }
    ]
  },
  {
    id: 'SK-111',
    title: 'فيلا بحديقة خاصة في 6 أكتوبر',
    city: '6 أكتوبر',
    type: 'فيلا',
    price: 14500000,
    area: 350,
    rooms: 5,
    delivery: 'استلام فوري',
    lat: 29.9894,
    lng: 30.9308,
    roomsList: [
      {
        name: 'الواجهة والحديقة',
        img: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1000&q=80',
        desc: 'مساحة خارجية خاصة وجلسة عائلية.'
      },
      {
        name: 'غرفة النوم الرئيسية',
        img: 'https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=1000&q=80',
        desc: 'غرفة نوم رئيسية بتصميم هادئ.'
      }
    ]
  },
  {
    id: 'SK-112',
    title: 'فيلا مستقلة بتراس واسع في القاهرة الجديدة',
    city: 'التجمع الخامس',
    type: 'فيلا',
    price: 19800000,
    area: 375,
    rooms: 5,
    delivery: 'تحت الإنشاء',
    lat: 30.0208,
    lng: 31.4806,
    roomsList: [
      {
        name: 'الواجهة والحديقة',
        img: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80',
        desc: 'تصميم مستقل مع تراس ومساحات خارجية.'
      },
      {
        name: 'صالة المعيشة العائلية',
        img: 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1000&q=80',
        desc: 'صالة عائلية مضيئة بمساحة مفتوحة.'
      }
    ]
  }
];

const SakinaDB = {
  key: 'sakina_db_properties_v1',
  catalogKey: 'sakina_db_catalog_v1',
  detailPrefix: 'sakina_db_record_v1_',
  schemaVersionKey: 'sakina_db_storage_schema_v1',
  seedVersionKey: 'sakina_db_seed_version_v2',
  favKey: 'sakina_db_favorites_v1',
  bookingsKey: 'sakina_db_bookings_v1',
  catalogCache: null,
  catalogCacheRaw: null,

  detailKey(id) {
    return `${this.detailPrefix}${encodeURIComponent(String(id))}`;
  },

  toCatalogEntry(property) {
    return {
      id: property.id,
      title: property.title,
      city: property.city,
      type: property.type,
      price: property.price,
      area: property.area,
      rooms: property.rooms,
      delivery: property.delivery,
      lat: property.lat,
      lng: property.lng,
      ownerDirect: property.ownerDirect,
      createdAt: property.createdAt,
      updatedAt: property.updatedAt,
      previousPrice: property.previousPrice,
      priceReducedAt: property.priceReducedAt,
      coverImage: property.coverImage || property.roomsList?.[0]?.img || ''
    };
  },

  writeCatalog(catalog) {
    const raw = JSON.stringify(catalog);
    localStorage.setItem(this.catalogKey, raw);
    localStorage.setItem(this.schemaVersionKey, '1');
    this.catalogCache = catalog;
    this.catalogCacheRaw = raw;
  },

  getCatalog() {
    const rawCatalog = localStorage.getItem(this.catalogKey);
    if (rawCatalog !== null) {
      if (this.catalogCache && rawCatalog === this.catalogCacheRaw) return this.catalogCache;
      try {
        const catalog = JSON.parse(rawCatalog);
        if (!Array.isArray(catalog) || catalog.some((item) => !item || typeof item.id !== 'string')) {
          throw new Error('Stored property catalog is invalid');
        }
        if (localStorage.getItem(this.schemaVersionKey) !== '1') {
          localStorage.setItem(this.schemaVersionKey, '1');
        }
        this.catalogCache = catalog;
        this.catalogCacheRaw = rawCatalog;
        return catalog;
      } catch (error) {
        console.error('Unable to read the saved property catalog:', error);
        if (localStorage.getItem(this.key) === null) throw error;
      }
    }

    const raw = localStorage.getItem(this.key);
    if (raw === null) {
      this.saveAll(structuredClone(DEFAULT_PROPERTIES));
      return this.getCatalog();
    }

    let list;
    try {
      list = JSON.parse(raw);
      if (!Array.isArray(list)) throw new Error('Stored property data must be an array');
      if (localStorage.getItem(this.seedVersionKey) !== '2') {
        const ids = new Set(list.map((property) => property.id));
        const newDefaults = DEFAULT_PROPERTIES.filter((property) => !ids.has(property.id));
        list = [...list, ...structuredClone(newDefaults)];
      }
    } catch (error) {
      console.error('Unable to read the saved property database:', error);
      throw error;
    }

    this.saveAll(list);
    return this.getCatalog();
  },

  saveAll(list) {
    if (!Array.isArray(list)) throw new TypeError('Property data must be an array');
    const previousCatalog = this.catalogCache || (() => {
      try {
        const parsed = JSON.parse(localStorage.getItem(this.catalogKey) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();

    list.forEach((property) => {
      if (!property || typeof property.id !== 'string' || !property.id.trim()) {
        throw new TypeError('Every property must have a valid ID');
      }
      localStorage.setItem(this.detailKey(property.id), JSON.stringify(property));
    });

    const catalog = list.map((property) => this.toCatalogEntry(property));
    this.writeCatalog(catalog);
    localStorage.setItem(this.seedVersionKey, '2');
    localStorage.removeItem(this.key);

    const retainedIds = new Set(catalog.map((property) => property.id));
    previousCatalog.forEach((property) => {
      if (!retainedIds.has(property.id)) localStorage.removeItem(this.detailKey(property.id));
    });
  },

  getById(id) {
    const entry = this.getCatalog().find((property) => property.id === id);
    if (!entry) return null;
    const raw = localStorage.getItem(this.detailKey(id));
    if (raw === null) throw new Error(`Detailed data is missing for property ${id}`);
    try {
      const property = JSON.parse(raw);
      if (!property || property.id !== id) throw new Error(`Detailed data is invalid for property ${id}`);
      return property;
    } catch (error) {
      console.error(`Unable to read detailed data for property ${id}:`, error);
      throw error;
    }
  },

  getAll() {
    return this.getCatalog().map((property) => this.getById(property.id));
  },

  saveProperty(property) {
    if (!property || typeof property.id !== 'string' || !property.id.trim()) {
      throw new TypeError('Property must have a valid ID');
    }
    const catalog = this.getCatalog();
    const index = catalog.findIndex((entry) => entry.id === property.id);
    if (index < 0) return null;
    localStorage.setItem(this.detailKey(property.id), JSON.stringify(property));
    const updatedCatalog = [...catalog];
    updatedCatalog[index] = this.toCatalogEntry(property);
    this.writeCatalog(updatedCatalog);
    return property;
  },

  add(item) {
    const now = new Date().toISOString();
    const property = { ...item, createdAt: item.createdAt || now, updatedAt: item.updatedAt || now };
    if (typeof property.id !== 'string' || !property.id.trim()) throw new TypeError('Property must have a valid ID');
    const catalog = this.getCatalog();
    if (catalog.some((entry) => entry.id === property.id)) throw new Error(`Property ${property.id} already exists`);
    localStorage.setItem(this.detailKey(property.id), JSON.stringify(property));
    this.writeCatalog([this.toCatalogEntry(property), ...catalog]);
    return property;
  },

  updatePrice(id, newPrice) {
    const property = this.getById(id);
    if (!property) return null;
    const price = Number(newPrice);
    const updated = { ...property, price, updatedAt: new Date().toISOString() };
    if (price < Number(property.price)) {
      Object.assign(updated, { previousPrice: Number(property.price), priceReducedAt: Date.now() });
    } else {
      delete updated.previousPrice;
      delete updated.priceReducedAt;
    }
    return this.saveProperty(updated);
  },

  remove(id) {
    const catalog = this.getCatalog();
    const filtered = catalog.filter((property) => property.id !== id);
    if (filtered.length === catalog.length) return filtered;
    localStorage.removeItem(this.detailKey(id));
    this.writeCatalog(filtered);
    return filtered;
  },

  reset() {
    this.saveAll(structuredClone(DEFAULT_PROPERTIES));
    return structuredClone(DEFAULT_PROPERTIES);
  },

  getFavorites() {
    try {
      return JSON.parse(localStorage.getItem(this.favKey) || '[]');
    } catch {
      return [];
    }
  },

  toggleFavorite(id) {
    const favs = new Set(this.getFavorites());
    if (favs.has(id)) favs.delete(id);
    else favs.add(id);
    const arr = Array.from(favs);
    localStorage.setItem(this.favKey, JSON.stringify(arr));
    return arr;
  },

  getBookings() {
    try {
      return JSON.parse(localStorage.getItem(this.bookingsKey) || '[]');
    } catch {
      return [];
    }
  },

  saveBookings(bookings) {
    localStorage.setItem(this.bookingsKey, JSON.stringify(bookings));
  }
};


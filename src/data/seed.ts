import { Category, Product, StoreSettings, ThemePalette } from '../types/store';

export const HERO_IMAGE = '/src/assets/images/hero_monochrome_fashion_1797811669750.jpg';
export const HERO_LOGO = '/assets/logo-sol-e-lua-sun-black.png';

export const OFFICIAL_STORE_ADDRESS = 'Av. Benjamin Constant, 260 - Centro, Frutal - MG, 38200-000';
export const OFFICIAL_STORE_CEP = '38200-000';
export const OFFICIAL_STORE_STREET = 'Av. Benjamin Constant';
export const OFFICIAL_STORE_NUMBER = '260';
export const OFFICIAL_STORE_NEIGHBORHOOD = 'Centro';
export const OFFICIAL_STORE_CITY_STATE = 'Frutal / MG';
export const OFFICIAL_STORE_MAPS_URL =
  'https://maps.google.com/maps/place//data=!4m2!3m1!1s0x94bcb11eb2bc1569:0x8fa9ec0a0eba9e1b?entry=s&sa=X&hl=pt';

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'galeria',
    label: 'Galeria (Off-White & Noir)',
    bg: '#faf9f7',
    surface: '#f2efea',
    surfaceElevated: '#ffffff',
    border: '#e5e0d8',
    borderStrong: '#b8afa2',
    fg: '#11100e',
    muted: '#615a52',
    accent: '#11100e',
    accentFg: '#faf9f7',
  },
  {
    id: 'noir',
    label: 'Noir (Preto e Branco)',
    bg: '#080808',
    surface: '#111111',
    surfaceElevated: '#181818',
    border: '#262626',
    borderStrong: '#404040',
    fg: '#f5f5f5',
    muted: '#9a9a9a',
    accent: '#ffffff',
    accentFg: '#080808',
  },
  {
    id: 'pinho_areia',
    label: 'Marrom Café & Areia',
    bg: '#f5f0e8',
    surface: '#ebe4d8',
    surfaceElevated: '#fcf9f4',
    border: '#d6cbb9',
    borderStrong: '#a99a83',
    fg: '#231b15',
    muted: '#66574b',
    accent: '#3e2e23',
    accentFg: '#f5f0e8',
  },
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_vestidos', name: 'Vestidos', slug: 'vestidos', order: 1, active: true, createdAt: 1 },
  { id: 'cat_blusas', name: 'Blusas', slug: 'blusas', order: 2, active: true, createdAt: 2 },
  { id: 'cat_camisas', name: 'Camisas', slug: 'camisas', order: 3, active: true, createdAt: 3 },
  { id: 'cat_croppeds', name: 'Croppeds', slug: 'croppeds', order: 4, active: true, createdAt: 4 },
  { id: 'cat_calcas', name: 'Calças', slug: 'calcas', order: 5, active: true, createdAt: 5 },
  { id: 'cat_shorts', name: 'Shorts', slug: 'shorts', order: 6, active: true, createdAt: 6 },
  { id: 'cat_saias', name: 'Saias', slug: 'saias', order: 7, active: true, createdAt: 7 },
  { id: 'cat_conjuntos', name: 'Conjuntos', slug: 'conjuntos', order: 8, active: true, createdAt: 8 },
  { id: 'cat_macacoes', name: 'Macacões', slug: 'macacoes', order: 9, active: true, createdAt: 9 },
  { id: 'cat_jaquetas_casacos', name: 'Jaquetas e casacos', slug: 'jaquetas-e-casacos', order: 10, active: true, createdAt: 10 },
  { id: 'cat_fitness', name: 'Moda fitness', slug: 'moda-fitness', order: 11, active: true, createdAt: 11 },
  { id: 'cat_praia', name: 'Moda praia', slug: 'moda-praia', order: 12, active: true, createdAt: 12 },
  { id: 'cat_lancamentos', name: 'Lançamentos', slug: 'lancamentos', order: 13, active: true, isSpecial: true, createdAt: 13 },
  { id: 'cat_promocoes', name: 'Promoções', slug: 'promocoes', order: 14, active: true, isSpecial: true, createdAt: 14 },
];

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'NOIR STUDIO',
  storeTagline: 'Moda feminina contemporânea e peças essenciais de arquitetura limpa.',
  whatsapp: '5534999999999',
  pixKey: 'contato@noirstudio.com.br',
  pixHolder: 'NOIR STUDIO',
  fixedShipping: 0,
  freeShippingThreshold: 0,
  coupons: [{ code: 'BEMVINDO', percent: 10 }],
  themeId: 'galeria',
  originName: 'NOIR STUDIO — Loja Física',
  originAddress: OFFICIAL_STORE_ADDRESS,
  originCep: OFFICIAL_STORE_CEP,
  originHours: 'Segunda a Sexta das 9h às 18h · Sábado das 9h às 13h',
  senderName: 'NOIR STUDIO',
  senderDocument: '',
  senderPhone: '',
  senderEmail: '',
  deliveryEnabled: true,
  pickupEnabled: true,
  correiosServices: [
    { code: '03298', label: 'PAC', enabled: true },
    { code: '03220', label: 'SEDEX', enabled: true },
  ],
  seedDismissed: false,
  inactivityMinutes: 20,
};

export const SEED_PRODUCTS: Product[] = [
  {
    id: 'prod_trench_01',
    sku: 'NS-001',
    name: 'Sobretudo Estruturado Monolith',
    category: 'Jaquetas e casacos',
    description:
      'Modelagem ampla com ombros definidos, lapela arquitetônica, cinto no mesmo tecido e fechamento oculto. Construído para sobreposição leve em clima urbano.',
    composition: '72% algodão técnico repelente à água, 28% poliamida fosca.',
    price: 689,
    promoPrice: 549,
    image: '/src/assets/images/product_coat_black_1797811669954.jpg',
    sizes: ['P', 'M', 'G', 'GG'],
    colors: [
      { name: 'Preto Fosco', hex: '#141414' },
      { name: 'Grafite', hex: '#3a3a3a' },
    ],
    stockBySize: { P: 3, M: 5, G: 4, GG: 2 },
    soldCount: 42,
    isNew: true,
    weightGrams: 750,
    heightCm: 8,
    widthCm: 28,
    lengthCm: 36,
    isExample: true,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 3,
  },
  {
    id: 'prod_tee_02',
    sku: 'NS-002',
    name: 'Blusa Boxy Heavyweight 280g',
    category: 'Blusas',
    description:
      'Malha encorpada de algodão penteado com gola canelada estruturada de 3 cm e corte quadrado de ombro deslocado. Caimento firme que não marca.',
    composition: '100% algodão brasileiro penteado, gramatura 280 g/m².',
    price: 189,
    promoPrice: null,
    image: '/src/assets/images/product_tee_white_1797811670318.jpg',
    sizes: ['PP', 'P', 'M', 'G', 'GG'],
    colors: [
      { name: 'Branco Puro', hex: '#f2f2f2' },
      { name: 'Preto Carbono', hex: '#121212' },
    ],
    stockBySize: { PP: 2, P: 6, M: 9, G: 7, GG: 0 },
    soldCount: 87,
    isNew: false,
    weightGrams: 280,
    heightCm: 3,
    widthCm: 22,
    lengthCm: 28,
    isExample: true,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 14,
  },
  {
    id: 'prod_trouser_03',
    sku: 'NS-003',
    name: 'Calça Alfaiataria Reta Pregas',
    category: 'Calças',
    description:
      'Corte reto amplo com prega frontal dupla, vinco marcado e cintura média. Tecido de toque seco que mantém a estrutura ao longo do dia sem amassar com facilidade.',
    composition: '65% viscose estruturada, 32% poliéster reciclado, 3% elastano.',
    price: 389,
    promoPrice: 329,
    image: '/src/assets/images/product_trouser_charcoal_1797811671053.jpg',
    sizes: ['P', 'M', 'G', 'GG'],
    colors: [
      { name: 'Preto', hex: '#111111' },
      { name: 'Chumbo', hex: '#464646' },
    ],
    stockBySize: { P: 4, M: 3, G: 5, GG: 2 },
    soldCount: 64,
    isNew: true,
    weightGrams: 480,
    heightCm: 5,
    widthCm: 26,
    lengthCm: 32,
    isExample: true,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 5,
  },
  {
    id: 'prod_tote_04',
    sku: 'NS-004',
    name: 'Conjunto Tote & Essential Axiom',
    category: 'Conjuntos',
    description:
      'Silhueta retangular rígida em acabamento fosco, laterais em nylon balístico resistente e fecho metálico escovado minimalista. Compartimento interno para notebook até 15".',
    composition: 'Painel frontal em poliuretano técnico fosco, laterais em nylon balístico e ferragens em aço escovado.',
    price: 459,
    promoPrice: null,
    image: '/src/assets/images/product_tote_noir_1797811671533.jpg',
    sizes: ['Único'],
    colors: [{ name: 'Preto Técnico', hex: '#161616' }],
    stockBySize: { Único: 6 },
    soldCount: 31,
    isNew: true,
    weightGrams: 620,
    heightCm: 12,
    widthCm: 32,
    lengthCm: 40,
    isExample: true,
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 2,
  },
];

export const SIZE_GUIDE_APPAREL = [
  { size: 'PP', chest: '82 – 86', waist: '62 – 66', hip: '88 – 92', length: '64' },
  { size: 'P', chest: '87 – 92', waist: '67 – 72', hip: '93 – 98', length: '66' },
  { size: 'M', chest: '93 – 98', waist: '73 – 78', hip: '99 – 104', length: '68' },
  { size: 'G', chest: '99 – 105', waist: '79 – 85', hip: '105 – 111', length: '70' },
  { size: 'GG', chest: '106 – 113', waist: '86 – 93', hip: '112 – 119', length: '72' },
];

export const SIZE_GUIDE_TROUSERS = [
  { size: 'P', waist: '66 – 70', hip: '92 – 96', inseam: '75', length: '102' },
  { size: 'M', waist: '71 – 76', hip: '97 – 102', inseam: '77', length: '105' },
  { size: 'G', waist: '77 – 83', hip: '103 – 109', inseam: '78', length: '107' },
  { size: 'GG', waist: '84 – 91', hip: '110 – 117', inseam: '79', length: '109' },
];

export const SIZE_GUIDE_ACCESSORIES = [
  { size: 'Único', width: '40 cm', height: '32 cm', depth: '13 cm', strap: '24 cm' },
];

export const AVAILABLE_SIZE_OPTIONS = ['PP', 'P', 'M', 'G', 'GG', '34', '36', '38', '40', '42', '44', 'Único'];

export interface CountryCodeEntry {
  code: string;
  label: string;
  short: string;
  nameId: string;
  nameEn: string;
}

export const GLOBAL_COUNTRY_CODES: readonly CountryCodeEntry[] = [
  { code: '+62', label: 'Indonesia (+62)', short: 'ID', nameId: 'Indonesia', nameEn: 'Indonesia' },
  { code: '+60', label: 'Malaysia (+60)', short: 'MY', nameId: 'Malaysia', nameEn: 'Malaysia' },
  { code: '+65', label: 'Singapura (+65)', short: 'SG', nameId: 'Singapura', nameEn: 'Singapore' },
  { code: '+61', label: 'Australia (+61)', short: 'AU', nameId: 'Australia', nameEn: 'Australia' },
  { code: '+1', label: 'Amerika Serikat / Kanada (+1)', short: 'US', nameId: 'Amerika Serikat / Kanada', nameEn: 'United States / Canada' },
  { code: '+44', label: 'Inggris (+44)', short: 'GB', nameId: 'Inggris', nameEn: 'United Kingdom' },
  { code: '+81', label: 'Jepang (+81)', short: 'JP', nameId: 'Jepang', nameEn: 'Japan' },
  { code: '+82', label: 'Korea Selatan (+82)', short: 'KR', nameId: 'Korea Selatan', nameEn: 'South Korea' },
  { code: '+852', label: 'Hong Kong (+852)', short: 'HK', nameId: 'Hong Kong', nameEn: 'Hong Kong' },
  { code: '+886', label: 'Taiwan (+886)', short: 'TW', nameId: 'Taiwan', nameEn: 'Taiwan' },
  { code: '+86', label: 'Tiongkok (+86)', short: 'CN', nameId: 'Tiongkok', nameEn: 'China' },
  { code: '+91', label: 'India (+91)', short: 'IN', nameId: 'India', nameEn: 'India' },
  { code: '+66', label: 'Thailand (+66)', short: 'TH', nameId: 'Thailand', nameEn: 'Thailand' },
  { code: '+63', label: 'Filipina (+63)', short: 'PH', nameId: 'Filipina', nameEn: 'Philippines' },
  { code: '+84', label: 'Vietnam (+84)', short: 'VN', nameId: 'Vietnam', nameEn: 'Vietnam' },
  { code: '+673', label: 'Brunei Darussalam (+673)', short: 'BN', nameId: 'Brunei Darussalam', nameEn: 'Brunei' },
  { code: '+855', label: 'Kamboja (+855)', short: 'KH', nameId: 'Kamboja', nameEn: 'Cambodia' },
  { code: '+856', label: 'Laos (+856)', short: 'LA', nameId: 'Laos', nameEn: 'Laos' },
  { code: '+95', label: 'Myanmar (+95)', short: 'MM', nameId: 'Myanmar', nameEn: 'Myanmar' },
  { code: '+670', label: 'Timor Leste (+670)', short: 'TL', nameId: 'Timor Leste', nameEn: 'Timor-Leste' },
  { code: '+966', label: 'Arab Saudi (+966)', short: 'SA', nameId: 'Arab Saudi', nameEn: 'Saudi Arabia' },
  { code: '+971', label: 'Uni Emirat Arab (+971)', short: 'AE', nameId: 'Uni Emirat Arab', nameEn: 'United Arab Emirates' },
  { code: '+974', label: 'Qatar (+974)', short: 'QA', nameId: 'Qatar', nameEn: 'Qatar' },
  { code: '+965', label: 'Kuwait (+965)', short: 'KW', nameId: 'Kuwait', nameEn: 'Kuwait' },
  { code: '+973', label: 'Bahrain (+973)', short: 'BH', nameId: 'Bahrain', nameEn: 'Bahrain' },
  { code: '+968', label: 'Oman (+968)', short: 'OM', nameId: 'Oman', nameEn: 'Oman' },
  { code: '+962', label: 'Yordania (+962)', short: 'JO', nameId: 'Yordania', nameEn: 'Jordan' },
  { code: '+90', label: 'Turki (+90)', short: 'TR', nameId: 'Turki', nameEn: 'Turkey' },
  { code: '+49', label: 'Jerman (+49)', short: 'DE', nameId: 'Jerman', nameEn: 'Germany' },
  { code: '+33', label: 'Prancis (+33)', short: 'FR', nameId: 'Prancis', nameEn: 'France' },
  { code: '+31', label: 'Belanda (+31)', short: 'NL', nameId: 'Belanda', nameEn: 'Netherlands' },
  { code: '+39', label: 'Italia (+39)', short: 'IT', nameId: 'Italia', nameEn: 'Italy' },
  { code: '+34', label: 'Spanyol (+34)', short: 'ES', nameId: 'Spanyol', nameEn: 'Spain' },
  { code: '+351', label: 'Portugal (+351)', short: 'PT', nameId: 'Portugal', nameEn: 'Portugal' },
  { code: '+41', label: 'Swiss (+41)', short: 'CH', nameId: 'Swiss', nameEn: 'Switzerland' },
  { code: '+43', label: 'Austria (+43)', short: 'AT', nameId: 'Austria', nameEn: 'Austria' },
  { code: '+32', label: 'Belgia (+32)', short: 'BE', nameId: 'Belgia', nameEn: 'Belgium' },
  { code: '+46', label: 'Swedia (+46)', short: 'SE', nameId: 'Swedia', nameEn: 'Sweden' },
  { code: '+47', label: 'Norwegia (+47)', short: 'NO', nameId: 'Norwegia', nameEn: 'Norway' },
  { code: '+45', label: 'Denmark (+45)', short: 'DK', nameId: 'Denmark', nameEn: 'Denmark' },
  { code: '+358', label: 'Finlandia (+358)', short: 'FI', nameId: 'Finlandia', nameEn: 'Finland' },
  { code: '+353', label: 'Irlandia (+353)', short: 'IE', nameId: 'Irlandia', nameEn: 'Ireland' },
  { code: '+48', label: 'Polandia (+48)', short: 'PL', nameId: 'Polandia', nameEn: 'Poland' },
  { code: '+420', label: 'Ceko (+420)', short: 'CZ', nameId: 'Ceko', nameEn: 'Czechia' },
  { code: '+36', label: 'Hungaria (+36)', short: 'HU', nameId: 'Hungaria', nameEn: 'Hungary' },
  { code: '+30', label: 'Yunani (+30)', short: 'GR', nameId: 'Yunani', nameEn: 'Greece' },
  { code: '+40', label: 'Rumania (+40)', short: 'RO', nameId: 'Rumania', nameEn: 'Romania' },
  { code: '+380', label: 'Ukraina (+380)', short: 'UA', nameId: 'Ukraina', nameEn: 'Ukraine' },
  { code: '+7', label: 'Rusia / Kazakhstan (+7)', short: 'RU', nameId: 'Rusia / Kazakhstan', nameEn: 'Russia / Kazakhstan' },
  { code: '+64', label: 'Selandia Baru (+64)', short: 'NZ', nameId: 'Selandia Baru', nameEn: 'New Zealand' },
  { code: '+675', label: 'Papua Nugini (+675)', short: 'PG', nameId: 'Papua Nugini', nameEn: 'Papua New Guinea' },
  { code: '+679', label: 'Fiji (+679)', short: 'FJ', nameId: 'Fiji', nameEn: 'Fiji' },
  { code: '+880', label: 'Bangladesh (+880)', short: 'BD', nameId: 'Bangladesh', nameEn: 'Bangladesh' },
  { code: '+92', label: 'Pakistan (+92)', short: 'PK', nameId: 'Pakistan', nameEn: 'Pakistan' },
  { code: '+94', label: 'Sri Lanka (+94)', short: 'LK', nameId: 'Sri Lanka', nameEn: 'Sri Lanka' },
  { code: '+977', label: 'Nepal (+977)', short: 'NP', nameId: 'Nepal', nameEn: 'Nepal' },
  { code: '+960', label: 'Maladewa (+960)', short: 'MV', nameId: 'Maladewa', nameEn: 'Maldives' },
  { code: '+975', label: 'Bhutan (+975)', short: 'BT', nameId: 'Bhutan', nameEn: 'Bhutan' },
  { code: '+93', label: 'Afganistan (+93)', short: 'AF', nameId: 'Afganistan', nameEn: 'Afghanistan' },
  { code: '+98', label: 'Iran (+98)', short: 'IR', nameId: 'Iran', nameEn: 'Iran' },
  { code: '+964', label: 'Irak (+964)', short: 'IQ', nameId: 'Irak', nameEn: 'Iraq' },
  { code: '+961', label: 'Lebanon (+961)', short: 'LB', nameId: 'Lebanon', nameEn: 'Lebanon' },
  { code: '+972', label: 'Israel (+972)', short: 'IL', nameId: 'Israel', nameEn: 'Israel' },
  { code: '+970', label: 'Palestina (+970)', short: 'PS', nameId: 'Palestina', nameEn: 'Palestine' },
  { code: '+967', label: 'Yaman (+967)', short: 'YE', nameId: 'Yaman', nameEn: 'Yemen' },
  { code: '+20', label: 'Mesir (+20)', short: 'EG', nameId: 'Mesir', nameEn: 'Egypt' },
  { code: '+212', label: 'Maroko (+212)', short: 'MA', nameId: 'Maroko', nameEn: 'Morocco' },
  { code: '+213', label: 'Aljazair (+213)', short: 'DZ', nameId: 'Aljazair', nameEn: 'Algeria' },
  { code: '+216', label: 'Tunisia (+216)', short: 'TN', nameId: 'Tunisia', nameEn: 'Tunisia' },
  { code: '+234', label: 'Nigeria (+234)', short: 'NG', nameId: 'Nigeria', nameEn: 'Nigeria' },
  { code: '+254', label: 'Kenya (+254)', short: 'KE', nameId: 'Kenya', nameEn: 'Kenya' },
  { code: '+27', label: 'Afrika Selatan (+27)', short: 'ZA', nameId: 'Afrika Selatan', nameEn: 'South Africa' },
  { code: '+233', label: 'Ghana (+233)', short: 'GH', nameId: 'Ghana', nameEn: 'Ghana' },
  { code: '+251', label: 'Etiopia (+251)', short: 'ET', nameId: 'Etiopia', nameEn: 'Ethiopia' },
  { code: '+255', label: 'Tanzania (+255)', short: 'TZ', nameId: 'Tanzania', nameEn: 'Tanzania' },
  { code: '+256', label: 'Uganda (+256)', short: 'UG', nameId: 'Uganda', nameEn: 'Uganda' },
  { code: '+52', label: 'Meksiko (+52)', short: 'MX', nameId: 'Meksiko', nameEn: 'Mexico' },
  { code: '+55', label: 'Brasil (+55)', short: 'BR', nameId: 'Brasil', nameEn: 'Brazil' },
  { code: '+54', label: 'Argentina (+54)', short: 'AR', nameId: 'Argentina', nameEn: 'Argentina' },
  { code: '+56', label: 'Chili (+56)', short: 'CL', nameId: 'Chili', nameEn: 'Chile' },
  { code: '+57', label: 'Kolombia (+57)', short: 'CO', nameId: 'Kolombia', nameEn: 'Colombia' },
  { code: '+51', label: 'Peru (+51)', short: 'PE', nameId: 'Peru', nameEn: 'Peru' },
  { code: '+58', label: 'Venezuela (+58)', short: 'VE', nameId: 'Venezuela', nameEn: 'Venezuela' },
  { code: '+593', label: 'Ekuador (+593)', short: 'EC', nameId: 'Ekuador', nameEn: 'Ecuador' },
  { code: '+591', label: 'Bolivia (+591)', short: 'BO', nameId: 'Bolivia', nameEn: 'Bolivia' },
  { code: '+595', label: 'Paraguay (+595)', short: 'PY', nameId: 'Paraguay', nameEn: 'Paraguay' },
  { code: '+598', label: 'Uruguay (+598)', short: 'UY', nameId: 'Uruguay', nameEn: 'Uruguay' },
  { code: '+506', label: 'Kosta Rika (+506)', short: 'CR', nameId: 'Kosta Rika', nameEn: 'Costa Rica' },
  { code: '+507', label: 'Panama (+507)', short: 'PA', nameId: 'Panama', nameEn: 'Panama' },
  { code: '+853', label: 'Makau (+853)', short: 'MO', nameId: 'Makau', nameEn: 'Macau' },
  { code: '+976', label: 'Mongolia (+976)', short: 'MN', nameId: 'Mongolia', nameEn: 'Mongolia' },
  { code: '+998', label: 'Uzbekistan (+998)', short: 'UZ', nameId: 'Uzbekistan', nameEn: 'Uzbekistan' },
  { code: '+996', label: 'Kirgizstan (+996)', short: 'KG', nameId: 'Kirgizstan', nameEn: 'Kyrgyzstan' },
  { code: '+994', label: 'Azerbaijan (+994)', short: 'AZ', nameId: 'Azerbaijan', nameEn: 'Azerbaijan' },
  { code: '+995', label: 'Georgia (+995)', short: 'GE', nameId: 'Georgia', nameEn: 'Georgia' },
  { code: '+374', label: 'Armenia (+374)', short: 'AM', nameId: 'Armenia', nameEn: 'Armenia' },
  { code: '+375', label: 'Belarus (+375)', short: 'BY', nameId: 'Belarus', nameEn: 'Belarus' },
  { code: '+370', label: 'Lituania (+370)', short: 'LT', nameId: 'Lituania', nameEn: 'Lithuania' },
  { code: '+371', label: 'Latvia (+371)', short: 'LV', nameId: 'Latvia', nameEn: 'Latvia' },
  { code: '+372', label: 'Estonia (+372)', short: 'EE', nameId: 'Estonia', nameEn: 'Estonia' },
  { code: '+385', label: 'Kroasia (+385)', short: 'HR', nameId: 'Kroasia', nameEn: 'Croatia' },
  { code: '+381', label: 'Serbia (+381)', short: 'RS', nameId: 'Serbia', nameEn: 'Serbia' },
  { code: '+386', label: 'Slovenia (+386)', short: 'SI', nameId: 'Slovenia', nameEn: 'Slovenia' },
  { code: '+421', label: 'Slowakia (+421)', short: 'SK', nameId: 'Slowakia', nameEn: 'Slovakia' },
  { code: '+359', label: 'Bulgaria (+359)', short: 'BG', nameId: 'Bulgaria', nameEn: 'Bulgaria' },
  { code: '+354', label: 'Islandia (+354)', short: 'IS', nameId: 'Islandia', nameEn: 'Iceland' },
  { code: '+352', label: 'Luksemburg (+352)', short: 'LU', nameId: 'Luksemburg', nameEn: 'Luxembourg' },
  { code: '+356', label: 'Malta (+356)', short: 'MT', nameId: 'Malta', nameEn: 'Malta' },
  { code: '+357', label: 'Siprus (+357)', short: 'CY', nameId: 'Siprus', nameEn: 'Cyprus' },
  { code: '+677', label: 'Kepulauan Solomon (+677)', short: 'SB', nameId: 'Kepulauan Solomon', nameEn: 'Solomon Islands' },
  { code: '+678', label: 'Vanuatu (+678)', short: 'VU', nameId: 'Vanuatu', nameEn: 'Vanuatu' },
  { code: '+685', label: 'Samoa (+685)', short: 'WS', nameId: 'Samoa', nameEn: 'Samoa' },
  { code: '+676', label: 'Tonga (+676)', short: 'TO', nameId: 'Tonga', nameEn: 'Tonga' },
  { code: '+680', label: 'Palau (+680)', short: 'PW', nameId: 'Palau', nameEn: 'Palau' },
  { code: '+1876', label: 'Jamaika (+1876)', short: 'JM', nameId: 'Jamaika', nameEn: 'Jamaica' },
  { code: '+1868', label: 'Trinidad & Tobago (+1868)', short: 'TT', nameId: 'Trinidad & Tobago', nameEn: 'Trinidad & Tobago' },
  { code: '+1242', label: 'Bahama (+1242)', short: 'BS', nameId: 'Bahama', nameEn: 'Bahamas' },
  { code: '+1246', label: 'Barbados (+1246)', short: 'BB', nameId: 'Barbados', nameEn: 'Barbados' },
  { code: '+1787', label: 'Puerto Riko (+1787)', short: 'PR', nameId: 'Puerto Riko', nameEn: 'Puerto Rico' },
];

export const SORTED_GLOBAL_COUNTRY_CODES: readonly CountryCodeEntry[] = [
  ...GLOBAL_COUNTRY_CODES,
].sort((a, b) => b.code.length - a.code.length);

export function findCountryByDialCode(
  dialCode?: string | null
): CountryCodeEntry | undefined {
  if (!dialCode) return undefined;
  const normalized = dialCode.trim().startsWith('+')
    ? dialCode.trim()
    : `+${dialCode.trim()}`;
  return GLOBAL_COUNTRY_CODES.find((item) => item.code === normalized);
}

export function getCountryDisplayName(
  dialCode?: string | null,
  lang: 'id' | 'en' = 'id'
): string | undefined {
  const entry = findCountryByDialCode(dialCode);
  if (!entry) return undefined;
  return lang === 'en' ? entry.nameEn : entry.nameId;
}

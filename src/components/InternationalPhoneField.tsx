import { Check, ChevronDown, Globe, Phone, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { findCountryByDialCode, GLOBAL_COUNTRY_CODES } from '../data/countryCodes';
import { useLanguage } from '../i18n/LanguageContext';
import { normalizePhoneNumber } from '../utils/phoneUtils';
import { normalizeCountryDialCode } from '../utils/validation';

interface InternationalPhoneFieldProps {
  id: string;
  label: string;
  countryCode: string;
  phoneInput: string;
  disabled?: boolean;
  required?: boolean;
  onChangeCountryCode: (nextCode: string) => void;
  onChangePhoneInput: (nextInput: string) => void;
}

export function InternationalPhoneField({
  id,
  label,
  countryCode,
  phoneInput,
  disabled = false,
  required = true,
  onChangeCountryCode,
  onChangePhoneInput,
}: InternationalPhoneFieldProps) {
  const { isEnglish, t } = useLanguage();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState('');

  const selectedCountry = useMemo(
    () => findCountryByDialCode(countryCode),
    [countryCode]
  );

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return GLOBAL_COUNTRY_CODES;
    return GLOBAL_COUNTRY_CODES.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.nameId.toLowerCase().includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.short.toLowerCase().includes(q)
    );
  }, [search]);

  const applyCustomCode = () => {
    const digits = customInput.replace(/[^\d]/g, '').slice(0, 4);
    if (!digits) return;
    onChangeCountryCode(normalizeCountryDialCode(digits));
    setCustomMode(false);
    setCustomInput('');
    setPickerOpen(false);
    setSearch('');
  };

  const formattedPreview = phoneInput.trim()
    ? normalizePhoneNumber(phoneInput, countryCode) || phoneInput.trim()
    : '';

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-sm font-medium text-[#0A2540]">
        {label}
      </label>
      <div className="mt-1.5 flex gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setPickerOpen((prev) => !prev)}
          aria-expanded={pickerOpen}
          className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl border border-sky-200 bg-[#F4FAFF] px-3 text-sm font-semibold text-[#0A2540] transition-colors hover:bg-sky-50 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:opacity-60"
        >
          <span className="sr-only">
            {isEnglish ? 'Select phone country code: ' : 'Pilih kode negara telepon: '}
          </span>
          <span>{selectedCountry?.short ?? 'INTL'}</span>
          <span className="text-[#0369A1]">{countryCode}</span>
          <ChevronDown className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
        </button>
        <div className="relative min-w-0 flex-1">
          <Phone
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#52667A]"
            aria-hidden="true"
          />
          <input
            id={id}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required={required}
            placeholder={countryCode === '+62' ? '0812 3456 7890' : '812 3456 7890'}
            value={phoneInput}
            onChange={(e) => onChangePhoneInput(e.target.value)}
            disabled={disabled}
            className="min-h-[46px] w-full rounded-2xl border border-sky-200 bg-white pr-3.5 pl-10 text-sm text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none focus:ring-2 focus:ring-[#00B4F0]/20 disabled:bg-slate-50"
          />
        </div>
      </div>

      {formattedPreview && (
        <p className="mt-1 text-[11px] text-[#475569]">
          {isEnglish ? 'International E.164 format:' : 'Format standar E.164:'}{' '}
          <span className="font-semibold text-[#0369A1]">{formattedPreview}</span>
        </p>
      )}

      {pickerOpen && (
        <div className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-xl">
          <div className="border-b border-sky-100 bg-[#F4FAFF] p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#52667A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.auth.searchCountryPlaceholder}
                className="min-h-[36px] w-full rounded-xl border border-sky-200 bg-white pr-3 pl-8 text-xs text-[#0A2540] placeholder:text-slate-600 focus:border-[#00B4F0] focus:outline-none"
              />
            </div>
          </div>

          <ul className="custom-scrollbar max-h-48 divide-y divide-slate-100 overflow-y-auto">
            {filteredCountries.length === 0 ? (
              <li className="px-3.5 py-3 text-center text-xs text-[#52667A]">
                {t.auth.noCountryFound}
              </li>
            ) : (
              filteredCountries.map((item) => (
                <li key={`${item.short}-${item.code}`}>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeCountryCode(item.code);
                      setPickerOpen(false);
                      setSearch('');
                      setCustomMode(false);
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-sky-50 ${
                      item.code === countryCode
                        ? 'bg-[#E0F2FE] font-bold text-[#0A2540]'
                        : 'text-[#0A2540]'
                    }`}
                  >
                    <span>
                      {isEnglish ? item.nameEn : item.nameId}{' '}
                      <span className="font-semibold text-[#0369A1]">({item.code})</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#52667A]">
                      {item.short}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>

          <div className="border-t border-sky-100 bg-[#F4FAFF] p-2">
            {!customMode ? (
              <button
                type="button"
                onClick={() => {
                  setCustomMode(true);
                  setCustomInput(countryCode);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-[#0369A1] transition-colors hover:bg-sky-50"
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.auth.customCountryCodeBtn}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="tel"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      applyCustomCode();
                    }
                  }}
                  placeholder={t.auth.customCountryCodePlaceholder}
                  maxLength={6}
                  className="min-h-[34px] flex-1 rounded-xl border border-sky-200 bg-white px-2.5 text-xs font-semibold text-[#0A2540] focus:border-[#00B4F0] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={applyCustomCode}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#0099E5] px-3 text-xs font-semibold text-white hover:bg-[#0284C7]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.common.save}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

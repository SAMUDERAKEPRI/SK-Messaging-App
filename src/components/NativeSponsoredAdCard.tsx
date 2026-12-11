import { Megaphone, Sparkles } from 'lucide-react';
import {
  ADMOB_NATIVE_UNIT_ID,
  ADMOB_NATIVE_UNIT_NAME,
} from '../config/admobConfig';

interface NativeSponsoredAdCardProps {
  onOpenAboutSponsor?: () => void;
}

export function NativeSponsoredAdCard({
  onOpenAboutSponsor,
}: NativeSponsoredAdCardProps) {
  return (
    <aside
      data-admob-unit-id={ADMOB_NATIVE_UNIT_ID}
      data-admob-unit-name={ADMOB_NATIVE_UNIT_NAME}
      aria-label="Iklan bersponsor SMessaging"
      className="mx-3 my-2.5 overflow-hidden rounded-2xl border border-sky-200/80 bg-gradient-to-br from-[#F4FAFF] via-white to-[#ECFEFF]/70 p-3.5 shadow-2xs transition-colors hover:border-sky-300"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0077B6] to-[#005F99] text-white shadow-xs">
          <Megaphone className="h-5 w-5" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#0369A1]">
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Iklan · Sponsored</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-600">
              Promosi Mitra
            </span>
          </div>

          <p className="mt-1.5 truncate text-xs font-bold text-[#0A2540]">
            Promosi Resmi Mitra SMessaging
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#475569]">
            Slot sponsor resmi untuk menjaga layanan pesan dan panggilan SMessaging tetap gratis bagi seluruh pengguna.
          </p>

          {onOpenAboutSponsor && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="truncate text-[10px] font-medium text-slate-600">
                Mitra Terverifikasi
              </span>
              <button
                type="button"
                onClick={onOpenAboutSponsor}
                className="shrink-0 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0369A1] transition-colors hover:bg-sky-50"
              >
                Info Sponsor
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

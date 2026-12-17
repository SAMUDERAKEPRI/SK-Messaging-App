import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { getInitials } from '../utils/validation';

interface AvatarProps {
  name: string;
  colorClass: string;
  photoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  isOnline?: boolean;
  showPresence?: boolean;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
};

export function Avatar({
  name,
  colorClass,
  photoUrl,
  size = 'md',
  isOnline = false,
  showPresence = false,
}: AvatarProps) {
  const { isEnglish } = useLanguage();
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const initials = getInitials(name);
  const showPhoto = Boolean(photoUrl && !imgError);
  const onlineLabel = isEnglish ? 'Online' : 'Sedang online';

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center">
      {showPhoto ? (
        <img
          src={photoUrl}
          alt=""
          aria-hidden="true"
          onError={() => setImgError(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover select-none border border-slate-200`}
        />
      ) : (
        <div
          aria-hidden="true"
          className={`${SIZE_CLASSES[size]} ${colorClass} flex items-center justify-center rounded-full font-semibold tracking-tight select-none`}
        >
          {initials}
        </div>
      )}
      {showPresence && isOnline && (
        <span
          title={onlineLabel}
          aria-label={onlineLabel}
          className="absolute right-0 bottom-0 block h-3 w-3 rounded-full border-2 border-white bg-emerald-600"
        />
      )}
    </div>
  );
}

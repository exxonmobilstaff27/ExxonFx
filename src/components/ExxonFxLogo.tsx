import React, { useEffect, useState } from 'react';
import defaultLogoMark from '../assets/images/exxonfx_logo_mark_1798584547601.jpg';
import { useSupportSettings } from '../lib/supportSettings';

interface ExxonFxLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export const EXXONFX_LOGO_SRC = defaultLogoMark;

export const ExxonFxLogo: React.FC<ExxonFxLogoProps> = ({
  size = 'md',
  showWordmark = true,
  className = '',
}) => {
  const settings = useSupportSettings();
  const [imgError, setImgError] = useState(false);

  const logoSrc = settings.logoDataUrl || defaultLogoMark;

  useEffect(() => {
    setImgError(false);
  }, [logoSrc]);

  const dims =
    size === 'sm'
      ? 'w-7 h-7 rounded-md'
      : size === 'lg'
      ? 'w-11 h-11 rounded-xl'
      : 'w-9 h-9 rounded-lg';

  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  const brokerName = settings.brokerName || 'ExxonFx';
  const monogram = brokerName.charAt(0).toUpperCase() || 'E';
  const isDefaultExxonFx = brokerName.toLowerCase() === 'exxonfx';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {imgError ? (
        <span
          className={`${dims} bg-[#090B0E] border border-amber-500/40 flex items-center justify-center font-display font-bold text-amber-400 shrink-0`}
        >
          {monogram}
        </span>
      ) : (
        <img
          src={logoSrc}
          alt={`${brokerName} logo`}
          onError={() => setImgError(true)}
          className={`${dims} object-cover border border-amber-500/30 shrink-0 bg-[#090B0E]`}
        />
      )}
      {showWordmark && (
        <span
          className={`font-display ${textSize} font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-none`}
        >
          {isDefaultExxonFx ? (
            <>
              Exxon<span className="text-amber-500">Fx</span>
            </>
          ) : (
            brokerName
          )}
        </span>
      )}
    </span>
  );
};

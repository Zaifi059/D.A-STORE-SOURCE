import { useEffect, useMemo, useState } from 'react';
import { Shirt } from 'lucide-react';
import { normalizeProductImageUrl } from '../lib/storage';

export default function ProductImage({ src, alt = '', className = '', loading = 'lazy', width, height, decoding, onError, onClick }) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = useMemo(() => normalizeProductImageUrl(src), [src]);

  useEffect(() => setFailed(false), [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        onClick={onClick}
        className={`flex items-center justify-center bg-[#171510] ${className}`}
      >
        <Shirt aria-hidden="true" className="h-10 w-10 text-[#C9A227]/25" />
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      width={width}
      height={height}
      decoding={decoding}
      onError={() => {
        setFailed(true);
        onError?.(src);
      }}
      onClick={onClick}
      className={className}
    />
  );
}

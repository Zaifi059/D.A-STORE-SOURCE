import { useEffect, useState } from 'react';
import { Shirt } from 'lucide-react';

export default function ProductImage({ src, alt = '', className = '', loading = 'lazy', width, height, decoding, onError, onClick }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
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
      src={src}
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

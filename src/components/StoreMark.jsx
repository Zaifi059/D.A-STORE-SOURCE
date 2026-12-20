export default function StoreMark({ className = '', alt = '' }) {
  return (
    <img src="/da-store-logo.png" width="192" height="288" alt={alt}
      className={`block w-auto shrink-0 rounded-sm object-contain ${className}`} />
  );
}

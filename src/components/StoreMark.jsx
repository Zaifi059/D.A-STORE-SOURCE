export default function StoreMark({ className = '', alt = '' }) {
  return (
    <img src="/da-store-logo.png?v=transparent" width="1024" height="1536" alt={alt}
      className={`block w-auto shrink-0 bg-transparent object-contain ${className}`} />
  );
}

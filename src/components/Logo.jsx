import { Link } from 'react-router-dom';
import StoreMark from './StoreMark';

export default function Logo({ className = 'text-2xl' }) {
  return (
    <Link to="/" className={`inline-flex shrink-0 items-center gap-2 font-display font-bold text-white ${className}`} aria-label="D.A Store home">
      <StoreMark className="h-10 sm:h-12" />
      <span>D.A STORE</span>
    </Link>
  );
}

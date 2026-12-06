import { Link } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';
import { useSound } from '../hooks/useSound';

export default function NotFoundPage() {
  const { playClick } = useSound();

  return (
    <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-5">
      <div className="font-display font-extrabold text-7xl text-transparent bg-clip-text bg-brand-gradient">
        404
      </div>
      <h1 className="font-display font-bold text-2xl text-white">Stage not found</h1>
      <p className="text-sm text-slate-400">
        The page or event you are looking for does not exist or has moved.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link to="/" onClick={playClick} className="btn-primary">
          <Home className="w-4 h-4" />
          Go Home
        </Link>
        <Link to="/explore" onClick={playClick} className="btn-secondary">
          <Compass className="w-4 h-4" />
          Explore Events
        </Link>
      </div>
    </div>
  );
}

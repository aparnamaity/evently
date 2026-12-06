import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useSound } from '../hooks/useSound';

export default function Footer() {
  const { playClick } = useSound();

  return (
    <footer className="border-t border-white/10 bg-surface-950/90 mt-16 pb-24 md:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="w-8 h-8 rounded-xl bg-brand-gradient flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </span>
            <span className="font-display font-extrabold text-lg text-white">
              Event<span className="text-brand-magenta">ly</span>
            </span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Curated concerts, indie festivals, comedy nights, and creative workshops across India.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-bold text-white mb-3">Discover</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li>
              <Link to="/explore" onClick={playClick} className="hover:text-white">
                All Events
              </Link>
            </li>
            <li>
              <Link to="/explore?city=Mumbai" onClick={playClick} className="hover:text-white">
                Mumbai Events
              </Link>
            </li>
            <li>
              <Link to="/explore?city=Bengaluru" onClick={playClick} className="hover:text-white">
                Bengaluru Events
              </Link>
            </li>
            <li>
              <Link to="/explore?city=Kolkata" onClick={playClick} className="hover:text-white">
                Kolkata Events
              </Link>
            </li>
            <li>
              <Link to="/explore?city=Delhi" onClick={playClick} className="hover:text-white">
                Delhi Events
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold text-white mb-3">Your Pass</h4>
          <ul className="space-y-2 text-sm text-slate-400">
            <li>
              <Link to="/tickets" onClick={playClick} className="hover:text-white">
                My Tickets &amp; QR
              </Link>
            </li>
            <li>
              <Link to="/login" onClick={playClick} className="hover:text-white">
                Sign In
              </Link>
            </li>
            <li>
              <Link to="/signup" onClick={playClick} className="hover:text-white">
                Create Account
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-bold text-white mb-3">Host With Us</h4>
          <p className="text-sm text-slate-400 mb-3">
            Launch ticketing, QR check-in, and real-time attendee analytics in minutes.
          </p>
          <Link to="/organizer" onClick={playClick} className="btn-secondary text-xs !min-h-[40px]">
            Open Organizer Studio
          </Link>
        </div>
      </div>

      <div className="border-t border-white/5 py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Evently India. Built for live experiences.
      </div>
    </footer>
  );
}

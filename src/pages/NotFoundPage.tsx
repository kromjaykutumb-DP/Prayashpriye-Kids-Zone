import { Link } from 'react-router-dom';
import { Baby, ArrowLeft, ShoppingBag } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-20 text-center animate-fade-in">
      <div className="w-20 h-20 mx-auto rounded-3xl bg-teal-50 flex items-center justify-center mb-6">
        <Baby size={38} className="text-teal-600" />
      </div>
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink-900 mb-3">
        Page Not Found
      </h1>
      <p className="text-ink-600 mb-8 max-w-md mx-auto">
        Oops! The page you&rsquo;re looking for doesn&rsquo;t exist or may have moved.
      </p>
      <div className="flex flex-wrap gap-3 justify-center">
        <Link to="/" className="btn-outline">
          <ArrowLeft size={18} /> Back Home
        </Link>
        <Link to="/shop" className="btn-primary">
          <ShoppingBag size={18} /> Browse Shop
        </Link>
      </div>
    </div>
  );
}

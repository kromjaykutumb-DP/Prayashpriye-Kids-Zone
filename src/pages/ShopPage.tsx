import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X, Search, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ageRangeOverlaps, formatPrice } from '@/lib/constants';
import type { ProductWithCategory, Category } from '@/types';
import ProductCard from '@/components/ProductCard';

type SortOption = 'newest' | 'price-low' | 'price-high' | 'best-sellers';
type CollectionFilter = '' | 'new' | 'best-sellers' | 'sale';

const AGE_GROUPS = [
  { value: '0-2', label: 'Baby (0-2 Years)' },
  { value: '2-6', label: 'Kids (2-6 Years)' },
  { value: '7-14', label: 'Juniors (7-14 Years)' },
];

type FilterPanelProps = {
  search: string;
  onSearchChange: (val: string) => void;
  categories: Category[];
  selectedCategory: string;
  selectedGender: string;
  selectedAge: string;
  selectedCollection: CollectionFilter;
  maxPrice: string;
  sliderMax: number;
  activeFilterCount: number;
  onUpdateParam: (key: string, value: string) => void;
  onClearFilters: () => void;
};

function FilterPanel({
  search,
  onSearchChange,
  categories,
  selectedCategory,
  selectedGender,
  selectedAge,
  selectedCollection,
  maxPrice,
  sliderMax,
  activeFilterCount,
  onUpdateParam,
  onClearFilters,
}: FilterPanelProps) {
  const numericMaxPrice = maxPrice ? Math.min(parseInt(maxPrice, 10) || sliderMax, sliderMax) : sliderMax;
  const fillPercent = sliderMax > 0 ? (numericMaxPrice / sliderMax) * 100 : 100;

  return (
    <div className="space-y-6">
      {/* Search */}
      <div>
        <label className="block text-sm font-semibold text-ink-900 mb-2">Search</label>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-600/40" />
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="input-field pl-9 py-2 text-sm"
          />
        </div>
      </div>

      {/* Collections */}
      <div>
        <h3 className="text-sm font-semibold text-ink-900 mb-2">Collection</h3>
        <div className="space-y-1.5">
          {[
            { value: 'new', label: 'New Arrivals' },
            { value: 'best-sellers', label: 'Best Sellers' },
            { value: 'sale', label: 'On Sale' },
          ].map((col) => (
            <button
              key={col.value}
              type="button"
              onClick={() => onUpdateParam('filter', selectedCollection === col.value ? '' : col.value)}
              className={`block w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedCollection === col.value ? 'bg-teal-50 text-teal-700 font-medium' : 'text-ink-700 hover:bg-cream-100'}`}
            >
              {col.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category */}
      <div>
        <h3 className="text-sm font-semibold text-ink-900 mb-2">Category</h3>
        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => onUpdateParam('category', '')}
            className={`block w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${!selectedCategory ? 'bg-teal-50 text-teal-700 font-medium' : 'text-ink-700 hover:bg-cream-100'}`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onUpdateParam('category', cat.slug)}
              className={`block w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedCategory === cat.slug ? 'bg-teal-50 text-teal-700 font-medium' : 'text-ink-700 hover:bg-cream-100'}`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Gender */}
      <div>
        <h3 className="text-sm font-semibold text-ink-900 mb-2">Gender</h3>
        <div className="space-y-1.5">
          {['Boy', 'Girl', 'Unisex'].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onUpdateParam('gender', selectedGender === g ? '' : g)}
              className={`block w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedGender === g ? 'bg-teal-50 text-teal-700 font-medium' : 'text-ink-700 hover:bg-cream-100'}`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Age Group */}
      <div>
        <h3 className="text-sm font-semibold text-ink-900 mb-2">Age Group</h3>
        <div className="space-y-1.5">
          {AGE_GROUPS.map((a) => (
            <button
              key={a.value}
              type="button"
              onClick={() => onUpdateParam('age', selectedAge === a.value ? '' : a.value)}
              className={`block w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedAge === a.value ? 'bg-teal-50 text-teal-700 font-medium' : 'text-ink-700 hover:bg-cream-100'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-ink-900">Price Range</h3>
          <span className="text-sm font-semibold text-teal-700">
            {maxPrice ? `Up to ${formatPrice(numericMaxPrice)}` : 'Any Price'}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs text-ink-600 mb-2">
          <span>₹0</span>
          <span className="ml-auto">{formatPrice(sliderMax)}</span>
        </div>
        <input
          type="range"
          min={0}
          max={sliderMax}
          step={100}
          value={numericMaxPrice}
          onChange={(e) => onUpdateParam('maxPrice', Number(e.target.value) >= sliderMax ? '' : e.target.value)}
          className="w-full h-2 rounded-full appearance-none cursor-pointer bg-cream-200 accent-teal-600"
          style={{
            background: `linear-gradient(to right, #0d9488 0%, #0d9488 ${fillPercent}%, #faf0d6 ${fillPercent}%, #faf0d6 100%)`,
          }}
        />
        {maxPrice && (
          <div className="flex justify-between mt-2">
            <button
              type="button"
              onClick={() => onUpdateParam('maxPrice', '')}
              className="text-xs text-teal-600 hover:text-teal-700 font-medium"
            >
              Reset price
            </button>
          </div>
        )}
      </div>

      {activeFilterCount > 0 && (
        <button type="button" onClick={onClearFilters} className="w-full btn-outline text-sm py-2">
          Clear All Filters ({activeFilterCount})
        </button>
      )}
    </div>
  );
}

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<ProductWithCategory[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState('');

  const selectedCategory = searchParams.get('category') ?? '';
  const selectedGender = searchParams.get('gender') ?? '';
  const selectedAge = searchParams.get('age') ?? '';
  const selectedCollection = (searchParams.get('filter') ?? '') as CollectionFilter;
  const sort = (searchParams.get('sort') ?? 'newest') as SortOption;
  const maxPrice = searchParams.get('maxPrice') ?? '';

  useEffect(() => {
    (async () => {
      try {
        const [{ data: prods, error: prodErr }, { data: cats, error: catErr }] = await Promise.all([
          supabase
            .from('products')
            .select('*, category:categories(*)')
            .order('created_at', { ascending: false }),
          supabase.from('categories').select('*').order('display_order', { ascending: true }),
        ]);
        if (prodErr || catErr) {
          setFetchError('Failed to load products. Please refresh the page.');
        }
        setProducts((prods ?? []) as unknown as ProductWithCategory[]);
        setCategories(cats ?? []);
      } catch {
        setFetchError('Failed to load products. Please refresh the page.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const sliderMax = useMemo(() => {
    if (products.length === 0) return 5000;
    const highest = Math.max(...products.map((p) => p.discount_price ?? p.price));
    return Math.max(2000, Math.ceil(highest / 500) * 500);
  }, [products]);

  const filtered = useMemo(() => {
    let result = [...products];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description ?? '').toLowerCase().includes(q) ||
          (p.category?.name ?? '').toLowerCase().includes(q)
      );
    }
    if (selectedCollection === 'new') {
      result = result.filter((p) => p.new_arrival);
    } else if (selectedCollection === 'best-sellers') {
      result = result.filter((p) => p.best_seller);
    } else if (selectedCollection === 'sale') {
      result = result.filter((p) => p.discount_price !== null && p.discount_price < p.price);
    }
    if (selectedCategory) {
      result = result.filter((p) => p.category?.slug === selectedCategory);
    }
    if (selectedGender) {
      result = result.filter((p) => p.gender === selectedGender || p.gender === 'Unisex');
    }
    if (selectedAge) {
      const [min, max] = selectedAge.split('-').map(Number);
      result = result.filter((p) => ageRangeOverlaps(p.age_range, min, max));
    }
    if (maxPrice) {
      const max = parseFloat(maxPrice);
      if (Number.isFinite(max)) {
        result = result.filter((p) => (p.discount_price ?? p.price) <= max);
      }
    }

    switch (sort) {
      case 'price-low':
        result.sort((a, b) => (a.discount_price ?? a.price) - (b.discount_price ?? b.price));
        break;
      case 'price-high':
        result.sort((a, b) => (b.discount_price ?? b.price) - (a.discount_price ?? a.price));
        break;
      case 'best-sellers':
        result.sort((a, b) => Number(b.best_seller) - Number(a.best_seller));
        break;
      default:
        result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }

    return result;
  }, [products, search, selectedCollection, selectedCategory, selectedGender, selectedAge, maxPrice, sort]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams());
    setSearch('');
  };

  const activeFilterCount = [
    search.trim(),
    selectedCollection,
    selectedCategory,
    selectedGender,
    selectedAge,
    maxPrice,
  ].filter(Boolean).length;

  const filterPanelProps: FilterPanelProps = {
    search,
    onSearchChange: setSearch,
    categories,
    selectedCategory,
    selectedGender,
    selectedAge,
    selectedCollection,
    maxPrice,
    sliderMax,
    activeFilterCount,
    onUpdateParam: updateParam,
    onClearFilters: clearFilters,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 animate-fade-in">
      {/* Header */}
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink-900">
          Shop Kids&rsquo; Clothing
        </h1>
        <p className="text-ink-600 mt-1">Browse our full collection with free delivery in Darjeeling</p>
      </div>

      {fetchError && (
        <div className="mb-6 p-4 rounded-2xl bg-error-50 text-error-700 text-sm flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      <div className="flex gap-6">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block w-64 shrink-0">
          <div className="sticky top-28">
            <FilterPanel {...filterPanelProps} />
          </div>
        </aside>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          {/* Sort & filter toggle */}
          <div className="flex items-center justify-between gap-4 mb-4">
            <button
              type="button"
              onClick={() => setShowFilters(true)}
              className="lg:hidden inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white ring-1 ring-cream-200 text-sm font-medium text-ink-700"
            >
              <SlidersHorizontal size={16} /> Filters
              {activeFilterCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-teal-600 text-white text-xs flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-sm text-ink-600 hidden sm:inline">Sort by:</span>
              <select
                value={sort}
                onChange={(e) => updateParam('sort', e.target.value)}
                className="rounded-full border-2 border-cream-200 bg-white px-4 py-2 text-sm font-medium text-ink-800 focus:outline-none focus:border-teal-500"
              >
                <option value="newest">Newest</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="best-sellers">Best Sellers</option>
              </select>
            </div>
          </div>

          <p className="text-sm text-ink-600 mb-4">{filtered.length} product{filtered.length !== 1 ? 's' : ''} found</p>

          {/* Products grid */}
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="card p-4 animate-pulse">
                  <div className="aspect-square bg-cream-200 rounded-xl mb-3" />
                  <div className="h-4 bg-cream-200 rounded mb-2" />
                  <div className="h-4 bg-cream-200 rounded w-2/3" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-ink-600 text-lg">No products match your filters.</p>
              <button type="button" onClick={clearFilters} className="btn-outline mt-4">Clear Filters</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile filter drawer */}
      {showFilters && (
        <div className="lg:hidden fixed inset-0 z-50 animate-fade-in">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowFilters(false)} />
          <div className="absolute right-0 top-0 bottom-0 w-80 max-w-[85vw] bg-cream-50 shadow-2xl overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-lg font-bold">Filters</h2>
              <button type="button" onClick={() => setShowFilters(false)} className="p-2 rounded-full hover:bg-cream-200" aria-label="Close filters">
                <X size={20} />
              </button>
            </div>
            <FilterPanel {...filterPanelProps} />
            <button type="button" onClick={() => setShowFilters(false)} className="btn-primary w-full mt-6">
              Show {filtered.length} Results
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

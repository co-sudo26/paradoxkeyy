import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  Plus,
  Lock,
  Sparkles,
  ShieldCheck,
  KeyRound,
  Fingerprint,
  FileJson,
  Clock,
  LayoutDashboard,
  FolderKey,
  AlertTriangle,
  ArrowRight,
  Menu,
  X,
  CheckCircle2,
} from 'lucide-react';
import { VaultItemPayload } from '../crypto/types';
import { evaluatePasswordStrength } from '../utils/passwordGenerator';
import { CredentialCard } from '../components/CredentialCard';
import { CredentialModal } from '../components/CredentialModal';
import { PasswordGeneratorModal } from '../components/PasswordGeneratorModal';
import { SyncBadge } from '../components/SyncBadge';
import { BiometricsModal } from '../components/BiometricsModal';
import { BackupModal } from '../components/BackupModal';
import { AuthenticatorView } from './AuthenticatorView';
import { User } from 'firebase/auth';
import { getAllCategories, addCustomCategory } from '../utils/categories';

interface VaultViewProps {
  items: VaultItemPayload[];
  userId?: string;
  currentUser?: User | null;
  masterKey?: CryptoKey | null;
  onOpenCloudAccount?: () => void;
  onOpenSyncProviders?: () => void;
  onReloadItems?: () => Promise<void>;
  onSaveItem: (item: VaultItemPayload) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onLockVault: () => void;
}

type ActiveTab = 'dashboard' | 'credentials' | 'authenticator';

export const VaultView: React.FC<VaultViewProps> = ({
  items,
  userId,
  masterKey,
  onOpenCloudAccount,
  onOpenSyncProviders,
  onReloadItems,
  onSaveItem,
  onDeleteItem,
  onLockVault,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryVersion, setCategoryVersion] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [isCredentialModalOpen, setIsCredentialModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VaultItemPayload | null>(null);
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [isBiometricsOpen, setIsBiometricsOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveTab('credentials');
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const categories = useMemo(
    () => getAllCategories(items),
    [items, categoryVersion]
  );

  const totpItems = useMemo(
    () => items.filter((i) => Boolean(i.totpSecret) || i.category === '2FA / Authenticator'),
    [items]
  );

  const securityStats = useMemo(() => {
    const withPasswords = items.filter((i) => i.password && i.password.length > 0);
    if (withPasswords.length === 0) {
      return { score: 100, strongCount: 0, weakCount: 0 };
    }
    let totalScore = 0;
    let strongCount = 0;
    let weakCount = 0;
    for (const item of withPasswords) {
      const s = evaluatePasswordStrength(item.password);
      totalScore += s.score;
      if (s.score >= 70) strongCount++;
      else weakCount++;
    }
    return {
      score: Math.round(totalScore / withPasswords.length),
      strongCount,
      weakCount,
    };
  }, [items]);

  const recentItems = useMemo(() => {
    return [...items]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 5);
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return items.filter((item) => {
      const matchesCategory =
        selectedCategory === 'All' || item.category === selectedCategory;

      if (!matchesCategory) return false;
      if (!query) return true;

      return (
        item.title.toLowerCase().includes(query) ||
        item.username.toLowerCase().includes(query) ||
        (item.url && item.url.toLowerCase().includes(query)) ||
        (item.category || '').toLowerCase().includes(query)
      );
    });
  }, [items, searchQuery, selectedCategory]);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setIsCredentialModalOpen(true);
  };

  const handleOpenEdit = (item: VaultItemPayload) => {
    setEditingItem(item);
    setIsCredentialModalOpen(true);
  };

  const navItems: Array<{
    id: ActiveTab | 'generator' | 'sync' | 'biometrics';
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'credentials', label: 'All Credentials', icon: <FolderKey className="w-4 h-4" />, badge: items.length },
    { id: 'authenticator', label: '2FA Authenticator', icon: <Clock className="w-4 h-4" />, badge: totpItems.length },
    { id: 'generator', label: 'Password Generator', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'sync', label: 'Backup & Sync', icon: <FileJson className="w-4 h-4" /> },
    { id: 'biometrics', label: 'Biometrics', icon: <Fingerprint className="w-4 h-4" /> },
  ];

  const handleNavClick = (id: string) => {
    setIsMobileMenuOpen(false);
    if (id === 'dashboard' || id === 'credentials' || id === 'authenticator') {
      setActiveTab(id);
    } else if (id === 'generator') {
      setIsGeneratorOpen(true);
    } else if (id === 'sync') {
      setIsBackupOpen(true);
    } else if (id === 'biometrics') {
      setIsBiometricsOpen(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#060807] text-zinc-100 flex relative overflow-hidden">
      {/* Subtle Ambient Emerald Wave Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 right-0 w-[620px] h-[420px] bg-emerald-500/10 rounded-full blur-[130px]" />
        <div className="absolute bottom-0 left-1/4 w-[420px] h-[300px] bg-emerald-600/5 rounded-full blur-[120px]" />
      </div>

      {/* Left Sidebar (Desktop) */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 glass-panel border-r border-white/10 z-20 p-4 justify-between">
        <div className="space-y-6">
          {/* Brand */}
          <div className="px-2 pt-1">
            <img
              src="/logo.png"
              alt="ParadoxKey"
              className="w-full h-14 object-contain rounded-xl"
            />
          </div>

          {/* Nav Links */}
          <nav className="space-y-1">
            {navItems.map((nav) => {
              const isActive = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  onClick={() => handleNavClick(nav.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-emerald-500/25 to-emerald-500/5 text-emerald-300 border border-emerald-500/30 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={isActive ? 'text-emerald-400' : 'text-zinc-500'}>{nav.icon}</span>
                    <span>{nav.label}</span>
                  </span>
                  {typeof nav.badge === 'number' && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full ${
                        isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {nav.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Status & Lock */}
        <div className="space-y-2.5 pt-4 border-t border-white/10">
          <div className="px-3 py-2.5 rounded-xl bg-zinc-900/80 border border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-medium text-emerald-300">Vault Unlocked</span>
            </div>
            <button
              onClick={onLockVault}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 transition-colors cursor-pointer"
              title="Lock Vault"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] glass-panel border-r border-white/10 p-4 flex flex-col justify-between z-10">
            <div className="space-y-6">
              <div className="flex items-center justify-between px-1">
                <span className="font-display text-lg font-extrabold text-white">
                  Paradox<span className="text-emerald-400">Key</span>
                </span>
                <button onClick={() => setIsMobileMenuOpen(false)} className="p-1 text-zinc-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((nav) => {
                  const isActive = activeTab === nav.id;
                  return (
                    <button
                      key={nav.id}
                      onClick={() => handleNavClick(nav.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                        isActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'text-zinc-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {nav.icon}
                        <span>{nav.label}</span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              onClick={onLockVault}
              className="w-full py-2.5 px-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock Vault</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 z-10">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 glass-panel border-b border-white/10 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-zinc-900 border border-white/10 text-zinc-300"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'credentials') setActiveTab('credentials');
                }}
                placeholder="Search your credentials..."
                className="w-full bg-zinc-900/90 border border-white/10 focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/50 rounded-xl pl-10 pr-14 py-2 text-xs text-white placeholder-zinc-500 outline-none transition-all"
              />
              <span className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-white/5">
                Ctrl + K
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <SyncBadge
              userId={userId}
              onClick={() => {
                if (onOpenSyncProviders) onOpenSyncProviders();
                else if (onOpenCloudAccount) onOpenCloudAccount();
              }}
            />

            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Entry</span>
            </button>
          </div>
        </header>

        {/* View Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {activeTab === 'dashboard' && (
            <>
              {/* Hero Welcome */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    Welcome back!
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                    Your zero-knowledge digital life, secured in one place.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full self-start">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  AES-256-GCM Active
                </span>
              </div>

              {/* 4 Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white">{items.length}</div>
                    <div className="text-[11px] text-zinc-400">Total Credentials</div>
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white">{securityStats.score}%</div>
                    <div className="text-[11px] text-zinc-400">Security Score</div>
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white">{securityStats.weakCount}</div>
                    <div className="text-[11px] text-zinc-400">Needs Review</div>
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-4 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white">{totpItems.length}</div>
                    <div className="text-[11px] text-zinc-400">2FA Protected</div>
                  </div>
                </div>
              </div>

              {/* Middle Section: Recent Items + Security Overview */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 glass-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Recent Items</h3>
                    <button
                      onClick={() => setActiveTab('credentials')}
                      className="text-xs text-emerald-400 hover:text-emerald-300 font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>View All</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {recentItems.length > 0 ? (
                    <div className="divide-y divide-white/5">
                      {recentItems.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => handleOpenEdit(item)}
                          className="py-2.5 flex items-center justify-between hover:bg-white/5 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-zinc-800 border border-white/10 flex items-center justify-center text-xs font-bold text-emerald-400 shrink-0">
                              {item.title.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                              <div className="text-[11px] text-zinc-500 truncate">{item.username || 'No username'}</div>
                            </div>
                          </div>
                          <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 shrink-0">
                            {item.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-zinc-500">
                      No credentials yet. Click <strong>Add Credential</strong> below to get started.
                    </div>
                  )}
                </div>

                {/* Security Overview */}
                <div className="glass-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <h3 className="text-sm font-bold text-white">Security Overview</h3>
                  <div className="flex flex-col items-center justify-center py-2">
                    <div className="w-24 h-24 rounded-full border-4 border-emerald-500/80 flex flex-col items-center justify-center bg-emerald-500/5 shadow-lg shadow-emerald-500/10">
                      <span className="text-xl font-bold text-white">{securityStats.score}%</span>
                      <span className="text-[10px] text-emerald-400 font-semibold">
                        {securityStats.score >= 70 ? 'Excellent' : 'Fair'}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-zinc-300">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        Strong Passwords
                      </span>
                      <span className="font-semibold text-white">{securityStats.strongCount}</span>
                    </div>
                    <div className="flex items-center justify-between text-zinc-300">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        2FA Enabled
                      </span>
                      <span className="font-semibold text-white">{totpItems.length > 0 ? 'Yes' : '0'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Quick Actions</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <button
                    onClick={handleOpenAdd}
                    className="p-3.5 rounded-xl bg-zinc-900/90 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 flex flex-col items-center gap-2 text-xs font-semibold text-zinc-200 transition-all cursor-pointer"
                  >
                    <Plus className="w-5 h-5 text-emerald-400" />
                    <span>Add Credential</span>
                  </button>
                  <button
                    onClick={() => setIsGeneratorOpen(true)}
                    className="p-3.5 rounded-xl bg-zinc-900/90 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 flex flex-col items-center gap-2 text-xs font-semibold text-zinc-200 transition-all cursor-pointer"
                  >
                    <Sparkles className="w-5 h-5 text-emerald-400" />
                    <span>Generate Password</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('authenticator')}
                    className="p-3.5 rounded-xl bg-zinc-900/90 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 flex flex-col items-center gap-2 text-xs font-semibold text-zinc-200 transition-all cursor-pointer"
                  >
                    <Clock className="w-5 h-5 text-emerald-400" />
                    <span>2FA Authenticator</span>
                  </button>
                  <button
                    onClick={() => setIsBackupOpen(true)}
                    className="p-3.5 rounded-xl bg-zinc-900/90 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-500/30 flex flex-col items-center gap-2 text-xs font-semibold text-zinc-200 transition-all cursor-pointer"
                  >
                    <FileJson className="w-5 h-5 text-emerald-400" />
                    <span>Backup Vault</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === 'credentials' && (
            <>
              {/* Category Filter Pills + Add Category */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
                {['All', ...categories].map((cat) => {
                  const isSelected = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`text-xs px-3.5 py-1.5 rounded-xl whitespace-nowrap font-medium transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500 text-zinc-950 font-bold shadow-sm shadow-emerald-500/20'
                          : 'bg-zinc-900/80 text-zinc-400 hover:text-zinc-200 border border-white/10 hover:border-white/20'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}

                {isAddingCategory ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const added = addCustomCategory(newCategoryName);
                      if (added) {
                        setCategoryVersion((v) => v + 1);
                        setSelectedCategory(added);
                      }
                      setNewCategoryName('');
                      setIsAddingCategory(false);
                    }}
                    className="flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Category name..."
                      autoFocus
                      onBlur={() => {
                        if (!newCategoryName.trim()) setIsAddingCategory(false);
                      }}
                      className="w-28 bg-zinc-950 border border-emerald-500/60 rounded-xl px-2.5 py-1 text-xs text-white placeholder-zinc-500 outline-none"
                    />
                    <button
                      type="submit"
                      className="text-xs px-2.5 py-1 rounded-xl bg-emerald-500 text-zinc-950 font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsAddingCategory(true)}
                    className="text-xs px-3 py-1.5 rounded-xl whitespace-nowrap font-medium bg-zinc-900/70 text-emerald-400 hover:text-emerald-300 border border-dashed border-zinc-700 hover:border-emerald-500/50 transition-all cursor-pointer"
                    title="Add custom category"
                  >
                    + Category
                  </button>
                )}
              </div>

              {/* Credentials Grid */}
              {filteredItems.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredItems.map((item) => (
                    <CredentialCard
                      key={item.id}
                      item={item}
                      onClick={() => handleOpenEdit(item)}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center flex flex-col items-center glass-card rounded-2xl">
                  <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-500 mb-3">
                    <KeyRound className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-semibold text-zinc-200">
                    {searchQuery || selectedCategory !== 'All'
                      ? 'No matching credentials found'
                      : 'Your ParadoxKey vault is empty'}
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                    {searchQuery || selectedCategory !== 'All'
                      ? 'Try refining your search keyword or selecting a different category.'
                      : 'Add your first login, 2FA authenticator, or secure note.'}
                  </p>
                  {!searchQuery && selectedCategory === 'All' && (
                    <button
                      onClick={handleOpenAdd}
                      className="mt-4 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add First Credential</span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'authenticator' && (
            <AuthenticatorView
              items={items}
              onAddTotp={() => {
                setEditingItem({
                  id: '',
                  title: '',
                  username: '',
                  password: '',
                  category: '2FA / Authenticator',
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                });
                setIsCredentialModalOpen(true);
              }}
              onEditItem={(item) => handleOpenEdit(item)}
              onDeleteItem={onDeleteItem}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <CredentialModal
        isOpen={isCredentialModalOpen}
        item={editingItem}
        onClose={() => setIsCredentialModalOpen(false)}
        onSave={onSaveItem}
        onDelete={onDeleteItem}
      />

      <PasswordGeneratorModal
        isOpen={isGeneratorOpen}
        onClose={() => setIsGeneratorOpen(false)}
      />

      <BiometricsModal
        isOpen={isBiometricsOpen}
        onClose={() => setIsBiometricsOpen(false)}
      />

      <BackupModal
        isOpen={isBackupOpen}
        masterKey={masterKey}
        onClose={() => setIsBackupOpen(false)}
        onRestored={async () => {
          if (onReloadItems) {
            await onReloadItems();
          }
        }}
      />
    </div>
  );
};

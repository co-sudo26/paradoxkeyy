import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getCanary,
  saveCanary,
  getAllVaultItems,
  saveVaultItem,
  deleteVaultItem,
  clearVaultDatabase,
} from './storage';
import { CanaryData, VaultItemPayload } from './crypto/types';
import { keyRing, inactivityMonitor } from './security';
import {
  initializeAuthSession,
  subscribeToAuthState,
  getFirebaseAuth,
} from './services/firebase';
import {
  syncService,
  pushCanaryToCloud,
  fetchCanaryFromCloud,
  pushAllLocalRecordsToCloud,
  purgeCloudVault,
} from './services/syncService';
import { syncManager } from './services/sync/syncManager';
import { UnlockScreen } from './components/UnlockScreen';
import { VaultView } from './views/VaultView';
import { CloudAccountModal } from './components/CloudAccountModal';
import { SyncProviderModal } from './components/SyncProviderModal';
import { User } from 'firebase/auth';

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [canaryData, setCanaryData] = useState<CanaryData | null>(null);
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null);
  const [items, setItems] = useState<VaultItemPayload[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userId, setUserId] = useState<string>('local_offline_user');
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [isSyncProviderModalOpen, setIsSyncProviderModalOpen] = useState(false);

  // Keep a ref to the latest masterKey so async auth callbacks can access it
  const masterKeyRef = useRef<CryptoKey | null>(null);
  masterKeyRef.current = masterKey;

  // 1. Load decrypted items when masterKey is available
  const loadVaultItems = useCallback(async (key: CryptoKey) => {
    try {
      const decryptedItems = await getAllVaultItems(key);
      setItems(decryptedItems);
    } catch (err) {
      console.error('[App] Failed to decrypt vault items:', err);
    }
  }, []);

  // 2. Lock Vault & scrub encryption key from memory (Security Invariant 4)
  const handleLockVault = useCallback(() => {
    syncService.stopRealTimeSync();
    inactivityMonitor.stop();
    keyRing.scrub();
    setMasterKey(null);
    setItems([]);
  }, []);

  // 3. Check local IndexedDB vault state & sync with cloud session
  const checkVaultState = useCallback(async () => {
    try {
      const user = await initializeAuthSession();
      setCurrentUser(user);

      let localCanary = await getCanary();

      if (user?.uid) {
        setUserId(user.uid);

        // Check if cloud has authoritative canary for this user account
        const cloudCanary = await fetchCanaryFromCloud(user.uid);

        if (cloudCanary) {
          // Cloud has a canary: adopt it as the master salt
          if (!localCanary || localCanary.salt !== cloudCanary.salt) {
            console.info('[App] Adopting cloud canary for account:', user.email);
            // If local salt was different from cloud salt, clear incompatible stale items
            if (localCanary && localCanary.salt !== cloudCanary.salt) {
              await clearVaultDatabase();
            }
            await saveCanary(cloudCanary);
            localCanary = cloudCanary;
            if (masterKeyRef.current) {
              handleLockVault();
            }
          }
        } else if (localCanary) {
          // Cloud doesn't have a canary yet: this device initializes cloud vault
          await pushCanaryToCloud(user.uid, localCanary);
          await pushAllLocalRecordsToCloud(user.uid);
        }
      }

      // Initialize pluggable sync manager (Google Drive / Firebase / Offline)
      await syncManager.initialize(user?.uid);
      const providerCanary = await syncManager.fetchCanary(user?.uid);
      if (providerCanary && (!localCanary || localCanary.salt !== providerCanary.salt)) {
        await saveCanary(providerCanary);
        localCanary = providerCanary;
      }

      setCanaryData(localCanary);
    } catch (err) {
      console.warn('[App] Failed to initialize session/vault status:', err);
    } finally {
      setIsReady(true);
    }
  }, [handleLockVault]);

  useEffect(() => {
    checkVaultState();

    // Listen to Firebase auth state transitions (sign in, sign out)
    const unsub = subscribeToAuthState(async (user) => {
      setCurrentUser(user);
      if (user?.uid) {
        setUserId(user.uid);

        // Synchronize canary & items with cloud account
        const cloudCanary = await fetchCanaryFromCloud(user.uid);
        const localCanary = await getCanary();

        if (cloudCanary) {
          if (!localCanary || localCanary.salt !== cloudCanary.salt) {
            console.info('[App] Cloud canary mismatch detected, adopting cloud salt.');
            if (localCanary && localCanary.salt !== cloudCanary.salt) {
              await clearVaultDatabase();
            }
            await saveCanary(cloudCanary);
            setCanaryData(cloudCanary);
            if (masterKeyRef.current) {
              handleLockVault();
            }
          }
        } else if (localCanary) {
          await pushCanaryToCloud(user.uid, localCanary);
          await pushAllLocalRecordsToCloud(user.uid);
        }

        // If currently unlocked, ensure real-time listener is attached to user's collection
        if (masterKeyRef.current) {
          const key = masterKeyRef.current;
          syncService.startRealTimeSync(user.uid, () => loadVaultItems(key));
          await syncService.flushQueue(user.uid);
          await pushAllLocalRecordsToCloud(user.uid);
          await loadVaultItems(key);
        }
      } else {
        setUserId('local_offline_user');
      }
    });

    // Listen to remote updates across all active providers (e.g. Google Drive / Firebase)
    const unsubRemote = syncManager.onRemoteUpdate(async () => {
      if (masterKeyRef.current) {
        await loadVaultItems(masterKeyRef.current);
      }
    });

    return () => {
      unsub();
      unsubRemote();
    };
  }, [checkVaultState, handleLockVault, loadVaultItems]);

  const handleUnlocked = async (key: CryptoKey, explicitUserId?: string) => {
    const auth = getFirebaseAuth();
    const activeUserId = explicitUserId || auth.currentUser?.uid || userId;

    if (auth.currentUser?.uid) {
      setUserId(auth.currentUser.uid);
      setCurrentUser(auth.currentUser);
    }

    keyRing.setKey(key);
    setMasterKey(key);

    inactivityMonitor.start({
      timeoutMs: 10 * 60 * 1000, // 10 minutes auto-lock
      lockOnMinimize: true,       // lock when app is minimized or hidden
      onLock: handleLockVault,
    });

    await loadVaultItems(key);

    if (activeUserId && activeUserId !== 'local_offline_user') {
      // Ensure cloud has the canary for this user if not present
      const canary = await getCanary();
      if (canary) {
        const cloudCanary = await fetchCanaryFromCloud(activeUserId);
        if (!cloudCanary) {
          await pushCanaryToCloud(activeUserId, canary);
        }
      }

      // Attach real-time cloud sync listener and flush pending offline queue
      syncService.startRealTimeSync(activeUserId, () => loadVaultItems(key));
      await syncService.flushQueue(activeUserId);
      await pushAllLocalRecordsToCloud(activeUserId);
      await loadVaultItems(key);
    }
  };

  const handleInitialized = async (key: CryptoKey) => {
    const auth = getFirebaseAuth();
    const activeUserId = auth.currentUser?.uid || userId;

    const freshCanary = await getCanary();
    if (freshCanary) {
      if (activeUserId && activeUserId !== 'local_offline_user') {
        try {
          await purgeCloudVault(activeUserId);
          await pushCanaryToCloud(activeUserId, freshCanary);
        } catch (e) {
          console.warn('[App] Failed to push new canary to cloud on init:', e);
        }
      }
      try {
        await syncManager.pushCanary(freshCanary, activeUserId);
      } catch (e) {
        console.warn('[App] Failed to push canary to syncManager:', e);
      }
      setCanaryData(freshCanary);
    }

    keyRing.setKey(key);
    masterKeyRef.current = key;
    setMasterKey(key);
    setItems([]);

    inactivityMonitor.start({
      timeoutMs: 10 * 60 * 1000,
      lockOnMinimize: true,
      onLock: handleLockVault,
    });

    if (activeUserId && activeUserId !== 'local_offline_user') {
      try {
        syncService.startRealTimeSync(activeUserId, () => loadVaultItems(key));
        await syncService.flushQueue(activeUserId);
      } catch (e) {
        console.warn('[App] Realtime sync error on init:', e);
      }
    }
  };

  // 4. Save Credential
  const handleSaveItem = async (item: VaultItemPayload) => {
    if (!masterKey) return;
    const auth = getFirebaseAuth();
    const activeUserId = auth.currentUser?.uid || userId;

    const savedRecord = await saveVaultItem(item, masterKey, true);
    await loadVaultItems(masterKey);

    // Push mutation to active sync provider (Google Drive / Firebase)
    await syncManager.pushRecord(savedRecord, activeUserId);
    if (activeUserId && activeUserId !== 'local_offline_user') {
      await syncService.flushQueue(activeUserId);
    }
  };

  // 5. Delete Credential
  const handleDeleteItem = async (id: string) => {
    if (!masterKey) return;
    const auth = getFirebaseAuth();
    const activeUserId = auth.currentUser?.uid || userId;

    await deleteVaultItem(id, true);
    await loadVaultItems(masterKey);

    // Push deletion to active sync provider
    await syncManager.deleteRecord(id, activeUserId);
    if (activeUserId && activeUserId !== 'local_offline_user') {
      await syncService.flushQueue(activeUserId);
    }
  };

  // 6. Troubleshooting Actions
  const handleForceSync = async () => {
    const auth = getFirebaseAuth();
    const uid = auth.currentUser?.uid || userId;
    if (!uid || uid === 'local_offline_user') return;

    if (masterKey) {
      syncService.startRealTimeSync(uid, () => loadVaultItems(masterKey));
    }
    await syncService.flushQueue(uid);
    if (masterKey) {
      await loadVaultItems(masterKey);
    }
  };

  const handleReuploadMaster = async () => {
    const auth = getFirebaseAuth();
    const uid = auth.currentUser?.uid || userId;
    if (!uid || uid === 'local_offline_user') return;

    const canary = await getCanary();
    if (canary) {
      await pushCanaryToCloud(uid, canary);
      await syncManager.pushCanary(canary, uid);
    }
    await pushAllLocalRecordsToCloud(uid);
    if (masterKey) {
      await loadVaultItems(masterKey);
    }
  };

  const handleResetAndResync = async () => {
    const auth = getFirebaseAuth();
    const uid = auth.currentUser?.uid || userId;

    await clearVaultDatabase();
    handleLockVault();

    if (uid && uid !== 'local_offline_user') {
      const cloudCanary = await fetchCanaryFromCloud(uid);
      if (cloudCanary) {
        await saveCanary(cloudCanary);
        setCanaryData(cloudCanary);
      }
    }
    await checkVaultState();
  };

  if (!isReady) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <>
      {!masterKey ? (
        <UnlockScreen
          isInitialized={!!canaryData}
          canaryData={canaryData}
          currentUser={currentUser}
          onOpenCloudAccount={() => {
            if (currentUser && !currentUser.isAnonymous) {
              setIsCloudModalOpen(true);
            } else {
              setIsSyncProviderModalOpen(true);
            }
          }}
          onResetVault={async () => {
            await clearVaultDatabase();
            setCanaryData(null);
          }}
          onUnlocked={handleUnlocked}
          onInitialized={handleInitialized}
        />
      ) : (
        <VaultView
          items={items}
          userId={userId}
          currentUser={currentUser}
          masterKey={masterKey}
          onOpenCloudAccount={() => setIsCloudModalOpen(true)}
          onOpenSyncProviders={() => setIsSyncProviderModalOpen(true)}
          onReloadItems={() => loadVaultItems(masterKey)}
          onSaveItem={handleSaveItem}
          onDeleteItem={handleDeleteItem}
          onLockVault={handleLockVault}
        />
      )}

      {/* Cloud Account & Cross-Device Sync Modal */}
      <CloudAccountModal
        isOpen={isCloudModalOpen}
        currentUser={currentUser}
        onClose={() => setIsCloudModalOpen(false)}
        onAccountChanged={checkVaultState}
        onForceSync={handleForceSync}
        onReuploadMaster={handleReuploadMaster}
        onResetAndResync={handleResetAndResync}
        onOpenSyncProviders={() => {
          setIsCloudModalOpen(false);
          setIsSyncProviderModalOpen(true);
        }}
      />

      {/* Pluggable Cloud Sync Provider Modal (Google Drive, Firebase BYODB, Offline) */}
      <SyncProviderModal
        isOpen={isSyncProviderModalOpen}
        onClose={() => setIsSyncProviderModalOpen(false)}
        onOpenCloudAccount={() => {
          setIsSyncProviderModalOpen(false);
          setIsCloudModalOpen(true);
        }}
        onProviderChanged={async () => {
          await checkVaultState();
          if (masterKey) {
            await loadVaultItems(masterKey);
          }
        }}
      />
    </>
  );
}

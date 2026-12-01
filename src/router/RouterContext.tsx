import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { normalizePathname } from '../utils/seo';

export type AppRoute =
  | '/'
  | '/request-demo'
  | '/access'
  | '/user/login'
  | '/user/register'
  | '/user/dashboard'
  | '/university/login'
  | '/university/register'
  | '/university/dashboard'
  | '/superadmin/login'
  | '/superadmin/dashboard'
  | '/privacy'
  | '/terms'
  | '/cookies'
  | '/refunds'
  | '/accessibility';

interface RouterContextType {
  currentPath: string;
  navigate: (path: string) => void;
}

const RouterContext = createContext<RouterContextType | undefined>(undefined);

export const RouterProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return normalizePathname(window.location.pathname);
    }
    return '/';
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const normalized = normalizePathname(window.location.pathname);
      if (window.location.pathname !== normalized && !window.location.search && !window.location.hash) {
        window.history.replaceState(null, '', normalized);
      }
    }

    const handlePopState = () => {
      setCurrentPath(normalizePathname(window.location.pathname));
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (path: string) => {
    if (typeof window !== 'undefined') {
      const hashIndex = path.indexOf('#');
      const rawPath = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
      const hashFragment = hashIndex >= 0 ? path.slice(hashIndex) : '';
      const cleanPath = normalizePathname(rawPath);
      const nextUrl = `${cleanPath}${hashFragment}`;

      if (window.location.pathname !== cleanPath || window.location.hash !== hashFragment) {
        window.history.pushState(null, '', nextUrl);
        setCurrentPath(cleanPath);
        if (hashFragment) {
          const targetId = hashFragment.slice(1);
          window.requestAnimationFrame(() => {
            document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
          });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    }
  };

  return (
    <RouterContext.Provider value={{ currentPath, navigate }}>
      {children}
    </RouterContext.Provider>
  );
};

export const useRouter = (): RouterContextType => {
  const context = useContext(RouterContext);
  if (!context) {
    throw new Error('useRouter must be used within a RouterProvider');
  }
  return context;
};

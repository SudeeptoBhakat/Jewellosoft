import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { trackPageView } from '../lib/analytics';

export default function Analytics() {
  const location = useLocation();

  useEffect(() => {
    const path = `${location.pathname}${location.search}`;
    // Defer one tick so page-level effects can update the document title first.
    const timer = setTimeout(() => trackPageView(path), 0);
    return () => clearTimeout(timer);
  }, [location.pathname, location.search]);

  return null;
}

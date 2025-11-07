import { useCallback } from 'react';

export function useCSRF() {
  const getCSRFToken = useCallback(() => {
    // Get CSRF token from cookie
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'csrf_token') {
        return value;
      }
    }
    return null;
  }, []);

  const fetchWithCSRF = useCallback(async (url: string, options: RequestInit = {}) => {
    const csrfToken = getCSRFToken();
    
    const headers = new Headers(options.headers || {});
    
    // Add CSRF token to headers for state-changing requests
    if (csrfToken && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(options.method || 'GET')) {
      headers.set('X-CSRF-Token', csrfToken);
    }
    
    return fetch(url, {
      ...options,
      headers,
      credentials: 'include' // Always include cookies
    });
  }, [getCSRFToken]);

  return { getCSRFToken, fetchWithCSRF };
}
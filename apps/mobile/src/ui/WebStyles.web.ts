import { useEffect } from 'react';
import { useColors } from './useTheme';

/** What React Native has no words for: a visible keyboard focus ring, and page colors behind the column. */
export const useWebStyles = (): void => {
  const c = useColors();
  useEffect(() => {
    const tag = document.createElement('style');
    tag.textContent = `
      html, body { background: ${c.bg}; }
      [role=button]:focus-visible, [role=radio]:focus-visible, [role=checkbox]:focus-visible, [role=tab]:focus-visible, [role=switch]:focus-visible, a:focus-visible, input[type=checkbox]:focus-visible {
        outline: 3px solid ${c.text}; outline-offset: 3px; border-radius: 6px;
      }
      input:focus, textarea:focus, [tabindex="-1"]:focus, [role=none]:focus, [aria-modal] :focus:not([role]) { outline: none; }
      body { -webkit-font-smoothing: antialiased; }
    `;
    document.head.appendChild(tag);
    return () => tag.remove();
  }, [c]);
};

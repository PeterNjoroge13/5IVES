import { env } from '../../lib/env';

export const saveFile = async (name: string, text: string): Promise<string | null> => {
  if (env.play) return 'Saving works in the real app.';
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'Saved to your downloads.';
};

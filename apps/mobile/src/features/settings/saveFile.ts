import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Opens the share sheet, so the person chooses where it goes. */
export const saveFile = async (name: string, text: string): Promise<string | null> => {
  if (!(await Sharing.isAvailableAsync())) throw new Error("This phone can't share files.");
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  try {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  } finally {
    if (file.exists) file.delete();
  }
  return null;
};

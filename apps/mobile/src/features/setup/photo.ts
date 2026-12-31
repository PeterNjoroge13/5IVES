import { LIMITS } from '@app/shared';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Lets the person pick a picture and makes it small enough to keep in the profile. Null if they changed their mind. */
export const pickPhoto = async (): Promise<string | null> => {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  const image = picked.canceled ? null : picked.assets[0];
  if (!image) return null;
  const side = Math.min(image.width, image.height);
  for (const [size, compress] of [[320, 0.75], [240, 0.65], [160, 0.6]] as const) {
    const context = ImageManipulator.manipulate(image.uri);
    context.crop({ originX: (image.width - side) / 2, originY: (image.height - side) / 2, width: side, height: side }).resize({ width: size, height: size });
    const made = await (await context.renderAsync()).saveAsync({ base64: true, compress, format: SaveFormat.JPEG });
    const url = `data:image/jpeg;base64,${(made.base64 ?? '').replace(/^data:[^,]*,/, '')}`;
    if (made.base64 && url.length <= LIMITS.photoMaxChars) return url;
  }
  throw new Error('That picture is too large. Try another one.');
};

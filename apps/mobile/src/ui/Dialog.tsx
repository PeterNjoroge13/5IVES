import { createContext, use, useRef, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ids } from '../lib/testIds';
import { Button } from './controls';
import { columnWidth, radius, space } from './theme';
import { Txt } from './Txt';
import { useColors } from './useTheme';

/** Off while a call is on screen, so nothing covers it. */
export const DialogsAllowed = createContext(true);

const ScrollTo = createContext<(y: number) => void>(() => undefined);
/** Opens a long list in a sheet at this row. Put it directly inside the sheet. */
export const StartHere = ({ children }: { children: ReactNode }) => {
  const scrollTo = use(ScrollTo);
  return <View onLayout={(e) => scrollTo(e.nativeEvent.layout.y)}>{children}</View>;
};

/** Slides nothing, just appears at the bottom, within thumb reach. */
export const Sheet = ({ open, onClose, label, children, testID = ids.dialog.root }: { open: boolean; onClose: () => void; label: string; children: ReactNode; testID?: string }) => {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const allowed = use(DialogsAllowed);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Gone at once, with no fade, when a call comes in.
  if (!allowed) return null;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.fill}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} onPress={onClose} aria-hidden tabIndex={-1} />
        <View
          testID={testID}
          role="dialog"
          aria-modal
          accessibilityViewIsModal
          accessibilityLabel={label}
          style={{ width: '100%', maxWidth: columnWidth, maxHeight: '86%', backgroundColor: c.bg, borderTopLeftRadius: radius, borderTopRightRadius: radius, borderWidth: 1, borderBottomWidth: 0, borderColor: c.line }}
        >
          <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.xl, paddingBottom: edge.bottom + space.xl }}>
            <ScrollTo value={(y) => scroll.current?.scrollTo({ y: Math.max(0, y - 120), animated: false })}>{children}</ScrollTo>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

/** Asks before anything that can't be undone. */
export const Confirm = ({ open, title, body, confirm, cancel = 'Cancel', danger, busy, error, onConfirm, onClose }: {
  open: boolean;
  title: string;
  body: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) => (
  <Sheet open={open} onClose={busy ? () => undefined : onClose} label={title}>
    <Txt v="heading">{title}</Txt>
    <Txt c="soft" style={{ marginTop: space.s, marginBottom: space.xl }}>{body}</Txt>
    {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.l }}>{error}</Txt> : null}
    <View style={{ gap: space.m }}>
      <Button label={confirm} kind={danger ? 'danger' : 'main'} busy={busy} onPress={onConfirm} testID={ids.dialog.confirm} />
      <Button label={cancel} kind="quiet" disabled={busy} onPress={onClose} testID={ids.dialog.cancel} />
    </View>
  </Sheet>
);

const styles = StyleSheet.create({ fill: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' } });

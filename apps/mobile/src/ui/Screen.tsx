import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ids } from '../lib/testIds';
import { IconButton } from './controls';
import { BackIcon } from './icons';
import { columnWidth, space } from './theme';
import { Txt } from './Txt';
import { useColors } from './useTheme';

/** Every page: background, safe edges, a phone-width column, and an optional footer that stays in reach. */
export const Screen = ({
  testID, title, onBack, children, footer, top = true, bottom = true,
}: {
  testID: string;
  title?: string;
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** False inside tabs, where the bar below handles the edge. */
  bottom?: boolean;
  top?: boolean;
}) => {
  const c = useColors();
  const edge = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} testID={testID} role="main">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingTop: (top ? edge.top : 0) + (onBack ? space.xs : space.xxl), paddingBottom: (bottom && !footer ? edge.bottom : 0) + space.xxl, alignItems: 'center' }}
        >
          <View style={{ width: '100%', maxWidth: columnWidth, paddingHorizontal: space.xl, flexGrow: 1 }}>
            {onBack ? (
              <View style={{ marginLeft: -space.m, marginBottom: space.s }}>
                <IconButton label="Back" icon={BackIcon} onPress={onBack} testID={ids.back} />
              </View>
            ) : null}
            {title ? <Txt v="title" style={{ marginBottom: space.l }}>{title}</Txt> : null}
            {children}
          </View>
        </ScrollView>
        {footer ? (
          <View style={{ alignItems: 'center', paddingTop: space.m, paddingBottom: (bottom ? edge.bottom : 0) + space.l, backgroundColor: c.bg }}>
            <View style={{ width: '100%', maxWidth: columnWidth, paddingHorizontal: space.xl, gap: space.xs }}>{footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
};

import { router, type Href, type NativeStackHeaderBackProps } from 'expo-router';
import { HeaderBackButton } from 'expo-router/react-navigation';

/**
 * Leaves the current screen. Goes back when there is a screen behind it; otherwise, as after a page
 * reload or an opened link, replaces the current screen with its parent.
 * @param parent The screen to show when there is nothing to go back to, such as `/` or a collection.
 * @returns Nothing. Navigates.
 */
export function goBack(parent: Href): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(parent);
  }
}

/**
 * Builds a `headerLeft` option that always shows the back arrow, even when the screen is the only
 * one in the stack. Pressing it behaves like {@link goBack}.
 * @param parent The screen to show when there is nothing to go back to.
 * @returns The `headerLeft` function for `Stack.Screen` options.
 */
export function headerBack(parent: Href) {
  return function HeaderBack(props: NativeStackHeaderBackProps) {
    return <HeaderBackButton {...props} onPress={() => (props.canGoBack ? router.back() : router.replace(parent))} />;
  };
}

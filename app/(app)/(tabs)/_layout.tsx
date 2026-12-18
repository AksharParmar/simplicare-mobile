// The four primary tabs. A real tab navigator (not pushes onto the stack), so
// switching tabs keeps each screen mounted with its scroll position, never
// piles duplicate routes, and the floating bar only exists on these screens —
// detail, settings and scan screens push over it full-screen.
import { Tabs } from "expo-router";
import { FloatingTabBar } from "../../../src/components/navigation/FloatingTabBar";
import { color } from "../../../src/theme/tokens";

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // A short cross-fade with a slight lateral shift toward the new tab.
        animation: "shift",
        transitionSpec: { animation: "timing", config: { duration: 220 } },
        sceneStyle: { backgroundColor: color.screen },
      }}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="medications" />
      <Tabs.Screen name="ai-chat" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
